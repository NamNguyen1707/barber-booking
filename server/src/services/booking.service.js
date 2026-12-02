const repo = require('../repositories/booking.repository');
const { AppError } = require('./app-error');
const { str, parseId, parseDate, parseTime, parseIdList } = require('../utils/helpers');

const LUU_Y_DI_TRE =
  'Tiệm giữ chỗ tối đa 30 phút kể từ giờ hẹn. Nếu đến trễ, thời gian phục vụ có thể bị rút ngắn để không ảnh hưởng khách sau. Trễ quá 30 phút, tiệm có quyền hủy lịch và không hoàn cọc.';
const THONG_BAO_HOAN_COC =
  'Hủy trước giờ hẹn ít nhất 2 giờ được hoàn lại 100% tiền cọc. Tiệm sẽ hoàn lại trong vòng 24 giờ. Vui lòng giữ ảnh chuyển khoản để đối chiếu.';

function addMinutesToTime(timeStr, minutesToAdd) {
  const [h, m] = String(timeStr).slice(0, 5).split(':').map(Number);
  const total = h * 60 + m + minutesToAdd;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

let warnedMissingQr = false;

function buildDepositQr(maLH, tienCoc) {
  const bankId = (process.env.VIETQR_BANK_ID || '').trim();
  const accountNo = (process.env.VIETQR_ACCOUNT_NO || '').trim();
  if (!bankId || !accountNo) {
    if (!warnedMissingQr) {
      warnedMissingQr = true;
      console.warn('Thiếu VIETQR_BANK_ID hoặc VIETQR_ACCOUNT_NO, không thể tạo mã QR đặt cọc.');
    }
    return null;
  }
  const accountName = process.env.VIETQR_ACCOUNT_NAME || '';
  const template = process.env.VIETQR_TEMPLATE || 'compact2';
  const bankName = process.env.VIETQR_BANK_NAME || bankId;
  const soTien = Number(tienCoc) || 0;
  const noiDung = `GENTCUT LH${maLH}`;

  const url = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${soTien}&addInfo=${encodeURIComponent(
    noiDung
  )}&accountName=${encodeURIComponent(accountName)}`;

  return {
    url,
    soTien,
    noiDung,
    nganHang: bankName,
    soTaiKhoan: accountNo,
    chuTaiKhoan: accountName,
  };
}

function formatBookingForCustomer(b, includeLuuY = false) {
  const gio = String(b.GioBatDau || '').slice(0, 5);
  const tienCoc = Number(b.TienCoc ?? b.tienCoc ?? 0);
  const trangThaiCoc = b.TrangThaiCoc ?? b.trangThaiCoc;
  const result = {
    ...b,
    tienCoc,
    trangThaiCoc,
    hanGiuCho: gio ? addMinutesToTime(gio, 30) : null,
  };

  if (b.TrangThaiLH === 'ChoXacNhan') {
    const qr = buildDepositQr(b.MaLH, tienCoc);
    if (qr) result.qr = qr;
  }
  if (b.TrangThaiLH === 'DaHuy' && trangThaiCoc === 'CanHoan') {
    result.thongBaoHoanCoc = THONG_BAO_HOAN_COC;
  }
  if (includeLuuY) {
    result.luuY = LUU_Y_DI_TRE;
  }
  return result;
}

function parseBookingInput(b) {
  const maTho = parseId(b?.maTho, 'Mã thợ');
  const date = parseDate(b?.ngay, 'Ngày');
  const time = parseTime(b?.gio, 'Giờ');
  const dsDV = parseIdList(b?.dichVu);
  const ghiChu = str(b?.ghiChu) || null;

  const [hh, mm] = time.split(':').map(Number);
  const totalMin = hh * 60 + mm;
  if (mm % 30 !== 0 || totalMin < 8 * 60 + 30 || totalMin > 22 * 60) {
    throw new AppError('Giờ hẹn phải là bội số của 30 phút trong khoảng 08:30 – 22:00', 400);
  }
  return { maTho, date, time, dsDV, ghiChu };
}

async function create(user, body) {
  if (!user.maKH) throw new AppError('Chỉ khách hàng mới được đặt lịch', 403);
  const input = parseBookingInput(body || {});
  const maLH = await repo.createBooking({ ...input, maKH: user.maKH });
  const booking = await repo.getBookingById(maLH);
  return formatBookingForCustomer(booking, true);
}

async function listMine(user) {
  if (!user.maKH) throw new AppError('Chỉ khách hàng mới có lịch hẹn cá nhân', 403);
  const rows = await repo.getBookingsByCustomer(user.maKH);
  return rows.map((b) => formatBookingForCustomer(b, false));
}

async function cancel(user, idRaw) {
  if (!user.maKH) throw new AppError('Chỉ khách hàng mới được hủy lịch của mình', 403);
  const maLH = parseId(idRaw, 'Mã lịch hẹn');
  await repo.cancelBooking(maLH, user.maKH);
  const booking = await repo.getBookingById(maLH);
  return formatBookingForCustomer(booking, false);
}

module.exports = { create, listMine, cancel, addMinutesToTime };