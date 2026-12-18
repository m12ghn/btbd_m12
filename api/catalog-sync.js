// POST /api/catalog-sync — đọc tab "Machine List" (Mã nội bộ = cột C) rồi cập nhật danh mục Mã MMTB trong Supabase
// qua RPC btbd_m12.sync_machines (dùng token người dùng, không dùng service_role). Mã không còn trên sheet -> ngừng dùng (active=false).
import { googleToken } from './_google.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const sheetId = process.env.ACCEPTANCE_SHEET_ID;
  const auth = req.headers.authorization || '';
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ ok: false, error: 'chưa đăng nhập' });
  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("'Machine List'!A1:F")}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`Google ${r.status}`);
    const vals = (await r.json()).values || [];
    const head = vals.findIndex((v) => /mã nội bộ/i.test(String(v?.[2] ?? '')));
    if (head < 0) throw new Error('không thấy cột "Mã nội bộ" trong tab Machine List');
    const rows = vals.slice(head + 1).filter((v) => String(v?.[2] ?? '').trim())
      .map((v) => ({ code: String(v[2]).trim(), name: String(v[1] ?? '').trim(), grp: String(v[5] ?? '').trim() }));
    const rpc = await fetch(`${url}/rest/v1/rpc/sync_machines`, {
      method: 'POST',
      headers: { apikey: anon, Authorization: auth, 'Content-Type': 'application/json', 'Content-Profile': 'btbd_m12' },
      body: JSON.stringify({ p_rows: rows }),
    });
    const j = await rpc.json().catch(() => ({}));
    if (!rpc.ok) return res.status(rpc.status === 401 ? 401 : 502).json({ ok: false, error: j.message || `lỗi ${rpc.status}` });
    return res.json({ ok: true, total: rows.length, ...j });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi đọc Machine List' });
  }
}
