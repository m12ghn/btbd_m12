import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import LoginPage from './auth/LoginPage';
import AppLayout from './layout/AppLayout';
import ProfilePage from './pages/ProfilePage';
import Placeholder from './pages/Placeholder';

export default function App() {
  const { session, loading } = useAuth();
  if (loading) return <div className="center muted">Đang tải…</div>;
  if (!session) return <LoginPage />;
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/ca-nhan" element={<ProfilePage />} />
        <Route path="/checklist" element={<Placeholder title="Checklist đầu ca" desc="Kiểm tra đầu ca theo mẫu, đạt/không đạt kèm ảnh." />} />
        <Route path="/bao-cao" element={<Placeholder title="Báo cáo công việc" desc="Báo cáo cuối ca: việc đã làm, sự cố, ảnh." />} />
        <Route path="/kho" element={<Placeholder title="Xuất nhập kho" desc="Phiếu nhập/xuất vật tư, tồn kho." />} />
        <Route path="/nghiem-thu" element={<Placeholder title="Nghiệm thu" desc="Biên bản nghiệm thu, ảnh trước/sau, duyệt." />} />
        <Route path="/ke-hoach" element={<Placeholder title="Kế hoạch BTBD" desc="Lịch bảo trì theo thiết bị, giao việc, tiến độ." />} />
        <Route path="*" element={<Navigate to="/ca-nhan" replace />} />
      </Route>
    </Routes>
  );
}
