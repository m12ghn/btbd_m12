-- 0.17.0: vai trò dev/user + ẩn báo cáo / ticket (chỉ dev thấy & bật/tắt). Dữ liệu vẫn nằm trong Supabase.
alter table btbd_m12.work_reports add column if not exists hidden_at timestamptz, add column if not exists hidden_by uuid references btbd_m12.profiles(id);
alter table btbd_m12.shift_issues add column if not exists hidden_at timestamptz, add column if not exists hidden_by uuid references btbd_m12.profiles(id);

-- Người thường không thấy bản ghi đã ẩn; dev thấy tất cả.
drop policy if exists wr_hidden_select on btbd_m12.work_reports;
create policy wr_hidden_select on btbd_m12.work_reports as restrictive for select using (hidden_at is null or btbd_m12.my_role() = 'dev');
drop policy if exists si_hidden_select on btbd_m12.shift_issues;
create policy si_hidden_select on btbd_m12.shift_issues as restrictive for select using (hidden_at is null or btbd_m12.my_role() = 'dev');

-- Chỉ dev được đổi hidden_at.
create or replace function btbd_m12.guard_hidden() returns trigger language plpgsql security definer set search_path = btbd_m12 as $$
begin
  if new.hidden_at is distinct from old.hidden_at then
    if auth.uid() is not null and coalesce(btbd_m12.my_role(), '') <> 'dev' then
      raise exception 'Chỉ dev mới được ẩn/hiện';
    end if;
    new.hidden_by := case when new.hidden_at is null then null else auth.uid() end;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_hidden on btbd_m12.work_reports;
create trigger trg_guard_hidden before update on btbd_m12.work_reports for each row execute function btbd_m12.guard_hidden();
drop trigger if exists trg_guard_hidden on btbd_m12.shift_issues;
create trigger trg_guard_hidden before update on btbd_m12.shift_issues for each row execute function btbd_m12.guard_hidden();

-- dev: phanthanhhuy1992@gmail.com; mọi người còn lại là staff (user).
update btbd_m12.profiles set role = 'dev' where lower(email) = 'phanthanhhuy1992@gmail.com';

-- digest GTalk bỏ qua báo cáo đã ẩn
create or replace function btbd_m12.gtalk_digest(p_day date, p_shift int) returns text
language plpgsql stable security definer set search_path = btbd_m12 as $$
declare t_from timestamptz; t_to timestamptz; body text; n int;
begin
  if p_shift = 1 then
    t_from := (p_day + time '08:00') at time zone 'Asia/Ho_Chi_Minh';
  else
    t_from := (p_day - 1 + time '20:00') at time zone 'Asia/Ho_Chi_Minh';
  end if;
  t_to := t_from + interval '12 hours';

  with r as (
    select w.*, case w.warehouse when 'HCM20' then 1 when 'SONG_THAN' then 2 else 3 end as wo,
      coalesce(nullif(trim(w.staff_name), ''), p.full_name, split_part(p.email, '@', 1)) as who,
      w.started_at at time zone 'Asia/Ho_Chi_Minh' as s, w.ended_at at time zone 'Asia/Ho_Chi_Minh' as e
    from work_reports w join profiles p on p.id = w.created_by
    where w.task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
      and w.hidden_at is null and w.created_at >= t_from and w.created_at < t_to
    order by wo, w.created_at
    limit 30  -- tránh tin quá dài
  ), num as (
    select r.*, row_number() over (partition by wo order by created_at) as i from r
  ), kho as (
    select wo, dense_rank() over (order by wo) as k,
      string_agg(format(E' %s. Nội dung: %s\n   └ Người thực hiện: %s\n   └ Thời gian: %s - %s',
        i, left(trim(regexp_replace(content, '\s+', ' ', 'g')), 300), who,
        to_char(s, 'HH24:MI'),
        case when e is null then 'đang làm'
             when e::date = s::date then to_char(e, 'HH24:MI')
             else to_char(e, 'HH24:MI DD/MM') end), E'\n' order by i) as items
    from num group by wo
  )
  select string_agg(format(E'%s. Kho %s\n%s', chr(64 + k::int),
      case wo when 1 then 'HCM20' when 2 then 'Sóng Thần' else 'Tân Kim' end, items), E'\n\n' order by wo)
    into body from kho;

  select count(*) into n from work_reports
  where task_type in ('bao_duong_dinh_ky','phu_tro_lap_moi','truc_ca','cai_tien')
    and hidden_at is null and created_at >= t_from and created_at < t_to;

  return format(E'Báo cáo công việc:\n\nNgày %s - Ca %s\n\n', to_char(t_from at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'), p_shift)
    || coalesce(body, 'Không có báo cáo công việc trong ca.')
    || case when n > 30 then format(E'\n\n… và %s báo cáo khác', n - 30) else '' end
    || E'\n\nXem chi tiết tại: https://btbd-m12.vercel.app/bao-cao';
end $$;
