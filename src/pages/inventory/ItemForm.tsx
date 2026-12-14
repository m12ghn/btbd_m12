import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';
import type { Stock } from './types';

const PREFIXES = ['ME', 'MF'];

/** Gợi ý mã kế tiếp = số lớn nhất của nhóm + 1 */
async function nextCode(prefix: string) {
  let max = 0;
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase.from('items').select('code').like('code', `${prefix}-%`).order('code').range(i, i + 999);
    if (error) return '';
    for (const r of data ?? []) max = Math.max(max, Number(r.code.slice(prefix.length + 1)) || 0);
    if ((data?.length ?? 0) < 1000) break;
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

/** Tạo mã tồn mới: mã được gợi ý sẵn, người dùng sửa được. */
export default function ItemForm({ onClose, onCreated }: { onClose: () => void; onCreated: (s: Stock) => void }) {
  const { profile } = useAuth();
  const [prefix, setPrefix] = useState(PREFIXES[0]);
  const [f, setF] = useState({ code: '', name: '', model: '', brand: '', unit: 'Cái' });
  const typed = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    nextCode(prefix).then((code) => { if (live && !typed.current) setF((x) => ({ ...x, code })); });
    return () => { live = false; };
  }, [prefix]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async () => {
    const code = f.code.trim().toUpperCase();
    if (!code || !f.name.trim()) return setErr('Nhập mã tồn và tên vật tư');
    const row = { code, name: f.name.trim(), model: f.model.trim() || null, brand: f.brand.trim() || null, unit: f.unit.trim() || null, in_hcm20: true, created_by: profile!.id };
    setSaving(true);
    const { error } = await supabase.from('items').insert(row);
    setSaving(false);
    if (error) return setErr(error.code === '23505' ? `Mã ${code} đã có trong danh mục. Đổi mã khác, hoặc dùng Nhập kho để nhập mã này.` : error.message);
    onCreated({ ...row, total_in: 0, total_out: 0, stock_new: 0, stock_used: 0, stock: 0 });
  };

  return (
    <div onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!saving) save(); } }}>
      <div className="row2">
        <label className="field">Nhóm mã
          <select className="input" value={prefix} onChange={(e) => { typed.current = false; setPrefix(e.target.value); }}>
            {PREFIXES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="field">Mã tồn * <span className="small muted">(gợi ý, sửa được)</span>
          <input className="input" value={f.code} maxLength={50} onChange={(e) => { typed.current = true; setF((x) => ({ ...x, code: e.target.value.toUpperCase() })); }} />
        </label>
      </div>
      <label className="field">Tên vật tư *<input className="input" value={f.name} maxLength={300} onChange={set('name')} /></label>
      <div className="row2">
        <label className="field">Model<input className="input" value={f.model} maxLength={200} onChange={set('model')} /></label>
        <label className="field">Hãng<input className="input" value={f.brand} maxLength={100} onChange={set('brand')} /></label>
      </div>
      <label className="field">Đơn vị<input className="input" value={f.unit} maxLength={30} onChange={set('unit')} /></label>
      {err && <span className="field-err">{err}</span>}
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onClose}>Hủy</button>
        <button type="button" className="btn primary" disabled={saving} onClick={save}>{saving ? 'Đang lưu…' : 'Tạo mã'}</button>
      </div>
    </div>
  );
}
