-- migration-023: nút "Gửi Telegram" cho sự vụ. App ghi yêu cầu vào tg_queue; máy gửi (giữ token bot) lấy ra bằng mã riêng.
create table if not exists btbd_m12.tg_senders (email text primary key);
alter table btbd_m12.tg_senders enable row level security;
drop policy if exists tg_senders_self on btbd_m12.tg_senders;
create policy tg_senders_self on btbd_m12.tg_senders for select to authenticated
  using (btbd_m12.is_member() and email = lower(auth.jwt()->>'email'));
revoke insert, update, delete on btbd_m12.tg_senders from authenticated, anon;
grant select on btbd_m12.tg_senders to authenticated;
insert into btbd_m12.tg_senders values
  ('huypt1@ghn.vn'), ('phanthanhhuy1992@gmail.com'), ('luannt@ghn.vn'), ('thanhluan1999vl@gmail.com')
on conflict do nothing;

create table if not exists btbd_m12.tg_queue (
  id bigint generated always as identity primary key,
  issue_id uuid not null references btbd_m12.shift_issues(id) on delete cascade,
  requested_by uuid not null default auth.uid() references btbd_m12.profiles(id),
  requested_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  sent_at timestamptz,
  error text
);
create unique index if not exists tg_queue_one_pending on btbd_m12.tg_queue(issue_id) where status = 'pending';
alter table btbd_m12.tg_queue enable row level security;
drop policy if exists tg_queue_select on btbd_m12.tg_queue;
create policy tg_queue_select on btbd_m12.tg_queue for select to authenticated
  using (btbd_m12.is_member() and exists (select 1 from btbd_m12.tg_senders s where s.email = lower(auth.jwt()->>'email')));
drop policy if exists tg_queue_insert on btbd_m12.tg_queue;
create policy tg_queue_insert on btbd_m12.tg_queue for insert to authenticated
  with check (btbd_m12.is_member() and requested_by = auth.uid() and status = 'pending' and sent_at is null
    and exists (select 1 from btbd_m12.tg_senders s where s.email = lower(auth.jwt()->>'email'))
    and exists (select 1 from btbd_m12.shift_issues i where i.id = issue_id and i.kind = 'incident' and i.hidden_at is null));
revoke all on btbd_m12.tg_queue from anon;
revoke update, delete on btbd_m12.tg_queue from authenticated;
grant select, insert on btbd_m12.tg_queue to authenticated;

create or replace function btbd_m12.tg_check(p_key text) returns void
language plpgsql stable security definer set search_path = btbd_m12 as $$
begin
  if not exists (select 1 from app_settings
      where key = 'tg_send_sha256' and value = encode(sha256(convert_to(p_key, 'utf8')), 'hex')) then
    raise exception 'không có quyền';
  end if;
end $$;
revoke all on function btbd_m12.tg_check(text) from public;

-- Lấy tối đa 5 yêu cầu đang chờ (mỗi yêu cầu chỉ được lấy 1 lần). Yêu cầu quá 1 giờ thì bỏ, không gửi trễ.
create or replace function btbd_m12.tg_claim(p_key text) returns jsonb
language plpgsql security definer set search_path = btbd_m12 as $$
declare res jsonb;
begin
  perform tg_check(p_key);
  update tg_queue set status = 'failed', error = 'quá hạn gửi' where status = 'pending' and requested_at < now() - interval '1 hour';
  with c as (
    update tg_queue set status = 'sending'
    where id in (select id from tg_queue where status = 'pending' order by id limit 5 for update skip locked)
    returning id, issue_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'ma', 'SV-' || lpad(s.code::text, 4, '0'),
           'luc', to_char(s.created_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'),
           'ngay', to_char(s.created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'),
           'noi_dung', s.description) order by c.id), '[]'::jsonb)
    into res from c join shift_issues s on s.id = c.issue_id;
  return res;
end $$;

create or replace function btbd_m12.tg_done(p_key text, p_id bigint, p_error text default null) returns void
language plpgsql security definer set search_path = btbd_m12 as $$
begin
  perform tg_check(p_key);
  update tg_queue set status = case when p_error is null then 'sent' else 'failed' end,
         sent_at = case when p_error is null then now() end, error = left(p_error, 200)
  where id = p_id and status = 'sending';
end $$;
revoke all on function btbd_m12.tg_claim(text) from public;
revoke all on function btbd_m12.tg_done(text, bigint, text) from public;
grant execute on function btbd_m12.tg_claim(text) to anon;
grant execute on function btbd_m12.tg_done(text, bigint, text) to anon;
