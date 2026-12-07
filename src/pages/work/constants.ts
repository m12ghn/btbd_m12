export const TASK_TYPES = [
  { value: 'su_co_mmtb', label: 'Thời gian khắc phục sự cố Máy móc thiết bị' },
  { value: 'su_co_van_hanh', label: 'Thời gian khắc phục sự cố vận hành' },
  { value: 'su_co_he_thong', label: 'Thời gian khắc phục sự cố do hệ thống (IT, Tech)' },
  { value: 'bao_duong_dinh_ky', label: 'Thời gian bảo dưỡng định kỳ' },
  { value: 'phu_tro_lap_moi', label: 'Thời gian thực hiện công việc phụ trợ, lắp mới' },
  { value: 'truc_ca', label: 'Thời gian trực ca sản xuất' },
] as const;

export const WAREHOUSES = [
  { value: 'HCM20', label: 'HCM20' },
  { value: 'SONG_THAN', label: 'Sóng Thần' },
  { value: 'TAN_KIM', label: 'Tân Kim' },
] as const;

export const FIELD_LABEL: Record<string, string> = {
  task_type: 'Loại hình', started_at: 'Bắt đầu', warehouse: 'Kho', asset_code: 'Mã MMTB',
  error_code: 'Mã lỗi', content: 'Nội dung', cause_action: 'Nguyên nhân & biện pháp',
  media: 'Ảnh/video', status: 'Trạng thái',
};

export const label = (list: readonly { value: string; label: string }[], v?: string | null) =>
  list.find((x) => x.value === v)?.label ?? v ?? '';

export type MediaItem = { path: string; type: 'image' | 'video'; name: string };

export type WorkReport = {
  id: string;
  code: number;
  task_type: string;
  started_at: string;
  warehouse: string;
  asset_code: string | null;
  error_code: string | null;
  content: string;
  cause_action: string;
  media: MediaItem[];
  status: 'doing' | 'done';
  created_by: string;
  created_at: string;
  completed_at: string | null;
  completed_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
};

export const MAX_FILES = 10;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

// ISO -> giá trị cho <input type="datetime-local"> theo giờ máy
export const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
