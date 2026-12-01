import { Link } from 'react-router-dom';
import './SiteChrome.css';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <Link to="/" className="site-footer-brand">
          GENT CUT
        </Link>

        <div className="site-footer-links">
          <span>Chính sách bảo mật</span>
          <span>·</span>
          <span>Điều khoản</span>
          <span>·</span>
          <span>Liên hệ</span>
        </div>

        <div className="site-footer-copy">© 2024 GENT CUT</div>
      </div>
    </footer>
  );
}
