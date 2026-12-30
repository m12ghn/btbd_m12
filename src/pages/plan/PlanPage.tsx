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
import { Calendar } from './PlanViews';
import PlanForm from './PlanForm';
import { onDuty, parseShiftCsv, type Shift } from './shifts';

type Task = {
  id: string; plan_date: string; event: string | null; area: string | null; device: string | null; task: string;
  staff: string | null; materials: string | null; note: string | null; sheet_progress: string | null;
  dirty: boolean; done_at: string | null; report: { code: number } | null; doer: { full_name: string | null } | null;
};
type View = 'day' | 'week' | 'month' | 'late';
const VIEWS: [View, string][] = [['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Lịch tháng'], ['late', 'Trễ hạn']];
const PLAN_START = '2027-01-01';
const SELECT = 'id,plan_date,event,area,device,task,staff,materials,note,sheet_progress,dirty,done_at,report:work_reports(code),doer:profiles!plan_tasks_done_by_fkey(full_name)';

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Khoảng ngày của chế độ xem (tuần Thứ 2 → Chủ nhật). */
function range(view: View, day: string): [string, string] {
  const d = new Date(`${day}T00:00:00Z`);
  if (view === 'week') {
    const a = new Date(d); a.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const b = new Date(a); b.setUTCDate(a.getUTCDate() + 6);
    return [iso(a), iso(b)];
  }
  if (view === 'month') return [`${day.slice(0, 7)}-01`, iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))];
  return [day, day];
}
const isDone = (t: Task) => !!t.done_at || /ho[aà]n th[aà]nh|đã xong|^x$/i.test(t.sheet_progress ?? '');

export default function PlanPage() {
  const { profile } = useAuth();
  const ask = useDialog();
  const [msg, setMsg] = useMsg();
  const today = ymdVN(0);
  const [view, setView] = useState<View>('month') // mở mặc định dạng lịch;
  const [day, setDay] = useState(today < PLAN_START ? PLAN_START : today);
  const [rows, setRows] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Task | null>(null);
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const [event, setEvent] = useState(''); // '' = tất cả; chọn event thì xem cả đợt
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [options, setOptions] = useState<{ events: string[]; areas: string[] }>({ events: [], areas: [] });
  const [version, setVersion] = useState(0); // tăng để tải lại sau khi đồng bộ sheet
  const [from, to] = range(view, day);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from('plan_tasks').select(SELECT).eq('warehouse', 'HCM20').eq('active', true).order('plan_date').order('area').order('device').limit(1000);
    if (event) q = q.eq('event', event);
    else q = view === 'late' ? q.lt('plan_date', ymdVN(0)).is('done_at', null) : q.gte('plan_date', from).lte('plan_date', to);
    const { data, error } = await q;
    setLoadErr(error?.message ?? null);
    const list = (data as unknown as Task[]) ?? [];
    setRows(view === 'late' && !event ? list.filter((t) => !isDone(t)) : list);
    setLoading(false);
  }, [view, from, to, event, version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    supabase.from('plan_shifts').select('work_date,name,shift').order('work_date', { ascending: false }).limit(1000)
      .then(({ data }) => setShifts(((data ?? []) as Shift[]).slice().sort((a, b) => a.name.localeCompare(b.name, 'vi'))));
  }, [version]);

  useEffect(() => {
    supabase.from('plan_tasks').select('event,area').eq('warehouse', 'HCM20').eq('active', true).order('plan_date').limit(1000).then(({ data }) => {
      const uniq = (k: 'event' | 'area') => [...new Set((data ?? []).map((r) => r[k] as string).filter(Boolean))];
      setOptions({ events: uniq('event'), areas: uniq('area') });
    });
  }, [version]);

  const pull = useCallback(async (manual: boolean) => {
    setBusy(true);
    const err = await planSync();
    setBusy(false);
    if (err && manual) setMsg({ ok: false, t: `Chưa tải được kế hoạch từ sheet: ${err}` });
    else if (!err) { if (manual) setMsg({ ok: true, t: 'Đã tải kế hoạch mới nhất từ sheet' }); setVersion((v) => v + 1); }
  }, [setMsg]);

  // tự tải từ sheet khi mở trang (một lần)
  useEffect(() => { pull(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // lấy thay đổi từ sheet 5 phút một lần khi đang mở trang
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === 'visible') pull(false); }, 5 * 60_000);
    return () => clearInterval(id);
  }, [pull]);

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

  const saved = async () => {
    setEdit(null);
    const err = await planSync();
    setMsg({ ok: true, t: 'Đã lưu công việc' + (err ? ` trong app — chưa ghi lên sheet: ${err}` : ' và ghi lên sheet') });
    setVersion((v) => v + 1);
  };

  const importShifts = async (file: File) => {
    setBusy(true);
    const list = parseShiftCsv(await file.text());
    const { error } = list.length
      ? await supabase.rpc('save_shifts', { p_rows: list })
      : { error: { message: 'file không đúng mẫu lịch trực' } };
    setBusy(false);
    setMsg(error ? { ok: false, t: `Nạp lịch trực lỗi: ${error.message}` } : { ok: true, t: `Đã nạp lịch trực: ${new Set(list.map((s) => s.name)).size} người, ${new Set(list.map((s) => s.work_date)).size} ngày` });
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
  const shown = view === 'month' && !event ? rows.filter((t) => t.plan_date === day) : rows;
  const sub = event
    ? <>Event {event} · xong {done}/{rows.length}{rows.length > 0 && ` (${Math.round((done / rows.length) * 100)}%)`}</>
    : view === 'late'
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
          {canAccess(profile, 'work.create') && (
            <label className="btn">⇪ Lịch trực
              <input type="file" accept=".csv,text/csv" hidden disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importShifts(f); }} />
            </label>
          )}
          {canAccess(profile, 'work.create') && <button className="btn primary" onClick={() => setEdit('new')}>+ Thêm công việc</button>}
          <button className="btn" disabled={busy} onClick={() => pull(true)}>{busy ? 'Đang tải…' : '↻ Tải từ sheet'}</button>
        </>} />
      <div className="plan-bar">
        <label className="field">Xem theo
          <select className="input" value={view} disabled={!!event} onChange={(e) => setView(e.target.value as View)}>
            {VIEWS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="field">Event
          <select className="input" value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">Tất cả</option>
            {options.events.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        {view !== 'late' && !event && <input type="date" className="input" aria-label="Chọn ngày" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />}
      </div>

      <Msg m={msg} />

      {loadErr ? <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
        : loading && rows.length === 0 ? <div className="card skeleton" />
        : (<>
        {view === 'month' && !event && <Calendar rows={rows} isDone={isDone} today={today} day={day} onPick={setDay} />}
        {shown.length === 0 ? <EmptyState>{view === 'late' && !event ? 'Không có việc trễ hạn.' : view === 'month' && !event ? `Ngày ${fmtD(day)} không có việc.` : 'Không có việc nào trong khoảng này.'}</EmptyState>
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
                      <td data-l="Trạng thái"><span className={'tag ' + (ok ? 'ok' : late ? 'bad' : 'warn')}>{ok ? 'Xong' : late ? 'Trễ' : 'Chưa làm'}</span>{t.dirty && <div className="small muted">Chờ ghi sheet</div>}</td>
                      <td data-l="Thiết bị">{t.device}<div className="small muted">{[t.area, t.event].filter(Boolean).join(' · ')}</div></td>
                      <td data-l="Công việc" className="wr-main">
                        <div className="pre">{t.task}</div>
                        {(t.materials || t.note) && <div className="small muted">{[t.materials && `Vật tư: ${t.materials}`, t.note].filter(Boolean).join(' · ')}</div>}
                        {t.report && <div className="small muted">{code('CV', t.report.code)}{t.doer?.full_name && ` · ${t.doer.full_name}`}</div>}
                      </td>
                      <td data-l="Nhân sự">{t.staff || (onDuty(shifts, t.plan_date, t.area)
                        ? <>{onDuty(shifts, t.plan_date, t.area)}<div className="small muted">theo lịch trực</div></> : '—')}</td>
                      <td className="row-actions">
                        {!ok && canAccess(profile, 'work.create') && <button className="btn ok-btn" onClick={() => setReport(t)}>✔ Hoàn thành</button>}
                        {canAccess(profile, 'work.create') && <button className="icon-btn" title="Sửa" aria-label={`Sửa ${t.task} ngày ${fmtD(t.plan_date)}`} onClick={() => setEdit(t)}>✏️</button>}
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

      {edit && (
        <PlanForm task={edit === 'new' ? null : edit} day={day} event={event} events={options.events} areas={options.areas}
          onClose={() => setEdit(null)} onSaved={saved} />
      )}

      {report && (
        <WorkForm
          prefill={{ taskType: BTBD_TYPE, warehouse: 'HCM20', content: [report.task, [report.area, report.device].filter(Boolean).join(': ')].filter(Boolean).join(' — '), assetCode: report.device ?? '' }}
          onClose={() => setReport(null)}
          onSaved={(text, ok, id) => { const t = report; setReport(null); setMsg({ ok, t: text }); if (id) finish(t, id, text, ok); }} />
      )}
    </div>
  );
}
