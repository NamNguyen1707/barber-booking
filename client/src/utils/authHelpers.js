import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errMsg } from '../api/client';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GSI_SRC = 'https://accounts.google.com/gsi/client';

/**
 * Chuẩn hóa vai trò người dùng về chữ in hoa (QUANLY, ADMIN, THOCAT, KHACHHANG).
 */
export function normalizeRole(userOrRole) {
  const raw =
    typeof userOrRole === 'string'
      ? userOrRole
      : userOrRole?.role ?? userOrRole?.VaiTro ?? userOrRole?.vaiTro ?? '';
  return String(raw).trim().toUpperCase();
}

/**
 * Chuẩn hóa object user từ API (/auth/login, /auth/me, /auth/google) + dữ liệu bổ sung.
 */
export function normalizeUser(rawUser, hints = {}) {
  if (!rawUser || typeof rawUser !== 'object') return null;

  const role = normalizeRole(rawUser) || normalizeRole(hints);
  const name =
    rawUser.name ?? rawUser.HoTen ?? rawUser.hoTen ?? hints.name ?? '';
  const soDienThoai =
    rawUser.soDienThoai ??
    rawUser.SoDienThoai ??
    rawUser.SDT ??
    rawUser.sdt ??
    rawUser.phone ??
    hints.soDienThoai ??
    hints.SoDienThoai ??
    null;
  const email =
    rawUser.email ?? rawUser.Email ?? hints.email ?? hints.Email ?? null;

  return {
    ...rawUser,
    id: rawUser.id ?? rawUser.MaND ?? hints.id ?? null,
    name,
    role,
    maKH: rawUser.maKH ?? rawUser.MaKH ?? hints.maKH ?? null,
    maTho: rawUser.maTho ?? rawUser.MaTho ?? hints.maTho ?? null,
    soDienThoai: soDienThoai || null,
    SoDienThoai: soDienThoai || null,
    email: email || null,
    Email: email || null,
  };
}

/**
 * Chuẩn hóa số điện thoại Việt Nam (+84 / khoảng trắng / gạch ngang -> 0xxxxxxxxx).
 */
export function normalizePhoneInput(raw) {
  const compact = raw.trim().replace(/[\s.-]/g, '');
  if (compact.startsWith('+84')) return `0${compact.slice(3)}`;
  if (compact.startsWith('84') && compact.length === 11) return `0${compact.slice(2)}`;
  return compact;
}

/**
 * Hook quản lý luồng đăng nhập/đăng ký bằng Google Identity Services.
 */
export function useGoogleAuthFlow({ loginWithGoogle, redirectTo, setError, setLoading }) {
  const navigate = useNavigate();
  const [googlePending, setGooglePending] = useState(null);
  const [googlePhone, setGooglePhone] = useState('');

  const handleCredential = useCallback(
    async (credential) => {
      setError('');
      setLoading(true);
      try {
        const res = await loginWithGoogle(credential);
        if (res.needPhone) {
          setGooglePending({ credential, email: res.email, name: res.name });
        } else {
          const nextRoute =
            typeof redirectTo === 'function' ? redirectTo(res.user) : redirectTo;
          navigate(nextRoute, { replace: true });
        }
      } catch (err) {
        setError(errMsg(err));
      } finally {
        setLoading(false);
      }
    },
    [loginWithGoogle, navigate, redirectTo, setError, setLoading]
  );

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    let cancelled = false;

    const init = () => {
      if (cancelled || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res) => {
          if (res?.credential) handleCredential(res.credential);
        },
      });
    };

    if (window.google?.accounts?.id) {
      init();
    } else {
      let script = document.querySelector(`script[src="${GSI_SRC}"]`);
      if (!script) {
        script = document.createElement('script');
        script.src = GSI_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', init);
      return () => {
        cancelled = true;
        script.removeEventListener('load', init);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [handleCredential]);

  const triggerGoogle = () => {
    if (GOOGLE_CLIENT_ID && window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      setError('Google Sign-In is not configured on this environment yet.');
    }
  };

  const submitPhone = async (e) => {
    e.preventDefault();
    setError('');
    const cleanPhone = normalizePhoneInput(googlePhone);
    if (!/^0\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit phone number (e.g. +84 900 000 000 or 0900000000).');
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithGoogle(googlePending.credential, cleanPhone);
      const nextRoute =
        typeof redirectTo === 'function' ? redirectTo(res?.user) : redirectTo;
      navigate(nextRoute, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return {
    googlePending,
    googlePhone,
    setGooglePhone,
    triggerGoogle,
    submitPhone,
  };
}
