import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { addMinutes, fmtDate, fmtMoney } from '../utils/format';
import './MyBookings.css';

const dateOnly = (val) => (val ? String(val).slice(0, 10) : '');
const hhmm = (val) => (val ? String(val).slice(0, 5) : '—');
const MEMBER_TIER_LABELS = {
  THUONG: 'Thường',
  BAC: 'Bạc',
  VANG: 'Vàng',
  VIP: 'VIP',
};

function readLocalRefundedIds() {
  try {
    const raw = localStorage.getItem('gentcut_refunded_local');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

const TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'ChoXacNhan', label: 'Chờ nhận cọc' },
  { key: 'DaXacNhan', label: 'Đã xác nhận' },
  { key: 'HoanThanh', label: 'Hoàn thành' },
  { key: 'DaHuy', label: 'Đã hủy' },
];

function formatServicesPlus(dichVu = '') {
  return (
    String(dichVu)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' + ') || 'Dịch vụ tại tiệm'
  );
}

function fmtDayMonth(dateStr) {
  if (!dateStr) return '';
  const [, m, d] = String(dateStr).slice(0, 10).split('-');
  return m && d ? `${d}/${m}` : fmtDate(dateStr);
}

function getHoursUntilBooking(booking) {
  const d = dateOnly(booking?.NgayHen);
  const t = hhmm(booking?.GioBatDau);
  if (!d || t === '—') return null;
  const targetMs = new Date(`${d}T${t}:00+07:00`).getTime();
  if (Number.isNaN(targetMs)) return null;
  return (targetMs - Date.now()) / 3600000;
}

function statusPillForCustomer(status) {
  switch (status) {
    case 'ChoXacNhan':
      return { label: 'Chờ nhận cọc', cls: 'amber' };
    case 'DaXacNhan':
      return { label: 'Đã xác nhận', cls: 'green' };
    case 'DangPhucVu':
      return { label: 'Đang phục vụ', cls: 'blue' };
    case 'HoanThanh':
      return { label: 'Hoàn thành', cls: 'dark' };
    case 'DaHuy':
      return { label: 'Đã hủy', cls: 'red' };
    default:
      return { label: status || '—', cls: 'dark' };
  }
}

export default function MyBookings() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('');

  const isCustomer = user?.role === 'KHACHHANG';
  const filterKey = user?.id || 'anon';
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
    error: '',
  });

  const [qrTarget, setQrTarget] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const refundedLocalIds = useMemo(() => readLocalRefundedIds(), []);

  useEffect(() => {
    if (!isCustomer) return undefined;
    let cancelled = false;
    api
      .get('/bookings/me')
      .then((res) => {
        if (cancelled) return;
        setDataState({
          key: filterKey,
          bookings: Array.isArray(res.data) ? res.data : [],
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
  }, [isCustomer, filterKey]);

  // Refetch âm thầm sau khi hủy lịch: không bật lại màn hình tải
  const silentRefetch = useCallback(() => {
    if (!isCustomer) return;
    const capturedKey = filterKeyRef.current;
    api
      .get('/bookings/me')
      .then((res) => {
        if (!mountedRef.current || filterKeyRef.current !== capturedKey) return;
        setDataState({
          key: capturedKey,
          bookings: Array.isArray(res.data) ? res.data : [],
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên dữ liệu đã cập nhật tại chỗ nếu refetch nền gặp lỗi mạng tạm thời
      });
  }, [isCustomer]);

  const counts = useMemo(() => {
    const c = {
      all: dataState.bookings.length,
      ChoXacNhan: 0,
      DaXacNhan: 0,
      HoanThanh: 0,
      DaHuy: 0,
    };
    for (const b of dataState.bookings) {
      if (b.TrangThaiLH === 'ChoXacNhan') c.ChoXacNhan += 1;
      else if (b.TrangThaiLH === 'DaXacNhan' || b.TrangThaiLH === 'DangPhucVu') {
        c.DaXacNhan += 1;
      } else if (b.TrangThaiLH === 'HoanThanh') c.HoanThanh += 1;
      else if (b.TrangThaiLH === 'DaHuy') c.DaHuy += 1;
    }
    return c;
  }, [dataState.bookings]);

  const visibleBookings = useMemo(() => {
    if (!activeTab) return dataState.bookings;
    if (activeTab === 'DaXacNhan') {
      return dataState.bookings.filter(
        (b) => b.TrangThaiLH === 'DaXacNhan' || b.TrangThaiLH === 'DangPhucVu'
      );
    }
    return dataState.bookings.filter((b) => b.TrangThaiLH === activeTab);
  }, [dataState.bookings, activeTab]);

  // Bảo vệ route sau khi khai báo hook
  if (!user) {
    return <Navigate to="/login" state={{ from: '/my-bookings' }} replace />;
  }
  if (!isCustomer) {
    return <Navigate to="/" replace />;
  }

  const loading = dataState.key !== filterKey;

  const handleCopy = async (field, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((cur) => (cur === field ? '' : cur));
      }, 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const targetId = cancelTarget.MaLH;
    setCancelBusy(true);
    setCancelError('');
    try {
      const { data } = await api.patch(`/bookings/${targetId}/cancel`);
      const updated = data?.booking || {};
      setDataState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((item) =>
          item.MaLH === targetId
            ? {
                ...item,
                ...updated,
                TrangThaiLH: updated.TrangThaiLH || 'DaHuy',
                TrangThaiCoc: updated.TrangThaiCoc ?? item.TrangThaiCoc,
                trangThaiCoc:
                  updated.trangThaiCoc ?? updated.TrangThaiCoc ?? item.trangThaiCoc,
              }
            : item
        ),
      }));
      setCancelTarget(null);
      silentRefetch();
    } catch (err) {
      setCancelError(errMsg(err));
    } finally {
      setCancelBusy(false);
    }
  };

  const qrInfo = qrTarget?.qr || {};
  const qrAccountNo = qrInfo.soTaiKhoan || '';
  const qrBankName = qrInfo.nganHang || 'MB Bank';
  const qrAccountName = qrInfo.chuTaiKhoan || 'GENT CUT BARBERSHOP';
  const qrDeposit = Number(qrInfo.soTien ?? qrTarget?.tienCoc ?? qrTarget?.TienCoc ?? 0);
  const qrContent =
    qrInfo.noiDung || (qrTarget ? `GENTCUT LH${qrTarget.MaLH}` : '');

  return (
    <div className="myb-page">
      <SiteHeader />

      <main className="myb-main">
        <header className="myb-head">
          <div>
            <h1 className="myb-title">Lịch hẹn của tôi</h1>
            <p className="myb-sub">
              Tiệm giữ chỗ tối đa 30 phút kể từ giờ hẹn. Hủy trước giờ hẹn ít nhất
              2 giờ để được hoàn 100% tiền cọc.
            </p>
          </div>

          <Link to="/booking" className="myb-btn myb-btn-primary">
            + Đặt lịch mới
          </Link>
        </header>

        <div className="myb-tabs" role="tablist" aria-label="Lọc lịch hẹn">
          {TABS.map((tab) => {
            const count = tab.key ? counts[tab.key] || 0 : counts.all;
            return (
              <button
                key={tab.key || 'all'}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`myb-tab ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        {dataState.error && (
          <div className="myb-error-banner" role="alert">
            <span>{dataState.error}</span>
            <button
              type="button"
              className="myb-btn myb-btn-outline"
              onClick={silentRefetch}
            >
              Thử lại
            </button>
          </div>
        )}

        {loading && dataState.bookings.length === 0 ? (
          <div className="myb-empty-card">Đang tải danh sách lịch hẹn của bạn...</div>
        ) : visibleBookings.length === 0 ? (
          <div className="myb-empty-card">
            <p>
              {activeTab
                ? 'Không có lịch hẹn nào ở trạng thái này.'
                : 'Bạn chưa có lịch hẹn nào tại GENT CUT.'}
            </p>
            <Link to="/booking" className="myb-btn myb-btn-primary">
              + Đặt lịch mới
            </Link>
          </div>
        ) : (
          <div className="myb-list">
            {visibleBookings.map((b) => {
              const statusMeta = statusPillForCustomer(b.TrangThaiLH);
              const depositKey = b.trangThaiCoc || b.TrangThaiCoc;
              const tienCoc = Number(b.tienCoc ?? b.TienCoc ?? 0);
              const startHHMM = hhmm(b.GioBatDau);
              const endHHMM = hhmm(b.GioKetThucDK);
              const holdLimit = hhmm(b.hanGiuCho);
              const freeCancelCutoff =
                startHHMM !== '—' ? addMinutes(startHHMM, -120) : '';
              const showDepositFocus =
                b.TrangThaiLH === 'ChoXacNhan' ||
                b.TrangThaiLH === 'DaXacNhan' ||
                b.TrangThaiLH === 'DangPhucVu';

              const showRefundedBadge =
                b.TrangThaiLH === 'DaHuy' && depositKey === 'CanHoan';
              const isMarkedRefunded = refundedLocalIds.includes(b.MaLH);

              return (
                <article key={b.MaLH} className="myb-card">
                  <div className="myb-card-top">
                    <div className="myb-card-info">
                      <span className="myb-id-tag">#LH{b.MaLH}</span>
                      <h2 className="myb-card-services">
                        {formatServicesPlus(b.DichVu)}
                      </h2>
                      <p className="myb-meta">
                        Thợ: <strong>{b.ThoCat || '—'}</strong>
                      </p>
                      <p className="myb-meta">
                        Hạng thành viên:{' '}
                        <strong>{MEMBER_TIER_LABELS[b.HangKhach] || 'Thường'}</strong>
                      </p>
                      <p className="myb-meta">
                        <strong>{fmtDate(b.NgayHen)}</strong>, {startHHMM} –{' '}
                        {endHHMM}
                      </p>
                      {b.GhiChuKhach && (
                        <p className="myb-note">
                          Ghi chú: &ldquo;{b.GhiChuKhach}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="myb-card-right">
                      {showDepositFocus ? (
                        <>
                          <span className="myb-deposit-label">Tiền cọc 30%</span>
                          <div className="myb-deposit-big">
                            {fmtMoney(tienCoc)}
                          </div>
                          <span className="myb-total-small">
                            Tổng {fmtMoney(b.TongTienTamTinh)}
                          </span>
                        </>
                      ) : (
                        <div className="myb-total-big">
                          {fmtMoney(b.TongTienTamTinh)}
                        </div>
                      )}

                      <div className="myb-badges">
                        <span className={`myb-badge ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>

                        {(b.TrangThaiLH === 'DaXacNhan' ||
                          b.TrangThaiLH === 'DangPhucVu') &&
                          depositKey === 'DaCoc' && (
                            <span className="myb-badge green">Đã cọc</span>
                          )}

                        {showRefundedBadge && (
                          <span className="myb-badge purple">
                            {isMarkedRefunded ? 'Đã hoàn cọc' : 'Chờ hoàn cọc'}
                          </span>
                        )}

                        {b.TrangThaiLH === 'DaHuy' && depositKey === 'MatCoc' && (
                          <span className="myb-badge red">Mất cọc</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {b.TrangThaiLH === 'ChoXacNhan' && (
                    <div className="myb-card-strip">
                      Chuyển khoản cọc để giữ chỗ. Lịch chỉ được giữ sau khi tiệm
                      xác nhận đã nhận cọc.
                    </div>
                  )}

                  {b.TrangThaiLH === 'DaXacNhan' && (
                    <div className="myb-card-strip">
                      Đã giữ chỗ. Quý khách vui lòng đến trước{' '}
                      {holdLimit !== '—' ? holdLimit : startHHMM}.
                    </div>
                  )}

                  {b.TrangThaiLH === 'DangPhucVu' && (
                    <div className="myb-card-strip">
                      Tiệm đang phục vụ quý khách. Chúc quý khách trải nghiệm hài
                      lòng.
                    </div>
                  )}

                  {b.TrangThaiLH === 'DaHuy' && b.thongBaoHoanCoc && (
                    <div className="myb-card-strip">{b.thongBaoHoanCoc}</div>
                  )}

                  {(b.TrangThaiLH === 'ChoXacNhan' ||
                    b.TrangThaiLH === 'DaXacNhan') && (
                    <div className="myb-card-actions">
                      {b.TrangThaiLH === 'ChoXacNhan' && (
                        <button
                          type="button"
                          className="myb-btn myb-btn-primary"
                          onClick={() => {
                            setCopiedField('');
                            setQrTarget(b);
                          }}
                        >
                          Xem mã QR cọc
                        </button>
                      )}

                      <button
                        type="button"
                        className="myb-btn myb-btn-outline"
                        onClick={() => {
                          setCancelError('');
                          setCancelTarget(b);
                        }}
                      >
                        Hủy lịch
                      </button>

                      {b.TrangThaiLH === 'DaXacNhan' && freeCancelCutoff && (
                        <span className="myb-cancel-hint">
                          Hủy trước {freeCancelCutoff} ngày{' '}
                          {fmtDayMonth(b.NgayHen)} để được hoàn 100% cọc.
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />

      {/* ================= MODAL MÃ QR ĐẶT CỌC ================= */}
      {qrTarget && (
        <div
          className="myb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Mã QR thanh toán tiền cọc"
          onClick={() => setQrTarget(null)}
        >
          <div className="myb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="myb-modal-head">
              <div>
                <h2 className="myb-modal-title">Thanh toán cọc qua VietQR</h2>
                <p className="myb-meta" style={{ marginTop: '0.25rem' }}>
                  Mã lịch <strong>#LH{qrTarget.MaLH}</strong> ·{' '}
                  {formatServicesPlus(qrTarget.DichVu)}
                </p>
              </div>
              <button
                type="button"
                className="myb-modal-close"
                aria-label="Đóng"
                onClick={() => setQrTarget(null)}
              >
                ✕
              </button>
            </div>

            <div className="myb-qr-layout">
              <div className="myb-qr-col">
                <div className="myb-qr-frame">
                  {qrInfo.url && qrAccountNo ? (
                    <img
                      src={qrInfo.url}
                      alt="Mã QR chuyển khoản cọc Gent Cut"
                      className="myb-qr-img"
                    />
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: '#787169' }}>
                      Tiệm chưa cấu hình tài khoản nhận cọc
                    </span>
                  )}
                </div>
                <span className="myb-qr-caption">Quét mã bằng app ngân hàng</span>
              </div>

              <div className="myb-bank-rows">
                <div className="myb-bank-row">
                  <span className="myb-bank-label">Ngân hàng</span>
                  <span className="myb-bank-val-wrap">{qrBankName}</span>
                </div>

                <div className="myb-bank-row">
                  <span className="myb-bank-label">Số tài khoản</span>
                  <div className="myb-bank-val-wrap">
                    <span
                      style={
                        !qrAccountNo
                          ? { color: '#787169', fontWeight: 400 }
                          : undefined
                      }
                    >
                      {qrAccountNo || 'Chưa cung cấp'}
                    </span>
                    {qrAccountNo && (
                      <button
                        type="button"
                        className={`myb-copy-btn ${
                          copiedField === 'stk' ? 'copied' : ''
                        }`}
                        onClick={() => handleCopy('stk', qrAccountNo)}
                      >
                        {copiedField === 'stk' ? 'Đã copy' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="myb-bank-row">
                  <span className="myb-bank-label">Chủ tài khoản</span>
                  <span className="myb-bank-val-wrap">{qrAccountName}</span>
                </div>

                <div className="myb-bank-row">
                  <span className="myb-bank-label">Số tiền cọc</span>
                  <div className="myb-bank-val-wrap">
                    <span style={{ color: '#8b6209' }}>{fmtMoney(qrDeposit)}</span>
                    <button
                      type="button"
                      className={`myb-copy-btn ${
                        copiedField === 'tien' ? 'copied' : ''
                      }`}
                      onClick={() => handleCopy('tien', String(qrDeposit))}
                    >
                      {copiedField === 'tien' ? 'Đã copy' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="myb-bank-row">
                  <span className="myb-bank-label">Nội dung</span>
                  <div className="myb-bank-val-wrap">
                    <span style={{ fontFamily: 'monospace' }}>{qrContent}</span>
                    <button
                      type="button"
                      className={`myb-copy-btn ${
                        copiedField === 'nd' ? 'copied' : ''
                      }`}
                      onClick={() => handleCopy('nd', qrContent)}
                    >
                      {copiedField === 'nd' ? 'Đã copy' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="myb-policy-box neutral">
              Chuyển khoản đúng nội dung <strong>{qrContent}</strong> để tiệm xác
              nhận giữ chỗ cho bạn.
            </div>

            <div className="myb-modal-actions">
              <button
                type="button"
                className="myb-btn myb-btn-outline"
                onClick={() => setQrTarget(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL HỦY LỊCH ================= */}
      {cancelTarget && (
        <div
          className="myb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận hủy lịch hẹn"
          onClick={() => !cancelBusy && setCancelTarget(null)}
        >
          <div className="myb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="myb-modal-head">
              <div>
                <h2 className="myb-modal-title">
                  Hủy lịch hẹn #LH{cancelTarget.MaLH}
                </h2>
                <p className="myb-meta" style={{ marginTop: '0.25rem' }}>
                  {formatServicesPlus(cancelTarget.DichVu)} · Thợ{' '}
                  {cancelTarget.ThoCat} · {fmtDate(cancelTarget.NgayHen)} lúc{' '}
                  {hhmm(cancelTarget.GioBatDau)}
                </p>
              </div>
              <button
                type="button"
                className="myb-modal-close"
                aria-label="Đóng"
                disabled={cancelBusy}
                onClick={() => setCancelTarget(null)}
              >
                ✕
              </button>
            </div>

            {(() => {
              const depositKey =
                cancelTarget.trangThaiCoc || cancelTarget.TrangThaiCoc;
              const depositAmt = Number(
                cancelTarget.tienCoc ?? cancelTarget.TienCoc ?? 0
              );
              const hoursLeft = getHoursUntilBooking(cancelTarget);
              const cutoff = addMinutes(hhmm(cancelTarget.GioBatDau), -120);
              const ddmm = fmtDayMonth(cancelTarget.NgayHen);

              if (
                cancelTarget.TrangThaiLH === 'ChoXacNhan' ||
                depositKey === 'ChuaCoc'
              ) {
                return (
                  <div className="myb-policy-box neutral">
                    Lịch hẹn chưa xác nhận tiền cọc. Hủy ngay lúc này sẽ giải
                    phóng khung giờ đã chọn.
                  </div>
                );
              }

              if (hoursLeft === null || hoursLeft >= 2) {
                return (
                  <div className="myb-policy-box ok">
                    Bạn đang hủy trước giờ hẹn ít nhất 2 giờ (trước {cutoff}{' '}
                    ngày {ddmm}). Tiệm sẽ <strong>hoàn 100% tiền cọc</strong> (
                    {fmtMoney(depositAmt)}).
                  </div>
                );
              }

              return (
                <div className="myb-policy-box warn">
                  <strong>Cảnh báo mất cọc:</strong> Đã quá mốc hủy miễn phí (
                  {cutoff} ngày {ddmm}, còn dưới 2 giờ trước giờ hẹn). Nếu tiếp
                  tục hủy, bạn sẽ <strong>mất 100% tiền cọc</strong> (
                  {fmtMoney(depositAmt)}).
                </div>
              );
            })()}

            {cancelError && (
              <div className="myb-error-banner" role="alert">
                <span>{cancelError}</span>
              </div>
            )}

            <div className="myb-modal-actions">
              <button
                type="button"
                className="myb-btn myb-btn-outline"
                disabled={cancelBusy}
                onClick={() => setCancelTarget(null)}
              >
                Giữ lại lịch
              </button>
              <button
                type="button"
                className="myb-btn myb-btn-danger"
                disabled={cancelBusy}
                onClick={handleConfirmCancel}
              >
                {cancelBusy ? 'Đang xử lý...' : 'Xác nhận hủy lịch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
