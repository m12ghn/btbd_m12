import { toLocalInput } from '../lib/fmt';

export type Quick = { label: string; value: () => string };

/** Lùi `min` phút so với mốc (giá trị datetime-local) hoặc so với bây giờ */
export const minusMin = (min: number, from?: string) =>
  toLocalInput(new Date((from ? new Date(from + ':00+07:00').getTime() : Date.now()) - min * 60000));
export const nowLocal = () => toLocalInput(new Date());

/** Ô ngày giờ + nút chọn nhanh (Bây giờ, −30 phút…). Giá trị dạng datetime-local, giờ VN. */
export default function DateTimeQuick({ value, onChange, onBlur, quick, min, max, clearable }: {
  value: string; onChange: (v: string) => void; onBlur?: () => void; quick: Quick[]; min?: string; max?: string; clearable?: boolean;
}) {
  return (
    <>
      <input className="input" type="datetime-local" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
      <div className="chips quick">
        {quick.map((q) => (
          <button type="button" key={q.label} className="chip" onClick={() => { onChange(q.value()); onBlur?.(); }}>{q.label}</button>
        ))}
        {clearable && value && <button type="button" className="chip" onClick={() => onChange('')}>Xoá</button>}
      </div>
    </>
  );
}
