// POST /api/work-sync { id } — tự đẩy 1 Báo cáo công việc (HCM20) vào tab DATA: có dòng (cột Q = ID) thì cập nhật, chưa có thì thêm cuối.
// Dùng token người dùng (RLS) đọc Supabase; Google bằng service account. Dùng chung quy ước cột với api/sheet-sync.js.
import { googleToken, deleteSheetRows } from './_google.js';

const TAB = 'DATA';
const TEXT_BY_TYPE = {
  bao_duong_dinh_ky: 'Thời gian bảo dưỡng định kỳ',
  phu_tro_lap_moi: 'Thời gian thực hiện công việc phụ trợ, lắp mới',
  truc_ca: 'Thời gian trực ca sản xuất',
  su_co_mmtb: 'Thời gian khắc phục sự cố Máy móc thiết bị',
  su_co_van_hanh: 'Thời gian khắc phục sự cố vận hành',
  su_co_he_thong: 'Thời gian khắc phục sự cố do hệ thống (IT, Tech)',
};
const EPOCH = Date.UTC(1899, 11, 30);
const VN = 7 * 3600000;
const vn = (iso) => { const ms = Date.parse(iso) + VN; const d = Math.floor((ms - EPOCH) / 86400000); const min = Math.round(((ms - EPOCH) / 86400000 - d) * 1440); return { d, f: min / 1440, h: Math.floor(min / 60) }; };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const sheetId = process.env.ACCEPTANCE_SHEET_ID;
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });
  const auth = req.headers.authorization || '';
  const id = req.body?.id;
  if (!auth.startsWith('Bearer ') || !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });

  const dbh = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12' };
  const sel = 'id,code,task_type,started_at,ended_at,warehouse,content,cause_action,cause,measure,asset_code,error_code,voting_code,staff_name,status,hidden_at,creator:profiles!work_reports_created_by_fkey(full_name)';
  const r1 = await fetch(`${url}/rest/v1/work_reports?id=eq.${id}&select=${encodeURIComponent(sel)}`, { headers: dbh });
  const a = (r1.ok ? await r1.json() : [])[0];
  if (!a) return res.status(r1.status === 401 ? 401 : 404).json({ ok: false, error: 'không tìm thấy phiếu hoặc không có quyền' });
  if (a.hidden_at) { // đã ẩn: xoá tạm khỏi DATA (Supabase vẫn giữ)
    try {
      const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
      const removed = await deleteSheetRows({ token, sheetId, tab: TAB, idCol: 16, id: a.id });
      return res.json({ ok: true, hidden: true, removed });
    } catch (err) {
      return res.status(502).json({ ok: false, error: err.message || 'lỗi xoá khỏi Google Sheet' });
    }
  }
  if (a.warehouse !== 'HCM20' || !(a.task_type in TEXT_BY_TYPE)) return res.json({ ok: true, skipped: true });

  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const gh = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
    const g = async (u, init) => {
      const r = await fetch(u, { headers: gh, ...init });
      if (!r.ok) throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 160)}`);
      return r.json();
    };
    const cols = await g(`${base}/values:batchGet?majorDimension=COLUMNS&valueRenderOption=UNFORMATTED_VALUE&ranges=${['A', 'B', 'Q'].map((c) => encodeURIComponent(`${TAB}!${c}1:${c}`)).join('&ranges=')}`);
    const [colA, colB, colQ] = cols.valueRanges.map((v) => v.values?.[0] || []);

    const s = vn(a.started_at);
    const e = a.ended_at ? vn(a.ended_at) : null;
    const ca = s.h >= 6 && s.h < 14 ? 'CA 1' : s.h >= 14 && s.h < 22 ? 'CA 2' : 'CA 3';
    const cause = a.task_type.startsWith('su_co') && (a.cause || a.measure) ? `Nguyên nhân: ${a.cause || ''}\nBiện pháp: ${a.measure || ''}` : a.cause_action || '';
    const causeX = a.task_type === 'bao_duong_dinh_ky' && a.cause ? `Nguyên nhân: ${a.cause}\nBiện pháp khắc phục: ${a.cause_action || ''}` : cause;
    const bd = [a.content, causeX, TEXT_BY_TYPE[a.task_type]];
    const ej = [a.asset_code || '', a.error_code || '', ca, s.d, s.f, e ? e.f : ''];
    const lq = [a.status === 'done' ? 'Hoàn Thành' : 'Tiếp Tục', 'Freetime', a.staff_name || a.creator?.full_name || '', '', `CV-${String(a.code).padStart(4, '0')}`, a.id, a.voting_code || ''];

    const head = colA.findIndex((v) => /^stt/i.test(String(v ?? '').trim())) + 1;
    if (head) await g(`${base}/values/${encodeURIComponent(`${TAB}!P${head}:R${head}`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [['Mã phiếu (app)', 'ID (app)', 'Mã nghiệm thu (Mã số phiếu)']] }) });
    const at = colQ.indexOf(a.id);
    if (at >= 1) { // cập nhật dòng cũ (giữ STT, Tổng phút)
      const n = at + 1;
      await g(`${base}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [
        { range: `${TAB}!B${n}:D${n}`, values: [bd] }, { range: `${TAB}!E${n}:J${n}`, values: [ej] }, { range: `${TAB}!L${n}:R${n}`, values: [lq] },
      ] }) });
      return res.json({ ok: true, updated: n });
    }
    // thêm dòng cuối: sao chép định dạng + công thức từ dòng dữ liệu cuối
    let lastRow = 0;
    colB.forEach((v, i) => { if (String(v ?? '').trim()) lastRow = i + 1; });
    if (!lastRow) throw new Error('không tìm thấy dữ liệu trong tab DATA');
    const stt = (Number(colA[lastRow - 1]) || 0) + 1; // nối tiếp STT của dòng dữ liệu cuối
    const meta = await g(`${base}?fields=sheets.properties(title,sheetId)`);
    const gid = meta.sheets.find((x) => x.properties.title === TAB)?.properties.sheetId;
    const n = lastRow + 1;
    await g(`${base}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ copyPaste: {
      source: { sheetId: gid, startRowIndex: lastRow - 1, endRowIndex: lastRow, startColumnIndex: 0, endColumnIndex: 15 },
      destination: { sheetId: gid, startRowIndex: n - 1, endRowIndex: n, startColumnIndex: 0, endColumnIndex: 15 },
      pasteType: 'PASTE_NORMAL' } }] }) });
    await g(`${base}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [
      { range: `${TAB}!A${n}:D${n}`, values: [[stt, ...bd]] }, { range: `${TAB}!E${n}:J${n}`, values: [ej] }, { range: `${TAB}!L${n}:R${n}`, values: [lq] },
    ] }) });
    return res.json({ ok: true, appended: n });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message || 'lỗi ghi Google Sheet' });
  }
}
