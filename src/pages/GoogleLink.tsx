import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Msg, { useMsg } from '../components/Msg';
import { fmtDT } from '../lib/fmt';

type Info = { ready: boolean; clientId?: string; apiKey?: string; appId?: string; link: { email: string | null; files: string[]; updated_at: string } | null };
/** Các sheet app cần đọc/ghi: người kết nối chọn đúng các file này. */
const SHEETS = ['1c2OjUYW-QOMgOH91k8IJfszHvcxGgdZckOYuZmILzS4', '1xdA4Eij4Ca84hBqYjZphMdcHPwl90duy4mxJh3gDt6s'];
const SCOPE = 'openid email https://www.googleapis.com/auth/drive.file';

/* eslint-disable @typescript-eslint/no-explicit-any */
const w = window as any;
const script = (src: string) => new Promise<void>((resolve, reject) => {
  if (document.querySelector(`script[src="${src}"]`)) return resolve();
  const s = document.createElement('script');
  s.src = src; s.onload = () => resolve(); s.onerror = () => { s.remove(); reject(new Error('không tải được thư viện Google')); };
  document.head.appendChild(s);
});

async function call(body?: object) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch('/api/google-link', {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${data.session?.access_token}`, 'Content-Type': 'application/json', 'X-Requested-With': 'btbd' },
    body: body && JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new Error(j.error || `lỗi máy chủ (${res.status})`);
  return j;
}

/** Thẻ kết nối Google (chỉ Dev thấy). */
export default function GoogleLink() {
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useMsg();
  const load = useCallback(() => call().then(setInfo).catch((e) => setMsg({ ok: false, t: e.message })), [setMsg]);
  useEffect(() => { load(); }, [load]);
  // tải sẵn thư viện để cửa sổ đăng nhập mở ngay khi bấm (không bị trình duyệt chặn popup)
  useEffect(() => {
    script('https://accounts.google.com/gsi/client').catch(() => {});
    script('https://apis.google.com/js/api.js').then(() => w.gapi.load('picker')).catch(() => {});
  }, []);

  const pick = (token: string) => new Promise<string[]>((resolve) => {
    const p = w.google.picker;
    const view = new p.DocsView(p.ViewId.SPREADSHEETS).setFileIds(SHEETS.join(','));
    new p.PickerBuilder().addView(view).enableFeature(p.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token).setDeveloperKey(info!.apiKey).setAppId(info!.appId).setLocale('vi')
      .setCallback((d: any) => {
        if (d.action === p.Action.PICKED) resolve(d.docs.map((x: any) => x.id));
        else if (d.action === p.Action.CANCEL) resolve([]);
      }).build().setVisible(true);
  });

  const connect = () => {
    if (!w.google?.accounts || !w.google?.picker) return setMsg({ ok: false, t: 'Thư viện Google chưa tải xong, thử lại sau vài giây' });
    setBusy(true);
    w.google.accounts.oauth2.initCodeClient({
      client_id: info!.clientId, scope: SCOPE, ux_mode: 'popup', select_account: true,
      callback: async ({ code, error }: { code?: string; error?: string }) => {
        try {
          if (!code) throw new Error(error || 'bạn chưa cho phép');
          const r = await call({ code });
          const files = await pick(r.accessToken);
          await call({ files });
          setMsg(files.length ? { ok: true, t: `Đã kết nối ${r.email}, chọn ${files.length} file` } : { ok: false, t: 'Đã đăng nhập nhưng chưa chọn file nào' });
        } catch (e) {
          setMsg({ ok: false, t: `Chưa kết nối được: ${(e as Error).message}` });
        }
        setBusy(false);
        load();
      },
      error_callback: () => { setBusy(false); setMsg({ ok: false, t: 'Cửa sổ Google đã đóng hoặc bị chặn' }); },
    }).requestCode();
  };

  return (
    <>
      <h2 className="sec-title">Kết nối Google Sheet</h2>
      <Msg m={msg} />
      <div className="card">
        {!info ? <div className="muted">Đang kiểm tra…</div>
          : !info.ready ? <div className="muted">Máy chủ chưa có cấu hình OAuth (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_API_KEY).</div>
          : (
            <>
              <p>{info.link ? <>Đang dùng <b>{info.link.email}</b> · {info.link.files.length} file · {fmtDT(info.link.updated_at)}</> : 'Chưa kết nối. Đăng nhập tài khoản có quyền sửa sheet rồi chọn file.'}</p>
              <button className="btn primary" disabled={busy} onClick={connect}>{busy ? 'Đang kết nối…' : info.link ? 'Kết nối lại' : 'Kết nối Google'}</button>
            </>
          )}
      </div>
    </>
  );
}
