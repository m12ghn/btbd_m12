import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fmtD, ymdVN } from '../../lib/fmt';
import { canAccess } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import PageHead from '../../components/PageHead';
import EmptyState, { NoAccess } from '../../components/EmptyState';
import Msg, { useMsg } from '../../components/Msg';
import { useDialog } from '../../components/Dialog';
import WorkForm from '../work/WorkForm';
import { BTBD_TYPE } from '../work/constants';
import { planSync } from './sync';
import { parsePlanCsv } from './csv';
import { Calendar, Gantt } from './PlanViews';

type Task = {
  id: string; plan_date: string; event: string | null; area: string | null; device: string | null; task: string;
  staff: string | null; materials: string | null; note: string | null; sheet_progress: string | null;
  done_at: string | null; report: { code: number } | null; doer: { full_name: string | null } | null;
};
type View = 'day' | 'week' | 'cal' | 'gantt' | 'late';
const VIEWS: [View, string][] = [['day', 'Ngày'], ['week', 'Tuần'], ['cal', 'Lịch'], ['gantt', 'Gantt'], ['late', 'Trễ hạn']];
const PLAN_START = '2027-01-01';
const SELECT = 'id,plan_date,event,area,device,task,staff,materials,note,sheet_progress,done_at,report:work_reports(code),doer:profiles!plan_tasks_done_by_fkey(full_name)';

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Khoảng ngày của chế độ xem (tuần Thứ 2 → Chủ nhật). */
function range(view: View, day: string): [string, string] {
  const d = new Date(`${day}T00:00:00Z`);
  if (view === 'week') {
    const a = new Date(d); a.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const b = new Date(a); b.setUTCDate(a.getUTCDate() + 6);
    return [iso(a), iso(b)];
  }
  if (view === 'gantt') return [`${day.slice(0, 4)}-01-01`, `${day.slice(0, 4)}-12-31`];
  if (view === 'cal') return [`${day.slice(0, 7)}-01`, iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))];
  return [day, day];
}
const isDone = (t: Task) => !!t.done_at || /ho[aà]n th[aà]nh|đã xong|^x$/i.test(t.sheet_progress ?? '');

export default function PlanPage() {
  const { profile } = useAuth();
  const ask = useDialog();
  const [msg, setMsg] = useMsg();
  const today = ymdVN(0);
  const [view, setView] = useState<View>('week');
  const [day, setDay] = useState(today < PLAN_START ? PLAN_START : today);
  const [rows, setRows] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Task | null>(null);
  const [version, setVersion] = useState(0); // tăng để tải lại sau khi đồng bộ sheet
  const [from, to] = range(view, day);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from('plan_tasks').select(SELECT).eq('warehouse', 'HCM20').eq('active', true).order('plan_date').order('area').order('device').limit(1000);
    q = view === 'late' ? q.lt('plan_date', ymdVN(0)).is('done_at', null) : q.gte('plan_date', from).lte('plan_date', to);
    const { data, error } = await q;
    setLoadErr(error?.message ?? null);
    const list = (data as unknown as Task[]) ?? [];
    setRows(view === 'late' ? list.filter((t) => !isDone(t)) : list);
    setLoading(false);
  }, [view, from, to, version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const pull = useCallback(async (manual: boolean) => {
    setBusy(true);
    const err = await planSync();
    setBusy(false);
    if (err && manual) setMsg({ ok: false, t: `Chưa tải được kế hoạch từ sheet: ${err}` });
    else if (!err) { if (manual) setMsg({ ok: true, t: 'Đã tải kế hoạch mới nhất từ sheet' }); setVersion((v) => v + 1); }
  }, [setMsg]);

  // tự tải từ sheet khi mở trang (một lần)
  useEffect(() => { pull(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!canAccess(profile, 'plan.view')) return <NoAccess />;

  /** Nạp kế hoạch từ file CSV (dùng khi sheet chưa đồng bộ được). */
  const importCsv = async (file: File) => {
    setBusy(true);
    const list = parsePlanCsv(await file.text());
    const { error } = list.length
      ? await supabase.rpc('sync_plan', { p_warehouse: 'HCM20', p_rows: list })
      : { error: { message: 'file không đúng mẫu LICH_NGAY_TUAN' } };
    setBusy(false);
    setMsg(error ? { ok: false, t: `Nạp kế hoạch lỗi: ${error.message}` } : { ok: true, t: `Đã nạp ${list.length} việc từ ${file.name}` });
    if (!error) setVersion((v) => v + 1);
  };

  const finish = async (t: Task, reportId: string, text: string, good: boolean) => {
    const { error } = await supabase.rpc('plan_set_done', { p_id: t.id, p_done: true, p_report: reportId });
    if (error) return setMsg({ ok: false, t: `Đã tạo báo cáo nhưng chưa đánh dấu việc: ${error.message}` });
    const warn = await planSync(t.id);
    setMsg({ ok: good, t: `${text}. Đã đánh dấu việc hoàn thành` + (warn ? ` — chưa ghi lên sheet kế hoạch: ${warn}` : '') });
    load();
  };

  const undo = async (t: Task) => {
    const ok = await ask({ title: 'Bỏ đánh dấu hoàn thành?', body: `${t.task}. Báo cáo đã tạo vẫn được giữ.`, ok: 'Bỏ đánh dấu' });
    if (ok === false) return;
    const { error } = await supabase.rpc('plan_set_done', { p_id: t.id, p_done: false });
    if (error) return setMsg({ ok: false, t: `Bỏ đánh dấu lỗi: ${error.message}` });
    const warn = await planSync(t.id);
    setMsg({ ok: true, t: 'Đã bỏ đánh dấu' + (warn ? ` — chưa ghi lên sheet kế hoạch: ${warn}` : '') });
    load();
  };

  const done = rows.filter(isDone).length;
  const shown = view === 'cal' ? rows.filter((t) => t.plan_date === day) : rows;
  const sub = view === 'late'
    ? <>Việc trước hôm nay chưa hoàn thành · {rows.length} việc</>
    : <>Kho HCM20 · {fmtD(from)}{from !== to && <> – {fmtD(to)}</>} · xong {done}/{rows.length}{rows.length > 0 && ` (${Math.round((done / rows.length) * 100)}%)`}</>;

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Kế hoạch" title="Kế hoạch BTBD" sub={sub}
        actions={<>
          {canAccess(profile, 'work.create') && (
            <label className="btn">⇪ Nạp từ CSV
              <input type="file" accept=".csv,text/csv" hidden disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importCsv(f); }} />
            </label>
          )}
          <button className="btn" disabled={busy} onClick={() => pull(true)}>{busy ? 'Đang tải…' : '↻ Tải từ sheet'}</button>
        </>} />
      <div className="plan-bar">
        <div className="seg" role="radiogroup" aria-label="Chế độ xem">
          {VIEWS.map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className={'seg-btn ' + (view === v ? 'on' : '')} onClick={() => setView(v)}>{l}</button>
          ))}
        </div>
        {view !== 'late' && <input type="date" className="input" aria-label="Chọn ngày" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />}
      </div>

      <Msg m={msg} />

      {loadErr ? <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
        : loading && rows.length === 0 ? <div className="card skeleton" />
        : view === 'gantt' && rows.length > 0 ? (
          <Gantt rows={rows} isDone={isDone} today={today} year={Number(day.slice(0, 4))} onPick={(d) => { setDay(d); setView('week'); }} />
        ) : (<>
        {view === 'cal' && <Calendar rows={rows} isDone={isDone} today={today} day={day} onPick={setDay} />}
        {shown.length === 0 ? <EmptyState>{view === 'late' ? 'Không có việc trễ hạn.' : view === 'cal' ? `Ngày ${fmtD(day)} không có việc.` : 'Không có việc nào trong khoảng này.'}</EmptyState>
        : (
          <div className="vt-wrap">
            <table className="tbl wr-tbl">
              <thead><tr><th>Ngày</th><th>Trạng thái</th><th>Khu vực / Thiết bị</th><th>Công việc</th><th>Nhân sự</th><th></th></tr></thead>
              <tbody>
                {shown.map((t) => {
                  const ok = isDone(t);
                  const late = !ok && t.plan_date < today;
                  return (
                    <tr key={t.id}>
                      <td data-l="Ngày" className="nowrap">{fmtD(t.plan_date)}</td>
                      <td data-l="Trạng thái"><span className={'tag ' + (ok ? 'ok' : late ? 'bad' : 'warn')}>{ok ? 'Xong' : late ? 'Trễ' : 'Chưa làm'}</span></td>
                      <td data-l="Thiết bị">{t.device}<div className="small muted">{[t.area, t.event].filter(Boolean).join(' · ')}</div></td>
                      <td data-l="Công việc" className="wr-main">
                        <div className="pre">{t.task}</div>
                        {(t.materials || t.note) && <div className="small muted">{[t.materials && `Vật tư: ${t.materials}`, t.note].filter(Boolean).join(' · ')}</div>}
                        {t.report && <div className="small muted">{code('CV', t.report.code)}{t.doer?.full_name && ` · ${t.doer.full_name}`}</div>}
                      </td>
                      <td data-l="Nhân sự">{t.staff || '—'}</td>
                      <td className="row-actions">
                        {!ok && canAccess(profile, 'work.create') && <button className="btn ok-btn" onClick={() => setReport(t)}>✔ Hoàn thành</button>}
                        {t.done_at && <button className="link" onClick={() => undo(t)}>Bỏ đánh dấu</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </>)}

      {report && (
        <WorkForm
          prefill={{ taskType: BTBD_TYPE, warehouse: 'HCM20', content: [report.task, [report.area, report.device].filter(Boolean).join(': ')].filter(Boolean).join(' — '), assetCode: report.device ?? '' }}
          onClose={() => setReport(null)}
          onSaved={(text, ok, id) => { const t = report; setReport(null); setMsg({ ok, t: text }); if (id) finish(t, id, text, ok); }} />
      )}
    </div>
  );
}
