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
      setError('Vui lòng nhập họ và tên.');
      return;
    }

    const raw9Digits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!/^\d{9}$/.test(raw9Digits)) {
      setError('Vui lòng nhập đủ 9 số sau +84 (ví dụ 912 345 678).');
      return;
    }
    const cleanPhone = `0${raw9Digits}`;

    const cleanEmail = emailAddress.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Email không hợp lệ.');
      return;
    }

    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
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
      brandTitle="Đặt lịch cắt tóc dễ dàng."
      brandDescription="Tạo tài khoản để chọn thợ, giữ giờ phù hợp và quản lý mọi lịch hẹn tại một nơi."
      formTitle="Đăng ký"
      formSubtitle="Điền thông tin để bắt đầu đặt lịch."
      error={error}
      googleLabel="Đăng ký bằng Google"
      onGoogleClick={google.triggerGoogle}
      googleDisabled={loading}
      switchPrompt="Đã có tài khoản?"
      switchLinkText="Đăng nhập"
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
          submitLabel="HOÀN TẤT ĐĂNG KÝ"
        />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label className="auth-label" htmlFor="reg-fullname">
              HỌ VÀ TÊN
            </label>
            <input
              id="reg-fullname"
              className="auth-input"
              type="text"
              placeholder="Nguyễn Văn A"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoFocus
              autoComplete="name"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="reg-phone">
              SỐ ĐIỆN THOẠI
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
              EMAIL
            </label>
            <input
              id="reg-email"
              className="auth-input"
              type="email"
              placeholder="email@example.com"
              value={emailAddress}
              onChange={(e) => setEmailAddress(e.target.value)}
              autoComplete="email"
            />
          </div>

          <PasswordField
            id="reg-password"
            value={password}
            onChange={setPassword}
            placeholder="Ít nhất 6 ký tự"
            autoComplete="new-password"
          />

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'ĐANG TẠO TÀI KHOẢN...' : 'ĐĂNG KÝ'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
