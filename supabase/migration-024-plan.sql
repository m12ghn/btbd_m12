-- 0.22.0: Kế hoạch BTBD (HCM20) lấy từ tab LICH_NGAY_TUAN; app tích hoàn thành, sinh báo cáo CV.
create table if not exists btbd_m12.plan_tasks (
  id uuid primary key default gen_random_uuid(),
  warehouse text not null default 'HCM20' check (warehouse in ('HCM20','SONG_THAN','TAN_KIM')),
  key text not null,               -- ngày|khu vực|thiết bị|công việc|lần
  plan_date date not null,
  event text, area text, device text,
  task text not null,
  staff text, materials text, note text, sheet_progress text,
  active boolean not null default true,
  done_at timestamptz,
  done_by uuid references btbd_m12.profiles(id),
  report_id uuid references btbd_m12.work_reports(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (warehouse, key)
);
create index if not exists plan_tasks_date on btbd_m12.plan_tasks (warehouse, plan_date);
alter table btbd_m12.plan_tasks enable row level security;
drop policy if exists plan_select on btbd_m12.plan_tasks;
create policy plan_select on btbd_m12.plan_tasks for select to authenticated using (btbd_m12.is_member());
grant select on btbd_m12.plan_tasks to authenticated;

-- Upsert từ sheet; việc chưa làm mà không còn trên sheet -> ngừng dùng.
create or replace function btbd_m12.sync_plan(p_warehouse text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = btbd_m12 as $$
declare changed int; off int;
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 20 then raise exception 'Kế hoạch quá ngắn, bỏ qua'; end if;
  with src as (
    select * from jsonb_to_recordset(p_rows) as x(key text, plan_date date, event text, area text, device text, task text, staff text, materials text, note text, sheet_progress text)
  ), up as (
    insert into plan_tasks as t (warehouse, key, plan_date, event, area, device, task, staff, materials, note, sheet_progress)
    select p_warehouse, key, plan_date, event, area, device, task, staff, materials, note, sheet_progress from src
    on conflict (warehouse, key) do update set event = excluded.event, staff = excluded.staff, materials = excluded.materials,
      note = excluded.note, sheet_progress = excluded.sheet_progress, active = true, updated_at = now()
    where (t.event, t.staff, t.materials, t.note, t.sheet_progress, t.active)
      is distinct from (excluded.event, excluded.staff, excluded.materials, excluded.note, excluded.sheet_progress, true)
    returning 1
  ) select count(*) into changed from up;
  with src as (select x->>'key' as key from jsonb_array_elements(p_rows) x),
  d as (update plan_tasks set active = false, updated_at = now()
        where warehouse = p_warehouse and active and done_at is null and key not in (select key from src) returning 1)
  select count(*) into off from d;
  return jsonb_build_object('changed', changed, 'deactivated', off);
end $$;

create or replace function btbd_m12.plan_set_done(p_id uuid, p_done boolean, p_report uuid default null) returns void
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  update plan_tasks set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end,
    report_id = case when p_done then p_report end, updated_at = now() where id = p_id;
  if not found then raise exception 'Không thấy việc'; end if;
end $$;
revoke execute on function btbd_m12.sync_plan(text, jsonb), btbd_m12.plan_set_done(uuid, boolean, uuid) from public, anon;
grant execute on function btbd_m12.sync_plan(text, jsonb), btbd_m12.plan_set_done(uuid, boolean, uuid) to authenticated;

-- Tin GTalk 08:00 kèm việc kế hoạch trong ngày
create or replace function btbd_m12.gtalk_digest(p_day date, p_shift int) returns text
language plpgsql stable security definer set search_path = btbd_m12 as $$
declare t_from timestamptz; t_to timestamptz; body text; n int; plan text;
begin
  if p_shift = 1 then
    t_from := (p_day + time '08:00') at time zone 'Asia/Ho_Chi_Minh';
  else
    t_from := (p_day - 1 + time '20:00') at time zone 'Asia/Ho_Chi_Minh';
  end if;
  t_to := t_from + interval '12 hours';

  with r as (
    select w.*, case w.warehouse when 'HCM20' then 1 when 'SONG_THAN' then 2 else 3 end as wo,
      coalesce(nullif(trim(w.staff_name), ''), p.full_name, split_part(p.email, '@', 1)) as who,
      w.started_at at time zone 'Asia/Ho_Chi_Minh' as s, w.ended_at at time zone 'Asia/Ho_Chi_Minh' as e
    from work_reports w join profiles p on p.id = w.created_by
    where w.task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
      and w.hidden_at is null and w.created_at >= t_from and w.created_at < t_to
    order by wo, w.created_at
    limit 30  -- tránh tin quá dài
  ), num as (
    select r.*, row_number() over (partition by wo order by created_at) as i from r
  ), kho as (
    select wo, dense_rank() over (order by wo) as k,
      string_agg(format(E' %s. Nội dung: %s\n   └ Người thực hiện: %s\n   └ Thời gian: %s - %s',
        i, left(trim(regexp_replace(content, '\s+', ' ', 'g')), 300), who,
        to_char(s, 'HH24:MI'),
        case when e is null then 'đang làm'
             when e::date = s::date then to_char(e, 'HH24:MI')
             else to_char(e, 'HH24:MI DD/MM') end), E'\n' order by i) as items
    from num group by wo
  )
  select string_agg(format(E'%s. Kho %s\n%s', chr(64 + k::int),
      case wo when 1 then 'HCM20' when 2 then 'Sóng Thần' else 'Tân Kim' end, items), E'\n\n' order by wo)
    into body from kho;

  select count(*) into n from work_reports
  where task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
    and hidden_at is null and created_at >= t_from and created_at < t_to;

  if p_shift = 2 then -- tin 08:00: kèm việc kế hoạch trong ngày
    select string_agg(format(' %s. %s%s', i, task, coalesce(' (' || nullif(concat_ws(': ', area, device), '') || ')', '')), E'\n' order by i) into plan
    from (select row_number() over (order by area, device, task) as i, task, area, device
          from plan_tasks where warehouse = 'HCM20' and plan_date = p_day and active and done_at is null) q where i <= 20;
  end if;

  return format(E'Báo cáo công việc:\n\nNgày %s - Ca %s\n\n', to_char(t_from at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'), p_shift)
    || coalesce(body, 'Không có báo cáo công việc trong ca.')
    || case when n > 30 then format(E'\n\n… và %s báo cáo khác', n - 30) else '' end
    || coalesce(E'\n\nKế hoạch BTBD hôm nay (HCM20):\n' || plan, '')
    || E'\n\nXem chi tiết tại: https://btbd-m12.vercel.app/bao-cao';
end $$;
