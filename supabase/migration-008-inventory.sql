-- 008: Kho vật tư — danh mục vật tư, phiếu nhập/xuất, tồn kho.

create table if not exists btbd_m12.items (
  code text primary key check (length(trim(code)) between 1 and 50),
  name text not null check (length(trim(name)) between 1 and 300),
  model text,
  brand text,
  unit text,
  in_hcm20 boolean not null default false,   -- vật tư thuộc kho HCM20 (đã từng nhập)
  created_by uuid references btbd_m12.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists btbd_m12.stock_moves (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  item_code text not null references btbd_m12.items(code),
  kind text not null check (kind in ('in','out')),
  qty_new numeric not null default 0 check (qty_new >= 0),
  qty_used numeric not null default 0 check (qty_used >= 0),  -- Like New
  price numeric check (price is null or price >= 0),          -- đơn giá
  moved_at timestamptz not null default now(),
  person text,                                                -- người nhập / xuất
  purpose text check (purpose is null or length(purpose) <= 100),
  note text check (note is null or length(note) <= 1000),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10),
  report_id uuid references btbd_m12.work_reports(id),
  source text not null default 'app' check (source in ('app','import')),
  created_by uuid references btbd_m12.profiles(id),
  created_at timestamptz not null default now(),
  constraint stock_moves_qty check (qty_new + qty_used > 0)
);
create index if not exists stock_moves_item_idx on btbd_m12.stock_moves(item_code);
create index if not exists stock_moves_time_idx on btbd_m12.stock_moves(moved_at desc);
create index if not exists stock_moves_report_idx on btbd_m12.stock_moves(report_id);

alter table btbd_m12.items enable row level security;
alter table btbd_m12.stock_moves enable row level security;
drop policy if exists items_select on btbd_m12.items;
create policy items_select on btbd_m12.items for select to authenticated using (btbd_m12.is_member());
drop policy if exists items_insert on btbd_m12.items;
create policy items_insert on btbd_m12.items for insert to authenticated
  with check (btbd_m12.is_member() and created_by = auth.uid());
drop policy if exists sm_select on btbd_m12.stock_moves;
create policy sm_select on btbd_m12.stock_moves for select to authenticated using (btbd_m12.is_member());
drop policy if exists sm_insert on btbd_m12.stock_moves;
create policy sm_insert on btbd_m12.stock_moves for insert to authenticated
  with check (btbd_m12.is_member() and created_by = auth.uid() and source = 'app');
-- Không sửa phiếu; xoá: người tạo hoặc quản lý/dev, chỉ phiếu nhập trên app
drop policy if exists sm_delete on btbd_m12.stock_moves;
create policy sm_delete on btbd_m12.stock_moves for delete to authenticated
  using (btbd_m12.is_member() and source = 'app' and (created_by = auth.uid() or btbd_m12.my_role() in ('manager','dev')));
grant select, insert on btbd_m12.items to authenticated;
grant select, insert, delete on btbd_m12.stock_moves to authenticated;

-- Chặn xuất quá tồn (chỉ phiếu trên app) và đánh dấu vật tư thuộc kho HCM20 khi nhập
create or replace function btbd_m12.stock_moves_before() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
declare s_new numeric; s_used numeric;
begin
  if new.source = 'app' then
    new.created_by := auth.uid(); new.created_at := now();
  end if;
  if new.kind = 'in' then
    update items set in_hcm20 = true where code = new.item_code and not in_hcm20;
  elsif new.source = 'app' then
    perform pg_advisory_xact_lock(hashtext('btbd_stock:' || new.item_code));
    select coalesce(sum(case when kind = 'in' then qty_new else -qty_new end), 0),
           coalesce(sum(case when kind = 'in' then qty_used else -qty_used end), 0)
      into s_new, s_used from stock_moves where item_code = new.item_code;
    if new.qty_new > s_new or new.qty_used > s_used then
      raise exception 'Không đủ tồn kho %: còn New %, Like New %', new.item_code, s_new, s_used;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_stock_moves_before on btbd_m12.stock_moves;
create trigger trg_stock_moves_before before insert on btbd_m12.stock_moves
  for each row execute function btbd_m12.stock_moves_before();

create or replace view btbd_m12.stock with (security_invoker = true) as
select i.code, i.name, i.model, i.brand, i.unit, i.in_hcm20,
  coalesce(sum(m.qty_new + m.qty_used) filter (where m.kind = 'in'), 0) as total_in,
  coalesce(sum(m.qty_new + m.qty_used) filter (where m.kind = 'out'), 0) as total_out,
  coalesce(sum(case when m.kind = 'in' then m.qty_new else -m.qty_new end), 0) as stock_new,
  coalesce(sum(case when m.kind = 'in' then m.qty_used else -m.qty_used end), 0) as stock_used,
  coalesce(sum(case when m.kind = 'in' then m.qty_new + m.qty_used else -(m.qty_new + m.qty_used) end), 0) as stock
from btbd_m12.items i left join btbd_m12.stock_moves m on m.item_code = i.code
group by i.code;
grant select on btbd_m12.stock to authenticated;

-- Không cho xoá phiếu nhập nếu làm tồn kho âm
create or replace function btbd_m12.stock_moves_no_negative() returns trigger
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if old.kind = 'in' and exists (
    select 1 from stock where code = old.item_code and (stock_new < old.qty_new or stock_used < old.qty_used)) then
    raise exception 'Không xoá được: số hàng này đã được xuất';
  end if;
  return old;
end $$;
drop trigger if exists trg_stock_moves_nodel on btbd_m12.stock_moves;
create trigger trg_stock_moves_nodel before delete on btbd_m12.stock_moves
  for each row execute function btbd_m12.stock_moves_no_negative();
