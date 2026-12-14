import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { nf } from '../../lib/fmt';
import { useAuth } from '../../auth/AuthProvider';
import { num, type Stock } from './types';

/** Sửa tồn theo số đếm thực tế; phần chênh lệch được ghi vào log nhập/xuất. */
export default function AdjustForm({ item, onClose, onSaved }: { item: Stock; onClose: () => void; onSaved: (t: string) => void }) {
  const { profile } = useAuth();
  const [qtyNew, setQtyNew] = useState(String(Math.max(item.stock_new, 0)));
  const [qtyUsed, setQtyUsed] = useState(String(Math.max(item.stock_used, 0)));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const bad = [qtyNew, qtyUsed].some((v) => !/^\d+([.,]\d+)?$/.test(v.trim()));
  const dNew = num(qtyNew) - item.stock_new, dUsed = num(qtyUsed) - item.stock_used;
  const error = bad ? 'Số tồn phải từ 0 trở lên' : !dNew && !dUsed ? 'Số tồn chưa thay đổi' : !reason.trim() ? 'Nhập lý do sửa tồn' : null;
  const diff = (d: number) => (d > 0 ? `+${nf(d, 2)}` : nf(d, 2));

  const save = async () => {
    if (error) return;
    setSaving(true);
    setErr(null);
    const { error: e } = await supabase.rpc('adjust_stock', {
      p_code: item.code, p_new: num(qtyNew), p_used: num(qtyUsed), p_reason: reason.trim(),
      p_person: profile?.full_name || profile?.email || null,
    });
    setSaving(false);
    if (e) return setErr('Sửa tồn lỗi: ' + e.message);
    onSaved(`Đã sửa tồn ${item.code}, đã ghi vào log nhập/xuất`);
  };

  return (
    <div className="msheet-scrim">
      <div className="msheet" role="dialog" aria-modal>
        <h3>Sửa tồn {item.code}</h3>
        <p className="small muted">{item.name}<br />Đang ghi: New {nf(item.stock_new, 2)}, Like New {nf(item.stock_used, 2)}</p>
        <div className="row2">
          <label className="field">Tồn New thực tế *<input className="input" inputMode="decimal" value={qtyNew} onChange={(e) => setQtyNew(e.target.value)} /></label>
          <label className="field">Tồn Like New thực tế *<input className="input" inputMode="decimal" value={qtyUsed} onChange={(e) => setQtyUsed(e.target.value)} /></label>
        </div>
        {!bad && (dNew !== 0 || dUsed !== 0) && <p className="small">Chênh lệch: New {diff(dNew)}, Like New {diff(dUsed)}</p>}
        <label className="field">Lý do *<input className="input" value={reason} maxLength={300} placeholder="VD: kiểm kê thực tế" onChange={(e) => setReason(e.target.value)} /></label>
        {err && <span className="field-err">{err}</span>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button type="button" className="btn primary" disabled={!!error || saving} title={error ?? undefined} onClick={save}>{saving ? 'Đang lưu…' : 'Lưu tồn'}</button>
        </div>
      </div>
    </div>
  );
}
