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

export default function App() {
  const { user } = useAuth();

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
        element={user ? <Navigate to={homeRouteFor(user)} replace /> : <Login />}
      />
      <Route
        path="/register"
        element={user ? <Navigate to={homeRouteFor(user)} replace /> : <Register />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
