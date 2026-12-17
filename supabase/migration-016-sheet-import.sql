-- 0.13.0: nhập báo cáo từ Google Sheet DATA vào app (một lần, rồi app là nguồn duy nhất)
alter table btbd_m12.work_reports add column if not exists source text not null default 'app' check (source in ('app','sheet'));

-- Khi đang nhập từ sheet (cờ btbd.import), giữ nguyên created_at / trạng thái / giờ hoàn tất theo dữ liệu sheet
create or replace function btbd_m12.work_reports_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.sheet_synced_at := null; new.sheet_error := null;
    if current_setting('btbd.import', true) = '1' then
      new.created_at := coalesce(new.started_at, now());
      if new.status = 'done' then new.completed_at := coalesce(new.ended_at, new.started_at); new.completed_by := auth.uid();
      else new.status := 'doing'; new.completed_at := null; new.completed_by := null; end if;
      return new;
    end if;
    new.created_at := now();
    if new.ended_at is not null then
      new.status := 'done'; new.completed_at := now(); new.completed_by := auth.uid();
    else
      new.status := 'doing'; new.completed_at := null; new.completed_by := null;
    end if;
    return new;
  end if;
  new.id := old.id; new.code := old.code; new.source := old.source;
  new.created_by := old.created_by; new.created_at := old.created_at;
  if new.ended_at is not null and old.ended_at is null and new.status = 'doing' then
    new.status := 'done';
  end if;
  if new.status = 'done' and old.status = 'doing' then
    new.completed_at := now(); new.completed_by := auth.uid();
    if new.ended_at is null then new.ended_at := now(); end if;
  elsif new.status = 'doing' and old.status = 'done' then
    new.completed_at := null; new.completed_by := null; new.ended_at := null;
  else
    new.completed_at := old.completed_at; new.completed_by := old.completed_by;
  end if;
  if row(new.task_type,new.voting_code,new.asset_code,new.machine,new.staff_name,new.content,new.cause_action,new.started_at,new.ended_at)
     is distinct from row(old.task_type,old.voting_code,old.asset_code,old.machine,old.staff_name,old.content,old.cause_action,old.started_at,old.ended_at) then
    new.sheet_synced_at := null; new.sheet_error := null;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

-- Nhập hàng loạt (chỉ thành viên). Trả về [{sheet_row, id, code}]
create or replace function btbd_m12.import_sheet_rows(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = btbd_m12 as $$
declare r record; v_id uuid; v_code bigint; res jsonb := '[]'::jsonb;
begin
  if not btbd_m12.is_member() then raise exception 'không có quyền'; end if;
  perform set_config('btbd.import', '1', true);
  for r in select * from jsonb_to_recordset(p_rows) as x(sheet_row int, task_type text, started_at timestamptz, ended_at timestamptz,
        content text, cause_action text, cause text, measure text, asset_code text, error_code text, staff_name text, status text) order by sheet_row loop
    insert into work_reports(task_type, started_at, ended_at, warehouse, asset_code, error_code, content, cause_action, cause, measure, staff_name, status, source)
    values (r.task_type, r.started_at, r.ended_at, 'HCM20', nullif(r.asset_code,''), nullif(r.error_code,''), r.content, coalesce(r.cause_action,''),
            nullif(r.cause,''), nullif(r.measure,''), nullif(r.staff_name,''), coalesce(r.status,'doing'), 'sheet')
    returning id, code into v_id, v_code;
    res := res || jsonb_build_object('sheet_row', r.sheet_row, 'id', v_id, 'code', v_code);
  end loop;
  return res;
end $$;
revoke all on function btbd_m12.import_sheet_rows(jsonb) from public, anon;
grant execute on function btbd_m12.import_sheet_rows(jsonb) to authenticated;
