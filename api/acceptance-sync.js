// POST /api/acceptance-sync { id } — đẩy 1 phiếu Nghiệm thu sang Google Sheet qua Apps Script web app.
// Đọc/ghi Supabase bằng CHÍNH token người dùng (RLS kiểm is_member), không dùng service_role.
// Biến môi trường (Vercel): VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, ACCEPTANCE_SCRIPT_URL, ACCEPTANCE_SCRIPT_SECRET.

const fmt = (iso, part) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const h = p.hour === '24' ? '00' : p.hour;
  if (part === 'date') return `${p.day}/${p.month}/${p.year}`;
  if (part === 'time') return `${h}:${p.minute}`;
  return `${p.day}/${p.month}/${p.year} ${h}:${p.minute}`;
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const scriptUrl = process.env.ACCEPTANCE_SCRIPT_URL;
  const secret = process.env.ACCEPTANCE_SCRIPT_SECRET;
  if (!scriptUrl || !secret) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });

  const auth = req.headers.authorization || '';
  const id = req.body?.id;
  if (!auth.startsWith('Bearer ') || !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });

  const headers = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12', 'Content-Profile': 'btbd_m12', 'Content-Type': 'application/json' };
  const sel = 'id,code,voting_code,equipment_code,machine,staff_name,cause,remedies,started_at,ended_at,created_at,creator:profiles!acceptances_created_by_fkey(email,full_name)';
  const r1 = await fetch(`${url}/rest/v1/acceptances?id=eq.${id}&select=${encodeURIComponent(sel)}`, { headers });
  const rows = r1.ok ? await r1.json() : [];
  const a = rows[0];
  if (!a) return res.status(r1.status === 401 ? 401 : 404).json({ ok: false, error: 'không tìm thấy phiếu hoặc không có quyền' });

  const row = [
    fmt(a.created_at),
    `NT-${String(a.code).padStart(4, '0')}`,
    a.voting_code,
    a.equipment_code || '',
    a.machine,
    a.staff_name,
    a.cause,
    a.remedies,
    fmt(a.started_at, 'date'),
    fmt(a.started_at, 'time'),
    fmt(a.ended_at, 'date'),
    fmt(a.ended_at, 'time'),
    a.creator?.email || '',
  ];

  let error = null;
  try {
    const r2 = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, id: a.id, row: [...row, a.id] }),
      redirect: 'follow',
    });
    const j = await r2.json().catch(() => null);
    if (!j?.ok) error = j?.error || `Apps Script trả lỗi (${r2.status})`;
  } catch (e) {
    error = 'không gọi được Apps Script';
  }

  await fetch(`${url}/rest/v1/acceptances?id=eq.${id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(error ? { sheet_error: error } : { sheet_synced_at: new Date().toISOString(), sheet_error: null }),
  });

  return res.status(error ? 502 : 200).json(error ? { ok: false, error } : { ok: true });
}
