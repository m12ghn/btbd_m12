/** Dự báo đặt hàng theo tốc độ xuất kho thực tế (không tính phiếu "Điều chỉnh tồn"). */
export type Out = { item_code: string; qty_new: number; qty_used: number; moved_at: string };
export type Forecast = {
  perMonth: number; times: number; reorderAt: number; suggest: number; daysLeft: number;
  level: 'now' | 'soon' | 'ok';
};

const DAY = 86400000;

/**
 * Mốc đặt hàng = tiêu thụ trong thời gian chờ hàng + dự phòng.
 * Dự phòng = số lớn hơn giữa một nửa mức chờ hàng và trung bình một lần xuất (phụ tùng xuất thưa nhưng theo cụm).
 * @param periodDays số ngày dùng để tính tốc độ (tối thiểu 90 để vài lần xuất gần nhau không thổi phồng)
 */
export function forecast(stock: number, outs: Out[], periodDays: number, leadDays: number, coverDays: number): Forecast | null {
  const qty = outs.reduce((s, m) => s + Number(m.qty_new) + Number(m.qty_used), 0);
  if (!qty) return null;
  const perDay = qty / Math.max(periodDays, 90);
  const lead = perDay * leadDays;
  const reorderAt = Math.ceil(lead + Math.max(lead * 0.5, qty / outs.length));
  const level = stock <= reorderAt ? 'now' : stock <= reorderAt + perDay * 30 ? 'soon' : 'ok';
  return {
    perMonth: perDay * 30, times: outs.length, reorderAt, level,
    suggest: level === 'ok' ? 0 : Math.max(0, Math.ceil(perDay * coverDays + reorderAt - stock)),
    daysLeft: Math.floor(stock / perDay),
  };
}

export const periodDays = (outs: Out[], now = Date.now()) =>
  outs.length ? Math.ceil((now - Math.min(...outs.map((m) => Date.parse(m.moved_at)))) / DAY) : 0;
