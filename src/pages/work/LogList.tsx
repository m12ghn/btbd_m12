import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { fmtDT } from '../../lib/fmt';
import { FIELD_LABEL, STATUS, TASK_TYPES, WAREHOUSES, label } from './constants';

type Log = { id: number; action: string; changes: Record<string, { old: unknown; new: unknown }> | null; changed_at: string; changer: { full_name: string | null; email: string } | null };

const ACTION: Record<string, string> = { create: 'Tạo', edit: 'Sửa', complete: 'Hoàn tất', reopen: 'Mở lại' };

const show = (field: string, v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (field === 'task_type') return label(TASK_TYPES, String(v));
  if (field === 'warehouse') return label(WAREHOUSES, String(v));
  if (field === 'started_at' || field === 'ended_at') return fmtDT(String(v));
  if (field === 'status') return STATUS[String(v)]?.[0] ?? String(v);
  if (field === 'media') return `${(v as unknown[]).length} file`;
  return String(v);
};

/** Lưu vết (§9), hiện ở cuối trang chi tiết */
export default function LogList({ reportId }: { reportId: string }) {
  const [logs, setLogs] = useState<Log[]>([]);
  useEffect(() => {
    supabase.from('work_report_logs')
      .select('id, action, changes, changed_at, changer:profiles!work_report_logs_changed_by_fkey(full_name, email)')
      .eq('report_id', reportId).order('changed_at', { ascending: false })
      .then(({ data }) => setLogs((data as unknown as Log[]) ?? []));
  }, [reportId]);
  if (!logs.length) return null;
  return (
    <div className="logs">
      <h4>Lịch sử thay đổi</h4>
      {logs.map((l) => (
        <div key={l.id} className="log">
          <div className="small"><b>{ACTION[l.action] ?? l.action}</b> · {l.changer?.full_name || l.changer?.email} · {fmtDT(l.changed_at)}</div>
          {l.changes && l.action === 'edit' && (
            <ul className="small muted">
              {Object.entries(l.changes).map(([f, c]) => (
                <li key={f}>{FIELD_LABEL[f] ?? f}: {show(f, c.old)} → {show(f, c.new)}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
