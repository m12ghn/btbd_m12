-- Kết nối Google bằng OAuth: refresh token chỉ lưu dạng mã hoá (khoá nằm ở máy chủ Vercel). Chỉ dev ghi được.
create table if not exists btbd_m12.google_link (
  id int primary key default 1 check (id = 1),
  email text,
  token_enc text not null,
  files text[] not null default '{}',
  connected_by uuid references btbd_m12.profiles(id),
  updated_at timestamptz not null default now()
);
alter table btbd_m12.google_link enable row level security;
drop policy if exists gl_select on btbd_m12.google_link;
create policy gl_select on btbd_m12.google_link for select to authenticated using (btbd_m12.is_member());
drop policy if exists gl_write on btbd_m12.google_link;
create policy gl_write on btbd_m12.google_link for all to authenticated
  using (btbd_m12.my_role() = 'dev') with check (btbd_m12.my_role() = 'dev');
grant select, insert, update, delete on btbd_m12.google_link to authenticated;
