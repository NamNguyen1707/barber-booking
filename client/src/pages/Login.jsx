import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthLayout, {
  GooglePhoneForm,
  PasswordField,
} from '../components/AuthLayout';
import {
  normalizePhoneInput,
  normalizeRole,
  useGoogleAuthFlow,
} from '../utils/authHelpers';

function resolvePostLoginRoute(loggedUser, customerDestination) {
  const role = normalizeRole(loggedUser);
  if (role === 'QUANLY' || role === 'ADMIN') return '/admin/overview';
  if (role === 'THOCAT') return '/staff/appointments';
  return customerDestination || '/';
}

export default function Login() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const from = location.state?.from;
  const destination =
    typeof from === 'string'
      ? from
      : from?.pathname
        ? `${from.pathname}${from.search || ''}`
        : '/';

  const google = useGoogleAuthFlow({
    loginWithGoogle,
    redirectTo: (loggedUser) => resolvePostLoginRoute(loggedUser, destination),
    setError,
    loading,
    setLoading,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const rawAccount = account.trim();
    if (!rawAccount) {
      setError('Vui lòng nhập email hoặc số điện thoại.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    const normalizedAccount = rawAccount.includes('@')
      ? rawAccount
      : normalizePhoneInput(rawAccount);

    setLoading(true);
    try {
      const loggedUser = await login(normalizedAccount, password);
      const target = resolvePostLoginRoute(loggedUser, destination);
      navigate(target, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      brandTitle="Chào mừng trở lại."
      brandDescription="Đăng nhập để xem lịch hẹn sắp tới, đặt lại với thợ quen và quản lý lịch hẹn của bạn."
      formTitle="Đăng nhập"
      formSubtitle="Nhập thông tin để tiếp tục."
      error={error}
      googleLabel="Tiếp tục với Google"
      onGoogleClick={google.triggerGoogle}
      googleDisabled={loading}
      switchPrompt="Chưa có tài khoản?"
      switchLinkText="Đăng ký"
      switchTo="/register"
      switchState={location.state}
    >
      {google.googlePending ? (
        <GooglePhoneForm
          email={google.googlePending.email}
          phone={google.googlePhone}
          onPhoneChange={google.setGooglePhone}
          onSubmit={google.submitPhone}
          loading={loading}
          submitLabel="HOÀN TẤT ĐĂNG NHẬP"
        />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label className="auth-label" htmlFor="signin-account">
              EMAIL HOẶC SỐ ĐIỆN THOẠI
            </label>
            <input
              id="signin-account"
              className="auth-input"
              type="text"
              placeholder="email@example.com hoặc 0912345678"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              required
              autoFocus
              autoComplete="username"
            />
          </div>

          <PasswordField
            id="signin-password"
            value={password}
            onChange={setPassword}
            placeholder="Mật khẩu"
            autoComplete="current-password"
          />

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'ĐANG ĐĂNG NHẬP...' : 'ĐĂNG NHẬP'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
