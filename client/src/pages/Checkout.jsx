import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { addMinutes, fmtDate, fmtMoney, getInitials, weekdayOf } from '../utils/format';
import { normalizeRole } from '../utils/authHelpers';
import './Checkout.css';

const DRAFT_KEY = 'gentcut_booking_draft';
const DEFAULT_THUMBNAIL =
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80';

function readDraftFromSession() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isValidDraft(d) {
  return Boolean(
    d &&
      Array.isArray(d.services) &&
      d.services.length > 0 &&
      d.barber &&
      d.date &&
      d.time
  );
}

function BarberThumb({ barber }) {
  const [stage, setStage] = useState(barber?.AnhDaiDien ? 'primary' : 'fallback');
  const src =
    stage === 'primary' ? barber.AnhDaiDien : stage === 'fallback' ? DEFAULT_THUMBNAIL : '';

  return (
    <div className="co-thumb-frame">
      {stage === 'initials' || !src ? (
        <span>{getInitials(barber?.HoTen)}</span>
      ) : (
        <img
          src={src}
          alt={barber?.HoTen || 'Thợ cắt tóc'}
          className="co-thumb-img"
          onError={() =>
            setStage((prev) => (prev === 'primary' ? 'fallback' : 'initials'))
          }
        />
      )}
    </div>
  );
}

export default function Checkout() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [draft] = useState(() => {
    if (isValidDraft(location.state)) return location.state;
    const saved = readDraftFromSession();
    return isValidDraft(saved) ? saved : null;
  });

  const [ghiChu, setGhiChu] = useState(() => draft?.note || '');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [fallbackPhone, setFallbackPhone] = useState('');

  const userRole = normalizeRole(user);
  const storedPhone =
    user?.soDienThoai ||
    user?.SoDienThoai ||
    user?.SDT ||
    user?.sdt ||
    user?.phone ||
    '';

  useEffect(() => {
    if (!user || userRole !== 'KHACHHANG' || storedPhone) return undefined;
    let cancelled = false;
    api
      .get('/bookings/me')
      .then((res) => {
        if (cancelled || !Array.isArray(res.data)) return;
        const found = res.data.find((b) => b?.SDTKhach);
        if (found?.SDTKhach) setFallbackPhone(found.SDTKhach);
      })
      .catch(() => {
        // Không chặn thanh toán nếu lịch sử trống hoặc lỗi mạng nhẹ
      });
    return () => {
      cancelled = true;
    };
  }, [user, userRole, storedPhone]);

  // Bảo vệ route: chưa có dữ liệu lịch hẹn -> quay về /booking
  if (!draft && !confirmedBooking) {
    return <Navigate to="/booking" replace />;
  }

  // Bảo vệ route: chưa đăng nhập -> sang /login (kèm state.from = '/checkout' để quay lại đúng trang này)
  if (!user) {
    return <Navigate to="/login" state={{ from: '/checkout' }} replace />;
  }

  const services = draft?.services || confirmedBooking?.DichVu || [];
  const barber = draft?.barber || { HoTen: confirmedBooking?.ThoCat || '—' };
  const date = draft?.date || String(confirmedBooking?.NgayHen || '').slice(0, 10);
  const time = draft?.time || String(confirmedBooking?.GioBatDau || '').slice(0, 5);
  const totalDuration =
    draft?.totalDuration ??
    services.reduce((sum, s) => sum + (Number(s.ThoiLuongPhut) || 0), 0);
  const endTime = draft?.endTime || (time ? addMinutes(time, totalDuration) : '—');
  const subtotal =
    draft?.subtotal ??
    services.reduce((sum, s) => sum + (Number(s.DonGia) || 0), 0);
  const deposit = draft?.deposit ?? Math.round(subtotal * 0.3);
  const remaining = draft?.remaining ?? Math.max(0, subtotal - deposit);

  const serviceTitles =
    services.map((s) => s.TenDV).filter(Boolean).join(' + ') || 'Dịch vụ đã chọn';

  const customerName =
    user?.hoTen || user?.HoTen || user?.name || confirmedBooking?.KhachHang || 'Khách hàng';
  const customerPhone =
    storedPhone ||
    fallbackPhone ||
    confirmedBooking?.SDTKhach ||
    'Chưa cập nhật';
  const customerEmail = user?.email || user?.Email || 'Chưa cập nhật';

  const lateLimitTime = time ? addMinutes(time, 30) : '—';

  const handleCopy = async (fieldKey, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      setCopiedField(fieldKey);
      setTimeout(() => {
        setCopiedField((prev) => (prev === fieldKey ? '' : prev));
      }, 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  const handleConfirmBooking = async () => {
    if (!agreed || submitting || confirmedBooking) return;
    setSubmitError('');

    if (userRole && userRole !== 'KHACHHANG') {
      setSubmitError('Chỉ tài khoản khách hàng mới có thể đặt lịch online.');
      return;
    }

    const maTho = barber?.MaTho || draft?.maTho;
    const dichVuIds = services.map((s) => s.MaDV).filter(Boolean);
    if (!maTho || dichVuIds.length === 0) {
      setSubmitError('Thông tin lịch hẹn không hợp lệ, vui lòng chọn lại.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/bookings', {
        maTho,
        ngay: date,
        gio: time,
        dichVu: dichVuIds,
        ghiChu: ghiChu.trim() || null,
      });

      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // Bỏ qua nếu trình duyệt chặn sessionStorage
      }

      setConfirmedBooking(data?.booking || data);
      setTimeout(() => {
        document
          .getElementById('co-vietqr-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } catch (err) {
      setSubmitError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const depositAmount =
    confirmedBooking?.tienCoc ??
    confirmedBooking?.qr?.soTien ??
    confirmedBooking?.TienCoc ??
    deposit;
  const transferContent =
    confirmedBooking?.qr?.noiDung ||
    (confirmedBooking?.MaLH ? `GENTCUT LH${confirmedBooking.MaLH}` : '');
  const bankName = confirmedBooking?.qr?.nganHang || 'MB Bank';
  const accountNo = confirmedBooking?.qr?.soTaiKhoan || '';
  const accountName = confirmedBooking?.qr?.chuTaiKhoan || 'GENT CUT BARBERSHOP';
  const deadlineTime = String(confirmedBooking?.hanGiuCho || lateLimitTime).slice(0, 5);

  return (
    <div className="co-page">
      <SiteHeader />

      <main className="co-main">
        {!confirmedBooking && (
          <Link to="/booking" className="co-back-link">
            ← Chỉnh sửa lịch hẹn
          </Link>
        )}

        <header className="co-page-header">
          <h1 className="co-title">Hoàn tất đặt lịch.</h1>
          <p className="co-subtitle">
            {confirmedBooking
              ? `Lịch hẹn #${confirmedBooking.MaLH} đã được ghi nhận. Vui lòng chuyển khoản cọc 30% để tiệm giữ chỗ.`
              : 'Kiểm tra thông tin và đặt cọc 30% để giữ chỗ.'}
          </p>
        </header>

        <div className="co-layout">
          {/* ================= CỘT TRÁI (65%) ================= */}
          <div className="co-left-col">
            {/* Thẻ tóm tắt dịch vụ, thợ, thời lượng, ngày giờ đã chọn */}
            <section className="co-booking-banner" aria-label="Dịch vụ đã chọn">
              <BarberThumb barber={barber} />
              <div>
                <span className="co-kicker">DỊCH VỤ ĐÃ CHỌN</span>
                <h2 className="co-service-heading">{serviceTitles}</h2>
                <p className="co-meta-line">
                  Thợ: {barber?.HoTen || '—'} &nbsp;|&nbsp; {totalDuration} phút
                </p>
                <p className="co-meta-datetime">
                  {date ? `${weekdayOf(date)}, ${fmtDate(date)}` : '—'} • {time} - {endTime}
                </p>
              </div>
            </section>

            {/* Khối Thông tin khách hàng (#F3EFE9) */}
            <section className="co-customer-card" aria-label="Thông tin khách hàng">
              <div className="co-card-header-row">
                <h2 className="co-section-title">Thông tin khách hàng</h2>
                <span className="co-source-badge">TỪ TÀI KHOẢN</span>
              </div>

              <div className="co-customer-grid">
                <div className="co-field-group">
                  <label className="co-field-label" htmlFor="co-customer-name">
                    Họ tên
                  </label>
                  <input
                    id="co-customer-name"
                    type="text"
                    readOnly
                    value={customerName}
                    className="co-readonly-input"
                  />
                </div>

                <div className="co-field-group">
                  <label className="co-field-label" htmlFor="co-customer-phone">
                    Số điện thoại
                  </label>
                  <input
                    id="co-customer-phone"
                    type="text"
                    readOnly
                    value={customerPhone}
                    className="co-readonly-input"
                  />
                </div>

                <div className="co-field-group">
                  <label className="co-field-label" htmlFor="co-customer-email">
                    Email
                  </label>
                  <input
                    id="co-customer-email"
                    type="text"
                    readOnly
                    value={customerEmail}
                    className="co-readonly-input"
                  />
                </div>
              </div>

              <div className="co-field-group">
                <div className="co-label-row">
                  <label className="co-field-label" htmlFor="co-note">
                    Yêu cầu thêm
                  </label>
                  <span className="co-char-count">{ghiChu.length}/300</span>
                </div>
                <textarea
                  id="co-note"
                  rows={2}
                  maxLength={300}
                  value={ghiChu}
                  disabled={Boolean(confirmedBooking)}
                  onChange={(e) => setGhiChu(e.target.value)}
                  placeholder="VD: nước uống, không gian yên tĩnh..."
                  className="co-note-textarea"
                />
              </div>

              <label className="co-agree-label">
                <input
                  type="checkbox"
                  checked={agreed || Boolean(confirmedBooking)}
                  disabled={Boolean(confirmedBooking)}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="co-agree-checkbox"
                />
                <span>
                  Tôi đồng ý với quy định đi trễ tối đa 30 phút và hủy lịch trước ít nhất 2 giờ để được hoàn 100% cọc.
                </span>
              </label>
            </section>

            {/* Khối Thanh toán cọc qua VietQR hiển thị ngay trên trang sau khi chốt lịch 201 */}
            {confirmedBooking && (
              <section
                id="co-vietqr-section"
                className="co-vietqr-card"
                aria-label="Thanh toán cọc qua VietQR"
              >
                <div className="co-qr-header">
                  <h2 className="co-section-title">Thanh toán cọc qua VietQR</h2>
                  <span className="co-status-pill">
                    Mã lịch #{confirmedBooking.MaLH} · Chờ xác nhận cọc
                  </span>
                </div>

                <div className="co-vietqr-body">
                  <div className="co-qr-col">
                    <div className="co-qr-frame">
                      {confirmedBooking.qr?.url && accountNo ? (
                        <img
                          src={confirmedBooking.qr.url}
                          alt="Mã QR thanh toán tiền cọc VietQR"
                          className="co-qr-img"
                        />
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: '#787169', padding: '0.5rem' }}>
                          Tiệm chưa cấu hình tài khoản nhận cọc
                        </span>
                      )}
                    </div>
                    <span className="co-qr-caption">Quét mã bằng app ngân hàng</span>
                  </div>

                  <div className="co-bank-rows">
                    <div className="co-bank-row">
                      <span className="co-bank-label">Ngân hàng</span>
                      <span className="co-bank-value">{bankName}</span>
                    </div>

                    <div className="co-bank-row">
                      <span className="co-bank-label">Số tài khoản</span>
                      <div className="co-bank-value-row">
                        <span
                          className="co-bank-value"
                          style={!accountNo ? { color: '#8c8379', fontWeight: 400 } : undefined}
                        >
                          {accountNo || 'Chưa cung cấp'}
                        </span>
                        {accountNo && (
                          <button
                            type="button"
                            onClick={() => handleCopy('stk', accountNo)}
                            className={`co-copy-btn ${copiedField === 'stk' ? 'copied' : ''}`}
                          >
                            {copiedField === 'stk' ? 'Đã copy' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="co-bank-row">
                      <span className="co-bank-label">Chủ tài khoản</span>
                      <span className="co-bank-value">{accountName}</span>
                    </div>

                    <div className="co-bank-row">
                      <span className="co-bank-label">Số tiền cọc</span>
                      <div className="co-bank-value-row">
                        <span className="co-bank-amount">{fmtMoney(depositAmount)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('tien', String(depositAmount))}
                          className={`co-copy-btn ${copiedField === 'tien' ? 'copied' : ''}`}
                        >
                          {copiedField === 'tien' ? 'Đã copy' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    <div className="co-bank-row">
                      <span className="co-bank-label">Nội dung</span>
                      <div className="co-copy-box">
                        <span className="co-copy-code">{transferContent}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('nd', transferContent)}
                          className={`co-copy-btn ${copiedField === 'nd' ? 'copied' : ''}`}
                        >
                          {copiedField === 'nd' ? 'Đã copy' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="co-qr-footer">
                  <p className="co-qr-deadline">
                    Chuyển khoản cọc <strong>{fmtMoney(depositAmount)}</strong> với đúng nội dung{' '}
                    <strong>{transferContent}</strong>. Lịch chỉ được giữ chỗ sau khi tiệm xác nhận đã nhận cọc (giữ chỗ đến{' '}
                    <strong>{deadlineTime}</strong>).
                  </p>
                  {confirmedBooking.luuY && (
                    <p className="co-meta-line" style={{ margin: 0 }}>
                      {confirmedBooking.luuY}
                    </p>
                  )}
                  <div className="co-qr-actions">
                    <Link to="/" className="co-btn-outline">
                      Về trang chủ
                    </Link>
                    <button
                      type="button"
                      onClick={() => navigate('/booking')}
                      className="co-btn-solid"
                    >
                      Đặt lịch khác
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* ================= CỘT PHẢI (35% STICKY) ================= */}
          <aside className="co-right-col">
            <div className="co-summary-card">
              <div className="co-accent-bar" />
              <h2 className="co-summary-title">Tóm tắt lịch hẹn</h2>
              <p className="co-summary-kicker">MỘT KHOẢNG THỜI GIAN CHO RIÊNG BẠN</p>

              <div className="co-summary-rows">
                {services.length > 1 ? (
                  services.map((srv) => (
                    <div key={srv.MaDV} className="co-summary-row">
                      <span className="co-summary-label">{srv.TenDV}</span>
                      <span className="co-summary-val">{fmtMoney(srv.DonGia)}</span>
                    </div>
                  ))
                ) : (
                  <div className="co-summary-row">
                    <span className="co-summary-label">Dịch vụ</span>
                    <span className="co-summary-val">{serviceTitles}</span>
                  </div>
                )}

                <div className="co-summary-row">
                  <span className="co-summary-label">Thợ</span>
                  <span className="co-summary-val">{barber?.HoTen || '—'}</span>
                </div>

                <div className="co-summary-row">
                  <span className="co-summary-label">Giờ</span>
                  <span className="co-summary-val">
                    {time} - {endTime} • {date ? fmtDate(date) : '—'}
                  </span>
                </div>
              </div>

              <hr className="co-divider" />

              <div className="co-summary-rows">
                <div className="co-summary-row">
                  <span className="co-summary-label">Tạm tính</span>
                  <span className="co-summary-val">{fmtMoney(subtotal)}</span>
                </div>
              </div>

              <div className="co-deposit-row">
                <span className="co-deposit-label">Tiền cọc giữ chỗ (30%)</span>
                <span className="co-deposit-val">{fmtMoney(deposit)}</span>
              </div>

              <div className="co-summary-rows">
                <div className="co-summary-row">
                  <span className="co-summary-label">Còn lại tại tiệm</span>
                  <span className="co-summary-val">{fmtMoney(remaining)}</span>
                </div>
              </div>

              {submitError && (
                <div className="co-error-box" role="alert">
                  {submitError}
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmBooking}
                disabled={Boolean(confirmedBooking) || !agreed || submitting}
                className="co-confirm-btn"
              >
                {confirmedBooking
                  ? `ĐÃ TẠO LỊCH #${confirmedBooking.MaLH}`
                  : submitting
                    ? 'ĐANG XỬ LÝ...'
                    : 'XÁC NHẬN & NHẬN MÃ QR CỌC'}
              </button>

              <p className="co-currency-note">
                Thanh toán bằng VNĐ • Không bao gồm tiền tip
              </p>
            </div>

            <div className="co-notice-card">
              <h3 className="co-notice-title">Lưu ý về lịch hẹn</h3>
              <p className="co-notice-text">
                Lịch chỉ giữ chỗ sau khi tiệm xác nhận đã nhận cọc 30%. Đi trễ tối đa 30 phút (muộn nhất{' '}
                {lateLimitTime}), quá giờ sẽ hủy và không hoàn cọc.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
