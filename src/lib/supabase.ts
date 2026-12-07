import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabaseConfigured = Boolean(url && anon);
export const supabase = createClient(url || 'http://localhost', anon || 'missing');

export const ALLOWED_DOMAIN = 'ghn.vn';
export const isAllowedEmail = (email?: string | null) =>
  !!email && email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN);
