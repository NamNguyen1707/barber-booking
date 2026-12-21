import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api, { errMsg } from '../../api/client';
import DashboardLayout from '../../components/DashboardLayout';
import { addDays, fmtDate, vnToday, weekdayOf } from '../../utils/format';
import {
  BOOKING_STATUS_META,
  hhmm,
  isBookingOverdue,
} from '../../utils/adminHelpers';

function formatServicesInline(dichVu = '') {
  return String(dichVu)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' + ');
}

function StaffAppointmentsContent({ refreshPendingCount }) {
  const today = useMemo(() => vnToday(), []);
  const tomorrow = useMemo(() => addDays(today, 1), [today]);

  const [selectedDate, setSelectedDate] = useState(() => vnToday());
  const dateRef = useRef(selectedDate);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    dateRef.current = selectedDate;
  }, [selectedDate]);

  const [dataState, setDataState] = useState({
    key: '',
    bookings: [],
    error: '',
  });
  const [actionError, setActionError] = useState('');
  const [submittingId, setSubmittingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/staff/bookings', { params: { date: selectedDate } })
      .then((res) => {
        if (cancelled) return;
        setDataState({
          key: selectedDate,
          bookings: Array.isArray(res.data) ? res.data : [],
          error: '',
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setDataState((prev) => ({
          ...prev,
          key: selectedDate,
          error: errMsg(err),
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  // Refetch âm thầm sau thao tác: giữ nguyên bảng và vị trí cuộn
  const silentRefetch = useCallback(() => {
    const capturedDate = dateRef.current;
    api
      .get('/staff/bookings', { params: { date: capturedDate } })
      .then((res) => {
        if (!mountedRef.current || dateRef.current !== capturedDate) return;
        setDataState({
          key: capturedDate,
          bookings: Array.isArray(res.data) ? res.data : [],
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên dữ liệu đã cập nhật tại chỗ nếu refetch nền gặp lỗi tạm thời
      });
  }, []);

  const loading = dataState.key !== selectedDate;
  const error = actionError || dataState.error;

  // Xếp lịch chưa hủy theo thời điểm đặt; lịch hủy xếp sau theo thời điểm hủy.
  const sortedBookings = useMemo(() => {
    const list = Array.isArray(dataState.bookings) ? [...dataState.bookings] : [];
    return list.sort((a, b) => {
      const aCancelled = a.TrangThaiLH === 'DaHuy';
      const bCancelled = b.TrangThaiLH === 'DaHuy';
      if (aCancelled !== bCancelled) return aCancelled ? 1 : -1;

      const aTime = aCancelled ? a.NgayHuy || a.NgayTaoLH : a.NgayTaoLH;
      const bTime = bCancelled ? b.NgayHuy || b.NgayTaoLH : b.NgayTaoLH;
      const timeOrder = String(aTime || '').localeCompare(String(bTime || ''));
      return timeOrder || Number(a.MaLH) - Number(b.MaLH);
    });
  }, [dataState.bookings]);

  // Tính KPI (không hiển thị bất kỳ số tiền nào)
  const kpi = useMemo(() => {
    let doneCount = 0;
    let servingCount = 0;
    let upcomingCount = 0;

    for (const b of sortedBookings) {
      if (b.TrangThaiLH === 'HoanThanh') doneCount += 1;
      else if (b.TrangThaiLH === 'DangPhucVu') servingCount += 1;
      else if (b.TrangThaiLH === 'DaXacNhan' || b.TrangThaiLH === 'ChoXacNhan') {
        upcomingCount += 1;
      }
    }

    const activeTotal = sortedBookings.filter((b) => b.TrangThaiLH !== 'DaHuy').length;
    const nextBooking =
      sortedBookings
        .filter((b) => b.TrangThaiLH === 'DaXacNhan')
        .sort((a, b) =>
          String(a.GioBatDau || '').localeCompare(String(b.GioBatDau || ''))
        )[0] ||
      sortedBookings
        .filter((b) => b.TrangThaiLH === 'ChoXacNhan')
        .sort((a, b) =>
          String(a.GioBatDau || '').localeCompare(String(b.GioBatDau || ''))
        )[0] ||
      null;

    return {
      activeTotal,
      doneCount,
      servingCount,
      upcomingCount,
      nextBooking,
    };
  }, [sortedBookings]);

  const handleStatusChange = async (booking, nextStatus) => {
    setSubmittingId(booking.MaLH);
    setActionError('');
    try {
      const { data } = await api.patch(`/staff/bookings/${booking.MaLH}/status`, {
        trangThai: nextStatus,
      });
      const updated = data || { TrangThaiLH: nextStatus };
      setDataState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((item) =>
          item.MaLH === booking.MaLH ? { ...item, ...updated } : item
        ),
      }));
      silentRefetch();
      refreshPendingCount?.();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingId(null);
    }
  };

  const dayLabel =
    selectedDate === today
      ? 'hôm nay'
      : selectedDate === tomorrow
        ? 'ngày mai'
        : `ngày ${fmtDate(selectedDate)}`;

  return (
    <>
      <header className="db-page-head">
        <div>
          <h1 className="db-page-title">Lịch hẹn của tôi</h1>
          <p className="db-page-sub">
            Chỉ hiển thị lịch phục vụ được phân công cho bạn.
          </p>
        </div>

        <div className="db-filter-row" style={{ marginBottom: 0 }}>
          <div className="db-filter-group">
            <span className="db-filter-label" aria-hidden="true">
              &nbsp;
            </span>
            <div className="db-segmented">
              <button
                type="button"
                className={`db-seg-btn ${selectedDate === today ? 'active' : ''}`}
                onClick={() => setSelectedDate(today)}
              >
                Hôm nay
              </button>
              <button
                type="button"
                className={`db-seg-btn ${selectedDate === tomorrow ? 'active' : ''}`}
                onClick={() => setSelectedDate(tomorrow)}
              >
                Ngày mai
              </button>
            </div>
          </div>

          <div className="db-filter-group">
            <label className="db-filter-label" htmlFor="st-date">
              Chọn ngày
            </label>
            <input
              id="st-date"
              type="date"
              className="db-input"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
            />
          </div>
        </div>
      </header>

      {/* ================= 3 THẺ KPI THỢ CẮT ================= */}
      <section className="db-staff-kpi-grid" aria-label="Tổng quan ca làm">
        <div className="db-staff-kpi-cell">
          <div className="db-kpi-small-label">
            {selectedDate === today ? 'Khách hôm nay' : `Khách ${dayLabel}`}
          </div>
          <div className="db-kpi-num">
            {loading && sortedBookings.length === 0 ? '—' : kpi.activeTotal}
          </div>
          <p className="db-kpi-small-desc">
            {kpi.doneCount} đã xong · {kpi.servingCount} đang phục vụ ·{' '}
            {kpi.upcomingCount} sắp tới
          </p>
        </div>

        <div className="db-staff-kpi-cell">
          <div className="db-kpi-small-label">Khách tiếp theo</div>
          {kpi.nextBooking ? (
            <>
              <div className="db-staff-next-val">
                {hhmm(kpi.nextBooking.GioBatDau)} · {kpi.nextBooking.KhachHang}
              </div>
              <p className="db-kpi-small-desc">
                {formatServicesInline(kpi.nextBooking.DichVu) || 'Dịch vụ tại tiệm'}
              </p>
            </>
          ) : (
            <>
              <div className="db-staff-next-val" style={{ color: '#787169' }}>
                Không có khách chờ
              </div>
              <p className="db-kpi-small-desc">
                Chưa có lịch sắp tới trong ngày đã chọn.
              </p>
            </>
          )}
        </div>

        <div className="db-staff-kpi-cell">
          <div className="db-kpi-small-label">
            {selectedDate === today ? 'Ca trực hôm nay' : 'Khung giờ phục vụ'}
          </div>
          <div className="db-staff-shift-val">08:30 – 22:30</div>
          <p className="db-kpi-small-desc">
            {weekdayOf(selectedDate)}, {fmtDate(selectedDate)}
          </p>
        </div>
      </section>

      {error && (
        <div className="db-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="db-btn db-btn-sm db-btn-outline"
            onClick={() => {
              setActionError('');
              silentRefetch();
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ================= BẢNG LỊCH PHỤC VỤ ================= */}
      <div className="db-table-card">
        <div className="db-table-card-head">
          <h2 className="db-section-title">Lịch phục vụ {dayLabel}</h2>
          <span className="db-section-note">{sortedBookings.length} lịch</span>
        </div>

        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>Khung giờ</th>
                <th>Khách hàng</th>
                <th>Dịch vụ và ghi chú</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && sortedBookings.length === 0 ? (
                <tr>
                  <td colSpan="5" className="db-empty-cell">
                    Đang tải lịch phục vụ của bạn...
                  </td>
                </tr>
              ) : sortedBookings.length === 0 ? (
                <tr>
                  <td colSpan="5" className="db-empty-cell">
                    Bạn chưa có lịch hẹn nào được phân công trong ngày này.
                  </td>
                </tr>
              ) : (
                sortedBookings.map((b) => {
                  const statusMeta = BOOKING_STATUS_META[b.TrangThaiLH] || {
                    label: b.TrangThaiLH,
                    cls: 'muted',
                  };
                  const overdue = isBookingOverdue(b);
                  const isBusy = submittingId === b.MaLH;

                  return (
                    <tr key={b.MaLH}>
                      <td>
                        <div className="db-cell-main">
                          {hhmm(b.GioBatDau)} đến {hhmm(b.GioKetThucDK)}
                        </div>
                        <div className="db-cell-sub">#LH{b.MaLH}</div>
                      </td>

                      <td>
                        <div className="db-cell-main">{b.KhachHang}</div>
                        <div className="db-cell-sub">
                          {b.SDTKhach || '—'}
                          {b.HangKhach ? ` · ${b.HangKhach}` : ''}
                        </div>
                      </td>

                      <td>
                        <div className="db-cell-main" style={{ fontWeight: 500 }}>
                          {b.DichVu || 'Dịch vụ tại tiệm'}
                        </div>
                        {b.GhiChuKhach && (
                          <div className="db-cell-sub">
                            Ghi chú: &ldquo;{b.GhiChuKhach}&rdquo;
                          </div>
                        )}
                      </td>

                      <td>
                        <div>
                          <span className={`db-badge ${statusMeta.cls}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        {b.TrangThaiLH === 'DaXacNhan' && overdue && (
                          <div className="db-overdue-tag">
                            Quá giờ giữ chỗ, hạn {hhmm(b.hanGiuCho)}
                          </div>
                        )}
                        {b.TrangThaiLH === 'DaXacNhan' &&
                          !overdue &&
                          hhmm(b.hanGiuCho) !== '—' && (
                            <div className="db-cell-sub">
                              Đến trước {hhmm(b.hanGiuCho)}
                            </div>
                          )}
                      </td>

                      <td>
                        {b.TrangThaiLH === 'DaXacNhan' && (
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-outline"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(b, 'DangPhucVu')}
                          >
                            {isBusy ? 'Đang xử lý...' : 'Bắt đầu phục vụ'}
                          </button>
                        )}
                        {b.TrangThaiLH === 'DangPhucVu' && (
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-primary"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(b, 'HoanThanh')}
                          >
                            {isBusy ? 'Đang xử lý...' : 'Hoàn thành'}
                          </button>
                        )}
                        {b.TrangThaiLH === 'ChoXacNhan' && (
                          <span className="db-cell-sub">Chờ quản lý duyệt cọc</span>
                        )}
                        {b.TrangThaiLH === 'HoanThanh' && (
                          <span className="db-cell-sub">Đã xong</span>
                        )}
                        {b.TrangThaiLH === 'DaHuy' && (
                          <span className="db-cell-sub">Đã hủy</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================= LƯU Ý DÀNH CHO THỢ ================= */}
      <div className="db-info-banner">
        <strong>Lưu ý:</strong> Thợ chỉ bắt đầu phục vụ khi lịch đã được xác nhận cọc.
        Nếu khách đến trễ quá 30 phút hoặc cần đổi/hủy lịch, vui lòng báo Quản lý xử lý.
      </div>
    </>
  );
}

export default function StaffAppointments() {
  return (
    <DashboardLayout allowedRoles={['THOCAT']}>
      {({ refreshPendingCount }) => (
        <StaffAppointmentsContent refreshPendingCount={refreshPendingCount} />
      )}
    </DashboardLayout>
  );
}
