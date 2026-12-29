// OAuth Google của một tài khoản người dùng (không phải route). Refresh token được mã hoá trước khi lưu DB.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const key = () => createHash('sha256').update(`btbd-google-link:${process.env.GOOGLE_OAUTH_CLIENT_SECRET}`).digest();

export function encrypt(text) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}
function decrypt(text) {
  const [iv, tag, body] = text.split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString('utf8');
}

export async function tokenRequest(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID, client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET, ...params }),
  });
  return r.json();
}

/** Token của tài khoản đã kết nối nếu file sheetId nằm trong các file đã chọn; không thì null (dùng service account). */
export async function userToken(url, dbh, sheetId) {
  if (!process.env.GOOGLE_OAUTH_CLIENT_SECRET) return null;
  const r = await fetch(`${url}/rest/v1/google_link?id=eq.1&select=token_enc,files`, { headers: dbh });
  if (!r.ok) return null;
  const link = (await r.json())[0];
  if (!link?.files?.includes(sheetId)) return null;
  const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: decrypt(link.token_enc) });
  if (!j.access_token) throw new Error('kết nối Google đã hết hạn — vào trang Cá nhân kết nối lại');
  return j.access_token;
}
