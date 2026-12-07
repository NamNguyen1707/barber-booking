const repo = require('../repositories/stats.repository');
const { AppError } = require('./app-error');
const { parseDate, vnNow } = require('../utils/helpers');

const DAY_MS = 86400000;

function toUtcMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function toIsoDate(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDailySeries(from, to, revRows, cocRows) {
  const revByDate = new Map();
  for (const r of revRows) {
    revByDate.set(String(r.Ngay).slice(0, 10), {
      rev: Number(r.DoanhThu) || 0,
      invoiceCount: Number(r.SoHoaDon) || 0,
    });
  }

  const keptByDate = new Map();
  for (const r of cocRows) {
    keptByDate.set(String(r.Ngay).slice(0, 10), Number(r.TienCocBiGiu) || 0);
  }

  const series = [];
  const startMs = toUtcMs(from);
  const endMs = toUtcMs(to);
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const date = toIsoDate(ms);
    const revInfo = revByDate.get(date);
    series.push({
      date,
      rev: revInfo ? revInfo.rev : 0,
      invoiceCount: revInfo ? revInfo.invoiceCount : 0,
      keptDeposit: keptByDate.get(date) || 0,
    });
  }
  return series;
}

async function overview(q) {
  const today = vnNow().date;
  const from = q.from ? parseDate(q.from, 'from') : `${today.slice(0, 8)}01`;
  const to = q.to ? parseDate(q.to, 'to') : today;

  if (from > to) throw new AppError('from phải nhỏ hơn hoặc bằng to', 400);
  const dayCount = Math.floor((toUtcMs(to) - toUtcMs(from)) / DAY_MS) + 1;
  if (dayCount > 366) throw new AppError('Khoảng thời gian tối đa 366 ngày', 400);

  const raw = await repo.overview(from, to);
  const tongDoanhThu = Number(raw.tong?.TongTien) || 0;
  const tienCocBiGiu = Number(raw.cocBiGiu?.TienCocBiGiu) || 0;
  const soLichMatCoc = Number(raw.cocBiGiu?.SoLichMatCoc) || 0;

  return {
    khoang: { from, to },
    tongLichHen: raw.trangThai.reduce((s, r) => s + (Number(r.SoLuong) || 0), 0),
    theoTrangThai: Object.fromEntries(
      raw.trangThai.map((r) => [r.TrangThai, Number(r.SoLuong) || 0])
    ),
    tongDoanhThu,
    tongHoaDon: Number(raw.tong?.TongHoaDon) || 0,
    tongTien: Number(raw.tong?.TongTien) || 0,
    tongGiamGia: Number(raw.tong?.TongGiamGia) || 0,
    tienCocBiGiu,
    soLichMatCoc,
    theoNgay: buildDailySeries(from, to, raw.theoNgay, raw.cocTheoNgay),
    topDichVu: raw.topDichVu.map((r) => ({
      maDV: r.MaDV,
      tenDV: r.TenDV,
      count: Number(r.SoLan) || 0,
      revenue: Number(r.DoanhThu) || 0,
    })),
    theoTho: raw.theoTho.map((r) => ({
      maTho: r.MaTho,
      hoTen: r.HoTen,
      chuyenMon: r.ChuyenMon || '',
      completedCount: Number(r.CompletedCount) || 0,
      invoiceCount: Number(r.SoHoaDon) || 0,
      revenue: Number(r.DoanhThu) || 0,
    })),
  };
}

module.exports = { overview };
