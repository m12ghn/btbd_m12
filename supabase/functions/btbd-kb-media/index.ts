// Trả link tạm (5 phút) ảnh/video sự vụ BTBD. Mã đọc được kiểm trong DB (rpc kb_media); service role chỉ dùng để ký link.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const OK = /^\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'chỉ nhận POST' }, 405);
  const { key, from, to } = await req.json().catch(() => ({}));
  if (typeof key !== 'string' || !DAY.test(from) || !DAY.test(to)) return json({ error: 'yêu cầu không hợp lệ' }, 400);
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { db: { schema: 'btbd_m12' } });
  const { data, error } = await anon.rpc('kb_media', { p_key: key, p_from: from, p_to: to });
  if (error) return json({ error: 'không có quyền' }, 403);
  const store = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!).storage.from('btbd-work-media');
  const items = [];
  for (const it of data as { ma: string; media: { path: string; type: string }[] }[]) {
    const files = [];
    for (const m of it.media.slice(0, 10)) {
      if (!OK.test(m.path)) continue;
      const { data: s } = await store.createSignedUrl(m.path, 300);
      if (s) files.push({ type: m.type, path: m.path, url: s.signedUrl });
    }
    items.push({ ma: it.ma, files });
  }
  return json({ items });
});
