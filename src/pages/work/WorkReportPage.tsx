import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { TASK_TYPES, WAREHOUSES, fmt, label, type WorkReport } from './constants';
import WorkForm from './WorkForm';
import MediaGrid from './MediaGrid';

type Person = { full_name: string | null; email: string } | null;
type Row = WorkReport & { creator: Person; completer: Person };

const who = (p: Person) => p?.full_name || p?.email?.split('@')[0] || '';

export default function WorkReportPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<'doing' | 'done' | ''>('doing');
  const [warehouse, setWarehouse] = useState('');
  const [form, setForm] = useState<{ report?: WorkReport } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from('work_reports')
      .select('*, creator:profiles!work_reports_created_by_fkey(full_name,email), completer:profiles!work_reports_completed_by_fkey(full_name,email)')
      .order('started_at', { ascending: false }).limit(200);
    if (status) q = q.eq('status', status);
    if (warehouse) q = q.eq('warehouse', warehouse);
    const { data, error } = await q;
    setErr(error?.message ?? null);
    setRows((data as unknown as Row[]) ?? []);
    setLoading(false);
  }, [status, warehouse]);

  useEffect(() => { load(); }, [load]);

  const complete = async (r: Row) => {
    if (!confirm(`Hoàn tất công việc #${r.code}?`)) return;
    const { error } = await supabase.from('work_reports').update({ status: 'done' }).eq('id', r.id);
    if (error) return alert('Lỗi: ' + error.message);
    load();
  };

  return (
    <div>
      <div className="page-head">
        <h2>Báo cáo công việc</h2>
        <button className="btn primary" onClick={() => setForm({})}>+ Tạo công việc</button>
      </div>

      <div className="filters">
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="doing">Đang làm</option>
          <option value="done">Hoàn tất</option>
          <option value="">Tất cả trạng thái</option>
        </select>
        <select className="input" value={warehouse} onChange={(e) => setWarehouse(e.target.value)}>
          <option value="">Tất cả kho</option>
          {WAREHOUSES.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
        </select>
      </div>

      {err && <p className="error">{err}</p>}
      {loading ? <p className="muted">Đang tải…</p> : rows.length === 0 ? <p className="muted">Chưa có công việc.</p> : (
        <div className="list">
          {rows.map((r) => (
            <div key={r.id} className="card wr">
              <div className="wr-top">
                <span className={'badge ' + r.status}>{r.status === 'done' ? 'Hoàn tất' : 'Đang làm'}</span>
                <span className="small muted">#{r.code} · {label(WAREHOUSES, r.warehouse)}</span>
                <span className="wr-actions">
                  <button className="icon-btn" title="Sửa" onClick={() => setForm({ report: r })}>✏️</button>
                  {r.status === 'doing' && <button className="btn small-btn" onClick={() => complete(r)}>✔ Hoàn tất</button>}
                </span>
              </div>
              <div className="wr-type">{label(TASK_TYPES, r.task_type)}</div>
              <div className="wr-content" onClick={() => setOpenId(openId === r.id ? null : r.id)}>{r.content}</div>
              <div className="small muted">
                Bắt đầu {fmt(r.started_at)} · {who(r.creator)}
                {(r.asset_code || r.error_code) && <> · MMTB {r.asset_code || '—'} · Lỗi {r.error_code || '—'}</>}
                {r.media.length > 0 && <> · 📎 {r.media.length}</>}
              </div>
              {r.status === 'done' && <div className="small muted">Hoàn tất {fmt(r.completed_at)} · {who(r.completer)}</div>}
              {openId === r.id && (
                <div className="wr-detail">
                  <p><b>Nguyên nhân & biện pháp:</b><br />{r.cause_action}</p>
                  <MediaGrid items={r.media} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {form && <WorkForm report={form.report} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
    </div>
  );
}
