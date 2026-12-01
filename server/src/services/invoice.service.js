const repo = require('../repositories/invoice.repository');
const { AppError } = require('./app-error');
const { parseId, parseDate } = require('../utils/helpers');

const METHODS = ['TIENMAT', 'CHUYENKHOAN_QR'];

async function create(user, body) {
  const maLH = parseId(body?.maLH, 'Mã lịch hẹn');
  const phuongThuc = body?.phuongThuc;
  if (!METHODS.includes(phuongThuc)) {
    throw new AppError(`phuongThuc phải là một trong: ${METHODS.join(', ')}`, 400);
  }

  const b = await repo.getBookingForInvoice(maLH);
  if (!b) throw new AppError('Không tìm thấy lịch hẹn', 404);
  if (b.DaCoHoaDon) throw new AppError('Lịch hẹn này đã có hóa đơn', 409);
  if (b.TrangThaiLH !== 'HoanThanh') {
    throw new AppError('Chỉ lập hóa đơn cho lịch hẹn đã hoàn thành', 400);
  }

  await repo.createInvoice(maLH, user.id, phuongThuc);
  return repo.getInvoiceByBooking(maLH);
}

async function getByBooking(idRaw) {
  const inv = await repo.getInvoiceByBooking(parseId(idRaw, 'Mã lịch hẹn'));
  if (!inv) throw new AppError('Lịch hẹn này chưa có hóa đơn', 404);
  return inv;
}

function list(q) {
  return repo.listInvoices({
    from: q.from ? parseDate(q.from, 'from') : null,
    to: q.to ? parseDate(q.to, 'to') : null,
  });
}

module.exports = { create, getByBooking, list };