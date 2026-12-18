-- 0.17.1: thêm Mã MMTB mới từ tab Machine List: HCM20/BT74 … BT83 (Băng tải nâng hạ, Line Manual)
insert into btbd_m12.catalog_items(kind, code, name, grp)
select 'machine', 'HCM20/BT' || n, 'Băng tải nâng hạ', 'Line Manual' from generate_series(74, 83) n
on conflict (kind, code) do update set name = excluded.name, grp = excluded.grp, active = true;
