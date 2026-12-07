import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabaseConfigured = Boolean(url && anon);
// Dùng chung project với app khác: mọi bảng của BTBD nằm trong schema btbd_m12
export const supabase = createClient(url || 'http://localhost', anon || 'missing', {
  db: { schema: 'btbd_m12' },
});

export const ALLOWED_DOMAIN = 'ghn.vn';
export const isAllowedEmail = (email?: string | null) =>
  !!email && email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN);
