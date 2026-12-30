-- Lịch trực theo ngày: việc kế hoạch chưa ghi nhân sự thì hiện người trực kho hôm đó.
create table if not exists btbd_m12.plan_shifts (
  work_date date not null,
  name text not null check (length(trim(name)) between 1 and 100),
  shift text not null check (length(shift) <= 100),
  updated_at timestamptz not null default now(),
  primary key (work_date, name)
);
alter table btbd_m12.plan_shifts enable row level security;
drop policy if exists ps_select on btbd_m12.plan_shifts;
create policy ps_select on btbd_m12.plan_shifts for select to authenticated using (btbd_m12.is_member());
grant select on btbd_m12.plan_shifts to authenticated;

create or replace function btbd_m12.save_shifts(p_rows jsonb) returns int
language plpgsql security definer set search_path = btbd_m12 as $$
declare n int;
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'Lịch trực trống'; end if;
  delete from plan_shifts where work_date in (select (x->>'work_date')::date from jsonb_array_elements(p_rows) x);
  insert into plan_shifts (work_date, name, shift)
  select work_date, trim(name), shift from jsonb_to_recordset(p_rows) as r(work_date date, name text, shift text)
  on conflict (work_date, name) do update set shift = excluded.shift, updated_at = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function btbd_m12.save_shifts(jsonb) from public, anon;
grant execute on function btbd_m12.save_shifts(jsonb) to authenticated;
