-- migration-002: Báo cáo công việc (tạo, theo dõi, hoàn tất, log chỉnh sửa) + bucket ảnh/video
-- Chạy SAU migration-001, một lần trong Supabase SQL Editor.

-- Cho mọi người đăng nhập xem họ tên đồng nghiệp (để hiện "người tạo / người hoàn tất")
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);

create table if not exists public.work_reports (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity,
  task_type text not null check (task_type in (
    'su_co_mmtb','su_co_van_hanh','su_co_he_thong','bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca')),
  started_at timestamptz not null default now(),
  warehouse text not null check (warehouse in ('HCM20','SONG_THAN','TAN_KIM')),
  asset_code text,
  error_code text,
  content text not null check (length(trim(content)) > 0),
  cause_action text not null check (length(trim(cause_action)) > 0),
  media jsonb not null default '[]'::jsonb,       -- [{path, type:'image'|'video', name}]
  status text not null default 'doing' check (status in ('doing','done')),
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_by uuid references public.profiles(id),
  updated_at timestamptz,
  updated_by uuid references public.profiles(id),
  constraint media_max_10 check (jsonb_array_length(media) <= 10)
);
create index if not exists work_reports_status_idx on public.work_reports(status, started_at desc);

create table if not exists public.work_report_logs (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.work_reports(id) on delete cascade,
  action text not null,                 -- 'create' | 'edit' | 'complete' | 'reopen'
  changes jsonb,                        -- {field: {old, new}}
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);
create index if not exists work_report_logs_report_idx on public.work_report_logs(report_id, changed_at desc);

alter table public.work_reports enable row level security;
alter table public.work_report_logs enable row level security;

-- Ai đăng nhập cũng xem, tạo (đứng tên chính mình) và sửa được. Không ai xoá qua app.
drop policy if exists wr_select on public.work_reports;
create policy wr_select on public.work_reports for select to authenticated using (true);
drop policy if exists wr_insert on public.work_reports;
create policy wr_insert on public.work_reports for insert to authenticated
  with check (created_by = auth.uid() and status = 'doing');
drop policy if exists wr_update on public.work_reports;
create policy wr_update on public.work_reports for update to authenticated using (true) with check (true);

drop policy if exists wrl_select on public.work_report_logs;
create policy wrl_select on public.work_report_logs for select to authenticated using (true);
-- log chỉ được ghi bởi trigger (security definer), không có policy insert/update/delete

-- Trigger: khoá các trường hệ thống, tự điền người/thời gian, ghi log
create or replace function public.work_reports_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
    new.status := 'doing';
    new.completed_at := null; new.completed_by := null;
    return new;
  end if;
  -- UPDATE
  new.id := old.id; new.code := old.code;
  new.created_by := old.created_by; new.created_at := old.created_at;
  if new.status = 'done' and old.status = 'doing' then
    new.completed_at := now(); new.completed_by := auth.uid();
  elsif new.status = 'doing' and old.status = 'done' then
    new.completed_at := null; new.completed_by := null;
  else
    new.completed_at := old.completed_at; new.completed_by := old.completed_by;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists trg_work_reports_before on public.work_reports;
create trigger trg_work_reports_before before insert or update on public.work_reports
  for each row execute function public.work_reports_before();

create or replace function public.work_reports_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  diff jsonb := '{}'::jsonb;
  f text;
  act text;
begin
  if tg_op = 'INSERT' then
    insert into work_report_logs(report_id, action, changes, changed_by) values (new.id, 'create', null, auth.uid());
    return new;
  end if;
  foreach f in array array['task_type','started_at','warehouse','asset_code','error_code','content','cause_action','media','status'] loop
    if (to_jsonb(old)->f) is distinct from (to_jsonb(new)->f) then
      diff := diff || jsonb_build_object(f, jsonb_build_object('old', to_jsonb(old)->f, 'new', to_jsonb(new)->f));
    end if;
  end loop;
  if diff = '{}'::jsonb then return new; end if;
  act := case
    when old.status = 'doing' and new.status = 'done' then 'complete'
    when old.status = 'done' and new.status = 'doing' then 'reopen'
    else 'edit' end;
  insert into work_report_logs(report_id, action, changes, changed_by) values (new.id, act, diff, auth.uid());
  return new;
end $$;
drop trigger if exists trg_work_reports_after on public.work_reports;
create trigger trg_work_reports_after after insert or update on public.work_reports
  for each row execute function public.work_reports_after();

-- Bucket private cho ảnh + video, tối đa 50MB/file (giới hạn gói Free của Supabase)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-media', 'work-media', false, 52428800, array['image/*','video/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists work_media_read on storage.objects;
create policy work_media_read on storage.objects for select to authenticated
  using (bucket_id = 'work-media');
drop policy if exists work_media_insert on storage.objects;
create policy work_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'work-media');
