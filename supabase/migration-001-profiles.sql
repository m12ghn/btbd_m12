-- migration-001 (BTBD): dùng chung project Supabase với FleetOps, mọi thứ nằm trong schema btbd_m12.
-- KHÔNG đụng bảng/trigger/policy của schema public.

create schema if not exists btbd_m12;
grant usage on schema btbd_m12 to authenticated, service_role;
alter default privileges in schema btbd_m12 grant select, insert, update on tables to authenticated;
alter default privileges in schema btbd_m12 grant all on tables to service_role;
alter default privileges in schema btbd_m12 grant usage, select on sequences to authenticated, service_role;

create table if not exists btbd_m12.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  avatar_url text,
  phone text,
  role text not null default 'staff' check (role in ('staff','lead','manager','dev')),
  warehouse text check (warehouse in ('HCM20','SONG_THAN','TAN_KIM')),
  active boolean not null default true,
  created_at timestamptz default now()
);
alter table btbd_m12.profiles enable row level security;
grant select, insert, update on btbd_m12.profiles to authenticated;

-- Là thành viên BTBD đang hoạt động? (dùng trong mọi policy, để user FleetOps không đọc được dữ liệu BTBD)
create or replace function btbd_m12.is_member() returns boolean
language sql stable security definer set search_path = btbd_m12 as $$
  select exists (select 1 from btbd_m12.profiles where id = auth.uid() and active)
$$;
create or replace function btbd_m12.my_role() returns text
language sql stable security definer set search_path = btbd_m12 as $$
  select role from btbd_m12.profiles where id = auth.uid() and active
$$;
grant execute on function btbd_m12.is_member(), btbd_m12.my_role() to authenticated;

drop policy if exists profiles_select on btbd_m12.profiles;
create policy profiles_select on btbd_m12.profiles for select to authenticated
  using (id = auth.uid() or btbd_m12.is_member());

-- Người đăng nhập bằng Google/OTP @ghn.vn lần đầu: app tự tạo hồ sơ của chính mình (role staff)
drop policy if exists profiles_insert_self on btbd_m12.profiles;
create policy profiles_insert_self on btbd_m12.profiles for insert to authenticated
  with check (id = auth.uid() and lower(email) = lower(auth.jwt()->>'email')
              and lower(email) like '%@ghn.vn' and role = 'staff' and active);

drop policy if exists profiles_update on btbd_m12.profiles;
create policy profiles_update on btbd_m12.profiles for update to authenticated
  using (id = auth.uid() or btbd_m12.my_role() in ('manager','dev'))
  with check (id = auth.uid() or btbd_m12.my_role() in ('manager','dev'));

-- Người thường không tự đổi role/kho/email/active
create or replace function btbd_m12.guard_profile_update() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if (new.role is distinct from old.role or new.warehouse is distinct from old.warehouse
      or new.email is distinct from old.email or new.active is distinct from old.active)
     and auth.uid() is not null and coalesce(btbd_m12.my_role(), '') not in ('manager','dev') then
    raise exception 'Không có quyền đổi vai trò/kho/email/trạng thái';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_update on btbd_m12.profiles;
create trigger trg_guard_profile_update before update on btbd_m12.profiles
  for each row execute function btbd_m12.guard_profile_update();

-- Sau khi anh đăng nhập lần đầu:
-- update btbd_m12.profiles set role = 'dev' where email = 'EMAIL_CUA_ANH@ghn.vn';
