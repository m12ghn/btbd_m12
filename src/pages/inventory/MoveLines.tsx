import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';
import type { Line, Stock } from './types';

/** Chọn vật tư + số lượng. Xuất: chỉ tìm trong vật tư kho HCM20 đang còn hàng. Nhập: tìm cả danh mục GHN, thêm được mã mới. */
export default function MoveLines({ kind, lines, onChange }: { kind: 'in' | 'out'; lines: Line[]; onChange: (l: Line[]) => void }) {
  const { profile } = useAuth();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Stock[]>([]);
  const [adding, setAdding] = useState(false);
  const [nu, setNu] = useState({ code: '', name: '', model: '', brand: '', unit: 'Cái' });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const v = q.replace(/[,()%*\\]/g, ' ').trim();
    if (v.length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      let query = supabase.from('stock').select('*')
        .or(`code.ilike.%${v}%,name.ilike.%${v}%,model.ilike.%${v}%`)
        .order('in_hcm20', { ascending: false }).order('code').limit(12);
      if (kind === 'out') query = query.gt('stock', 0);
      const { data } = await query;
      setFound((data as Stock[]) ?? []);
    }, 250);
    return () => clearTimeout(t);
  }, [q, kind]);

  const add = (item: Stock) => {
    if (!lines.some((l) => l.item.code === item.code)) onChange([...lines, { item, qtyNew: '', qtyUsed: '', price: '' }]);
    setQ(''); setFound([]);
  };
  const set = (i: number, p: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const createItem = async () => {
    const code = nu.code.trim().toUpperCase();
    if (!code || !nu.name.trim()) return setErr('Nhập mã nội bộ và tên vật tư');
    const row = { code, name: nu.name.trim(), model: nu.model.trim() || null, brand: nu.brand.trim() || null, unit: nu.unit.trim() || null, created_by: profile!.id };
    const { error } = await supabase.from('items').insert(row);
    if (error) return setErr(error.code === '23505' ? `Mã ${code} đã có, hãy tìm trong danh sách` : error.message);
    setErr(null); setAdding(false);
    add({ ...row, in_hcm20: false, total_in: 0, total_out: 0, stock_new: 0, stock_used: 0, stock: 0 });
  };

  return (
    <div className="field">Vật tư *
      {lines.map((l, i) => (
        <div key={l.item.code} className="line">
          <div className="line-head">
            <div><b>{l.item.code}</b> · {l.item.name}
              <div className="small muted">{[l.item.model, l.item.brand, l.item.unit].filter(Boolean).join(' · ')} · Tồn: New {l.item.stock_new}, Like New {l.item.stock_used}</div>
            </div>
            <button type="button" className="icon-btn" aria-label={`Bỏ ${l.item.code}`} onClick={() => onChange(lines.filter((_, j) => j !== i))}>✕</button>
          </div>
          <div className="row2">
            <label className="field">SL New
              <input className="input" inputMode="decimal" value={l.qtyNew} onChange={(e) => set(i, { qtyNew: e.target.value })} />
            </label>
            <label className="field">SL Like New
              <input className="input" inputMode="decimal" value={l.qtyUsed} onChange={(e) => set(i, { qtyUsed: e.target.value })} />
            </label>
          </div>
          {kind === 'in' && (
            <label className="field">Đơn giá (đ, không bắt buộc)
              <input className="input" inputMode="numeric" value={l.price} onChange={(e) => set(i, { price: e.target.value.replace(/\D/g, '') })} />
            </label>
          )}
        </div>
      ))}
      <input className="input" type="search" placeholder="Tìm mã, tên hoặc model (gõ từ 2 ký tự)" value={q} onChange={(e) => setQ(e.target.value)} />
      {found.length > 0 && (
        <div className="suggest">
          {found.map((s) => (
            <button type="button" key={s.code} onClick={() => add(s)}>
              <b>{s.code}</b> {s.name}
              <div className="small muted">{[s.model, s.brand].filter(Boolean).join(' · ')}{s.in_hcm20 ? ` · tồn ${s.stock}` : ' · chưa có ở HCM20'}</div>
            </button>
          ))}
        </div>
      )}
      {kind === 'in' && !adding && <button type="button" className="link" onClick={() => setAdding(true)}>+ Thêm mã vật tư mới</button>}
      {adding && (
        <div className="line">
          <div className="row2">
            <label className="field">Mã nội bộ *<input className="input" value={nu.code} maxLength={50} onChange={(e) => setNu({ ...nu, code: e.target.value.toUpperCase() })} /></label>
            <label className="field">Đơn vị<input className="input" value={nu.unit} onChange={(e) => setNu({ ...nu, unit: e.target.value })} /></label>
          </div>
          <label className="field">Tên vật tư *<input className="input" value={nu.name} maxLength={300} onChange={(e) => setNu({ ...nu, name: e.target.value })} /></label>
          <div className="row2">
            <label className="field">Model<input className="input" value={nu.model} onChange={(e) => setNu({ ...nu, model: e.target.value })} /></label>
            <label className="field">Hãng<input className="input" value={nu.brand} onChange={(e) => setNu({ ...nu, brand: e.target.value })} /></label>
          </div>
          {err && <span className="field-err">{err}</span>}
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => { setAdding(false); setErr(null); }}>Bỏ</button>
            <button type="button" className="btn primary" onClick={createItem}>Thêm mã</button>
          </div>
        </div>
      )}
    </div>
  );
}
