// POST /api/sheet-sync { mode: 'inspect'|'plan'|'import'|'push', limit?, row? }
// Đồng bộ hai chiều giữa tab DATA của Google Sheet "BÁO CÁO CÔNG VIỆC" và bảng work_reports.
//  - Cột P = Mã phiếu (CV-xxxx), cột Q = ID phiếu trong app. Dòng có Q là dòng đã liên kết với app.
//  - import: dòng sheet chưa liên kết -> nếu trùng phiếu trong app (cùng giờ bắt đầu + nội dung) thì chỉ liên kết, còn lại tạo phiếu mới (source='sheet').
//  - push:   phiếu app (kho HCM20) chưa có trong sheet -> thêm vào cuối DATA, giữ công thức cột K.
// Dùng token người dùng (RLS) để đọc/ghi Supabase; Google bằng service account.
import { googleToken } from './_google.js';

const TAB = 'DATA';
const TYPE_BY_TEXT = [
  [/bảo dưỡng/i, 'bao_duong_dinh_ky'], [/phụ trợ|lắp mới/i, 'phu_tro_lap_moi'], [/trực ca/i, 'truc_ca'],
  [/máy móc|mmtb/i, 'su_co_mmtb'], [/vận hành/i, 'su_co_van_hanh'], [/hệ thống|it, tech|\bit\b/i, 'su_co_he_thong'],
];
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
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40);
const sig = (ms, content) => `${Math.round(ms / 60000)}|${norm(content)}`;
const cvCode = (n) => `CV-${String(n).padStart(4, '0')}`;
const colL = (i) => String.fromCharCode(65 + i);

const toFrac = (v) => {
  if (typeof v === 'number') return v;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v ?? '').trim());
  return m ? (+m[1] * 60 + +m[2]) / 1440 : null;
};
const toDay = (v) => {
  if (typeof v === 'number') return Math.floor(v);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v ?? '').trim());
  return m ? Math.round((Date.UTC(+m[3], +m[2] - 1, +m[1]) - EPOCH) / 86400000) : null;
};

/** Một dòng sheet -> phiếu (hoặc lý do bỏ qua) */
function parseRow(v, rowNo) {
  const content = String(v[1] ?? '').trim();
  const day = toDay(v[7]);
  const fi = toFrac(v[8]);
  const fj = toFrac(v[9]);
  if (!content && day == null) return { skip: 'trống' };
  if (!content) return { skip: 'thiếu nội dung' };
  if (day == null || fi == null) return { skip: 'thiếu ngày/giờ bắt đầu' };
  const type = (TYPE_BY_TEXT.find(([re]) => re.test(String(v[3] ?? ''))) || [])[1];
  if (!type) return { skip: `loại hình lạ: ${String(v[3] ?? '').slice(0, 40)}` };
  const startMs = EPOCH + (day + Math.round(fi * 1440) / 1440) * 86400000 - VN;
  let endMs = null;
  if (fj != null) {
    endMs = EPOCH + (day + Math.round(fj * 1440) / 1440 + (fj < fi ? 1 : 0)) * 86400000 - VN;
  }
  const causeAct = String(v[2] ?? '').trim();
  let cause = '', measure = '';
  if (type.startsWith('su_co')) {
    const m = /nguyên nhân\s*:?\s*([\s\S]*?)\s*biện pháp\s*:?\s*([\s\S]*)/i.exec(causeAct);
    if (m) { cause = m[1].replace(/^[-\s]+/, '').trim(); measure = m[2].trim(); }
  }
  return {
    row: {
      sheet_row: rowNo, task_type: type, started_at: new Date(startMs).toISOString(), ended_at: endMs && endMs >= startMs ? new Date(endMs).toISOString() : null,
      content, cause_action: causeAct, cause, measure, asset_code: String(v[4] ?? '').trim(), error_code: String(v[5] ?? '').trim(),
      staff_name: String(v[13] ?? '').trim().slice(0, 100), status: /hoàn thành/i.test(String(v[11] ?? '')) ? 'done' : 'doing',
    },
    startMs,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const sheetId = process.env.ACCEPTANCE_SHEET_ID;
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.status(503).json({ ok: false, error: 'chưa cấu hình kết nối Google Sheet' });
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ ok: false, error: 'chưa đăng nhập' });
  const mode = req.body?.mode;
  const limit = Math.min(Math.max(+req.body?.limit || 600, 1), 1500);

  const dbh = { apikey: anon, Authorization: auth, 'Accept-Profile': 'btbd_m12', 'Content-Profile': 'btbd_m12', 'Content-Type': 'application/json' };
  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const gh = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const vals = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values`;
    const g = async (u, init) => {
      const r = await fetch(u, { headers: gh, ...init });
      if (!r.ok) throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 200)}`);
      return r.json();
    };

    if (mode === 'inspect') {
      const n = Math.max(+req.body?.row || 10, 1);
      const f = await g(`${vals}/${encodeURIComponent(`${TAB}!A${n}:Q${n}`)}?valueRenderOption=FORMULA`);
      const meta = await g(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties(title,sheetId,gridProperties)`);
      return res.json({ ok: true, row: n, formulas: (f.values?.[0] || []).map((x) => (typeof x === 'string' ? x.slice(0, 160) : x)), sheets: meta.sheets.map((s) => s.properties) });
    }

    // Đọc DATA (giá trị thô: ngày/giờ là số)
    const data = await g(`${vals}/${encodeURIComponent(`${TAB}!A1:Q`)}?valueRenderOption=UNFORMATTED_VALUE`);
    const all = data.values || [];
    const HEAD_ROW = all.slice(0, 40).findIndex((v) => /^stt/i.test(String(v?.[0] ?? '').trim())) + 1; // hàng tiêu đề (STT, Nội dung...)
    if (!HEAD_ROW) throw new Error(`không thấy hàng tiêu đề STT trong 40 hàng đầu của tab ${TAB}`);
    const sheetRows = all.slice(HEAD_ROW - 1);

    // Phiếu hiện có trong app
    const app = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetch(`${url}/rest/v1/work_reports?select=id,code,task_type,started_at,ended_at,warehouse,content,cause_action,cause,measure,asset_code,error_code,voting_code,staff_name,status,source,hidden_at,creator:profiles!work_reports_created_by_fkey(full_name)&order=code.asc&limit=1000&offset=${off}`, { headers: dbh });
      if (!r.ok) return res.status(r.status === 401 ? 401 : 502).json({ ok: false, error: 'không đọc được phiếu trong app' });
      const part = await r.json();
      app.push(...part);
      if (part.length < 1000) break;
    }
    const bySig = new Map();
    const byId = new Map(app.map((a) => [a.id, a]));
    for (const a of app) {
      const k = sig(Date.parse(a.started_at), a.content);
      if (!bySig.has(k)) bySig.set(k, []);
      bySig.get(k).push(a);
    }

    const linkedIds = new Set();
    const toImport = [];
    const toLink = []; // {rowNo, app}
    const skipped = {};
    let lastRow = HEAD_ROW; // hàng cuối có dữ liệu
    for (let i = 1; i < sheetRows.length; i++) {
      const v = sheetRows[i];
      const rowNo = HEAD_ROW + i;
      if (String(v[1] ?? '').trim() || v[7] != null) lastRow = rowNo;
      const qid = String(v[16] ?? '').trim();
      if (qid) { linkedIds.add(qid); continue; }
      const p = parseRow(v, rowNo);
      if (p.skip) { if (p.skip !== 'trống') skipped[p.skip] = (skipped[p.skip] || 0) + 1; continue; }
      const cands = bySig.get(sig(p.startMs, p.row.content));
      const hit = cands?.find((a) => !linkedIds.has(a.id));
      if (hit) { linkedIds.add(hit.id); toLink.push({ rowNo, a: hit }); } else toImport.push(p.row);
    }
    const toPush = app.filter((a) => !linkedIds.has(a.id) && a.warehouse === 'HCM20' && !a.hidden_at && a.task_type in TEXT_BY_TYPE);

    const plan = { sheetRows: sheetRows.length - 1, lastRow, alreadyLinked: sheetRows.filter((v, i) => i && String(v[16] ?? '').trim()).length, toLink: toLink.length, toImport: toImport.length, toPush: toPush.length, skipped, appTotal: app.length };
    if (mode === 'plan') return res.json({ ok: true, plan });

    if (mode === 'stt') { // đánh lại STT phần đuôi: từ dòng đầu tiên STT trống hoặc bị đếm lại từ đầu, nối tiếp số đứng trước
      let prev = 0; let fixing = false; const data = [];
      sheetRows.forEach((v, j) => {
        if (j === 0 || !String(v[1] ?? '').trim()) return; // bỏ hàng tiêu đề và dòng trống (cột B)
        const a = v[0];
        if (typeof a === 'number' && !fixing && a > prev) { prev = a; return; }
        fixing = true; prev += 1;
        if (a !== prev) data.push({ range: `${TAB}!A${HEAD_ROW + j}`, values: [[prev]] });
      });
      if (data.length) await g(`${vals}:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
      return res.json({ ok: true, fixed: data.length, lastStt: prev });
    }

    const writeLinks = async (links) => {
      if (!links.length) return;
      await g(`${vals}:batchUpdate`, {
        method: 'POST',
        body: JSON.stringify({ valueInputOption: 'RAW', data: links.map((l) => ({ range: `${TAB}!P${l.rowNo}:Q${l.rowNo}`, values: [[cvCode(l.code), l.id]] })) }),
      });
    };
    const writeHead = () => g(`${vals}/${encodeURIComponent(`${TAB}!P${HEAD_ROW}:R${HEAD_ROW}`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [['Mã phiếu (app)', 'ID (app)', 'Mã nghiệm thu (Mã số phiếu)']] }) });

    if (mode === 'import') {
      await writeHead();
      const links = toLink.map((l) => ({ rowNo: l.rowNo, id: l.a.id, code: l.a.code }));
      const batch = toImport.slice(0, limit);
      let created = 0;
      for (let i = 0; i < batch.length; i += 300) {
        const chunk = batch.slice(i, i + 300);
        const r = await fetch(`${url}/rest/v1/rpc/import_sheet_rows`, { method: 'POST', headers: dbh, body: JSON.stringify({ p_rows: chunk }) });
        if (!r.ok) throw new Error(`nhập vào app lỗi ${r.status}: ${(await r.json().then((j) => j.message || j.details, () => '')).slice(0, 300)}`);
        const out = await r.json();
        created += out.length;
        links.push(...out.map((o) => ({ rowNo: o.sheet_row, id: o.id, code: o.code })));
        await writeLinks(out.map((o) => ({ rowNo: o.sheet_row, id: o.id, code: o.code }))); // ghi liên kết ngay để chạy lại không trùng
      }
      await writeLinks(toLink.map((l) => ({ rowNo: l.rowNo, id: l.a.id, code: l.a.code })));
      return res.json({ ok: true, created, linked: toLink.length, remaining: toImport.length - batch.length });
    }

    if (mode === 'push') {
      await writeHead();
      await writeLinks(toLink.map((l) => ({ rowNo: l.rowNo, id: l.a.id, code: l.a.code })));
      const batch = toPush.slice(0, limit).sort((x, y) => Date.parse(x.started_at) - Date.parse(y.started_at));
      if (!batch.length) return res.json({ ok: true, pushed: 0, linked: toLink.length });
      const meta = await g(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties(title,sheetId)`);
      const gid = meta.sheets.find((s) => s.properties.title === TAB)?.properties.sheetId;
      const first = lastRow + 1;
      const lastStt = Number([...sheetRows.slice(1)].reverse().find((v) => String(v[1] ?? '').trim())?.[0]) || 0; // STT của dòng dữ liệu cuối
      // 1) sao chép định dạng + công thức từ dòng dữ liệu cuối (A:O) xuống các dòng mới
      await g(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`, {
        method: 'POST',
        body: JSON.stringify({ requests: [{ copyPaste: {
          source: { sheetId: gid, startRowIndex: lastRow - 1, endRowIndex: lastRow, startColumnIndex: 0, endColumnIndex: 15 },
          destination: { sheetId: gid, startRowIndex: first - 1, endRowIndex: first - 1 + batch.length, startColumnIndex: 0, endColumnIndex: 15 },
          pasteType: 'PASTE_NORMAL' } }] }),
      });
      // 2) ghi giá trị (bỏ cột K = công thức Tổng phút)
      const vn = (iso) => { const ms = Date.parse(iso) + VN; const d = Math.floor((ms - EPOCH) / 86400000); const min = Math.round(((ms - EPOCH) / 86400000 - d) * 1440); return { d, f: min / 1440, h: Math.floor(min / 60) }; };
      const rowsAB = []; const rowsCJ = []; const rowsLQ = [];
      batch.forEach((a, i) => {
        const s = vn(a.started_at);
        const e = a.ended_at ? vn(a.ended_at) : null;
        const ca = s.h >= 6 && s.h < 14 ? 'CA 1' : s.h >= 14 && s.h < 22 ? 'CA 2' : 'CA 3';
        const split = a.task_type.startsWith('su_co');
        const cause = split && (a.cause || a.measure)
          ? `Nguyên nhân: ${a.cause || ''}\nBiện pháp: ${a.measure || ''}`
          : a.task_type === 'bao_duong_dinh_ky' && a.cause
            ? `Nguyên nhân: ${a.cause}\nBiện pháp khắc phục: ${a.cause_action || ''}`
            : a.cause_action || '';
        rowsAB.push([lastStt + 1 + i, a.content, cause, TEXT_BY_TYPE[a.task_type]]);
        rowsCJ.push([a.asset_code || '', a.error_code || '', ca, s.d, s.f, e ? e.f : '']);
        rowsLQ.push([a.status === 'done' ? 'Hoàn Thành' : 'Tiếp Tục', 'Freetime', a.staff_name || a.creator?.full_name || '', '', cvCode(a.code), a.id, a.voting_code || '']);
      });
      const r0 = first; const r1 = first + batch.length - 1;
      await g(`${vals}:batchUpdate`, {
        method: 'POST',
        body: JSON.stringify({ valueInputOption: 'RAW', data: [
          { range: `${TAB}!A${r0}:D${r1}`, values: rowsAB },
          { range: `${TAB}!E${r0}:J${r1}`, values: rowsCJ },
          { range: `${TAB}!L${r0}:R${r1}`, values: rowsLQ },
        ] }),
      });
      return res.json({ ok: true, pushed: batch.length, linked: toLink.length, firstRow: r0, lastRow: r1, remaining: toPush.length - batch.length });
    }
    return res.status(400).json({ ok: false, error: 'mode không hợp lệ' });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi đồng bộ' });
  }
}
