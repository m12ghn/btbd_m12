-- 006: Ảnh/video cho sự vụ Checklist ca (dùng chung bucket btbd-work-media, tối đa 10 file)
alter table btbd_m12.shift_issues add column if not exists media jsonb not null default '[]'::jsonb;
alter table btbd_m12.shift_issues drop constraint if exists shift_issues_media_check;
alter table btbd_m12.shift_issues add constraint shift_issues_media_check
  check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10);
