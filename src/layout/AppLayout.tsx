import { NavLink, Outlet } from 'react-router-dom';
import { TABS } from './tabs';
import { useAuth } from '../auth/AuthProvider';

export default function AppLayout() {
  const { profile, session, signOut } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <strong>BTBD Kho M12</strong>
        <span className="muted small">{profile?.full_name || session?.user.email}</span>
        <button className="link" onClick={signOut}>Đăng xuất</button>
      </header>
      <nav className="tabs">
        {TABS.map((t) => (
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
