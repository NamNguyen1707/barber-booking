import { createContext, useContext, useEffect, useState } from 'react';
import api, { TOKEN_KEY, USER_KEY } from '../api/client';
import { normalizeUser } from '../utils/authHelpers';

const AuthContext = createContext(null);

function readUser() {
  try {
    const raw = JSON.parse(localStorage.getItem(USER_KEY));
    return normalizeUser(raw);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);

  const persistUser = (normalized) => {
    if (normalized) {
      localStorage.setItem(USER_KEY, JSON.stringify(normalized));
    } else {
      localStorage.removeItem(USER_KEY);
    }
    setUser(normalized);
    return normalized;
  };

  const saveSession = (data, hints = {}) => {
    if (data?.token) {
      localStorage.setItem(TOKEN_KEY, data.token);
    }
    const rawUser = data?.user ?? data;
    const prevSameUser = (() => {
      const prev = readUser();
      const nextId = rawUser?.id ?? rawUser?.MaND;
      return prev && nextId && prev.id === nextId ? prev : {};
    })();
    const normalized = normalizeUser(rawUser, { ...prevSameUser, ...hints });
    return persistUser(normalized);
  };

  // Đồng bộ lại thông tin từ /auth/me khi mở app (giữ lại fallback SĐT/Email đã có nếu API chưa trả)
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return undefined;
    let cancelled = false;
    api
      .get('/auth/me')
      .then((res) => {
        if (cancelled) return;
        const meUser = res.data?.user ?? res.data;
        if (!meUser) return;
        const existing = readUser() || {};
        const merged = normalizeUser(meUser, existing);
        if (merged) {
          localStorage.setItem(USER_KEY, JSON.stringify(merged));
          setUser(merged);
        }
      })
      .catch(() => {
        // Lỗi 401 đã do interceptor xử lý; bỏ qua lỗi mạng tạm thời
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (account, password) => {
    const { data } = await api.post('/auth/login', { account, password });
    const trimmed = String(account || '').trim();
    const hints = trimmed.includes('@')
      ? { email: trimmed }
      : trimmed
        ? { soDienThoai: trimmed }
        : {};
    return saveSession(data, hints);
  };

  const loginWithGoogle = async (credential, soDienThoai) => {
    const { data } = await api.post('/auth/google', { credential, soDienThoai });
    if (data.needPhone) return data;
    const hints = soDienThoai ? { soDienThoai } : {};
    return { user: saveSession(data, hints) };
  };

  const register = async (form) => {
    await api.post('/auth/register', form);
    const logged = await login(form.soDienThoai, form.matKhau);
    const enriched = normalizeUser(logged, {
      soDienThoai: form.soDienThoai || null,
      email: form.email || null,
    });
    return persistUser(enriched);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
