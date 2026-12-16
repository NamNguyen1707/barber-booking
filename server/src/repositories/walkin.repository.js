const { query, withTransaction } = require('../config/db');

// Tìm khách theo SĐT (kèm hạng thành viên). Trả null nếu chưa có tài khoản nào dùng SĐT này.
async function findByPhone(sdt) {
  const rows = await query(
    `SELECT n.MaND, n.HoTen, n.VaiTro, n.TrangThai, k.MaKH, k.HangThanhVien, k.DiemTichLuy
       FROM NGUOIDUNG n
       LEFT JOIN KHACHHANG k ON k.MaND = n.MaND
      WHERE n.SoDienThoai = ? LIMIT 1`,
    [sdt]
  );
  return rows[0] || null;
}

// Tạo tài khoản + hồ sơ khách (mật khẩu ngẫu nhiên, khách không đăng nhập bằng tài khoản này)
async function createCustomer({ hoTen, soDienThoai, passwordHash }) {
  return withTransaction(async (conn) => {
    const [r1] = await conn.query(
      `INSERT INTO NGUOIDUNG (HoTen, SoDienThoai, Email, MatKhauHash, VaiTro)
       VALUES (?, ?, NULL, ?, 'KHACHHANG')`,
      [hoTen, soDienThoai, passwordHash]
    );
    const [r2] = await conn.query(`INSERT INTO KHACHHANG (MaND) VALUES (?)`, [r1.insertId]);
    return { maND: r1.insertId, maKH: r2.insertId };
  });
}

// Lấy các dịch vụ đang phục vụ theo danh sách mã
function getActiveServices(ids) {
  return query(
    `SELECT MaDV, TenDV, DonGia, ThoiLuongPhut
       FROM DICHVU WHERE TrangThaiDV = 1 AND MaDV IN (?)`,
    [ids]
  );
}

// Ngày + giờ hiện tại (đã theo giờ Việt Nam vì kết nối đặt time_zone +07:00)
async function getNow() {
  const rows = await query(
    `SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS ngay,
            HOUR(NOW()) * 60 + MINUTE(NOW()) AS phut`
  );
  return rows[0];
}

// Tạo lịch tại quầy (Hoàn thành, không cọc) kèm chi tiết dịch vụ trong 1 giao dịch
async function createWalkInBooking({ maKH, maTho, ngay, gioBD, gioKT, tongTL, tongTien, services }) {
  return withTransaction(async (conn) => {
    const [r] = await conn.query(
      `INSERT INTO LICHHEN (MaKH, MaTho, NgayHen, GioBatDau, GioKetThucDK, TongThoiLuong,
                            TongTienTamTinh, TienCoc, GhiChuKhach, TrangThaiLH, TrangThaiCoc, LoaiLich)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, '[TẠI QUẦY]', 'HoanThanh', 'ChuaCoc', 'TAIQUAY')`,
      [maKH, maTho, ngay, gioBD, gioKT, tongTL, tongTien]
    );
    const maLH = r.insertId;
    for (const s of services) {
      await conn.query(
        `INSERT INTO CHITIET_LICHHEN (MaLH, MaDV, DonGiaApDung, ThoiLuongPhut) VALUES (?, ?, ?, ?)`,
        [maLH, s.MaDV, s.DonGia, s.ThoiLuongPhut]
      );
    }
    return maLH;
  });
}

// Dọn lịch tại quầy nếu lập hóa đơn thất bại (chỉ xóa khi chưa có hóa đơn)
async function deleteWalkInBooking(maLH) {
  await query(
    `DELETE FROM LICHHEN
      WHERE MaLH = ? AND LoaiLich = 'TAIQUAY'
        AND NOT EXISTS (SELECT 1 FROM HOADON WHERE MaLH = ?)`,
    [maLH, maLH]
  );
}

module.exports = {
  findByPhone,
  createCustomer,
  getActiveServices,
  getNow,
  createWalkInBooking,
  deleteWalkInBooking,
};
