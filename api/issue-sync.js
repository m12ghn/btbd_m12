// POST /api/issue-sync { id } — ghi 1 ticket Checklist ca vào Google Sheet:
//   Sự vụ (kind=incident) -> tab log_su_vu;  Công việc (kind=task) -> tab log_cong_viec.
// Link hình/video: /m?p=<đường dẫn> của app (phải đăng nhập BTBD mới mở được). Nhiều hình thì để chung 1 ô, mỗi link 1 dòng.
// Đọc Supabase bằng CHÍNH token người dùng (RLS), không dùng service_role.
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, GOOGLE_SA_JSON, ISSUE_SHEET_ID (mặc định ACCEPTANCE_SHEET_ID)
import { googleToken, upsertSheetRow, deleteSheetRows } from './_google.js';

const fmt = (iso) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};
const PRIORITY = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' };
const STATUS = { open: 'Chưa xong', done: 'Hoàn tất' };
const MEDIA_OK = /^\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;
const who = (m) => (m ? m.email || m.full_name || '' : '');

const HEAD_INCIDENT = ['Timestamp', 'Mã sự vụ', 'Mã thiết bị', 'Thiết bị', 'Mô tả sự vụ', 'Trạng thái', 'Người ghi nhận (email)',
  'Ngày hoàn tất', 'Người hoàn tất (email)', 'Số hình/video', 'Link hình/video', 'ID'];
const HEAD_TASK = ['Timestamp', 'Mã công việc', 'Mã thiết bị', 'Thiết bị', 'Mô tả công việc', 'Độ ưu tiên', 'Giao cho', 'Dự kiến hoàn tất',
  'Trạng thái', 'Người ghi nhận (email)', 'Ngày hoàn tất', 'Người hoàn tất (email)', 'Số hình/video', 'Link hình/video', 'ID'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const sheetId = process.env.ISSUE_SHEET_ID || process.env.ACCEPTANCE_SHEET_ID;
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });
  const auth = req.headers.authorization || '';
  const id = req.body?.id;
  if (!auth.startsWith('Bearer ') || !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });

  const headers = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12' };
  const sel = '*,creator:profiles!shift_issues_created_by_fkey(email,full_name),completer:profiles!shift_issues_completed_by_fkey(email,full_name)';
  const r1 = await fetch(`${url}/rest/v1/shift_issues?id=eq.${id}&select=${encodeURIComponent(sel)}`, { headers });
  const a = (r1.ok ? await r1.json() : [])[0];
  if (!a) return res.status(r1.status === 401 ? 401 : 404).json({ ok: false, error: 'không tìm thấy ticket hoặc không có quyền' });

  let names = [];
  const ids = (a.assignee_ids || []).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (a.kind === 'task' && ids.length) {
    const r2 = await fetch(`${url}/rest/v1/profiles?id=in.(${ids.join(',')})&select=id,email,full_name`, { headers });
    const ps = r2.ok ? await r2.json() : [];
    names = ids.map((i) => { const p = ps.find((x) => x.id === i); return p ? (p.full_name || p.email) : ''; }).filter(Boolean);
  }

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0];
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return res.status(400).json({ ok: false, error: 'không xác định được địa chỉ app' });
  const links = (Array.isArray(a.media) ? a.media : []).map((m) => m?.path).filter((p) => typeof p === 'string' && MEDIA_OK.test(p))
    .map((p) => `https://${host}/m?p=${encodeURIComponent(p)}`);

  const code = `${a.kind === 'incident' ? 'SV' : 'VC'}-${String(a.code).padStart(4, '0')}`;
  const common = [fmt(a.created_at), code, a.asset_code || '', a.machine || '', a.description];
  const isInc = a.kind === 'incident';
  const row = isInc
    ? [...common, STATUS[a.status] || a.status, who(a.creator), fmt(a.completed_at), who(a.completer), links.length, links.join('\n'), a.id]
    : [...common, PRIORITY[a.priority] || '', names.join(', '), fmt(a.due_at), STATUS[a.status] || a.status, who(a.creator),
        fmt(a.completed_at), who(a.completer), links.length, links.join('\n'), a.id];
  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const tab = isInc ? process.env.ISSUE_TAB_INCIDENT || 'log_su_vu' : process.env.ISSUE_TAB_TASK || 'log_cong_viec';
    if (a.hidden_at) { // đã ẩn: xoá tạm khỏi sheet (Supabase vẫn giữ)
      const removed = await deleteSheetRows({ token, sheetId, tab, idCol: isInc ? 11 : 14, id: a.id });
      return res.status(200).json({ ok: true, hidden: true, removed });
    }
    await upsertSheetRow({ token, sheetId, tab, header: isInc ? HEAD_INCIDENT : HEAD_TASK, row, idCol: isInc ? 11 : 14 });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi ghi Google Sheet' });
  }
  return res.status(200).json({ ok: true });
}
