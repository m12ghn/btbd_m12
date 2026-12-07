import { useAuth } from '../auth/AuthProvider';

const ROLE_LABEL: Record<string, string> = { staff: 'Nhân viên', lead: 'Trưởng ca', manager: 'Quản lý', dev: 'Dev' };

export default function ProfilePage() {
  const { profile, session } = useAuth();
  return (
    <div className="card">
      <h2>Trang cá nhân</h2>
      {profile?.avatar_url && <img className="avatar" src={profile.avatar_url} alt="" />}
      <p><b>Họ tên:</b> {profile?.full_name || '—'}</p>
      <p><b>Email:</b> {session?.user.email}</p>
      <p><b>Vai trò:</b> {profile ? ROLE_LABEL[profile.role] : 'Chưa có hồ sơ (chạy migration-001)'}</p>
    </div>
  );
}
