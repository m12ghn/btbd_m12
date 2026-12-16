-- migration-013: gửi tổng hợp Báo cáo công việc vào GTalk theo ca (giờ VN, tính theo giờ TẠO báo cáo).
--   Ca 1: gửi 20:00, gồm 08:00 → 20:00 hôm đó.   Ca 2: gửi 08:00, gồm 20:00 hôm trước → 08:00.
-- Cấu hình (chạy trong SQL Editor, KHÔNG commit giá trị thật):
--   select vault.create_secret('<oa-id>:<oa-secret>', 'btbd_gtalk_token');
--   insert into btbd_m12.app_settings values ('gtalk_channel_id','<channelId>')
--     on conflict (key) do update set value = excluded.value;
-- Chưa đủ 2 cấu hình trên thì tới giờ không gửi gì.

create table if not exists btbd_m12.app_settings (key text primary key, value text not null);
alter table btbd_m12.app_settings enable row level security;
revoke all on btbd_m12.app_settings from anon, authenticated;

create or replace function btbd_m12.gtalk_digest(p_day date, p_shift int) returns text
language plpgsql stable security definer set search_path = btbd_m12 as $$
declare
  t_from timestamptz; t_to timestamptz; body text; n int; n_done int;
begin
  if p_shift = 1 then
    t_from := (p_day + time '08:00') at time zone 'Asia/Ho_Chi_Minh';
  else
    t_from := (p_day - 1 + time '20:00') at time zone 'Asia/Ho_Chi_Minh';
  end if;
  t_to := t_from + interval '12 hours';

  select count(*), count(*) filter (where status = 'done') into n, n_done
  from work_reports
  where task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
    and created_at >= t_from and created_at < t_to;

  -- Tối đa 30 dòng để tin không quá dài
  select string_agg(line, E'\n' order by warehouse, created_at) into body from (
    select w.warehouse, w.created_at,
      format(E'• [%s] CV-%s · %s · %s (%s, %s)',
        case w.warehouse when 'SONG_THAN' then 'Sóng Thần' when 'TAN_KIM' then 'Tân Kim' else w.warehouse end,
        lpad(w.code::text, greatest(4, length(w.code::text)), '0'),
        case w.task_type when 'bao_duong_dinh_ky' then 'BTBD' when 'phu_tro_lap_moi' then 'Phụ trợ, lắp mới'
          when 'truc_ca' then 'Trực ca' else 'Cải tiến' end,
        left(regexp_replace(w.content, '\s+', ' ', 'g'), 150),
        coalesce(p.full_name, split_part(p.email, '@', 1)),
        case w.status when 'done' then 'Hoàn tất' else 'Đang làm' end) as line
    from work_reports w join profiles p on p.id = w.created_by
    where w.task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
      and w.created_at >= t_from and w.created_at < t_to
    order by w.warehouse, w.created_at
    limit 30
  ) x;

  return format(E'📋 BÁO CÁO CÔNG VIỆC – Ca %s\n%s → %s\n', p_shift,
      to_char(t_from at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM'),
      to_char(t_to at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM'))
    || case when n = 0 then 'Không có báo cáo công việc trong ca.'
       else format(E'Tổng %s báo cáo: %s hoàn tất, %s đang làm\n\n%s', n, n_done, n - n_done, body)
         || case when n > 30 then format(E'\n… và %s báo cáo khác', n - 30) else '' end end
    || E'\n\nChi tiết: https://btbd-m12.vercel.app/bao-cao';
end $$;

create or replace function btbd_m12.gtalk_send(p_shift int) returns bigint
language plpgsql security definer set search_path = btbd_m12 as $$
declare token text; channel text;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'btbd_gtalk_token';
  select value into channel from app_settings where key = 'gtalk_channel_id';
  if token is null or channel is null then
    raise warning 'btbd gtalk: chưa cấu hình token hoặc channel, bỏ qua';
    return null;
  end if;
  return net.http_post(
    url := 'https://mbff.ghn.vn/api/gtalk/send-message',
    body := jsonb_build_object(
      'channelId', channel,
      'clientMsgId', (extract(epoch from clock_timestamp()) * 1000)::bigint::text,
      'content', jsonb_build_object('text', gtalk_digest((now() at time zone 'Asia/Ho_Chi_Minh')::date, p_shift), 'parseMode', 'PLAIN_TEXT'),
      'oaToken', token),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 15000);
end $$;

-- Chỉ lịch trong DB được gọi; người dùng app không gọi được
revoke all on function btbd_m12.gtalk_digest(date, int), btbd_m12.gtalk_send(int) from public, anon, authenticated;

-- pg_cron chạy theo UTC: 13:00 = 20:00 VN, 01:00 = 08:00 VN
select cron.schedule('btbd-gtalk-ca1', '0 13 * * *', 'select btbd_m12.gtalk_send(1)');
select cron.schedule('btbd-gtalk-ca2', '0 1 * * *', 'select btbd_m12.gtalk_send(2)');
