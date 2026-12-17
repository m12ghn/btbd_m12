-- 0.14.0: cho đăng nhập mọi email @gmail.com; email khác chỉ khi có trong allowed_emails
create or replace function btbd_m12.is_allowed() returns boolean
language sql stable security definer set search_path = btbd_m12 as $$
  select lower(coalesce(auth.jwt()->>'email','')) like '%@gmail.com'
      or exists (select 1 from btbd_m12.allowed_emails where email = lower(auth.jwt()->>'email'))
$$;
