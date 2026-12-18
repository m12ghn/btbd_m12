import { supabase } from './supabase';

/** Ẩn / hiện lại 1 báo cáo hoặc ticket (chỉ dev; RLS + trigger chặn người khác). Trả thông báo lỗi hoặc null. */
export async function setHidden(table: 'work_reports' | 'shift_issues', id: string, hide: boolean): Promise<string | null> {
  const { error } = await supabase.from(table).update({ hidden_at: hide ? new Date().toISOString() : null }).eq('id', id);
  return error ? error.message : null;
}
