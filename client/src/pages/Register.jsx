import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthLayout, {
  GooglePhoneForm,
  PasswordField,
} from '../components/AuthLayout';
import { normalizePhoneInput, useGoogleAuthFlow } from '../utils/authHelpers';

export default function Register() {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from;
  const destination = from ? `${from.pathname}${from.search || ''}` : '/';

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const google = useGoogleAuthFlow({
    loginWithGoogle,
    redirectTo: destination,
    setError,
    loading,
    setLoading,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanName = fullName.trim();
    if (!cleanName) {
      setError('Please enter your full name.');
      return;
    }

    const cleanPhone = normalizePhoneInput(phoneNumber);
    if (!/^0\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit phone number (e.g. +84 900 000 000 or 0900000000).');
      return;
    }

    const cleanEmail = emailAddress.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await register({
        hoTen: cleanName,
        soDienThoai: cleanPhone,
        email: cleanEmail || null,
        matKhau: password,
      });
      navigate(destination, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      brandTitle="Your chair is waiting."
      brandDescription="Create an account to choose your artisan, hold a time that suits you, and keep every appointment in one place."
      formTitle="Create account"
      formSubtitle="Fill in your details to start booking."
      error={error}
      googleLabel="Sign up with Google"
      onGoogleClick={google.triggerGoogle}
      googleDisabled={loading}
      switchPrompt="Already have an account?"
      switchLinkText="Sign in"
      switchTo="/login"
      switchState={location.state}
    >
      {google.googlePending ? (
        <GooglePhoneForm
          email={google.googlePending.email}
          phone={google.googlePhone}
          onPhoneChange={google.setGooglePhone}
          onSubmit={google.submitPhone}
          loading={loading}
          submitLabel="COMPLETE SIGN UP"
        />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label className="auth-label" htmlFor="reg-fullname">
              FULL NAME
            </label>
            <input
              id="reg-fullname"
              className="auth-input"
              type="text"
              placeholder="Alexander Sterling"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoFocus
              autoComplete="name"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="reg-phone">
              PHONE NUMBER
            </label>
            <input
              id="reg-phone"
              className="auth-input"
              type="tel"
              placeholder="+84 900 000 000"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
              autoComplete="tel"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="reg-email">
              EMAIL ADDRESS
            </label>
            <input
              id="reg-email"
              className="auth-input"
              type="email"
              placeholder="a.sterling@heritage.com"
              value={emailAddress}
              onChange={(e) => setEmailAddress(e.target.value)}
              autoComplete="email"
            />
          </div>

          <PasswordField
            id="reg-password"
            value={password}
            onChange={setPassword}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
