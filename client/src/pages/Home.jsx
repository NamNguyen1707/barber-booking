import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/client';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { fmtMoney, getInitials } from '../utils/format';
import {
  SERVICE_DESCRIPTIONS,
  getServiceDescription,
} from '../utils/serviceDescriptions';
import { getBarberStyles } from '../utils/barberStyles';
import './Home.css';

const FEATURED_COMBO_ORDER = ['the regular', 'the signature', 'the ultimate'];

const SERVICE_PHOTOS = [
  'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1512690459411-b9245aed614b?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1593702288056-7927b442d0fa?auto=format&fit=crop&w=700&q=80',
];

const SERVICE_IMAGE_BY_NAME = {
  'the regular': SERVICE_PHOTOS[0],
  'the signature': SERVICE_PHOTOS[1],
  'the refresh': SERVICE_PHOTOS[2],
  'the ultimate': 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=700&q=80',
  'cạo râu khăn nóng': 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=700&q=80',
  'gội đầu và xả tóc': SERVICE_PHOTOS[1],
  'cạo trọc (head shave)': SERVICE_PHOTOS[0],
  'young 25 (trẻ em <7t)': SERVICE_PHOTOS[0],
  'tạo kiểu tóc': SERVICE_PHOTOS[2],
  'duỗi - ép': 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
  'uốn tạo kiểu': 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
  'uốn xu hướng': 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
  'nhuộm phổ thông': 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?auto=format&fit=crop&w=700&q=80',
  'nhuộm & tẩy': 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?auto=format&fit=crop&w=700&q=80',
};

const SERVICE_IMAGE_BY_TYPE = {
  CatGoi: SERVICE_PHOTOS[0],
  Combo: SERVICE_PHOTOS[2],
  UonToc: 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
  NhuomToc: 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?auto=format&fit=crop&w=700&q=80',
};

function pickFeaturedServices(list) {
  const combos = list.filter((s) => s.LoaiDV === 'Combo');
  const others = list.filter((s) => s.LoaiDV !== 'Combo');
  const orderedCombos = [...combos].sort((a, b) => {
    const ia = FEATURED_COMBO_ORDER.indexOf(String(a.TenDV || '').trim().toLowerCase());
    const ib = FEATURED_COMBO_ORDER.indexOf(String(b.TenDV || '').trim().toLowerCase());
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return [...orderedCombos, ...others].slice(0, 3);
}

// Dữ liệu hiển thị mặc định theo thiết kế nếu máy chủ chưa bật
const FALLBACK_SERVICES = [
  {
    MaDV: 1,
    TenDV: 'The Regular',
    LoaiDV: 'Combo',
    DonGia: 150000,
    MoTaDV: SERVICE_DESCRIPTIONS['The Regular'],
    image: SERVICE_PHOTOS[0],
  },
  {
    MaDV: 2,
    TenDV: 'The Signature',
    LoaiDV: 'Combo',
    DonGia: 200000,
    MoTaDV: SERVICE_DESCRIPTIONS['The Signature'],
    image: SERVICE_PHOTOS[1],
  },
  {
    MaDV: 4,
    TenDV: 'The Ultimate',
    LoaiDV: 'Combo',
    DonGia: 250000,
    MoTaDV: SERVICE_DESCRIPTIONS['The Ultimate'],
    image: SERVICE_PHOTOS[2],
  },
];

const FALLBACK_BARBERS = [
  {
    MaTho: 1,
    HoTen: 'Đặng Chí Dũng',
    ChuyenMon: 'Fade & Kiểu tóc cổ điển',
    SoNamKN: 5,
    AnhDaiDien: '/img/tho/dung.jpg',
  },
  {
    MaTho: 2,
    HoTen: 'Trương Minh Khang',
    ChuyenMon: 'Tạo kiểu hiện đại & Textured',
    SoNamKN: 7,
    AnhDaiDien: '/img/tho/khang.jpg',
  },
  {
    MaTho: 3,
    HoTen: 'Trần Đăng Khoa',
    ChuyenMon: 'Uốn Premlock & Tạo phom',
    SoNamKN: 6,
    AnhDaiDien: '/img/tho/khoa.jpg',
  },
  {
    MaTho: 4,
    HoTen: 'Trần Thanh Huy',
    ChuyenMon: 'Cạo râu khăn nóng & Side Part',
    SoNamKN: 4,
    AnhDaiDien: '/img/tho/huy.jpg',
  },
  {
    MaTho: 5,
    HoTen: 'Lê Hoàng Minh',
    ChuyenMon: 'Nhuộm thời trang & Tẩy màu',
    SoNamKN: 5,
    AnhDaiDien: '/img/tho/minh.jpg',
  },
  {
    MaTho: 6,
    HoTen: 'Phạm Quốc Bảo',
    ChuyenMon: 'Cắt tỉa kéo & Chăm sóc da đầu',
    SoNamKN: 8,
    AnhDaiDien: '/img/tho/bao.jpg',
  },
];

function BarberStyles({ hoTen }) {
  const [failed, setFailed] = useState([]);
  const styles = getBarberStyles(hoTen).filter((s) => !failed.includes(s.image));
  if (styles.length === 0) return null;

  return (
    <div className="home-styles">
      <p className="home-styles-title">Kiểu tóc nổi bật</p>
      <div className="home-styles-grid">
        {styles.map((s) => (
          <figure key={s.image} className="home-style-item">
            <img
              src={s.image}
              alt={s.name}
              loading="lazy"
              onError={() => setFailed((prev) => [...prev, s.image])}
            />
            <figcaption>{s.name}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function PhotoBox({ src, fallbackSrc, placeholderText = '', alt, className }) {
  const [failedUrls, setFailedUrls] = useState([]);

  const activeSrc =
    src && !failedUrls.includes(src)
      ? src
      : fallbackSrc && !failedUrls.includes(fallbackSrc)
        ? fallbackSrc
        : '';

  return (
    <div className={`home-photo-box ${className}`}>
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={alt}
          className="home-photo-img"
          onError={() =>
            setFailedUrls((prev) => (prev.includes(activeSrc) ? prev : [...prev, activeSrc]))
          }
        />
      ) : (
        placeholderText && (
          <span className="home-photo-initials" aria-hidden="true">
            {placeholderText}
          </span>
        )
      )}
    </div>
  );
}

export default function Home() {
  const { hash } = useLocation();
  const [services, setServices] = useState(FALLBACK_SERVICES);
  const [barbers, setBarbers] = useState(FALLBACK_BARBERS);
  const [selectedBarber, setSelectedBarber] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/services'), api.get('/barbers')])
      .then(([srvRes, brbRes]) => {
        if (cancelled) return;
        if (Array.isArray(srvRes.data) && srvRes.data.length > 0) {
          setServices(pickFeaturedServices(srvRes.data));
        }
        if (Array.isArray(brbRes.data) && brbRes.data.length > 0) {
          setBarbers(brbRes.data);
        }
      })
      .catch(() => {
        // Giữ dữ liệu mặc định để trang chủ luôn hiển thị đầy đủ khi server chưa khởi động
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedBarber) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedBarber(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedBarber]);

  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.replace('#', ''));
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);

  const scrollToServices = () => {
    const el = document.getElementById('services');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="home-page">
      <SiteHeader />

      {/* ================= HERO ================= */}
      <section className="home-hero">
        <div className="home-hero-content">
          <span className="home-kicker">ĐẲNG CẤP ĐÃ ĐƯỢC KHẲNG ĐỊNH</span>
          <h1 className="home-hero-title">
            Tinh tế trong
            <br />
            <i>từng đường cắt</i>
          </h1>
          <p className="home-hero-desc">
            Nét chuẩn mực xưa, tinh thần thẩm mỹ mới. Chúng tôi nâng tầm từng lần chăm chút bằng tay nghề thợ tuyển và vẻ sang trọng thầm lặng.
          </p>

          <div className="home-hero-actions">
            <Link to="/booking" className="home-btn-primary">
              ĐẶT LỊCH HẸN
            </Link>
            <button type="button" onClick={scrollToServices} className="home-btn-ghost">
              XEM DỊCH VỤ
            </button>
          </div>
        </div>

        <div className="home-hero-visual">
          <PhotoBox
            src="https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=750&q=80"
            alt="Nghệ thuật cắt tóc nam GENT CUT"
            className="home-hero-main-frame"
          />
          <PhotoBox
            src="https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=550&q=80"
            alt="Tỉ mỉ trong từng đường kéo"
            className="home-hero-overlay-frame"
          />
        </div>
      </section>

      {/* ================= TRIẾT LÝ & NGHỆ THUẬT ================= */}
      <section id="about" className="home-about">
        <div className="home-about-inner">
          <div className="home-about-collage">
            <div className="home-about-left-stack">
              <PhotoBox
                src="https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=600&q=80"
                alt="Không gian tiệm cắt tóc cổ điển"
                className="home-about-small-frame"
              />
              <div className="home-quote-card">
                <h3 className="home-quote-title">Triết lý của chúng tôi</h3>
                <p className="home-quote-text">
                  “Mỗi đường kéo, một sự tinh tế.” Tiệm làm tóc dành cho những quý ông trân trọng.
                </p>
              </div>
            </div>

            <PhotoBox
              src="https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=650&q=80"
              alt="Tay nghề nghệ nhân GENT CUT"
              className="home-about-tall-frame"
            />
          </div>

          <div>
            <span className="home-kicker">NGHỆ THUẬT TAY NGHỀ</span>
            <h2 className="home-about-title">
              Hơn cả chăm chút: <i>Nghệ thuật</i> tạo nên phong cách
            </h2>
            <p className="home-about-desc">
              Tại GENT CUT, chúng tôi không chỉ cắt tóc mà còn tôn nét riêng của bạn. Mỗi buổi tư vấn bắt đầu từ đường nét gương mặt, chất tóc và câu chuyện của chính bạn.
            </p>

            <div className="home-about-list">
              <div>
                <h3 className="home-about-item-title">Thấu hiểu đường nét</h3>
                <p className="home-about-item-desc">
                  Tạo kiểu hài hòa với từng đường nét riêng trên gương mặt bạn.
                </p>
              </div>
              <div>
                <h3 className="home-about-item-title">Chăm sóc tinh tuyển</h3>
                <p className="home-about-item-desc">
                  Dầu dưỡng và liệu pháp bao mượt, chọn riêng cho làn da bạn.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= DỊCH VỤ ĐẶC TRƯNG ================= */}
      <section id="services" className="home-services">
        <div className="home-section-center-head">
          <span className="home-kicker">DỊCH VỤ DÀNH RIÊNG CHO BẠN</span>
          <h2 className="home-section-heading">
            Dịch vụ <i>đặc trưng</i>
          </h2>
        </div>

        <div className="home-services-grid">
          {services.map((srv, idx) => {
            const nameKey = String(srv.TenDV || '').trim().toLowerCase();
            const fallbackPhoto = SERVICE_PHOTOS[idx % SERVICE_PHOTOS.length];
            const photoUrl =
              srv.HinhAnhDV ||
              srv.image ||
              SERVICE_IMAGE_BY_NAME[nameKey] ||
              SERVICE_IMAGE_BY_TYPE[srv.LoaiDV] ||
              fallbackPhoto;
            const descText = getServiceDescription(srv);

            return (
              <article key={srv.MaDV} className="home-service-card">
                <div className="home-service-content">
                  <PhotoBox
                    src={photoUrl}
                    fallbackSrc={fallbackPhoto}
                    alt={srv.TenDV}
                    className="home-service-frame"
                  />
                  <div className="home-service-head">
                    <h3 className="home-service-name">{srv.TenDV}</h3>
                    <span className="home-service-price">{fmtMoney(srv.DonGia)}</span>
                  </div>
                  <p className="home-service-desc">{descText}</p>
                </div>
                <Link to={`/booking?service=${srv.MaDV}`} className="home-service-btn">
                  CHỌN DỊCH VỤ
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* ================= ĐỘI NGŨ NGHỆ NHÂN ================= */}
      <section id="barbers" className="home-barbers">
        <h2 className="home-barbers-heading">Những bàn tay ma thuật nổi bật</h2>

        <div className="home-barbers-grid">
          {barbers.map((barber) => {
            const specialty = barber.ChuyenMon || 'Thợ cắt tóc nam';
            const years = Number(barber.SoNamKN) || 0;
            return (
              <button
                key={barber.MaTho}
                type="button"
                onClick={() => setSelectedBarber(barber)}
                className="home-barber-card"
              >
                <PhotoBox
                  src={barber.AnhDaiDien}
                  placeholderText={getInitials(barber.HoTen)}
                  alt={barber.HoTen}
                  className="home-barber-frame"
                />
                <div className="home-barber-info">
                  <h3 className="home-barber-name">{barber.HoTen}</h3>
                  <p className="home-barber-role" title={specialty}>
                    {specialty}
                  </p>
                  <p className="home-barber-exp">{years} năm kinh nghiệm</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <SiteFooter />

      {/* ================= MODAL CHI TIẾT THỢ CẮT TÓC ================= */}
      {selectedBarber && (() => {
        const specialty = selectedBarber.ChuyenMon || 'tạo kiểu tóc nam';
        const years = Number(selectedBarber.SoNamKN) || 0;
        const bio = `${selectedBarber.HoTen} có ${years} năm kinh nghiệm trong nghề, chuyên ${specialty}. Đặt lịch để được ${selectedBarber.HoTen} tư vấn kiểu tóc phù hợp với khuôn mặt bạn.`;

        return (
          <div
            className="home-modal-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedBarber(null);
            }}
          >
            <div
              className="home-modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="home-barber-modal-title"
            >
              <button
                type="button"
                className="home-modal-close"
                onClick={() => setSelectedBarber(null)}
                aria-label="Đóng"
              >
                ✕
              </button>

              <div className="home-modal-body">
                <PhotoBox
                  key={selectedBarber.MaTho}
                  src={selectedBarber.AnhDaiDien}
                  placeholderText={getInitials(selectedBarber.HoTen)}
                  alt={selectedBarber.HoTen}
                  className="home-modal-barber-frame"
                />

                <div className="home-modal-info">
                  <h3 id="home-barber-modal-title" className="home-modal-name">
                    {selectedBarber.HoTen}
                  </h3>
                  <p className="home-modal-role">{specialty}</p>
                  <p className="home-modal-exp">{years} năm kinh nghiệm</p>
                  <p className="home-modal-bio">{bio}</p>

                  <BarberStyles key={selectedBarber.MaTho} hoTen={selectedBarber.HoTen} />

                  <div className="home-modal-actions">
                    <Link
                      to={`/booking?barber=${selectedBarber.MaTho}`}
                      className="home-modal-primary"
                      onClick={() => setSelectedBarber(null)}
                    >
                      Đặt lịch với thợ này
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSelectedBarber(null)}
                      className="home-modal-secondary"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
