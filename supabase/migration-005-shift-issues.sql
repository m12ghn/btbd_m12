-- 005: Checklist ca — Ghi nhận sự vụ, giao việc (@người được giao), ngày hoàn tất (điền thì tự Hoàn tất).

create table if not exists btbd_m12.shift_issues (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity,
  asset_code text check (asset_code is null or length(asset_code) <= 50),
  machine text check (machine is null or length(machine) <= 200),
  description text not null check (length(trim(description)) between 1 and 2000),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  assignee_id uuid references btbd_m12.profiles(id),
  status text not null default 'open' check (status in ('open','done')),
  completed_at timestamptz,
  completed_by uuid references btbd_m12.profiles(id),
  created_by uuid not null default auth.uid() references btbd_m12.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  updated_by uuid references btbd_m12.profiles(id)
);
create index if not exists shift_issues_created_idx on btbd_m12.shift_issues(created_at desc);
create index if not exists shift_issues_assignee_idx on btbd_m12.shift_issues(assignee_id) where status = 'open';

alter table btbd_m12.shift_issues enable row level security;
drop policy if exists si_select on btbd_m12.shift_issues;
create policy si_select on btbd_m12.shift_issues for select to authenticated using (btbd_m12.is_member());
drop policy if exists si_insert on btbd_m12.shift_issues;
create policy si_insert on btbd_m12.shift_issues for insert to authenticated
  with check (btbd_m12.is_member() and created_by = auth.uid());
drop policy if exists si_update on btbd_m12.shift_issues;
create policy si_update on btbd_m12.shift_issues for update to authenticated
  using (btbd_m12.is_member()) with check (btbd_m12.is_member());
grant select, insert, update on btbd_m12.shift_issues to authenticated;

-- completed_at do người dùng nhập (Ngày hoàn tất). Có completed_at => done; xoá => open.
create or replace function btbd_m12.shift_issues_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now(); new.updated_at := null; new.updated_by := null;
  else
    new.id := old.id; new.code := old.code; new.created_by := old.created_by; new.created_at := old.created_at;
    new.updated_at := now(); new.updated_by := auth.uid();
  end if;
  -- Bấm Hoàn tất (status=done, chưa có ngày) => lấy giờ hiện tại; xoá ngày hoàn tất => mở lại
  if new.status = 'done' and new.completed_at is null and (tg_op = 'INSERT' or old.completed_at is null) then
    new.completed_at := now();
  end if;
  if new.completed_at is not null then
    new.status := 'done';
    if tg_op = 'INSERT' or old.completed_at is null then new.completed_by := auth.uid();
    else new.completed_by := old.completed_by; end if;
  else
    new.status := 'open'; new.completed_by := null;
  end if;
  return new;
end $$;
drop trigger if exists shift_issues_before on btbd_m12.shift_issues;
create trigger shift_issues_before before insert or update on btbd_m12.shift_issues
  for each row execute function btbd_m12.shift_issues_before();
