-- 004: Phiếu Nghiệm thu và Bàn giao (mô phỏng Google Form "Acceptance and Handover Form").
-- Lưu ở Supabase, sau đó đẩy sang Google Sheet "[M12] - BTBD NGHIỆM THU" (tab report) qua api/acceptance-sync.js.

create table if not exists btbd_m12.acceptances (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity,
  voting_code text not null check (length(trim(voting_code)) between 1 and 50),
  equipment_code text check (equipment_code is null or length(equipment_code) <= 50),
  machine text not null check (length(trim(machine)) between 1 and 200),
  staff_name text not null check (length(trim(staff_name)) between 1 and 100),
  cause text not null check (length(trim(cause)) between 1 and 2000),
  remedies text not null check (length(trim(remedies)) between 1 and 2000),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  created_by uuid not null default auth.uid() references btbd_m12.profiles(id),
  created_at timestamptz not null default now(),
  sheet_synced_at timestamptz,
  sheet_error text,
  constraint acceptances_time_check check (ended_at >= started_at)
);
create index if not exists acceptances_started_idx on btbd_m12.acceptances(started_at desc);

alter table btbd_m12.acceptances enable row level security;
drop policy if exists acc_select on btbd_m12.acceptances;
create policy acc_select on btbd_m12.acceptances for select to authenticated using (btbd_m12.is_member());
drop policy if exists acc_insert on btbd_m12.acceptances;
create policy acc_insert on btbd_m12.acceptances for insert to authenticated
  with check (btbd_m12.is_member() and created_by = auth.uid());
-- Update chỉ dùng để ghi trạng thái đồng bộ sheet (trigger khoá các cột còn lại)
drop policy if exists acc_update on btbd_m12.acceptances;
create policy acc_update on btbd_m12.acceptances for update to authenticated
  using (btbd_m12.is_member()) with check (btbd_m12.is_member());
grant select, insert, update on btbd_m12.acceptances to authenticated;

create or replace function btbd_m12.acceptances_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now();
    new.sheet_synced_at := null; new.sheet_error := null;
    return new;
  end if;
  -- Sau khi tạo: chỉ được đổi sheet_synced_at / sheet_error
  new.id := old.id; new.code := old.code; new.voting_code := old.voting_code;
  new.equipment_code := old.equipment_code; new.machine := old.machine; new.staff_name := old.staff_name;
  new.cause := old.cause; new.remedies := old.remedies; new.started_at := old.started_at; new.ended_at := old.ended_at;
  new.created_by := old.created_by; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists acceptances_before on btbd_m12.acceptances;
create trigger acceptances_before before insert or update on btbd_m12.acceptances
  for each row execute function btbd_m12.acceptances_before();
