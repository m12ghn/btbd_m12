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
