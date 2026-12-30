# CHANGELOG

## 0.29.2 – 30/12/2026
- Hoàn lại 0.29.1 (yêu cầu đó thuộc app XLNL): sự vụ sửa như trước; bỏ huynq@ghn.vn khỏi danh sách đăng nhập. Migration 029.

## 0.29.1 – 30/12/2026
- Sự vụ đã đăng: chỉ người đăng và huynq@ghn.vn được sửa; thêm huynq@ghn.vn vào danh sách được đăng nhập.
- Migration 028.

## 0.29.0 – 30/12/2026
- Trang Cá nhân: 'Kế hoạch BTBD của tôi' (việc trễ và 7 ngày tới, theo nhân sự ghi trên việc hoặc lịch trực).
- Quản lý kho Vật tư: tab 'Gợi ý đặt hàng' theo tốc độ xuất 12 tháng của từng mã.

## 0.28.0 – 30/12/2026
- Kế hoạch BTBD: việc chưa ghi nhân sự hiện người trực đúng kho trong ngày theo lịch trực; nút '⇪ Lịch trực' nạp CSV tuần mới.
- Migration 027.

## 0.27.2 – 29/12/2026
- Kế hoạch BTBD: nút sửa dùng biểu tượng bút chì như các tab khác.

## 0.27.1 – 29/12/2026
- Kế hoạch BTBD mở mặc định dạng 'Lịch tháng'.

## 0.27.0 – 29/12/2026
- Trang Cá nhân (Dev): kết nối Google bằng OAuth, chỉ cấp quyền trên file được chọn (drive.file); đồng bộ kế hoạch dùng tài khoản này nếu có.
- Migration 026. Biến môi trường mới: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_API_KEY.

## 0.26.0 – 29/12/2026
- Tab 'Xuất nhập kho' đổi tên thành 'Quản lý kho Vật tư'.
- Dữ liệu: tồn kho HCM20 đặt theo sheet Mã Nội Bộ 2027 (kiểm kê mới, 106 mã; 17 phiếu điều chỉnh tồn); ẩn ME-426, ME-454 không còn trong danh mục quản lý.

## 0.25.0 – 29/12/2026
- Kế hoạch BTBD: thêm / sửa công việc; đồng bộ 2 chiều với sheet (ghi khi lưu, tải về 5 phút một lần khi đang mở trang); lọc theo Event.
- Gom chế độ xem vào ô 'Xem theo' (Ngày / Tuần / Tháng / Trễ hạn); bỏ Gantt.
- Migration 025.

## 0.24.1 – 29/12/2026
- Gantt: sửa nhãn tháng ở đầu bảng (tuần đầu năm làm cột T12 nhảy lên trước).

## 0.24.0 – 29/12/2026
- Kế hoạch BTBD: chế độ 'Lịch' (lịch tháng, bấm ngày để xem và hoàn thành việc; thay cho 'Tháng') và 'Gantt' (cả năm theo tuần, mở từng khu vực, bấm ô để xem tuần đó).

## 0.23.0 – 29/12/2026
- Kế hoạch BTBD: nút '⇪ Nạp từ CSV' (file xuất từ tab LICH_NGAY_TUAN) để dùng khi chưa đồng bộ được sheet; tự tải khi mở trang không còn hiện lỗi đỏ (bấm '↻ Tải từ sheet' mới báo).

## 0.22.1 – 29/12/2026
- Kế hoạch BTBD: nút chế độ xem không bị xuống dòng ('Trễ hạn').

## 0.22.0 – 29/12/2026
- Tab **Kế hoạch BTBD** (HCM20): lấy việc từ tab LICH_NGAY_TUAN của sheet kế hoạch 2027; xem theo ngày/tuần/tháng/trễ hạn; '✔ Hoàn thành' mở form báo cáo BTBD điền sẵn, lưu xong thì đánh dấu việc và ghi Tiến độ + mã CV lên sheet. Tin GTalk 08:00 kèm việc trong ngày. api/plan-sync.js, migration-024.

## 0.21.0 – 22/12/2026
- Cài được lên màn hình chính điện thoại như app (manifest, biểu tượng Maintenance Team HCM20).

## 0.20.0 – 22/12/2026
- Tab Sự vụ: nút 📨 gửi sự vụ lên group Telegram (chỉ tài khoản trong `tg_senders`). Migration-023; máy gửi: `scripts/tg_send_worker.py`.

## 0.19.0 – 22/12/2026
- Migration-021: hàm chỉ đọc `kb_search` (khoá bằng mã đọc) để bot BTBD tra báo cáo, sự vụ, vật tư; công cụ ở `scripts/kb/`.
- Migration-022 `kb_media` + edge function `btbd-kb-media`: link tạm 5 phút cho ảnh/video sự vụ (cùng mã đọc).

## 0.18.4 – 18/12/2026
- Nút 'Đánh lại STT cuối tab DATA' hiện cho mọi người dùng được đồng bộ sheet (không chỉ dev).

## 0.18.3 – 18/12/2026
- STT (cột A tab DATA) của dòng mới nối tiếp STT dòng dữ liệu cuối (không đếm lại từ 1). Nút 'Đánh lại STT cuối tab DATA' (dev) sửa phần đuôi đang lệch/trống. Mã CV giữ liên tục như cũ.

## 0.18.2 – 18/12/2026
- Rà soát cách lưu báo cáo BTBD: chi tiết phiếu hiện đủ Nguyên nhân + Biện pháp khắc phục; nút 'Đẩy phiếu app → sheet' ghi cột Nguyên nhân & biện pháp giống tự đẩy; sửa tên cột xuất Excel.

## 0.18.1 – 18/12/2026
- Form **Báo cáo BTBD (bảo dưỡng định kỳ)**: bỏ ô Voting code / Mã số phiếu (dùng chung mã CV-… như các báo cáo khác); thay bằng ô **Nội dung công việc**; **Nguyên nhân** lưu riêng, Biện pháp khắc phục giữ nguyên. Sheet DATA: cột Nội dung = nội dung công việc, cột Nguyên nhân & biện pháp = nguyên nhân + biện pháp khắc phục. Phiếu cũ giữ nguyên dữ liệu.

## 0.18.0 – 18/12/2026
- Danh mục Mã MMTB **tự cập nhật từ tab Machine List** (khi mở app, tối đa 30 phút/lần): mã mới tự thêm, sửa tên/line, mã bị xóa khỏi sheet thì ngừng dùng. api/catalog-sync.js + RPC sync_machines (migration-020).

## 0.17.1 – 18/12/2026
- Danh mục Mã MMTB cập nhật theo tab Machine List: thêm 10 mã **HCM20/BT74 … BT83** (Băng tải nâng hạ, Line Manual). migration-019.

## 0.17.0 – 18/12/2026
- **Phân quyền:** phanthanhhuy1992@gmail.com là `dev`; mọi tài khoản còn lại là `staff` (user).
- **Ẩn / hiện** báo cáo, sự vụ, công việc (nút 🙈/👁️, chỉ dev thấy). Ẩn = người thường không thấy nữa, dòng tương ứng bị **xóa tạm khỏi Google Sheet** (DATA, log_su_vu, log_cong_viec); Supabase vẫn giữ. Hiện lại sẽ ghi lại lên sheet. Tin GTalk và nút 'Đẩy phiếu app → sheet' bỏ qua bản ghi đã ẩn. migration-018.

## 0.16.1 – 17/12/2026
- Tab DATA có cột riêng **R = Mã nghiệm thu (Mã số phiếu)**; ngừng ghi tab `report` (đã gộp báo cáo + nghiệm thu). Bỏ nhãn 'Chưa lên sheet', thay bằng nút 'Đẩy lại lên sheet'.

## 0.16.0 – 17/12/2026
- Báo cáo công việc tự đẩy vào tab DATA của Google Sheet khi tạo, sửa, hoàn tất (có dòng theo ID thì cập nhật, chưa có thì thêm cuối, giữ công thức Tổng phút). api/work-sync.js.

## 0.15.0 – 17/12/2026
- Nút **ngày/đêm** (☀️/🌙) ở thanh trên: mặc định theo thiết bị, bấm là đặt cố định và nhớ trên máy.
- Checklist ca: ticket **Sự vụ** ghi vào tab `log_su_vu`, **Công việc** ghi vào `log_cong_viec` của sheet BÁO CÁO CÔNG VIỆC (khi tạo, sửa, hoàn tất; ghi đè đúng dòng theo ID). Có link hình/video, nhiều hình thì chung một ô, mỗi link một dòng. Nút '📊 Ghi lại lên Google Sheet' ghi lại ticket cũ.
- Link hình dạng `/m?p=…`: phải đăng nhập BTBD mới mở được, không công khai.

## 0.14.0 – 17/12/2026
- Đăng nhập: cho phép mọi tài khoản @gmail.com; email khác chỉ khi có trong danh sách cho phép (migration-017). Sửa lỗi 'chưa có trong danh sách' khi đăng nhập Gmail.
- Đổi tông màu sang xanh ngọc (bảng màu mới, có giao diện sáng/tối theo thiết bị).

## 0.13.1 – 17/12/2026
- Báo cáo > Tổng hợp báo cáo: 3 nút Xem trước / Nhập từ sheet / Đẩy lên sheet cho đồng bộ DATA (tự dò hàng tiêu đề STT).

## 0.13.0 – 17/12/2026
- Đồng bộ hai chiều với tab DATA của Google Sheet: nhập các dòng chỉ có trên sheet vào app (đánh dấu nguồn `sheet`, giữ nguyên ngày giờ gốc, không bắn GTalk), đẩy phiếu app chưa có trên sheet xuống cuối DATA (giữ công thức Tổng phút). Cột P/Q của DATA lưu mã phiếu và ID để liên kết; chạy lại không bị trùng.
- migration-016: cột `source`, RPC `import_sheet_rows`; api/sheet-sync.js.

## 0.12.0 – 17/12/2026
- Báo cáo: nút **Tổng hợp báo cáo** nhúng Google Sheet "[M12] - BTBD BÁO CÁO CÔNG VIỆC" (bản sao đầy đủ của "2026 - HCM20 - Báo cáo công việc": 8 tab, công thức, ~3.100 dòng DATA).
- Phiếu BTBD (nghiệm thu) ghi vào file Google Sheet mới; tự tạo tab `report` nếu chưa có.

## 0.11.3 – 16/12/2026
- GTalk: mẫu tin mới, chia theo kho, mỗi báo cáo ghi nội dung, người thực hiện, thời gian (migration-015).

## 0.11.2 – 16/12/2026
- GTalk: gửi bằng OA riêng của nhóm "Báo cao BTBD - Kho" (`~/.btbd/oa.json` trên máy gửi, không nằm trong repo).

## 0.11.1 – 16/12/2026
- GTalk: Supabase/Vercel không kết nối được mbff.ghn.vn nên chuyển sang máy Mac gửi (`scripts/gtalk_digest.py` + launchd, migration-014). Bỏ lịch gửi trong DB.

## 0.11.0 – 16/12/2026
- GTalk: gửi tổng hợp Báo cáo công việc theo ca, 20:00 (ca 1) và 08:00 (ca 2), tính theo giờ tạo (migration-013, pg_cron). Cần cấu hình token và channel trên Supabase.

## 0.10.0 – 15/12/2026
- Ô ngày giờ gõ tay `dd/mm/yyyy hh:mm` (tự chèn / và :), thay bộ cuộn của điện thoại. Kiểm tra ngày thật (tháng 2, năm nhuận), giờ 00–23, phút 00–59, năm 2020–2100, không cho chọn thời điểm trong tương lai (báo cáo, xuất nhập kho).
- Báo cáo sự cố: tách Nguyên nhân và Biện pháp thực hiện thành 2 ô riêng (bắt buộc), thêm ô Biện pháp khắc phục (không bắt buộc). Báo cáo cũ giữ nguyên nội dung gộp (migration-012).
- Chọn loại sự cố / loại công việc bằng danh sách thả xuống.
- Báo cáo công việc: thêm **Báo cáo cải tiến** (Kho, Nội dung bắt buộc; Nguyên nhân, Biện pháp thực hiện, Biện pháp khắc phục không bắt buộc).

## 0.9.0 – 15/12/2026
- Tạm bỏ allow list và giới hạn @ghn.vn: đăng nhập bằng email bất kỳ là dùng được app (migration-011).

## 0.8.7 – 14/12/2026
- Đồng bộ Google Sheet: báo đúng lý do khi bị từ chối. Sửa hiển thị số thập phân thừa ở hộp Sửa tồn.

## 0.8.6 – 14/12/2026
- Tồn kho: nút **Sửa tồn**; chênh lệch tự ghi vào log nhập/xuất, mục đích "Điều chỉnh tồn" (migration-010).

## 0.8.5 – 14/12/2026
- Xuất nhập kho: nút **Tạo mã tồn mới** (mã ME/MF gợi ý sẵn, sửa được); mọi người dùng được tạo.

## 0.8.4 – 14/12/2026
- Allow list: chỉ email trong `btbd_m12.allowed_emails` mới dùng được app (migration-009).

## 0.8.3 – 14/12/2026
- Xuất nhập kho: bộ lọc thu gọn, danh sách cao hơn và cuộn lên/xuống thay cho phân trang (cả Log và Tồn kho).

## 0.8.2 – 14/12/2026
- Ghi nhận sự vụ: chọn Mã thiết bị, tự điền Tên thiết bị.

## 0.8.1 – 14/12/2026
- Xuất nhập kho: bộ lọc nhiều trường, chọn nhiều có tìm kiếm; sửa ô tìm bị phình to ở tab Tồn kho.
- Cố định tiêu đề các bảng danh sách khi cuộn.

## 0.8.0 – 14/12/2026
- Tab **Xuất nhập kho**: nút Nhập kho / Xuất kho (nhiều vật tư một lần, ảnh đính kèm), sub-tab **Log nhập / xuất** và **Tồn kho**, tải Excel. Không xuất quá tồn; nhập được mã vật tư mới. Bảng `items`, `stock_moves`, view `stock` (migration-008).
- Báo cáo: mục **Có xuất hàng không?** để xuất kho ngay trong báo cáo.

## 0.7.0 – 14/12/2026
- Checklist ca: tách **Công việc** và **Sự vụ** (2 nút ghi nhận, 2 danh sách).
  - Công việc: "Ngày hoàn tất" đổi thành **Dự kiến hoàn tất** (quá hạn hiện nhãn đỏ); **giao cho nhiều người**. Các mục cũ chuyển thành Công việc.
  - Sự vụ: chỉ mô tả + ảnh/video; ngày và người ghi nhận lưu tự động.
- **Gộp Nghiệm thu vào Báo cáo**: chọn loại Báo cáo sự cố / Báo cáo công việc, rồi chọn công việc. Loại "Báo cáo BTBD (bảo dưỡng định kỳ)" dùng form Nghiệm thu và ghi sang Google Sheet. Bỏ tab Nghiệm thu; phiếu cũ đã chuyển sang Báo cáo (migration-007).
- Tên loại công việc đổi từ "Thời gian…" thành "Báo cáo…".

## 0.6.1 – 08/12/2026
- Checklist ca: sự vụ có ảnh/video giống Báo cáo công việc (Chụp ảnh, Quay video, Chọn từ máy; tối đa 10 file, video ≤ 50MB, ảnh tự thu nhỏ). Xem ảnh khi mở chi tiết, Excel có cột Số ảnh/video. Cột `media` (migration-006).
- Tách phần chọn ảnh thành `MediaPicker` dùng chung.

## 0.6.0 – 08/12/2026
- Tab **Checklist ca**: nút "+ Ghi nhận sự vụ" với Mã thiết bị (gõ/chọn từ danh mục), Tên thiết bị (tự điền theo mã), Mô tả sự vụ, Độ ưu tiên (Thấp / Trung bình / Cao), Giao cho (@tên), Ngày hoàn tất (để trống được; điền thì tự Hoàn tất, xoá thì mở lại).
  - Danh sách: lọc theo ngày ghi nhận, trạng thái, ưu tiên, "Giao cho tôi"/"Chưa giao"; nút Hoàn tất, sửa, tải Excel. Bảng `btbd_m12.shift_issues` (migration-005).
- **Trang cá nhân**: mục "Việc được giao cho tôi" (sự vụ chưa xong, ưu tiên Cao lên đầu), hoàn tất ngay tại đây.
- Nghiệm thu: thời gian bắt đầu/kết thúc gộp thành ô ngày giờ, Kết thúc mặc định là bây giờ; nút chọn nhanh (Bây giờ, 30 phút / 1 / 2 / 4 giờ trước), hiện tổng thời gian thực hiện.
- Thêm component dùng chung `DateTimeQuick`.

## 0.5.1 – 08/12/2026
- Nghiệm thu: bỏ Apps Script, ghi Google Sheet bằng service account (biến `GOOGLE_SA_JSON`, `ACCEPTANCE_SHEET_ID`).

## 0.5.0 – 08/12/2026
- Tab **Nghiệm thu**: Phiếu Nghiệm Thu Và Bàn Giao theo mẫu Google Form (Mã số phiếu, Mã số thiết bị, Máy móc thiết bị, Nhân viên bảo trì, Nguyên nhân, Biện pháp, Ngày/giờ bắt đầu, Ngày/giờ kết thúc).
  - Mã số thiết bị đưa lên vị trí 2, gõ hoặc chọn từ danh mục MMTB; Máy móc thiết bị (vị trí 3) tự điền theo mã.
  - Danh sách phiếu: lọc theo ngày, tìm kiếm, trạng thái lên sheet, tải Excel.
- Lưu ở `btbd_m12.acceptances` (migration-004); nội dung phiếu khoá sau khi gửi.
- Ghi phiếu vào Google Sheet "[M12] - BTBD NGHIỆM THU" (tab report) qua `api/acceptance-sync.js` bằng Google service account (Sheets API, không dùng Apps Script). Lỗi thì phiếu vẫn lưu, có nút "Đẩy lại"; đẩy lại thì ghi đè đúng dòng cũ.

## 0.4.0 – 08/12/2026
- Báo cáo công việc: nút "Tạo công việc" đổi thành "Tạo báo cáo".
- Mã MMTB / Mã lỗi: gõ hoặc chọn từ danh sách gợi ý (118 mã MMTB từ tab Machine List, 72 mã lỗi từ tab Error List, cột C), lưu ở bảng `btbd_m12.catalog_items` (migration-003).
- Thêm "Ngày giờ kết thúc" (không bắt buộc): điền thì báo cáo tự Hoàn tất. Bấm Hoàn tất mà chưa có giờ kết thúc thì lấy giờ hiện tại. Cột Kết thúc có trong file Excel.

## 0.3.1 – 07/12/2026
- Sửa lỗi đăng nhập lần đầu đôi khi không thấy tab nào: kiểm tra hồ sơ chạy 2 lần cùng lúc, lần tạo trùng ghi đè thành "không có hồ sơ". Nay gom về 1 lần, tạo trùng thì đọc lại.
- Không tải được hồ sơ thì hiện màn hình báo lỗi kèm nút Thử lại / Đăng xuất, thay vì trang trống.

## 0.3.0 – 07/12/2026
- Áp dụng `docs/UI-UX-RULES.md`: thêm bộ dùng chung `PageHead`, `FilterBar` (khoảng ngày, ô tìm, ⚙ Bộ lọc, chip, Xem / ↺ Đặt lại, lưu trên URL), `TableTools` (25/50 dòng, pager, Tải Excel đủ N dòng), `useDialog`, `Msg`, `EmptyState`, `lib/fmt.ts`, `lib/perm.ts` (`canAccess`).
- Báo cáo công việc: bỏ `alert/confirm`, báo kết quả inline; nút gửi chỉ bật khi đủ ô bắt buộc, lỗi hiện tại ô; `maxLength`; nút "Hủy"; mã hiển thị CV-0001; bảng chi tiết có phân trang và xuất Excel; trạng thái rỗng / lỗi có hướng dẫn.
- Điện thoại: chữ ô nhập 16px, nút ≥ 44px, hộp thoại dạng tấm trượt, bảng chuyển thành thẻ, không cuộn ngang.
- Hiện số phiên bản trên thanh trên cùng.

## 0.2.0 – 07/12/2026
- Tab Báo cáo công việc: tạo / sửa (có log) / hoàn tất, ảnh + video tối đa 10 file.
- Chuyển dữ liệu sang schema `btbd_m12` trên project Supabase dùng chung.

## 0.1.0 – 07/12/2026
- Khung app: đăng nhập Google / OTP chỉ nhận @ghn.vn, 6 tab.
