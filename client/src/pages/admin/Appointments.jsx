import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';
import {
  CancelBookingModal,
  CreateInvoiceModal,
  InvoiceDetailModal,
} from '../../components/admin/AdminModals';
import { addDays, fmtDate, fmtMoney, vnToday } from '../../utils/format';
import {
  BOOKING_STATUS_META,
  DEPOSIT_STATUS_META,
  fmtDateTimeShort,
  hhmm,
  isBookingOverdue,
  markLocalRefunded,
  readLocalRefundedIds,
} from '../../utils/adminHelpers';

const PAGE_SIZE = 10;

const DEPOSIT_PILLS = [
  { key: '', label: 'Tất cả' },
  { key: 'ChuaCoc', label: 'Chưa cọc' },
  { key: 'DaCoc', label: 'Đã cọc' },
  { key: 'CanHoan', label: 'Cần hoàn cọc' },
  { key: 'MatCoc', label: 'Mất cọc' },
];

const STATUS_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'ChoXacNhan', label: 'Chờ nhận cọc' },
  { key: 'DaXacNhan', label: 'Đã xác nhận' },
  { key: 'DangPhucVu', label: 'Đang phục vụ' },
  { key: 'HoanThanh', label: 'Hoàn thành' },
  { key: 'DaHuy', label: 'Đã hủy' },
];

function matchesBookingSearch(b, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const name = String(b.KhachHang || '').toLowerCase();
  const phone = String(b.SDTKhach || '').toLowerCase();
  const code = `#lh${b.MaLH}`;
  const idStr = String(b.MaLH);
  return (
    name.includes(q) ||
    phone.includes(q) ||
    code.includes(q) ||
    idStr.includes(q)
  );
}

function AppointmentsContent({ refreshPendingCount }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const isManager = user?.role === 'QUANLY' || user?.role === 'ADMIN';

  const today = useMemo(() => vnToday(), []);
  const tomorrow = useMemo(() => addDays(today, 1), [today]);

  const [dateFilter, setDateFilter] = useState(
    () => searchParams.get('date') || 'all'
  );
  const [maThoFilter, setMaThoFilter] = useState(
    () => searchParams.get('maTho') || ''
  );
  const [depositFilter, setDepositFilter] = useState(
    () => searchParams.get('deposit') || ''
  );
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get('status') || ''
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filterKey = `${dateFilter}|${statusFilter}|${depositFilter}|${maThoFilter}`;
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
    bookings: [],
    invoices: [],
    error: '',
  });
  const [barbers, setBarbers] = useState([]);
  const [actionError, setActionError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(null);
  const [refundedIds, setRefundedIds] = useState(() => readLocalRefundedIds());

  const [cancelTarget, setCancelTarget] = useState(null);
  const [createInvoiceBooking, setCreateInvoiceBooking] = useState(null);
  const [detailInvoiceState, setDetailInvoiceState] = useState(null);

  useEffect(() => {
    const endpoint = isManager ? '/admin/barbers' : '/barbers';
    api
      .get(endpoint)
      .then((res) => {
        if (Array.isArray(res.data)) setBarbers(res.data);
      })
      .catch(() => {
        // Không chặn trang lịch hẹn nếu danh sách thợ lỗi nhẹ
      });
  }, [isManager]);

  const buildBookingParams = useCallback(() => {
    const params = { date: dateFilter || 'all' };
    if (statusFilter) params.status = statusFilter;
    if (depositFilter) params.trangThaiCoc = depositFilter;
    if (isManager && maThoFilter) params.maTho = maThoFilter;
    return params;
  }, [dateFilter, statusFilter, depositFilter, maThoFilter, isManager]);

  useEffect(() => {
    let cancelled = false;
    const params = buildBookingParams();
    const reqs = [api.get('/staff/bookings', { params })];
    if (isManager) reqs.push(api.get('/staff/invoices'));

    Promise.all(reqs)
      .then(([bkRes, invRes]) => {
        if (cancelled) return;
        setDataState({
          key: filterKey,
          bookings: Array.isArray(bkRes.data) ? bkRes.data : [],
          invoices:
            invRes && Array.isArray(invRes.data) ? invRes.data : [],
          error: '',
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
  }, [filterKey, buildBookingParams, isManager]);

  // Refetch âm thầm sau thao tác: giữ nguyên bảng, trang hiện tại và vị trí cuộn
  const silentRefetch = useCallback(() => {
    const capturedKey = filterKeyRef.current;
    const params = buildBookingParams();
    const reqs = [api.get('/staff/bookings', { params })];
    if (isManager) reqs.push(api.get('/staff/invoices'));

    Promise.all(reqs)
      .then(([bkRes, invRes]) => {
        if (!mountedRef.current || filterKeyRef.current !== capturedKey) return;
        const nextBookings = Array.isArray(bkRes.data) ? bkRes.data : [];
        const nextInvoices =
          invRes && Array.isArray(invRes.data) ? invRes.data : [];
        setDataState({
          key: capturedKey,
          bookings: nextBookings,
          invoices: nextInvoices,
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên dữ liệu đã cập nhật tại chỗ nếu refetch nền gặp lỗi mạng tạm thời
      });
  }, [buildBookingParams, isManager]);

  // Tự làm mới danh sách mỗi 30 giây khi tab đang mở
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') silentRefetch();
    }, 30000);
    return () => clearInterval(id);
  }, [silentRefetch]);

  const loading = dataState.key !== filterKey;
  const bookings = useMemo(() => dataState.bookings, [dataState.bookings]);
  const invoices = useMemo(() => dataState.invoices, [dataState.invoices]);
  const error = actionError || dataState.error;

  const invoiceByMaLH = useMemo(() => {
    const map = {};
    for (const inv of invoices) {
      map[inv.MaLH] = inv;
    }
    return map;
  }, [invoices]);

  const filteredBookings = useMemo(() => {
    if (!search.trim()) return bookings;
    return bookings.filter((b) => matchesBookingSearch(b, search));
  }, [bookings, search]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedBookings = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBookings.slice(start, start + PAGE_SIZE);
  }, [filteredBookings, safePage]);

  const applyBookingUpdateInPlace = (sourceBooking, updatedFields) => {
    const merged = { ...sourceBooking, ...updatedFields };
    const mergedDeposit = merged.trangThaiCoc || merged.TrangThaiCoc;
    const stillMatches =
      (!statusFilter || merged.TrangThaiLH === statusFilter) &&
      (!depositFilter || mergedDeposit === depositFilter);

    const nextBookings = stillMatches
      ? bookings.map((item) =>
          item.MaLH === sourceBooking.MaLH ? merged : item
        )
      : bookings.filter((item) => item.MaLH !== sourceBooking.MaLH);

    setDataState((prev) => ({ ...prev, bookings: nextBookings }));

    if (!stillMatches) {
      const nextFilteredCount = nextBookings.filter((item) =>
        matchesBookingSearch(item, search)
      ).length;
      setPage((p) =>
        p > 1 && (p - 1) * PAGE_SIZE >= nextFilteredCount
          ? Math.max(1, p - 1)
          : p
      );
    }
  };

  const handleStatusChange = async (booking, nextStatus) => {
    setSubmittingAction({ id: booking.MaLH, action: nextStatus });
    setActionError('');
    try {
      const { data } = await api.patch(`/staff/bookings/${booking.MaLH}/status`, {
        trangThai: nextStatus,
      });
      applyBookingUpdateInPlace(booking, data || { TrangThaiLH: nextStatus });
      silentRefetch();
      refreshPendingCount?.();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleConfirmRefund = (booking) => {
    setRefundedIds(markLocalRefunded(booking.MaLH));
  };

  const startIdx =
    filteredBookings.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filteredBookings.length, safePage * PAGE_SIZE);

  return (
    <>
      <header className="db-page-head">
        <div>
          <h1 className="db-page-title">Lịch hẹn</h1>
          <p className="db-page-sub">
            Quản lý thấy toàn bộ lịch. Thợ cắt chỉ thấy lịch của mình.
          </p>
        </div>
        <button
          type="button"
          onClick={silentRefetch}
          style={{
            padding: '8px 16px',
            border: '1px solid #d8d2c4',
            background: '#fff',
            cursor: 'pointer',
          }}
        >
          Làm mới
        </button>
      </header>

      {/* ================= BỘ LỌC ================= */}
      <div className="db-filter-row">
        <div className="db-filter-group">
          <span className="db-filter-label">Ngày hẹn</span>
          <div className="db-segmented">
            <button
              type="button"
              className={`db-seg-btn ${dateFilter === today ? 'active' : ''}`}
              onClick={() => {
                setDateFilter(today);
                setPage(1);
              }}
            >
              Hôm nay
            </button>
            <button
              type="button"
              className={`db-seg-btn ${dateFilter === tomorrow ? 'active' : ''}`}
              onClick={() => {
                setDateFilter(tomorrow);
                setPage(1);
              }}
            >
              Ngày mai
            </button>
            <button
              type="button"
              className={`db-seg-btn ${dateFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setDateFilter('all');
                setPage(1);
              }}
            >
              Tất cả ngày
            </button>
          </div>
        </div>

        <div className="db-filter-group">
          <label className="db-filter-label" htmlFor="ap-date">
            Chọn ngày
          </label>
          <input
            id="ap-date"
            type="date"
            className="db-input"
            value={dateFilter === 'all' ? '' : dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value || 'all');
              setPage(1);
            }}
          />
        </div>

        {isManager && (
          <div className="db-filter-group">
            <label className="db-filter-label" htmlFor="ap-barber">
              Thợ
            </label>
            <select
              id="ap-barber"
              className="db-select"
              value={maThoFilter}
              onChange={(e) => {
                setMaThoFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả thợ</option>
              {barbers.map((b) => (
                <option key={b.MaTho} value={b.MaTho}>
                  {b.HoTen}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="db-filter-group">
          <label className="db-filter-label" htmlFor="ap-search">
            Tìm nhanh
          </label>
          <input
            id="ap-search"
            type="text"
            className="db-input db-input-search"
            placeholder="Tên khách, SĐT hoặc #LH..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="db-filter-row">
        <div className="db-filter-group">
          <span className="db-filter-label">Tình trạng cọc</span>
          <div className="db-segmented">
            {DEPOSIT_PILLS.map((pill) => (
              <button
                key={pill.key || 'all'}
                type="button"
                className={`db-seg-btn ${depositFilter === pill.key ? 'active' : ''}`}
                onClick={() => {
                  setDepositFilter(pill.key);
                  setPage(1);
                }}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="db-tabs" role="tablist" aria-label="Trạng thái lịch hẹn">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key || 'all'}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.key}
            className={`db-tab-btn ${statusFilter === tab.key ? 'active' : ''}`}
            onClick={() => {
              setStatusFilter(tab.key);
              setPage(1);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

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

      {/* ================= BẢNG LỊCH HẸN ================= */}
      <div className="db-table-card">
        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>Lịch hẹn</th>
                <th>Khách</th>
                <th>Dịch vụ và thợ</th>
                <th className="db-cell-num">Tiền</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="db-empty-cell">
                    Đang tải danh sách lịch hẹn...
                  </td>
                </tr>
              ) : pagedBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="db-empty-cell">
                    Không có lịch hẹn nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                pagedBookings.map((b) => {
                  const statusMeta = BOOKING_STATUS_META[b.TrangThaiLH] || {
                    label: b.TrangThaiLH,
                    cls: 'muted',
                  };
                  const depositKey = b.trangThaiCoc || b.TrangThaiCoc;
                  const depositMeta = DEPOSIT_STATUS_META[depositKey] || {
                    label: depositKey || '—',
                    cls: 'muted',
                  };
                  const tienCoc = Number(b.tienCoc ?? b.TienCoc ?? 0);
                  const overdue = isBookingOverdue(b);
                  const created = fmtDateTimeShort(b.ngayTao || b.NgayTaoLH);
                  const existingInvoice = invoiceByMaLH[b.MaLH];
                  const isBusy = submittingAction?.id === b.MaLH;
                  const busyAction = isBusy ? submittingAction.action : '';
                  const isRefundedLocally = refundedIds.includes(b.MaLH);

                  const showDepositBadge =
                    b.TrangThaiLH === 'DaHuy' &&
                    (depositKey === 'CanHoan' || depositKey === 'MatCoc');
                  const badgeToShow = showDepositBadge ? depositMeta : statusMeta;

                  return (
                    <tr key={b.MaLH}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className="db-id-tag">#LH{b.MaLH}</span>
                        <div className="db-cell-sub">{fmtDate(b.NgayHen)}</div>
                        <div className="db-cell-sub">
                          {hhmm(b.GioBatDau)} đến {hhmm(b.GioKetThucDK)}
                        </div>
                      </td>

                      <td>
                        <div className="db-cell-main">{b.KhachHang}</div>
                        <div className="db-cell-sub">{b.SDTKhach}</div>
                      </td>

                      <td>
                        <div className="db-cell-main">{b.DichVu}</div>
                        <div className="db-cell-sub">Thợ {b.ThoCat}</div>
                        {b.GhiChuKhach && (
                          <div className="db-cell-sub">Ghi chú: {b.GhiChuKhach}</div>
                        )}
                      </td>

                      <td className="db-cell-num">
                        <div className="db-cell-main">
                          {fmtMoney(b.TongTienTamTinh)}
                        </div>
                        <div className="db-cell-sub">Cọc {fmtMoney(tienCoc)}</div>
                      </td>

                      <td>
                        <span className={`db-badge ${badgeToShow.cls}`}>
                          {badgeToShow.label}
                        </span>

                        {b.TrangThaiLH === 'ChoXacNhan' && (
                          <div className="db-cell-sub">
                            Đặt lúc {created.time} {created.date}
                          </div>
                        )}

                        {b.TrangThaiLH === 'DaXacNhan' && !overdue && (
                          <div className="db-cell-sub">
                            Đến trước {hhmm(b.hanGiuCho)}
                          </div>
                        )}

                        {overdue && (
                          <div>
                            <span className="db-overdue-tag">
                              Quá giờ giữ chỗ, hạn {hhmm(b.hanGiuCho)}
                            </span>
                          </div>
                        )}

                        {b.TrangThaiLH === 'HoanThanh' && (
                          <div className="db-cell-sub">
                            {existingInvoice
                              ? `Đã lập hóa đơn #HD${existingInvoice.MaHD}`
                              : 'Chưa lập hóa đơn'}
                          </div>
                        )}

                        {b.TrangThaiLH === 'DaHuy' && depositKey === 'CanHoan' && (
                          <div className="db-refund-due">
                            {isRefundedLocally
                              ? `Đã xác nhận hoàn ${fmtMoney(tienCoc)}`
                              : `Hoàn ${fmtMoney(tienCoc)} (ngoài hệ thống)`}
                          </div>
                        )}

                        {b.TrangThaiLH === 'DaHuy' && depositKey === 'MatCoc' && (
                          <div className="db-cell-sub">
                            Khách đến trễ quá 30 phút
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="db-actions-cell">
                          {isManager && b.TrangThaiLH === 'ChoXacNhan' && (
                            <>
                              <button
                                type="button"
                                className="db-btn db-btn-sm db-btn-gold"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(b, 'DaXacNhan')}
                              >
                                {busyAction === 'DaXacNhan'
                                  ? 'Đang xử lý...'
                                  : 'Xác nhận đã nhận cọc'}
                              </button>
                              <button
                                type="button"
                                className="db-btn db-btn-sm db-btn-outline"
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
                                className="db-btn db-btn-sm db-btn-outline"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(b, 'DangPhucVu')}
                              >
                                {busyAction === 'DangPhucVu'
                                  ? 'Đang xử lý...'
                                  : 'Bắt đầu phục vụ'}
                              </button>
                              {isManager && (
                                <button
                                  type="button"
                                  className="db-btn db-btn-sm db-btn-outline"
                                  disabled={isBusy}
                                  onClick={() => setCancelTarget(b)}
                                >
                                  Hủy lịch
                                </button>
                              )}
                            </>
                          )}

                          {b.TrangThaiLH === 'DangPhucVu' && (
                            <button
                              type="button"
                              className="db-btn db-btn-sm db-btn-primary"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(b, 'HoanThanh')}
                            >
                              {busyAction === 'HoanThanh'
                                ? 'Đang xử lý...'
                                : 'Hoàn thành'}
                            </button>
                          )}

                          {isManager &&
                            b.TrangThaiLH === 'HoanThanh' &&
                            (existingInvoice ? (
                              <button
                                type="button"
                                className="db-btn db-btn-sm db-btn-outline"
                                onClick={() =>
                                  setDetailInvoiceState({ invoice: existingInvoice })
                                }
                              >
                                Xem hóa đơn
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="db-btn db-btn-sm db-btn-primary"
                                onClick={() => setCreateInvoiceBooking(b)}
                              >
                                Lập hóa đơn
                              </button>
                            ))}

                          {isManager &&
                            b.TrangThaiLH === 'DaHuy' &&
                            depositKey === 'CanHoan' &&
                            (isRefundedLocally ? (
                              <span className="db-cell-sub" style={{ marginTop: 0 }}>
                                Đã hoàn cọc (ngoài hệ thống)
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="db-btn db-btn-sm db-btn-outline"
                                onClick={() => handleConfirmRefund(b)}
                              >
                                Xác nhận hoàn cọc
                              </button>
                            ))}

                          {b.TrangThaiLH === 'DaHuy' && depositKey === 'MatCoc' && (
                            <span className="db-cell-sub" style={{ marginTop: 0 }}>
                              Tiệm giữ {fmtMoney(tienCoc)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="db-table-footer">
          <span>
            Hiển thị {startIdx} đến {endIdx} trên {filteredBookings.length} lịch hẹn
          </span>
          <div className="db-pagination">
            <button
              type="button"
              className="db-btn db-btn-sm db-btn-outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </button>
            <button
              type="button"
              className="db-btn db-btn-sm db-btn-outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Trang sau
            </button>
          </div>
        </div>
      </div>

      <div className="db-info-banner">
        <strong>Nhắc nhanh.</strong> Lịch chỉ giữ chỗ sau khi bạn xác nhận đã nhận cọc. Mốc giữ chỗ là giờ hẹn cộng 30 phút. Quá mốc mà khách chưa đến, hủy lịch và chọn không hoàn cọc.
      </div>

      {cancelTarget && (
        <CancelBookingModal
          booking={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSuccess={(updated) => {
            const target = cancelTarget;
            setCancelTarget(null);
            applyBookingUpdateInPlace(target, updated || { TrangThaiLH: 'DaHuy' });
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
                invoices: [createdInv, ...prev.invoices.filter((i) => i.MaLH !== createdInv.MaLH)],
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
    </>
  );
}

export default function Appointments() {
  return (
    <DashboardLayout allowedRoles={['QUANLY', 'ADMIN']}>
      {({ refreshPendingCount }) => (
        <AppointmentsContent refreshPendingCount={refreshPendingCount} />
      )}
    </DashboardLayout>
  );
}
