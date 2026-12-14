-- migration-010: sửa tồn = ghi phiếu chênh lệch vào log nhập/xuất (mục đích "Điều chỉnh tồn").

-- Chỉ kiểm tồn ở loại hàng thật sự xuất (tồn loại kia đang âm không được chặn phiếu)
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
    if (new.qty_new > 0 and new.qty_new > s_new) or (new.qty_used > 0 and new.qty_used > s_used) then
      raise exception 'Không đủ tồn kho %: còn New %, Like New %', new.item_code, s_new, s_used;
    end if;
  end if;
  return new;
end $$;

-- Đặt lại tồn thực tế. security invoker: RLS vẫn áp dụng cho người gọi.
create or replace function btbd_m12.adjust_stock(p_code text, p_new numeric, p_used numeric, p_reason text, p_person text)
returns void language plpgsql security invoker set search_path = btbd_m12 as $$
declare d_new numeric; d_used numeric; v_note text;
begin
  if p_new is null or p_used is null or p_new < 0 or p_used < 0 then raise exception 'Số tồn phải từ 0 trở lên'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Nhập lý do sửa tồn'; end if;
  perform pg_advisory_xact_lock(hashtext('btbd_stock:' || p_code));
  select p_new - stock_new, p_used - stock_used,
         format('Tồn New %s → %s, Like New %s → %s. Lý do: %s', stock_new, p_new, stock_used, p_used, trim(p_reason))
    into d_new, d_used, v_note from stock where code = p_code;
  if not found then raise exception 'Không có mã %', p_code; end if;
  if d_new = 0 and d_used = 0 then raise exception 'Số tồn không thay đổi'; end if;
  if d_new > 0 or d_used > 0 then
    insert into stock_moves(item_code, kind, qty_new, qty_used, person, purpose, note)
    values (p_code, 'in', greatest(d_new, 0), greatest(d_used, 0), p_person, 'Điều chỉnh tồn', left(v_note, 1000));
  end if;
  if d_new < 0 or d_used < 0 then
    insert into stock_moves(item_code, kind, qty_new, qty_used, person, purpose, note)
    values (p_code, 'out', greatest(-d_new, 0), greatest(-d_used, 0), p_person, 'Điều chỉnh tồn', left(v_note, 1000));
  end if;
end $$;
revoke all on function btbd_m12.adjust_stock(text, numeric, numeric, text, text) from public, anon;
grant execute on function btbd_m12.adjust_stock(text, numeric, numeric, text, text) to authenticated;
