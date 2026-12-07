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
      setError('Please enter your email or phone number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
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
      brandTitle="Welcome back."
      brandDescription="Sign in to see your upcoming appointments, rebook your favorite artisan, and manage your reservations."
      formTitle="Sign in"
      formSubtitle="Enter your details to continue."
      error={error}
      googleLabel="Continue with Google"
      onGoogleClick={google.triggerGoogle}
      googleDisabled={loading}
      switchPrompt="New to GENT CUT?"
      switchLinkText="Create account"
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
          submitLabel="COMPLETE SIGN IN"
        />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label className="auth-label" htmlFor="signin-account">
              EMAIL OR PHONE NUMBER
            </label>
            <input
              id="signin-account"
              className="auth-input"
              type="text"
              placeholder="a.sterling@heritage.com"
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
            placeholder="Your password"
            autoComplete="current-password"
          />

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'SIGNING IN...' : 'SIGN IN'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
