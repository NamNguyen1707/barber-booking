import { addDays, fmtDate, vnToday } from './format';
import { normalizeRole } from './authHelpers';

export const BOOKING_STATUS_META = {
  ChoXacNhan: { label: 'Chờ nhận cọc', cls: 'amber', barColor: '#d49a2a' },
  DaXacNhan: { label: 'Đã cọc', cls: 'green', barColor: '#2e7d5b' },
  DangPhucVu: { label: 'Đang phục vụ', cls: 'blue', barColor: '#2b6cb0' },
  HoanThanh: { label: 'Hoàn thành', cls: 'dark', barColor: '#4a443d' },
  DaHuy: { label: 'Đã hủy', cls: 'red', barColor: '#c53030' },
};

export const DEPOSIT_STATUS_META = {
  ChuaCoc: { label: 'Chưa cọc', cls: 'amber' },
  DaCoc: { label: 'Đã cọc', cls: 'green' },
  CanHoan: { label: 'Cần hoàn cọc', cls: 'purple' },
  MatCoc: { label: 'Mất cọc', cls: 'red' },
};

export const SERVICE_TYPE_LABELS = {
  Combo: 'Combo',
  CatGoi: 'Cắt gội',
  UonToc: 'Uốn tóc',
  NhuomToc: 'Nhuộm tóc',
};

export const PAYMENT_METHOD_LABELS = {
  TIENMAT: 'Tiền mặt',
  CHUYENKHOAN_QR: 'Chuyển khoản QR',
};

export function vnNowTimeHHMM() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(11, 16);
}

export function getMonthStart(dateStr) {
  return `${String(dateStr).slice(0, 8)}01`;
}

export function getPresetRange(preset) {
  const today = vnToday();
  if (preset === 'last7') {
    return { from: addDays(today, -6), to: today };
  }
  if (preset === 'prevMonth') {
    const [y, m] = today.slice(0, 7).split('-').map(Number);
    const prevFirst = new Date(Date.UTC(y, m - 2, 1));
    const prevLast = new Date(Date.UTC(y, m - 1, 0));
    return {
      from: prevFirst.toISOString().slice(0, 10),
      to: prevLast.toISOString().slice(0, 10),
    };
  }
  return { from: getMonthStart(today), to: today };
}

export function hhmm(val) {
  return val ? String(val).slice(0, 5) : '—';
}

export function dateOnly(val) {
  return val ? String(val).slice(0, 10) : '';
}

export function fmtDateTimeShort(val) {
  if (!val) return { time: '—', date: '' };
  const s = String(val);
  const dPart = s.slice(0, 10);
  const tPart = s.length >= 16 ? s.slice(11, 16) : '';
  return {
    time: tPart || '—',
    date: dPart.includes('-') ? fmtDate(dPart) : dPart,
  };
}

export function isBookingOverdue(booking) {
  if (!booking) return false;
  const status = booking.TrangThaiLH;
  if (status !== 'ChoXacNhan' && status !== 'DaXacNhan') return false;
  const today = vnToday();
  const bDate = dateOnly(booking.NgayHen);
  if (!bDate) return false;
  if (bDate < today) return true;
  if (bDate > today) return false;
  const limit = hhmm(booking.hanGiuCho);
  if (limit === '—') return false;
  return vnNowTimeHHMM() > limit;
}

const REFUNDED_STORAGE_KEY = 'gentcut_refunded_local';

export function readLocalRefundedIds() {
  try {
    const raw = localStorage.getItem(REFUNDED_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function homeRouteFor(user) {
  if (!user) return '/';
  const role = normalizeRole(user);
  if (role === 'QUANLY' || role === 'ADMIN') return '/admin/overview';
  if (role === 'THOCAT') return '/staff/appointments';
  return '/';
}

export function markLocalRefunded(maLH) {
  const prev = readLocalRefundedIds();
  if (prev.includes(maLH)) return prev;
  const next = [...prev, maLH];
  try {
    localStorage.setItem(REFUNDED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Bỏ qua nếu localStorage bị khóa
  }
  return next;
}
