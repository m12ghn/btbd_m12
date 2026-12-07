import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fmtD } from '../lib/fmt';

/** Bộ lọc (§3): hàng chính = khoảng ngày + ô tìm; lọc khác trong "⚙ Bộ lọc (n)"; chip; nút Xem / ↺ Đặt lại; lưu trên URL. */
export type SelectFilter = { key: string; label: string; options: { value: string; label: string }[] };
export type Filters = Record<string, string>;

/** Đọc/ghi bộ lọc trên URL, có giá trị mặc định */
export function useUrlFilters(defaults: Filters) {
  const [sp, setSp] = useSearchParams();
  const applied = useMemo(() => {
    const o: Filters = { ...defaults };
    for (const k of Object.keys(defaults)) { const v = sp.get(k); if (v !== null) o[k] = v; }
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);
  const apply = (f: Filters) => {
    const n = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v !== defaults[k]) n.set(k, v);
    setSp(n, { replace: true });
  };
  return [applied, apply] as const;
}

type Props = {
  value: Filters;               // bộ lọc đang áp dụng (từ URL)
  defaults: Filters;
  onApply: (f: Filters) => void;
  selects?: SelectFilter[];
  searchPlaceholder?: string;
  resetTitle?: string;
};

export default function FilterBar({ value, defaults, onApply, selects = [], searchPlaceholder, resetTitle }: Props) {
  const [draft, setDraft] = useState<Filters>(value);
  const [open, setOpen] = useState(false);
  useEffect(() => setDraft(value), [value]);

  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const activeSelects = selects.filter((s) => value[s.key]);
  const nDraft = selects.filter((s) => draft[s.key]).length;

  return (
    <div className="filterbar">
      <form className="fb-row" onSubmit={(e) => { e.preventDefault(); onApply(draft); setOpen(false); }}>
        <div className="fb-date">
          <input className="input" type="date" value={draft.from} max={draft.to} onChange={(e) => set('from', e.target.value)} aria-label="Từ ngày" />
          <span className="muted">→</span>
          <input className="input" type="date" value={draft.to} min={draft.from} onChange={(e) => set('to', e.target.value)} aria-label="Đến ngày" />
        </div>
        <input className="input fb-search" type="search" value={draft.q ?? ''} maxLength={100}
          placeholder={searchPlaceholder} onChange={(e) => set('q', e.target.value)} />
        {selects.length > 0 && (
          <button type="button" className={'btn' + (open ? ' on' : '')} onClick={() => setOpen((o) => !o)}>⚙ Bộ lọc ({nDraft})</button>
        )}
        <button type="submit" className="btn primary">Xem</button>
        <button type="button" className="btn" title={resetTitle} onClick={() => { setDraft(defaults); onApply(defaults); }}>↺ Đặt lại</button>
      </form>

      {open && (
        <div className="fb-more">
          {selects.map((s) => (
            <label key={s.key} className="field">{s.label}
              <select className="input" value={draft[s.key] ?? ''} onChange={(e) => set(s.key, e.target.value)}>
                <option value="">Tất cả</option>
                {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}

      {(activeSelects.length > 0 || value.q) && (
        <div className="chips">
          {value.q && <button className="chip" onClick={() => onApply({ ...value, q: '' })}>Tìm: {value.q} ✕</button>}
          {activeSelects.map((s) => (
            <button key={s.key} className="chip" onClick={() => onApply({ ...value, [s.key]: '' })}>
              {s.label}: {s.options.find((o) => o.value === value[s.key])?.label ?? value[s.key]} ✕
            </button>
          ))}
        </div>
      )}
      <div className="sr-only">{fmtD(value.from)} – {fmtD(value.to)}</div>
    </div>
  );
}
