-- migration-014: Supabase/Vercel không kết nối được mbff.ghn.vn nên máy Mac gửi GTalk (scripts/gtalk_digest.py).
-- Bỏ lịch gửi trong DB; mở 1 RPC chỉ trả nội dung bản tin, khoá bằng mã đọc (DB chỉ lưu SHA-256 của mã).
--   insert into btbd_m12.app_settings values ('gtalk_pull_sha256','<sha256 của pullKey>')
--     on conflict (key) do update set value = excluded.value;
select cron.unschedule(jobname) from cron.job where jobname in ('btbd-gtalk-ca1','btbd-gtalk-ca2');
drop function if exists btbd_m12.gtalk_send(int);

create or replace function btbd_m12.gtalk_pull(p_key text, p_day date, p_shift int) returns text
language plpgsql stable security definer set search_path = btbd_m12 as $$
begin
  if p_shift not in (1, 2) or not exists (select 1 from app_settings
      where key = 'gtalk_pull_sha256' and value = encode(sha256(convert_to(p_key, 'utf8')), 'hex')) then
    raise exception 'không có quyền';
  end if;
  return gtalk_digest(p_day, p_shift);
end $$;
revoke all on function btbd_m12.gtalk_pull(text, date, int) from public;
grant usage on schema btbd_m12 to anon;
grant execute on function btbd_m12.gtalk_pull(text, date, int) to anon;
