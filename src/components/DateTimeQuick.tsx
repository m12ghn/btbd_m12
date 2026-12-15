import { useEffect, useRef, useState } from 'react';
import { toLocalInput } from '../lib/fmt';

export type Quick = { label: string; value: () => string };

/** Lùi `min` phút so với mốc (giá trị datetime-local) hoặc so với bây giờ */
export const minusMin = (min: number, from?: string) =>
  toLocalInput(new Date((from ? new Date(from + ':00+07:00').getTime() : Date.now()) - min * 60000));
export const nowLocal = () => toLocalInput(new Date());

const YEAR_MIN = 2020;
const YEAR_MAX = 2100;
const FUTURE_SLACK_MIN = 5;

/** 'YYYY-MM-DDTHH:mm' -> 'dd/mm/yyyy hh:mm' */
const show = (v: string) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)} ${v.slice(11, 16)}` : '');

/** Chỉ giữ chữ số rồi chèn / và : tự động khi gõ: 15122026 0930 -> 15/12/2026 09:30 */
const mask = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(0, 12);
  let s = d.slice(0, 2);
  if (d.length > 2) s += '/' + d.slice(2, 4);
  if (d.length > 4) s += '/' + d.slice(4, 8);
  if (d.length > 8) s += ' ' + d.slice(8, 10);
  if (d.length > 10) s += ':' + d.slice(10, 12);
  return s;
};

const daysIn = (m: number, y: number) => new Date(y, m, 0).getDate();

/** Kiểm tra văn bản đã gõ. Trả về { value } (datetime-local, giờ VN) hoặc { error }. */
export function parseDateTime(text: string, noFuture?: boolean): { value: string } | { error: string } {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(text);
  if (!m) return { error: 'Nhập đủ ngày giờ, ví dụ 15/12/2026 09:30' };
  const [dd, mm, yyyy, hh, mi] = m.slice(1).map(Number);
  if (yyyy < YEAR_MIN || yyyy > YEAR_MAX) return { error: `Năm phải từ ${YEAR_MIN} đến ${YEAR_MAX}` };
  if (mm < 1 || mm > 12) return { error: 'Tháng phải từ 01 đến 12' };
  if (dd < 1 || dd > daysIn(mm, yyyy)) return { error: `Tháng ${String(mm).padStart(2, '0')}/${yyyy} chỉ có ${daysIn(mm, yyyy)} ngày` };
  if (hh > 23) return { error: 'Giờ phải từ 00 đến 23' };
  if (mi > 59) return { error: 'Phút phải từ 00 đến 59' };
  const value = `${yyyy}-${m[2]}-${m[1]}T${m[4]}:${m[5]}`;
  if (noFuture && new Date(value + ':00+07:00').getTime() > Date.now() + FUTURE_SLACK_MIN * 60000) return { error: 'Không được chọn thời điểm trong tương lai' };
  return { value };
}

/**
 * Ô ngày giờ gõ tay (dd/mm/yyyy hh:mm, giờ VN) + nút chọn nhanh. Không dùng bộ cuộn của điện thoại.
 * Giá trị trả ra dạng datetime-local; gõ chưa đủ hoặc sai thì trả '' và báo `onInvalid(true)`.
 * Ô trống hợp lệ khi không bắt buộc (form tự kiểm bắt buộc).
 */
export default function DateTimeQuick({ value, onChange, onBlur, onInvalid, quick, noFuture, clearable }: {
  value: string; onChange: (v: string) => void; onBlur?: () => void; onInvalid?: (bad: boolean) => void;
  quick: Quick[]; noFuture?: boolean; clearable?: boolean;
}) {
  const [text, setText] = useState(show(value));
  const [err, setErr] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const last = useRef(value);

  // Giá trị đổi từ bên ngoài (nút nhanh, mở form sửa) thì cập nhật ô
  useEffect(() => {
    if (value !== last.current) { last.current = value; setText(show(value)); setErr(null); onInvalid?.(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (t: string, final: boolean) => {
    if (!t) { setErr(null); onInvalid?.(false); last.current = ''; onChange(''); return; }
    const r = parseDateTime(t, noFuture);
    if ('value' in r) { setErr(null); onInvalid?.(false); last.current = r.value; onChange(r.value); return; }
    onInvalid?.(true);
    last.current = ''; onChange('');
    // Đang gõ dở thì chưa báo lỗi; gõ đủ 16 ký tự hoặc rời ô thì báo
    setErr(final || t.length === 16 ? r.error : null);
  };

  return (
    <>
      <input className="input" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy hh:mm" maxLength={16}
        aria-invalid={!!err} value={text}
        onChange={(e) => {
          const raw = e.target.value;
          // Xoá lùi qua dấu phân cách thì không mask lại ngay, tránh bị kẹt
          const t = raw.length < text.length && /[/: ]$/.test(raw) ? raw.slice(0, -1) : mask(raw);
          setText(t); setDirty(true); commit(t, false);
        }}
        onBlur={() => { if (dirty) commit(text, true); onBlur?.(); }} />
      {err && <span className="field-err">{err}</span>}
      <div className="chips quick">
        {quick.map((q) => (
          <button type="button" key={q.label} className="chip" onClick={() => { onChange(q.value()); onBlur?.(); }}>{q.label}</button>
        ))}
        {clearable && (value || text) && <button type="button" className="chip" onClick={() => { setText(''); setErr(null); onInvalid?.(false); last.current = ''; onChange(''); }}>Xoá</button>}
      </div>
    </>
  );
}
