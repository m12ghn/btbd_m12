import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fromLocalInput, toLocalInput } from '../../lib/fmt';
import Msg, { type MsgState } from '../../components/Msg';
import { MAX, MAX_FILES, TASK_TYPES, WAREHOUSES, type MediaItem, type WorkReport } from './constants';
import { checkFile, uploadFile } from './media';
import MediaGrid from './MediaGrid';
import LogList from './LogList';

type Props = { report?: WorkReport; onClose: () => void; onSaved: (t: string) => void };

export default function WorkForm({ report, onClose, onSaved }: Props) {
  const editing = !!report;
  const [taskType, setTaskType] = useState(report?.task_type ?? '');
  const [startedAt, setStartedAt] = useState(toLocalInput(report ? report.started_at : new Date()));
  const [warehouse, setWarehouse] = useState(report?.warehouse ?? '');
  const [endedAt, setEndedAt] = useState(report?.ended_at ? toLocalInput(report.ended_at) : '');
  const [catalog, setCatalog] = useState<{ kind: string; code: string; name: string | null; grp: string | null }[]>([]);
  useEffect(() => {
    supabase.from('catalog_items').select('kind,code,name,grp').eq('active', true).order('code')
      .then(({ data }) => setCatalog(data ?? []));
  }, []);
  const [assetCode, setAssetCode] = useState(report?.asset_code ?? '');
  const [errorCode, setErrorCode] = useState(report?.error_code ?? '');
  const [content, setContent] = useState(report?.content ?? '');
  const [causeAction, setCauseAction] = useState(report?.cause_action ?? '');
  const [media, setMedia] = useState<MediaItem[]>(report?.media ?? []);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [mediaErr, setMediaErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<MsgState>(null);

  // Lỗi từng ô bắt buộc (§11): hiện inline ngay dưới ô
  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!taskType) e.taskType = 'Chọn loại hình công việc';
    if (!startedAt) e.startedAt = 'Nhập ngày giờ bắt đầu';
    if (endedAt && startedAt && endedAt < startedAt) e.endedAt = 'Kết thúc phải sau Bắt đầu';
    if (!warehouse) e.warehouse = 'Chọn kho';
    if (!content.trim()) e.content = 'Nhập nội dung công việc';
    if (!causeAction.trim()) e.causeAction = 'Nhập nguyên nhân và biện pháp';
    return e;
  }, [taskType, startedAt, endedAt, warehouse, content, causeAction]);
  const valid = Object.keys(errs).length === 0;
  const fe = (k: string) => (touched[k] && errs[k] ? <span className="field-err">{errs[k]}</span> : null);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (media.length + list.length > MAX_FILES) return setMediaErr(`Tối đa ${MAX_FILES} ảnh/video, còn được thêm ${MAX_FILES - media.length}.`);
    for (const f of list) { const e = checkFile(f); if (e) return setMediaErr(e); }
    setMediaErr(null);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const item = await uploadFile(f);
        setMedia((m) => [...m, item]);
      } catch (e) {
        setMediaErr((e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setMsg(null);
    const row = {
      task_type: taskType,
      started_at: fromLocalInput(startedAt),
      ended_at: endedAt ? fromLocalInput(endedAt) : null,
      warehouse,
      asset_code: assetCode.trim() || null,
      error_code: errorCode.trim() || null,
      content: content.trim(),
      cause_action: causeAction.trim(),
      media,
    };
    const res = editing
      ? await supabase.from('work_reports').update(row).eq('id', report!.id).select('code').single()
      : await supabase.from('work_reports').insert(row).select('code').single();
    setSaving(false);
    if (res.error) return setMsg({ ok: false, t: 'Lưu lỗi: ' + res.error.message });
    const c = code('CV', res.data.code);
    onSaved(editing ? `Đã lưu thay đổi ${c}` : `Đã tạo ${c}`);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{editing ? `Sửa báo cáo ${code('CV', report!.code)}` : 'Tạo báo cáo'}</h3>

        <label className="field">Loại hình công việc *
          <select className="input" value={taskType} onChange={(e) => setTaskType(e.target.value)} onBlur={touch('taskType')}>
            <option value="">— Chọn —</option>
            {TASK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          {fe('taskType')}
        </label>

        <label className="field">Ngày giờ bắt đầu *
          <input className="input" type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} onBlur={touch('startedAt')} />
          {fe('startedAt')}
        </label>

        <label className="field">Ngày giờ kết thúc
          <input className="input" type="datetime-local" value={endedAt} min={startedAt} onChange={(e) => setEndedAt(e.target.value)} onBlur={touch('endedAt')} />
          {endedAt ? <span className="small muted">Có ngày kết thúc → báo cáo tự chuyển <b>Hoàn tất</b>. <button type="button" className="link" onClick={() => setEndedAt('')}>Xoá</button></span>
            : <span className="small muted">Không bắt buộc. Điền thì báo cáo tự Hoàn tất.</span>}
          {fe('endedAt')}
        </label>

        <label className="field">Kho *
          <select className="input" value={warehouse} onChange={(e) => setWarehouse(e.target.value)} onBlur={touch('warehouse')}>
            <option value="">— Chọn kho —</option>
            {WAREHOUSES.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
          {fe('warehouse')}
        </label>

        <div className="row2">
          <label className="field">Mã số MMTB
            <input className="input" list="dl-machine" placeholder="Gõ hoặc chọn" value={assetCode} maxLength={MAX.code} onChange={(e) => setAssetCode(e.target.value.toUpperCase())} />
            <datalist id="dl-machine">{catalog.filter((c) => c.kind === 'machine').map((c) => <option key={c.code} value={c.code}>{c.name} · {c.grp}</option>)}</datalist>
          </label>
          <label className="field">Mã lỗi
            <input className="input" list="dl-error" placeholder="Gõ hoặc chọn" value={errorCode} maxLength={MAX.code} onChange={(e) => setErrorCode(e.target.value.toUpperCase())} />
            <datalist id="dl-error">{catalog.filter((c) => c.kind === 'error').map((c) => <option key={c.code} value={c.code}>{c.grp}</option>)}</datalist>
          </label>
        </div>

        <label className="field">Nội dung công việc *
          <textarea className="input" rows={3} value={content} maxLength={MAX.text} onChange={(e) => setContent(e.target.value)} onBlur={touch('content')} />
          <span className="counter">{content.length}/{MAX.text}</span>
          {fe('content')}
        </label>

        <label className="field">Nguyên nhân và biện pháp thực hiện *
          <textarea className="input" rows={3} value={causeAction} maxLength={MAX.text} onChange={(e) => setCauseAction(e.target.value)} onBlur={touch('causeAction')} />
          <span className="counter">{causeAction.length}/{MAX.text}</span>
          {fe('causeAction')}
        </label>

        <div className="field">Ảnh / video ({media.length}/{MAX_FILES}) · video tối đa 50MB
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
          {uploading > 0 && <span className="small muted">Đang tải lên {uploading} file…</span>}
          {mediaErr && <span className="field-err">{mediaErr}</span>}
        </div>

        <Msg m={msg} />
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={!valid || saving || uploading > 0} onClick={save}
            title={!valid ? 'Điền đủ các ô có dấu *' : undefined}>
            {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : endedAt ? 'Tạo & Hoàn tất' : 'Tạo báo cáo'}
          </button>
        </div>

        {editing && <LogList reportId={report!.id} />}
      </div>
    </div>
  );
}
