-- 028: Sự vụ đã đăng chỉ người đăng và huynq@ghn.vn được sửa (ẩn/hiện của dev không đổi).
create or replace function btbd_m12.guard_incident_edit() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if old.kind = 'incident' and auth.uid() is not null
     and old.created_by is distinct from auth.uid()
     and lower(coalesce(auth.jwt()->>'email','')) <> 'huynq@ghn.vn'
     and (to_jsonb(new) - array['hidden_at','hidden_by','updated_at','updated_by'])
         is distinct from (to_jsonb(old) - array['hidden_at','hidden_by','updated_at','updated_by'])
  then
    raise exception 'Chỉ người đăng hoặc huynq@ghn.vn được sửa sự vụ này';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_incident_edit on btbd_m12.shift_issues;
create trigger trg_guard_incident_edit before update on btbd_m12.shift_issues
  for each row execute function btbd_m12.guard_incident_edit();

-- huynq@ghn.vn không phải gmail nên cần có trong danh sách được đăng nhập
insert into btbd_m12.allowed_emails (email) values ('huynq@ghn.vn') on conflict do nothing;
