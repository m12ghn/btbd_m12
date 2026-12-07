import { useState } from 'react';
import { supabase, supabaseConfigured, isAllowedEmail, ALLOWED_DOMAIN } from '../lib/supabase';
import { useAuth } from './AuthProvider';

export default function LoginPage() {
  const { error: authError } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const google = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { hd: ALLOWED_DOMAIN, prompt: 'select_account' },
      },
    });
  };

  const sendCode = async () => {
    const e = email.trim().toLowerCase();
    if (!isAllowedEmail(e)) return setMsg('Vui lòng dùng email @ghn.vn');
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setMsg(error.message);
    setStep('code');
    setMsg('Đã gửi mã về email. Kiểm tra hộp thư (cả mục Spam).');
  };

  const verify = async () => {
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setMsg('Mã không đúng hoặc đã hết hạn.');
  };

  return (
    <div className="login">
      <div className="card login-card">
        <h1>BTBD Kho M12</h1>
        <p className="muted">Đăng nhập bằng tài khoản @ghn.vn</p>
        {!supabaseConfigured && <p className="error">Chưa cấu hình VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.</p>}
        {authError && <p className="error">{authError}</p>}

        <button className="btn primary block" onClick={google}>Đăng nhập bằng Google (@ghn.vn)</button>

        <div className="divider">hoặc nhận mã qua email</div>

        {step === 'email' ? (
          <>
            <input className="input" type="email" placeholder="ten@ghn.vn" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn block" disabled={busy} onClick={sendCode}>Gửi mã</button>
          </>
        ) : (
          <>
            <input className="input" inputMode="numeric" placeholder="Mã 6 số" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn block" disabled={busy} onClick={verify}>Xác nhận</button>
            <button className="link" onClick={() => setStep('email')}>Đổi email</button>
          </>
        )}
        {msg && <p className="muted">{msg}</p>}
      </div>
    </div>
  );
}
