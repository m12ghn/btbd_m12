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
import AcceptanceForm from './AcceptanceForm';
import { syncToSheet } from './sync';

type Row = {
  id: string; code: number; voting_code: string; equipment_code: string | null; machine: string; staff_name: string;
  cause: string; remedies: string; started_at: string; ended_at: string; created_at: string;
  sheet_synced_at: string | null; sheet_error: string | null;
  creator: { full_name: string | null; email: string } | null;
};

const SELECT = '*, creator:profiles!acceptances_created_by_fkey(full_name,email)';
const DEFAULTS: Filters = { from: ymdVN(-29), to: ymdVN(0), q: '', sync: '' };
const SYNC = [{ value: 'ok', label: 'Đã lên sheet' }, { value: 'no', label: 'Chưa lên sheet' }];

function buildQuery(f: Filters, count: boolean) {
  let q = supabase.from('acceptances').select(SELECT, count ? { count: 'exact' } : undefined)
    .gte('started_at', `${f.from}T00:00:00+07:00`)
    .lte('started_at', `${f.to}T23:59:59.999+07:00`)
    .order('started_at', { ascending: false });
  if (f.sync === 'ok') q = q.not('sheet_synced_at', 'is', null);
  if (f.sync === 'no') q = q.is('sheet_synced_at', null);
  const s = f.q.trim();
  if (s) {
    const m = s.match(/^nt-?0*(\d+)$/i);
    if (m) q = q.eq('code', Number(m[1]));
    else {
      const v = s.replace(/[,()%*\\]/g, ' ');
      q = q.or(`voting_code.ilike.%${v}%,equipment_code.ilike.%${v}%,machine.ilike.%${v}%,staff_name.ilike.%${v}%,cause.ilike.%${v}%`);
    }
  }
  return q;
}

const who = (p: Row['creator']) => p?.full_name || p?.email?.split('@')[0] || '—';

const XLSX: XlsxCol<Row>[] = [
  { header: 'Mã phiếu (app)', value: (r) => code('NT', r.code), width: 12 },
  { header: 'Voting code/Mã số phiếu', value: (r) => r.voting_code, width: 16 },
  { header: 'Equipment code/Mã số thiết bị', value: (r) => r.equipment_code, width: 16 },
  { header: 'Machine/Máy móc thiết bị', value: (r) => r.machine, width: 30 },
  { header: 'Nhân viên bảo trì', value: (r) => r.staff_name, width: 22 },
  { header: 'Nguyên nhân', value: (r) => r.cause, width: 45 },
  { header: 'Biện pháp khắc phục', value: (r) => r.remedies, width: 45 },
  { header: 'Bắt đầu', value: (r) => fmtDT(r.started_at), width: 17 },
  { header: 'Kết thúc', value: (r) => fmtDT(r.ended_at), width: 17 },
  { header: 'Người nhập', value: (r) => who(r.creator), width: 22 },
  { header: 'Nhập lúc', value: (r) => fmtDT(r.created_at), width: 17 },
];

export default function AcceptancePage() {
  const { profile } = useAuth();
  const [filters, applyFilters] = useUrlFilters(DEFAULTS);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [form, setForm] = useState(false);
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

  if (!canAccess(profile, 'acceptance.view')) return <NoAccess />;
  const canCreate = canAccess(profile, 'acceptance.create');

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
    const err = await syncToSheet(r.id);
    setBusyId(null);
    setMsg(err ? { ok: false, t: `${code('NT', r.code)} chưa lên sheet: ${err}` } : { ok: true, t: `Đã ghi ${code('NT', r.code)} vào Google Sheet` });
    load();
  };

  const isFiltered = JSON.stringify(filters) !== JSON.stringify(DEFAULTS);
  const sub = <>{fmtD(filters.from)} – {fmtD(filters.to)} · theo ngày thực hiện, tính cả hôm nay</>;

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Nghiệm thu" title="Nghiệm thu và bàn giao" sub={sub}
        actions={canCreate && <button className="btn primary" onClick={() => setForm(true)}>+ Tạo phiếu</button>} />

      <div className="stickytop">
        <FilterBar value={filters} defaults={DEFAULTS} onApply={applyFilters}
          searchPlaceholder="Mã phiếu, mã thiết bị, máy, nhân viên, NT-0012"
          resetTitle="Đặt lại: 30 ngày gần nhất (tính cả hôm nay)"
          selects={[{ key: 'sync', label: 'Google Sheet', options: SYNC }]} />
      </div>

      <Msg m={msg} />

      {loadErr ? (
        <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
      ) : loading && rows.length === 0 ? (
        <div className="card skeleton" />
      ) : rows.length === 0 ? (
        <EmptyState>
          Không có phiếu nghiệm thu nào khớp bộ lọc.{' '}
          {isFiltered
            ? <>Hãy đổi khoảng ngày hoặc <button className="link" onClick={() => applyFilters(DEFAULTS)}>Xóa bộ lọc</button>.</>
            : canCreate && <>Bấm <button className="link" onClick={() => setForm(true)}>+ Tạo phiếu</button> để thêm phiếu mới.</>}
        </EmptyState>
      ) : (
        <>
          <div className="vt-wrap">
            <table className="tbl wr-tbl">
              <thead>
                <tr><th>Mã</th><th>Mã số phiếu</th><th>Thiết bị</th><th>Nhân viên</th><th>Bắt đầu</th><th>Kết thúc</th><th>Sheet</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const open = openId === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr className={open ? 'open' : ''}>
                        <td data-l="Mã" className="nowrap">{code('NT', r.code)}</td>
                        <td data-l="Mã số phiếu">{r.voting_code}</td>
                        <td data-l="Thiết bị" className="wr-main">
                          <button className="wr-content" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>{r.machine}</button>
                          {r.equipment_code && <div className="small muted">{r.equipment_code}</div>}
                        </td>
                        <td data-l="Nhân viên">{r.staff_name}</td>
                        <td data-l="Bắt đầu" className="nowrap">{fmtT(r.started_at)}</td>
                        <td data-l="Kết thúc" className="nowrap">{fmtT(r.ended_at)}</td>
                        <td data-l="Sheet" className="row-actions">
                          {r.sheet_synced_at ? <span className="tag ok">Đã lên</span> : (
                            <>
                              <span className="tag warn" title={r.sheet_error ?? undefined}>Chưa lên</span>
                              {canCreate && <button className="btn" disabled={busyId === r.id} onClick={() => resync(r)}>{busyId === r.id ? 'Đang đẩy…' : 'Đẩy lại'}</button>}
                            </>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr className="detail"><td colSpan={7}>
                          <b>Nguyên nhân:</b>
                          <div className="pre">{r.cause}</div>
                          <b>Biện pháp khắc phục:</b>
                          <div className="pre">{r.remedies}</div>
                          <div className="small muted">Người nhập: {who(r.creator)} · {fmtDT(r.created_at)}{r.sheet_error && !r.sheet_synced_at ? ` · Lỗi sheet: ${r.sheet_error}` : ''}</div>
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TableTools<Row> total={total} page={page} size={size} onPage={setPage} onSize={setSize}
            exportName={`nghiem-thu_${filters.from}_${filters.to}`} exportCols={XLSX} fetchAll={fetchAll}
            onError={(t) => setMsg({ ok: false, t })} />
        </>
      )}

      {form && <AcceptanceForm onClose={() => setForm(false)} onSaved={(t, ok) => { setForm(false); setMsg({ ok, t }); load(); }} />}
    </div>
  );
}
