import { supabase } from './supabase';

const KEY = 'btbd-catalog-sync';
const EVERY = 30 * 60 * 1000;

/** Tự cập nhật danh mục Mã MMTB từ tab Machine List (tối đa 30 phút/lần trên mỗi máy). Lỗi thì bỏ qua, không làm phiền người dùng. */
export async function autoSyncCatalog(): Promise<void> {
  try {
    if (Date.now() - Number(localStorage.getItem(KEY) || 0) < EVERY) return;
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    localStorage.setItem(KEY, String(Date.now()));
    await fetch('/api/catalog-sync', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch { /* bỏ qua */ }
}
