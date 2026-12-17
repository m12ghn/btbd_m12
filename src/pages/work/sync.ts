import { supabase } from '../../lib/supabase';

/** Đẩy 1 phiếu sang Google Sheet qua api/acceptance-sync. Trả về null nếu thành công, ngược lại là lý do lỗi. */
export async function syncToSheet(id: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'hết phiên đăng nhập';
  try {
    const res = await fetch('/api/acceptance-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.ok ? null : j.error || `lỗi máy chủ (${res.status})`;
  } catch {
    return 'mất kết nối mạng';
  }
}

export type SheetSyncResult = { ok: boolean; error?: string; plan?: Record<string, unknown>; created?: number; linked?: number; pushed?: number; remaining?: number };

/** Đồng bộ hai chiều với tab DATA (api/sheet-sync). mode: plan = chỉ xem trước. */
export async function sheetSync(mode: 'plan' | 'import' | 'push'): Promise<SheetSyncResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: 'hết phiên đăng nhập' };
  try {
    const res = await fetch('/api/sheet-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode, limit: 600 }),
    });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.ok ? j : { ok: false, error: j.error || `lỗi máy chủ (${res.status})` };
  } catch {
    return { ok: false, error: 'mất kết nối mạng' };
  }
}

/** Tự đẩy 1 báo cáo vào tab DATA của Google Sheet (thêm dòng mới hoặc cập nhật dòng cũ) qua api/work-sync. */
export async function syncToData(id: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'hết phiên đăng nhập';
  try {
    const res = await fetch('/api/work-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.ok ? null : j.error || `lỗi máy chủ (${res.status})`;
  } catch {
    return 'mất kết nối mạng';
  }
}

/** Đẩy một báo cáo vào mọi sheet liên quan (DATA, và tab nghiệm thu nếu là phiếu BTBD). */
export async function syncReport(id: string, btbd: boolean): Promise<string | null> {
  const a = await syncToData(id);
  const b = btbd ? await syncToSheet(id) : null;
  return a || b;
}
