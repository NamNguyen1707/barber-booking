import { useEffect, useState } from 'react';
import api, { errMsg } from '../../api/client';
import { fmtMoney } from '../../utils/format';
import {
  PAYMENT_METHOD_LABELS,
  SERVICE_TYPE_LABELS,
  fmtDateTimeShort,
  hhmm,
  isBookingOverdue,
} from '../../utils/adminHelpers';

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
export function CreateInvoiceModal({ booking, onClose, onSuccess }) {
  const [phuongThuc, setPhuongThuc] = useState('TIENMAT');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!booking) return null;

  const tongTienDV = Number(booking.TongTienTamTinh) || 0;
  const tienCoc = Number(booking.tienCoc ?? booking.TienCoc ?? 0);
  const uocTinhConLai = Math.max(0, tongTienDV - tienCoc);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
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

  return (
    <ModalShell
      title={`Lập hóa đơn · #LH${booking.MaLH}`}
      subtitle={`${booking.KhachHang} · ${booking.DichVu} (${booking.ThoCat})`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="db-modal-box">
          <div className="db-modal-row">
            <span>Tổng tiền dịch vụ</span>
            <strong>{fmtMoney(tongTienDV)}</strong>
          </div>
          <div className="db-modal-row">
            <span>Giảm giá hạng thành viên</span>
            <span style={{ color: '#787169' }}>Tự động theo hạng khi chốt</span>
          </div>
          <div className="db-modal-row">
            <span>Tiền cọc đã trừ (30%)</span>
            <span>− {fmtMoney(tienCoc)}</span>
          </div>
          <div className="db-modal-row total">
            <span>Khách cần trả nốt (trước giảm giá)</span>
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
            {submitting ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
          </button>
        </div>
      </form>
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

  useEffect(() => {
    if (initialInvoice || !maLH) return undefined;
    let cancelled = false;
    api
      .get(`/staff/invoices/booking/${maLH}`)
      .then((res) => {
        if (!cancelled) {
          setState({ invoice: res.data, loading: false, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setState({ invoice: null, loading: false, error: errMsg(err) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialInvoice, maLH]);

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
              <span>Tổng tiền dịch vụ</span>
              <span>{fmtMoney(inv.TongTienDV)}</span>
            </div>
            <div className="db-modal-row">
              <span>Giảm giá hạng thành viên</span>
              <span>− {fmtMoney(inv.GiamGia)}</span>
            </div>
            <div className="db-modal-row">
              <span>Thành tiền hóa đơn</span>
              <strong>{fmtMoney(inv.ThanhTien)}</strong>
            </div>
            <div className="db-modal-row">
              <span>Tiền cọc đã trừ</span>
              <span>− {fmtMoney(inv.TienCocDaTru)}</span>
            </div>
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
            anhDaiDien: anhDaiDien.trim() || null,
          }
        : {
            hoTen: hoTen.trim(),
            soDienThoai: soDienThoai.trim(),
            matKhau,
            email: email.trim() || null,
            chuyenMon: chuyenMon.trim(),
            soNamKN: years,
            anhDaiDien: anhDaiDien.trim() || null,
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
            <label htmlFor="brb-avatar">Đường dẫn ảnh đại diện</label>
            <input
              id="brb-avatar"
              className="db-input"
              value={anhDaiDien}
              onChange={(e) => setAnhDaiDien(e.target.value)}
              placeholder="/img/tho/khang.jpg"
            />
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
