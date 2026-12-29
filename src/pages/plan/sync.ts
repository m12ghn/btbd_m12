import { supabase } from '../../lib/supabase';

/** Không truyền id: tải kế hoạch từ sheet về app. Có id: ghi tiến độ việc đó lên sheet. Trả lỗi hoặc null. */
export async function planSync(id?: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'hết phiên đăng nhập';
  try {
    const res = await fetch('/api/plan-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(id ? { id } : {}),
    });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.ok ? null : j.error || `lỗi máy chủ (${res.status})`;
  } catch {
    return 'mất kết nối mạng';
  }
}
