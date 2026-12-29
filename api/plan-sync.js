// POST /api/plan-sync         — đọc tab LICH_NGAY_TUAN của sheet Kế hoạch BTBD HCM20 rồi cập nhật btbd_m12.plan_tasks.
// POST /api/plan-sync { id }  — ghi tiến độ 1 việc trở lại sheet (cột G Tiến độ, I Ghi chú); không đè ô công thức.
// Cả hai đều đẩy trước các việc thêm/sửa trong app (dirty) lên sheet: A–F và H–I, giữ nguyên cột tiến độ.
// Dùng token người dùng (RLS/RPC) cho Supabase, service account cho Google.
import { googleToken } from './_google.js';
import { userToken } from './_oauth.js';

const TAB = 'LICH_NGAY_TUAN';
const DONE = 'Hoàn thành';
const DEFAULT_SHEET = '1c2OjUYW-QOMgOH91k8IJfszHvcxGgdZckOYuZmILzS4';

const txt = (v) => String(v ?? '').trim();
const toDate = (v) => {
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
  const m = txt(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

/** Đổi các dòng sheet thành việc; key ổn định theo ngày|khu vực|thiết bị|công việc|lần xuất hiện. */
function parse(values) {
  const seen = new Map();
  const out = [];
  values.forEach((v, i) => {
    const plan_date = toDate(v?.[0]);
    const task = txt(v?.[4]);
    if (i === 0 || !plan_date || !task) return;
    const base = [plan_date, txt(v[2]), txt(v[3]), task].join('|');
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    out.push({
      row: i + 1, key: `${base}|${n}`, plan_date, event: txt(v[1]), area: txt(v[2]), device: txt(v[3]), task,
      staff: txt(v[5]), sheet_progress: txt(v[6]), materials: txt(v[7]), note: txt(v[8]),
    });
  });
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const sheetId = process.env.PLAN_SHEET_ID || DEFAULT_SHEET;
  const auth = req.headers.authorization || '';
  if (!process.env.GOOGLE_SA_JSON && !process.env.GOOGLE_OAUTH_CLIENT_SECRET) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ ok: false, error: 'chưa đăng nhập' });
  const id = req.body?.id;
  if (id && !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });
  const dbh = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12', 'Content-Profile': 'btbd_m12', 'Content-Type': 'application/json' };

  try {
    // chặn người ngoài trước khi đụng tới Google
    let item = null;
    const q = id ? `id=eq.${id}&select=key,done_at,report:work_reports(code),doer:profiles!plan_tasks_done_by_fkey(full_name)` : 'select=id&limit=1';
    const r0 = await fetch(`${url}/rest/v1/plan_tasks?${q}`, { headers: dbh });
    if (!r0.ok) return res.status(r0.status === 401 ? 401 : 502).json({ ok: false, error: 'không đọc được kế hoạch trong app' });
    if (id) {
      item = (await r0.json())[0];
      if (!item) return res.status(404).json({ ok: false, error: 'không tìm thấy việc hoặc không có quyền' });
    }

    // ưu tiên tài khoản đã kết nối (trang Cá nhân), không có thì dùng service account
    const token = await userToken(url, dbh, sheetId) || await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const gh = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values`;
    const read = async (render) => {
      const r = await fetch(`${base}/${encodeURIComponent(`'${TAB}'!A1:I`)}?valueRenderOption=${render}`, { headers: gh });
      if (r.status === 403 || r.status === 404) throw new Error('sheet Kế hoạch chưa chia sẻ quyền chỉnh sửa cho service account');
      if (!r.ok) throw new Error(`Google ${r.status}`);
      return (await r.json()).values || [];
    };
    let rows = parse(await read('UNFORMATTED_VALUE'));

    // đẩy việc thêm/sửa trong app lên sheet trước khi đọc về
    const rd = await fetch(`${url}/rest/v1/plan_tasks?dirty=is.true&warehouse=eq.HCM20&select=id,sheet_key,plan_date,event,area,device,task,staff,materials,note`, { headers: dbh });
    if (!rd.ok) throw new Error('không đọc được việc chờ ghi lên sheet');
    for (const t of await rd.json()) {
      // chặn Google hiểu chữ người dùng nhập thành công thức
      const s = (v) => (/^[=+\-@]/.test(v ?? '') ? `'${v}` : v ?? '');
      const head = [t.plan_date, s(t.event), s(t.area), s(t.device), s(t.task), s(t.staff)];
      const tail = [s(t.materials), s(t.note)];
      let row = t.sheet_key ? rows.find((x) => x.key === t.sheet_key)?.row : null;
      let r;
      if (row) {
        r = await fetch(`${base}:batchUpdate`, { method: 'POST', headers: gh, body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: [
          { range: `'${TAB}'!A${row}:F${row}`, values: [head] }, { range: `'${TAB}'!H${row}:I${row}`, values: [tail] },
        ] }) });
      } else {
        r = await fetch(`${base}/${encodeURIComponent(`'${TAB}'!A1:I1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
          method: 'POST', headers: gh, body: JSON.stringify({ values: [[...head, '', ...tail]] }),
        });
      }
      if (r.status === 403) throw new Error('service account chưa có quyền chỉnh sửa sheet Kế hoạch');
      if (!r.ok) throw new Error(`Google ${r.status}`);
      if (!row) row = Number((await r.json()).updates?.updatedRange?.match(/![A-Z]+(\d+)/)?.[1]);
      rows = parse(await read('UNFORMATTED_VALUE'));
      const key = rows.find((x) => x.row === row)?.key;
      const rp = key && await fetch(`${url}/rest/v1/rpc/plan_pushed`, { method: 'POST', headers: dbh, body: JSON.stringify({ p_id: t.id, p_key: key }) });
      if (!rp || !rp.ok) throw new Error('đã ghi sheet nhưng chưa cập nhật được app');
    }
    if (id) item = (await (await fetch(`${url}/rest/v1/plan_tasks?${q}`, { headers: dbh })).json())[0];

    if (!id) {
      const r1 = await fetch(`${url}/rest/v1/rpc/sync_plan`, {
        method: 'POST', headers: dbh,
        body: JSON.stringify({ p_warehouse: 'HCM20', p_rows: rows.map(({ row, ...x }) => x) }),
      });
      const j = await r1.json().catch(() => ({}));
      if (!r1.ok) return res.status(r1.status === 401 ? 401 : 502).json({ ok: false, error: j.message || `lỗi ${r1.status}` });
      return res.json({ ok: true, total: rows.length, ...j });
    }

    const hit = rows.find((x) => x.key === item.key);
    if (!hit) return res.status(404).json({ ok: false, error: 'dòng này không còn trên sheet (đã sửa ngày/nội dung?)' });
    const formulas = (await read('FORMULA'))[hit.row - 1] || [];
    const isFormula = (c) => String(formulas[c] ?? '').startsWith('=');
    const code = item.report?.code ? `CV-${String(item.report.code).padStart(4, '0')}` : '';
    const data = [];
    // cột G: chỉ xoá khi chính app đã ghi "Hoàn thành"
    if (!isFormula(6) && (item.done_at || hit.sheet_progress === DONE)) data.push({ range: `'${TAB}'!G${hit.row}`, values: [[item.done_at ? DONE : '']] });
    // cột I: chỉ ghi vào ô trống hoặc ô do app ghi trước đó
    if (!isFormula(8) && (!hit.note || /^CV-\d+/.test(hit.note))) {
      data.push({ range: `'${TAB}'!I${hit.row}`, values: [[item.done_at ? [code, item.doer?.full_name].filter(Boolean).join(' · ') : '']] });
    }
    if (!data.length) return res.json({ ok: true, written: 0 });
    const r2 = await fetch(`${base}:batchUpdate`, { method: 'POST', headers: gh, body: JSON.stringify({ valueInputOption: 'RAW', data }) });
    if (r2.status === 403) throw new Error('service account chưa có quyền chỉnh sửa sheet Kế hoạch');
    if (!r2.ok) throw new Error(`Google ${r2.status}`);
    return res.json({ ok: true, written: data.length });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi đồng bộ kế hoạch' });
  }
}
