-- 0.18.0: RPC cập nhật danh mục MMTB từ tab Machine List (api/catalog-sync.js gọi bằng token người dùng).
-- Upsert theo mã; mã không còn trên sheet -> active=false; từ chối nếu danh sách < 50 dòng (tránh xóa nhầm khi đọc lỗi).
create or replace function btbd_m12.sync_machines(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = btbd_m12 as $$
declare added int; off int;
begin
  if not btbd_m12.is_member() then raise exception 'Không có quyền'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 50 then raise exception 'Danh sách quá ngắn, bỏ qua'; end if;
  with src as (
    select distinct on (x->>'code') x->>'code' as code, nullif(x->>'name','') as name, nullif(x->>'grp','') as grp
    from jsonb_array_elements(p_rows) x where coalesce(x->>'code','') <> ''
  ), up as (
    insert into catalog_items(kind, code, name, grp, active)
    select 'machine', code, name, grp, true from src
    on conflict (kind, code) do update set name = excluded.name, grp = excluded.grp, active = true
    where (catalog_items.name, catalog_items.grp, catalog_items.active) is distinct from (excluded.name, excluded.grp, true)
    returning 1
  ) select count(*) into added from up;
  with src as (select x->>'code' as code from jsonb_array_elements(p_rows) x),
  d as (update catalog_items set active = false where kind = 'machine' and active and code not in (select code from src) returning 1)
  select count(*) into off from d;
  return jsonb_build_object('changed', added, 'deactivated', off);
end $$;
grant execute on function btbd_m12.sync_machines(jsonb) to authenticated;
