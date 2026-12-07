# Quy tắc UI/UX & Behavior – Dashboard Cụm kho M12

Bản 2 (27/11/2026). Gom từ các yêu cầu của M12 và đợt rà soát toàn bộ ~70 trang.
**Mọi trang / tab mới phải theo file này.** Trang cũ chưa đúng nằm ở mục 12 "Nợ đồng nhất", sửa dần, mỗi lần sửa một trang thì gỡ dòng đó.

Quy ước chữ: **PHẢI** = bắt buộc, review gặp là trả về; **NÊN** = mặc định, chỉ lệch khi có lý do ghi trong mã.

---

## 0. Checklist trước khi mở MR (trang mới hoặc sửa trang)
- [ ] Header theo mục 1 (eyebrow · h1 · subtitle có "Dữ liệu nguồn đến").
- [ ] Tab dùng component `*Tabs`, không tự viết `nav.tabs-pill`.
- [ ] Bộ lọc dùng `FilterBar` (+ `DateRange`, `MultiSelect`, chip).
- [ ] Thẻ số liệu dùng `Scorecards`, mỗi thẻ có `info` (nút (i)).
- [ ] Bảng chi tiết: phân trang, khung lọc mã, nút tải Excel theo bộ lọc.
- [ ] Có trạng thái rỗng và lỗi theo mục 8.
- [ ] Thao tác xóa / hủy có xác nhận + phản hồi theo mục 9.
- [ ] Có mục "Cách tính" cuối trang, khớp nội dung (i).
- [ ] Kiểm quyền bằng `canAccess` (mục 10).
- [ ] Số / ngày định dạng bằng hàm dùng chung (mục 7).
- [ ] Mở thử ở bề rộng 375px: không cuộn ngang, ô nhập chữ ≥ 16px, nút ≥ 44px (mục 2b).
- [ ] Tăng version + CHANGELOG.

---

## 1. Header trang
- **PHẢI** dùng component **`PageHead`** (`app/components/PageHead.js`, props `eyebrow`, `title`, `sub`, `asOf`), render ra khối `nv-head` theo thứ tự:
  1. **eyebrow**: `Khu vực · Tên tab`. Ví dụ "Linehaul · Chi phí vận tải".
  2. **h1**: tên trang, viết thường (không VIẾT HOA toàn bộ).
  3. **subtitle**: khoảng ngày đang xem · phạm vi dữ liệu · **"Dữ liệu nguồn đến dd/mm hh:mm"**, lấy từ `ops.etl_watermark`.
- Header nằm **trên** `stickytop`. Chỉ thanh tab và thanh lọc được dính khi cuộn; h1 không dính.
- Dữ liệu trễ hơn lịch ETL thì hiện `notice` vàng ngay dưới header: "Dữ liệu đang trễ, cập nhật gần nhất …". Mẫu: `linehaul/van-tai/page.js`.
- Không dùng `header.top`, `ov-head` hay `<h1 style=…>` cho trang mới. Ngoại lệ duy nhất: Tổng quan giữ header đen `ov-head` cho chế độ TV.
- Trang có nhiều tab dùng chung header thì đặt header ở `layout.js`. Không chép cùng một khối header vào từng tab.

## 2. Bố cục, tab và layout
- Mỗi khu vực có **`layout.js`** chứa khung (`vx-shell` / `wrap`) và component tab (`LinehaulTabs`, `VptxTabs`, `AnnbTabs`, …). Trang con không tự bọc lại khung.
- Tab **PHẢI** là component `*Tabs` dùng class `tabs tabs-pill`. Tab không có quyền thì ẩn hẳn, không hiện tab rồi báo lỗi.
- Hạng mục trong trang đánh **A, B, C…** theo thứ tự xuất hiện, tự đếm theo mục đang hiện. Cụm thẻ đầu trang là mục "Chỉ số chính".
- Thứ tự một trang số liệu: Header → Tab → Bộ lọc → Chỉ số chính → Biểu đồ → Bảng → **Cách tính**.
- Báo cáo nhiều kho: 3 kho trên một hàng khi đủ rộng, tự xuống dòng khi hẹp.

## 2b. Điện thoại (≤ 760px)
- **Khung chung** (`components/MobileNav.js`, từ 1.136.0): thanh trên 56px + thanh điều hướng dưới (`--mnav-h`). Phần tử cố định ở đáy trang phải đặt `bottom: var(--mnav-h)` để không bị thanh dưới che. Tấm trượt dùng class `msheet` / `msheet-scrim`.
- **Chữ trong ô nhập ≥ 16px** (iOS tự phóng to trang khi chạm ô < 16px). Đã đặt sẵn trong `globals.css`; không đặt `font-size` nhỏ hơn cho ô nhập.
- **Vùng chạm ≥ 44px**: ô nhập, ô chọn nhiều, nút trong thanh lọc, nút hộp thoại.
- **Không tràn ngang**: không đặt `minWidth` cố định cho ô nhập trong thanh lọc (luật mobile tự bỏ). Bảng rộng cuộn trong khung `vt-wrap`, không làm cả trang cuộn ngang.
- Form 2 cột (nhãn | ô) xuống 1 cột dưới 720px (`bb-row`). Hộp thoại hiện dạng tấm trượt từ dưới lên, nút rộng hết màn.
- Kiểm tra trước MR: mở ở bề rộng 375px (DevTools / Browser pane preset Mobile), không có thanh cuộn ngang, bấm được mọi nút bằng ngón tay.

## 3. Bộ lọc
- **PHẢI** dùng `FilterBar`:
  - Hàng chính chứa `DateRange` và ô tìm.
  - Các lọc còn lại nằm trong "⚙ Bộ lọc (n)". Lọc đang bật hiện thành chip, bấm vào chip là bỏ lọc đó.
- Nút: **"Xem"** (nút chính) và **"↺ Đặt lại"**. Không dùng các tên "Lọc", "Áp dụng" hay "Đặt lại bộ lọc".
- Mọi lọc nằm trên URL (`?from=&to=&kv=…`), để copy link là ra đúng màn hình đó.
- **Khoảng ngày mặc định: 7 ngày, đến hết hôm qua (N-1).** Trang theo dõi realtime (tồn kho, chờ ký) được tính cả hôm nay, và phải ghi rõ trong subtitle.
  - Trang cần khoảng khác (30 hay 180 ngày cho bảo trì, đội xe) truyền prop `resetTitle` cho `FilterBar`, để tooltip nút Đặt lại nói đúng khoảng.
- Ô tìm: `type="search"`, placeholder liệt kê đúng những gì tìm được, mã viết đúng dạng. Ví dụ "Tên, MSNV, biển số, HS-0001".
- MultiSelect nhiều giá trị: chip ghi gọn kiểu "Khu vực (3)", rê chuột hiện danh sách.

## 4. Scorecard / thẻ số liệu
- **PHẢI** dùng `Scorecards` với `items[{key,label,info,value,prev,week,series,fmt,unit,mode,better}]`. Chỉ dùng `sc-l` + `InfoTip` khi thẻ thật sự không phải dạng số theo thời gian.
- **Mốc so sánh:**
  - Theo ngày: so ngày **N** (ngày cuối khoảng) với **N-1** và **cùng thứ tuần trước**.
  - Theo tuần / tháng: so kỳ cuối với **kỳ trước** và **2 kỳ trước**.
  - Không dùng mốc "kỳ liền trước cùng độ dài".
- Có sparkline. Viền đổi màu khi cả hai mốc so sánh cùng tốt hoặc cùng xấu.
- Chỉ đánh giá tốt / xấu khi chỉ số có hướng rõ (`better: 'up' | 'down'`). Chỉ số khối lượng chỉ hiển thị.
- **Mọi thẻ PHẢI có nút (i)** ghi logic tính:
  - đo cái gì;
  - tử số ÷ mẫu số, kèm điều kiện lọc thật sự dùng trong SQL;
  - hướng tốt / xấu.
  - Không viết định nghĩa suy đoán. Thẻ không có (i) thì chưa được merge.
  - (i) làm bằng `InfoTip` (portal, tự lật khi sát mép, `Esc` để đóng).

## 5. Biểu đồ
- **Một component duy nhất: `ComboChart` trong `components/Charts.js`.** `components/ComboChart.js` (default export) là bản cũ: không dùng cho trang mới, trang cũ chuyển dần.
- Khung **cố định kích thước**, không có thanh kéo ngang. Chọn nhiều ngày thì cột tự co, nhãn trục tự thưa (khoảng 36px mỗi nhãn).
- Biểu đồ vẽ **tăng dần từ trái sang phải** (khác bảng, xem mục 6).
- Popup hover:
  - `position: fixed` qua portal, `pointer-events: none`.
  - Tự lật khi sát mép, luôn cách mép màn hình ≥ 8px.
  - Hiện giá trị thật và so với target: ▼ xanh = tốt, ▲ đỏ = xấu.
- Chú giải bấm được để ẩn / hiện từng chuỗi; trục tự co theo chuỗi đang hiện.
- Chuỗi lệch quá xa thì dùng thang **tập trung**: điểm vượt thang kẹp ở đỉnh, kèm ▲ và số thật, có nút xem đủ thang.
- **Đỏ khi vượt target.** Đối tượng chưa có target thì không chấm đạt / chưa đạt.

## 6. Bảng
- Cột theo ngày / tuần / tháng: **kỳ gần nhất ở trái nhất**. Thứ Hai tô **xanh dương**, Chủ Nhật tô **cam**.
- **Ngày đặc biệt:** vạch màu + nhãn ở đầu cột, tô mờ cả cột.
  - EVENT (hồng): ngày = tháng và 2 ngày kế sau.
  - Mini event 15 (tím), mini event 25 (xanh ngọc).
- **Bảng tổng hợp nhiều nhóm:**
  - Dòng Level 1 là nhóm, có nút ▸/▾ mở cấp dưới; có nút "Mở hết / Thu hết".
  - Có cột **Total** cho cả kỳ và dòng **Tổng**.
  - Số người ở dòng Tổng đếm **unique**, không cộng dồn.
- **Bảng chi tiết (đơn / chuyến / biên bản / hồ sơ):**
  - Dùng `TableTools`: lọc mã đơn, mã chuyến, mã kiện, kho đích…
  - Phân trang **25 / 50 dòng**, chọn được.
  - Pager **"‹ Trước · Trang x/y · Sau ›"**, chỉ hiện khi có > 1 trang.
  - Nút **"Tải Excel (đủ N dòng)"** xuất đúng theo bộ lọc đang chọn.
- Header bảng dính (`sticky`) khi bảng dài hơn màn hình.
- Số canh phải, chữ canh trái. Đơn vị ghi ở tiêu đề cột, không lặp lại trong từng ô.

## 7. Định dạng số, ngày, giờ
- **PHẢI** import hàm dùng chung từ `lib/fmt.js`, không tự khai báo `nf` / `fmtD` trong trang.
  - `nf(x, d=0)`: định dạng `vi-VN` (1.234,5). null hoặc NaN hiện **"—"**, không để ô trống.
  - `pct(a, b)`: trả `null` khi mẫu số bằng 0, hiển thị "—".
  - `fmtD('2026-11-27')` → `27/11/2026`; `fmtDM` → `27/11`.
  - `fmtT` → `27/11 14:05`, theo giờ VN (`Asia/Ho_Chi_Minh`), 24h.
- Tiền: đơn vị **đ** (hoặc **tr đ** khi số lớn), ghi rõ ở tiêu đề cột hoặc thẻ.
- Tỷ lệ: 1 số lẻ kèm `%`. Chênh lệch giữa 2 tỷ lệ ghi bằng **điểm %** (`đ%`).

## 8. Trạng thái: đang tải, rỗng, lỗi, cũ
- **Đang tải:** khu vực có query nặng **NÊN** có `loading.js` riêng, dùng skeleton hoặc `LoadingArt`. Thanh `NavProgress` đã có sẵn toàn trang.
- **Rỗng:** dùng card `Chưa có dữ liệu`, kèm 1 câu hướng dẫn và nút / link khôi phục.
  - Ví dụ: "Không có chuyến nào khớp bộ lọc. Hãy đổi khoảng ngày hoặc [Xóa bộ lọc]".
  - Không để dòng trơn "Không có dữ liệu.".
- **Lỗi nguồn:** bọc query bằng try/catch, hiện card "Dữ liệu chưa sẵn sàng" kèm lý do ngắn. Không để vỡ cả trang ra `error.js`.
- **Tự làm mới:** danh sách có trạng thái đổi từ xa (chờ ký, tồn kho) dùng `LiveRefresh`. Mặc định 30 giây, dừng khi tab bị ẩn. Trang báo cáo không tự làm mới.

## 9. Hành vi thao tác (behavior)
- **Phản hồi sau thao tác:**
  - Hiện thông báo **inline** ngay cạnh nút, theo dạng `msg ok` / `msg err` với `{ ok, t }`, rồi gọi `router.refresh()`.
  - **Không dùng `alert()`**, không dùng `location.reload()`.
  - Thao tác thành công cũng phải báo, ví dụ "Đã khôi phục HS-0003". Không để dòng tự biến mất mà không báo gì.
- **Hộp thoại:** **không dùng `window.prompt`**. Cần nhập lý do, đổi tên hay gõ mã xác nhận thì dùng `useDialog()` (`app/components/Dialog.js`; `input.min` cho lý do bắt buộc, `input.match` cho gõ lại mã), có ô nhập + kiểm tra hợp lệ + nút **"Hủy"** / nút hành động.
- **Mọi thao tác phá hủy** (xóa, hủy, thu hồi link, xóa vĩnh viễn) **PHẢI** xác nhận:
  - Xóa mềm (vào Thùng rác): modal có **lý do bắt buộc** (≥ 3 ký tự, tối đa 300). Mẫu: luồng xóa hồ sơ tài xế (`VptxHoSo`).
  - Xóa vĩnh viễn: modal bắt **gõ lại mã** (VP-xxxx / HS-xxxx / AN-xxxx).
  - Khôi phục từ Thùng rác: không cần xác nhận, nhưng phải báo thành công.
- **Nút đang chạy:** disable và đổi nhãn "Đang lưu…" / "Đang gửi…" để chống bấm 2 lần.
- **Thùng rác (mọi luồng):**
  - Cột: Mã · Đối tượng · Ngày xóa · Người xóa · **Lý do xóa** · Thao tác.
  - Có tiêu đề đếm số mục.
  - Dùng chung một component, không chép riêng cho từng luồng.
- **Lưu vết:** mọi thao tác ghi log, xem được ở cuối trang chi tiết. Admin có thêm trang Nhật ký tổng.

## 10. Quyền
- **PHẢI** kiểm bằng `getSession()` + `canAccess(s, '<khóa>')` ở server, trên cả page lẫn API. Không so `s.role === 'admin'` rải rác.
- Không có quyền thì ẩn tab hoặc nút. Vào thẳng URL thì hiện card "Bạn chưa có quyền xem trang này", không vỡ trang.
- Dữ liệu nhạy cảm (lương, chi phí cá nhân) có khóa quyền riêng, khai báo trong `lib/navtree.js`.
- Quyền mới cho một tab / chức năng: thêm vào `PERM_EXTRA` (`lib/workspaces.js`), kiểm bằng `canAccess(s, '<khóa>')`; admin cấp ở **Quản trị › Phân quyền** (có hiệu lực trong 1 phút).

## 11. Biểu mẫu và luồng biên bản (kho / tài xế / ANNB)
- Ô nhập dùng kiểu chung trong `globals.css` (cao 38px, bo 9px, viền hover/focus, `color-scheme` theo theme). **Không** tự đặt `padding/border/background` cho ô nhập trong trang; ngày giờ dùng `<input type="date|datetime-local">` gốc.
- Ô bắt buộc có dấu **`*`** ở nhãn. Nút gửi chỉ bật khi đã điền đủ ô bắt buộc. Lỗi hiện inline, trỏ đúng ô.
- Mọi ô chữ có `maxLength`. Mô tả hoặc lý do mặc định 300 ký tự.
- Nút phụ ghi **"Hủy"**, không dùng "Thôi" hay "Đóng" cho hành động hủy.
- **Nhãn trạng thái** dùng bộ `[nhãn, class]` trong `lib/*`, theo đúng quy ước màu:
  - `warn` (vàng) = đang chờ: chờ ký, chờ duyệt, chờ quyết định.
  - `ok` (xanh) = hoàn tất.
  - `bad` (đỏ) = kết quả xấu: từ chối, nghỉ việc.
  - `muted` (xám) = đã hủy hoặc đã xóa.
  - Nhãn ngắn ≤ 3 từ, ví dụ "Chờ duyệt". Không dùng câu dài như "Nhân viên đã nộp, chờ duyệt".
- **Link ký:**
  - Nhãn nút "Tạo link ký" / "Lấy lại link ký". Lấy lại thì xác nhận trước, vì link cũ bị thu hồi.
  - Thời hạn hiển thị **lấy từ hằng số TTL trong `lib`**, không gõ tay (kho, tài xế 24 giờ; ANNB 1 giờ).
  - Có nút sao chép và nút "Mở để ký trên máy này".
- **Trang ký công khai** (`/ky`, `/ky-tx`, `/ky-annb`) theo mẫu `ky/[token]`:
  - eyebrow "GHN · Đơn vị · Mã"; h1;
  - bảng tóm tắt `ky-dl`;
  - nút "Gửi xác nhận"; thẻ lỗi chung.

## 12. Nợ đồng nhất (trang cũ cần sửa dần)
| Hạng mục | Trang / file đang lệch |
|---|---|
| Header khác chuẩn | ~~ops, van-tai/[tab], bt-kho, ha-tang, admin/data~~ đã chuyển `PageHead` ở 1.120.3; ops dùng chung khung `Shell` ở 1.123.2 |
| Tab tự viết | ~~ops, vat-tu~~ dùng `PillTabs` (tab theo query) ở 1.123.0 |
| Không có layout.js | ~~lap-bien-ban~~ có layout.js + `BbTabsAuto` ở 1.123.1 (tab nằm cùng khối dính với bộ lọc nên vẫn đặt trong trang) |
| Form lọc tự viết, không có FilterBar | ~~đã chuyển ở 1.121.0~~ (Linehaul, BTBD, Đội xe, ops, ANNB). Bảng chi tiết (#don-tre, rớt LC chi tiết) vẫn form riêng, chấp nhận |
| Thiếu nút Đặt lại | ~~tong-quan, van-tai/tong-quan~~ đã thêm ở 1.123.0 |
| Thẻ tự dựng / thiếu (i) | ~~tong-quan~~ đã có (i) từng chỉ số ở 1.121.0; SupKpi là bảng pivot (không phải thẻ). Linehaul dùng mốc "kỳ trước cùng độ dài" |
| Thiếu Cách tính | ~~ops (tự lấy từ (i) của thẻ), kiem-tra-xe, van-tai/tong-quan~~ đã có ở 1.123.0; van-tai/[tab] còn là trang "Đang xây dựng" |
| Thiếu tải Excel bảng chi tiết | ~~không còn~~: 4 trang đều đã có `TableTools` ở mọi bảng |
| `alert()` / `prompt()` / `reload()` | ~~đã bỏ hết ở 1.121.0~~, dùng `useDialog` (`components/Dialog.js`) |
| Xóa không lý do | ~~đã bắt buộc lý do ở 1.121.0~~ (migration 104) |
| Nhãn trạng thái không màu / dài | ~~đã thống nhất ở 1.121.0~~ (`TT` trong lib/bienban, vptx, annb) |
| Thời hạn link ký sai chữ | ~~BbSignLink ghi 72 giờ, thực tế 24 giờ~~ đã sửa ở 1.120.1 |
| Hai ComboChart | ~~không phải nợ~~: `Charts.ComboChart` chỉ re-export `components/ComboChart.js`, là 1 component |
| `nf` / `fmtD` chép ~50 chỗ | ~~68 bản giống hệt~~ đã gom ở 1.120.2; 1.123.2 gom thêm 14 file; ~20 bản còn lại là biến thể có chủ đích (ô ma trận trả `''`, trục chart không null-check, chuỗi % sẵn), không gom |
| Quyền so `role` trực tiếp | ~~ops (tab Sup/Giải trình), tong-quan~~ chuyển sang quyền lẻ ở 1.122.0; trang Quản trị giữ `role === 'admin'` (đúng nghĩa) |
| ANNB danh sách không tự làm mới | ~~đã thêm LiveRefresh 30s ở 1.122.0~~ |

## 13. Quy trình
- Mỗi MR **tăng số phiên bản** ở `package.json` và thêm một mục vào `CHANGELOG.md`; đối chiếu bằng mã ở chân sidebar.
- Chỉ commit / push khi được yêu cầu; commit kết thúc bằng dòng `Co-Authored-By`.
- Sửa nợ đồng nhất: mỗi MR một chủ đề (ví dụ "gom nf / fmtD", "bỏ alert / prompt"), không trộn với tính năng mới.
