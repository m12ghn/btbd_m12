// POST /api/acceptance-sync { id } — ghi 1 phiếu Nghiệm thu vào Google Sheet bằng Google service account (Sheets API).
// Đọc/ghi Supabase bằng CHÍNH token người dùng (RLS kiểm is_member), không dùng service_role.
// Biến môi trường (Vercel, chỉ server):
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
//   GOOGLE_SA_JSON          = toàn bộ nội dung file khoá JSON của service account
//   ACCEPTANCE_SHEET_ID     = ID Google Sheet "[M12] - BTBD NGHIỆM THU"
//   ACCEPTANCE_SHEET_TAB    = tên tab (mặc định "report")
import { createSign } from 'node:crypto';

const HEADER = [
  'Timestamp', 'Mã phiếu (app)', 'Voting code/Mã số phiếu', 'Equipment code/Mã số thiết bị', 'Machine/Máy móc thiết bị',
  'Maintennance Staff/Nhân viên bảo trì', 'Cause/Nguyên nhân', 'Remedies/Biện pháp khắc phục',
  'Implementation day/Ngày thực hiện', 'Begin/Thời gian bắt đầu', 'Finish day/Ngày hoàn thành', 'End/Thời gian kết thúc',
  'Người nhập (email)', 'ID',
];

const b64u = (x) => Buffer.from(x).toString('base64url');

/** Lấy access token Google từ service account (JWT RS256, không cần thư viện). */
async function googleToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('service account không lấy được token Google');
  return j.access_token;
}

/** Ghi dòng vào sheet; trùng ID (cột N) thì ghi đè dòng cũ. */
async function writeRow(sheetId, tab, row) {
  const sa = JSON.parse(process.env.GOOGLE_SA_JSON);
  const token = await googleToken(sa);
  const api = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values`;
  const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const q = (a1) => encodeURIComponent(`'${tab}'!${a1}`);

  let r0 = await fetch(`${api}/${q('A1:N')}?majorDimension=COLUMNS`, { headers: h });
  if (r0.status === 400) {
    // Chưa có tab (file mới sao chép từ báo cáo công việc): tự tạo tab rồi đọc lại
    const why = (await r0.clone().json().catch(() => null))?.error?.message ?? '';
    if (/Unable to parse range/i.test(why)) {
      const ra = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`, {
        method: 'POST', headers: h, body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] }),
      });
      if (!ra.ok) throw new Error(`không tạo được tab "${tab}" (${ra.status})`);
      r0 = await fetch(`${api}/${q('A1:N')}?majorDimension=COLUMNS`, { headers: h });
    }
  }
  if (r0.status === 403) {
    // 403 có nhiều nguyên nhân (chưa share, Sheets API chưa bật...): giữ lại lý do Google trả về
    const why = (await r0.json().catch(() => null))?.error?.message ?? '';
    if (/has not been used|is disabled/i.test(why)) throw new Error(`chưa bật Google Sheets API: ${why}`);
    throw new Error(`Google từ chối (403): ${why} — kiểm tra đã share sheet cho ${sa.client_email} quyền Người chỉnh sửa`);
  }
  if (!r0.ok) throw new Error(`Google Sheets lỗi ${r0.status}`);
  const cols = (await r0.json()).values || [];
  const colA = cols[0] || [];
  const colN = cols[13] || [];

  if (colA.length === 0) {
    const rh = await fetch(`${api}/${q('A1:N1')}?valueInputOption=RAW`, { method: 'PUT', headers: h, body: JSON.stringify({ values: [HEADER] }) });
    if (!rh.ok) throw new Error(`ghi tiêu đề lỗi ${rh.status}`);
  }
  const at = colN.indexOf(row[13]);
  const r1 = at >= 1
    ? await fetch(`${api}/${q(`A${at + 1}:N${at + 1}`)}?valueInputOption=RAW`, { method: 'PUT', headers: h, body: JSON.stringify({ values: [row] }) })
    : await fetch(`${api}/${q('A1:N1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', headers: h, body: JSON.stringify({ values: [row] }) });
  if (!r1.ok) throw new Error(`ghi dòng lỗi ${r1.status}`);
}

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
  const sheetId = process.env.ACCEPTANCE_SHEET_ID;
  const tab = process.env.ACCEPTANCE_SHEET_TAB || 'report';
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });

  const auth = req.headers.authorization || '';
  const id = req.body?.id;
  if (!auth.startsWith('Bearer ') || !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });

  const headers = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12', 'Content-Profile': 'btbd_m12', 'Content-Type': 'application/json' };
  const sel = 'id,code,voting_code,equipment_code:asset_code,machine,staff_name,cause:content,remedies:cause_action,started_at,ended_at,created_at,creator:profiles!work_reports_created_by_fkey(email,full_name)';
  const r1 = await fetch(`${url}/rest/v1/work_reports?task_type=eq.bao_duong_dinh_ky&id=eq.${id}&select=${encodeURIComponent(sel)}`, { headers });
  const rows = r1.ok ? await r1.json() : [];
  const a = rows[0];
  if (!a) return res.status(r1.status === 401 ? 401 : 404).json({ ok: false, error: 'không tìm thấy phiếu hoặc không có quyền' });

  const row = [
    fmt(a.created_at),
    `CV-${String(a.code).padStart(4, '0')}`,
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
    await writeRow(sheetId, tab, [...row, a.id]);
  } catch (e) {
    error = e.message || 'lỗi ghi Google Sheet';
  }

  await fetch(`${url}/rest/v1/work_reports?id=eq.${id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(error ? { sheet_error: error } : { sheet_synced_at: new Date().toISOString(), sheet_error: null }),
  });

  return res.status(error ? 502 : 200).json(error ? { ok: false, error } : { ok: true });
}
