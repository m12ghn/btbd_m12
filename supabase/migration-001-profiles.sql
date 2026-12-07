-- migration-001: kho, hồ sơ người dùng, chặn email ngoài @ghn.vn
-- Chạy một lần trong Supabase SQL Editor.

create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  created_at timestamptz default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  avatar_url text,
  phone text,
  role text not null default 'staff' check (role in ('staff','lead','manager','dev')),
  warehouse_id uuid references public.warehouses(id),
  created_at timestamptz default now()
);

alter table public.warehouses enable row level security;
alter table public.profiles enable row level security;

-- Vai trò của người đang đăng nhập (security definer để tránh vòng lặp RLS)
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- profiles: ai cũng xem được hồ sơ của mình; lead trở lên xem tất cả
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('lead','manager','dev'));

-- Tự sửa tên/số điện thoại của mình (không tự đổi role, xem trigger bên dưới)
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- manager/dev sửa được hồ sơ người khác (gán role, kho)
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.my_role() in ('manager','dev')) with check (true);

-- Chặn người thường tự nâng role / đổi kho
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.warehouse_id is distinct from old.warehouse_id or new.email is distinct from old.email)
     and coalesce(public.my_role(), '') not in ('manager','dev')
     and auth.uid() is not null then
    raise exception 'Không có quyền đổi vai trò/kho/email';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- warehouses: mọi người đăng nhập xem được; manager/dev quản lý
drop policy if exists warehouses_select on public.warehouses;
create policy warehouses_select on public.warehouses for select to authenticated using (true);
drop policy if exists warehouses_write on public.warehouses;
create policy warehouses_write on public.warehouses for all to authenticated
  using (public.my_role() in ('manager','dev')) with check (public.my_role() in ('manager','dev'));

-- Khi có tài khoản mới: chặn email ngoài @ghn.vn, tạo profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email, '')) not like '%@ghn.vn' then
    raise exception 'Chỉ chấp nhận email @ghn.vn';
  end if;
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sau khi chính anh đăng nhập lần đầu, chạy dòng sau để làm dev:
-- update public.profiles set role = 'dev' where email = 'EMAIL_CUA_ANH@ghn.vn';
