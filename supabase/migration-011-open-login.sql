-- migration-011: TẠM bỏ allow list và giới hạn @ghn.vn — ai đăng nhập bằng email (đã xác thực) đều dùng được app BTBD.
-- Bảng btbd_m12.allowed_emails vẫn giữ nguyên. Bật lại allow list:
--   create or replace function btbd_m12.is_allowed() returns boolean
--   language sql stable security definer set search_path = btbd_m12 as $f$
--     select exists (select 1 from btbd_m12.allowed_emails where email = lower(auth.jwt()->>'email'))
--   $f$;
create or replace function btbd_m12.is_allowed() returns boolean
language sql stable security definer set search_path = btbd_m12 as $$
  select coalesce(auth.jwt()->>'email', '') <> ''
$$;
