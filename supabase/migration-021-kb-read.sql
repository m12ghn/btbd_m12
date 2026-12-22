-- migration-021: cổng CHỈ ĐỌC cho bot BTBD tra cứu báo cáo/sự vụ/vật tư. Khoá bằng mã đọc (DB chỉ lưu SHA-256).
--   insert into btbd_m12.app_settings values ('kb_read_sha256','<sha256 của mã>')
--     on conflict (key) do update set value = excluded.value;
create or replace function btbd_m12.kb_norm(t text) returns text language sql immutable as $$
  select replace(regexp_replace(normalize(lower(coalesce(t,'')), NFD), '[\u0300-\u036f]', '', 'g'), 'đ', 'd')
$$;

create or replace function btbd_m12.kb_search(
  p_key text, p_q text default null, p_asset text default null,
  p_from date default null, p_to date default null, p_truc_ca boolean default false, p_limit int default 15
) returns jsonb language plpgsql stable security definer set search_path = btbd_m12 as $$
declare res jsonb; words text[]; asset text; n int := least(greatest(coalesce(p_limit,15),1),40);
begin
  if not exists (select 1 from app_settings
      where key = 'kb_read_sha256' and value = encode(sha256(convert_to(p_key, 'utf8')), 'hex')) then
    raise exception 'không có quyền';
  end if;
  words := array(select w from unnest(regexp_split_to_array(kb_norm(p_q), '\s+')) w where w <> '' limit 8);
  asset := nullif(kb_norm(trim(p_asset)), '');

  with r as (
    select case when x.kind = 'sv' then 'SV-' else 'CV-' end || lpad(x.code::text, 4, '0') ma, x.*
    from (
      select 'cv' kind, w.code, w.started_at at, w.warehouse, w.task_type loai, w.asset_code, w.machine,
             w.content noi_dung, w.cause_action xu_ly, w.cause nguyen_nhan, w.measure bien_phap, w.remedy khac_phuc,
             coalesce(nullif(trim(w.staff_name),''), p.full_name) nguoi, w.status,
             (select string_agg(i.name || ' x' || (m.qty_new + m.qty_used), '; ')
                from stock_moves m join items i on i.code = m.item_code
               where m.report_id = w.id and m.kind <> 'in') vat_tu
      from work_reports w left join profiles p on p.id = w.created_by
      where w.hidden_at is null and (p_truc_ca or w.task_type <> 'truc_ca')
      union all
      select 'sv', s.code, s.created_at, null, 'su_vu_' || s.kind, s.asset_code, s.machine,
             s.description, null, null, null, null, p.full_name, s.status, null
      from shift_issues s left join profiles p on p.id = s.created_by
      where s.hidden_at is null
    ) x
  ), f as (
    select * from r
    where (asset is null or kb_norm(concat_ws(' ', asset_code, machine, noi_dung)) like '%' || asset || '%')
      and (p_from is null or (at at time zone 'Asia/Ho_Chi_Minh')::date >= p_from)
      and (p_to is null or (at at time zone 'Asia/Ho_Chi_Minh')::date <= p_to)
      and not exists (select 1 from unnest(words) wd where position(wd in kb_norm(concat_ws(' ',
            ma, asset_code, machine, noi_dung, xu_ly, nguyen_nhan, bien_phap, khac_phuc, vat_tu))) = 0)
  )
  select jsonb_build_object('tong', (select count(*) from f), 'phieu', coalesce((
    select jsonb_agg(jsonb_strip_nulls(to_jsonb(t) - 'kind' - 'code' - 'at'
             || jsonb_build_object('luc', to_char(t.at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'))) order by t.at desc)
    from (select * from f order by at desc limit n) t), '[]'::jsonb)) into res;
  return res;
end $$;
revoke all on function btbd_m12.kb_search(text, text, text, date, date, boolean, int) from public;
grant usage on schema btbd_m12 to anon;
grant execute on function btbd_m12.kb_search(text, text, text, date, date, boolean, int) to anon;
