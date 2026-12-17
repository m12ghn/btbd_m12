import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import LoginPage from './auth/LoginPage';
import AppLayout from './layout/AppLayout';
import ProfilePage from './pages/ProfilePage';
import Placeholder from './pages/Placeholder';
import InventoryPage from './pages/inventory/InventoryPage';
import ChecklistPage from './pages/checklist/ChecklistPage';
import WorkReportPage from './pages/work/WorkReportPage';
import MediaRedirect from './pages/MediaRedirect';

export default function App() {
  const { session, profile, loading, error, signOut } = useAuth();
  if (loading) return <div className="center muted">Đang tải…</div>;
  if (!session) return <LoginPage />;
  if (!profile) return (
    <div className="login"><div className="card login-card">
      <h1>BTBD Kho M12</h1>
      <p className="error">{error ?? 'Chưa tải được hồ sơ.'}</p>
      <button className="btn primary block" onClick={() => location.assign('/')}>Thử lại</button>
      <button className="btn block" onClick={signOut}>Đăng xuất</button>
    </div></div>
  );
  return (
    <Routes>
      <Route path="/m" element={<MediaRedirect />} />
      <Route element={<AppLayout />}>
        <Route path="/ca-nhan" element={<ProfilePage />} />
        <Route path="/checklist" element={<ChecklistPage />} />
        <Route path="/bao-cao" element={<WorkReportPage />} />
        <Route path="/kho" element={<InventoryPage />} />
        <Route path="/nghiem-thu" element={<Navigate to="/bao-cao" replace />} />
        <Route path="/ke-hoach" element={<Placeholder title="Kế hoạch BTBD" desc="Lịch bảo trì theo thiết bị, giao việc, tiến độ." />} />
        <Route path="*" element={<Navigate to="/ca-nhan" replace />} />
      </Route>
    </Routes>
  );
}
