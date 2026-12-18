import { Fragment, useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fmtD, fmtDT, fmtT, ymdVN } from '../../lib/fmt';
import { canAccess } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import PageHead from '../../components/PageHead';
import FilterBar, { useUrlFilters, type Filters } from '../../components/FilterBar';
import TableTools, { type XlsxCol } from '../../components/TableTools';
import EmptyState, { NoAccess } from '../../components/EmptyState';
import Msg, { useMsg } from '../../components/Msg';
import { useDialog } from '../../components/Dialog';
import { BTBD_TYPE, REPORT_GROUPS, SUMMARY_SHEET_EMBED, SUMMARY_SHEET_URL, hasSplitFields, STATUS, TASK_TYPES, WAREHOUSES, label, type WorkReport } from './constants';
import { sheetSync, syncReport } from './sync';
import { setHidden } from '../../lib/hide';
import WorkForm from './WorkForm';
import MediaGrid from './MediaGrid';

type Person = { full_name: string | null; email: string } | null;
type Row = WorkReport & { creator: Person; completer: Person };

const who = (p: Person) => p?.full_name || p?.email?.split('@')[0] || '—';
const SELECT = '*, creator:profiles!work_reports_created_by_fkey(full_name,email), completer:profiles!work_reports_completed_by_fkey(full_name,email)';

// Trang theo dõi: mặc định 7 ngày, TÍNH CẢ HÔM NAY (§3), trạng thái Đang làm
const DEFAULTS: Filters = { from: ymdVN(-6), to: ymdVN(0), q: '', status: '', warehouse: '', group: '', type: '' };

function buildQuery(f: Filters, count: boolean) {
  let q = supabase.from('work_reports').select(SELECT, count ? { count: 'exact' } : undefined)
    .gte('started_at', `${f.from}T00:00:00+07:00`)
    .lte('started_at', `${f.to}T23:59:59.999+07:00`)
    .order('started_at', { ascending: false });
  if (f.status) q = q.eq('status', f.status);
  if (f.warehouse) q = q.eq('warehouse', f.warehouse);
  if (f.type) q = q.eq('task_type', f.type);
  if (f.group) q = q.in('task_type', TASK_TYPES.filter((t) => t.group === f.group).map((t) => t.value));
  const s = f.q.trim();
  if (s) {
    const m = s.match(/^cv-?0*(\d+)$/i);
    if (m) q = q.eq('code', Number(m[1]));
    else {
      const v = s.replace(/[,()%*\\]/g, ' ');
      q = q.or(`content.ilike.%${v}%,voting_code.ilike.%${v}%,machine.ilike.%${v}%,staff_name.ilike.%${v}%,asset_code.ilike.%${v}%,error_code.ilike.%${v}%,cause_action.ilike.%${v}%,cause.ilike.%${v}%,measure.ilike.%${v}%,remedy.ilike.%${v}%`);
    }
  }
  return q;
}

const XLSX: XlsxCol<Row>[] = [
  { header: 'Mã', value: (r) => code('CV', r.code), width: 10 },
  { header: 'Trạng thái', value: (r) => STATUS[r.status][0], width: 12 },
  { header: 'Loại hình', value: (r) => label(TASK_TYPES, r.task_type), width: 40 },
  { header: 'Kho', value: (r) => label(WAREHOUSES, r.warehouse), width: 12 },
  { header: 'Bắt đầu', value: (r) => fmtDT(r.started_at), width: 17 },
  { header: 'Kết thúc', value: (r) => (r.ended_at ? fmtDT(r.ended_at) : ''), width: 17 },
  { header: 'Mã số phiếu', value: (r) => r.voting_code, width: 14 },
  { header: 'Máy móc thiết bị', value: (r) => r.machine, width: 28 },
  { header: 'Nhân viên bảo trì', value: (r) => r.staff_name, width: 22 },
  { header: 'Mã MMTB', value: (r) => r.asset_code, width: 14 },
  { header: 'Mã lỗi', value: (r) => r.error_code, width: 12 },
  { header: 'Nội dung công việc', value: (r) => r.content, width: 50 },
  { header: 'Nguyên nhân & biện pháp (báo cáo cũ) / Biện pháp khắc phục (BTBD)', value: (r) => r.cause_action, width: 50 },
  { header: 'Nguyên nhân', value: (r) => r.cause, width: 50 },
  { header: 'Biện pháp thực hiện', value: (r) => r.measure, width: 50 },
  { header: 'Biện pháp khắc phục', value: (r) => r.remedy, width: 50 },
  { header: 'Người tạo', value: (r) => who(r.creator), width: 22 },
  { header: 'Hoàn tất lúc', value: (r) => (r.completed_at ? fmtDT(r.completed_at) : null), width: 17 },
  { header: 'Người hoàn tất', value: (r) => (r.completer ? who(r.completer) : null), width: 22 },
  { header: 'Số ảnh/video', value: (r) => r.media.length, width: 12 },
];

export default function WorkReportPage() {
  const { profile } = useAuth();
  const ask = useDialog();
  const [showSheet, setShowSheet] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetLog, setSheetLog] = useState('');
  const runSheetSync = async (mode: 'plan' | 'import' | 'push' | 'stt') => {
    setSheetBusy(true); setSheetLog('Đang chạy…');
    let total = 0;
    for (let i = 0; i < 12; i++) {
      const r = await sheetSync(mode);
      if (!r.ok) { setSheetLog(`Lỗi: ${r.error}`); break; }
      if (mode === 'plan') { setSheetLog(JSON.stringify(r.plan)); break; }
      if (mode === 'stt') { setSheetLog(`Đã sửa ${(r as { fixed?: number }).fixed ?? 0} ô STT, số cuối ${(r as { lastStt?: number }).lastStt}.`); break; }
      total += (r.created ?? 0) + (r.pushed ?? 0);
      setSheetLog(`${mode === 'import' ? 'Đã nhập' : 'Đã đẩy'} ${total} dòng${r.linked ? `, liên kết ${r.linked} dòng trùng` : ''}${r.remaining ? ` — còn ${r.remaining}…` : ' — xong.'}`);
      if (!r.remaining) { void load(); break; }
    }
    setSheetBusy(false);
  };
  const [filters, applyFilters] = useUrlFilters(DEFAULTS);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [form, setForm] = useState<{ report?: WorkReport } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useMsg();

  const load = useCallback(async () => {
    setLoading(true);
    const from = (page - 1) * size;
    const { data, error, count } = await buildQuery(filters, true).range(from, from + size - 1);
    setLoadErr(error?.message ?? null);
    setRows((data as unknown as Row[]) ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [filters, page, size]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [filters, size]);

  if (!canAccess(profile, 'work.view')) return <NoAccess />;

  const fetchAll = async () => {
    const out: Row[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await buildQuery(filters, false).range(i, i + 999);
      if (error) throw error;
      out.push(...((data as unknown as Row[]) ?? []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };

  const resync = async (r: Row) => {
    setBusyId(r.id);
    const err = await syncReport(r.id, r.task_type === BTBD_TYPE);
    setBusyId(null);
    setMsg(err ? { ok: false, t: `${code('CV', r.code)} chưa lên sheet: ${err}` } : { ok: true, t: `Đã ghi ${code('CV', r.code)} vào Google Sheet` });
    load();
  };

  const toggleHide = async (r: Row) => {
    const c = code('CV', r.code);
    const hide = !r.hidden_at;
    const ok = await ask(hide
      ? { title: `Ẩn ${c}?`, body: 'Người dùng thường sẽ không thấy nữa và dòng này tạm bị xóa khỏi Google Sheet. Dữ liệu vẫn nằm trong Supabase, bấm "Hiện lại" để khôi phục.', ok: 'Ẩn' }
      : { title: `Hiện lại ${c}?`, body: 'Báo cáo hiện lại cho mọi người và được ghi lại vào Google Sheet.', ok: 'Hiện lại' });
    if (ok === false) return;
    setBusyId(r.id);
    const err = await setHidden('work_reports', r.id, hide);
    const warn = err ? null : await syncReport(r.id);
    setBusyId(null);
    setMsg(err ? { ok: false, t: `${hide ? 'Ẩn' : 'Hiện'} ${c} lỗi: ${err}` }
      : { ok: true, t: `Đã ${hide ? 'ẩn' : 'hiện lại'} ${c}` + (warn ? ` — Google Sheet chưa cập nhật: ${warn}` : hide ? ' và xóa tạm khỏi Google Sheet' : ' và ghi lại vào Google Sheet') });
    load();
  };

  const complete = async (r: Row) => {
    const c = code('CV', r.code);
    const ok = await ask({ title: `Hoàn tất ${c}?`, body: r.content, ok: 'Hoàn tất' });
    if (ok === false) return;
    setBusyId(r.id);
    const { error } = await supabase.from('work_reports').update({ status: 'done' }).eq('id', r.id);
    const warn = error ? null : await syncReport(r.id, r.task_type === BTBD_TYPE);
    setBusyId(null);
    setMsg(error ? { ok: false, t: `Hoàn tất ${c} lỗi: ${error.message}` } : { ok: true, t: `Đã hoàn tất ${c}` + (warn ? ` — chưa ghi lên Google Sheet: ${warn}` : '') });
    load();
  };

  const isFiltered = JSON.stringify(filters) !== JSON.stringify(DEFAULTS);
  const sub = <>{fmtD(filters.from)} – {fmtD(filters.to)} · {filters.warehouse ? label(WAREHOUSES, filters.warehouse) : '3 kho'} · theo ngày bắt đầu, tính cả hôm nay</>;

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Báo cáo" title="Báo cáo" sub={sub}
        actions={<>
          <button className="btn" aria-expanded={showSheet} onClick={() => setShowSheet((v) => !v)}>📊 Tổng hợp báo cáo</button>
          {canAccess(profile, 'work.create') && <button className="btn primary" onClick={() => setForm({})}>+ Tạo báo cáo</button>}
        </>} />
      {showSheet && (
        <div className="card sheet-embed">
          <div className="sheet-embed-head">
            <b>Tổng hợp báo cáo (Google Sheets)</b>
            <a className="btn" href={SUMMARY_SHEET_URL} target="_blank" rel="noopener noreferrer">Mở trong Google Sheets ↗</a>
          </div>
          <iframe title="Tổng hợp báo cáo" src={SUMMARY_SHEET_EMBED} loading="lazy" />
          {canAccess(profile, 'work.create') && (
            <div className="sheet-sync">
              <button className="btn" disabled={sheetBusy} onClick={() => runSheetSync('plan')}>Xem trước đồng bộ</button>
              <button className="btn" disabled={sheetBusy} onClick={() => runSheetSync('import')}>Nhập dòng chỉ có trên sheet → app</button>
              <button className="btn" disabled={sheetBusy} onClick={() => runSheetSync('push')}>Đẩy phiếu app chưa có → sheet</button>
              {canAccess(profile, 'record.hide') && <button className="btn" disabled={sheetBusy} onClick={() => runSheetSync('stt')}>Đánh lại STT cuối tab DATA</button>}
              {sheetLog && <span className="small" role="status">{sheetLog}</span>}
            </div>
          )}
          <span className="small muted">Cần đăng nhập Google tài khoản đã được chia sẻ file. Không hiện thì bấm "Mở trong Google Sheets".</span>
        </div>
      )}

      <div className="stickytop">
        <FilterBar value={filters} defaults={DEFAULTS} onApply={applyFilters}
          searchPlaceholder="Nội dung, mã phiếu, mã MMTB, mã lỗi, CV-0012"
          resetTitle="Đặt lại: 7 ngày gần nhất (tính cả hôm nay)"
          selects={[
            { key: 'group', label: 'Loại báo cáo', options: [...REPORT_GROUPS] },
            { key: 'status', label: 'Trạng thái', options: Object.entries(STATUS).map(([value, [l]]) => ({ value, label: l })) },
            { key: 'warehouse', label: 'Kho', options: [...WAREHOUSES] },
            { key: 'type', label: 'Loại hình', options: [...TASK_TYPES] },
          ]} />
      </div>

      <Msg m={msg} />

      {loadErr ? (
        <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
      ) : loading && rows.length === 0 ? (
        <div className="card skeleton" />
      ) : rows.length === 0 ? (
        <EmptyState>
          Không có báo cáo nào khớp bộ lọc.{' '}
          {isFiltered
            ? <>Hãy đổi khoảng ngày hoặc <button className="link" onClick={() => applyFilters(DEFAULTS)}>Xóa bộ lọc</button>.</>
            : canAccess(profile, 'work.create') && <>Bấm <button className="link" onClick={() => setForm({})}>+ Tạo báo cáo</button> để thêm việc mới.</>}
        </EmptyState>
      ) : (
        <>
          <div className="vt-wrap">
            <table className="tbl wr-tbl">
              <thead>
                <tr><th>Mã</th><th>Trạng thái</th><th>Kho</th><th>Loại hình / Nội dung</th><th>Bắt đầu</th><th>Người tạo</th><th>Hoàn tất</th><th></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const [st, cls] = STATUS[r.status];
                  const open = openId === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr className={(open ? 'open' : '') + (r.hidden_at ? ' is-hidden' : '')}>
                        <td data-l="Mã" className="nowrap">{code('CV', r.code)}{r.hidden_at && <div><span className="tag muted">Đã ẩn</span></div>}</td>
                        <td data-l="Trạng thái"><span className={'tag ' + cls}>{st}</span></td>
                        <td data-l="Kho">{label(WAREHOUSES, r.warehouse)}</td>
                        <td data-l="Nội dung" className="wr-main">
                          <div className="small muted">{label(TASK_TYPES, r.task_type)}</div>
                          <button className="wr-content" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>{r.content}</button>
                          {r.task_type === BTBD_TYPE && (
                            <div className="small muted">
                              {r.voting_code ? `Phiếu ${r.voting_code} · ` : ''}{r.machine} · {r.staff_name}{' · '}
                              <button className="link" disabled={busyId === r.id} onClick={() => resync(r)}>Đẩy lại lên sheet</button>
                            </div>
                          )}
                          {(r.asset_code || r.error_code || r.media.length > 0) && (
                            <div className="small muted">
                              {r.asset_code && <>MMTB {r.asset_code} · </>}{r.error_code && <>Lỗi {r.error_code} · </>}
                              {r.media.length > 0 && <>📎 {r.media.length}</>}
                            </div>
                          )}
                        </td>
                        <td data-l="Bắt đầu" className="nowrap">{fmtT(r.started_at)}</td>
                        <td data-l="Người tạo">{who(r.creator)}</td>
                        <td data-l="Hoàn tất">{r.completed_at ? <>{fmtT(r.completed_at)}<div className="small muted">{who(r.completer)}</div></> : '—'}</td>
                        <td className="row-actions">
                          {canAccess(profile, 'work.edit') && <button className="icon-btn" title="Sửa" aria-label={`Sửa ${code('CV', r.code)}`} onClick={() => setForm({ report: r })}>✏️</button>}
                          {canAccess(profile, 'record.hide') && <button className="icon-btn" title={r.hidden_at ? 'Hiện lại' : 'Ẩn'} aria-label={`${r.hidden_at ? 'Hiện lại' : 'Ẩn'} ${code('CV', r.code)}`} disabled={busyId === r.id} onClick={() => toggleHide(r)}>{r.hidden_at ? '👁️' : '🙈'}</button>}
                          {r.status === 'doing' && !r.hidden_at && canAccess(profile, 'work.complete') && (
                            <button className="btn ok-btn" disabled={busyId === r.id} onClick={() => complete(r)}>{busyId === r.id ? 'Đang lưu…' : '✔ Hoàn tất'}</button>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr className="detail"><td colSpan={8}>
                          {r.task_type === BTBD_TYPE && r.cause ? (
                            <>
                              <div><b>Nguyên nhân:</b><div className="pre">{r.cause}</div></div>
                              <div><b>Biện pháp khắc phục:</b><div className="pre">{r.cause_action}</div></div>
                            </>
                          ) : hasSplitFields(r.task_type) && (r.cause || r.measure || r.remedy) ? (
                            ([['Nguyên nhân', r.cause], ['Biện pháp thực hiện', r.measure], ['Biện pháp khắc phục', r.remedy]] as const)
                              .filter(([, v]) => v).map(([l, v]) => <div key={l}><b>{l}:</b><div className="pre">{v}</div></div>)
                          ) : (
                            <>
                              <b>{r.task_type === BTBD_TYPE ? 'Biện pháp khắc phục:' : 'Nguyên nhân & biện pháp:'}</b>
                              <div className="pre">{r.cause_action}</div>
                            </>
                          )}
                          <MediaGrid items={r.media} />
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TableTools<Row> total={total} page={page} size={size} onPage={setPage} onSize={setSize}
            exportName={`bao-cao-cong-viec_${filters.from}_${filters.to}`} exportCols={canAccess(profile, 'work.export') ? XLSX : undefined}
            fetchAll={canAccess(profile, 'work.export') ? fetchAll : undefined} onError={(t) => setMsg({ ok: false, t })} />
        </>
      )}

      {form && <WorkForm report={form.report} onClose={() => setForm(null)} onSaved={(t, ok) => { setForm(null); setMsg({ ok, t }); load(); }} />}
    </div>
  );
}
