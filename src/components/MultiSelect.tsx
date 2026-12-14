import { useEffect, useRef, useState } from 'react';
import { norm } from '../lib/fmt';

export type Option = { value: string; label: string };

/** Ô chọn nhiều giá trị có tìm kiếm (§3). Nút ghi gọn "giá trị" hoặc "n đã chọn". */
export default function MultiSelect({ label, options, value, onChange }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  const words = norm(q).split(/\s+/);
  const shown = options.filter((o) => words.every((w) => norm(o.label).includes(w)));
  const picked = (v: string) => value.includes(v);
  const toggle = (v: string) => onChange(picked(v) ? value.filter((x) => x !== v) : [...value, v]);
  const text = !value.length ? 'Tất cả' : value.length === 1 ? options.find((o) => o.value === value[0])?.label ?? value[0] : `${value.length} đã chọn`;

  return (
    <div className="field ms" ref={box}>{label}
      <button type="button" className={'input ms-btn' + (value.length ? ' on' : '')} aria-expanded={open} title={value.join(', ')} onClick={() => { setOpen((o) => !o); setQ(''); }}>
        <span>{text}</span><span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="ms-pop">
          <input className="input" type="search" autoFocus placeholder={`Tìm ${label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
          <div className="ms-actions">
            <button type="button" className="link" onClick={() => onChange([...new Set([...value, ...shown.map((o) => o.value)])])}>Chọn {q ? `${shown.length} kết quả` : 'tất cả'}</button>
            <button type="button" className="link" onClick={() => onChange([])}>Bỏ chọn</button>
          </div>
          <div className="ms-list">
            {shown.slice(0, 200).map((o) => (
              <label key={o.value}><input type="checkbox" checked={picked(o.value)} onChange={() => toggle(o.value)} /> <span>{o.label}</span></label>
            ))}
            {shown.length === 0 && <div className="small muted">Không tìm thấy</div>}
            {shown.length > 200 && <div className="small muted">Còn {shown.length - 200} mục, gõ thêm để thu hẹp</div>}
          </div>
        </div>
      )}
    </div>
  );
}
