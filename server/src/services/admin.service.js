const bcrypt = require('bcryptjs');
const repo = require('../repositories/admin.repository');
const { AppError } = require('./app-error');
const shift = require('./shift.service');
const { str, parseId } = require('../utils/helpers');

const LOAI_DV = ['CatGoi', 'UonToc', 'NhuomToc', 'Combo'];
const TT_THO = ['DANGLAMVIEC', 'DANGHIVIEC'];
const MAX_AVATAR_LEN = 600 * 1024; // ảnh tải lên đã được thu nhỏ ở trình duyệt, thường chỉ vài chục KB

// Ảnh đại diện: đường dẫn/URL (<= 255 ký tự) hoặc ảnh tải lên dạng data URL (jpeg/png/webp)
function cleanAvatar(v) {
  const s = str(v);
  if (!s) return s;
  if (s.startsWith('data:')) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
      throw new AppError('Ảnh không hợp lệ, chỉ nhận JPG, PNG hoặc WEBP', 400);
    }
    if (s.length > MAX_AVATAR_LEN) throw new AppError('Ảnh quá lớn, vui lòng chọn ảnh nhỏ hơn', 400);
    return s;
  }
  if (s.length > 255) throw new AppError('Đường dẫn ảnh quá dài', 400);
  return s;
}

/* ---------- Dịch vụ ---------- */
function validateService(d, isCreate) {
  const out = {};
  if (d.tenDV !== undefined || isCreate) {
    const t = str(d.tenDV);
    if (!t) throw new AppError('Thiếu tên dịch vụ', 400);
    out.tenDV = t;
  }
  if (d.loaiDV !== undefined || isCreate) {
    if (!LOAI_DV.includes(d.loaiDV)) throw new AppError(`Loại dịch vụ phải là một trong: ${LOAI_DV.join(', ')}`, 400);
    out.loaiDV = d.loaiDV;
  }
  if (d.donGia !== undefined || isCreate) {
    const g = Number(d.donGia);
    if (!Number.isFinite(g) || g <= 0) throw new AppError('Đơn giá phải lớn hơn 0', 400);
    out.donGia = Math.round(g);
  }
  if (d.thoiLuongPhut !== undefined || isCreate) {
    const tl = Number(d.thoiLuongPhut);
    if (!Number.isInteger(tl) || tl < 15) throw new AppError('Thời lượng phải là số nguyên >= 15 phút', 400);
    out.thoiLuongPhut = tl;
  }
  return out;
}

const listServices = () => repo.listServices();

async function createService(body) {
  const d = validateService(body || {}, true);
  if (await repo.serviceNameExists(d.tenDV)) throw new AppError('Tên dịch vụ đã tồn tại', 409);
  return repo.getServiceById(await repo.createService(d));
}

async function updateService(idRaw, body) {
  const id = parseId(idRaw);
  if (!(await repo.getServiceById(id))) throw new AppError('Không tìm thấy dịch vụ', 404);
  const d = validateService(body || {}, false);
  if (d.tenDV && (await repo.serviceNameExists(d.tenDV, id))) throw new AppError('Tên dịch vụ đã tồn tại', 409);
  await repo.updateService(id, d);
  return repo.getServiceById(id);
}

async function setServiceStatus(idRaw, body) {
  const id = parseId(idRaw);
  const tt = Number(body?.trangThai);
  if (![0, 1].includes(tt)) throw new AppError('trangThai phải là 0 (ẩn) hoặc 1 (đang phục vụ)', 400);
  if (!(await repo.getServiceById(id))) throw new AppError('Không tìm thấy dịch vụ', 404);
  await repo.setServiceStatus(id, tt);
  return repo.getServiceById(id);
}

/* ---------- Thợ ---------- */
const listBarbers = () => repo.listBarbers();

async function createBarber(body) {
  const b = body || {};
  const hoTen = str(b.hoTen);
  const sdt = str(b.soDienThoai);
  const chuyenMon = str(b.chuyenMon);
  const email = str(b.email) || null;
  const soNamKN = b.soNamKN === undefined ? 0 : Number(b.soNamKN);

  if (!hoTen) throw new AppError('Thiếu họ tên', 400);
  if (!/^0\d{9}$/.test(sdt || '')) throw new AppError('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0', 400);
  if (typeof b.matKhau !== 'string' || b.matKhau.length < 6) throw new AppError('Mật khẩu tối thiểu 6 ký tự', 400);
  if (!chuyenMon) throw new AppError('Thiếu chuyên môn', 400);
  if (!Number.isInteger(soNamKN) || soNamKN < 0) throw new AppError('Số năm kinh nghiệm không hợp lệ', 400);
  if (await repo.phoneExists(sdt)) throw new AppError('Số điện thoại đã được sử dụng', 409);
  if (email && (await repo.emailExists(email))) throw new AppError('Email đã được sử dụng', 409);

  const hash = await bcrypt.hash(b.matKhau, 10);
  const maTho = await repo.createBarber(
    { hoTen, soDienThoai: sdt, email, chuyenMon, soNamKN, anhDaiDien: cleanAvatar(b.anhDaiDien) },
    hash
  );
  // Sinh ca làm việc mặc định để khách đặt được ngay (RB04)
  try { await shift.ensureDefaultShifts(); } catch (e) { console.error('ensureDefaultShifts:', e.message); }
  return repo.getBarberById(maTho);
}

async function updateBarber(idRaw, body) {
  const id = parseId(idRaw);
  if (!(await repo.getBarberById(id))) throw new AppError('Không tìm thấy thợ', 404);
  const b = body || {};
  const d = {};
  if (b.hoTen !== undefined) { d.hoTen = str(b.hoTen); if (!d.hoTen) throw new AppError('Họ tên không được rỗng', 400); }
  if (b.chuyenMon !== undefined) { d.chuyenMon = str(b.chuyenMon); if (!d.chuyenMon) throw new AppError('Chuyên môn không được rỗng', 400); }
  if (b.soNamKN !== undefined) {
    d.soNamKN = Number(b.soNamKN);
    if (!Number.isInteger(d.soNamKN) || d.soNamKN < 0) throw new AppError('Số năm kinh nghiệm không hợp lệ', 400);
  }
  if (b.email !== undefined) d.email = str(b.email);
  if (b.anhDaiDien !== undefined) d.anhDaiDien = cleanAvatar(b.anhDaiDien);
  await repo.updateBarber(id, d);
  return repo.getBarberById(id);
}

async function setBarberStatus(idRaw, body) {
  const id = parseId(idRaw);
  const tt = body?.trangThaiLamViec;
  if (!TT_THO.includes(tt)) throw new AppError(`trangThaiLamViec phải là: ${TT_THO.join(', ')}`, 400);
  if (!(await repo.getBarberById(id))) throw new AppError('Không tìm thấy thợ', 404);

  if (tt !== 'DANGLAMVIEC') {
    const n = await repo.countOpenBookings(id);
    if (n > 0) throw new AppError(`Thợ còn ${n} lịch hẹn chưa hoàn thành, hãy xử lý các lịch này trước`, 409);
  }
  await repo.setBarberStatus(id, tt);
  if (tt === 'DANGLAMVIEC') {
    try { await shift.ensureDefaultShifts(); } catch (e) { console.error('ensureDefaultShifts:', e.message); }
  }
  return repo.getBarberById(id);
}

/* ---------- Xóa thật (chỉ khi chưa có lịch sử) ---------- */
async function deleteService(idRaw) {
  const id = parseId(idRaw);
  if (!(await repo.getServiceById(id))) throw new AppError('Không tìm thấy dịch vụ', 404);
  const n = await repo.countServiceUsage(id);
  if (n > 0) {
    throw new AppError(`Dịch vụ đã có trong ${n} lịch hẹn nên không thể xóa, hãy dùng "Ẩn dịch vụ"`, 409);
  }
  await repo.deleteService(id);
  return { maDV: id };
}

async function deleteBarber(idRaw) {
  const id = parseId(idRaw);
  if (!(await repo.getBarberById(id))) throw new AppError('Không tìm thấy thợ', 404);
  const n = await repo.countBarberBookings(id);
  if (n > 0) {
    throw new AppError(`Thợ đã có ${n} lịch hẹn nên không thể xóa, hãy dùng "Cho nghỉ việc"`, 409);
  }
  await repo.deleteBarber(id);
  return { maTho: id };
}

module.exports = {
  listServices, createService, updateService, setServiceStatus, deleteService,
  listBarbers, createBarber, updateBarber, setBarberStatus, deleteBarber,
};