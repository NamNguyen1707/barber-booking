import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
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
import { getServiceDescription } from '../utils/serviceDescriptions';
import './Booking.css';

const MAX_DAYS = 14;
const DRAFT_KEY = 'gentcut_booking_draft';
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// Ảnh chân dung dự phòng khi trường AnhDaiDien từ DB chưa có file tĩnh tương ứng
const BARBER_FALLBACK_PHOTOS = [
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1534030347209-467a5b0ad3e6?auto=format&fit=crop&w=400&q=80',
];

const BASELINE_SLOTS = (() => {
  const arr = [];
  for (let m = 8 * 60 + 30; m <= 22 * 60; m += 30) {
    arr.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return arr;
})();

const isSignatureService = (srv) =>
  String(srv?.TenDV || '').trim().toLowerCase() === 'the signature';

function formatServiceMinutes(minutes) {
  return `${Number(minutes) || 0} phút`;
}

function getInitialBookingDate(today, maxDate, draftDate) {
  if (draftDate && draftDate >= today && draftDate <= maxDate) return draftDate;
  const vnNow = new Date(Date.now() + 7 * 3600 * 1000);
  const hhmm = vnNow.toISOString().slice(11, 16);
  if (hhmm >= '19:00') {
    const tomorrow = addDays(today, 1);
    return tomorrow <= maxDate ? tomorrow : today;
  }
  return today;
}

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function BarberPortrait({ barber, fallbackIndex = 0 }) {
  const fallbackUrl = BARBER_FALLBACK_PHOTOS[fallbackIndex % BARBER_FALLBACK_PHOTOS.length];
  const [stage, setStage] = useState(barber?.AnhDaiDien ? 'primary' : 'fallback');

  const src =
    stage === 'primary' ? barber.AnhDaiDien : stage === 'fallback' ? fallbackUrl : '';

  const handleImageError = () => {
    setStage((prev) => (prev === 'primary' && fallbackUrl ? 'fallback' : 'initials'));
  };

  return (
    <div className="bk-barber-frame">
      {stage === 'initials' || !src ? (
        <span>{getInitials(barber.HoTen)}</span>
      ) : (
        <img
          src={src}
          alt={barber.HoTen}
          className="bk-barber-img"
          onError={handleImageError}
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

export default function Booking() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const today = useMemo(() => vnToday(), []);
  const maxDate = useMemo(() => addDays(today, MAX_DAYS), [today]);

  const initialDraft = useMemo(() => readDraft(), []);
  const paramService = Number(searchParams.get('service')) || null;
  const paramBarber = Number(searchParams.get('barber')) || null;

  const [catalog, setCatalog] = useState({
    services: [],
    barbers: [],
    error: '',
    loaded: false,
  });

  const [selectedServices, setSelectedServices] = useState(() => {
    if (paramService) return [paramService];
    if (Array.isArray(initialDraft?.selectedServices) && initialDraft.selectedServices.length) {
      return initialDraft.selectedServices;
    }
    if (Array.isArray(initialDraft?.services) && initialDraft.services.length) {
      return initialDraft.services.map((s) => s.MaDV).filter(Boolean);
    }
    return [];
  });
  const [maTho, setMaTho] = useState(
    () => paramBarber || initialDraft?.maTho || initialDraft?.barber?.MaTho || null
  );
  const [date, setDate] = useState(() =>
    getInitialBookingDate(today, maxDate, initialDraft?.date)
  );
  const [time, setTime] = useState(() => initialDraft?.time || '');
  const [note, setNote] = useState(() => initialDraft?.note || '');

  const [slotsState, setSlotsState] = useState({
    key: '',
    available: [],
    error: '',
  });

  const [submitError, setSubmitError] = useState('');

  const syncCatalog = useMemo(
    () => (isCancelled = () => false) => {
      Promise.all([api.get('/services'), api.get('/barbers')])
        .then(([srvRes, brbRes]) => {
          if (isCancelled()) return;
          const realServices = Array.isArray(srvRes.data) ? srvRes.data : [];
          const realBarbers = Array.isArray(brbRes.data) ? brbRes.data : [];

          setCatalog({
            services: realServices,
            barbers: realBarbers,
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
              const defaultMain =
                realServices.find((s) => isSignatureService(s)) ||
                realServices.find((s) => s.LoaiDV === 'Combo') ||
                realServices[0];
              return defaultMain ? [defaultMain.MaDV] : [];
            });
          } else {
            setSelectedServices([]);
          }

          if (realBarbers.length > 0) {
            setMaTho((prev) => {
              if (realBarbers.some((b) => b.MaTho === prev)) return prev;
              if (paramBarber && realBarbers.some((b) => b.MaTho === paramBarber)) return paramBarber;
              return realBarbers[0].MaTho;
            });
          } else {
            setMaTho(null);
          }
        })
        .catch((e) => {
          if (isCancelled()) return;
          setCatalog({
            services: [],
            barbers: [],
            error: errMsg(e),
            loaded: true,
          });
        });
    },
    [paramBarber, paramService]
  );

  const loadCatalog = () => {
    setCatalog((prev) => ({ ...prev, loaded: false, error: '' }));
    syncCatalog();
  };

  useEffect(() => {
    let cancelled = false;
    syncCatalog(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [syncCatalog]);

  const mainServices = useMemo(
    () => catalog.services.filter((s) => s.LoaiDV === 'Combo'),
    [catalog.services]
  );

  const mainServiceIdSet = useMemo(
    () => new Set(mainServices.map((s) => s.MaDV)),
    [mainServices]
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
    catalog.loaded && !catalog.error && dvKey && maTho && date ? `${dvKey}|${maTho}|${date}` : '';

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

  const availableSlotSet = useMemo(() => new Set(slotsState.available), [slotsState.available]);

  const displayedSlots = useMemo(() => {
    const baseSet = new Set(BASELINE_SLOTS);
    const hasExtra = slotsState.available.some((t) => !baseSet.has(t));
    if (!hasExtra) return BASELINE_SLOTS;
    return Array.from(new Set([...BASELINE_SLOTS, ...slotsState.available])).sort();
  }, [slotsState.available]);

  const slotGroups = useMemo(() => {
    return [
      { label: 'BUỔI SÁNG', slots: displayedSlots.filter((t) => t < '12:00') },
      { label: 'BUỔI CHIỀU', slots: displayedSlots.filter((t) => t >= '12:00' && t < '18:00') },
      { label: 'BUỔI TỐI', slots: displayedSlots.filter((t) => t >= '18:00') },
    ];
  }, [displayedSlots]);

  const handleSelectMainService = (serviceId) => {
    setSelectedServices((prev) => {
      const hasThis = prev.includes(serviceId);
      const withoutMain = prev.filter((id) => !mainServiceIdSet.has(id));
      return hasThis ? withoutMain : [serviceId, ...withoutMain];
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

  const handleContinueToCheckout = () => {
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

    const bookingDraft = {
      services: chosenServices,
      barber: selectedBarber,
      date,
      time,
      totalDuration: totalMin,
      endTime: addMinutes(time, totalMin),
      subtotal: totalMoney,
      deposit: depositMoney,
      remaining: remainingMoney,
      note: note.trim(),
      selectedServices,
      maTho,
    };

    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(bookingDraft));
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }

    navigate('/checkout', { state: bookingDraft });
  };

  return (
    <div className="bk-page">
      <SiteHeader />

      <main className="bk-main">
        {catalog.loaded && catalog.error && (
          <div className="bk-notice-banner" role="alert">
            <span>
              Không thể kết nối máy chủ dữ liệu ({catalog.error}).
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

          {!catalog.loaded ? (
            <>
              <span className="bk-sublabel">DỊCH VỤ CẮT TÓC CHÍNH (CHỌN 1)</span>
              <div className="bk-combo-grid" aria-hidden="true">
                {[1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="bk-skeleton bk-skeleton-combo" />
                ))}
              </div>
              <span className="bk-sublabel">DỊCH VỤ THÊM (CHỌN NHIỀU)</span>
              <div className="bk-addon-grid" aria-hidden="true">
                {[1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="bk-skeleton bk-skeleton-addon" />
                ))}
              </div>
            </>
          ) : catalog.error ? (
            <div className="bk-state-box error">
              Không tải được danh sách dịch vụ từ máy chủ. Vui lòng kiểm tra kết nối backend.
            </div>
          ) : catalog.services.length === 0 ? (
            <div className="bk-state-box">Hiện chưa có dịch vụ nào khả dụng.</div>
          ) : (
            <>
              {mainServices.length > 0 && (
                <>
                  <span className="bk-sublabel">DỊCH VỤ CẮT TÓC CHÍNH (CHỌN 1)</span>
                  <div className="bk-combo-grid">
                    {mainServices.map((srv) => {
                      const isSelected = selectedServices.includes(srv.MaDV);
                      const isPopular = isSignatureService(srv);
                      return (
                        <button
                          key={srv.MaDV}
                          type="button"
                          onClick={() => handleSelectMainService(srv.MaDV)}
                          className={`bk-combo-card ${isSelected ? 'selected' : ''}`}
                        >
                          <div className="bk-combo-head">
                            <span className="bk-radio" aria-hidden="true">
                              {isSelected && <span className="bk-radio-dot" />}
                            </span>
                            <span className="bk-combo-name">{srv.TenDV}</span>
                            {isPopular && <span className="bk-popular-tag">Phổ biến</span>}
                          </div>
                          <span className="bk-combo-duration">
                            {formatServiceMinutes(srv.ThoiLuongPhut)}
                          </span>
                          <p className="bk-combo-desc">{getServiceDescription(srv)}</p>
                          <span className="bk-combo-price">{fmtMoney(srv.DonGia)}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {addons.length > 0 && (
                <>
                  <span className="bk-sublabel">DỊCH VỤ THÊM (CHỌN NHIỀU)</span>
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
                          <div className="bk-addon-body">
                            <div className="bk-addon-head">
                              <span className="bk-addon-name">{srv.TenDV}</span>
                              <span className="bk-addon-price">{fmtMoney(srv.DonGia)}</span>
                            </div>
                            <span className="bk-addon-duration">
                              {formatServiceMinutes(srv.ThoiLuongPhut)}
                            </span>
                            <p className="bk-addon-desc">{getServiceDescription(srv)}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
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

              {!catalog.loaded ? (
                <div className="bk-barbers-grid" aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div key={idx}>
                      <div className="bk-skeleton bk-skeleton-barber-frame" />
                      <div className="bk-skeleton bk-skeleton-line" />
                      <div className="bk-skeleton bk-skeleton-line short" />
                    </div>
                  ))}
                </div>
              ) : catalog.error ? (
                <div className="bk-state-box error">Không tải được danh sách thợ.</div>
              ) : catalog.barbers.length === 0 ? (
                <div className="bk-state-box">Hiện chưa có thợ cắt tóc khả dụng.</div>
              ) : (
                <div className="bk-barbers-grid">
                  {catalog.barbers.map((b, idx) => {
                    const isSelected = b.MaTho === maTho;
                    return (
                      <button
                        key={b.MaTho}
                        type="button"
                        onClick={() => handleSelectBarber(b.MaTho)}
                        className={`bk-barber-card ${isSelected ? 'selected' : ''}`}
                      >
                        <BarberPortrait
                          key={`${b.MaTho}-${b.AnhDaiDien || ''}`}
                          barber={b}
                          fallbackIndex={idx}
                        />
                        <div className="bk-barber-name">{b.HoTen}</div>
                        <div className="bk-barber-role">{b.ChuyenMon || 'MASTER BARBER'}</div>
                      </button>
                    );
                  })}
                </div>
              )}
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
           

            {!catalog.loaded || slotsLoading ? (
              <div className="bk-state-box">Đang kiểm tra khung giờ trống...</div>
            ) : catalog.error ? (
              <div className="bk-state-box error">
                Không thể kiểm tra khung giờ khi chưa kết nối được hệ thống.
              </div>
            ) : !slotsQueryKey ? (
              <div className="bk-state-box">
                Vui lòng chọn ít nhất một dịch vụ và thợ cắt tóc để xem khung giờ trống.
              </div>
            ) : slotsState.error ? (
              <div className="bk-error-box">{slotsState.error}</div>
            ) : (
              <>
                {slotsState.available.length === 0 && (
                  <div className="bk-empty-slots-hint">
                    <span>Ngày này không còn khung giờ trống phù hợp.</span>
                    {date === today && addDays(today, 1) <= maxDate && (
                      <button
                        type="button"
                        onClick={() => handleSelectDate(addDays(today, 1))}
                        className="bk-retry-btn"
                      >
                        Chọn ngày mai
                      </button>
                    )}
                  </div>
                )}
                {slotGroups.map((group) => (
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
                ))}
                <p className="bk-slot-note">
                  Khung giờ màu xám là giờ đã qua hoặc cần đặt trước ít nhất 3 giờ.
                </p>
              </>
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
              onClick={handleContinueToCheckout}
              className="bk-submit-btn"
            >
              TIẾP TỤC XÁC NHẬN
            </button>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
