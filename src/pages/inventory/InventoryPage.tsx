import { Fragment, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { fmtD, fmtDT, fmtT, nf, ymdVN } from '../../lib/fmt';
import { canAccess } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import PageHead from '../../components/PageHead';
import FilterBar, { useUrlFilters, type Filters } from '../../components/FilterBar';
import TableTools, { type XlsxCol } from '../../components/TableTools';
import EmptyState, { NoAccess } from '../../components/EmptyState';
import Msg, { useMsg } from '../../components/Msg';
import { useDialog } from '../../components/Dialog';
import MediaGrid from '../work/MediaGrid';
import MoveForm from './MoveForm';
import { KIND_LABEL, type Move, type Stock } from './types';

const DEFAULTS: Filters = { view: 'log', from: ymdVN(-29), to: ymdVN(0), q: '', kind: '', show: '' };
const clean = (s: string) => s.replace(/[,()%*\\]/g, ' ').trim();

function logQuery(f: Filters, count: boolean) {
  const v = clean(f.q);
  let q = supabase.from('stock_moves')
    .select(`*, item:items${v ? '!inner' : ''}(name,model,brand,unit)`, count ? { count: 'exact' } : undefined)
    .gte('moved_at', `${f.from}T00:00:00+07:00`).lte('moved_at', `${f.to}T23:59:59.999+07:00`)
    .order('moved_at', { ascending: false }).order('seq', { ascending: false });
  if (f.kind) q = q.eq('kind', f.kind);
  if (v) q = /^[a-z]{2,}-?\d/i.test(v) ? q.ilike('item_code', `%${v}%`) : q.ilike('item.name', `%${v}%`);
  return q;
}

function stockQuery(f: Filters, count: boolean) {
  const v = clean(f.q);
  let q = supabase.from('stock').select('*', count ? { count: 'exact' } : undefined).eq('in_hcm20', true).order('code');
  if (f.show === 'in_stock') q = q.gt('stock', 0);
  if (f.show === 'out_of_stock') q = q.lte('stock', 0);
  if (v) q = q.or(`code.ilike.%${v}%,name.ilike.%${v}%,model.ilike.%${v}%,brand.ilike.%${v}%`);
  return q;
}

const LOG_COLS: XlsxCol<Move>[] = [
  { header: 'Loại', value: (r) => KIND_LABEL[r.kind][0], width: 8 },
  { header: 'Ngày', value: (r) => fmtDT(r.moved_at), width: 17 },
  { header: 'Mã nội bộ', value: (r) => r.item_code, width: 14 },
  { header: 'Tên thiết bị', value: (r) => r.item?.name ?? '', width: 45 },
  { header: 'Model', value: (r) => r.item?.model ?? null, width: 22 },
  { header: 'Hãng', value: (r) => r.item?.brand ?? null, width: 14 },
  { header: 'New', value: (r) => r.qty_new, width: 8 },
  { header: 'Like New', value: (r) => r.qty_used, width: 10 },
  { header: 'Đơn vị', value: (r) => r.item?.unit ?? null, width: 8 },
  { header: 'Đơn giá', value: (r) => r.price, width: 12 },
  { header: 'Người nhập/xuất', value: (r) => r.person, width: 22 },
  { header: 'Mục đích', value: (r) => r.purpose, width: 16 },
  { header: 'Ghi chú', value: (r) => r.note, width: 40 },
];
const STOCK_COLS: XlsxCol<Stock>[] = [
  { header: 'Mã nội bộ', value: (r) => r.code, width: 14 },
  { header: 'Tên vật tư', value: (r) => r.name, width: 45 },
  { header: 'Model', value: (r) => r.model, width: 22 },
  { header: 'Hãng', value: (r) => r.brand, width: 14 },
  { header: 'Đơn vị', value: (r) => r.unit, width: 8 },
  { header: 'Tổng nhập', value: (r) => r.total_in, width: 10 },
  { header: 'Tổng xuất', value: (r) => r.total_out, width: 10 },
  { header: 'Tồn New', value: (r) => r.stock_new, width: 10 },
  { header: 'Tồn Like New', value: (r) => r.stock_used, width: 12 },
  { header: 'Tồn kho', value: (r) => r.stock, width: 10 },
];

export default function InventoryPage() {
  const { profile } = useAuth();
  const ask = useDialog();
  const [filters, applyFilters] = useUrlFilters(DEFAULTS);
  const [, setSp] = useSearchParams();
  const view = filters.view === 'stock' ? 'stock' : 'log';
  const [rows, setRows] = useState<(Move | Stock)[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [form, setForm] = useState<'in' | 'out' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState(filters.q);
  const [msg, setMsg] = useMsg();

  const load = useCallback(async () => {
    setLoading(true);
    const from = (page - 1) * size;
    const q = view === 'log' ? logQuery(filters, true) : stockQuery(filters, true);
    const { data, error, count } = await q.range(from, from + size - 1);
    setLoadErr(error?.message ?? null);
    setRows((data as unknown as (Move | Stock)[]) ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [filters, page, size, view]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [filters, size]);

  if (!canAccess(profile, 'inventory.view')) return <NoAccess />;
  const canEdit = canAccess(profile, 'inventory.edit');

  const fetchAll = async <T,>(make: () => { range: (a: number, b: number) => PromiseLike<{ data: unknown; error: unknown }> }) => {
    const out: T[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await make().range(i, i + 999);
      if (error) throw error;
      const d = (data as T[]) ?? [];
      out.push(...d);
      if (d.length < 1000) break;
    }
    return out;
  };

  const remove = async (m: Move) => {
    const ok = await ask({ title: `Xoá phiếu ${KIND_LABEL[m.kind][0].toLowerCase()} ${m.item_code}?`, body: 'Tồn kho sẽ được tính lại. Không khôi phục được.', ok: 'Xoá' });
    if (ok === false) return;
    const { error, count } = await supabase.from('stock_moves').delete({ count: 'exact' }).eq('id', m.id);
    setMsg(error ? { ok: false, t: error.message } : count ? { ok: true, t: 'Đã xoá' } : { ok: false, t: 'Bạn không có quyền xoá phiếu này' });
    load();
  };
  const canDelete = (m: Move) => m.source === 'app' && (m.created_by === profile?.id || ['manager', 'dev'].includes(profile?.role ?? ''));

  const goView = (v: string) => { setSearch(''); setSp(v === 'stock' ? { view: v } : {}, { replace: true }); };

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Vật tư HCM20" title="Xuất nhập kho"
        sub={view === 'log' ? <>{fmtD(filters.from)} – {fmtD(filters.to)} · log nhập / xuất</> : 'Tồn kho hiện tại của vật tư kho HCM20'}
        actions={canEdit && <>
          <button className="btn primary" onClick={() => setForm('out')}>− Xuất kho</button>
          <button className="btn" onClick={() => setForm('in')}>+ Nhập kho</button>
        </>} />

      <div className="seg subtabs" role="tablist">
        {([['log', 'Log nhập / xuất'], ['stock', 'Tồn kho']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} className={'seg-btn ' + (view === k ? 'on warn' : '')} onClick={() => goView(k)}>{l}</button>
        ))}
      </div>

      <div className="stickytop">
        {view === 'log' ? (
          <FilterBar value={filters} defaults={DEFAULTS} onApply={applyFilters}
            searchPlaceholder="Mã nội bộ (ME-612) hoặc tên vật tư" resetTitle="Đặt lại: 30 ngày gần nhất"
            selects={[{ key: 'kind', label: 'Loại', options: [{ value: 'in', label: 'Nhập' }, { value: 'out', label: 'Xuất' }] }]} />
        ) : (
          <form className="filterbar fb-row" onSubmit={(e) => { e.preventDefault(); applyFilters({ ...filters, q: search }); }}>
            <input className="input fb-search" type="search" value={search} maxLength={100} placeholder="Mã, tên, model, hãng" onChange={(e) => setSearch(e.target.value)} />
            <select className="input" value={filters.show} onChange={(e) => applyFilters({ ...filters, q: search, show: e.target.value })} aria-label="Tình trạng tồn">
              <option value="">Tất cả</option>
              <option value="in_stock">Còn hàng</option>
              <option value="out_of_stock">Hết hàng</option>
            </select>
            <button type="submit" className="btn primary">Xem</button>
          </form>
        )}
      </div>

      <Msg m={msg} />

      {loadErr ? (
        <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
      ) : loading && rows.length === 0 ? (
        <div className="card skeleton" />
      ) : rows.length === 0 ? (
        <EmptyState>{view === 'log' ? 'Không có phiếu nhập/xuất nào khớp bộ lọc.' : 'Chưa có vật tư nào trong kho khớp điều kiện.'}</EmptyState>
      ) : (
        <>
          <div className="vt-wrap">
            {view === 'log' ? (
              <table className="tbl wr-tbl">
                <thead><tr><th>Loại</th><th>Ngày</th><th>Vật tư</th><th>SL New</th><th>SL Like New</th><th>Người</th><th>Mục đích</th><th></th></tr></thead>
                <tbody>
                  {(rows as Move[]).filter((m) => m.kind).map((m) => (
                    <Fragment key={m.id}>
                      <tr className={openId === m.id ? 'open' : ''}>
                        <td data-l="Loại"><span className={'tag ' + KIND_LABEL[m.kind][1]}>{KIND_LABEL[m.kind][0]}</span></td>
                        <td data-l="Ngày" className="nowrap">{fmtT(m.moved_at)}</td>
                        <td data-l="Vật tư" className="wr-main">
                          <div className="small muted">{m.item_code}{m.report_id ? ' · theo báo cáo' : ''}</div>
                          <button className="wr-content" onClick={() => setOpenId(openId === m.id ? null : m.id)} aria-expanded={openId === m.id}>{m.item?.name}</button>
                        </td>
                        <td data-l="SL New">{nf(m.qty_new)}</td>
                        <td data-l="SL Like New">{nf(m.qty_used)}</td>
                        <td data-l="Người">{m.person || '—'}</td>
                        <td data-l="Mục đích">{m.purpose || '—'}</td>
                        <td className="row-actions">{canDelete(m) && <button className="icon-btn" title="Xoá" aria-label="Xoá phiếu" onClick={() => remove(m)}>🗑️</button>}</td>
                      </tr>
                      {openId === m.id && (
                        <tr className="detail"><td colSpan={8}>
                          <div className="small muted">{[m.item?.model, m.item?.brand, m.item?.unit].filter(Boolean).join(' · ')}{m.price != null && ` · Đơn giá ${nf(m.price)} đ`}</div>
                          {m.note && <div className="pre">{m.note}</div>}
                          <MediaGrid items={m.media ?? []} />
                        </td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="tbl wr-tbl">
                <thead><tr><th>Mã</th><th>Vật tư</th><th>Tổng nhập</th><th>Tổng xuất</th><th>Tồn New</th><th>Tồn Like New</th><th>Tồn kho</th></tr></thead>
                <tbody>
                  {(rows as Stock[]).filter((s) => s.code).map((s) => (
                    <tr key={s.code}>
                      <td data-l="Mã" className="nowrap">{s.code}</td>
                      <td data-l="Vật tư" className="wr-main">{s.name}<div className="small muted">{[s.model, s.brand, s.unit].filter(Boolean).join(' · ')}</div></td>
                      <td data-l="Tổng nhập">{nf(s.total_in)}</td>
                      <td data-l="Tổng xuất">{nf(s.total_out)}</td>
                      <td data-l="Tồn New">{nf(s.stock_new)}</td>
                      <td data-l="Tồn Like New">{nf(s.stock_used)}</td>
                      <td data-l="Tồn kho"><span className={'tag ' + (s.stock > 0 ? 'ok' : 'bad')}>{nf(s.stock)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {view === 'log'
            ? <TableTools<Move> total={total} page={page} size={size} onPage={setPage} onSize={setSize} exportName={`log-kho_${filters.from}_${filters.to}`}
                exportCols={LOG_COLS} fetchAll={() => fetchAll<Move>(() => logQuery(filters, false))} onError={(t) => setMsg({ ok: false, t })} />
            : <TableTools<Stock> total={total} page={page} size={size} onPage={setPage} onSize={setSize} exportName={`ton-kho_${ymdVN(0)}`}
                exportCols={STOCK_COLS} fetchAll={() => fetchAll<Stock>(() => stockQuery(filters, false))} onError={(t) => setMsg({ ok: false, t })} />}
        </>
      )}

      {form && <MoveForm kind={form} onClose={() => setForm(null)} onSaved={(t) => { setForm(null); setMsg({ ok: true, t }); load(); }} />}
    </div>
  );
}
