import { supabase } from '../../lib/supabase';

/** Ghi 1 ticket (sự vụ/công việc) lên Google Sheet qua api/issue-sync. Trả null nếu thành công, ngược lại là lý do lỗi. */
export async function syncIssue(id: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'hết phiên đăng nhập';
  try {
    const res = await fetch('/api/issue-sync', {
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

/** Câu báo thêm khi lưu được nhưng chưa ghi được lên sheet. */
export const syncWarn = (err: string | null) => (err ? ` — chưa ghi lên Google Sheet: ${err}` : '');

/** Ghi lại toàn bộ ticket hiện có lên Google Sheet (dùng 1 lần cho ticket cũ; ghi đè đúng dòng theo ID). */
export async function syncAllIssues(): Promise<{ ok: number; fail: number; first: string | null }> {
  const { data } = await supabase.from('shift_issues').select('id').order('code');
  let ok = 0, fail = 0; let first: string | null = null;
  for (const r of data ?? []) {
    const e = await syncIssue(r.id as string);
    if (e) { fail++; first ??= e; } else ok++;
  }
  return { ok, fail, first };
}
