import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/client';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { fmtMoney } from '../utils/format';
import './Home.css';

// Ánh xạ ảnh và mô tả riêng cho từng dịch vụ theo TenDV / LoaiDV (do DB đã bỏ MoTaDV, HinhAnhDV)
const SERVICE_META_BY_NAME = {
  'Cắt tóc tạo kiểu': {
    image: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
    desc: 'Tư vấn phom tóc theo đường nét khuôn mặt, cắt tỉa tinh tế và tạo kiểu vuốt sáp chuẩn quý ông.',
  },
  'Gội đầu massage': {
    image: 'https://images.unsplash.com/photo-1512690459411-b9245aed614b?auto=format&fit=crop&w=700&q=80',
    desc: 'Làm sạch da đầu dịu nhẹ kết hợp bấm huyệt thư giãn cổ vai gáy, xua tan căng thẳng.',
  },
  'Combo Cắt gội 7 bước': {
    image: 'https://images.unsplash.com/photo-1593702288056-7927b442d0fa?auto=format&fit=crop&w=700&q=80',
    desc: 'Trải nghiệm trọn vẹn 7 bước từ tư vấn, cắt tạo kiểu, gội massage, cạo mặt đến vuốt sáp hoàn thiện.',
  },
  'Uốn Premlock': {
    image: 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
    desc: 'Kỹ thuật uốn lọn tự nhiên giữ nếp bền lâu, tạo độ phồng và cá tính riêng cho mái tóc nam.',
  },
  'Nhuộm tóc thời trang': {
    image: 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?auto=format&fit=crop&w=700&q=80',
    desc: 'Phủ màu thời thượng với thuốc nhuộm cao cấp, lên màu chuẩn xác và bảo vệ sợi tóc chắc khỏe.',
  },
  'Lấy ráy tai + chăm sóc da': {
    image: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=700&q=80',
    desc: 'Vệ sinh ráy tai êm ái chuẩn kỹ thuật, kết hợp đắp mặt nạ và chăm sóc da mặt tươi tắn.',
  },
};

const SERVICE_META_BY_TYPE = {
  CatGoi: {
    image: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
    desc: 'Cắt tỉa gọn gàng, làm sạch thư giãn và tạo kiểu lịch lãm phù hợp gương mặt.',
  },
  Combo: {
    image: 'https://images.unsplash.com/photo-1593702288056-7927b442d0fa?auto=format&fit=crop&w=700&q=80',
    desc: 'Gói chăm sóc toàn diện từ cắt tạo kiểu, gội massage đến tạo phom chuẩn mực.',
  },
  UonToc: {
    image: 'https://images.unsplash.com/photo-1599351431613-18ef1fdd27e1?auto=format&fit=crop&w=700&q=80',
    desc: 'Uốn tạo phom và giữ nếp tự nhiên, dễ dàng chăm sóc mỗi ngày.',
  },
  NhuomToc: {
    image: 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?auto=format&fit=crop&w=700&q=80',
    desc: 'Lên màu đều đẹp, tôn tông da và giữ độ bóng khỏe cho mái tóc.',
  },
};

const SERVICE_PHOTOS = [
  'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1512690459411-b9245aed614b?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1593702288056-7927b442d0fa?auto=format&fit=crop&w=700&q=80',
];

// Dữ liệu hiển thị mặc định theo thiết kế nếu máy chủ chưa bật
const FALLBACK_SERVICES = [
  {
    MaDV: 1,
    TenDV: 'Kiểu cắt Atelier',
    DonGia: 150000,
    MoTaDV: 'Chuẩn mực hoàn thiện với kỹ thuật kéo tỉa, tạo phom cổ điển hoặc hiện đại phù hợp khuôn mặt.',
    image: SERVICE_PHOTOS[0],
  },
  {
    MaDV: 2,
    TenDV: 'Cạo râu truyền thống',
    DonGia: 100000,
    MoTaDV: 'Cạo dao truyền thống kết hợp khăn nóng, tinh dầu dưỡng ẩm giúp thư giãn tối đa.',
    image: SERVICE_PHOTOS[1],
  },
  {
    MaDV: 3,
    TenDV: 'Tạo hình và định nét',
    DonGia: 180000,
    MoTaDV: 'Tạo nét gọn gàng đường viền chân tóc, uốn định hình phom tóc giữ nếp tự nhiên.',
    image: SERVICE_PHOTOS[2],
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

const BARBER_PHOTOS = [
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
];

function PhotoBox({ src, fallbackSrc, alt, className }) {
  const [failedUrls, setFailedUrls] = useState([]);

  const activeSrc =
    src && !failedUrls.includes(src)
      ? src
      : fallbackSrc && !failedUrls.includes(fallbackSrc)
        ? fallbackSrc
        : '';

  return (
    <div className={`home-photo-box ${className}`}>
      {activeSrc && (
        <img
          src={activeSrc}
          alt={alt}
          className="home-photo-img"
          onError={() =>
            setFailedUrls((prev) => (prev.includes(activeSrc) ? prev : [...prev, activeSrc]))
          }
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
          {services.map((srv, idx) => {
            const meta =
              SERVICE_META_BY_NAME[srv.TenDV] || SERVICE_META_BY_TYPE[srv.LoaiDV] || {};
            const fallbackPhoto = SERVICE_PHOTOS[idx % SERVICE_PHOTOS.length];
            const photoUrl = srv.HinhAnhDV || srv.image || meta.image || fallbackPhoto;
            const descText =
              srv.MoTaDV ||
              meta.desc ||
              'Chăm chút tỉ mỉ theo phong cách quý ông cổ điển và hiện đại.';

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
          {barbers.map((barber, idx) => {
            const fallbackAvatar = BARBER_PHOTOS[idx % BARBER_PHOTOS.length];
            return (
              <Link
                key={barber.MaTho}
                to={`/booking?barber=${barber.MaTho}`}
                className="home-barber-card"
              >
                <PhotoBox
                  src={barber.AnhDaiDien || fallbackAvatar}
                  fallbackSrc={fallbackAvatar}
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
            );
          })}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
