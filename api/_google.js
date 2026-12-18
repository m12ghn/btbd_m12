// Dùng chung: lấy access token Google từ service account (không phải route).
import { createSign } from 'node:crypto';

const b64u = (x) => Buffer.from(x).toString('base64url');

/** Lấy access token Google từ service account (JWT RS256, không cần thư viện). */
export async function googleToken(sa) {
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


/** Ghi 1 dòng vào tab (tự tạo tab + tiêu đề nếu chưa có); trùng ID ở cột idCol (0-based) thì ghi đè dòng cũ. */
export async function upsertSheetRow({ token, sheetId, tab, header, row, idCol }) {
  const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
  const lastCol = String.fromCharCode(65 + header.length - 1);
  const q = (a1) => encodeURIComponent(`'${tab}'!${a1}`);
  const get = () => fetch(`${base}/values/${q(`A1:${lastCol}`)}?majorDimension=COLUMNS`, { headers: h });
  let r0 = await get();
  if (r0.status === 400) {
    const ra = await fetch(`${base}:batchUpdate`, { method: 'POST', headers: h, body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] }) });
    if (!ra.ok) throw new Error(`không tạo được tab "${tab}" (${ra.status})`);
    r0 = await get();
  }
  if (!r0.ok) throw new Error(`Google Sheets lỗi ${r0.status}: chưa chia sẻ file cho service account hoặc chưa bật Sheets API`);
  const cols = (await r0.json()).values || [];
  if (!(cols[0] || []).length) {
    const rh = await fetch(`${base}/values/${q(`A1:${lastCol}1`)}?valueInputOption=RAW`, { method: 'PUT', headers: h, body: JSON.stringify({ values: [header] }) });
    if (!rh.ok) throw new Error(`ghi tiêu đề lỗi ${rh.status}`);
  }
  const at = (cols[idCol] || []).indexOf(row[idCol]);
  const r1 = at >= 1
    ? await fetch(`${base}/values/${q(`A${at + 1}:${lastCol}${at + 1}`)}?valueInputOption=RAW`, { method: 'PUT', headers: h, body: JSON.stringify({ values: [row] }) })
    : await fetch(`${base}/values/${q(`A1:${lastCol}1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', headers: h, body: JSON.stringify({ values: [row] }) });
  if (!r1.ok) throw new Error(`ghi dòng lỗi ${r1.status}`);
}

/** Xoá (tạm) mọi dòng có ID ở cột idCol (0-based) khỏi tab; không có tab/không thấy dòng thì thôi. Trả số dòng đã xoá. */
export async function deleteSheetRows({ token, sheetId, tab, idCol, id }) {
  const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
  const L = String.fromCharCode(65 + idCol);
  const r0 = await fetch(`${base}/values/${encodeURIComponent(`'${tab}'!${L}1:${L}`)}?majorDimension=COLUMNS&valueRenderOption=UNFORMATTED_VALUE`, { headers: h });
  if (r0.status === 400) return 0; // chưa có tab
  if (!r0.ok) throw new Error(`Google Sheets lỗi ${r0.status}`);
  const col = (await r0.json()).values?.[0] || [];
  const rows = [];
  col.forEach((v, i) => { if (i >= 1 && v === id) rows.push(i); }); // 0-based, bỏ hàng đầu
  if (!rows.length) return 0;
  const meta = await (await fetch(`${base}?fields=sheets.properties(title,sheetId)`, { headers: h })).json();
  const gid = meta.sheets?.find((s) => s.properties.title === tab)?.properties.sheetId;
  if (gid == null) return 0;
  const requests = rows.sort((a, b) => b - a).map((i) => ({ deleteDimension: { range: { sheetId: gid, dimension: 'ROWS', startIndex: i, endIndex: i + 1 } } }));
  const r1 = await fetch(`${base}:batchUpdate`, { method: 'POST', headers: h, body: JSON.stringify({ requests }) });
  if (!r1.ok) throw new Error(`xoá dòng lỗi ${r1.status}`);
  return rows.length;
}
