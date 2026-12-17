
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
