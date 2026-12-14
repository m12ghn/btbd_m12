import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isAllowedEmail } from '../lib/supabase';

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: 'staff' | 'lead' | 'manager' | 'dev';
  warehouse: string | null;
  active: boolean;
};

type Ctx = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
};

/** Đọc hồ sơ BTBD; lần đầu thì tạo (role staff). Nếu tạo bị trùng (đã có người tạo trước) thì đọc lại. */
async function loadProfile(s: Session): Promise<{ data: Profile | null; err: string | null }> {
  const allowed = await supabase.rpc('is_allowed');
  if (allowed.data === false) return { data: null, err: `${s.user.email} chưa có trong danh sách được dùng app. Liên hệ quản lý để được thêm.` };
  const read = () => supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
  const first = await read();
  if (first.data) return { data: first.data as Profile, err: null };
  const meta = s.user.user_metadata ?? {};
  const ins = await supabase.from('profiles').insert({
    id: s.user.id,
    email: s.user.email!.toLowerCase(),
    full_name: meta.full_name ?? meta.name ?? null,
    avatar_url: meta.avatar_url ?? null,
  });
  const again = await read();
  if (again.data) return { data: again.data as Profile, err: null };
  return { data: null, err: 'Không tạo được hồ sơ: ' + (ins.error?.message ?? again.error?.message ?? 'không rõ lỗi') };
}

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ uid: string; p: Promise<{ data: Profile | null; err: string | null }> } | null>(null);

  useEffect(() => {
    const handle = async (s: Session | null) => {
      if (s && !isAllowedEmail(s.user.email)) {
        await supabase.auth.signOut();
        setError('Chỉ chấp nhận email @ghn.vn.');
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setSession(s);
      if (s) {
        // Gom các lần gọi trùng cho cùng một user (tải trang + sự kiện đăng nhập chạy cùng lúc)
        if (!pending.current || pending.current.uid !== s.user.id) {
          pending.current = { uid: s.user.id, p: loadProfile(s) };
          pending.current.p.finally(() => { pending.current = null; });
        }
        const { data, err } = await pending.current.p;
        setError(err);
        setProfile(data);
      } else {
        setProfile(null);
      }
      setLoading(false);
    };
    // onAuthStateChange tự phát INITIAL_SESSION khi tải trang, không cần gọi getSession riêng
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setTimeout(() => handle(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthCtx.Provider value={{ session, profile, loading, error, signOut }}>{children}</AuthCtx.Provider>
  );
}
