import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import {
  addDays,
  addMinutes,
  fmtDate,
  fmtMoney,
  getInitials,
  vnToday,
  weekdayOf,
} from '../utils/format';
import './Booking.css';

const MAX_DAYS = 14;
const DRAFT_KEY = 'gentcut_booking_draft';
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// Dữ liệu xem trước nếu backend chưa chạy
const PREVIEW_SERVICES = [
  {
    MaDV: 101,
    TenDV: 'Regular',
    LoaiDV: 'Combo',
    DonGia: 150000,
    ThoiLuongPhut: 40,
    MoTaDV: 'Tư vấn, cắt, sấy, tạo kiểu',
  },
  {
    MaDV: 102,
    TenDV: 'Signature',
    LoaiDV: 'Combo',
    DonGia: 200000,
    ThoiLuongPhut: 60,
    MoTaDV: 'Tư vấn, cắt, sấy, tạo kiểu',
    popular: true,
  },
  {
    MaDV: 103,
    TenDV: 'Ultimate',
    LoaiDV: 'Combo',
    DonGia: 250000,
    ThoiLuongPhut: 90,
    MoTaDV: 'Bao gồm cạo râu',
  },
  {
    MaDV: 104,
    TenDV: 'Uốn tóc nam',
    LoaiDV: 'UonToc',
    DonGia: 599000,
    ThoiLuongPhut: 120,
  },
  {
    MaDV: 105,
    TenDV: 'Nhuộm tóc nam',
    LoaiDV: 'NhuomToc',
    DonGia: 599000,
    ThoiLuongPhut: 120,
  },
  {
    MaDV: 106,
    TenDV: 'Cạo râu khăn nóng',
    LoaiDV: 'CatGoi',
    DonGia: 100000,
    ThoiLuongPhut: 20,
  },
  {
    MaDV: 107,
    TenDV: 'Gội đầu dưỡng sinh',
    LoaiDV: 'CatGoi',
    DonGia: 90000,
    ThoiLuongPhut: 30,
  },
];

const PREVIEW_BARBERS = [
  {
    MaTho: 1,
    HoTen: 'Julian Vance',
    ChuyenMon: 'MASTER BARBER',
    AnhDaiDien: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 2,
    HoTen: 'Arthur Penhaligon',
    ChuyenMon: 'SENIOR STYLIST',
    AnhDaiDien: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 3,
    HoTen: 'Elias Thorne',
    ChuyenMon: 'TRADITIONALIST',
    AnhDaiDien: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 4,
    HoTen: 'Dang Chi Dung',
    ChuyenMon: 'SENIOR STYLIST',
    AnhDaiDien: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 5,
    HoTen: 'Tran Dang Khoa',
    ChuyenMon: 'MASTER BARBER',
    AnhDaiDien: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 6,
    HoTen: 'Tran Thanh Huy',
    ChuyenMon: 'TRADITIONALIST',
    AnhDaiDien: 'https://images.unsplash.com/photo-1534030347209-467a5b0ad3e6?auto=format&fit=crop&w=400&q=80',
  },
];

const BASELINE_SLOTS = (() => {
  const arr = [];
  for (let m = 8 * 60 + 30; m <= 22 * 60; m += 30) {
    arr.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return arr;
})();

const PREVIEW_AVAILABLE_SLOTS = new Set([
  '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00',
]);

function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h} giờ ${rem} phút` : `${h} giờ`;
  }
  return `${m} phút`;
}

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function BarberPortrait({ barber }) {
  const [broken, setBroken] = useState(!barber.AnhDaiDien);
  return (
    <div className="bk-barber-frame">
      {broken ? (
        <span>{getInitials(barber.HoTen)}</span>
      ) : (
        <img
          src={barber.AnhDaiDien}
          alt={barber.HoTen}
          className="bk-barber-img"
          onError={() => setBroken(true)}
        />
      )}
    </div>
  );
}

function BookingCalendar({ value, onChange, min, max }) {
  const [ym, setYm] = useState(() => (value || min).slice(0, 7));
  const [year, month] = ym.split('-').map(Number);

  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();

  const cells = [];
  for (let i = firstWeekday - 1; i >= 0; i -= 1) {
    cells.push({ label: prevMonthDays - i, key: null, disabled: true });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const key = `${ym}-${String(d).padStart(2, '0')}`;
    cells.push({ label: d, key, disabled: key < min || key > max });
  }
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ label: nextDay, key: null, disabled: true });
    nextDay += 1;
  }

  const shiftMonth = (delta) => {
    const nextYm = new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
    setYm(nextYm);
  };

  return (
    <div className="bk-calendar-card">
      <div className="bk-cal-header">
        <span className="bk-cal-month">
          Tháng {month}, {year}
        </span>
        <div className="bk-cal-nav">
          <button
            type="button"
            className="bk-cal-nav-btn"
            onClick={() => shiftMonth(-1)}
            disabled={ym <= min.slice(0, 7)}
            aria-label="Tháng trước"
          >
            ‹
          </button>
          <button
            type="button"
            className="bk-cal-nav-btn"
            onClick={() => shiftMonth(1)}
            disabled={ym >= max.slice(0, 7)}
            aria-label="Tháng sau"
          >
            ›
          </button>
        </div>
      </div>

      <div className="bk-cal-grid">
        {WEEKDAYS.map((day) => (
          <div key={day} className="bk-cal-weekday">
            {day}
          </div>
        ))}
        {cells.map((c, idx) => (
          <button
            key={c.key || `pad-${idx}`}
            type="button"
            disabled={c.disabled || !c.key}
            onClick={() => c.key && onChange(c.key)}
            className={`bk-cal-day ${c.key === min ? 'today' : ''} ${c.key && c.key === value ? 'selected' : ''}`}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Mã QR minh họa chuẩn cho màn hình nhận mã cọc giữ chỗ.
 */
function DepositQrSvg({ code }) {
  const cells = useMemo(() => {
    const size = 21;
    let seed = 0;
    for (let i = 0; i < code.length; i += 1) {
      seed = (seed * 31 + code.charCodeAt(i)) >>> 0;
    }
    const grid = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= size - 7;
        const inBottomLeft = r >= size - 7 && c < 7;
        let filled;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          filled =
            lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
        } else {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          filled = (seed & 3) === 0 || (r + c) % 5 === 0;
        }
        if (filled) grid.push({ r, c });
      }
    }
    return grid;
  }, [code]);

  return (
    <svg width="168" height="168" viewBox="0 0 21 21" aria-label={`QR ${code}`}>
      <rect width="21" height="21" fill="#ffffff" />
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#1d1915" />
      ))}
    </svg>
  );
}

export default function Booking() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const today = useMemo(() => vnToday(), []);
  const maxDate = useMemo(() => addDays(today, MAX_DAYS), [today]);

  const initialDraft = useMemo(() => readDraft(), []);
  const paramService = Number(searchParams.get('service')) || null;
  const paramBarber = Number(searchParams.get('barber')) || null;

  const [catalog, setCatalog] = useState({
    services: PREVIEW_SERVICES,
    barbers: PREVIEW_BARBERS,
    isPreview: true,
    error: '',
    loaded: false,
  });

  const [selectedServices, setSelectedServices] = useState(() => {
    if (paramService) return [paramService];
    if (initialDraft?.selectedServices?.length) return initialDraft.selectedServices;
    return [102];
  });
  const [maTho, setMaTho] = useState(
    () => paramBarber || initialDraft?.maTho || 2
  );
  const [date, setDate] = useState(() => {
    const d = initialDraft?.date;
    if (d && d >= today && d <= maxDate) return d;
    return today;
  });
  const [time, setTime] = useState(() => initialDraft?.time || '');
  const [note, setNote] = useState(() => initialDraft?.note || '');

  const [slotsState, setSlotsState] = useState({
    key: '',
    available: [],
    error: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const syncCatalog = useMemo(
    () => (isCancelled = () => false) => {
      Promise.all([api.get('/services'), api.get('/barbers')])
        .then(([srvRes, brbRes]) => {
          if (isCancelled()) return;
          const realServices = Array.isArray(srvRes.data) ? srvRes.data : [];
          const realBarbers = Array.isArray(brbRes.data) ? brbRes.data : [];

          setCatalog({
            services: realServices.length > 0 ? realServices : PREVIEW_SERVICES,
            barbers: realBarbers.length > 0 ? realBarbers : PREVIEW_BARBERS,
            isPreview: realServices.length === 0 || realBarbers.length === 0,
            error: '',
            loaded: true,
          });

          if (realServices.length > 0) {
            setSelectedServices((prev) => {
              const valid = prev.filter((id) => realServices.some((s) => s.MaDV === id));
              if (valid.length > 0) return valid;
              if (paramService && realServices.some((s) => s.MaDV === paramService)) {
                return [paramService];
              }
              const firstCombo = realServices.find((s) => s.LoaiDV === 'Combo') || realServices[0];
              return firstCombo ? [firstCombo.MaDV] : [];
            });
          }
          if (realBarbers.length > 0) {
            setMaTho((prev) => {
              if (realBarbers.some((b) => b.MaTho === prev)) return prev;
              if (paramBarber && realBarbers.some((b) => b.MaTho === paramBarber)) return paramBarber;
              return realBarbers[0].MaTho;
            });
          }
        })
        .catch((e) => {
          if (isCancelled()) return;
          setCatalog({
            services: PREVIEW_SERVICES,
            barbers: PREVIEW_BARBERS,
            isPreview: true,
            error: errMsg(e),
            loaded: true,
          });
        });
    },
    [paramBarber, paramService]
  );

  const loadCatalog = () => syncCatalog();

  useEffect(() => {
    let cancelled = false;
    syncCatalog(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [syncCatalog]);

  const combos = useMemo(
    () => catalog.services.filter((s) => s.LoaiDV === 'Combo'),
    [catalog.services]
  );
  const addons = useMemo(
    () => catalog.services.filter((s) => s.LoaiDV !== 'Combo'),
    [catalog.services]
  );

  const chosenServices = useMemo(
    () => catalog.services.filter((s) => selectedServices.includes(s.MaDV)),
    [catalog.services, selectedServices]
  );
  const totalMin = chosenServices.reduce((sum, s) => sum + (Number(s.ThoiLuongPhut) || 0), 0);
  const totalMoney = chosenServices.reduce((sum, s) => sum + (Number(s.DonGia) || 0), 0);
  const depositMoney = Math.round(totalMoney * 0.3);
  const remainingMoney = Math.max(0, totalMoney - depositMoney);
  const selectedBarber = catalog.barbers.find((b) => b.MaTho === maTho) || null;

  const dvKey = useMemo(
    () => [...selectedServices].sort((a, b) => a - b).join(','),
    [selectedServices]
  );
  const slotsQueryKey =
    !catalog.isPreview && dvKey && maTho && date ? `${dvKey}|${maTho}|${date}` : '';

  useEffect(() => {
    if (!slotsQueryKey) return undefined;
    let cancelled = false;
    api
      .get('/slots', { params: { maTho, date, dv: dvKey } })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setSlotsState({ key: slotsQueryKey, available: list, error: '' });
        setTime((prev) => (prev && list.includes(prev) ? prev : ''));
      })
      .catch((e) => {
        if (cancelled) return;
        setSlotsState({ key: slotsQueryKey, available: [], error: errMsg(e) });
        setTime('');
      });
    return () => {
      cancelled = true;
    };
  }, [slotsQueryKey, maTho, date, dvKey]);

  const slotsLoading = Boolean(slotsQueryKey) && slotsState.key !== slotsQueryKey;

  const availableSlotSet = useMemo(() => {
    if (catalog.isPreview) return PREVIEW_AVAILABLE_SLOTS;
    return new Set(slotsState.available);
  }, [catalog.isPreview, slotsState.available]);

  const displayedSlots = useMemo(() => {
    if (catalog.isPreview) return BASELINE_SLOTS;
    const baseSet = new Set(BASELINE_SLOTS);
    const hasBaselineAvail = slotsState.available.some((t) => baseSet.has(t));
    if (hasBaselineAvail || slotsState.available.length === 0) return BASELINE_SLOTS;
    return Array.from(new Set([...BASELINE_SLOTS, ...slotsState.available])).sort();
  }, [catalog.isPreview, slotsState.available]);

  const slotGroups = useMemo(() => {
    return [
      { label: 'BUỔI SÁNG', slots: displayedSlots.filter((t) => t < '12:00') },
      { label: 'BUỔI CHIỀU', slots: displayedSlots.filter((t) => t >= '12:00' && t < '18:00') },
      { label: 'BUỔI TỐI', slots: displayedSlots.filter((t) => t >= '18:00') },
    ];
  }, [displayedSlots]);

  const handleSelectCombo = (comboId) => {
    const comboIds = new Set(combos.map((c) => c.MaDV));
    setSelectedServices((prev) => {
      const hasThis = prev.includes(comboId);
      const withoutCombos = prev.filter((id) => !comboIds.has(id));
      return hasThis ? withoutCombos : [comboId, ...withoutCombos];
    });
    setSubmitError('');
  };

  const handleToggleAddon = (addonId) => {
    setSelectedServices((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
    setSubmitError('');
  };

  const handleSelectBarber = (id) => {
    setMaTho(id);
    setTime('');
    setSubmitError('');
  };

  const handleSelectDate = (nextDate) => {
    setDate(nextDate);
    setTime('');
    setSubmitError('');
  };

  const handleSubmitBooking = async () => {
    setSubmitError('');

    if (chosenServices.length === 0) {
      setSubmitError('Vui lòng chọn ít nhất một dịch vụ.');
      return;
    }
    if (!selectedBarber) {
      setSubmitError('Vui lòng chọn thợ cắt tóc.');
      return;
    }
    if (!date) {
      setSubmitError('Vui lòng chọn ngày hẹn.');
      return;
    }
    if (!time) {
      setSubmitError('Vui lòng chọn khung giờ còn trống.');
      return;
    }

    if (!user) {
      try {
        sessionStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ selectedServices, maTho, date, time, note })
        );
      } catch {
        // Bỏ qua nếu trình duyệt chặn sessionStorage
      }
      navigate('/login', { state: { from: { pathname: '/booking' } } });
      return;
    }

    if (catalog.isPreview) {
      setSubmitError('Không kết nối được máy chủ dữ liệu. Vui lòng khởi động backend để chốt lịch thật.');
      return;
    }

    if (user.role !== 'KHACHHANG') {
      setSubmitError('Chỉ tài khoản khách hàng mới có thể đặt lịch online.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/bookings', {
        maTho,
        ngay: date,
        gio: time,
        dsDV: selectedServices,
        ghiChu: note.trim() || null,
      });
      sessionStorage.removeItem(DRAFT_KEY);
      setConfirmedBooking(data.booking || {
        MaLH: maTho * 100 + selectedServices.length,
        ThoCatToc: selectedBarber.HoTen,
        NgayHen: date,
        GioBatDau: time,
        GioKetThucDK: addMinutes(time, totalMin),
        TongTienTamTinh: totalMoney,
        DichVu: chosenServices.map((s) => s.TenDV).join(', '),
      });
    } catch (err) {
      setSubmitError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAfterConfirm = () => {
    setConfirmedBooking(null);
    setTime('');
    setNote('');
    loadCatalog();
  };

  return (
    <div className="bk-page">
      <SiteHeader />

      <main className="bk-main">
        {catalog.loaded && catalog.isPreview && (
          <div className="bk-notice-banner" role="status">
            <span>
              Chưa kết nối được máy chủ dữ liệu ({catalog.error || 'backend chưa khởi động'}). Đang hiển thị giao diện xem trước.
            </span>
            <button type="button" onClick={loadCatalog} className="bk-retry-btn">
              Thử kết nối lại
            </button>
          </div>
        )}

        {/* ================= 01 CHỌN DỊCH VỤ ================= */}
        <section className="bk-services-section">
          <h1 className="bk-step-title">
            <span className="bk-step-num">01</span>
            Chọn dịch vụ
          </h1>

          {combos.length > 0 && (
            <>
              <span className="bk-sublabel">COMBO (CHỌN 1)</span>
              <div className="bk-combo-grid">
                {combos.map((srv, idx) => {
                  const isSelected = selectedServices.includes(srv.MaDV);
                  const isPopular = srv.popular || (combos.length === 1 && idx === 0) || idx === 1;
                  return (
                    <button
                      key={srv.MaDV}
                      type="button"
                      onClick={() => handleSelectCombo(srv.MaDV)}
                      className={`bk-combo-card ${isSelected ? 'selected' : ''}`}
                    >
                      <div className="bk-combo-head">
                        <span className="bk-radio" aria-hidden="true">
                          {isSelected && <span className="bk-radio-dot" />}
                        </span>
                        <span className="bk-combo-name">{srv.TenDV}</span>
                        {isPopular && <span className="bk-popular-tag">Phổ biến</span>}
                      </div>
                      <span className="bk-combo-duration">{formatDuration(srv.ThoiLuongPhut)}</span>
                      <p className="bk-combo-desc">
                        {srv.MoTaDV || 'Tư vấn, cắt, sấy, tạo kiểu chuẩn mực'}
                      </p>
                      <span className="bk-combo-price">{fmtMoney(srv.DonGia)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {addons.length > 0 && (
            <>
              <span className="bk-sublabel">DỊCH VỤ THÊM</span>
              <div className="bk-addon-grid">
                {addons.map((srv) => {
                  const isSelected = selectedServices.includes(srv.MaDV);
                  return (
                    <button
                      key={srv.MaDV}
                      type="button"
                      onClick={() => handleToggleAddon(srv.MaDV)}
                      className={`bk-addon-card ${isSelected ? 'selected' : ''}`}
                    >
                      <span className="bk-checkbox" aria-hidden="true">
                        {isSelected ? '✓' : ''}
                      </span>
                      <div>
                        <div className="bk-addon-name">{srv.TenDV}</div>
                        <div className="bk-addon-meta">
                          {formatDuration(srv.ThoiLuongPhut)} · {fmtMoney(srv.DonGia)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* ================= 02 THỢ + 03 NGÀY | 04 GIỜ | TÓM TẮT ================= */}
        <div className="bk-lower-grid">
          {/* Cột trái: 02 Chọn thợ + 03 Chọn ngày */}
          <div>
            <section className="bk-barbers-block">
              <h2 className="bk-step-title">
                <span className="bk-step-num">02</span>
                Chọn thợ
              </h2>

              <div className="bk-barbers-grid">
                {catalog.barbers.map((b) => {
                  const isSelected = b.MaTho === maTho;
                  return (
                    <button
                      key={b.MaTho}
                      type="button"
                      onClick={() => handleSelectBarber(b.MaTho)}
                      className={`bk-barber-card ${isSelected ? 'selected' : ''}`}
                    >
                      <BarberPortrait barber={b} />
                      <div className="bk-barber-name">{b.HoTen}</div>
                      <div className="bk-barber-role">{b.ChuyenMon || 'MASTER BARBER'}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="bk-step-title">
                <span className="bk-step-num">03</span>
                Chọn ngày
              </h2>

              <BookingCalendar
                value={date}
                onChange={handleSelectDate}
                min={today}
                max={maxDate}
              />
              <p className="bk-cal-hint">Đặt trước tối đa 14 ngày, tối thiểu 3 giờ</p>
            </section>
          </div>

          {/* Cột giữa: 04 Chọn giờ */}
          <section>
            <h2 className="bk-step-title">
              <span className="bk-step-num">04</span>
              Chọn giờ
            </h2>

            <div className="bk-legend">
              <span className="bk-legend-item">
                <span className="bk-legend-box free" />
                Trống
              </span>
              <span className="bk-legend-item">
                <span className="bk-legend-box picked" />
                Đã chọn
              </span>
              <span className="bk-legend-item">
                <span className="bk-legend-box busy" />
                Không khả dụng
              </span>
            </div>

            {slotsLoading ? (
              <p style={{ fontSize: '0.8rem', color: '#787169' }}>Đang kiểm tra khung giờ trống...</p>
            ) : slotsState.error ? (
              <div className="bk-error-box">{slotsState.error}</div>
            ) : (
              slotGroups.map((group) => (
                <div key={group.label} className="bk-slot-group">
                  <span className="bk-sublabel">{group.label}</span>
                  <div className="bk-slot-grid">
                    {group.slots.map((slot) => {
                      const isAvailable = availableSlotSet.has(slot);
                      const isSelected = time === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => {
                            setTime(slot);
                            setSubmitError('');
                          }}
                          className={`bk-slot-btn ${isSelected ? 'selected' : ''}`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Cột phải: Tóm tắt lịch hẹn */}
          <aside className="bk-summary-card">
            <h2 className="bk-summary-title">Tóm tắt lịch hẹn</h2>

            <div className="bk-summary-rows">
              {chosenServices.length > 0 ? (
                chosenServices.map((srv) => (
                  <div key={srv.MaDV} className="bk-summary-row">
                    <span className="bk-summary-label">{srv.TenDV}</span>
                    <span className="bk-summary-val">{fmtMoney(srv.DonGia)}</span>
                  </div>
                ))
              ) : (
                <div className="bk-summary-row">
                  <span className="bk-summary-label">Chưa chọn dịch vụ</span>
                  <span className="bk-summary-val">—</span>
                </div>
              )}

              <div className="bk-summary-row">
                <span className="bk-summary-label">Tổng thời lượng</span>
                <span className="bk-summary-val">{totalMin ? `${totalMin} phút` : '—'}</span>
              </div>

              <div className="bk-summary-row">
                <span className="bk-summary-label">Giờ kết thúc dự kiến</span>
                <span className="bk-summary-val">
                  {time && totalMin ? addMinutes(time, totalMin) : '—'}
                </span>
              </div>

              <div className="bk-summary-row">
                <span className="bk-summary-label">Thợ</span>
                <span className="bk-summary-val">
                  {selectedBarber ? selectedBarber.HoTen : 'Chưa chọn'}
                </span>
              </div>
            </div>

            <hr className="bk-summary-divider" />

            <div>
              <div className="bk-summary-datetime-label">Ngày &amp; giờ</div>
              <div className="bk-summary-datetime-val">
                <div>{date ? `${weekdayOf(date)}, ${fmtDate(date)}` : 'Chưa chọn ngày'}</div>
                <div>{time || 'Chưa chọn giờ'}</div>
              </div>
            </div>

            <hr className="bk-summary-divider" />

            <div className="bk-summary-total-row">
              <span className="bk-summary-total-label">Tạm tính</span>
              <span className="bk-summary-total-val">{fmtMoney(totalMoney)}</span>
            </div>

            <p className="bk-deposit-text">
              Tiền cọc giữ chỗ (30%): {fmtMoney(depositMoney)}
            </p>
            <p className="bk-remaining-text">
              Còn lại thanh toán khi đến: {fmtMoney(remainingMoney)}
            </p>

            <div>
              <label htmlFor="bk-note" className="bk-note-label">
                YÊU CẦU THÊM
              </label>
              <textarea
                id="bk-note"
                rows={3}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: nước uống, không gian yên tĩnh, kiểu tóc mong muốn..."
                className="bk-note-textarea"
              />
            </div>

            <div className="bk-policy">
              <span>
                Được đến trễ tối đa 30 phút (muộn nhất {time ? addMinutes(time, 30) : '—'}), quá giờ tiệm có thể hủy và giữ cọc.
              </span>
              <span>Hủy trước giờ hẹn ít nhất 2 giờ được hoàn 100% cọc.</span>
            </div>

            {submitError && (
              <div className="bk-error-box" role="alert">
                {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmitBooking}
              disabled={submitting}
              className="bk-submit-btn"
            >
              {submitting ? 'ĐANG XỬ LÝ...' : 'CHỐT LỊCH VÀ NHẬN MÃ QR CỌC'}
            </button>
          </aside>
        </div>
      </main>

      <SiteFooter />

      {/* ================= MODAL MÃ QR TIỀN CỌC ================= */}
      {confirmedBooking && (
        <div className="bk-modal-backdrop" role="dialog" aria-modal="true">
          <div className="bk-modal-card">
            <h3 className="bk-modal-title">Đặt lịch thành công</h3>
            <p className="bk-modal-sub">
              Quét mã QR bên dưới để thanh toán tiền cọc giữ chỗ 30%.
            </p>

            <div className="bk-qr-box">
              <DepositQrSvg code={`GENTCUT-LH${confirmedBooking.MaLH}-${depositMoney}`} />
              <span style={{ fontSize: '0.72rem', marginTop: '0.5rem', color: '#7a5a0f', fontWeight: 600 }}>
                Nội dung CK: GENTCUT LH{confirmedBooking.MaLH}
              </span>
            </div>

            <div className="bk-modal-details">
              <div className="bk-summary-row">
                <span className="bk-summary-label">Mã lịch hẹn</span>
                <span className="bk-summary-val">#{confirmedBooking.MaLH}</span>
              </div>
              <div className="bk-summary-row">
                <span className="bk-summary-label">Thợ phụ trách</span>
                <span className="bk-summary-val">{confirmedBooking.ThoCatToc}</span>
              </div>
              <div className="bk-summary-row">
                <span className="bk-summary-label">Thời gian</span>
                <span className="bk-summary-val">
                  {fmtDate(confirmedBooking.NgayHen)} · {confirmedBooking.GioBatDau} – {confirmedBooking.GioKetThucDK}
                </span>
              </div>
              <div className="bk-summary-row">
                <span className="bk-summary-label">Số tiền cọc (30%)</span>
                <span className="bk-summary-val" style={{ color: '#a67c1e', fontWeight: 700 }}>
                  {fmtMoney(Math.round((Number(confirmedBooking.TongTienTamTinh) || totalMoney) * 0.3))}
                </span>
              </div>
            </div>

            <div className="bk-modal-actions">
              <Link to="/" className="bk-modal-secondary">
                Về trang chủ
              </Link>
              <button
                type="button"
                onClick={handleResetAfterConfirm}
                className="bk-modal-primary"
              >
                Đặt lịch khác
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
