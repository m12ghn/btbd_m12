-- 007: Checklist ca tách Công việc / Sự vụ, giao nhiều người, "Dự kiến hoàn tất".
--      Gộp Nghiệm thu vào work_reports (loại bao_duong_dinh_ky dùng form Nghiệm thu).

-- Checklist ca
alter table btbd_m12.shift_issues add column if not exists kind text not null default 'task' check (kind in ('task','incident'));
alter table btbd_m12.shift_issues add column if not exists assignee_ids uuid[] not null default '{}';
alter table btbd_m12.shift_issues add column if not exists due_at timestamptz;
-- cột assignee_id cũ giữ lại, không dùng nữa
alter table btbd_m12.shift_issues disable trigger user;
update btbd_m12.shift_issues set assignee_ids = array[assignee_id] where assignee_id is not null and assignee_ids = '{}';
alter table btbd_m12.shift_issues enable trigger user;
create index if not exists shift_issues_assignees_idx on btbd_m12.shift_issues using gin (assignee_ids);

-- Báo cáo: thêm trường của form Nghiệm thu (content = Nguyên nhân, cause_action = Biện pháp khắc phục)
alter table btbd_m12.work_reports add column if not exists voting_code text check (voting_code is null or length(voting_code) <= 50);
alter table btbd_m12.work_reports add column if not exists machine text check (machine is null or length(machine) <= 200);
alter table btbd_m12.work_reports add column if not exists staff_name text check (staff_name is null or length(staff_name) <= 100);
alter table btbd_m12.work_reports add column if not exists sheet_synced_at timestamptz;
alter table btbd_m12.work_reports add column if not exists sheet_error text;

create or replace function btbd_m12.work_reports_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now(); new.sheet_synced_at := null; new.sheet_error := null;
    if new.ended_at is not null then
      new.status := 'done'; new.completed_at := now(); new.completed_by := auth.uid();
    else
      new.status := 'doing'; new.completed_at := null; new.completed_by := null;
    end if;
    return new;
  end if;
  new.id := old.id; new.code := old.code;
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
  -- Nội dung đổi thì phải đẩy lại Google Sheet
  if row(new.task_type,new.voting_code,new.asset_code,new.machine,new.staff_name,new.content,new.cause_action,new.started_at,new.ended_at)
     is distinct from row(old.task_type,old.voting_code,old.asset_code,old.machine,old.staff_name,old.content,old.cause_action,old.started_at,old.ended_at) then
    new.sheet_synced_at := null; new.sheet_error := null;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

create or replace function btbd_m12.work_reports_after() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
declare diff jsonb := '{}'::jsonb; f text; act text;
begin
  if tg_op = 'INSERT' then
    insert into work_report_logs(report_id, action, changed_by) values (new.id, 'create', auth.uid());
    return new;
  end if;
  foreach f in array array['task_type','started_at','ended_at','warehouse','asset_code','error_code','voting_code','machine','staff_name','content','cause_action','media','status'] loop
    if (to_jsonb(old)->f) is distinct from (to_jsonb(new)->f) then
      diff := diff || jsonb_build_object(f, jsonb_build_object('old', to_jsonb(old)->f, 'new', to_jsonb(new)->f));
    end if;
  end loop;
  if diff = '{}'::jsonb then return new; end if;
  act := case when old.status='doing' and new.status='done' then 'complete'
              when old.status='done' and new.status='doing' then 'reopen' else 'edit' end;
  insert into work_report_logs(report_id, action, changes, changed_by) values (new.id, act, diff, auth.uid());
  return new;
end $$;

-- Chuyển phiếu nghiệm thu cũ sang báo cáo (giữ nguyên id để Google Sheet không tạo dòng trùng)
alter table btbd_m12.work_reports disable trigger user;
insert into btbd_m12.work_reports
  (id, task_type, started_at, ended_at, warehouse, asset_code, content, cause_action, media, status,
   created_by, created_at, completed_at, completed_by, voting_code, machine, staff_name, sheet_synced_at, sheet_error)
select id, 'bao_duong_dinh_ky', started_at, ended_at, 'HCM20', equipment_code, cause, remedies, '[]'::jsonb, 'done',
   created_by, created_at, created_at, created_by, voting_code, machine, staff_name, sheet_synced_at, sheet_error
from btbd_m12.acceptances a
where not exists (select 1 from btbd_m12.work_reports w where w.id = a.id);
alter table btbd_m12.work_reports enable trigger user;
