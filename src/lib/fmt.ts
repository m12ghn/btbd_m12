// Định dạng dùng chung (UI-UX-RULES §7). Không khai báo lại trong trang.
const TZ = 'Asia/Ho_Chi_Minh';
const DASH = '—';

export const nf = (x: number | null | undefined, d = 0) =>
  x == null || Number.isNaN(x) ? DASH : x.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });

export const pct = (a: number, b: number) => (b ? (a / b) * 100 : null);

const parts = (v: string | Date) => {
  const d = typeof v === 'string' ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T00:00:00+07:00' : v) : v;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  return p as Record<string, string>;
};

/** 27/11/2026 */
export const fmtD = (v?: string | Date | null) => { if (!v) return DASH; const p = parts(v); return `${p.day}/${p.month}/${p.year}`; };
/** 27/11 */
export const fmtDM = (v?: string | Date | null) => { if (!v) return DASH; const p = parts(v); return `${p.day}/${p.month}`; };
/** 27/11 14:05 (giờ VN, 24h) */
export const fmtT = (v?: string | Date | null) => { if (!v) return DASH; const p = parts(v); return `${p.day}/${p.month} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`; };
/** 27/11/2026 14:05 */
export const fmtDT = (v?: string | Date | null) => { if (!v) return DASH; const p = parts(v); return `${p.day}/${p.month}/${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`; };

/** 'YYYY-MM-DD' theo giờ VN, lệch `offset` ngày so với hôm nay */
export const ymdVN = (offset = 0) => {
  const p = parts(new Date(Date.now() + offset * 86400000));
  return `${p.year}-${p.month}-${p.day}`;
};

/** Giá trị cho <input type="datetime-local"> theo giờ VN */
export const toLocalInput = (v: string | Date) => {
  const p = parts(v);
  return `${p.year}-${p.month}-${p.day}T${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};
/** Ngược lại: giá trị datetime-local (giờ VN) -> ISO */
export const fromLocalInput = (s: string) => new Date(s + ':00+07:00').toISOString();

/** Mã hiển thị: CV-0012 */
export const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, '0')}`;

/** Bỏ dấu + chữ thường, để tìm kiếm không phân biệt dấu */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
