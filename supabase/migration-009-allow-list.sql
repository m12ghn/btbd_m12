-- migration-009: chỉ email trong allow list mới dùng được app BTBD.
-- Thêm người: insert into btbd_m12.allowed_emails(email) values ('ten@ghn.vn');
-- Gỡ người:   delete from btbd_m12.allowed_emails where email = 'ten@ghn.vn';
create table if not exists btbd_m12.allowed_emails (
  email text primary key check (email = lower(email) and email like '%@ghn.vn'),
  created_at timestamptz not null default now()
);
alter table btbd_m12.allowed_emails enable row level security;
revoke all on btbd_m12.allowed_emails from anon, authenticated;

insert into btbd_m12.allowed_emails(email) values
  ('hieuhv3@ghn.vn'), ('luannt@ghn.vn'), ('khangdp@ghn.vn'), ('haudt32@ghn.vn'),
  ('vietnc6@ghn.vn'), ('sanhhp@ghn.vn'), ('huypt1@ghn.vn')
on conflict do nothing;

create or replace function btbd_m12.is_allowed() returns boolean
language sql stable security definer set search_path = btbd_m12 as $$
  select exists (select 1 from btbd_m12.allowed_emails where email = lower(auth.jwt()->>'email'))
$$;
grant execute on function btbd_m12.is_allowed() to authenticated;

create or replace function btbd_m12.is_member() returns boolean
language sql stable security definer set search_path = btbd_m12 as $$
  select btbd_m12.is_allowed() and exists (select 1 from btbd_m12.profiles where id = auth.uid() and active)
$$;
create or replace function btbd_m12.my_role() returns text
language sql stable security definer set search_path = btbd_m12 as $$
  select role from btbd_m12.profiles where id = auth.uid() and active and btbd_m12.is_allowed()
$$;

drop policy if exists profiles_insert_self on btbd_m12.profiles;
create policy profiles_insert_self on btbd_m12.profiles for insert to authenticated
  with check (id = auth.uid() and btbd_m12.is_allowed() and lower(email) = lower(auth.jwt()->>'email')
              and role = 'staff' and active);
