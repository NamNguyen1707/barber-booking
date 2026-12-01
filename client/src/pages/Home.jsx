import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/client';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { fmtMoney } from '../utils/format';
import './Home.css';

// Dữ liệu hiển thị mặc định theo thiết kế nếu máy chủ chưa bật
const FALLBACK_SERVICES = [
  {
    MaDV: 1,
    TenDV: 'Kiểu cắt Atelier',
    DonGia: 150000,
    MoTaDV: 'Chuẩn mực hoàn thiện với kỹ thuật kéo tỉa, tạo phom cổ điển hoặc hiện đại phù hợp khuôn mặt.',
    image: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
  },
  {
    MaDV: 2,
    TenDV: 'Cạo râu truyền thống',
    DonGia: 100000,
    MoTaDV: 'Cạo dao truyền thống kết hợp khăn nóng, tinh dầu dưỡng ẩm giúp thư giãn tối đa.',
    image: 'https://images.unsplash.com/photo-1512690459411-b9245aed614b?auto=format&fit=crop&w=700&q=80',
  },
  {
    MaDV: 3,
    TenDV: 'Tạo hình và định nét',
    DonGia: 180000,
    MoTaDV: 'Tạo nét gọn gàng đường viền chân tóc, uốn định hình phom tóc giữ nếp tự nhiên.',
    image: 'https://images.unsplash.com/photo-1517832606589-7629c3397143?auto=format&fit=crop&w=700&q=80',
  },
];

const FALLBACK_BARBERS = [
  {
    MaTho: 1,
    HoTen: 'Đặng Chí Dũng',
    ChuyenMon: 'THỢ CẮT TÓC',
    GioiThieuNgan: 'Với 5 năm kinh nghiệm trong nghề, mang đến cho bạn phong cách lịch lãm và chỉn chu.',
    AnhDaiDien: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  },
  {
    MaTho: 2,
    HoTen: 'Trương Minh Khang',
    ChuyenMon: 'THỢ CẮT TÓC BẬC THẦY',
    GioiThieuNgan: 'Bậc thầy của các mẫu tóc hiện đại, tỉ mỉ từng đường kéo theo chuẩn mực nghệ nhân.',
    AnhDaiDien: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
  },
];

const SERVICE_PHOTOS = [
  'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1512690459411-b9245aed614b?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1517832606589-7629c3397143?auto=format&fit=crop&w=700&q=80',
];

const BARBER_PHOTOS = [
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
];

function PhotoBox({ src, alt, className }) {
  const [failed, setFailed] = useState(!src);

  return (
    <div className={`home-photo-box ${className}`}>
      {!failed && src && (
        <img
          src={src}
          alt={alt}
          className="home-photo-img"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export default function Home() {
  const { hash } = useLocation();
  const [services, setServices] = useState(FALLBACK_SERVICES);
  const [barbers, setBarbers] = useState(FALLBACK_BARBERS);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/services'), api.get('/barbers')])
      .then(([srvRes, brbRes]) => {
        if (cancelled) return;
        if (Array.isArray(srvRes.data) && srvRes.data.length > 0) {
          setServices(srvRes.data.slice(0, 3));
        }
        if (Array.isArray(brbRes.data) && brbRes.data.length > 0) {
          setBarbers(brbRes.data.slice(0, 2));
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
          {services.map((srv, idx) => (
            <article key={srv.MaDV} className="home-service-card">
              <PhotoBox
                src={srv.HinhAnhDV || srv.image || SERVICE_PHOTOS[idx % SERVICE_PHOTOS.length]}
                alt={srv.TenDV}
                className="home-service-frame"
              />
              <div className="home-service-head">
                <h3 className="home-service-name">{srv.TenDV}</h3>
                <span className="home-service-price">{fmtMoney(srv.DonGia)}</span>
              </div>
              <p className="home-service-desc">
                {srv.MoTaDV || 'Chăm chút tỉ mỉ theo phong cách quý ông cổ điển và hiện đại.'}
              </p>
              <Link to={`/booking?service=${srv.MaDV}`} className="home-service-btn">
                CHỌN DỊCH VỤ
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* ================= ĐỘI NGŨ NGHỆ NHÂN ================= */}
      <section id="barbers" className="home-barbers">
        <h2 className="home-barbers-heading">Những bàn tay ma thuật nổi bật</h2>

        <div className="home-barbers-grid">
          {barbers.map((barber, idx) => (
            <Link
              key={barber.MaTho}
              to={`/booking?barber=${barber.MaTho}`}
              className="home-barber-card"
            >
              <PhotoBox
                src={barber.AnhDaiDien || BARBER_PHOTOS[idx % BARBER_PHOTOS.length]}
                alt={barber.HoTen}
                className="home-barber-frame"
              />
              <div>
                <h3 className="home-barber-name">{barber.HoTen}</h3>
                <p className="home-barber-role">
                  {barber.ChuyenMon || 'THỢ CẮT TÓC'}
                </p>
                <p className="home-barber-bio">
                  {barber.GioiThieuNgan ||
                    `Với ${barber.SoNamKN || 5} năm kinh nghiệm trong nghề, mang đến cho bạn phong cách chuẩn mực nhất.`}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
