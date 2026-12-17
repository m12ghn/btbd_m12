import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fromLocalInput, toLocalInput } from '../../lib/fmt';
import Msg, { type MsgState } from '../../components/Msg';
import DateTimeQuick, { minusMin, nowLocal } from '../../components/DateTimeQuick';
import MediaPicker from '../work/MediaPicker';
import type { MediaItem } from '../work/constants';
import MemberPicker from './MemberPicker';
import { syncIssue, syncWarn } from './sync';
import { PRIORITY, issueCode, namesOf, type Issue, type Kind, type Member } from './constants';

type Machine = { code: string; name: string | null; grp: string | null };
type Props = { kind: Kind; issue?: Issue; members: Member[]; onClose: () => void; onSaved: (t: string) => void };

export default function IssueForm({ kind, issue, members, onClose, onSaved }: Props) {
  const editing = !!issue;
  const task = kind === 'task';
  const [machines, setMachines] = useState<Machine[]>([]);
  const [assetCode, setAssetCode] = useState(issue?.asset_code ?? '');
  const [machine, setMachine] = useState(issue?.machine ?? '');
  const [description, setDescription] = useState(issue?.description ?? '');
  const [priority, setPriority] = useState<Issue['priority']>(issue?.priority ?? 'medium');
  const [assignees, setAssignees] = useState<string[]>(issue?.assignee_ids ?? []);
  const [dueAt, setDueAt] = useState(issue?.due_at ? toLocalInput(issue.due_at) : '');
  const [media, setMedia] = useState<MediaItem[]>(issue?.media ?? []);
  const [uploading, setUploading] = useState(0);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [dueBad, setDueBad] = useState(false);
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

  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!description.trim()) e.description = task ? 'Nhập mô tả công việc' : 'Nhập mô tả sự vụ';
    return e;
  }, [description, task]);
  const valid = Object.keys(errs).length === 0 && !dueBad;
  const fe = (k: string) => (touched[k] && errs[k] ? <span className="field-err">{errs[k]}</span> : null);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setMsg(null);
    const row: Record<string, unknown> = task ? {
      kind,
      asset_code: assetCode.trim() || null,
      machine: machine.trim() || null,
      description: description.trim(),
      priority,
      assignee_ids: assignees,
      due_at: dueAt ? fromLocalInput(dueAt) : null,
      media,
    } : { kind, asset_code: assetCode.trim() || null, machine: machine.trim() || null, description: description.trim(), media };
    const res = editing
      ? await supabase.from('shift_issues').update(row).eq('id', issue!.id).select('id,code').single()
      : await supabase.from('shift_issues').insert(row).select('id,code').single();
    setSaving(false);
    if (res.error) return setMsg({ ok: false, t: 'Lưu lỗi: ' + res.error.message });
    const warn = syncWarn(await syncIssue(res.data.id));
    const c = code(issueCode(kind), res.data.code);
    const names = task && assignees.length ? ` và giao cho ${namesOf(assignees, members).join(', ')}` : '';
    onSaved((editing ? `Đã lưu ${c}` : `Đã ghi nhận ${c}${names}`) + warn);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{editing ? `Sửa ${code(issueCode(kind), issue!.code)}` : task ? 'Ghi nhận công việc' : 'Ghi nhận sự vụ'}</h3>
        {!task && <p className="small muted">Ngày ghi nhận và người ghi nhận được lưu tự động.</p>}

        <label className="field">Mã thiết bị
          <input className="input" list="dl-si-machine" placeholder="Gõ hoặc chọn" value={assetCode} maxLength={50} onChange={(e) => onAsset(e.target.value)} />
          <datalist id="dl-si-machine">{machines.map((m) => <option key={m.code} value={m.code}>{m.name} · {m.grp}</option>)}</datalist>
        </label>

        <label className="field">Tên thiết bị
          <input className="input" value={machine} maxLength={200} onChange={(e) => setMachine(e.target.value)} placeholder="Tự điền khi chọn mã thiết bị" />
        </label>

        <label className="field">{task ? 'Mô tả công việc' : 'Mô tả sự vụ'} *
          <textarea className="input" rows={4} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} onBlur={touch('description')} />
          <span className="counter">{description.length}/2000</span>
          {fe('description')}
        </label>

        {task && <>
        <div className="field">Độ ưu tiên *
          <div className="seg" role="radiogroup">
            {PRIORITY.map((p) => (
              <button type="button" key={p.value} role="radio" aria-checked={priority === p.value}
                className={'seg-btn ' + (priority === p.value ? 'on ' + p.tone : '')} onClick={() => setPriority(p.value)}>{p.label}</button>
            ))}
          </div>
        </div>

        <MemberPicker members={members} value={assignees} onChange={setAssignees} />

        <label className="field">Dự kiến hoàn tất
          <DateTimeQuick value={dueAt} onChange={setDueAt} onInvalid={setDueBad} clearable
            quick={[{ label: 'Hết hôm nay', value: () => nowLocal().slice(0, 10) + 'T23:59' }, { label: 'Ngày mai', value: () => minusMin(-24 * 60) }, { label: '3 ngày nữa', value: () => minusMin(-3 * 24 * 60) }]} />
          <span className="small muted">Không bắt buộc.</span>
        </label>
        </>}

        <MediaPicker media={media} setMedia={setMedia} onUploading={setUploading} />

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
