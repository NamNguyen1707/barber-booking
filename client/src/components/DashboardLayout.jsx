import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { homeRouteFor } from '../utils/adminHelpers';
import { getInitials, vnToday } from '../utils/format';
import './Dashboard.css';

const NAV_ITEMS = [
  {
    to: '/admin/overview',
    label: 'Tổng quan',
    roles: ['QUANLY', 'ADMIN'],
  },
  {
    to: '/admin/appointments',
    label: 'Lịch hẹn',
    roles: ['QUANLY', 'ADMIN'],
    showPendingBadge: true,
  },
  {
    to: '/staff/appointments',
    label: 'Lịch hẹn của tôi',
    roles: ['THOCAT'],
    showPendingBadge: true,
  },
  {
    to: '/admin/invoices',
    label: 'Hóa đơn',
    roles: ['QUANLY', 'ADMIN'],
  },
  {
    to: '/admin/services',
    label: 'Dịch vụ',
    roles: ['QUANLY', 'ADMIN'],
  },
  {
    to: '/admin/barbers',
    label: 'Thợ cắt tóc',
    roles: ['QUANLY', 'ADMIN'],
  },
];

export default function DashboardLayout({
  allowedRoles = ['QUANLY', 'ADMIN'],
  pendingDepositCount: externalPendingCount,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedPendingCount, setFetchedPendingCount] = useState(0);

  const isAuthorized = Boolean(user && allowedRoles.includes(user.role));

  const userRole = user?.role;

  const fetchPendingCount = useCallback(() => {
    if (!isAuthorized) return;
    const isStaff = userRole === 'THOCAT';
    const params = isStaff
      ? { date: vnToday() }
      : { date: 'all', status: 'ChoXacNhan' };

    api
      .get('/staff/bookings', { params })
      .then((res) => {
        if (!Array.isArray(res.data)) return;
        const count = isStaff
          ? res.data.filter(
              (b) => b.TrangThaiLH !== 'HoanThanh' && b.TrangThaiLH !== 'DaHuy'
            ).length
          : res.data.length;
        setFetchedPendingCount(count);
      })
      .catch(() => {
        // Bỏ qua lỗi badge nền để không làm gián đoạn giao diện
      });
  }, [isAuthorized, userRole]);

  useEffect(() => {
    if (externalPendingCount !== undefined) return undefined;
    fetchPendingCount();
    return undefined;
  }, [externalPendingCount, fetchPendingCount]);

  const visibleNavItems = useMemo(
    () => (user ? NAV_ITEMS.filter((item) => item.roles.includes(user.role)) : []),
    [user]
  );

  // Bảo vệ route theo AuthContext
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={homeRouteFor(user)} replace />;
  }

  const pendingBadge =
    externalPendingCount !== undefined ? externalPendingCount : fetchedPendingCount;
  const roleSubtitle =
    user.role === 'THOCAT' ? 'Khu vực thợ cắt' : 'Khu vực quản lý';
  const accountSub =
    user.soDienThoai || (user.role === 'THOCAT' ? 'Thợ cắt tóc' : 'Quản lý tiệm');

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const renderedChildren =
    typeof children === 'function'
      ? children({ refreshPendingCount: fetchPendingCount })
      : children;

  return (
    <div className="db-shell">
      <div className="db-mobile-bar">
        <span className="db-brand-title">GENT CUT</span>
        <button
          type="button"
          className="db-mobile-menu-btn"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Mở menu quản lý"
        >
          {mobileOpen ? '✕' : '☰ Menu'}
        </button>
      </div>

      <div
        className={`db-sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`db-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="db-sidebar-top">
          <div className="db-brand">
            <Link
              to={homeRouteFor(user)}
              className="db-brand-link"
              onClick={() => setMobileOpen(false)}
            >
              <h2 className="db-brand-title">GENT CUT</h2>
              <p className="db-brand-sub">{roleSubtitle}</p>
            </Link>
          </div>

          <nav className="db-nav" aria-label="Menu quản lý">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `db-nav-link ${isActive ? 'active' : ''}`
                }
              >
                <span>{item.label}</span>
                {item.showPendingBadge && pendingBadge > 0 && (
                  <span className="db-nav-badge">{pendingBadge}</span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="db-sidebar-footer">
          <div className="db-user-wrap">
            <div className="db-user-avatar" aria-hidden="true">
              {getInitials(user.name)}
            </div>
            <div className="db-user-meta">
              <div className="db-user-name">{user.name}</div>
              <div className="db-user-sub">{accountSub}</div>
            </div>
          </div>

          <button type="button" onClick={handleLogout} className="db-logout-btn">
            Đăng xuất
          </button>
        </div>
      </aside>

      <main className="db-main">
        <div className="db-container">{renderedChildren}</div>
      </main>
    </div>
  );
}
