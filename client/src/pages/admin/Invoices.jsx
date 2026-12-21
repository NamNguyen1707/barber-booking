import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api, { errMsg } from '../../api/client';
import DashboardLayout from '../../components/DashboardLayout';
import {
  CreateInvoiceModal,
  InvoiceDetailModal,
  WalkInInvoiceModal,
} from '../../components/admin/AdminModals';
import { fmtDate, fmtMoney } from '../../utils/format';
import {
  PAYMENT_METHOD_LABELS,
  dateOnly,
  fmtDateTimeShort,
  hhmm,
} from '../../utils/adminHelpers';

const PAGE_SIZE = 7;

export default function Invoices() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filterKey = `${from}|${to}`;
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
    invoices: [],
    invoicedIds: new Set(),
    completedBookings: [],
    error: '',
  });

  const [createBooking, setCreateBooking] = useState(null);
  const [detailInvoice, setDetailInvoice] = useState(null);
  const [showWalkIn, setShowWalkIn] = useState(false);

  const fetchInvoicesBundle = useCallback(() => {
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;

    const hasDateFilter = Boolean(from || to);
    const reqs = [
      api.get('/staff/invoices', { params }),
      api.get('/staff/bookings', { params: { date: 'all', status: 'HoanThanh' } }),
    ];
    if (hasDateFilter) {
      reqs.push(api.get('/staff/invoices'));
    }
    return Promise.all(reqs);
  }, [from, to]);

  useEffect(() => {
    let cancelled = false;
    fetchInvoicesBundle()
      .then(([invRes, completedRes, allInvRes]) => {
        if (cancelled) return;
        const filteredList = Array.isArray(invRes.data) ? invRes.data : [];
        const fullList =
          allInvRes && Array.isArray(allInvRes.data) ? allInvRes.data : filteredList;
        setDataState({
          key: filterKey,
          invoices: filteredList,
          invoicedIds: new Set(fullList.map((i) => i.MaLH)),
          completedBookings: Array.isArray(completedRes.data) ? completedRes.data : [],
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
  }, [filterKey, fetchInvoicesBundle]);

  // Refetch âm thầm sau khi lập hóa đơn: giữ nguyên bảng, trang hiện tại và vị trí cuộn
  const silentRefetch = useCallback(() => {
    const capturedKey = filterKeyRef.current;
    fetchInvoicesBundle()
      .then(([invRes, completedRes, allInvRes]) => {
        if (!mountedRef.current || filterKeyRef.current !== capturedKey) return;
        const filteredList = Array.isArray(invRes.data) ? invRes.data : [];
        const fullList =
          allInvRes && Array.isArray(allInvRes.data) ? allInvRes.data : filteredList;
        setDataState({
          key: capturedKey,
          invoices: filteredList,
          invoicedIds: new Set(fullList.map((i) => i.MaLH)),
          completedBookings: Array.isArray(completedRes.data) ? completedRes.data : [],
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên state tại chỗ nếu refetch nền gặp lỗi mạng tạm thời
      });
  }, [fetchInvoicesBundle]);

  const loading = dataState.key !== filterKey;
  const invoices = useMemo(() => dataState.invoices, [dataState.invoices]);
  const invoicedIds = dataState.invoicedIds;
  const completedBookings = useMemo(
    () => dataState.completedBookings,
    [dataState.completedBookings]
  );
  const error = dataState.error;

  const filteredInvoices = useMemo(() => {
    const phoneQuery = search.replace(/[\s.+-]/g, '');
    if (!phoneQuery) return invoices;
    return invoices.filter((inv) =>
      String(inv.SDTKhach || '')
        .replace(/[\s.+-]/g, '')
        .includes(phoneQuery)
    );
  }, [invoices, search]);

  const pendingBookings = useMemo(
    () => completedBookings.filter((b) => !invoicedIds.has(b.MaLH)),
    [completedBookings, invoicedIds]
  );

  const totalRevenue = useMemo(
    () =>
      filteredInvoices.reduce(
        (sum, inv) => sum + (Number(inv.ThanhTien) || 0),
        0
      ),
    [filteredInvoices]
  );

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedInvoices = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredInvoices.slice(start, start + PAGE_SIZE);
  }, [filteredInvoices, safePage]);

  const startIdx =
    filteredInvoices.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filteredInvoices.length, safePage * PAGE_SIZE);

  return (
    <DashboardLayout allowedRoles={['QUANLY', 'ADMIN']}>
      <header className="db-page-head">
        <div>
          <h1 className="db-page-title">Hóa đơn</h1>
          <button
            type="button"
            className="db-btn db-btn-primary"
            style={{ marginTop: 8 }}
            onClick={() => setShowWalkIn(true)}
          >
            + Tạo hóa đơn tại quầy
          </button>
        </div>

        <div className="db-filter-row" style={{ marginBottom: 0 }}>
          <div className="db-filter-group">
            <label className="db-filter-label" htmlFor="inv-from">
              Thanh toán từ ngày
            </label>
            <input
              id="inv-from"
              type="date"
              className="db-input"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="db-filter-group">
            <label className="db-filter-label" htmlFor="inv-to">
              Đến ngày
            </label>
            <input
              id="inv-to"
              type="date"
              className="db-input"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="db-filter-group">
            <label className="db-filter-label" htmlFor="inv-search">
              Tìm theo SĐT khách
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <input
                id="inv-search"
                type="text"
                inputMode="tel"
                className="db-input db-input-search"
                placeholder="Nhập số điện thoại..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  className="db-btn db-btn-sm db-btn-outline"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                >
                  Xóa
                </button>
              )}
            </div>
          </div>

          {(from || to) && (
            <button
              type="button"
              className="db-btn db-btn-outline"
              onClick={() => {
                setFrom('');
                setTo('');
                setPage(1);
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="db-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="db-btn db-btn-sm db-btn-outline"
            onClick={silentRefetch}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ================= CHỜ LẬP HÓA ĐƠN ================= */}
      <div className="db-section-head">
        <h2 className="db-section-title">Chờ lập hóa đơn</h2>
        <span className="db-section-note">
          Lịch đã hoàn thành nhưng chưa có hóa đơn
        </span>
      </div>

      {pendingBookings.length === 0 ? (
        <div className="db-card" style={{ padding: '1rem 1.25rem' }}>
          <span className="db-section-note">
            Không có lịch hoàn thành nào đang chờ lập hóa đơn.
          </span>
        </div>
      ) : (
        <div className="db-pending-list">
          {pendingBookings.map((b) => {
            const total = Number(b.TongTienTamTinh) || 0;
            const deposit = Number(b.tienCoc ?? b.TienCoc ?? 0);
            const remainEst = Math.max(0, total - deposit);
            return (
              <div key={b.MaLH} className="db-pending-item">
                <div className="db-pending-left">
                  <span className="db-id-tag">#LH{b.MaLH}</span>
                  <div>
                    <div className="db-cell-main">{b.KhachHang}</div>
                    <div className="db-cell-sub">
                      {b.DichVu}, thợ {b.ThoCat}, xong lúc {hhmm(b.GioBatDau)} ({fmtDate(b.NgayHen)}). Khách còn phải trả {fmtMoney(remainEst)}.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="db-btn db-btn-primary"
                  onClick={() => setCreateBooking(b)}
                >
                  Lập hóa đơn
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= HÓA ĐƠN ĐÃ LẬP ================= */}
      <div className="db-section-head">
        <h2 className="db-section-title">Hóa đơn đã lập</h2>
        <span className="db-section-note">
          {from || to
            ? `${from ? fmtDate(from) : 'Đầu kỳ'} đến ${to ? fmtDate(to) : 'hiện tại'}`
            : 'Tất cả thời gian'}
        </span>
      </div>

      <div className="db-grid-2" style={{ marginBottom: '1rem' }}>
        <div className="db-card">
          <div className="db-kpi-small-label">Số hóa đơn</div>
          <div className="db-kpi-num">
            {loading ? '—' : filteredInvoices.length}
          </div>
        </div>

        <div className="db-card">
          <div className="db-kpi-small-label">Thành tiền (doanh thu)</div>
          <div className="db-kpi-num gold">
            {loading ? '—' : fmtMoney(totalRevenue)}
          </div>
          <p className="db-kpi-small-desc">
            Tính trên toàn bộ thành tiền, gồm cả phần khách đã cọc.
          </p>
        </div>
      </div>

      <div className="db-table-card">
        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>Hóa đơn</th>
                <th>Khách</th>
                <th>Thanh toán lúc</th>
                <th className="db-cell-num">Tiền dịch vụ</th>
                <th className="db-cell-num">Giảm giá</th>
                <th className="db-cell-num">Thành tiền</th>
                <th className="db-cell-num">Đã trừ cọc</th>
                <th className="db-cell-num">Khách đã trả nốt</th>
                <th>Hình thức</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="db-empty-cell">
                    Đang tải danh sách hóa đơn...
                  </td>
                </tr>
              ) : pagedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="db-empty-cell">
                    {search.trim()
                      ? 'Không tìm thấy hóa đơn nào theo số điện thoại này.'
                      : 'Chưa có hóa đơn nào trong khoảng thời gian này.'}
                  </td>
                </tr>
              ) : (
                pagedInvoices.map((inv) => {
                  const dt = fmtDateTimeShort(inv.NgayThanhToan);
                  return (
                    <tr key={inv.MaHD}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className="db-id-tag">#HD{inv.MaHD}</span>
                        <div className="db-cell-sub">Lịch #LH{inv.MaLH}</div>
                      </td>
                      <td>
                        <div className="db-cell-main">{inv.KhachHang}</div>
                        <div className="db-cell-sub">{inv.SDTKhach}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{dt.time}</div>
                        <div className="db-cell-sub">{dt.date}</div>
                      </td>
                      <td className="db-cell-num">{fmtMoney(inv.TongTienDV)}</td>
                      <td className="db-cell-num">{fmtMoney(inv.GiamGia)}</td>
                      <td className="db-cell-num">
                        <strong>{fmtMoney(inv.ThanhTien)}</strong>
                      </td>
                      <td className="db-cell-num">{fmtMoney(inv.TienCocDaTru)}</td>
                      <td className="db-cell-num">{fmtMoney(inv.SoTienConLai)}</td>
                      <td>
                        {PAYMENT_METHOD_LABELS[inv.PhuongThucTT] || inv.PhuongThucTT}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="db-btn db-btn-sm db-btn-outline"
                          onClick={() => setDetailInvoice(inv)}
                        >
                          Xem
                        </button>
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
            Hiển thị {startIdx} đến {endIdx} trên {filteredInvoices.length} hóa đơn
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

      {createBooking && (
        <CreateInvoiceModal
          booking={createBooking}
          onClose={() => setCreateBooking(null)}
          onSuccess={(createdInv) => {
            setCreateBooking(null);
            if (createdInv) {
              const invDate = dateOnly(createdInv.NgayThanhToan);
              const inRange =
                (!from || !invDate || invDate >= from) &&
                (!to || !invDate || invDate <= to);
              setDataState((prev) => {
                const nextIds = new Set(prev.invoicedIds);
                nextIds.add(createdInv.MaLH);
                const nextInvoices = inRange
                  ? [
                      createdInv,
                      ...prev.invoices.filter((i) => i.MaHD !== createdInv.MaHD),
                    ]
                  : prev.invoices;
                return {
                  ...prev,
                  invoicedIds: nextIds,
                  invoices: nextInvoices,
                };
              });
            }
            silentRefetch();
            setDetailInvoice(createdInv);
          }}
        />
      )}
       {showWalkIn && (
        <WalkInInvoiceModal
          onClose={() => setShowWalkIn(false)}
          onSuccess={(createdInv) => {
            setShowWalkIn(false);
            silentRefetch();
            setDetailInvoice(createdInv);
          }}
        />
      )}
      {detailInvoice && (
        <InvoiceDetailModal
          invoice={detailInvoice}
          onClose={() => setDetailInvoice(null)}
        />
      )}
    </DashboardLayout>
  );
}
