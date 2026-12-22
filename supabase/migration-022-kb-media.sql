-- migration-022: danh sách file ảnh/video của SỰ VỤ (chưa ẩn) trong khoảng ngày, cùng mã đọc với kb_search.
-- Edge function btbd-kb-media gọi hàm này rồi ký link tạm 5 phút.
create or replace function btbd_m12.kb_media(p_key text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = btbd_m12 as $$
begin
  if not exists (select 1 from app_settings
      where key = 'kb_read_sha256' and value = encode(sha256(convert_to(p_key, 'utf8')), 'hex')) then
    raise exception 'không có quyền';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ma', 'SV-' || lpad(s.code::text, 4, '0'), 'media', s.media) order by s.code)
    from shift_issues s
    where s.kind = 'incident' and s.hidden_at is null and jsonb_array_length(coalesce(s.media, '[]'::jsonb)) > 0
      and (s.created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and least(p_to, p_from + 31)), '[]'::jsonb);
end $$;
revoke all on function btbd_m12.kb_media(text, date, date) from public;
grant execute on function btbd_m12.kb_media(text, date, date) to anon;
