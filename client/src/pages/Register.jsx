import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthLayout, {
  GooglePhoneForm,
  PasswordField,
} from '../components/AuthLayout';
import { useGoogleAuthFlow } from '../utils/authHelpers';

export default function Register() {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from;
  const destination =
    typeof from === 'string'
      ? from
      : from?.pathname
        ? `${from.pathname}${from.search || ''}`
        : '/';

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

    const raw9Digits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!/^\d{9}$/.test(raw9Digits)) {
      setError('Please enter all 9 digits after +84 (e.g. 912 345 678).');
      return;
    }
    const cleanPhone = `0${raw9Digits}`;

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
            <div className="auth-phone-row">
              <div className="auth-phone-prefix" aria-label="Mã quốc gia Việt Nam +84">
                <svg
                  className="auth-phone-flag"
                  viewBox="0 0 30 20"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <rect width="30" height="20" fill="#DA251D" />
                  <polygon
                    points="15,4 16.4,8.2 20.8,8.2 17.2,10.8 18.6,15 15,12.4 11.4,15 12.8,10.8 9.2,8.2 13.6,8.2"
                    fill="#FFFF00"
                  />
                </svg>
                <span>+84</span>
              </div>
              <input
                id="reg-phone"
                className="auth-input auth-phone-input"
                type="tel"
                inputMode="numeric"
                placeholder="912 345 678"
                value={phoneNumber}
                onChange={(e) => {
                  let digits = e.target.value.replace(/\D/g, '');
                  if (digits.startsWith('84') && digits.length >= 11) {
                    digits = digits.slice(2);
                  }
                  if (digits.startsWith('0')) {
                    digits = digits.replace(/^0+/, '');
                  }
                  setPhoneNumber(digits.slice(0, 9));
                }}
                required
                autoComplete="tel-national"
              />
            </div>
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
