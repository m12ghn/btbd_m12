-- Kế hoạch BTBD: thêm/sửa việc trong app, chờ ghi ngược lên sheet (dirty).
alter table btbd_m12.plan_tasks add column if not exists dirty boolean not null default false;
alter table btbd_m12.plan_tasks add column if not exists sheet_key text; -- key của dòng đang nằm trên sheet (null = việc mới)

create or replace function btbd_m12.plan_save(p_id uuid, p_date date, p_event text, p_area text, p_device text, p_task text, p_staff text, p_materials text, p_note text) returns uuid
language plpgsql security definer set search_path = btbd_m12 as $$
declare base text; k text; n int := 1; cur plan_tasks; res uuid;
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  if p_date is null or coalesce(trim(p_task), '') = '' then raise exception 'Cần ngày và nội dung công việc'; end if;
  base := concat_ws('|', to_char(p_date, 'YYYY-MM-DD'), trim(coalesce(p_area, '')), trim(coalesce(p_device, '')), trim(p_task));
  if p_id is not null then
    select * into cur from plan_tasks where id = p_id for update;
    if not found then raise exception 'Không thấy việc'; end if;
  end if;
  loop
    k := base || '|' || n;
    exit when not exists (select 1 from plan_tasks where warehouse = coalesce(cur.warehouse, 'HCM20') and key = k and id is distinct from p_id);
    n := n + 1;
  end loop;
  if p_id is null then
    insert into plan_tasks (warehouse, key, plan_date, event, area, device, task, staff, materials, note, dirty)
    values ('HCM20', k, p_date, trim(p_event), trim(p_area), trim(p_device), trim(p_task), trim(p_staff), trim(p_materials), trim(p_note), true)
    returning id into res;
  else
    update plan_tasks set sheet_key = case when cur.dirty then cur.sheet_key else cur.key end, key = k, plan_date = p_date,
      event = trim(p_event), area = trim(p_area), device = trim(p_device), task = trim(p_task), staff = trim(p_staff),
      materials = trim(p_materials), note = trim(p_note), dirty = true, updated_at = now() where id = p_id;
    res := p_id;
  end if;
  return res;
end $$;

create or replace function btbd_m12.plan_pushed(p_id uuid, p_key text) returns void
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  update plan_tasks t set dirty = false, sheet_key = null, updated_at = now(),
    key = case when exists (select 1 from plan_tasks o where o.warehouse = t.warehouse and o.key = p_key and o.id <> t.id) then t.key else p_key end
  where t.id = p_id;
end $$;

create or replace function btbd_m12.sync_plan(p_warehouse text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = btbd_m12 as $$
declare changed int; off int;
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 20 then raise exception 'Kế hoạch quá ngắn, bỏ qua'; end if;
  with src as (
    select * from jsonb_to_recordset(p_rows) as x(key text, plan_date date, event text, area text, device text, task text, staff text, materials text, note text, sheet_progress text)
    where key not in (select unnest(array[t.key, coalesce(t.sheet_key, t.key)]) from plan_tasks t where t.warehouse = p_warehouse and t.dirty)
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
        where warehouse = p_warehouse and active and not dirty and done_at is null and key not in (select key from src) returning 1)
  select count(*) into off from d;
  return jsonb_build_object('changed', changed, 'deactivated', off);
end $$;

revoke execute on function btbd_m12.plan_save(uuid, date, text, text, text, text, text, text, text), btbd_m12.plan_pushed(uuid, text) from public, anon;
grant execute on function btbd_m12.plan_save(uuid, date, text, text, text, text, text, text, text), btbd_m12.plan_pushed(uuid, text) to authenticated;
