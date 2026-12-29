import type { PermKey } from '../lib/perm';

export const TABS: { path: string; label: string; icon: string; perm: PermKey }[] = [
  { path: '/ca-nhan', label: 'Cá nhân', icon: '👤', perm: 'profile.view' },
  { path: '/checklist', label: 'Checklist ca', icon: '✅', perm: 'checklist.view' },
  { path: '/bao-cao', label: 'Báo cáo', icon: '📝', perm: 'work.view' },
  { path: '/kho', label: 'Quản lý kho Vật tư', icon: '📦', perm: 'inventory.view' },
  { path: '/ke-hoach', label: 'Kế hoạch BTBD', icon: '🗓️', perm: 'plan.view' },
];
