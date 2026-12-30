// Quyền theo khóa (UI-UX-RULES §10). Không so `role` rải rác trong trang.
import type { Profile } from '../auth/AuthProvider';

type Role = Profile['role'];
const ALL: Role[] = ['staff', 'lead', 'manager', 'dev'];

export const PERMS = {
  'profile.view': ALL,
  'checklist.view': ALL,
  'checklist.edit': ALL,
  'work.view': ALL,
  'work.create': ALL,
  'work.edit': ALL,
  'work.complete': ALL,
  'work.export': ALL,
  'inventory.view': ALL,
  'inventory.edit': ALL,
  'plan.view': ALL,
  'record.hide': ['dev'], // ẩn/hiện báo cáo, sự vụ, công việc (xóa tạm khỏi Google Sheet, Supabase vẫn giữ)
} satisfies Record<string, Role[]>;

export type PermKey = keyof typeof PERMS;

/** Sự vụ đã đăng: chỉ người đăng và email này được sửa (DB chặn ở migration-028). Công việc không giới hạn. */
const INCIDENT_EDITOR = 'huynq@ghn.vn';
export const canEditIssue = (p: Profile | null | undefined, r: { kind: string; created_by: string }) =>
  r.kind !== 'incident' || r.created_by === p?.id || p?.email.toLowerCase() === INCIDENT_EDITOR;

export const canAccess = (p: Profile | null | undefined, key: PermKey) =>
  !!p && p.active && (PERMS[key] as Role[]).includes(p.role);
