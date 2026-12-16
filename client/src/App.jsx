import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { homeRouteFor } from './utils/adminHelpers';
import Home from './pages/Home';
import Booking from './pages/Booking';
import Checkout from './pages/Checkout';
import MyBookings from './pages/MyBookings';
import Login from './pages/Login';
import Register from './pages/Register';
import Overview from './pages/admin/Overview';
import Appointments from './pages/admin/Appointments';
import Invoices from './pages/admin/Invoices';
import ServicesAdmin from './pages/admin/ServicesAdmin';
import BarbersAdmin from './pages/admin/BarbersAdmin';
import StaffAppointments from './pages/staff/StaffAppointments';

function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

// Đã đăng nhập mà đang ở /login hoặc /register: quay lại trang khách định vào (nếu có)
function RedirectIfLoggedIn({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return children;

  // Quản lý / thợ cắt: về trang làm việc của họ
  const home = homeRouteFor(user);
  if (home !== '/') return <Navigate to={home} replace />;

  // Khách: quay lại trang đang định vào, ví dụ /booking?barber=3
  const from = location.state?.from;
  let back =
    typeof from === 'string'
      ? from
      : from?.pathname
        ? `${from.pathname}${from.search || ''}`
        : '/';
  if (back.startsWith('/login') || back.startsWith('/register')) back = '/';

  return <Navigate to={back} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route
        path="/booking"
        element={
          <RequireAuth>
            <Booking />
          </RequireAuth>
        }
      />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/my-bookings" element={<MyBookings />} />
      <Route path="/staff" element={<Navigate to="/staff/appointments" replace />} />
      <Route path="/staff/appointments" element={<StaffAppointments />} />
      <Route path="/admin" element={<Navigate to="/admin/overview" replace />} />
      <Route path="/admin/overview" element={<Overview />} />
      <Route path="/admin/appointments" element={<Appointments />} />
      <Route path="/admin/invoices" element={<Invoices />} />
      <Route path="/admin/services" element={<ServicesAdmin />} />
      <Route path="/admin/barbers" element={<BarbersAdmin />} />
      <Route
        path="/login"
        element={
          <RedirectIfLoggedIn>
            <Login />
          </RedirectIfLoggedIn>
        }
      />
      <Route
        path="/register"
        element={
          <RedirectIfLoggedIn>
            <Register />
          </RedirectIfLoggedIn>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
