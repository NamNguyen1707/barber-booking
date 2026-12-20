const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const walkin = require('../repositories/walkin.repository');
const invoiceRepo = require('../repositories/invoice.repository');
const { AppError } = require('./app-error');
const { parseId } = require('../utils/helpers');
const { buildPaymentQr } = require('../utils/vietqr');

const METHODS = ['TIENMAT', 'CHUYENKHOAN_QR'];
const TIER_DISCOUNTS = { BAC: 0.05, VANG: 0.1, VIP: 0.1, THUONG: 0 };
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IDEMPOTENCY_RESULTS = 1000;
const inFlightWalkIns = new Map();
const completedWalkIns = new Map();
const OPEN_MIN = 8 * 60 + 30; // 08:30
const CLOSE_MIN = 22 * 60 + 30; // 22:30

function checkPhone(raw) {
  const sdt = typeof raw === 'string' ? raw.trim() : '';
  if (!/^0\d{9}$/.test(sdt)) {
    throw new AppError('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0', 400);
  }
  return sdt;
}

const toHMS = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`;

// Tra cứu khách theo SĐT để popup hiện tên + hạng thành viên
async function lookup(q) {
  const sdt = checkPhone(q.sdt);
  const u = await walkin.findByPhone(sdt);
  if (!u) return { found: false };
  if (u.VaiTro !== 'KHACHHANG') {
    throw new AppError('Số điện thoại này thuộc tài khoản nhân viên, không phải khách hàng', 409);
  }
  if (u.TrangThai !== 1) throw new AppError('Tài khoản khách hàng này đang bị khóa', 409);
  return { found: true, hoTen: u.HoTen, hangThanhVien: u.HangThanhVien, diemTichLuy: u.DiemTichLuy };
}

async function preview(body) {
  const b = body || {};
  const sdt = checkPhone(b.soDienThoai);
  const ids = [
    ...new Set(
      (Array.isArray(b.dichVu) ? b.dichVu : []).map((x) => parseId(x, 'Dịch vụ'))
    ),
  ];
  if (ids.length === 0 || ids.length > 10) {
    throw new AppError('Phải chọn từ 1 đến 10 dịch vụ', 400);
  }

  const customer = await walkin.findByPhone(sdt);
  if (customer) {
    if (customer.VaiTro !== 'KHACHHANG') {
      throw new AppError('Số điện thoại này thuộc tài khoản nhân viên, không phải khách hàng', 409);
    }
    if (customer.TrangThai !== 1) {
      throw new AppError('Tài khoản khách hàng này đang bị khóa', 409);
    }
  }

  const services = await walkin.getActiveServices(ids);
  if (services.length !== ids.length) {
    throw new AppError('Có dịch vụ không tồn tại hoặc đã ngừng phục vụ', 400);
  }

  const tongTienDV = services.reduce((sum, service) => sum + Number(service.DonGia), 0);
  const rate = customer ? TIER_DISCOUNTS[customer.HangThanhVien] || 0 : 0;
  const giamGia = Math.round(tongTienDV * rate);
  const thanhTien = tongTienDV - giamGia;
  const canThanhToan = thanhTien;

  return {
    tongTienDV,
    giamGia,
    thanhTien,
    tienCocDaTru: 0,
    canThanhToan,
    qr: buildPaymentQr(canThanhToan, `GENTCUT TAIQUAY ${sdt.slice(-4)}`),
  };
}

// Giờ bắt đầu = khung 30 phút chứa thời điểm (bây giờ - tổng thời lượng), nằm trong 08:30 đến 22:30
function pickStart(nowMin, tongTL) {
  let start = Math.floor((nowMin - tongTL) / 30) * 30;
  if (start < OPEN_MIN) start = OPEN_MIN;
  if (start + tongTL > CLOSE_MIN) start = Math.floor((CLOSE_MIN - tongTL) / 30) * 30;
  return start;
}

async function create(user, body, rawIdempotencyKey) {
  const b = body || {};
  const requestKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey.trim() : '';
  if (!requestKey) {
    throw new AppError('Thiếu Idempotency-Key (chống tạo trùng hóa đơn)', 400);
  }
  if (requestKey.length > 128) {
    throw new AppError('Idempotency-Key không hợp lệ', 400);
  }

  const fingerprint = JSON.stringify({
    userId: user.id,
    soDienThoai: b.soDienThoai,
    hoTen: b.hoTen,
    maTho: b.maTho,
    dichVu: b.dichVu,
    phuongThuc: b.phuongThuc,
  });
  const cacheKey = requestKey ? `${user.id}:${requestKey}` : null;
  const inFlightKey = cacheKey
    ? `key:${cacheKey}`
    : `request:${user.id}:${fingerprint}`;
  const now = Date.now();

  for (const [key, entry] of completedWalkIns) {
    if (entry.expiresAt <= now) completedWalkIns.delete(key);
  }

  if (cacheKey) {
    const previous = completedWalkIns.get(cacheKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint) {
        throw new AppError('Idempotency-Key đã được sử dụng với dữ liệu khác', 409);
      }
      return previous.result;
    }
  }

  const pending = inFlightWalkIns.get(inFlightKey);
  if (pending) {
    if (pending.fingerprint !== fingerprint) {
      throw new AppError('Idempotency-Key đang được dùng với dữ liệu khác', 409);
    }
    return pending.promise;
  }

  const promise = createWalkInInvoice(user, b);
  inFlightWalkIns.set(inFlightKey, { fingerprint, promise });
  try {
    const result = await promise;
    if (cacheKey) {
      completedWalkIns.set(cacheKey, {
        fingerprint,
        result,
        expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
      });
      while (completedWalkIns.size > MAX_IDEMPOTENCY_RESULTS) {
        const oldestKey = completedWalkIns.keys().next().value;
        completedWalkIns.delete(oldestKey);
      }
    }
    return result;
  } finally {
    inFlightWalkIns.delete(inFlightKey);
  }
}

async function createWalkInInvoice(user, body) {
  const b = body || {};
  const sdt = checkPhone(b.soDienThoai);
  const maTho = parseId(b.maTho, 'Thợ cắt tóc');
  if (!METHODS.includes(b.phuongThuc)) {
    throw new AppError(`phuongThuc phải là một trong: ${METHODS.join(', ')}`, 400);
  }
  const ids = [...new Set((Array.isArray(b.dichVu) ? b.dichVu : []).map((x) => parseId(x, 'Dịch vụ')))];
  if (ids.length === 0 || ids.length > 10) {
    throw new AppError('Phải chọn từ 1 đến 10 dịch vụ', 400);
  }

  // 1) Khách: dùng tài khoản có sẵn hoặc tạo hồ sơ mới
  let maKH;
  const u = await walkin.findByPhone(sdt);
  if (u) {
    if (u.VaiTro !== 'KHACHHANG') {
      throw new AppError('Số điện thoại này thuộc tài khoản nhân viên, không phải khách hàng', 409);
    }
    if (u.TrangThai !== 1) throw new AppError('Tài khoản khách hàng này đang bị khóa', 409);
    maKH = u.MaKH;
  }

  // 2) Dịch vụ
  const services = await walkin.getActiveServices(ids);
  if (services.length !== ids.length) {
    throw new AppError('Có dịch vụ không tồn tại hoặc đã ngừng phục vụ', 400);
  }
  const tongTL = services.reduce((s, x) => s + Number(x.ThoiLuongPhut), 0);
  const tongTien = services.reduce((s, x) => s + Number(x.DonGia), 0);

  if (!maKH) {
    const hoTen = typeof b.hoTen === 'string' ? b.hoTen.trim() : '';
    if (hoTen.length < 2 || hoTen.length > 100) {
      throw new AppError('Khách mới: vui lòng nhập họ tên (2 đến 100 ký tự)', 400);
    }
    const passwordHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
    ({ maKH } = await walkin.createCustomer({ hoTen, soDienThoai: sdt, passwordHash }));
  }

  // 3) Lịch tại quầy (Hoàn thành, không cọc), giờ lấy theo thời điểm hiện tại
  const now = await walkin.getNow();
  const start = pickStart(Number(now.phut), tongTL);
  const maLH = await walkin.createWalkInBooking({
    maKH,
    maTho,
    ngay: now.ngay,
    gioBD: toHMS(start),
    gioKT: toHMS(start + tongTL),
    tongTL,
    tongTien,
    services,
  });

  // 4) Lập hóa đơn bằng thủ tục có sẵn; lỗi thì dọn lịch vừa tạo để không để lại dữ liệu thừa
  try {
    await invoiceRepo.createInvoice(maLH, user.id, b.phuongThuc);
  } catch (err) {
    await walkin.deleteWalkInBooking(maLH).catch(() => {});
    throw err;
  }
  return invoiceRepo.getInvoiceByBooking(maLH);
}

module.exports = { lookup, preview, create };
