import { useAuth } from '../auth/AuthProvider';
import PageHead from '../components/PageHead';
import { fmtD } from '../lib/fmt';
import { WAREHOUSES, label } from './work/constants';

const ROLE_LABEL: Record<string, string> = { staff: 'Nhân viên', lead: 'Trưởng ca', manager: 'Quản lý', dev: 'Dev' };

export default function ProfilePage() {
  const { profile, session } = useAuth();
  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Cá nhân" title="Trang cá nhân" sub="Thông tin tài khoản đang đăng nhập" />
      <div className="card profile">
        {profile?.avatar_url && <img className="avatar" src={profile.avatar_url} alt="" referrerPolicy="no-referrer" />}
        <dl className="kv">
          <dt>Họ tên</dt><dd>{profile?.full_name || '—'}</dd>
          <dt>Email</dt><dd>{session?.user.email}</dd>
          <dt>Vai trò</dt><dd>{profile ? ROLE_LABEL[profile.role] : 'Chưa có hồ sơ'}</dd>
          <dt>Kho</dt><dd>{profile?.warehouse ? label(WAREHOUSES, profile.warehouse) : '—'}</dd>
          <dt>Tham gia</dt><dd>{fmtD((profile as { created_at?: string } | null)?.created_at)}</dd>
        </dl>
      </div>
    </div>
  );
}
