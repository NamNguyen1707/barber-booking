const { getPool, query } = require('../config/db');

const BOOKING_SELECT = `
  SELECT
    l.MaLH,
    l.MaKH,
    l.MaTho,
    DATE_FORMAT(l.NgayHen, '%Y-%m-%d') AS NgayHen,
    TIME_FORMAT(l.GioBatDau, '%H:%i') AS GioBatDau,
    TIME_FORMAT(l.GioKetThucDK, '%H:%i') AS GioKetThucDK,
    l.TongThoiLuong,
    l.TongTienTamTinh,
    l.TienCoc,
    l.GhiChuKhach,
    l.TrangThaiLH,
    l.TrangThaiCoc,
    l.NgayTaoLH,
    l.NgayHuy,
    kh.HangThanhVien AS HangKhach,
    ndKh.HoTen AS KhachHang,
    ndKh.SoDienThoai AS SDTKhach,
    ndTho.HoTen AS ThoCat,
    (
      SELECT GROUP_CONCAT(dv.TenDV ORDER BY ct.MaCTLH SEPARATOR ', ')
      FROM CHITIET_LICHHEN ct
      JOIN DICHVU dv ON dv.MaDV = ct.MaDV
      WHERE ct.MaLH = l.MaLH
    ) AS DichVu
  FROM LICHHEN l
  JOIN KHACHHANG kh ON kh.MaKH = l.MaKH
  JOIN NGUOIDUNG ndKh ON ndKh.MaND = kh.MaND
  JOIN THOCATTOC tho ON tho.MaTho = l.MaTho
  JOIN NGUOIDUNG ndTho ON ndTho.MaND = tho.MaND
`;

async function createBooking({ maKH, maTho, date, time, dsDV, ghiChu }) {
  const conn = await getPool().getConnection();
  try {
    await conn.query(
      'CALL sp_DatLich(?, ?, ?, ?, ?, ?, @p_malh)',
      [maKH, maTho, date, time, dsDV.join(','), ghiChu || null]
    );
    const [[row]] = await conn.query('SELECT @p_malh AS maLH');
    return row.maLH;
  } finally {
    conn.release();
  }
}

async function getBookingById(maLH) {
  const rows = await query(`${BOOKING_SELECT} WHERE l.MaLH = ?`, [maLH]);
  return rows[0] || null;
}

async function getBookingsByCustomer(maKH) {
  return query(
    `${BOOKING_SELECT} WHERE l.MaKH = ? ORDER BY l.NgayHen DESC, l.GioBatDau DESC`,
    [maKH]
  );
}

async function listForStaff({ date, status, maTho, trangThaiCoc }) {
  const where = [];
  const params = [];

  if (date) {
    where.push('l.NgayHen = ?');
    params.push(date);
  }
  if (status) {
    where.push('l.TrangThaiLH = ?');
    params.push(status);
  }
  if (maTho) {
    where.push('l.MaTho = ?');
    params.push(maTho);
  }
  if (trangThaiCoc) {
    where.push('l.TrangThaiCoc = ?');
    params.push(trangThaiCoc);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  // Keep the API's existing order; the barber schedule applies its own booking/cancellation order.
  const orderSql = date
    ? 'ORDER BY l.GioBatDau ASC, l.MaLH ASC'
    : 'ORDER BY l.NgayTaoLH DESC, l.MaLH DESC';
  return query(`${BOOKING_SELECT} ${whereSql} ${orderSql}`, params);
}

async function cancelBooking(maLH, maKH) {
  await query('CALL sp_HuyLich(?, ?)', [maLH, maKH]);
}

async function updateStatus(maLH, trangThai, trangThaiCoc = null) {
  if (trangThaiCoc) {
    await query(
      'UPDATE LICHHEN SET TrangThaiLH = ?, TrangThaiCoc = ? WHERE MaLH = ?',
      [trangThai, trangThaiCoc, maLH]
    );
  } else {
    await query(
      'UPDATE LICHHEN SET TrangThaiLH = ? WHERE MaLH = ?',
      [trangThai, maLH]
    );
  }
}

module.exports = {
  createBooking,
  getBookingById,
  getBookingsByCustomer,
  listForStaff,
  cancelBooking,
  updateStatus,
};