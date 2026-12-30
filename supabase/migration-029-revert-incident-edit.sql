-- 029: hoàn lại migration-028 (làm nhầm app).
drop trigger if exists trg_guard_incident_edit on btbd_m12.shift_issues;
drop function if exists btbd_m12.guard_incident_edit();
delete from btbd_m12.allowed_emails where email = 'huynq@ghn.vn';
