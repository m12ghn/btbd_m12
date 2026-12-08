/**
 * Apps Script gắn với Google Sheet "[M12] - BTBD NGHIỆM THU" — nhận phiếu Nghiệm thu từ app BTBD (api/acceptance-sync.js)
 * và ghi vào tab "report". Phiếu đã có (trùng ID ở cột N) thì ghi đè, không thêm dòng mới.
 *
 * Cài đặt (làm 1 lần, bằng tài khoản có quyền sửa sheet):
 *  1. Mở sheet → Tiện ích mở rộng → Apps Script → dán toàn bộ file này → Lưu.
 *  2. Cài đặt dự án (⚙) → Thuộc tính tập lệnh → thêm SECRET = <chuỗi ngẫu nhiên tự đặt>.
 *  3. Triển khai → Tùy chọn triển khai mới → Loại: Ứng dụng web; Thực thi với tư cách: Tôi; Ai có quyền truy cập: Bất kỳ ai → Triển khai.
 *  4. Vercel → btbd-m12 → Settings → Environment Variables:
 *       ACCEPTANCE_SCRIPT_URL    = URL ứng dụng web (…/exec)
 *       ACCEPTANCE_SCRIPT_SECRET = đúng chuỗi SECRET ở bước 2
 *     rồi Redeploy.
 */
const SHEET = 'report';
const HEADER = [
  'Timestamp', 'Mã phiếu (app)', 'Voting code/Mã số phiếu', 'Equipment code/Mã số thiết bị', 'Machine/Máy móc thiết bị',
  'Maintennance Staff/Nhân viên bảo trì', 'Cause/Nguyên nhân', 'Remedies/Biện pháp khắc phục',
  'Implementation day/Ngày thực hiện', 'Begin/Thời gian bắt đầu', 'Finish day/Ngày hoàn thành', 'End/Thời gian kết thúc',
  'Người nhập (email)', 'ID',
];

function doPost(e) {
  const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const body = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return out({ ok: false, error: 'sai mã bí mật' });
    const row = body.row;
    if (!Array.isArray(row) || row.length !== HEADER.length) return out({ ok: false, error: 'dữ liệu sai số cột' });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
      if (sh.getLastRow() === 0) {
        sh.appendRow(HEADER);
        sh.getRange(1, 1, 1, HEADER.length).setFontWeight('bold');
        sh.setFrozenRows(1);
      }
      // Giữ dạng chữ cho ngày/giờ/mã, tránh Sheets tự đổi kiểu
      const vals = row.map((v) => (v === null || v === undefined ? '' : String(v)));
      const last = sh.getLastRow();
      const ids = last > 1 ? sh.getRange(2, HEADER.length, last - 1, 1).getValues().map((r) => String(r[0])) : [];
      const at = ids.indexOf(String(body.id));
      const r = at >= 0 ? at + 2 : last + 1;
      const range = sh.getRange(r, 1, 1, HEADER.length);
      range.setNumberFormat('@');
      range.setValues([vals]);
    } finally {
      lock.releaseLock();
    }
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}
