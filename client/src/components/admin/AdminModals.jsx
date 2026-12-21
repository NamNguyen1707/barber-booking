import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../../api/client';
import { fmtMoney } from '../../utils/format';
import {
  PAYMENT_METHOD_LABELS,
  SERVICE_TYPE_LABELS,
  fmtDateTimeShort,
  hhmm,
  isBookingOverdue,
} from '../../utils/adminHelpers';

const MEMBER_TIER_LABELS = {
  THUONG: 'Thường',
  BAC: 'Bạc',
  VANG: 'Vàng',
  VIP: 'VIP',
};
const MEMBER_TIER_DISCOUNTS = { BAC: 0.05, VANG: 0.1, VIP: 0.1 };

function ModalShell({ title, subtitle, onClose, children }) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return (
    <div
      className="db-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="db-modal-card" role="dialog" aria-modal="true">
        <button
          type="button"
          className="db-modal-close"
          onClick={onClose}
          aria-label="Đóng"
        >
          ✕
        </button>
        <h3 className="db-modal-title">{title}</h3>
        {subtitle && <p className="db-modal-sub">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

/* ==========================================================================
   1. POPUP LẬP HÓA ĐƠN
   ========================================================================== */
function QrPaymentStep({ preview, submitting, error, onBack, onConfirm }) {
  const [imageError, setImageError] = useState(false);
  const qr = preview.qr;

  return (
    <div>
      <div className="db-modal-box">
        <img
          src={qr.url}
          alt="Mã QR thanh toán VietQR"
          onError={() => setImageError(true)}
          style={{
            display: 'block',
            width: '100%',
            maxWidth: 260,
            margin: '0 auto 1rem',
            borderRadius: 8,
          }}
        />
        {imageError && (
          <div className="db-cell-sub" role="alert">
            Không tải được mã QR, kiểm tra mạng
          </div>
        )}
        <div className="db-modal-row total">
          <span>Số tiền khách cần chuyển</span>
          <strong style={{ fontSize: '1.35rem' }}>
            {fmtMoney(preview.canThanhToan)}
          </strong>
        </div>
        <div className="db-modal-row">
          <span>Ngân hàng</span>
          <span>{qr.nganHang}</span>
        </div>
        <div className="db-modal-row">
          <span>Số tài khoản</span>
          <span>{qr.soTaiKhoan}</span>
        </div>
        <div className="db-modal-row">
          <span>Chủ tài khoản</span>
          <span>{qr.chuTaiKhoan}</span>
        </div>
        <div className="db-modal-row">
          <span>Nội dung chuyển khoản</span>
          <span>{qr.noiDung}</span>
        </div>
        <div className="db-cell-sub" style={{ marginTop: '0.75rem' }}>
          Chỉ bấm xác nhận khi đã thấy tiền vào tài khoản
        </div>
      </div>

      {error && <div className="db-error-banner">{error}</div>}

      <div className="db-modal-actions">
        <button
          type="button"
          className="db-btn db-btn-outline"
          onClick={onBack}
          disabled={submitting}
        >
          Quay lại
        </button>
        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={onConfirm}
          disabled={submitting}
        >
          {submitting ? 'Đang xử lý...' : 'Đã nhận tiền, lập hóa đơn'}
        </button>
      </div>
    </div>
  );
}

export function CreateInvoiceModal({ booking, onClose, onSuccess }) {
  const [phuongThuc, setPhuongThuc] = useState('TIENMAT');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  if (!booking) return null;

  const tongTienDV = Number(booking.TongTienTamTinh) || 0;
  const tienCoc = Number(booking.tienCoc ?? booking.TienCoc ?? 0);
  const tier = booking.HangKhach || 'THUONG';
  const tierLabel = MEMBER_TIER_LABELS[tier] || MEMBER_TIER_LABELS.THUONG;
  const discountRate = MEMBER_TIER_DISCOUNTS[tier] || 0;
  const discountEstimate = Math.round(tongTienDV * discountRate);
  const afterDiscountEstimate = tongTienDV - discountEstimate;
  const uocTinhConLai = Math.max(0, afterDiscountEstimate - tienCoc);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (phuongThuc === 'CHUYENKHOAN_QR') {
        const { data: paymentPreview } = await api.get(
          `/staff/invoices/booking/${booking.MaLH}/preview`
        );
        if (Number(paymentPreview.canThanhToan) !== 0) {
          if (!paymentPreview.qr) {
            setError('Chưa cấu hình tài khoản ngân hàng VietQR');
            return;
          }
          setPreview(paymentPreview);
          return;
        }
      }

      const { data } = await api.post('/staff/invoices', {
        maLH: booking.MaLH,
        phuongThuc,
      });
      onSuccess(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQrConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/staff/invoices', {
        maLH: booking.MaLH,
        phuongThuc: 'CHUYENKHOAN_QR',
      });
      onSuccess(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Lập hóa đơn · #LH${booking.MaLH}`}
      subtitle={`${booking.KhachHang} · ${booking.DichVu} (${booking.ThoCat})`}
      onClose={onClose}
    >
      {preview ? (
        <QrPaymentStep
          preview={preview}
          submitting={submitting}
          error={error}
          onBack={() => {
            setPreview(null);
            setError('');
          }}
          onConfirm={handleQrConfirm}
        />
      ) : (
        <form onSubmit={handleSubmit}>
        <div className="db-modal-box">
          <div className="db-modal-row">
            <span>Tổng tiền dịch vụ</span>
            <strong>{fmtMoney(tongTienDV)}</strong>
          </div>
          <div className="db-modal-row">
            <span>
              Giảm giá hạng thành viên {tierLabel}
              {discountRate > 0 ? ` (${discountRate * 100}%)` : ''}
            </span>
            <span>− {fmtMoney(discountEstimate)}</span>
          </div>
          <div className="db-modal-row">
            <span>Tiền cọc đã trừ (30%)</span>
            <span>− {fmtMoney(tienCoc)}</span>
          </div>
          <div className="db-modal-row total">
            <span>Khách cần trả nốt (tạm tính)</span>
            <span>{fmtMoney(uocTinhConLai)}</span>
          </div>
        </div>

        <div className="db-field" style={{ marginBottom: '0.85rem' }}>
          <label>Phương thức thanh toán phần còn lại</label>
        </div>

        <div className="db-radio-list">
          <label
            className={`db-radio-option ${phuongThuc === 'TIENMAT' ? 'selected' : ''}`}
          >
            <input
              type="radio"
              name="phuongThuc"
              value="TIENMAT"
              checked={phuongThuc === 'TIENMAT'}
              onChange={() => setPhuongThuc('TIENMAT')}
            />
            <div>
              <div className="db-cell-main">Tiền mặt</div>
              <div className="db-cell-sub">Thu tiền trực tiếp tại quầy</div>
            </div>
          </label>

          <label
            className={`db-radio-option ${phuongThuc === 'CHUYENKHOAN_QR' ? 'selected' : ''}`}
          >
            <input
              type="radio"
              name="phuongThuc"
              value="CHUYENKHOAN_QR"
              checked={phuongThuc === 'CHUYENKHOAN_QR'}
              onChange={() => setPhuongThuc('CHUYENKHOAN_QR')}
            />
            <div>
              <div className="db-cell-main">Chuyển khoản QR</div>
              <div className="db-cell-sub">Khách quét mã VietQR tại quầy</div>
            </div>
          </label>
        </div>

        {error && <div className="db-error-banner">{error}</div>}

        <div className="db-modal-actions">
          <button
            type="button"
            className="db-btn db-btn-outline"
            onClick={onClose}
            disabled={submitting}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="db-btn db-btn-primary"
            disabled={submitting}
          >
            {submitting
              ? 'Đang xử lý...'
              : phuongThuc === 'CHUYENKHOAN_QR'
                ? 'Hiện mã QR thanh toán'
                : 'Xác nhận thanh toán'}
          </button>
        </div>
        </form>
      )}
    </ModalShell>
  );
}

/* ==========================================================================
   2. POPUP XEM CHI TIẾT HÓA ĐƠN
   ========================================================================== */
export function InvoiceDetailModal({ invoice: initialInvoice, maLH, onClose }) {
  const [state, setState] = useState(() => ({
    invoice: initialInvoice || null,
    loading: !initialInvoice && Boolean(maLH),
    error: '',
  }));

  // Mã lịch hẹn cần tải chi tiết (kèm danh sách dịch vụ) nếu hóa đơn chưa có
  const fetchMaLH = initialInvoice ? (initialInvoice.DanhSachDV ? null : initialInvoice.MaLH) : maLH;

  useEffect(() => {
    if (!fetchMaLH) return undefined;
    let cancelled = false;
    api
      .get(`/staff/invoices/booking/${fetchMaLH}`)
      .then((res) => {
        if (!cancelled) {
          setState({ invoice: res.data, loading: false, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          // Nếu đã có sẵn hóa đơn thì vẫn hiển thị, chỉ thiếu phần dịch vụ
          setState((prev) => ({
            invoice: prev.invoice,
            loading: false,
            error: prev.invoice ? '' : errMsg(err),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchMaLH]);

  const inv = state.invoice;
  const dt = fmtDateTimeShort(inv?.NgayThanhToan);

  return (
    <ModalShell
      title={inv ? `Chi tiết hóa đơn · #HD${inv.MaHD}` : 'Chi tiết hóa đơn'}
      subtitle={inv ? `Lịch hẹn #LH${inv.MaLH} · ${dt.time} ${dt.date}` : undefined}
      onClose={onClose}
    >
      {state.loading ? (
        <div className="db-empty-cell">Đang tải hóa đơn...</div>
      ) : state.error ? (
        <div className="db-error-banner">{state.error}</div>
      ) : inv ? (
        <>
          <div className="db-modal-box">
            <div className="db-modal-row">
              <span>Khách hàng</span>
              <strong>
                {inv.KhachHang} ({inv.SDTKhach})
              </strong>
            </div>
            <div className="db-modal-row">
              <span>Thợ phục vụ</span>
              <span>{inv.ThoCat}</span>
            </div>
            <div className="db-modal-row">
              <span>Thu ngân</span>
              <span>{inv.TenThuNgan}</span>
            </div>
            <div className="db-modal-row">
              <span>Hình thức thanh toán</span>
              <span>{PAYMENT_METHOD_LABELS[inv.PhuongThucTT] || inv.PhuongThucTT}</span>
            </div>
          </div>

          <div className="db-modal-box">
            <div className="db-modal-row">
              <strong>Dịch vụ đã sử dụng</strong>
            </div>
            {inv.DanhSachDV ? (
              inv.DanhSachDV.map((dv, i) => (
                <div className="db-modal-row" key={`${dv.TenDV}-${i}`}>
                  <span>
                    {dv.TenDV}
                    {dv.ThoiLuongPhut ? ` (${dv.ThoiLuongPhut} phút)` : ''}
                  </span>
                  <span>{fmtMoney(dv.DonGiaApDung)}</span>
                </div>
              ))
            ) : (
              <div className="db-modal-row">
                <span>Đang tải dịch vụ...</span>
              </div>
            )}
          </div>

          <div className="db-modal-box">
            <div className="db-modal-row">
              <span>Tổng tiền dịch vụ</span>
              <span>{fmtMoney(inv.TongTienDV)}</span>
            </div>
            <div className="db-modal-row">
              <span>
                {inv.HangThanhVienApDung
                  ? `Giảm giá hạng thành viên ${
                      MEMBER_TIER_LABELS[inv.HangThanhVienApDung] ||
                      MEMBER_TIER_LABELS.THUONG
                    }`
                  : 'Giảm giá hạng thành viên'}
              </span>
              <span>− {fmtMoney(inv.GiamGia)}</span>
            </div>
            <div className="db-modal-row">
              <span>Thành tiền hóa đơn</span>
              <strong>{fmtMoney(inv.ThanhTien)}</strong>
            </div>
            {Number(inv.TienCocDaTru) > 0 && (
              <div className="db-modal-row">
                <span>Tiền cọc đã trừ</span>
                <span>− {fmtMoney(inv.TienCocDaTru)}</span>
              </div>
            )}
            <div className="db-modal-row total">
              <span>Khách đã trả nốt</span>
              <span>{fmtMoney(inv.SoTienConLai)}</span>
            </div>
          </div>
        </>
      ) : null}

      <div className="db-modal-actions">
        <button type="button" className="db-btn db-btn-primary" onClick={onClose}>
          Đóng
        </button>
      </div>
    </ModalShell>
  );
}

/* ==========================================================================
   3. POPUP HỦY LỊCH (HOÀN CỌC 100% HOẶC MẤT CỌC)
   ========================================================================== */
export function CancelBookingModal({ booking, onClose, onSuccess }) {
  const needsDepositDecision = booking?.TrangThaiLH === 'DaXacNhan';
  const overdue = isBookingOverdue(booking);
  const [hoanCoc, setHoanCoc] = useState(!overdue);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!booking) return null;

  const tienCoc = Number(booking.tienCoc ?? booking.TienCoc ?? 0);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = { trangThai: 'DaHuy' };
      if (needsDepositDecision) {
        payload.hoanCoc = hoanCoc;
      }
      const { data } = await api.patch(`/staff/bookings/${booking.MaLH}/status`, payload);
      onSuccess(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Hủy lịch hẹn · #LH${booking.MaLH}`}
      subtitle={`${booking.KhachHang} · ${booking.DichVu} (${hhmm(booking.GioBatDau)})`}
      onClose={onClose}
    >
      <form onSubmit={handleConfirm}>
        {needsDepositDecision ? (
          <>
            {overdue && (
              <div className="db-info-banner" style={{ marginTop: 0, marginBottom: '1rem' }}>
                Lịch hẹn này đã quá hạn giữ chỗ 30 phút (hạn {hhmm(booking.hanGiuCho)}). Tiệm có quyền hủy và không hoàn cọc.
              </div>
            )}

            <div className="db-field" style={{ marginBottom: '0.65rem' }}>
              <label>Xử lý tiền cọc ({fmtMoney(tienCoc)})</label>
            </div>

            <div className="db-radio-list">
              <label
                className={`db-radio-option ${hoanCoc === false ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="hoanCoc"
                  checked={hoanCoc === false}
                  onChange={() => setHoanCoc(false)}
                />
                <div>
                  <div className="db-cell-main">Mất cọc (tiệm giữ {fmtMoney(tienCoc)})</div>
                  <div className="db-cell-sub">
                    Dùng khi khách không đến hoặc trễ quá 30 phút.
                  </div>
                </div>
              </label>

              <label
                className={`db-radio-option ${hoanCoc === true ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="hoanCoc"
                  checked={hoanCoc === true}
                  onChange={() => setHoanCoc(true)}
                />
                <div>
                  <div className="db-cell-main">Hoàn cọc 100% ({fmtMoney(tienCoc)})</div>
                  <div className="db-cell-sub">
                    Chuyển trạng thái Cần hoàn cọc (hoàn cho khách trong vòng 24 giờ).
                  </div>
                </div>
              </label>
            </div>
          </>
        ) : (
          <div className="db-modal-box">
            <div className="db-cell-sub" style={{ marginTop: 0, fontSize: '0.8125rem' }}>
              Lịch này đang ở trạng thái <strong>Chờ nhận cọc</strong> (khách chưa xác nhận cọc). Xác nhận hủy lịch hẹn #{booking.MaLH}?
            </div>
          </div>
        )}

        {error && <div className="db-error-banner">{error}</div>}

        <div className="db-modal-actions">
          <button
            type="button"
            className="db-btn db-btn-outline"
            onClick={onClose}
            disabled={submitting}
          >
            Quay lại
          </button>
          <button
            type="submit"
            className="db-btn db-btn-danger-outline"
            style={{ backgroundColor: '#b42323', color: '#ffffff', borderColor: '#b42323' }}
            disabled={submitting}
          >
            {submitting ? 'Đang hủy...' : 'Xác nhận hủy lịch'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ==========================================================================
   4A. POPUP THÊM / SỬA DỊCH VỤ
   ========================================================================== */
export function ServiceFormModal({ service, onClose, onSuccess }) {
  const isEdit = Boolean(service);
  const [tenDV, setTenDV] = useState(service?.TenDV || '');
  const [loaiDV, setLoaiDV] = useState(service?.LoaiDV || 'Combo');
  const [donGia, setDonGia] = useState(service?.DonGia ? String(service.DonGia) : '');
  const [thoiLuongPhut, setThoiLuongPhut] = useState(
    service?.ThoiLuongPhut ? String(service.ThoiLuongPhut) : '45'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const payload = {
      tenDV: tenDV.trim(),
      loaiDV,
      donGia: Number(donGia),
      thoiLuongPhut: Number(thoiLuongPhut),
    };
    if (!payload.tenDV) {
      setError('Vui lòng nhập tên dịch vụ.');
      return;
    }
    if (!Number.isFinite(payload.donGia) || payload.donGia <= 0) {
      setError('Đơn giá phải lớn hơn 0.');
      return;
    }
    if (!Number.isInteger(payload.thoiLuongPhut) || payload.thoiLuongPhut < 15) {
      setError('Thời lượng phải là số nguyên từ 15 phút trở lên.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = isEdit
        ? await api.put(`/admin/services/${service.MaDV}`, payload)
        : await api.post('/admin/services', payload);
      onSuccess(data.service || data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={isEdit ? `Sửa dịch vụ · ${service.TenDV}` : 'Thêm dịch vụ mới'}
      subtitle="Đơn giá và thời lượng mới chỉ áp dụng cho lịch đặt từ thời điểm cập nhật."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="db-form-grid">
          <div className="db-field">
            <label htmlFor="srv-name">Tên dịch vụ *</label>
            <input
              id="srv-name"
              className="db-input"
              value={tenDV}
              onChange={(e) => setTenDV(e.target.value)}
              placeholder="Ví dụ: The Signature"
              required
            />
          </div>

          <div className="db-field">
            <label htmlFor="srv-type">Loại dịch vụ *</label>
            <select
              id="srv-type"
              className="db-select"
              value={loaiDV}
              onChange={(e) => setLoaiDV(e.target.value)}
            >
              {Object.entries(SERVICE_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="db-form-row-2">
            <div className="db-field">
              <label htmlFor="srv-price">Đơn giá (VNĐ) *</label>
              <input
                id="srv-price"
                type="number"
                min="1000"
                step="1000"
                className="db-input"
                value={donGia}
                onChange={(e) => setDonGia(e.target.value)}
                placeholder="200000"
                required
              />
            </div>

            <div className="db-field">
              <label htmlFor="srv-duration">Thời lượng (phút) *</label>
              <input
                id="srv-duration"
                type="number"
                min="15"
                step="5"
                className="db-input"
                value={thoiLuongPhut}
                onChange={(e) => setThoiLuongPhut(e.target.value)}
                placeholder="60"
                required
              />
            </div>
          </div>
        </div>

        {error && <div className="db-error-banner">{error}</div>}

        <div className="db-modal-actions">
          <button
            type="button"
            className="db-btn db-btn-outline"
            onClick={onClose}
            disabled={submitting}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="db-btn db-btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm dịch vụ'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* Thu nhỏ ảnh ở trình duyệt (tối đa 480px, JPEG) để lưu thẳng vào DB, không cần đường dẫn */
function resizeImageToDataUrl(file, maxSide = 480, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không đọc được ảnh'));
    };
    img.src = url;
  });
}

/* ==========================================================================
   4B. POPUP THÊM / SỬA THỢ CẮT TÓC
   ========================================================================== */
export function BarberFormModal({ barber, onClose, onSuccess }) {
  const isEdit = Boolean(barber);
  const [hoTen, setHoTen] = useState(barber?.HoTen || '');
  const [soDienThoai, setSoDienThoai] = useState(barber?.SoDienThoai || '');
  const [matKhau, setMatKhau] = useState('');
  const [email, setEmail] = useState(barber?.Email || '');
  const [chuyenMon, setChuyenMon] = useState(barber?.ChuyenMon || '');
  const [soNamKN, setSoNamKN] = useState(
    barber?.SoNamKN !== undefined && barber?.SoNamKN !== null ? String(barber.SoNamKN) : '3'
  );
  const [anhDaiDien, setAnhDaiDien] = useState(barber?.AnhDaiDien || '');
  const [anhChanged, setAnhChanged] = useState(false);

  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn một file ảnh (JPG, PNG hoặc WEBP).');
      return;
    }
    try {
      setError('');
      setAnhDaiDien(await resizeImageToDataUrl(file));
      setAnhChanged(true);
    } catch {
      setError('Không đọc được ảnh này, vui lòng chọn ảnh khác.');
    }
  };
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const years = Number(soNamKN);
    if (!hoTen.trim()) {
      setError('Vui lòng nhập họ tên thợ.');
      return;
    }
    if (!chuyenMon.trim()) {
      setError('Vui lòng nhập chuyên môn.');
      return;
    }
    if (!Number.isInteger(years) || years < 0) {
      setError('Số năm kinh nghiệm phải là số nguyên >= 0.');
      return;
    }

    if (!isEdit) {
      if (!/^0\d{9}$/.test(soDienThoai.trim())) {
        setError('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng số 0.');
        return;
      }
      if (matKhau.length < 6) {
        setError('Mật khẩu tài khoản thợ phải tối thiểu 6 ký tự.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = isEdit
        ? {
            hoTen: hoTen.trim(),
            email: email.trim() || null,
            chuyenMon: chuyenMon.trim(),
            soNamKN: years,
            ...(anhChanged ? { anhDaiDien } : {}),
          }
        : {
            hoTen: hoTen.trim(),
            soDienThoai: soDienThoai.trim(),
            matKhau,
            email: email.trim() || null,
            chuyenMon: chuyenMon.trim(),
            soNamKN: years,
            anhDaiDien: anhDaiDien || null,
          };

      const { data } = isEdit
        ? await api.put(`/admin/barbers/${barber.MaTho}`, payload)
        : await api.post('/admin/barbers', payload);
      onSuccess(data.barber || data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={isEdit ? `Cập nhật thợ · ${barber.HoTen}` : 'Thêm thợ cắt tóc mới'}
      subtitle={
        isEdit
          ? `Mã thợ #T${barber.MaTho}`
          : 'Hệ thống sẽ tự tạo ca làm việc mặc định 15 ngày tới sau khi thêm.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="db-form-grid">
          <div className="db-field">
            <label htmlFor="brb-name">Họ và tên *</label>
            <input
              id="brb-name"
              className="db-input"
              value={hoTen}
              onChange={(e) => setHoTen(e.target.value)}
              placeholder="Ví dụ: Trương Minh Khang"
              required
            />
          </div>

          <div className="db-form-row-2">
            <div className="db-field">
              <label htmlFor="brb-phone">Số điện thoại *</label>
              <input
                id="brb-phone"
                className="db-input"
                value={soDienThoai}
                onChange={(e) => setSoDienThoai(e.target.value)}
                placeholder="0900000017"
                disabled={isEdit}
                required={!isEdit}
              />
            </div>

            <div className="db-field">
              <label htmlFor="brb-email">Email</label>
              <input
                id="brb-email"
                type="email"
                className="db-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="minh.khang@gentcut.vn"
              />
            </div>
          </div>

          {!isEdit && (
            <div className="db-field">
              <label htmlFor="brb-pass">Mật khẩu đăng nhập *</label>
              <input
                id="brb-pass"
                type="password"
                className="db-input"
                value={matKhau}
                onChange={(e) => setMatKhau(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                required
              />
            </div>
          )}

          <div className="db-form-row-2">
            <div className="db-field">
              <label htmlFor="brb-spec">Chuyên môn *</label>
              <input
                id="brb-spec"
                className="db-input"
                value={chuyenMon}
                onChange={(e) => setChuyenMon(e.target.value)}
                placeholder="Cạo râu, taper cổ điển"
                required
              />
            </div>

            <div className="db-field">
              <label htmlFor="brb-exp">Số năm kinh nghiệm *</label>
              <input
                id="brb-exp"
                type="number"
                min="0"
                step="1"
                className="db-input"
                value={soNamKN}
                onChange={(e) => setSoNamKN(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="db-field">
            <label htmlFor="brb-avatar">Ảnh đại diện</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div
                style={{
                  width: 72,
                  height: 86,
                  flexShrink: 0,
                  background: '#efe9dd',
                  border: '1px solid #e7e1d6',
                  overflow: 'hidden',
                }}
              >
                {anhDaiDien && (
                  <img
                    src={anhDaiDien}
                    alt="Ảnh đại diện"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                )}
              </div>
              <div>
                <input
                  id="brb-avatar"
                  type="file"
                  accept="image/*"
                  onChange={handlePickImage}
                  style={{ display: 'none' }}
                />
                <label htmlFor="brb-avatar" className="db-btn db-btn-sm db-btn-outline">
                  {anhDaiDien ? 'Đổi ảnh' : 'Chọn ảnh'}
                </label>
                <div className="db-cell-sub" style={{ marginTop: '0.35rem' }}>
                  Chọn ảnh từ máy, hệ thống tự thu nhỏ khi tải lên.
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && <div className="db-error-banner">{error}</div>}

        <div className="db-modal-actions">
          <button
            type="button"
            className="db-btn db-btn-outline"
            onClick={onClose}
            disabled={submitting}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="db-btn db-btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm thợ cắt tóc'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

const TIER_LABELS = {
  THUONG: 'Thường',
  BAC: 'Bạc',
  VANG: 'Vàng',
  VIP: 'VIP',
};

export function WalkInInvoiceModal({ onClose, onSuccess }) {
  const [catalog, setCatalog] = useState({
    services: [],
    barbers: [],
    loading: true,
    error: '',
  });
  const [soDienThoai, setSoDienThoai] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [customer, setCustomer] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [maTho, setMaTho] = useState('');
  const [dichVu, setDichVu] = useState([]);
  const [phuongThuc, setPhuongThuc] = useState('TIENMAT');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const idempotencyKeyRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/services'), api.get('/barbers')])
      .then(([servicesRes, barbersRes]) => {
        if (cancelled) return;
        const services = Array.isArray(servicesRes.data) ? servicesRes.data : [];
        const barbers = Array.isArray(barbersRes.data) ? barbersRes.data : [];
        setCatalog({ services, barbers, loading: false, error: '' });
        if (barbers.length > 0) setMaTho(String(barbers[0].MaTho));
      })
      .catch((err) => {
        if (cancelled) return;
        setCatalog({
          services: [],
          barbers: [],
          loading: false,
          error: errMsg(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLookup = async () => {
    setError('');
    setCustomer(null);
    setHoTen('');
    setLookupLoading(true);
    try {
      const { data } = await api.get('/staff/invoices/customer', {
        params: { sdt: soDienThoai.trim() },
      });
      setCustomer(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLookupLoading(false);
    }
  };

  const createWalkInInvoice = async () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        globalThis.crypto?.randomUUID?.() ||
        `walkin-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const { data } = await api.post('/staff/invoices/walk-in', {
      soDienThoai: soDienThoai.trim(),
      hoTen: customer.found ? undefined : hoTen.trim(),
      maTho,
      dichVu,
      phuongThuc,
    }, {
      headers: { 'Idempotency-Key': idempotencyKeyRef.current },
    });
    onSuccess(data);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!customer) {
      setError('Vui lòng tra cứu số điện thoại khách hàng trước.');
      return;
    }
    if (dichVu.length === 0 || !maTho) {
      setError('Vui lòng chọn thợ và ít nhất một dịch vụ.');
      return;
    }

    setSubmitting(true);
    try {
      if (phuongThuc === 'CHUYENKHOAN_QR') {
        const { data: paymentPreview } = await api.post(
          '/staff/invoices/walk-in/preview',
          { soDienThoai: soDienThoai.trim(), dichVu }
        );
        if (Number(paymentPreview.canThanhToan) !== 0) {
          if (!paymentPreview.qr) {
            setError('Chưa cấu hình tài khoản ngân hàng VietQR');
            return;
          }
          setPreview(paymentPreview);
          return;
        }
      }
      await createWalkInInvoice();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQrConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      await createWalkInInvoice();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleService = (serviceId) => {
    idempotencyKeyRef.current = null;
    setDichVu((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : prev.length < 10
          ? [...prev, serviceId]
          : prev
    );
  };

  const nameMissingForCash =
    customer &&
    !customer.found &&
    phuongThuc === 'TIENMAT' &&
    (hoTen.trim().length < 2 || hoTen.trim().length > 100);
  const canSubmit =
    !catalog.loading &&
    !catalog.error &&
    !submitting &&
    Boolean(customer) &&
    Boolean(maTho) &&
    dichVu.length > 0 &&
    !nameMissingForCash;

  return (
    <ModalShell title="Tạo hóa đơn tại quầy" onClose={onClose}>
      {preview ? (
        <QrPaymentStep
          preview={preview}
          submitting={submitting}
          error={error}
          onBack={() => {
            setPreview(null);
            setError('');
          }}
          onConfirm={handleQrConfirm}
        />
      ) : (
        <form onSubmit={handleSubmit}>
        {catalog.loading ? (
          <div className="db-empty-cell">Đang tải dịch vụ và thợ...</div>
        ) : catalog.error ? (
          <div className="db-error-banner">{catalog.error}</div>
        ) : (
          <>
            <div className="db-form-grid">
              <div className="db-field">
                <label htmlFor="walkin-phone">Số điện thoại khách hàng *</label>
                <div className="db-form-row-2">
                  <input
                    id="walkin-phone"
                    className="db-input"
                    value={soDienThoai}
                    onChange={(e) => {
                      idempotencyKeyRef.current = null;
                      setSoDienThoai(e.target.value);
                      setCustomer(null);
                    }}
                    placeholder="0900000000"
                    inputMode="numeric"
                    required
                  />
                  <button
                    type="button"
                    className="db-btn db-btn-outline"
                    onClick={handleLookup}
                    disabled={lookupLoading || submitting}
                  >
                    {lookupLoading ? 'Đang tra cứu...' : 'Tra cứu'}
                  </button>
                </div>
              </div>

              {customer?.found ? (
                <div className="db-modal-box">
                  <div className="db-modal-row">
                    <span>Khách hàng</span>
                    <strong>{customer.hoTen}</strong>
                  </div>
                  <div className="db-modal-row">
                    <span>Hạng thành viên</span>
                    <span>
                      {TIER_LABELS[customer.hangThanhVien] || customer.hangThanhVien || 'Đồng'}
                    </span>
                  </div>
                  <div className="db-cell-sub">
                    Ưu đãi thành viên được áp dụng tự động khi lập hóa đơn.
                  </div>
                </div>
              ) : customer && (
                <div className="db-field">
                  <label htmlFor="walkin-name">Họ tên khách hàng mới *</label>
                  <input
                    id="walkin-name"
                    className="db-input"
                    value={hoTen}
                    onChange={(e) => {
                      idempotencyKeyRef.current = null;
                      setHoTen(e.target.value);
                    }}
                    minLength={2}
                    maxLength={100}
                    required={phuongThuc === 'TIENMAT'}
                  />
                  <div className="db-cell-sub">
                    Khách hàng mới sẽ được tạo hồ sơ để lưu lịch sử dịch vụ.
                  </div>
                </div>
              )}

              <div className="db-field">
                <label htmlFor="walkin-barber">Thợ phục vụ *</label>
                <select
                  id="walkin-barber"
                  className="db-input"
                  value={maTho}
                  onChange={(e) => {
                    idempotencyKeyRef.current = null;
                    setMaTho(e.target.value);
                  }}
                  required
                >
                  <option value="">Chọn thợ</option>
                  {catalog.barbers.map((barber) => (
                    <option key={barber.MaTho} value={barber.MaTho}>
                      {barber.HoTen}
                    </option>
                  ))}
                </select>
              </div>

              <div className="db-field">
                <label>Dịch vụ (tối đa 10) *</label>
                <div className="db-radio-list">
                  {catalog.services.map((service) => (
                    <label
                      className={`db-radio-option ${dichVu.includes(service.MaDV) ? 'selected' : ''}`}
                      key={service.MaDV}
                    >
                      <input
                        type="checkbox"
                        checked={dichVu.includes(service.MaDV)}
                        onChange={() => toggleService(service.MaDV)}
                        disabled={!dichVu.includes(service.MaDV) && dichVu.length >= 10}
                      />
                      <div>
                        <div className="db-cell-main">{service.TenDV}</div>
                        <div className="db-cell-sub">
                          {fmtMoney(service.DonGia)} · {service.ThoiLuongPhut} phút
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="db-field">
                <label>Phương thức thanh toán *</label>
                <div className="db-radio-list">
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([method, label]) => (
                    <label
                      className={`db-radio-option ${phuongThuc === method ? 'selected' : ''}`}
                      key={method}
                    >
                      <input
                        type="radio"
                        name="walkin-payment"
                        value={method}
                        checked={phuongThuc === method}
                        onChange={() => {
                          idempotencyKeyRef.current = null;
                          setPhuongThuc(method);
                        }}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {error && <div className="db-error-banner">{error}</div>}

        <div className="db-modal-actions">
          <button
            type="button"
            className="db-btn db-btn-outline"
            onClick={onClose}
            disabled={submitting}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="db-btn db-btn-primary"
            disabled={!canSubmit}
          >
            {submitting
              ? 'Đang xử lý...'
              : phuongThuc === 'CHUYENKHOAN_QR'
                ? 'Hiện mã QR thanh toán'
                : 'Tạo hóa đơn'}
          </button>
        </div>
        </form>
      )}
    </ModalShell>
  );
}
