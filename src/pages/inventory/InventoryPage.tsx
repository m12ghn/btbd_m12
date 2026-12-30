import Reorder from './Reorder';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { fmtD, fmtDT, fmtT, nf, norm, ymdVN } from '../../lib/fmt';
import { canAccess } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import PageHead from '../../components/PageHead';
import { useUrlFilters, type Filters } from '../../components/FilterBar';
import MultiSelect, { type Option } from '../../components/MultiSelect';
import TableTools, { type XlsxCol } from '../../components/TableTools';
import EmptyState, { NoAccess } from '../../components/EmptyState';
import Msg, { useMsg } from '../../components/Msg';
import { useDialog } from '../../components/Dialog';
import MediaGrid from '../work/MediaGrid';
import MoveForm from './MoveForm';
import ItemForm from './ItemForm';
import AdjustForm from './AdjustForm';
import { KIND_LABEL, type Move, type Stock } from './types';

const DEFAULTS: Filters = { view: 'log', from: ymdVN(-29), to: ymdVN(0), q: '', kind: '', code: '', brand: '', model: '', unit: '', person: '', purpose: '', status: '' };
const list = (v: string) => (v ? v.split('|') : []);

type Info = { code: string; name: string; brand: string; model: string; unit: string; kind?: string; person?: string; purpose?: string; status?: string; extra?: string };
const stockStatus = (n: number) => (n > 0 ? 'in' : n < 0 ? 'neg' : 'zero');
const info = (r: Move | Stock): Info => 'item_code' in r
  ? { code: r.item_code, name: r.item?.name ?? '', brand: r.item?.brand ?? '', model: r.item?.model ?? '', unit: r.item?.unit ?? '', kind: r.kind, person: r.person ?? '', purpose: r.purpose ?? '', extra: r.note ?? '' }
  : { code: r.code, name: r.name, brand: r.brand ?? '', model: r.model ?? '', unit: r.unit ?? '', status: stockStatus(r.stock) };

type Field = { key: keyof Info & string; label: string; options?: Option[] };
const FIELDS: Record<'log' | 'stock', Field[]> = {
  log: [
    { key: 'kind', label: 'Loại phiếu', options: [{ value: 'in', label: 'Nhập' }, { value: 'out', label: 'Xuất' }] },
    { key: 'code', label: 'Vật tư' }, { key: 'brand', label: 'Hãng' }, { key: 'model', label: 'Model' }, { key: 'unit', label: 'Đơn vị' },
    { key: 'person', label: 'Người nhập/xuất' }, { key: 'purpose', label: 'Mục đích' },
  ],
  stock: [
    { key: 'code', label: 'Vật tư' }, { key: 'brand', label: 'Hãng' }, { key: 'model', label: 'Model' }, { key: 'unit', label: 'Đơn vị' },
    { key: 'status', label: 'Tình trạng tồn', options: [{ value: 'in', label: 'Còn hàng' }, { value: 'zero', label: 'Hết hàng' }, { value: 'neg', label: 'Tồn âm' }] },
  ],
};

function matches(r: Move | Stock, f: Filters, fields: Field[]) {
  const i = info(r);
  if (fields.some((d) => f[d.key] && !list(f[d.key]).includes(i[d.key] ?? ''))) return false;
  const hay = norm([i.code, i.name, i.model, i.brand, i.person, i.purpose, i.extra].join(' '));
  return norm(f.q).split(/\s+/).every((w) => hay.includes(w));
}

/** Tải hết (REST tối đa 1000 dòng/lần) rồi lọc ngay trên máy: kho HCM20 chỉ vài trăm dòng. */
async function fetchRows(view: 'log' | 'stock', from: string, to: string) {
  const out: (Move | Stock)[] = [];
  for (let i = 0; ; i += 1000) {
    const q = view === 'log'
      ? supabase.from('stock_moves').select('*, item:items(name,model,brand,unit)')
        .gte('moved_at', `${from}T00:00:00+07:00`).lte('moved_at', `${to}T23:59:59.999+07:00`)
        .order('moved_at', { ascending: false }).order('seq', { ascending: false })
      : supabase.from('stock').select('*').eq('in_hcm20', true).order('code');
    const { data, error } = await q.range(i, i + 999);
    if (error) throw error;
    out.push(...((data as unknown as (Move | Stock)[]) ?? []));
    if ((data?.length ?? 0) < 1000) return out;
  }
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
  const reorder = filters.view === 'reorder';
  const view = filters.view === 'stock' ? 'stock' : 'log';
  const [data, setData] = useState<{ view: string; rows: (Move | Stock)[] }>({ view: '', rows: [] });
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [form, setForm] = useState<'in' | 'out' | null>(null);
  const [newItem, setNewItem] = useState(false);
  const [adjust, setAdjust] = useState<Stock | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Filters>(filters);
  const [msg, setMsg] = useMsg();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData({ view, rows: await fetchRows(view, filters.from, filters.to) });
      setLoadErr(null);
    } catch (e) {
      setLoadErr((e as Error).message);
    }
    setLoading(false);
  }, [view, filters.from, filters.to]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setDraft(filters); }, [filters]);

  const all = useMemo(() => (data.view === view ? data.rows : []), [data, view]);
  const fields = FIELDS[view];
  const options = useMemo(() => Object.fromEntries(FIELDS[view].map((d) => {
    if (d.options) return [d.key, d.options];
    const m = new Map<string, string>();
    for (const r of all) {
      const i = info(r), v = i[d.key];
      if (v) m.set(v, d.key === 'code' ? `${v} · ${i.name}` : v);
    }
    return [d.key, [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'vi'))];
  })) as Record<string, Option[]>, [all, view]);
  const filtered = useMemo(() => all.filter((r) => matches(r, filters, fields)), [all, filters, fields]);
  const total = filtered.length;
  const rows = filtered;

  if (!canAccess(profile, 'inventory.view')) return <NoAccess />;
  const canEdit = canAccess(profile, 'inventory.edit');

  const remove = async (m: Move) => {
    const ok = await ask({ title: `Xoá phiếu ${KIND_LABEL[m.kind][0].toLowerCase()} ${m.item_code}?`, body: 'Tồn kho sẽ được tính lại. Không khôi phục được.', ok: 'Xoá' });
    if (ok === false) return;
    const { error, count } = await supabase.from('stock_moves').delete({ count: 'exact' }).eq('id', m.id);
    setMsg(error ? { ok: false, t: error.message } : count ? { ok: true, t: 'Đã xoá' } : { ok: false, t: 'Bạn không có quyền xoá phiếu này' });
    load();
  };
  const canDelete = (m: Move) => m.source === 'app' && (m.created_by === profile?.id || ['manager', 'dev'].includes(profile?.role ?? ''));

  const goView = (v: string) => { setSp(v === 'stock' ? { view: v } : {}, { replace: true }); };

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Vật tư HCM20" title="Quản lý kho Vật tư"
        sub={reorder ? 'Mốc đặt hàng theo tốc độ xuất của từng mã' : view === 'log' ? <>{fmtD(filters.from)} – {fmtD(filters.to)} · log nhập / xuất</> : 'Tồn kho hiện tại của vật tư kho HCM20'}
        actions={canEdit && <>
          <button className="btn primary" onClick={() => setForm('out')}>− Xuất kho</button>
          <button className="btn" onClick={() => setForm('in')}>+ Nhập kho</button>
          <button className="btn" onClick={() => setNewItem(true)}>+ Tạo mã tồn mới</button>
        </>} />

      <div className="seg subtabs" role="tablist">
        {([['log', 'Log nhập / xuất'], ['stock', 'Tồn kho'], ['reorder', 'Gợi ý đặt hàng']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={(reorder ? 'reorder' : view) === k} className={'seg-btn ' + ((reorder ? 'reorder' : view) === k ? 'on warn' : '')} onClick={() => goView(k)}>{l}</button>
        ))}
      </div>

      {reorder ? <><Msg m={msg} /><Reorder /></> : (<>
      <form className="card filter-grid compact" onSubmit={(e) => { e.preventDefault(); applyFilters(draft); }}>
        {view === 'log' && (
          <>
            <label className="field">Từ ngày<input className="input" type="date" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
            <label className="field">Đến ngày<input className="input" type="date" value={draft.to} min={draft.from} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
          </>
        )}
        <label className="field">Từ khoá
          <input className="input" type="search" value={draft.q} maxLength={100} placeholder="Mã, tên, model, hãng" onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
        </label>
        {fields.map((d) => (
          <MultiSelect key={view + d.key} label={d.label} options={options[d.key] ?? []} value={list(draft[d.key])}
            onChange={(v) => setDraft((f) => ({ ...f, [d.key]: v.join('|') }))} />
        ))}
        <div className="filter-actions">
          <button type="submit" className="btn primary">Xem</button>
          <button type="button" className="btn" title="Đặt lại: 30 ngày gần nhất, bỏ mọi lọc"
            onClick={() => { const d = { ...DEFAULTS, view }; setDraft(d); applyFilters(d); }}>↺ Đặt lại</button>
        </div>
      </form>

      <Msg m={msg} />

      {loadErr ? (
        <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
      ) : loading && rows.length === 0 ? (
        <div className="card skeleton" />
      ) : rows.length === 0 ? (
        <EmptyState>{view === 'log' ? 'Không có phiếu nhập/xuất nào khớp bộ lọc.' : 'Chưa có vật tư nào trong kho khớp điều kiện.'}</EmptyState>
      ) : (
        <>
          <div className="vt-wrap fill" key={view}>
            {view === 'log' ? (
              <table className="tbl wr-tbl">
                <thead><tr><th>Loại</th><th>Ngày</th><th>Vật tư</th><th>SL New</th><th>SL Like New</th><th>Người</th><th>Mục đích</th><th></th></tr></thead>
                <tbody>
                  {(rows as Move[]).map((m) => (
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
                <thead><tr><th>Mã</th><th>Vật tư</th><th>Tổng nhập</th><th>Tổng xuất</th><th>Tồn New</th><th>Tồn Like New</th><th>Tồn kho</th><th></th></tr></thead>
                <tbody>
                  {(rows as Stock[]).map((s) => (
                    <tr key={s.code}>
                      <td data-l="Mã" className="nowrap">{s.code}</td>
                      <td data-l="Vật tư" className="wr-main">{s.name}<div className="small muted">{[s.model, s.brand, s.unit].filter(Boolean).join(' · ')}</div></td>
                      <td data-l="Tổng nhập">{nf(s.total_in)}</td>
                      <td data-l="Tổng xuất">{nf(s.total_out)}</td>
                      <td data-l="Tồn New">{nf(s.stock_new)}</td>
                      <td data-l="Tồn Like New">{nf(s.stock_used)}</td>
                      <td data-l="Tồn kho"><span className={'tag ' + (s.stock > 0 ? 'ok' : 'bad')}>{nf(s.stock)}</span></td>
                      <td className="row-actions">{canEdit && <button className="icon-btn" title="Sửa tồn" aria-label={`Sửa tồn ${s.code}`} onClick={() => setAdjust(s)}>✏️</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {view === 'log'
            ? <TableTools<Move> total={total} exportName={`log-kho_${filters.from}_${filters.to}`}
                exportCols={LOG_COLS} fetchAll={async () => filtered as Move[]} onError={(t) => setMsg({ ok: false, t })} />
            : <TableTools<Stock> total={total} exportName={`ton-kho_${ymdVN(0)}`}
                exportCols={STOCK_COLS} fetchAll={async () => filtered as Stock[]} onError={(t) => setMsg({ ok: false, t })} />}
        </>
      )}

      </>)}

      {newItem && (
        <div className="msheet-scrim">
          <div className="msheet" role="dialog" aria-modal>
            <h3>Tạo mã tồn mới</h3>
            <ItemForm onClose={() => setNewItem(false)}
              onCreated={(it) => { setNewItem(false); setMsg({ ok: true, t: `Đã tạo mã ${it.code}. Tồn đang là 0, dùng Nhập kho để thêm số lượng.` }); load(); }} />
          </div>
        </div>
      )}

      {adjust && <AdjustForm item={adjust} onClose={() => setAdjust(null)} onSaved={(t) => { setAdjust(null); setMsg({ ok: true, t }); load(); }} />}

      {form && <MoveForm kind={form} onClose={() => setForm(null)} onSaved={(t) => { setForm(null); setMsg({ ok: true, t }); load(); }} />}
    </div>
  );
}
