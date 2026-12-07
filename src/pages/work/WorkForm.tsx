import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { MAX_FILES, TASK_TYPES, WAREHOUSES, toLocalInput, type MediaItem, type WorkReport } from './constants';
import { checkFile, uploadFile } from './media';
import MediaGrid from './MediaGrid';
import LogList from './LogList';

type Props = { report?: WorkReport; onClose: () => void; onSaved: () => void };

export default function WorkForm({ report, onClose, onSaved }: Props) {
  const editing = !!report;
  const [taskType, setTaskType] = useState(report?.task_type ?? '');
  const [startedAt, setStartedAt] = useState(toLocalInput(report ? new Date(report.started_at) : new Date()));
  const [warehouse, setWarehouse] = useState(report?.warehouse ?? '');
  const [assetCode, setAssetCode] = useState(report?.asset_code ?? '');
  const [errorCode, setErrorCode] = useState(report?.error_code ?? '');
  const [content, setContent] = useState(report?.content ?? '');
  const [causeAction, setCauseAction] = useState(report?.cause_action ?? '');
  const [media, setMedia] = useState<MediaItem[]>(report?.media ?? []);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (media.length + list.length > MAX_FILES) return setErr(`Tối đa ${MAX_FILES} ảnh/video.`);
    for (const f of list) { const e = checkFile(f); if (e) return setErr(e); }
    setErr(null);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const item = await uploadFile(f);
        setMedia((m) => [...m, item]);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const save = async () => {
    if (!taskType) return setErr('Chọn loại hình công việc.');
    if (!warehouse) return setErr('Chọn kho.');
    if (!content.trim()) return setErr('Nhập nội dung công việc.');
    if (!causeAction.trim()) return setErr('Nhập nguyên nhân và biện pháp thực hiện.');
    if (!startedAt) return setErr('Nhập thời gian bắt đầu.');
    setSaving(true);
    const row = {
      task_type: taskType,
      started_at: new Date(startedAt).toISOString(),
      warehouse,
      asset_code: assetCode.trim() || null,
      error_code: errorCode.trim() || null,
      content: content.trim(),
      cause_action: causeAction.trim(),
      media,
    };
    const { error } = editing
      ? await supabase.from('work_reports').update(row).eq('id', report!.id)
      : await supabase.from('work_reports').insert(row);
    setSaving(false);
    if (error) return setErr('Lưu lỗi: ' + error.message);
    onSaved();
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{editing ? `Sửa công việc #${report!.code}` : 'Tạo công việc'}</h3>
          <button className="link" onClick={onClose}>Đóng</button>
        </div>

        <label className="field">Loại hình công việc *
          <select className="input" value={taskType} onChange={(e) => setTaskType(e.target.value)}>
            <option value="">— Chọn —</option>
            {TASK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        <label className="field">Ngày giờ bắt đầu *
          <input className="input" type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
        </label>

        <label className="field">Kho *
          <select className="input" value={warehouse} onChange={(e) => setWarehouse(e.target.value)}>
            <option value="">— Chọn kho —</option>
            {WAREHOUSES.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        </label>

        <div className="row2">
          <label className="field">Mã số MMTB
            <input className="input" value={assetCode} onChange={(e) => setAssetCode(e.target.value)} />
          </label>
          <label className="field">Mã lỗi
            <input className="input" value={errorCode} onChange={(e) => setErrorCode(e.target.value)} />
          </label>
        </div>

        <label className="field">Nội dung công việc *
          <textarea className="input" rows={3} value={content} onChange={(e) => setContent(e.target.value)} />
        </label>

        <label className="field">Nguyên nhân và biện pháp thực hiện *
          <textarea className="input" rows={3} value={causeAction} onChange={(e) => setCauseAction(e.target.value)} />
        </label>

        <div className="field">Ảnh / video ({media.length}/{MAX_FILES}) — video tối đa 50MB
          <MediaGrid items={media} onRemove={(i) => setMedia((m) => m.filter((_, j) => j !== i))} />
          {media.length < MAX_FILES && (
            <div className="upload-row">
              <label className="btn">📷 Chụp ảnh
                <input hidden type="file" accept="image/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              </label>
              <label className="btn">🎥 Quay video
                <input hidden type="file" accept="video/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              </label>
              <label className="btn">🖼️ Chọn từ máy
                <input hidden type="file" accept="image/*,video/*" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              </label>
            </div>
          )}
          {uploading > 0 && <p className="small muted">Đang tải lên {uploading} file…</p>}
        </div>

        {err && <p className="error">{err}</p>}
        <button className="btn primary block" disabled={saving || uploading > 0} onClick={save}>
          {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo công việc'}
        </button>

        {editing && <LogList reportId={report!.id} />}
      </div>
    </div>
  );
}
