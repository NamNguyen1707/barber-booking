import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../api/client';
import DashboardLayout from '../../components/DashboardLayout';
import RevenueChart from '../../components/admin/RevenueChart';
import {
  CancelBookingModal,
  CreateInvoiceModal,
  InvoiceDetailModal,
} from '../../components/admin/AdminModals';
import { fmtDate, fmtMoney, getInitials, vnToday, weekdayOf } from '../../utils/format';
import {
  BOOKING_STATUS_META,
  dateOnly,
  fmtDateTimeShort,
  getPresetRange,
  hhmm,
  isBookingOverdue,
  vnNowTimeHHMM,
} from '../../utils/adminHelpers';
import './Overview.css';

const STATUS_ROWS = [
  { key: 'ChoXacNhan', label: 'Chờ xác nhận (chờ nhận cọc)', swatchCls: 'ov-c-wait' },
  { key: 'DaXacNhan', label: 'Đã xác nhận (đã cọc)', swatchCls: 'ov-c-ok' },
  { key: 'DangPhucVu', label: 'Đang phục vụ', swatchCls: 'ov-c-live' },
  { key: 'HoanThanh', label: 'Hoàn thành', swatchCls: 'ov-c-done' },
  { key: 'DaHuy', label: 'Đã hủy', swatchCls: 'ov-c-bad' },
];

const DAY_MS = 86400000;

function diffDaysInclusive(fromStr, toStr) {
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  return Math.floor((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS) + 1;
}

function formatPct(value, total) {
  const pct = total > 0 ? Math.round((value * 1000) / total) / 10 : 0;
  return `${pct.toFixed(1).replace('.', ',')}%`;
}

function OverviewContent({ refreshPendingCount }) {
  const today = useMemo(() => vnToday(), []);
  const initialRange = useMemo(() => getPresetRange('thisMonth'), []);

  const [preset, setPreset] = useState('thisMonth');
  const [range, setRange] = useState(initialRange);
  const [draftRange, setDraftRange] = useState(initialRange);
  const [rangeError, setRangeError] = useState('');
  const [barberSort, setBarberSort] = useState('revenue');

  const filterKey = `${range.from}|${range.to}`;
  const filterKeyRef = useRef(filterKey);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    filterKeyRef.current = filterKey;
  }, [filterKey]);

  const [dataState, setDataState] = useState({
    key: '',
    stats: null,
    allBookings: [],
    invoices: [],
    error: '',
    updatedAt: vnNowTimeHHMM(),
  });
  const [actionError, setActionError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(null);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [createInvoiceBooking, setCreateInvoiceBooking] = useState(null);
  const [detailInvoiceState, setDetailInvoiceState] = useState(null);

  const fetchOverviewBundle = useCallback(
    () =>
      Promise.all([
        api.get('/admin/stats', { params: { from: range.from, to: range.to } }),
        api.get('/staff/bookings', { params: { date: 'all' } }),
        api.get('/staff/invoices'),
      ]),
    [range.from, range.to]
  );

  useEffect(() => {
    let cancelled = false;
    fetchOverviewBundle()
      .then(([statsRes, bookingsRes, invoicesRes]) => {
        if (cancelled) return;
        setDataState({
          key: filterKey,
          stats: statsRes.data,
          allBookings: Array.isArray(bookingsRes.data) ? bookingsRes.data : [],
          invoices: Array.isArray(invoicesRes.data) ? invoicesRes.data : [],
          error: '',
          updatedAt: vnNowTimeHHMM(),
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setDataState((prev) => ({
          ...prev,
          key: filterKey,
          error: errMsg(err),
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [filterKey, fetchOverviewBundle]);

  // Refetch âm thầm sau thao tác: giữ nguyên bảng, số liệu hiển thị và vị trí cuộn
  const silentRefetch = useCallback(() => {
    const capturedKey = filterKeyRef.current;
    fetchOverviewBundle()
      .then(([statsRes, bookingsRes, invoicesRes]) => {
        if (!mountedRef.current || filterKeyRef.current !== capturedKey) return;
        setDataState({
          key: capturedKey,
          stats: statsRes.data,
          allBookings: Array.isArray(bookingsRes.data) ? bookingsRes.data : [],
          invoices: Array.isArray(invoicesRes.data) ? invoicesRes.data : [],
          error: '',
          updatedAt: vnNowTimeHHMM(),
        });
      })
      .catch(() => {
        // Giữ nguyên state tại chỗ nếu refetch nền gặp lỗi mạng tạm thời
      });
  }, [fetchOverviewBundle]);

  const loading = dataState.key !== filterKey;
  const stats = dataState.stats;
  const allBookings = useMemo(() => dataState.allBookings, [dataState.allBookings]);
  const invoices = useMemo(() => dataState.invoices, [dataState.invoices]);
  const error = actionError || dataState.error;
  const updatedAt = dataState.updatedAt;

  const handleSelectPreset = (nextPreset) => {
    const nextRange = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setDraftRange(nextRange);
    setRangeError('');
    setRange(nextRange);
  };

  const handleDateChange = (field, value) => {
    const nextDraft = { ...draftRange, [field]: value };
    setDraftRange(nextDraft);
    setPreset('');

    if (!nextDraft.from || !nextDraft.to) {
      setRangeError('Vui lòng chọn đầy đủ Từ ngày và Đến ngày.');
      return;
    }
    if (nextDraft.from > nextDraft.to) {
      setRangeError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    if (diffDaysInclusive(nextDraft.from, nextDraft.to) > 366) {
      setRangeError('Khoảng thời gian tối đa là 366 ngày.');
      return;
    }

    setRangeError('');
    setRange(nextDraft);
  };

  const invoiceByMaLH = useMemo(() => {
    const map = {};
    for (const inv of invoices) {
      map[inv.MaLH] = inv;
    }
    return map;
  }, [invoices]);

  const pendingDepositBookings = useMemo(
    () => allBookings.filter((b) => b.TrangThaiLH === 'ChoXacNhan'),
    [allBookings]
  );

  const todayBookings = useMemo(
    () => allBookings.filter((b) => dateOnly(b.NgayHen) === today),
    [allBookings, today]
  );

  const overdueTodayBookings = useMemo(
    () => todayBookings.filter((b) => isBookingOverdue(b)),
    [todayBookings]
  );

  const refundPendingBookings = useMemo(
    () => allBookings.filter((b) => b.TrangThaiCoc === 'CanHoan'),
    [allBookings]
  );

  const refundTotalMoney = useMemo(
    () =>
      refundPendingBookings.reduce(
        (sum, b) => sum + Number(b.tienCoc ?? b.TienCoc ?? 0),
        0
      ),
    [refundPendingBookings]
  );

  const updateBookingInPlace = (sourceBooking, updatedFields) => {
    const merged = { ...sourceBooking, ...updatedFields };
    setDataState((prev) => ({
      ...prev,
      allBookings: prev.allBookings.map((b) =>
        b.MaLH === sourceBooking.MaLH ? merged : b
      ),
      updatedAt: vnNowTimeHHMM(),
    }));
  };

  const handleQuickStatus = async (booking, nextStatus) => {
    setSubmittingAction({ id: booking.MaLH, action: nextStatus });
    setActionError('');
    try {
      const { data } = await api.patch(`/staff/bookings/${booking.MaLH}/status`, {
        trangThai: nextStatus,
      });
      updateBookingInPlace(booking, data || { TrangThaiLH: nextStatus });
      silentRefetch();
      refreshPendingCount?.();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingAction(null);
    }
  };

  const totalStatsBookings = Number(stats?.tongLichHen) || 0;
  const dailySeries = useMemo(
    () => (Array.isArray(stats?.theoNgay) ? stats.theoNgay : []),
    [stats]
  );

  const topServices = useMemo(
    () =>
      (Array.isArray(stats?.topDichVu) ? stats.topDichVu : []).map((s) => ({
        id: s.maDV ?? s.MaDV ?? s.tenDV,
        tenDV: s.tenDV ?? s.TenDV ?? '—',
        count: Number(s.count ?? s.SoLan ?? 0),
      })),
    [stats]
  );
  const maxServiceCount = topServices.reduce(
    (max, item) => Math.max(max, item.count),
    0
  );

  const barbersData = useMemo(() => {
    const list = (Array.isArray(stats?.theoTho) ? stats.theoTho : []).map((b) => ({
      maTho: b.maTho ?? b.MaTho,
      hoTen: b.hoTen ?? b.HoTen ?? '—',
      chuyenMon: b.chuyenMon ?? b.ChuyenMon ?? 'Thợ cắt tóc',
      completedCount: Number(b.completedCount ?? b.SoHoaDon ?? 0),
      revenue: Number(b.revenue ?? b.DoanhThu ?? 0),
    }));
    list.sort((a, c) =>
      barberSort === 'completedCount'
        ? c.completedCount - a.completedCount || c.revenue - a.revenue
        : c.revenue - a.revenue || c.completedCount - a.completedCount
    );
    return list;
  }, [stats, barberSort]);

  const totalBarberRevenue = barbersData.reduce((s, r) => s + r.revenue, 0);
  const maxBarberRevenue = barbersData.reduce(
    (max, r) => Math.max(max, r.revenue),
    0
  );

  const oldestPending = pendingDepositBookings[0];
  const oldestPendingTime = fmtDateTimeShort(oldestPending?.ngayTao);
  const firstOverdue = overdueTodayBookings[0];

  const statusAriaSummary = STATUS_ROWS.map(
    (row) => `${row.label} ${Number(stats?.theoTrangThai?.[row.key]) || 0}`
  ).join(', ');

  return (
    <div className="ov-page">
      {/* ================= HEADER & BỘ LỌC THỜI GIAN ================= */}
      <header className="ov-ph">
        <div>
          <h1 className="ov-h1">Tổng quan</h1>
          <p className="ov-muted">
            Số liệu tính từ {fmtDate(range.from)} đến {fmtDate(range.to)}.
          </p>
        </div>

        <div className="ov-toolbar">
          <div
            className="ov-seg"
            role="group"
            aria-label="Khoảng thời gian nhanh"
          >
            <button
              type="button"
              className={preset === 'prevMonth' ? 'on' : ''}
              aria-pressed={preset === 'prevMonth'}
              onClick={() => handleSelectPreset('prevMonth')}
            >
              Tháng trước
            </button>
            <button
              type="button"
              className={preset === 'last7' ? 'on' : ''}
              aria-pressed={preset === 'last7'}
              onClick={() => handleSelectPreset('last7')}
            >
              7 ngày qua
            </button>
            <button
              type="button"
              className={preset === 'thisMonth' ? 'on' : ''}
              aria-pressed={preset === 'thisMonth'}
              onClick={() => handleSelectPreset('thisMonth')}
            >
              Tháng này
            </button>
          </div>

          <div className="ov-field">
            <label htmlFor="ov-from">Từ ngày</label>
            <input
              id="ov-from"
              type="date"
              className={`ov-input ${rangeError ? 'bad' : ''}`}
              value={draftRange.from}
              onChange={(e) => handleDateChange('from', e.target.value)}
            />
          </div>

          <div className="ov-field">
            <label htmlFor="ov-to">Đến ngày</label>
            <input
              id="ov-to"
              type="date"
              className={`ov-input ${rangeError ? 'bad' : ''}`}
              value={draftRange.to}
              onChange={(e) => handleDateChange('to', e.target.value)}
            />
          </div>
        </div>
      </header>

      {rangeError && (
        <div className="ov-range-err" role="alert">
          {rangeError}
        </div>
      )}

      {error && (
        <div className="ov-err-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="ov-btn"
            onClick={() => {
              setActionError('');
              silentRefetch();
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ================= CẦN XỬ LÝ (NGHIỆP VỤ VẬN HÀNH) ================= */}
      <section className="ov-sec" aria-labelledby="ov-h-todo">
        <div className="ov-sec-h">
          <h2 className="ov-h2" id="ov-h-todo">
            Cần xử lý
          </h2>
          <span className="ov-small">Cập nhật lúc {updatedAt}</span>
        </div>

        <div className="ov-action-grid">
          <div className="ov-action-card highlight">
            <div>
              <div className="ov-action-num">{pendingDepositBookings.length}</div>
              <div className="ov-action-title">Lịch đang chờ nhận cọc</div>
              <p className="ov-small">
                {oldestPending
                  ? `Lâu nhất: ${oldestPending.KhachHang}, đặt lúc ${oldestPendingTime.time} ${oldestPendingTime.date}.`
                  : 'Hiện không có lịch nào đang chờ xác nhận cọc.'}
              </p>
            </div>
            <Link
              to="/admin/appointments?status=ChoXacNhan&date=all"
              className="ov-btn gold"
            >
              Xem lịch chờ cọc
            </Link>
          </div>

          <div className="ov-action-card">
            <div>
              <div
                className={`ov-action-num ${
                  overdueTodayBookings.length > 0 ? 'danger' : ''
                }`}
              >
                {overdueTodayBookings.length}
              </div>
              <div className="ov-action-title">Lịch quá giờ giữ chỗ</div>
              <p className="ov-small">
                {firstOverdue
                  ? `#LH${firstOverdue.MaLH} · ${firstOverdue.KhachHang}. Hạn giữ chỗ là ${hhmm(firstOverdue.hanGiuCho)}, khách chưa đến.`
                  : 'Không có lịch nào quá hạn giữ chỗ 30 phút hôm nay.'}
              </p>
            </div>
            <Link to={`/admin/appointments?date=${today}`} className="ov-btn">
              {firstOverdue
                ? `Xử lý lịch #LH${firstOverdue.MaLH}`
                : 'Xem lịch hôm nay'}
            </Link>
          </div>

          <div className="ov-action-card">
            <div>
              <div className="ov-action-num">{refundPendingBookings.length}</div>
              <div className="ov-action-title">Lịch cần hoàn cọc</div>
              <p className="ov-small">
                {refundPendingBookings.length > 0
                  ? `Tổng ${fmtMoney(refundTotalMoney)}. Tiệm hoàn trong vòng 24 giờ cho khách hủy đúng hạn.`
                  : 'Không có lịch nào đang chờ hoàn tiền cọc.'}
              </p>
            </div>
            <Link
              to="/admin/appointments?deposit=CanHoan&date=all"
              className="ov-btn"
            >
              Xem lịch cần hoàn
            </Link>
          </div>
        </div>
      </section>

      {/* ================= KẾT QUẢ KINH DOANH (3 Ô KPI LIỀN KHỐI) ================= */}
      <section className="ov-sec" aria-labelledby="ov-h-kpi">
        <div className="ov-sec-h">
          <h2 className="ov-h2" id="ov-h-kpi">
            Kết quả kinh doanh
          </h2>
          <span className="ov-small">
            {fmtDate(range.from)} đến {fmtDate(range.to)}
          </span>
        </div>

        <div className="ov-kpis">
          <div className="ov-kpi big">
            <span className="ov-label">Tổng doanh thu</span>
            <span className="ov-v">
              {loading && !stats ? '—' : fmtMoney(stats?.tongDoanhThu)}
            </span>
            <span className="ov-small">
              Từ {stats?.tongHoaDon || 0} hóa đơn đã thanh toán, gồm cả phần cọc
              và phần khách trả nốt.
            </span>
          </div>

          <div className="ov-kpi">
            <span className="ov-label">Tổng số lịch hẹn</span>
            <span className="ov-v">
              {loading && !stats ? '—' : totalStatsBookings}
            </span>
            <span className="ov-small">
              Mọi trạng thái trong khoảng đã chọn.
            </span>
          </div>

          <div className="ov-kpi">
            <span className="ov-label">Tiền cọc bị giữ</span>
            <span className="ov-v">
              {loading && !stats ? '—' : fmtMoney(stats?.tienCocBiGiu)}
            </span>
            <span className="ov-small">
              {stats?.soLichMatCoc || 0} lịch mất cọc. Không nằm trong doanh thu
              vì không có hóa đơn.
            </span>
          </div>
        </div>
      </section>

      {/* ================= BIỂU ĐỒ DOANH THU THEO NGÀY ================= */}
      <RevenueChart
        days={dailySeries}
        from={range.from}
        to={range.to}
        loading={loading}
      />

      {/* ================= HÀNG 2 CỘT: TRẠNG THÁI & DỊCH VỤ ================= */}
      <div className="ov-grid2">
        <section className="ov-card" aria-labelledby="ov-h-status">
          <div className="ov-card-h">
            <h2 className="ov-h3" id="ov-h-status">
              Lịch hẹn theo trạng thái
            </h2>
            <span className="ov-small">{totalStatsBookings} lịch</span>
          </div>
          <div className="ov-card-b">
            <div
              className="ov-stack"
              role="img"
              aria-label={statusAriaSummary}
            >
              {STATUS_ROWS.map((row) => {
                const count = Number(stats?.theoTrangThai?.[row.key]) || 0;
                if (count <= 0) return null;
                return (
                  <i
                    key={row.key}
                    className={row.swatchCls}
                    style={{ flex: count }}
                    title={`${row.label}: ${count}`}
                  />
                );
              })}
            </div>

            <ul className="ov-lg">
              {STATUS_ROWS.map((row) => {
                const count = Number(stats?.theoTrangThai?.[row.key]) || 0;
                return (
                  <li key={row.key} className={count === 0 ? 'zero' : ''}>
                    <span className="l">
                      <span className={`ov-sw ${row.swatchCls}`} />
                      {row.label}
                    </span>
                    <span className="v">
                      <b>{count}</b>
                      <em>{formatPct(count, totalStatsBookings)}</em>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="ov-card" aria-labelledby="ov-h-top">
          <div className="ov-card-h">
            <h2 className="ov-h3" id="ov-h-top">
              Dịch vụ được đặt nhiều nhất
            </h2>
            <span className="ov-small">Số lượt đặt</span>
          </div>
          <div className="ov-card-b">
            {topServices.length === 0 ? (
              <div className="ov-empty-row" style={{ padding: '24px 0' }}>
                Chưa có dữ liệu dịch vụ hoàn thành trong khoảng thời gian này.
              </div>
            ) : (
              <ul className="ov-bars">
                {topServices.map((srv, idx) => {
                  const widthPct =
                    maxServiceCount > 0
                      ? Math.max(4, Math.round((srv.count * 100) / maxServiceCount))
                      : 0;
                  return (
                    <li key={srv.id}>
                      <span title={srv.tenDV}>{srv.tenDV}</span>
                      <span className="ov-track">
                        <i
                          className={idx === 0 ? 'top' : ''}
                          style={{ width: `${widthPct}%` }}
                        />
                      </span>
                      <b>{srv.count}</b>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* ================= HIỆU SUẤT THỢ CẮT TÓC ================= */}
      <section className="ov-card" aria-labelledby="ov-h-barbers">
        <div className="ov-card-h">
          <div>
            <h2 className="ov-h3" id="ov-h-barbers">
              Hiệu suất thợ cắt tóc
            </h2>
            <p className="ov-small">
              {fmtDate(range.from)} đến {fmtDate(range.to)}. {barbersData.length}{' '}
              thợ đang làm việc.
            </p>
          </div>

          <div className="ov-seg" role="group" aria-label="Sắp xếp theo">
            <button
              type="button"
              className={barberSort === 'revenue' ? 'on' : ''}
              aria-pressed={barberSort === 'revenue'}
              onClick={() => setBarberSort('revenue')}
            >
              Doanh thu
            </button>
            <button
              type="button"
              className={barberSort === 'completedCount' ? 'on' : ''}
              aria-pressed={barberSort === 'completedCount'}
              onClick={() => setBarberSort('completedCount')}
            >
              Số lịch hoàn thành
            </button>
          </div>
        </div>

        <div className="ov-scroll">
          <table className="ov-tbl">
            <thead>
              <tr>
                <th>Thợ</th>
                <th
                  className={`r ${barberSort === 'completedCount' ? 'on' : ''}`}
                >
                  Lịch hoàn thành
                </th>
                <th className={`r ${barberSort === 'revenue' ? 'on' : ''}`}>
                  Doanh thu
                </th>
                <th>Tỷ trọng</th>
                <th className="r">Trung bình mỗi lịch</th>
              </tr>
            </thead>
            <tbody>
              {loading && barbersData.length === 0 ? (
                <tr>
                  <td colSpan={5} className="ov-empty-row">
                    Đang tải hiệu suất thợ cắt tóc...
                  </td>
                </tr>
              ) : barbersData.length === 0 ? (
                <tr>
                  <td colSpan={5} className="ov-empty-row">
                    Chưa có thợ cắt tóc đang hoạt động.
                  </td>
                </tr>
              ) : (
                barbersData.map((r, idx) => {
                  const pct =
                    totalBarberRevenue > 0
                      ? Math.round((r.revenue * 1000) / totalBarberRevenue) / 10
                      : 0;
                  const barWidth =
                    maxBarberRevenue > 0
                      ? Math.round((r.revenue * 100) / maxBarberRevenue)
                      : 0;
                  const avgPerBooking =
                    r.completedCount > 0
                      ? fmtMoney(Math.round(r.revenue / r.completedCount))
                      : '0đ';

                  return (
                    <tr key={r.maTho}>
                      <td>
                        <div className="ov-who">
                          <span className="ov-rk">{idx + 1}</span>
                          <div className="ov-av" aria-hidden="true">
                            {getInitials(r.hoTen)}
                          </div>
                          <div>
                            <b>{r.hoTen}</b>
                            <span className="sub">{r.chuyenMon}</span>
                          </div>
                        </div>
                      </td>
                      <td className="r">{r.completedCount}</td>
                      <td className="r">
                        <b>{fmtMoney(r.revenue)}</b>
                      </td>
                      <td>
                        <div className="ov-share">
                          <span className="ov-track">
                            <i
                              className={
                                maxBarberRevenue > 0 && r.revenue === maxBarberRevenue
                                  ? 'top'
                                  : ''
                              }
                              style={{ width: `${barWidth}%` }}
                            />
                          </span>
                          <span>{String(pct.toFixed(1)).replace('.', ',')}%</span>
                        </div>
                      </td>
                      <td className="r">{avgPerBooking}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================= LỊCH HÔM NAY (VẬN HÀNH NHANH) ================= */}
      <section className="ov-card" aria-labelledby="ov-h-today">
        <div className="ov-card-h">
          <div>
            <h2 className="ov-h3" id="ov-h-today">
              Lịch hôm nay
            </h2>
            <p className="ov-small">
              {weekdayOf(today)}, {fmtDate(today)}, {todayBookings.length} lịch.
            </p>
          </div>
          <Link to="/admin/appointments" className="ov-btn">
            Mở trang Lịch hẹn
          </Link>
        </div>

        <div className="ov-scroll">
          <table className="ov-tbl">
            <thead>
              <tr>
                <th>Giờ</th>
                <th>Khách</th>
                <th>Dịch vụ</th>
                <th>Thợ</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && todayBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="ov-empty-row">
                    Đang tải lịch hôm nay...
                  </td>
                </tr>
              ) : todayBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="ov-empty-row">
                    Hôm nay chưa có lịch hẹn nào.
                  </td>
                </tr>
              ) : (
                todayBookings.map((b) => {
                  const statusMeta = BOOKING_STATUS_META[b.TrangThaiLH] || {
                    label: b.TrangThaiLH,
                    cls: 'muted',
                  };
                  const overdue = isBookingOverdue(b);
                  const existingInvoice = invoiceByMaLH[b.MaLH];
                  const isBusy = submittingAction?.id === b.MaLH;
                  const busyAction = isBusy ? submittingAction.action : '';

                  return (
                    <tr key={b.MaLH}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <b className="ov-num">{hhmm(b.GioBatDau)}</b>
                        <span className="sub ov-num">
                          đến {hhmm(b.GioKetThucDK)}
                        </span>
                      </td>
                      <td>
                        <b>{b.KhachHang}</b>
                        <span className="sub">{b.SDTKhach}</span>
                      </td>
                      <td>{b.DichVu}</td>
                      <td>{b.ThoCat}</td>
                      <td>
                        <span className={`ov-badge ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        {overdue ? (
                          <div>
                            <span className="ov-overdue-tag">
                              Quá giờ giữ chỗ, hạn {hhmm(b.hanGiuCho)}
                            </span>
                          </div>
                        ) : b.TrangThaiLH === 'DaXacNhan' ? (
                          <span className="sub">
                            Đến trước {hhmm(b.hanGiuCho)}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <div className="ov-actions-cell">
                          {b.TrangThaiLH === 'ChoXacNhan' && (
                            <>
                              <button
                                type="button"
                                className="ov-btn gold"
                                disabled={isBusy}
                                onClick={() => handleQuickStatus(b, 'DaXacNhan')}
                              >
                                {busyAction === 'DaXacNhan'
                                  ? 'Đang xử lý...'
                                  : 'Xác nhận đã nhận cọc'}
                              </button>
                              <button
                                type="button"
                                className="ov-btn"
                                disabled={isBusy}
                                onClick={() => setCancelTarget(b)}
                              >
                                Hủy lịch
                              </button>
                            </>
                          )}
                          {b.TrangThaiLH === 'DaXacNhan' && (
                            <>
                              <button
                                type="button"
                                className="ov-btn"
                                disabled={isBusy}
                                onClick={() => handleQuickStatus(b, 'DangPhucVu')}
                              >
                                {busyAction === 'DangPhucVu'
                                  ? 'Đang xử lý...'
                                  : 'Bắt đầu phục vụ'}
                              </button>
                              <button
                                type="button"
                                className="ov-btn"
                                disabled={isBusy}
                                onClick={() => setCancelTarget(b)}
                              >
                                Hủy lịch
                              </button>
                            </>
                          )}
                          {b.TrangThaiLH === 'DangPhucVu' && (
                            <button
                              type="button"
                              className="ov-btn primary"
                              disabled={isBusy}
                              onClick={() => handleQuickStatus(b, 'HoanThanh')}
                            >
                              {busyAction === 'HoanThanh'
                                ? 'Đang xử lý...'
                                : 'Hoàn thành'}
                            </button>
                          )}
                          {b.TrangThaiLH === 'HoanThanh' &&
                            (existingInvoice ? (
                              <button
                                type="button"
                                className="ov-btn"
                                onClick={() =>
                                  setDetailInvoiceState({ invoice: existingInvoice })
                                }
                              >
                                Xem hóa đơn
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="ov-btn primary"
                                onClick={() => setCreateInvoiceBooking(b)}
                              >
                                Lập hóa đơn
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {cancelTarget && (
        <CancelBookingModal
          booking={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSuccess={(updated) => {
            const target = cancelTarget;
            setCancelTarget(null);
            updateBookingInPlace(target, updated || { TrangThaiLH: 'DaHuy' });
            silentRefetch();
            refreshPendingCount?.();
          }}
        />
      )}

      {createInvoiceBooking && (
        <CreateInvoiceModal
          booking={createInvoiceBooking}
          onClose={() => setCreateInvoiceBooking(null)}
          onSuccess={(createdInv) => {
            setCreateInvoiceBooking(null);
            if (createdInv) {
              setDataState((prev) => ({
                ...prev,
                invoices: [
                  createdInv,
                  ...prev.invoices.filter((i) => i.MaLH !== createdInv.MaLH),
                ],
                updatedAt: vnNowTimeHHMM(),
              }));
            }
            silentRefetch();
            setDetailInvoiceState({ invoice: createdInv });
          }}
        />
      )}

      {detailInvoiceState && (
        <InvoiceDetailModal
          invoice={detailInvoiceState.invoice}
          maLH={detailInvoiceState.maLH}
          onClose={() => setDetailInvoiceState(null)}
        />
      )}
    </div>
  );
}

export default function Overview() {
  return (
    <DashboardLayout allowedRoles={['QUANLY', 'ADMIN']}>
      {({ refreshPendingCount }) => (
        <OverviewContent refreshPendingCount={refreshPendingCount} />
      )}
    </DashboardLayout>
  );
}
