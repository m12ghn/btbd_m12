import { NavLink, Outlet } from 'react-router-dom';
import { TABS } from './tabs';
import { useAuth } from '../auth/AuthProvider';
import { canAccess } from '../lib/perm';
import { useTheme } from '../lib/theme';
import { autoSyncCatalog } from '../lib/catalogSync';
import { useEffect } from 'react';

export default function AppLayout() {
  const { profile, session, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const night = theme === 'dark';
  useEffect(() => { if (profile?.active) autoSyncCatalog(); }, [profile?.active]);
  return (
    <div className="app">
      <header className="topbar">
        <strong>BTBD Kho M12</strong>
        <span className="ver small muted">v{__APP_VERSION__}</span>
        <span className="muted small topbar-user">{profile?.full_name || session?.user.email}</span>
        <button className="icon-btn theme-btn" onClick={toggle} aria-label={night ? 'Chuyển sang giao diện ngày' : 'Chuyển sang giao diện đêm'}
          title={night ? 'Đang ở chế độ đêm — bấm để chuyển sang ngày' : 'Đang ở chế độ ngày — bấm để chuyển sang đêm'}>{night ? '☀️' : '🌙'}</button>
        <button className="link" onClick={signOut}>Đăng xuất</button>
      </header>
      <nav className="tabs tabs-pill">
        {TABS.filter((t) => canAccess(profile, t.perm)).map((t) => (
          <NavLink key={t.path} to={t.path} className={({ isActive }) => 'tab' + (isActive ? ' active' : '')}>
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
