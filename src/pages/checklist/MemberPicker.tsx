import { useState } from 'react';
import { memberName, type Member } from './constants';

/** Giao việc cho nhiều người: gõ @ để tìm, bấm tên để thêm, bấm ✕ để bỏ. */
export default function MemberPicker({ members, value, onChange }: {
  members: Member[]; value: string[]; onChange: (ids: string[]) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const term = q.replace(/^@/, '').trim().toLowerCase();
  const found = members.filter((m) => !value.includes(m.id) && (`${memberName(m)} ${m.email}`).toLowerCase().includes(term));

  return (
    <div className="field">Giao cho (chọn được nhiều người)
      {value.length > 0 && (
        <div className="chips">
          {value.map((id) => {
            const n = memberName(members.find((m) => m.id === id));
            return <button type="button" key={id} className="chip" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={`Bỏ ${n}`}>@{n} ✕</button>;
          })}
        </div>
      )}
      <input className="input" placeholder="@ tên người được giao (để trống nếu chưa giao)" value={q}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      {open && found.length > 0 && (
        <div className="suggest">
          {found.slice(0, 8).map((m) => (
            <button type="button" key={m.id} onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange([...value, m.id]); setQ(''); }}>
              <b>@{memberName(m)}</b> <span className="small muted">{m.email}</span>
            </button>
          ))}
        </div>
      )}
      <span className="small muted">Người được giao sẽ thấy việc này ở Trang cá nhân.</span>
    </div>
  );
}
