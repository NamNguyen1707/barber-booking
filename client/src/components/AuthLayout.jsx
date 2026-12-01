import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../pages/Auth.css';

export function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.616z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707s.102-1.167.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

/**
 * Ô nhập mật khẩu kèm nút SHOW / HIDE trên hàng label.
 */
export function PasswordField({ id, value, onChange, placeholder, autoComplete }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-field">
      <div className="auth-field-header">
        <label className="auth-label" htmlFor={id}>
          PASSWORD
        </label>
        <button
          type="button"
          className="auth-password-toggle"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'HIDE' : 'SHOW'}
        </button>
      </div>
      <input
        id={id}
        className="auth-input"
        type={visible ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        autoComplete={autoComplete}
      />
    </div>
  );
}

/**
 * Form bổ sung số điện thoại khi tài khoản Google chưa từng đăng ký trong hệ thống.
 */
export function GooglePhoneForm({ email, phone, onPhoneChange, onSubmit, loading, submitLabel }) {
  return (
    <form onSubmit={onSubmit} noValidate>
      <p className="auth-form-subtitle" style={{ marginBottom: '1.25rem' }}>
        Complete setup for <strong>{email}</strong> by adding your phone number.
      </p>
      <div className="auth-field">
        <label className="auth-label" htmlFor="google-phone">
          PHONE NUMBER
        </label>
        <input
          id="google-phone"
          className="auth-input"
          type="tel"
          placeholder="+84 900 000 000"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          required
          autoFocus
          autoComplete="tel"
        />
      </div>
      <button type="submit" className="auth-submit-btn" disabled={loading}>
        {loading ? 'CONTINUING...' : submitLabel}
      </button>
    </form>
  );
}

/**
 * Bố cục chia đôi màn hình dùng chung cho Sign in và Create account.
 */
export default function AuthLayout({
  brandTitle,
  brandDescription,
  formTitle,
  formSubtitle,
  error,
  googleLabel,
  onGoogleClick,
  googleDisabled,
  switchPrompt,
  switchLinkText,
  switchTo,
  switchState,
  children,
}) {
  return (
    <div className="auth-page">
      <aside className="auth-brand-side">
        <Link to="/" className="auth-brand-logo" title="Về trang chủ">
          <span className="auth-brand-logo-text">GENT CUT</span>
        </Link>

        <div className="auth-brand-main">
          <h1 className="auth-brand-title">{brandTitle}</h1>
          <p className="auth-brand-desc">{brandDescription}</p>
        </div>

        <div className="auth-brand-footer">© 2024 GENT CUT</div>
      </aside>

      <main className="auth-form-side">
        <div className="auth-form-container">
          <h2 className="auth-form-title">{formTitle}</h2>
          <p className="auth-form-subtitle">{formSubtitle}</p>

          {error && (
            <div className="auth-error-box" role="alert">
              {error}
            </div>
          )}

          {children}

          <div className="auth-divider">
            <span>OR</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            onClick={onGoogleClick}
            disabled={googleDisabled}
          >
            <GoogleIcon />
            <span>{googleLabel}</span>
          </button>

          <div className="auth-switch-text">
            <span>{switchPrompt}</span>
            <Link to={switchTo} state={switchState} className="auth-switch-link">
              {switchLinkText}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
