export const REPORT_GROUPS = [
  { value: 'su_co', label: 'Báo cáo sự cố' },
  { value: 'cong_viec', label: 'Báo cáo công việc' },
] as const;

export const TASK_TYPES = [
  { value: 'su_co_mmtb', group: 'su_co', label: 'Báo cáo khắc phục sự cố Máy móc thiết bị' },
  { value: 'su_co_van_hanh', group: 'su_co', label: 'Báo cáo khắc phục sự cố vận hành' },
  { value: 'su_co_he_thong', group: 'su_co', label: 'Báo cáo khắc phục sự cố do hệ thống (IT, Tech)' },
  { value: 'bao_duong_dinh_ky', group: 'cong_viec', label: 'Báo cáo BTBD (bảo dưỡng định kỳ)' },
  { value: 'phu_tro_lap_moi', group: 'cong_viec', label: 'Báo cáo công việc phụ trợ, lắp mới' },
  { value: 'truc_ca', group: 'cong_viec', label: 'Báo cáo trực ca sản xuất' },
  { value: 'cai_tien', group: 'cong_viec', label: 'Báo cáo cải tiến' },
] as const;

/** Loại tách riêng Nguyên nhân / Biện pháp thực hiện / Biện pháp khắc phục (sự cố và cải tiến) */
export const CAI_TIEN_TYPE = 'cai_tien';
export const hasSplitFields = (t: string) => t.startsWith('su_co') || t === CAI_TIEN_TYPE;

/** Loại dùng form Nghiệm thu (và đẩy sang Google Sheet nghiệm thu) */
export const BTBD_TYPE = 'bao_duong_dinh_ky';

export const WAREHOUSES = [
  { value: 'HCM20', label: 'HCM20' },
  { value: 'SONG_THAN', label: 'Sóng Thần' },
  { value: 'TAN_KIM', label: 'Tân Kim' },
] as const;

export const FIELD_LABEL: Record<string, string> = {
  task_type: 'Loại hình', voting_code: 'Mã số phiếu', machine: 'Máy móc thiết bị', staff_name: 'Nhân viên bảo trì', started_at: 'Bắt đầu', ended_at: 'Kết thúc', warehouse: 'Kho', asset_code: 'Mã MMTB',
  error_code: 'Mã lỗi', content: 'Nội dung', cause_action: 'Nguyên nhân & biện pháp', cause: 'Nguyên nhân', measure: 'Biện pháp thực hiện', remedy: 'Biện pháp khắc phục',
  media: 'Ảnh/video', status: 'Trạng thái',
};

export const label = (list: readonly { value: string; label: string }[], v?: string | null) =>
  list.find((x) => x.value === v)?.label ?? v ?? '';

export type MediaItem = { path: string; type: 'image' | 'video'; name: string };

export type WorkReport = {
  id: string;
  hidden_at: string | null;
  code: number;
  task_type: string;
  started_at: string;
  ended_at: string | null;
  warehouse: string;
  asset_code: string | null;
  error_code: string | null;
  content: string;
  cause_action: string;
  cause: string | null;
  measure: string | null;
  remedy: string | null;
  media: MediaItem[];
  status: 'doing' | 'done';
  voting_code: string | null;
  machine: string | null;
  staff_name: string | null;
  sheet_synced_at: string | null;
  sheet_error: string | null;
  created_by: string;
  created_at: string;
  completed_at: string | null;
  completed_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
};

/** Google Sheet tổng hợp Báo cáo công việc (tab Week = Bảng tổng hợp năm). ID không phải bí mật; quyền xem do Google quyết định. */
export const SUMMARY_SHEET_ID = '1iSEjbjB_8xRmK4RVrXA5HB6VOh1GjTcX170rjL1ZU0Y';
export const SUMMARY_SHEET_GID = '1584973047';
export const SUMMARY_SHEET_URL = `https://docs.google.com/spreadsheets/d/${SUMMARY_SHEET_ID}/edit?gid=${SUMMARY_SHEET_GID}`;
export const SUMMARY_SHEET_EMBED = `https://docs.google.com/spreadsheets/d/${SUMMARY_SHEET_ID}/edit?rm=minimal&gid=${SUMMARY_SHEET_GID}`;

export const MAX_FILES = 10;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const STATUS: Record<string, [string, string]> = {
  doing: ['Đang làm', 'warn'],
  done: ['Hoàn tất', 'ok'],
};

// Giới hạn ký tự (§11). Nội dung/nguyên nhân cho 1000 ký tự vì báo cáo kỹ thuật thường dài hơn 300.
export const MAX = { code: 50, name: 200, text: 2000 };
