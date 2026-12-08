import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fromLocalInput, toLocalInput } from '../../lib/fmt';
import Msg, { type MsgState } from '../../components/Msg';
import DateTimeQuick, { nowLocal } from '../../components/DateTimeQuick';
import MediaPicker from '../work/MediaPicker';
import type { MediaItem } from '../work/constants';
import { PRIORITY, type Issue, type Member, memberName } from './constants';

type Machine = { code: string; name: string | null; grp: string | null };
type Props = { issue?: Issue; members: Member[]; onClose: () => void; onSaved: (t: string) => void };

export default function IssueForm({ issue, members, onClose, onSaved }: Props) {
  const editing = !!issue;
  const [machines, setMachines] = useState<Machine[]>([]);
  const [assetCode, setAssetCode] = useState(issue?.asset_code ?? '');
  const [machine, setMachine] = useState(issue?.machine ?? '');
  const [description, setDescription] = useState(issue?.description ?? '');
  const [priority, setPriority] = useState<Issue['priority']>(issue?.priority ?? 'medium');
  const [assignee, setAssignee] = useState(() => {
    const m = members.find((x) => x.id === issue?.assignee_id);
    return m ? '@' + memberName(m) : '';
  });
  const [completedAt, setCompletedAt] = useState(issue?.completed_at ? toLocalInput(issue.completed_at) : '');
  const [media, setMedia] = useState<MediaItem[]>(issue?.media ?? []);
  const [uploading, setUploading] = useState(0);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<MsgState>(null);

  useEffect(() => {
    supabase.from('catalog_items').select('code,name,grp').eq('kind', 'machine').eq('active', true).order('code')
      .then(({ data }) => setMachines(data ?? []));
  }, []);

  const onAsset = (v: string) => {
    const c = v.toUpperCase();
    setAssetCode(c);
    const m = machines.find((x) => x.code === c.trim());
    if (m) setMachine([m.name, m.grp].filter(Boolean).join(' - '));
  };

  // "@Tên" → id thành viên
  const assigneeId = useMemo(() => {
    const t = assignee.replace(/^@/, '').trim().toLowerCase();
    if (!t) return null;
    return members.find((m) => memberName(m).toLowerCase() === t || m.email.toLowerCase() === t)?.id ?? undefined;
  }, [assignee, members]);

  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!description.trim()) e.description = 'Nhập mô tả sự vụ';
    if (assigneeId === undefined) e.assignee = 'Chọn người trong danh sách (gõ @ để tìm)';
    if (completedAt && completedAt > nowLocal()) e.completedAt = 'Ngày hoàn tất không được sau hiện tại';
    return e;
  }, [description, assigneeId, completedAt]);
  const valid = Object.keys(errs).length === 0;
  const fe = (k: string) => (touched[k] && errs[k] ? <span className="field-err">{errs[k]}</span> : null);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setMsg(null);
    const row = {
      asset_code: assetCode.trim() || null,
      machine: machine.trim() || null,
      description: description.trim(),
      priority,
      assignee_id: assigneeId ?? null,
      completed_at: completedAt ? fromLocalInput(completedAt) : null,
      media,
    };
    const res = editing
      ? await supabase.from('shift_issues').update(row).eq('id', issue!.id).select('code').single()
      : await supabase.from('shift_issues').insert(row).select('code').single();
    setSaving(false);
    if (res.error) return setMsg({ ok: false, t: 'Lưu lỗi: ' + res.error.message });
    const c = code('SV', res.data.code);
    onSaved(editing ? `Đã lưu ${c}` : `Đã ghi nhận ${c}${assigneeId ? ` và giao cho ${assignee}` : ''}`);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{editing ? `Sửa sự vụ ${code('SV', issue!.code)}` : 'Ghi nhận sự vụ'}</h3>

        <label className="field">Mã thiết bị
          <input className="input" list="dl-si-machine" placeholder="Gõ hoặc chọn" value={assetCode} maxLength={50} onChange={(e) => onAsset(e.target.value)} />
          <datalist id="dl-si-machine">{machines.map((m) => <option key={m.code} value={m.code}>{m.name} · {m.grp}</option>)}</datalist>
        </label>

        <label className="field">Tên thiết bị
          <input className="input" value={machine} maxLength={200} onChange={(e) => setMachine(e.target.value)} placeholder="Tự điền khi chọn mã thiết bị" />
        </label>

        <label className="field">Mô tả sự vụ *
          <textarea className="input" rows={4} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} onBlur={touch('description')} />
          <span className="counter">{description.length}/2000</span>
          {fe('description')}
        </label>

        <div className="field">Độ ưu tiên *
          <div className="seg" role="radiogroup">
            {PRIORITY.map((p) => (
              <button type="button" key={p.value} role="radio" aria-checked={priority === p.value}
                className={'seg-btn ' + (priority === p.value ? 'on ' + p.tone : '')} onClick={() => setPriority(p.value)}>{p.label}</button>
            ))}
          </div>
        </div>

        <MediaPicker media={media} setMedia={setMedia} onUploading={setUploading} />

        <label className="field">Giao cho
          <input className="input" list="dl-si-member" placeholder="@ tên người được giao (để trống nếu chưa giao)" value={assignee}
            onChange={(e) => { const v = e.target.value; setAssignee(v && !v.startsWith('@') ? '@' + v : v); }} onBlur={touch('assignee')} />
          <datalist id="dl-si-member">{members.map((m) => <option key={m.id} value={'@' + memberName(m)}>{m.email}</option>)}</datalist>
          <span className="small muted">Người được giao sẽ thấy việc này ở Trang cá nhân.</span>
          {fe('assignee')}
        </label>

        <label className="field">Ngày hoàn tất
          <DateTimeQuick value={completedAt} onChange={setCompletedAt} onBlur={touch('completedAt')} clearable
            quick={[{ label: 'Bây giờ', value: nowLocal }]} />
          <span className="small muted">{completedAt ? <>Có ngày hoàn tất → sự vụ chuyển <b>Hoàn tất</b>.</> : 'Không bắt buộc. Để trống nếu chưa xử lý xong.'}</span>
          {fe('completedAt')}
        </label>

        <Msg m={msg} />
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={!valid || saving || uploading > 0} onClick={save} title={!valid ? 'Điền đủ các ô có dấu *' : undefined}>
            {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Ghi nhận'}
          </button>
        </div>
      </div>
    </div>
  );
}
