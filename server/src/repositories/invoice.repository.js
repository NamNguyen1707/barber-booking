const { query } = require('../config/db');

const INVOICE_SELECT = `
  SELECT
    h.MaHD,
    h.MaLH,
    h.NVThuNgan,
    ndNv.HoTen AS TenThuNgan,
    h.NgayThanhToan,
    h.TongTienDV,
    h.GiamGia,
    h.HangThanhVienApDung,
    h.ThanhTien,
    h.TienCocDaTru,
    h.SoTienConLai,
    h.PhuongThucTT,
    h.TrangThaiTT,
    ndKh.HoTen AS KhachHang,
    ndKh.SoDienThoai AS SDTKhach,
    ndTho.HoTen AS ThoCat,
    DATE_FORMAT(l.NgayHen, '%Y-%m-%d') AS NgayHen,
    TIME_FORMAT(l.GioBatDau, '%H:%i') AS GioBatDau
  FROM HOADON h
  JOIN LICHHEN l ON l.MaLH = h.MaLH
  JOIN KHACHHANG kh ON kh.MaKH = l.MaKH
  JOIN NGUOIDUNG ndKh ON ndKh.MaND = kh.MaND
  JOIN THOCATTOC tho ON tho.MaTho = l.MaTho
  JOIN NGUOIDUNG ndTho ON ndTho.MaND = tho.MaND
  JOIN NGUOIDUNG ndNv ON ndNv.MaND = h.NVThuNgan
`;

async function getBookingForInvoice(maLH) {
  const rows = await query(
    `
    SELECT
      l.MaLH,
      l.TrangThaiLH,
      l.TienCoc,
      l.TrangThaiCoc,
      kh.HangThanhVien,
      ndKh.HoTen AS KhachHang,
      ndKh.SoDienThoai AS SDTKhach,
      (SELECT IFNULL(SUM(DonGiaApDung), 0) FROM CHITIET_LICHHEN WHERE MaLH = l.MaLH) AS TongTienDV,
      EXISTS(SELECT 1 FROM HOADON WHERE MaLH = l.MaLH) AS DaCoHoaDon
    FROM LICHHEN l
    JOIN KHACHHANG kh ON kh.MaKH = l.MaKH
    JOIN NGUOIDUNG ndKh ON ndKh.MaND = kh.MaND
    WHERE l.MaLH = ?
    `,
    [maLH]
  );
  return rows[0] || null;
}

async function getBookingPreviewData(maLH) {
  const rows = await query(
    `
    SELECT
      l.MaLH,
      l.TrangThaiLH,
      l.TienCoc,
      l.TrangThaiCoc,
      kh.HangThanhVien,
      (SELECT IFNULL(SUM(DonGiaApDung), 0) FROM CHITIET_LICHHEN WHERE MaLH = l.MaLH) AS TongTienDV,
      EXISTS(SELECT 1 FROM HOADON WHERE MaLH = l.MaLH) AS DaCoHoaDon
    FROM LICHHEN l
    JOIN KHACHHANG kh ON kh.MaKH = l.MaKH
    WHERE l.MaLH = ?
    `,
    [maLH]
  );
  return rows[0] || null;
}

async function createInvoice(maLH, nvThuNgan, phuongThuc) {
  await query('CALL sp_LapHoaDon(?, ?, ?)', [maLH, nvThuNgan, phuongThuc]);
}

// Danh sách dịch vụ khách đã chọn trong lịch hẹn
async function getServicesByBooking(maLH) {
  return query(
    `SELECT dv.TenDV, ct.DonGiaApDung, ct.ThoiLuongPhut
       FROM CHITIET_LICHHEN ct
       JOIN DICHVU dv ON dv.MaDV = ct.MaDV
      WHERE ct.MaLH = ?
      ORDER BY ct.MaCTLH`,
    [maLH]
  );
}

async function getInvoiceByBooking(maLH) {
  const rows = await query(`${INVOICE_SELECT} WHERE h.MaLH = ?`, [maLH]);
  const invoice = rows[0] || null;
  if (invoice) {
    invoice.DanhSachDV = await getServicesByBooking(maLH);
  }
  return invoice;
}

async function listInvoices({ from, to }) {
  const where = [];
  const params = [];

  if (from) {
    where.push('DATE(h.NgayThanhToan) >= ?');
    params.push(from);
  }
  if (to) {
    where.push('DATE(h.NgayThanhToan) <= ?');
    params.push(to);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return query(
    `${INVOICE_SELECT} ${whereSql} ORDER BY h.NgayThanhToan DESC`,
    params
  );
}

module.exports = {
  getBookingForInvoice,
  getBookingPreviewData,
  createInvoice,
  getInvoiceByBooking,
  listInvoices,
};