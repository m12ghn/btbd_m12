import type { ReactNode } from 'react';

/** Trạng thái rỗng / lỗi (§8) */
export default function EmptyState({ title = 'Chưa có dữ liệu', children, tone }: { title?: string; children?: ReactNode; tone?: 'err' }) {
  return (
    <div className={'card empty' + (tone === 'err' ? ' empty-err' : '')}>
      <b>{title}</b>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

export function NoAccess() {
  return <EmptyState title="Bạn chưa có quyền xem trang này">Liên hệ quản lý để được cấp quyền.</EmptyState>;
}
