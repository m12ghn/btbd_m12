-- migration-012: Báo cáo sự cố / cải tiến tách riêng Nguyên nhân – Biện pháp thực hiện – Biện pháp khắc phục.
-- Báo cáo cũ giữ nguyên cột cause_action (gộp). Báo cáo mới của sự cố và cải tiến dùng 3 cột mới, cause_action để trống.
alter table btbd_m12.work_reports drop constraint if exists work_reports_cause_action_check;
alter table btbd_m12.work_reports alter column cause_action set default '';
alter table btbd_m12.work_reports add column if not exists cause text check (cause is null or length(cause) <= 2000);
alter table btbd_m12.work_reports add column if not exists measure text check (measure is null or length(measure) <= 2000);
alter table btbd_m12.work_reports add column if not exists remedy text check (remedy is null or length(remedy) <= 2000);

alter table btbd_m12.work_reports drop constraint if exists work_reports_task_type_check;
alter table btbd_m12.work_reports add constraint work_reports_task_type_check check (task_type in (
  'su_co_mmtb','su_co_van_hanh','su_co_he_thong','bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien'));

create or replace function btbd_m12.work_reports_after() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
declare diff jsonb := '{}'::jsonb; f text; act text;
begin
  if tg_op = 'INSERT' then
    insert into work_report_logs(report_id, action, changed_by) values (new.id, 'create', auth.uid());
    return new;
  end if;
  foreach f in array array['task_type','started_at','ended_at','warehouse','asset_code','error_code','voting_code','machine','staff_name','content','cause_action','cause','measure','remedy','media','status'] loop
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
