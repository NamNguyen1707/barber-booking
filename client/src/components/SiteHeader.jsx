import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './SiteChrome.css';

export default function SiteHeader() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const goSection = (id) => {
    setMobileOpen(false);
    if (pathname === '/') {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    navigate(`/#${id}`);
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="site-logo" onClick={() => setMobileOpen(false)}>
          GENT CUT
        </Link>

        <nav className="site-nav" aria-label="Điều hướng chính">
          <Link
            to="/"
            className={`site-nav-link ${pathname === '/' ? 'active' : ''}`}
          >
            TRANG CHỦ
          </Link>
          <button
            type="button"
            onClick={() => goSection('services')}
            className="site-nav-link"
          >
            DỊCH VỤ
          </button>
          <button
            type="button"
            onClick={() => goSection('barbers')}
            className="site-nav-link"
          >
            ĐỘI NGŨ
          </button>
          <Link
            to="/booking"
            className={`site-nav-link ${pathname === '/booking' ? 'active' : ''}`}
          >
            ĐẶT LỊCH
          </Link>
          {user?.role === 'KHACHHANG' && (
            <Link
              to="/my-bookings"
              className={`site-nav-link ${pathname === '/my-bookings' ? 'active' : ''}`}
            >
              LỊCH HẸN CỦA TÔI
            </Link>
          )}
        </nav>

        <div className="site-header-actions">
          {user ? (
            <div className="site-user-info">
              <span className="site-user-name">{user.name}</span>
              <button type="button" onClick={logout} className="site-text-btn">
                Đăng xuất
              </button>
            </div>
          ) : (
            <Link to="/login" className="site-auth-link">
              ĐĂNG NHẬP
            </Link>
          )}
          <Link to="/booking" className="site-cta-btn">
            ĐẶT LỊCH NGAY
          </Link>

          <button
            type="button"
            className="site-mobile-toggle"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Mở menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="site-mobile-menu">
          <Link
            to="/"
            className={`site-mobile-link ${pathname === '/' ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            TRANG CHỦ
          </Link>
          <button
            type="button"
            onClick={() => goSection('services')}
            className="site-mobile-link"
          >
            DỊCH VỤ
          </button>
          <button
            type="button"
            onClick={() => goSection('barbers')}
            className="site-mobile-link"
          >
            ĐỘI NGŨ
          </button>
          <Link
            to="/booking"
            className={`site-mobile-link ${pathname === '/booking' ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            ĐẶT LỊCH
          </Link>
          {user?.role === 'KHACHHANG' && (
            <Link
              to="/my-bookings"
              className={`site-mobile-link ${pathname === '/my-bookings' ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              LỊCH HẸN CỦA TÔI
            </Link>
          )}
          <div className="site-mobile-auth">
            {user ? (
              <>
                <span className="site-user-name">{user.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="site-text-btn"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="site-mobile-link"
                onClick={() => setMobileOpen(false)}
              >
                ĐĂNG NHẬP / ĐĂNG KÝ
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
