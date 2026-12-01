const repo = require('../repositories/booking.repository');
const { AppError } = require('./app-error');
const { addMinutesToTime } = require('./booking.service');
const { parseId, parseDate, vnNow } = require('../utils/helpers');

const STATUSES = ['ChoXacNhan', 'DaXacNhan', 'DangPhucVu', 'HoanThanh', 'DaHuy'];
const DEPOSIT_STATUSES = ['ChuaCoc', 'DaCoc', 'CanHoan', 'MatCoc'];
const MANAGER_CAN_SET = ['DaXacNhan', 'DaHuy', 'DangPhucVu', 'HoanThanh'];
const BARBER_CAN_SET = ['DangPhucVu', 'HoanThanh'];

function formatBookingForStaff(b) {
  const gio = String(b.GioBatDau || '').slice(0, 5);
  return {
    ...b,
    tienCoc: Number(b.TienCoc ?? b.tienCoc ?? 0),
    trangThaiCoc: b.TrangThaiCoc ?? b.trangThaiCoc,
    hanGiuCho: gio ? addMinutesToTime(gio, 30) : null,
    ngayTao: b.NgayTaoLH ?? b.ngayTao ?? null,
  };
}

async function list(user, q) {
  let date;
  if (q.date === 'all') date = null;
  else if (q.date) date = parseDate(q.date, 'date');
  else date = vnNow().date;

  let status = null;
  if (q.status) {
    if (!STATUSES.includes(q.status)) {
      throw new AppError(`status phải là một trong: ${STATUSES.join(', ')}`, 400);
    }
    status = q.status;
  }

  let trangThaiCoc = null;
  if (q.trangThaiCoc) {
    if (!DEPOSIT_STATUSES.includes(q.trangThaiCoc)) {
      throw new AppError(`trangThaiCoc phải là một trong: ${DEPOSIT_STATUSES.join(', ')}`, 400);
    }
    trangThaiCoc = q.trangThaiCoc;
  }

  let maTho = q.maTho ? parseId(q.maTho, 'Mã thợ') : null;
  if (user.role === 'THOCAT') maTho = user.maTho;

  const rows = await repo.listForStaff({ date, status, maTho, trangThaiCoc });
  return rows.map(formatBookingForStaff);
}

async function setStatus(user, idRaw, body) {
  const maLH = parseId(idRaw, 'Mã lịch hẹn');
  const trangThai = body?.trangThai;
  const booking = await repo.getBookingById(maLH);
  if (!booking) throw new AppError('Không tìm thấy lịch hẹn', 404);

  if (user.role === 'THOCAT') {
    if (booking.MaTho !== user.maTho) {
      throw new AppError('Bạn chỉ được cập nhật lịch của chính mình', 403);
    }
    if (!BARBER_CAN_SET.includes(trangThai)) {
      throw new AppError(`Thợ chỉ được chuyển sang: ${BARBER_CAN_SET.join(', ')}`, 403);
    }
  } else if (!MANAGER_CAN_SET.includes(trangThai)) {
    throw new AppError(`trangThai phải là một trong: ${MANAGER_CAN_SET.join(', ')}`, 400);
  }

  let trangThaiCoc = null;
  if (booking.TrangThaiLH === 'DaXacNhan' && trangThai === 'DaHuy') {
    if (typeof body?.hoanCoc !== 'boolean') {
      throw new AppError('Hủy lịch đã cọc bắt buộc truyền hoanCoc (true hoặc false)', 400);
    }
    trangThaiCoc = body.hoanCoc ? 'CanHoan' : 'MatCoc';
  }

  await repo.updateStatus(maLH, trangThai, trangThaiCoc);
  const updated = await repo.getBookingById(maLH);
  return formatBookingForStaff(updated);
}

module.exports = { list, setStatus };