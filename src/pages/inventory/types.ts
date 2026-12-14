export type Stock = {
  code: string; name: string; model: string | null; brand: string | null; unit: string | null; in_hcm20: boolean;
  total_in: number; total_out: number; stock_new: number; stock_used: number; stock: number;
};

export type Line = { item: Stock; qtyNew: string; qtyUsed: string; price: string };

export type Move = {
  id: string; seq: number; item_code: string; kind: 'in' | 'out'; qty_new: number; qty_used: number; price: number | null;
  moved_at: string; person: string | null; purpose: string | null; note: string | null; media: { path: string; type: 'image' | 'video'; name: string }[];
  report_id: string | null; source: 'app' | 'import'; created_by: string | null;
  item: { name: string; model: string | null; brand: string | null; unit: string | null } | null;
};

export const PURPOSES = ['Bảo dưỡng', 'Sửa chữa sự cố', 'Lắp mới', 'Khác'];
export const KIND_LABEL: Record<string, [string, string]> = { in: ['Nhập', 'ok'], out: ['Xuất', 'warn'] };
export const num = (s: string) => Number(s.replace(',', '.')) || 0;
