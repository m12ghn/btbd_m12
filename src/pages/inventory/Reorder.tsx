import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import EmptyState from '../../components/EmptyState';
import { forecast, periodDays, type Out } from './forecast';
import type { Stock } from './types';

const LEVEL = { now: ['Đặt ngay', 'bad'], soon: ['Sắp tới mốc', 'warn'], ok: ['Đủ dùng', 'ok'] } as const;
const ORDER = { now: 0, soon: 1, ok: 2 };
const nf = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** Gợi ý đặt hàng từng mã, dựa trên lượng xuất trong 12 tháng gần nhất. */
export default function Reorder() {
  const [data, setData] = useState<{ stock: Stock[]; outs: Out[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lead, setLead] = useState(14);
  const [cover, setCover] = useState(90);

  useEffect(() => {
    const since = new Date(Date.now() - 365 * 86400000).toISOString();
    Promise.all([
      supabase.from('stock').select('*').eq('in_hcm20', true).limit(1000),
      supabase.from('stock_moves').select('item_code,qty_new,qty_used,moved_at,purpose').eq('kind', 'out').gte('moved_at', since).limit(1000),
    ]).then(([s, m]) => {
      const e = s.error || m.error;
      if (e) return setErr(e.message);
      const outs = (m.data as (Out & { purpose: string | null })[]).filter((x) => x.purpose !== 'Điều chỉnh tồn');
      setData({ stock: s.data as Stock[], outs });
    });
  }, []);

  if (err) return <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{err}</EmptyState>;
  if (!data) return <div className="card skeleton" />;

  const period = periodDays(data.outs);
  const rows = data.stock.flatMap((s) => {
    const f = forecast(Number(s.stock), data.outs.filter((m) => m.item_code === s.code), period, lead, cover);
    return f ? [{ s, f }] : [];
  }).sort((a, b) => ORDER[a.f.level] - ORDER[b.f.level] || a.f.daysLeft - b.f.daysLeft);
  const due = rows.filter((r) => r.f.level === 'now').length;

  return (
    <>
      <div className="plan-bar">
        <label className="field">Chờ hàng (ngày)
          <input className="input" type="number" min={1} max={180} value={lead} onChange={(e) => setLead(Math.max(1, Number(e.target.value) || 1))} />
        </label>
        <label className="field">Đặt đủ dùng (ngày)
          <input className="input" type="number" min={7} max={365} value={cover} onChange={(e) => setCover(Math.max(7, Number(e.target.value) || 7))} />
        </label>
      </div>
      <p className="small muted">
        {due} mã cần đặt ngay · {rows.length} mã có xuất trong {period} ngày qua, {data.stock.length - rows.length} mã chưa xuất nên chưa dự báo được.
        Mốc đặt = lượng dùng trong thời gian chờ hàng + dự phòng. Mã mới xuất 1–2 lần thì số chỉ để tham khảo.
      </p>
      {rows.length === 0 ? <EmptyState>Chưa có lượt xuất nào để dự báo.</EmptyState> : (
        <div className="vt-wrap">
          <table className="tbl wr-tbl">
            <thead><tr><th>Trạng thái</th><th>Vật tư</th><th>Tồn</th><th>Dùng / tháng</th><th>Còn đủ</th><th>Mốc đặt</th><th>Nên đặt</th></tr></thead>
            <tbody>
              {rows.map(({ s, f }) => (
                <tr key={s.code}>
                  <td data-l="Trạng thái"><span className={'tag ' + LEVEL[f.level][1]}>{LEVEL[f.level][0]}</span></td>
                  <td data-l="Vật tư" className="wr-main">
                    <div className="small muted">{s.code} · {f.times} lần xuất{f.times < 3 && ' · ít dữ liệu'}</div>{s.name}
                  </td>
                  <td data-l="Tồn" className="nowrap">{nf(Number(s.stock))} {s.unit}</td>
                  <td data-l="Dùng / tháng">{nf(f.perMonth)}</td>
                  <td data-l="Còn đủ" className="nowrap">{f.daysLeft > 365 ? '> 1 năm' : `${f.daysLeft} ngày`}</td>
                  <td data-l="Mốc đặt">≤ {nf(f.reorderAt)}</td>
                  <td data-l="Nên đặt">{f.suggest ? <b>{nf(f.suggest)} {s.unit}</b> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
