-- 003: danh mục Mã MMTB / Mã lỗi (nguồn: sheet "2026 - HCM20 - Báo cáo công việc", tab Machine List & Error List, cột C)
--      + cột ended_at (Kết thúc) cho work_reports: điền thì tự Hoàn tất.

create table if not exists btbd_m12.catalog_items (
  kind text not null check (kind in ('machine','error')),
  code text not null,
  name text,
  grp text,
  active boolean not null default true,
  primary key (kind, code)
);
alter table btbd_m12.catalog_items enable row level security;
drop policy if exists catalog_select on btbd_m12.catalog_items;
create policy catalog_select on btbd_m12.catalog_items for select to authenticated using (btbd_m12.is_member());
grant select on btbd_m12.catalog_items to authenticated;

-- Mã MMTB
insert into btbd_m12.catalog_items(kind, code, name, grp)
select 'machine', unnest(codes), name, grp from (values
 ('Băng tải','Line Inbound Damon', array['DM2019/BT02','DM2019/BT03','DM2019/BT06','DM2019/BT07','DM2019/BT08','DM2019/BT09']),
 ('Băng tải','Line Infeed CBS Damon', array['DM2019/BT10','DM2019/BT11','DM2019/BT12','DM2019/BT63']),
 ('Băng tải','Line Infeed Feeder B', array['DM2019/BT13','DM2019/BT14','DM2019/BT15','DM2019/BT16','DM2019/BT17','DM2019/BT18','DM2019/BT19','DM2019/BT20','DM2019/BT21','DM2019/BT22','DM2019/BT23','DM2019/BT24','DM2019/BT68']),
 ('Băng tải','Line Infeed Feeder A', array['DM2019/BT25','DM2019/BT26','DM2019/BT27','DM2019/BT28','DM2019/BT29','DM2019/BT30','DM2019/BT31','DM2019/BT32','DM2019/BT33','DM2019/BT34','DM2019/BT35','DM2019/BT36','DM2019/BT69']),
 ('Băng tải','Line Return Damon', array['DM2019/BT37','DM2019/BT38','DM2019/BT39','DM2019/BT40','DM2019/BT41','DM2019/BT42','DM2019/BT64','DM2019/BT65','DM2019/BT66','DM2019/BT67']),
 ('Băng tải','Line Outbound Damon', array['DM2019/BT43','DM2019/BT44','DM2019/BT45','DM2019/BT46','DM2019/BT48','DM2019/BT49','DM2019/BT51','DM2019/BT52','DM2019/BT53','DM2019/BT54','DM2019/BT55','DM2019/BT56','DM2019/BT57','DM2019/BT58','DM2019/BT59','DM2019/BT60']),
 ('Băng tải','Line Manual', array['HCM20/BT70','HCM20/BT71','HCM20/BT72','HCM20/BT73']),
 ('Auto Sorting tầng dưới','Line Crossbelt Damon (Down)', array['DM2019/ATS01']),
 ('Auto Sorting tầng trên','Line Crossbelt Damon (Up)', array['DM2019/ATS02']),
 ('Xe nâng KTC HCM20','Xe Nâng Tay', array(select 'HCM20/XN' || lpad(i::text,2,'0') from generate_series(1,50) i))
) v(name, grp, codes)
on conflict (kind, code) do update set name = excluded.name, grp = excluded.grp;

-- Mã lỗi (grp = nhóm máy)
insert into btbd_m12.catalog_items(kind, code, grp)
select 'error', code, case g when 0 then 'Convoyer - Băng tải' when 1 then 'Hệ thống Matrix, Wheel Sorter'
  when 2 then 'Hệ thống CBS' when 3 then 'Hệ thống phụ trợ' when 6 then 'Induction' else 'All' end
from (values
 ('EP01',0),('EM01',0),('EP02',0),('EP03',0),('EM02',0),('EP04',0),('EP05',0),('EP06',0),('EM03',0),('EP07',0),
 ('ET01',1),('EM04',1),('EP08',1),('EP09',1),('EM05',1),('EP10',1),('EP11',1),('EM06',1),('EP12',1),('EM07',1),
 ('ET02',1),('EP13',1),('EM08',1),('EM09',1),('ET03',1),('EP14',1),('EM10',1),('EM11',1),
 ('EM12',2),('EM13',2),('EM14',2),('EM15',2),('EM16',2),('EM17',2),('EM18',2),('EP15',2),('EM19',2),('EM20',2),
 ('EM21',2),('EM22',2),('EM23',2),('EP16',2),('EM24',2),('EM25',2),('EM26',2),('EP17',2),('EM27',2),('ET04',2),
 ('ET05',2),('ET06',2),('ET07',2),('EM28',2),('EM29',2),('EM30',2),('EM31',2),('EM32',2),('ET08',2),
 ('EM33',3),('EM34',3),('EM35',3),('EP18',2),('EP19',2),('EP20',2),('EP21',4),('EM36',2),('ET09',4),
 ('EM37',2),('EM38',2),('EP22',2),('EP23',4),('ET10',6)
) v(code, g)
on conflict (kind, code) do update set grp = excluded.grp;

-- Ngày giờ kết thúc
alter table btbd_m12.work_reports add column if not exists ended_at timestamptz;
alter table btbd_m12.work_reports drop constraint if exists work_reports_ended_check;
alter table btbd_m12.work_reports add constraint work_reports_ended_check check (ended_at is null or ended_at >= started_at);

create or replace function btbd_m12.work_reports_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now();
    if new.ended_at is not null then
      new.status := 'done'; new.completed_at := now(); new.completed_by := auth.uid();
    else
      new.status := 'doing'; new.completed_at := null; new.completed_by := null;
    end if;
    return new;
  end if;
  new.id := old.id; new.code := old.code;
  new.created_by := old.created_by; new.created_at := old.created_at;
  -- Điền Kết thúc => tự Hoàn tất; bấm Hoàn tất mà chưa có Kết thúc => lấy giờ hiện tại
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
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

-- Báo cáo đã Hoàn tất trước đây: lấy giờ hoàn tất làm giờ kết thúc
alter table btbd_m12.work_reports disable trigger user;
update btbd_m12.work_reports set ended_at = completed_at where status = 'done' and ended_at is null and completed_at >= started_at;
alter table btbd_m12.work_reports enable trigger user;

-- Cho phép tạo báo cáo đã Hoàn tất (trạng thái do trigger quyết định)
drop policy if exists wr_insert on btbd_m12.work_reports;
create policy wr_insert on btbd_m12.work_reports for insert to authenticated
  with check (btbd_m12.is_member() and created_by = auth.uid());
