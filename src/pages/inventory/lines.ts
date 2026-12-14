import { supabase } from '../../lib/supabase';
import { num, type Line } from './types';
import type { MediaItem } from '../work/constants';

/** Lỗi của các dòng vật tư (null = hợp lệ). Xuất thì không được quá tồn. */
export function linesError(lines: Line[], kind: 'in' | 'out'): string | null {
  if (!lines.length) return 'Thêm ít nhất 1 vật tư';
  for (const l of lines) {
    const n = num(l.qtyNew), u = num(l.qtyUsed);
    if (n < 0 || u < 0 || n + u <= 0) return `Nhập số lượng cho ${l.item.code}`;
    if (kind === 'out' && (n > l.item.stock_new || u > l.item.stock_used))
      return `${l.item.code} không đủ tồn (New ${l.item.stock_new}, Like New ${l.item.stock_used})`;
  }
  return null;
}

/** Ghi các dòng thành phiếu nhập/xuất (1 lệnh insert: lỗi 1 dòng thì không ghi dòng nào). Trả về lỗi hoặc null. */
export async function saveMoves(lines: Line[], common: {
  kind: 'in' | 'out'; moved_at: string; person: string | null; purpose: string | null; note: string | null;
  media?: MediaItem[]; report_id?: string | null;
}): Promise<string | null> {
  const rows = lines.map((l) => ({
    ...common, media: common.media ?? [], item_code: l.item.code,
    qty_new: num(l.qtyNew), qty_used: num(l.qtyUsed), price: l.price.trim() ? num(l.price) : null,
  }));
  const { error } = await supabase.from('stock_moves').insert(rows);
  return error?.message ?? null;
}
