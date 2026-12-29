// GET  /api/google-link                 — cấu hình để mở cửa sổ Google và trạng thái kết nối.
// POST /api/google-link { code }        — đổi mã đăng nhập lấy refresh token, lưu mã hoá; trả access token ngắn hạn để chọn file.
// POST /api/google-link { files: [id] } — ghi nhận các file app được phép đọc/ghi.
// Chỉ vai trò dev được kết nối (RLS chặn thêm một lần nữa).
import { encrypt, tokenRequest } from './_oauth.js';

export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ ok: false, error: 'chưa đăng nhập' });
  const dbh = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12', 'Content-Profile': 'btbd_m12', 'Content-Type': 'application/json' };
  try {
    const rr = await fetch(`${url}/rest/v1/rpc/my_role`, { method: 'POST', headers: dbh, body: '{}' });
    if (!rr.ok || (await rr.json()) !== 'dev') return res.status(403).json({ ok: false, error: 'chỉ Dev được kết nối Google' });

    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const apiKey = process.env.GOOGLE_API_KEY;
    const ready = !!(clientId && apiKey && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
    if (req.method === 'GET') {
      const r = await fetch(`${url}/rest/v1/google_link?id=eq.1&select=email,files,updated_at`, { headers: dbh });
      const link = r.ok ? (await r.json())[0] || null : null;
      return res.json({ ok: true, ready, clientId, apiKey, appId: clientId?.split('-')[0], link });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận GET/POST' });
    if (!ready) return res.status(503).json({ ok: false, error: 'chưa cấu hình OAuth trên Vercel' });
    // chỉ nhận yêu cầu do chính trang của app gửi
    if (req.headers['x-requested-with'] !== 'btbd') return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });

    const save = async (method, query, body) => {
      const r = await fetch(`${url}/rest/v1/google_link${query}`, {
        method, headers: { ...dbh, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`không lưu được kết nối (${r.status})`);
    };
    const { code, files } = req.body || {};
    if (Array.isArray(files)) {
      const ids = files.filter((x) => /^[\w-]{20,}$/.test(x)).slice(0, 10);
      await save('PATCH', '?id=eq.1', { files: ids, updated_at: new Date().toISOString() });
      return res.json({ ok: true });
    }
    if (typeof code !== 'string') return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });
    const j = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: 'postmessage' });
    if (!j.refresh_token) return res.status(502).json({ ok: false, error: j.error_description || 'Google không trả refresh token — thu hồi quyền cũ rồi kết nối lại' });
    const email = j.id_token ? JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url')).email : null;
    await save('POST', '', { id: 1, email, token_enc: encrypt(j.refresh_token), files: [], updated_at: new Date().toISOString() });
    return res.json({ ok: true, email, accessToken: j.access_token });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi kết nối Google' });
  }
}
