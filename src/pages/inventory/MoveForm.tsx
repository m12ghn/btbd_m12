import { useState } from 'react';
import { fromLocalInput } from '../../lib/fmt';
import { useAuth } from '../../auth/AuthProvider';
import Msg, { type MsgState } from '../../components/Msg';
import DateTimeQuick, { nowLocal } from '../../components/DateTimeQuick';
import MediaPicker from '../work/MediaPicker';
import type { MediaItem } from '../work/constants';
import MoveLines from './MoveLines';
import { linesError, saveMoves } from './lines';
import { PURPOSES, type Line } from './types';

export default function MoveForm({ kind, onClose, onSaved }: { kind: 'in' | 'out'; onClose: () => void; onSaved: (t: string) => void }) {
  const { profile } = useAuth();
  const [movedAt, setMovedAt] = useState(nowLocal());
  const [person, setPerson] = useState(profile?.full_name ?? '');
  const [purpose, setPurpose] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<MsgState>(null);

  const title = kind === 'in' ? 'Nhập kho' : 'Xuất kho';
  const error = linesError(lines, kind)
    ?? (!movedAt ? 'Chọn thời gian' : !person.trim() ? `Nhập người ${kind === 'in' ? 'nhập' : 'xuất'} kho` : kind === 'out' && !purpose ? 'Chọn mục đích sử dụng' : null);

  const save = async () => {
    if (error) return;
    setSaving(true);
    setMsg(null);
    const err = await saveMoves(lines, {
      kind, moved_at: fromLocalInput(movedAt), person: person.trim(), purpose: purpose || null, note: note.trim() || null, media,
    });
    setSaving(false);
    if (err) return setMsg({ ok: false, t: `${title} lỗi: ${err}` });
    onSaved(`Đã ${title.toLowerCase()} ${lines.length} vật tư`);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <MoveLines kind={kind} lines={lines} onChange={setLines} />
        {kind === 'out' && (
          <label className="field">Mục đích sử dụng *
            <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              <option value="">— Chọn —</option>
              {PURPOSES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        )}
        <label className="field">Người {kind === 'in' ? 'nhập' : 'xuất'} kho *
          <input className="input" value={person} maxLength={100} onChange={(e) => setPerson(e.target.value)} />
        </label>
        <label className="field">Ngày giờ *
          <DateTimeQuick value={movedAt} onChange={setMovedAt} max={nowLocal()} quick={[{ label: 'Bây giờ', value: nowLocal }]} />
        </label>
        <label className="field">Ghi chú
          <textarea className="input" rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </label>
        <MediaPicker media={media} setMedia={setMedia} onUploading={setUploading} />
        <Msg m={msg} />
        {error && lines.length > 0 && <span className="field-err">{error}</span>}
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={!!error || saving || uploading > 0} onClick={save} title={error ?? undefined}>
            {saving ? 'Đang lưu…' : title}
          </button>
        </div>
      </div>
    </div>
  );
}
