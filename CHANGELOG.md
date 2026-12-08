# CHANGELOG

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
