import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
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

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        let { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
        if (!data) {
          // Lần đầu vào BTBD: tự tạo hồ sơ (role staff)
          const meta = s.user.user_metadata ?? {};
          const ins = await supabase.from('profiles').insert({
            id: s.user.id,
            email: s.user.email!.toLowerCase(),
            full_name: meta.full_name ?? meta.name ?? null,
            avatar_url: meta.avatar_url ?? null,
          }).select('*').maybeSingle();
          data = ins.data;
          if (ins.error) setError('Không tạo được hồ sơ: ' + ins.error.message);
        }
        setProfile(data as Profile | null);
      } else {
        setProfile(null);
      }
      setLoading(false);
    };
    supabase.auth.getSession().then(({ data }) => handle(data.session));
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
