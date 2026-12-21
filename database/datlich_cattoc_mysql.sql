/* =====================================================================
   GENT CUT – CSDL ĐẶT LỊCH CẮT TÓC – bản MySQL 8 (tương thích MariaDB 10.5+)
   Phiên bản tinh gọn (đã vá toàn bộ ràng buộc, chống race condition & index):
     - 3 vai trò (KHACHHANG, THOCAT, QUANLY), không có đánh giá thợ.
     - Tiệm mở 08:30 – 22:30 (giờ bắt đầu cuối cùng 22:00), bước khung giờ 30 phút
     - Khách đặt lịch trước tối thiểu 3 giờ, tối đa 14 ngày
     - Trigger & Procedure: BR07 (luồng trạng thái + khóa lịch kết thúc),
       RB03 (chống trùng giờ thợ & khách), RB04 (nằm trong ca), RB05 (tối đa 2 lịch chờ),
       SoKhachToiDa tính cả lịch HoanThanh, khóa FOR UPDATE chống race condition,
       snapshot dịch vụ nguyên tử trong transaction, BR08 (hóa đơn bất biến), tích điểm & nâng hạng
     - Cọc 30% giữ chỗ (khách quét VietQR, quản lý duyệt tay): LICHHEN.TienCoc / TrangThaiCoc
         ChuaCoc -> DaCoc (khi quản lý xác nhận lịch) -> CanHoan (khách tự hủy >= 2 giờ, hoặc quản lý chọn hoàn)
                                                      -> MatCoc  (quản lý hủy vì khách trễ quá 30 phút)
       HOADON trừ cọc: TienCocDaTru, SoTienConLai = ThanhTien - TienCocDaTru. Mốc đi trễ 30 phút chỉ tính ở API/UI.
   Cách chạy: xem README.md (mục 'Cài đặt cơ sở dữ liệu').
   Cuối file có thêm phần HÓA ĐƠN TẠI QUẦY (cột LoaiLich, lịch không cọc).
   LƯU Ý: chạy lại file này sẽ XÓA và tạo lại toàn bộ dữ liệu.
   Nếu chạy tay trong Workbench: tạo/ chọn sẵn database rồi mới chạy
        CREATE DATABASE IF NOT EXISTS datlich_cattoc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
        USE datlich_cattoc;
   ===================================================================== */
SET NAMES utf8mb4;
SET time_zone = '+07:00';
SET FOREIGN_KEY_CHECKS = 0;

DROP VIEW IF EXISTS v_lichhen_chitiet;
DROP VIEW IF EXISTS v_doanhthu_ngay;
DROP VIEW IF EXISTS v_hieusuat_tho;
DROP VIEW IF EXISTS v_kiemtra_rb06;
DROP VIEW IF EXISTS v_ca_va_lich_bandat;
DROP PROCEDURE IF EXISTS sp_DatLich;
DROP PROCEDURE IF EXISTS sp_HuyLich;
DROP PROCEDURE IF EXISTS sp_LapHoaDon;
DROP PROCEDURE IF EXISTS sp_chk_lichhen;
DROP TABLE IF EXISTS DANHGIA;
DROP TABLE IF EXISTS HOADON;
DROP TABLE IF EXISTS CHITIET_LICHHEN;
DROP TABLE IF EXISTS LICHHEN;
DROP TABLE IF EXISTS CALAMVIEC;
DROP TABLE IF EXISTS DICHVU;
DROP TABLE IF EXISTS THOCATTOC;
DROP TABLE IF EXISTS KHACHHANG;
DROP TABLE IF EXISTS NGUOIDUNG;

SET FOREIGN_KEY_CHECKS = 1;

/* ---------------------------------------------------------------------
   BẢNG
   --------------------------------------------------------------------- */
CREATE TABLE NGUOIDUNG (
  MaND        INT AUTO_INCREMENT PRIMARY KEY,
  HoTen       VARCHAR(100) NOT NULL,
  SoDienThoai VARCHAR(15)  NOT NULL,
  Email       VARCHAR(100) NULL,
  MatKhauHash VARCHAR(255) NOT NULL,
  VaiTro      VARCHAR(20)  NOT NULL,
  TrangThai   TINYINT      NOT NULL DEFAULT 1,
  NgayTao     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_nd_sdt UNIQUE (SoDienThoai),
  CONSTRAINT uq_nd_email UNIQUE (Email),
  CONSTRAINT ck_nd_vaitro CHECK (VaiTro IN ('KHACHHANG','THOCAT','QUANLY')),
  CONSTRAINT ck_nd_tt CHECK (TrangThai IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE KHACHHANG (
  MaKH          INT AUTO_INCREMENT PRIMARY KEY,
  MaND          INT NOT NULL,
  HangThanhVien VARCHAR(20) NOT NULL DEFAULT 'THUONG',
  DiemTichLuy   INT NOT NULL DEFAULT 0,
  NgayDangKy    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_kh_nd UNIQUE (MaND),
  CONSTRAINT fk_kh_nd FOREIGN KEY (MaND) REFERENCES NGUOIDUNG(MaND),
  CONSTRAINT ck_kh_hang CHECK (HangThanhVien IN ('THUONG','BAC','VANG','VIP')),
  CONSTRAINT ck_kh_diem CHECK (DiemTichLuy >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE THOCATTOC (
  MaTho            INT AUTO_INCREMENT PRIMARY KEY,
  MaND             INT NOT NULL,
  ChuyenMon        VARCHAR(150) NOT NULL,
  SoNamKN          INT NOT NULL DEFAULT 0,
  AnhDaiDien       MEDIUMTEXT NULL,   -- đường dẫn ảnh hoặc ảnh tải lên dạng data URL
  TrangThaiLamViec VARCHAR(20) NOT NULL DEFAULT 'DANGLAMVIEC',
  CONSTRAINT uq_tho_nd UNIQUE (MaND),
  CONSTRAINT fk_tho_nd FOREIGN KEY (MaND) REFERENCES NGUOIDUNG(MaND),
  CONSTRAINT ck_tho_kn CHECK (SoNamKN >= 0),
  CONSTRAINT ck_tho_tt CHECK (TrangThaiLamViec IN ('DANGLAMVIEC','DANGHIVIEC'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE CALAMVIEC (
  MaCa         INT AUTO_INCREMENT PRIMARY KEY,
  MaTho        INT NOT NULL,
  NgayLamViec  DATE NOT NULL,
  GioBatDau    TIME NOT NULL,
  GioKetThuc   TIME NOT NULL,
  SoKhachToiDa INT NOT NULL DEFAULT 12,
  TrangThaiCa  VARCHAR(20) NOT NULL DEFAULT 'DANGMO',
  CONSTRAINT uq_ca_tho_ngay UNIQUE (MaTho, NgayLamViec),
  CONSTRAINT fk_ca_tho FOREIGN KEY (MaTho) REFERENCES THOCATTOC(MaTho),
  CONSTRAINT ck_ca_gio CHECK (GioBatDau >= '08:30:00' AND GioBatDau < GioKetThuc AND GioKetThuc <= '22:30:00'),
  CONSTRAINT ck_ca_max CHECK (SoKhachToiDa > 0),
  CONSTRAINT ck_ca_tt  CHECK (TrangThaiCa = 'DANGMO')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE DICHVU (
  MaDV          INT AUTO_INCREMENT PRIMARY KEY,
  TenDV         VARCHAR(120) NOT NULL,
  LoaiDV        VARCHAR(50)  NOT NULL,
  DonGia        DECIMAL(12,0) NOT NULL,
  ThoiLuongPhut INT NOT NULL,
  TrangThaiDV   TINYINT NOT NULL DEFAULT 1,
  CONSTRAINT uq_dv_ten UNIQUE (TenDV),
  CONSTRAINT ck_dv_loai CHECK (LoaiDV IN ('CatGoi','UonToc','NhuomToc','Combo')),
  CONSTRAINT ck_dv_gia CHECK (DonGia > 0),
  CONSTRAINT ck_dv_tl CHECK (ThoiLuongPhut >= 15),
  CONSTRAINT ck_dv_tt CHECK (TrangThaiDV IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE LICHHEN (
  MaLH            INT AUTO_INCREMENT PRIMARY KEY,
  MaKH            INT NOT NULL,
  MaTho           INT NOT NULL,
  NgayHen         DATE NOT NULL,
  GioBatDau       TIME NOT NULL,
  GioKetThucDK    TIME NOT NULL,
  TongThoiLuong   INT NOT NULL,
  TongTienTamTinh DECIMAL(12,0) NOT NULL,
  TienCoc         DECIMAL(12,0) NOT NULL,
  GhiChuKhach     VARCHAR(300) NULL,
  TrangThaiLH     VARCHAR(25) NOT NULL DEFAULT 'ChoXacNhan',
  TrangThaiCoc    VARCHAR(20) NOT NULL DEFAULT 'ChuaCoc',
  NgayTaoLH       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayHuy         DATETIME NULL,
  CONSTRAINT fk_lh_kh  FOREIGN KEY (MaKH)  REFERENCES KHACHHANG(MaKH),
  CONSTRAINT fk_lh_tho FOREIGN KEY (MaTho) REFERENCES THOCATTOC(MaTho),
  CONSTRAINT ck_lh_gio CHECK (GioBatDau >= '08:30:00' AND GioBatDau <= '22:00:00'
                              AND MOD(MINUTE(GioBatDau), 30) = 0 AND SECOND(GioBatDau) = 0
                              AND GioBatDau < GioKetThucDK AND GioKetThucDK <= '22:30:00'),
  CONSTRAINT ck_lh_tt  CHECK (TrangThaiLH IN
        ('ChoXacNhan','DaXacNhan','DangPhucVu','HoanThanh','DaHuy')),
  CONSTRAINT ck_lh_tl CHECK (TongThoiLuong >= 15),
  CONSTRAINT ck_lh_tien CHECK (TongTienTamTinh > 0),
  CONSTRAINT ck_lh_coc_tt CHECK (TrangThaiCoc IN ('ChuaCoc','DaCoc','CanHoan','MatCoc')),
  CONSTRAINT ck_lh_coc CHECK (TienCoc = ROUND(TongTienTamTinh * 0.30, 0)),
  INDEX idx_lh_tho_ngay (MaTho, NgayHen),
  INDEX idx_lh_kh (MaKH, TrangThaiLH, NgayHen),
  INDEX idx_lh_ngay_tt (NgayHen, TrangThaiLH)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE CHITIET_LICHHEN (
  MaCTLH        INT AUTO_INCREMENT PRIMARY KEY,
  MaLH          INT NOT NULL,
  MaDV          INT NOT NULL,
  DonGiaApDung  DECIMAL(12,0) NOT NULL,
  ThoiLuongPhut INT NOT NULL,
  GhiChuDV      VARCHAR(200) NULL,
  CONSTRAINT uq_ct_lh_dv UNIQUE (MaLH, MaDV),
  CONSTRAINT fk_ct_lh FOREIGN KEY (MaLH) REFERENCES LICHHEN(MaLH) ON DELETE CASCADE,
  CONSTRAINT fk_ct_dv FOREIGN KEY (MaDV) REFERENCES DICHVU(MaDV),
  CONSTRAINT ck_ct_gia CHECK (DonGiaApDung > 0),
  CONSTRAINT ck_ct_tl  CHECK (ThoiLuongPhut >= 15)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE HOADON (
  MaHD          INT AUTO_INCREMENT PRIMARY KEY,
  MaLH          INT NOT NULL,
  NVThuNgan     INT NOT NULL,
  NgayThanhToan DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  TongTienDV    DECIMAL(12,0) NOT NULL,
  GiamGia       DECIMAL(12,0) NOT NULL DEFAULT 0,
  HangThanhVienApDung VARCHAR(20) NULL,
  ThanhTien     DECIMAL(12,0) NOT NULL,
  TienCocDaTru  DECIMAL(12,0) NOT NULL,
  SoTienConLai  DECIMAL(12,0) NOT NULL,
  PhuongThucTT  VARCHAR(30) NOT NULL,
  TrangThaiTT   VARCHAR(20) NOT NULL DEFAULT 'DaThanhToan',
  CONSTRAINT uq_hd_lh UNIQUE (MaLH),
  CONSTRAINT fk_hd_lh FOREIGN KEY (MaLH) REFERENCES LICHHEN(MaLH),
  CONSTRAINT fk_hd_nv FOREIGN KEY (NVThuNgan) REFERENCES NGUOIDUNG(MaND),
  CONSTRAINT ck_hd_tien CHECK (TongTienDV > 0 AND GiamGia >= 0 AND GiamGia <= TongTienDV
                               AND ThanhTien = TongTienDV - GiamGia
                               AND TienCocDaTru >= 0 AND TienCocDaTru <= ThanhTien
                               AND SoTienConLai = ThanhTien - TienCocDaTru),
  CONSTRAINT ck_hd_pt CHECK (PhuongThucTT IN ('TIENMAT','CHUYENKHOAN_QR')),
  CONSTRAINT ck_hd_tt CHECK (TrangThaiTT = 'DaThanhToan'),
  INDEX idx_hd_ngaytt (NgayThanhToan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ---------------------------------------------------------------------
   TRIGGER + STORED PROCEDURE  (dùng DELIMITER $$)
   Mã lỗi nghiệp vụ >= 50000 được đặt trong MYSQL_ERRNO, SQLSTATE = 45000
   --------------------------------------------------------------------- */
DELIMITER $$

-- Chặn đổi vai trò nếu tài khoản đã gắn hồ sơ KH/Thợ hoặc đã lập Hóa đơn
CREATE TRIGGER trg_nd_update BEFORE UPDATE ON NGUOIDUNG FOR EACH ROW
BEGIN
  IF NEW.VaiTro <> OLD.VaiTro THEN
    IF EXISTS (SELECT 1 FROM KHACHHANG WHERE MaND = OLD.MaND)
       OR EXISTS (SELECT 1 FROM THOCATTOC WHERE MaND = OLD.MaND)
       OR EXISTS (SELECT 1 FROM HOADON WHERE NVThuNgan = OLD.MaND) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50003,
        MESSAGE_TEXT = 'Không được đổi vai trò của tài khoản đã có hồ sơ hoặc hóa đơn liên kết';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_kh_check BEFORE INSERT ON KHACHHANG FOR EACH ROW
BEGIN
  IF IFNULL((SELECT VaiTro FROM NGUOIDUNG WHERE MaND = NEW.MaND), '') <> 'KHACHHANG' THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50001, MESSAGE_TEXT = 'Tài khoản không có vai trò KHACHHANG';
  END IF;
END$$

CREATE TRIGGER trg_kh_update BEFORE UPDATE ON KHACHHANG FOR EACH ROW
BEGIN
  IF NEW.MaND <> OLD.MaND
     AND IFNULL((SELECT VaiTro FROM NGUOIDUNG WHERE MaND = NEW.MaND), '') <> 'KHACHHANG' THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50001, MESSAGE_TEXT = 'Tài khoản không có vai trò KHACHHANG';
  END IF;
END$$

CREATE TRIGGER trg_tho_check BEFORE INSERT ON THOCATTOC FOR EACH ROW
BEGIN
  IF IFNULL((SELECT VaiTro FROM NGUOIDUNG WHERE MaND = NEW.MaND), '') <> 'THOCAT' THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50002, MESSAGE_TEXT = 'Tài khoản không có vai trò THOCAT';
  END IF;
END$$

CREATE TRIGGER trg_tho_update BEFORE UPDATE ON THOCATTOC FOR EACH ROW
BEGIN
  IF NEW.MaND <> OLD.MaND
     AND IFNULL((SELECT VaiTro FROM NGUOIDUNG WHERE MaND = NEW.MaND), '') <> 'THOCAT' THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50002, MESSAGE_TEXT = 'Tài khoản không có vai trò THOCAT';
  END IF;
END$$

-- Các kiểm tra chung của LICHHEN (BR06, thợ & khách đang hoạt động, RB04, RB03 thợ & khách, RB05, số khách tối đa)
-- p_isnew = 1 khi INSERT (hoặc khi đổi MaTho/MaKH lúc UPDATE), p_malh = 0 khi INSERT
CREATE PROCEDURE sp_chk_lichhen(
  IN p_malh INT, IN p_makh INT, IN p_matho INT, IN p_ngay DATE,
  IN p_gio TIME, IN p_giokt TIME, IN p_tl INT, IN p_tt VARCHAR(25), IN p_isnew TINYINT)
BEGIN
  DECLARE v_phu INT DEFAULT 0;
  DECLARE v_max INT DEFAULT 0;
  DECLARE v_dem INT DEFAULT 0;

  -- BR06: giờ kết thúc dự kiến = giờ bắt đầu + tổng thời lượng
  IF p_giokt <> ADDTIME(p_gio, SEC_TO_TIME(p_tl * 60)) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50012, MESSAGE_TEXT = 'BR06: GioKetThucDK phải = GioBatDau + TongThoiLuong';
  END IF;

  -- Kiểm tra thợ đang làm việc + tài khoản thợ & khách đang hoạt động (tránh bẫy NULL)
  IF p_isnew = 1 THEN
    IF NOT EXISTS (
      SELECT 1
        FROM THOCATTOC t
        JOIN NGUOIDUNG nd ON nd.MaND = t.MaND
       WHERE t.MaTho = p_matho
         AND t.TrangThaiLamViec = 'DANGLAMVIEC'
         AND nd.TrangThai = 1
    ) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50013, MESSAGE_TEXT = 'Thợ cắt tóc hiện không nhận lịch hoặc tài khoản đang bị khóa';
    END IF;

    IF NOT EXISTS (
      SELECT 1
        FROM KHACHHANG k
        JOIN NGUOIDUNG nd ON nd.MaND = k.MaND
       WHERE k.MaKH = p_makh
         AND nd.TrangThai = 1
    ) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50019, MESSAGE_TEXT = 'Tài khoản khách hàng không hợp lệ hoặc đang bị khóa';
    END IF;
  END IF;

  IF p_tt IN ('ChoXacNhan','DaXacNhan','DangPhucVu') THEN
    -- RB04 / BR03: lịch nằm trọn trong ca DANGMO của đúng thợ, đúng ngày
    SELECT COUNT(*), IFNULL(MAX(SoKhachToiDa), 0) INTO v_phu, v_max
      FROM CALAMVIEC
     WHERE MaTho = p_matho AND NgayLamViec = p_ngay AND TrangThaiCa = 'DANGMO'
       AND GioBatDau <= p_gio AND p_giokt <= GioKetThuc;
    IF v_phu = 0 THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50014, MESSAGE_TEXT = 'RB04: Thợ không có ca làm việc (đang mở) bao phủ khung giờ này';
    END IF;

    -- RB03 / BR02: không giao nhau với lịch hiệu lực khác của cùng thợ
    IF EXISTS (SELECT 1 FROM LICHHEN l
                WHERE l.MaTho = p_matho AND l.NgayHen = p_ngay AND l.MaLH <> p_malh
                  AND l.TrangThaiLH IN ('ChoXacNhan','DaXacNhan','DangPhucVu')
                  AND l.GioBatDau < p_giokt AND p_gio < l.GioKetThucDK) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50015, MESSAGE_TEXT = 'RB03: Trùng lịch với một lịch hẹn khác của thợ';
    END IF;

    -- RB03 (bổ sung): không giao nhau với lịch hiệu lực khác của cùng khách hàng (dù khác thợ)
    IF EXISTS (SELECT 1 FROM LICHHEN l
                WHERE l.MaKH = p_makh AND l.NgayHen = p_ngay AND l.MaLH <> p_malh
                  AND l.TrangThaiLH IN ('ChoXacNhan','DaXacNhan','DangPhucVu')
                  AND l.GioBatDau < p_giokt AND p_gio < l.GioKetThucDK) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50018, MESSAGE_TEXT = 'RB03: Khách hàng đã có lịch hẹn khác trùng khung giờ này';
    END IF;

    -- Số khách tối đa trong ngày của thợ (tính mọi lịch không bị hủy, bao gồm HoanThanh)
    SELECT COUNT(*) INTO v_dem FROM LICHHEN l
     WHERE l.MaTho = p_matho AND l.NgayHen = p_ngay AND l.MaLH <> p_malh
       AND l.TrangThaiLH <> 'DaHuy';
    IF v_dem + 1 > v_max THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50017, MESSAGE_TEXT = 'Ca làm việc đã đủ số khách tối đa trong ngày';
    END IF;
  END IF;

  -- RB05 / BR04: tối đa 02 lịch chờ/đã xác nhận chưa diễn ra của một khách
  IF p_tt IN ('ChoXacNhan','DaXacNhan') AND p_ngay >= CURDATE() THEN
    SELECT COUNT(*) INTO v_dem FROM LICHHEN l
     WHERE l.MaKH = p_makh AND l.MaLH <> p_malh
       AND l.TrangThaiLH IN ('ChoXacNhan','DaXacNhan') AND l.NgayHen >= CURDATE();
    IF v_dem + 1 > 2 THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50016, MESSAGE_TEXT = 'RB05: Khách đã có 02 lịch hẹn đang chờ';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_lh_insert BEFORE INSERT ON LICHHEN FOR EACH ROW
BEGIN
  -- Trạng thái cọc phải khớp trạng thái lịch: chờ -> ChuaCoc; đã xác nhận/đang/hoàn thành -> DaCoc; hủy -> ChuaCoc/CanHoan/MatCoc
  IF NOT ((NEW.TrangThaiLH = 'ChoXacNhan' AND NEW.TrangThaiCoc = 'ChuaCoc')
       OR (NEW.TrangThaiLH IN ('DaXacNhan','DangPhucVu','HoanThanh') AND NEW.TrangThaiCoc = 'DaCoc')
       OR (NEW.TrangThaiLH = 'DaHuy' AND NEW.TrangThaiCoc IN ('ChuaCoc','CanHoan','MatCoc'))) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50023, MESSAGE_TEXT = 'Trạng thái cọc không khớp trạng thái lịch hẹn';
  END IF;
  CALL sp_chk_lichhen(0, NEW.MaKH, NEW.MaTho, NEW.NgayHen, NEW.GioBatDau, NEW.GioKetThucDK,
                      NEW.TongThoiLuong, NEW.TrangThaiLH, 1);
END$$

CREATE TRIGGER trg_lh_update BEFORE UPDATE ON LICHHEN FOR EACH ROW
BEGIN
  -- BR07: luồng chuyển trạng thái
  IF NEW.TrangThaiLH <> OLD.TrangThaiLH AND NOT (
       (OLD.TrangThaiLH = 'ChoXacNhan' AND NEW.TrangThaiLH IN ('DaXacNhan','DaHuy'))
    OR (OLD.TrangThaiLH = 'DaXacNhan'  AND NEW.TrangThaiLH IN ('DangPhucVu','DaHuy'))
    OR (OLD.TrangThaiLH = 'DangPhucVu' AND NEW.TrangThaiLH = 'HoanThanh')) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50010, MESSAGE_TEXT = 'BR07: Chuyển trạng thái lịch hẹn không hợp lệ';
  END IF;

  -- BR07: lịch đã kết thúc khóa toàn bộ thông tin nghiệp vụ cốt lõi
  IF OLD.TrangThaiLH IN ('HoanThanh','DaHuy')
     AND (NEW.MaKH <> OLD.MaKH
       OR NEW.MaTho <> OLD.MaTho
       OR NEW.NgayHen <> OLD.NgayHen
       OR NEW.GioBatDau <> OLD.GioBatDau
       OR NEW.GioKetThucDK <> OLD.GioKetThucDK
       OR NEW.TongThoiLuong <> OLD.TongThoiLuong
       OR NEW.TongTienTamTinh <> OLD.TongTienTamTinh
       OR NEW.TienCoc <> OLD.TienCoc
       OR NEW.TrangThaiCoc <> OLD.TrangThaiCoc) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50011, MESSAGE_TEXT = 'BR07: Không được sửa lịch hẹn đã kết thúc';
  END IF;

  -- Cọc 30%: tiền cọc bất biến; ChoXacNhan -> DaXacNhan tự đánh dấu DaCoc;
  -- hủy lịch đã cọc bắt buộc chọn CanHoan (hoàn cọc) hoặc MatCoc (mất cọc)
  IF NEW.TienCoc <> OLD.TienCoc THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50023, MESSAGE_TEXT = 'Không được sửa tiền cọc của lịch hẹn';
  END IF;
  IF OLD.TrangThaiLH = 'ChoXacNhan' AND NEW.TrangThaiLH = 'DaXacNhan' THEN
    SET NEW.TrangThaiCoc = 'DaCoc';
  ELSEIF OLD.TrangThaiLH = 'DaXacNhan' AND NEW.TrangThaiLH = 'DaHuy' THEN
    IF NEW.TrangThaiCoc NOT IN ('CanHoan','MatCoc') THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50022, MESSAGE_TEXT = 'Hủy lịch đã cọc phải chọn hoàn cọc (CanHoan) hoặc mất cọc (MatCoc)';
    END IF;
  ELSEIF NEW.TrangThaiCoc <> OLD.TrangThaiCoc THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50023, MESSAGE_TEXT = 'Trạng thái cọc chỉ đổi khi xác nhận hoặc hủy lịch đã cọc';
  END IF;

  CALL sp_chk_lichhen(OLD.MaLH, NEW.MaKH, NEW.MaTho, NEW.NgayHen, NEW.GioBatDau, NEW.GioKetThucDK,
                      NEW.TongThoiLuong, NEW.TrangThaiLH,
                      IF(NEW.MaTho <> OLD.MaTho OR NEW.MaKH <> OLD.MaKH, 1, 0));
END$$

CREATE TRIGGER trg_lh_cancel_timestamp BEFORE UPDATE ON LICHHEN FOR EACH ROW
BEGIN
  IF OLD.TrangThaiLH <> 'DaHuy' AND NEW.TrangThaiLH = 'DaHuy' THEN
    SET NEW.NgayHuy = CURRENT_TIMESTAMP;
  END IF;
END$$

CREATE TRIGGER trg_ct_check BEFORE INSERT ON CHITIET_LICHHEN FOR EACH ROW
BEGIN
  IF IFNULL((SELECT TrangThaiDV FROM DICHVU WHERE MaDV = NEW.MaDV), -1) <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50020, MESSAGE_TEXT = 'BR06: Dịch vụ đã ngừng phục vụ';
  END IF;
  IF IFNULL((SELECT TrangThaiLH FROM LICHHEN WHERE MaLH = NEW.MaLH), '') IN ('HoanThanh','DaHuy')
     OR EXISTS (SELECT 1 FROM HOADON WHERE MaLH = NEW.MaLH) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50021, MESSAGE_TEXT = 'Không được thêm chi tiết cho lịch hẹn đã kết thúc hoặc đã lập hóa đơn';
  END IF;
END$$

CREATE TRIGGER trg_ct_update BEFORE UPDATE ON CHITIET_LICHHEN FOR EACH ROW
BEGIN
  IF IFNULL((SELECT TrangThaiLH FROM LICHHEN WHERE MaLH = OLD.MaLH), '') IN ('HoanThanh','DaHuy')
     OR EXISTS (SELECT 1 FROM HOADON WHERE MaLH = OLD.MaLH) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50021, MESSAGE_TEXT = 'Không được sửa chi tiết của lịch hẹn đã kết thúc hoặc đã lập hóa đơn';
  END IF;
  IF NEW.MaDV <> OLD.MaDV
     AND IFNULL((SELECT TrangThaiDV FROM DICHVU WHERE MaDV = NEW.MaDV), -1) <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50020, MESSAGE_TEXT = 'BR06: Dịch vụ đã ngừng phục vụ';
  END IF;
END$$

CREATE TRIGGER trg_ct_delete BEFORE DELETE ON CHITIET_LICHHEN FOR EACH ROW
BEGIN
  IF IFNULL((SELECT TrangThaiLH FROM LICHHEN WHERE MaLH = OLD.MaLH), '') IN ('HoanThanh','DaHuy')
     OR EXISTS (SELECT 1 FROM HOADON WHERE MaLH = OLD.MaLH) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50021, MESSAGE_TEXT = 'Không được xóa chi tiết của lịch hẹn đã kết thúc hoặc đã lập hóa đơn';
  END IF;
END$$

-- HOADON: kiểm tra BR08 trước khi ghi (tránh bẫy NULL)
CREATE TRIGGER trg_hd_check BEFORE INSERT ON HOADON FOR EACH ROW
BEGIN
  IF IFNULL((SELECT TrangThaiLH FROM LICHHEN WHERE MaLH = NEW.MaLH), '') <> 'HoanThanh' THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50030, MESSAGE_TEXT = 'BR08: Chỉ lập hóa đơn cho lịch hẹn đã Hoàn thành';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM NGUOIDUNG WHERE MaND = NEW.NVThuNgan AND VaiTro = 'QUANLY' AND TrangThai = 1
  ) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50031, MESSAGE_TEXT = 'Người lập hóa đơn phải là Quản lý đang hoạt động';
  END IF;
  IF NEW.TongTienDV <> (SELECT IFNULL(SUM(DonGiaApDung), 0) FROM CHITIET_LICHHEN WHERE MaLH = NEW.MaLH) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50032, MESSAGE_TEXT = 'TongTienDV không khớp tổng chi tiết lịch hẹn';
  END IF;
  IF NEW.TienCocDaTru <> IFNULL((SELECT CASE WHEN TrangThaiCoc = 'DaCoc' THEN TienCoc ELSE 0 END
                                   FROM LICHHEN WHERE MaLH = NEW.MaLH), 0) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50035, MESSAGE_TEXT = 'TienCocDaTru không khớp tiền cọc đã thu của lịch hẹn';
  END IF;
END$$

CREATE TRIGGER trg_hd_update BEFORE UPDATE ON HOADON FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50033, MESSAGE_TEXT = 'Không được chỉnh sửa hóa đơn đã thanh toán';
END$$

CREATE TRIGGER trg_hd_delete BEFORE DELETE ON HOADON FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50034, MESSAGE_TEXT = 'Không được xóa hóa đơn đã thanh toán';
END$$

-- HOADON: cộng điểm (10.000đ = 1 điểm) + nâng hạng (Bạc >= 50, Vàng >= 150)
CREATE TRIGGER trg_hd_after AFTER INSERT ON HOADON FOR EACH ROW
BEGIN
  DECLARE v_makh INT;
  SELECT MaKH INTO v_makh FROM LICHHEN WHERE MaLH = NEW.MaLH;
  IF NEW.TrangThaiTT = 'DaThanhToan' THEN
    UPDATE KHACHHANG SET DiemTichLuy = DiemTichLuy + FLOOR(NEW.ThanhTien / 10000) WHERE MaKH = v_makh;
  END IF;
  UPDATE KHACHHANG
     SET HangThanhVien = CASE WHEN HangThanhVien = 'VIP' THEN 'VIP'
                              WHEN DiemTichLuy >= 150 THEN 'VANG'
                              WHEN DiemTichLuy >= 50  THEN 'BAC'
                              ELSE 'THUONG' END
   WHERE MaKH = v_makh;
END$$

-- Đặt lịch. p_dsdv: danh sách MaDV cách nhau dấu phẩy, ví dụ '1,3'
-- Khóa FOR UPDATE trên THOCATTOC & KHACHHANG chống race condition, snapshot DICHVU nguyên tử trong transaction
-- Lưu ý: CREATE/DROP TEMPORARY TABLE đặt ngoài transaction để tương thích GTID (Aiven MySQL 8)
CREATE PROCEDURE sp_DatLich(
  IN p_makh INT, IN p_matho INT, IN p_ngay DATE, IN p_gio TIME,
  IN p_dsdv VARCHAR(200), IN p_ghichu VARCHAR(300),
  OUT p_malh INT)
BEGIN
  DECLARE v_sochon INT DEFAULT 0;
  DECLARE v_sohople INT DEFAULT 0;
  DECLARE v_tl INT DEFAULT 0;
  DECLARE v_tien DECIMAL(12,0) DEFAULT 0;
  DECLARE v_coc DECIMAL(12,0) DEFAULT 0;
  DECLARE v_lock_tho INT DEFAULT 0;
  DECLARE v_lock_kh INT DEFAULT 0;
  DECLARE v_rest VARCHAR(300);
  DECLARE v_item VARCHAR(50);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    DROP TEMPORARY TABLE IF EXISTS tmp_ds;
    RESIGNAL;
  END;

  DROP TEMPORARY TABLE IF EXISTS tmp_ds;
  CREATE TEMPORARY TABLE tmp_ds (
    MaDV          INT PRIMARY KEY,
    DonGia        DECIMAL(12,0) NULL,
    ThoiLuongPhut INT NULL
  );

  SET v_rest = CONCAT(REPLACE(IFNULL(p_dsdv, ''), ' ', ''), ',');
  WHILE LOCATE(',', v_rest) > 0 DO
    SET v_item = SUBSTRING_INDEX(v_rest, ',', 1);
    SET v_rest = SUBSTRING(v_rest, LOCATE(',', v_rest) + 1);
    IF v_item <> '' THEN
      IF v_item NOT REGEXP '^[0-9]+$' THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50050, MESSAGE_TEXT = 'BR06: Phải chọn ít nhất 1 dịch vụ hợp lệ và đang phục vụ';
      END IF;
      INSERT IGNORE INTO tmp_ds (MaDV) VALUES (CAST(v_item AS UNSIGNED));
    END IF;
  END WHILE;

  SELECT COUNT(*) INTO v_sochon FROM tmp_ds;
  IF v_sochon = 0 THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50050, MESSAGE_TEXT = 'BR06: Phải chọn ít nhất 1 dịch vụ hợp lệ và đang phục vụ';
  END IF;

  IF TIMESTAMP(p_ngay, p_gio) < DATE_ADD(NOW(), INTERVAL 180 MINUTE) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50051, MESSAGE_TEXT = 'BR01: Phải đặt trước giờ hẹn tối thiểu 3 giờ';
  END IF;
  IF p_ngay > DATE_ADD(CURDATE(), INTERVAL 14 DAY) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50052, MESSAGE_TEXT = 'BR01: Chỉ được đặt trước tối đa 14 ngày';
  END IF;

  START TRANSACTION;
    -- Khóa theo thứ tự cố định (THOCATTOC -> KHACHHANG) để tuần tự hóa đặt lịch và tránh deadlock
    SELECT COUNT(*) INTO v_lock_tho FROM THOCATTOC WHERE MaTho = p_matho FOR UPDATE;
    SELECT COUNT(*) INTO v_lock_kh  FROM KHACHHANG WHERE MaKH  = p_makh  FOR UPDATE;

    -- Snapshot đơn giá & thời lượng dịch vụ ngay trong transaction (tránh lệch giá/thời lượng)
    UPDATE tmp_ds s
      JOIN DICHVU d ON d.MaDV = s.MaDV
       SET s.DonGia = d.DonGia,
           s.ThoiLuongPhut = d.ThoiLuongPhut
     WHERE s.MaDV > 0 AND d.TrangThaiDV = 1;

    SELECT COUNT(*), IFNULL(SUM(ThoiLuongPhut), 0), IFNULL(SUM(DonGia), 0)
      INTO v_sohople, v_tl, v_tien
      FROM tmp_ds
     WHERE DonGia IS NOT NULL;

    IF v_sochon <> v_sohople THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50050, MESSAGE_TEXT = 'BR06: Phải chọn ít nhất 1 dịch vụ hợp lệ và đang phục vụ';
    END IF;

    -- Cọc giữ chỗ = 30% tổng tiền dịch vụ (trước giảm giá), làm tròn đồng
    SET v_coc = ROUND(v_tien * 0.30, 0);
    INSERT INTO LICHHEN (MaKH, MaTho, NgayHen, GioBatDau, GioKetThucDK, TongThoiLuong,
                         TongTienTamTinh, TienCoc, GhiChuKhach, TrangThaiLH, TrangThaiCoc)
    VALUES (p_makh, p_matho, p_ngay, p_gio, ADDTIME(p_gio, SEC_TO_TIME(v_tl * 60)), v_tl,
            v_tien, v_coc, p_ghichu, 'ChoXacNhan', 'ChuaCoc');
    SET p_malh = LAST_INSERT_ID();

    INSERT INTO CHITIET_LICHHEN (MaLH, MaDV, DonGiaApDung, ThoiLuongPhut)
      SELECT p_malh, MaDV, DonGia, ThoiLuongPhut FROM tmp_ds;
  COMMIT;

  DROP TEMPORARY TABLE IF EXISTS tmp_ds;
END$$

-- Khách tự hủy lịch (BR05): trạng thái Chờ/Đã xác nhận và trước giờ hẹn >= 2 giờ (khóa FOR UPDATE)
CREATE PROCEDURE sp_HuyLich(IN p_malh INT, IN p_makh INT)
BEGIN
  DECLARE v_tt VARCHAR(25) DEFAULT NULL;
  DECLARE v_coc VARCHAR(20) DEFAULT NULL;
  DECLARE v_gio DATETIME DEFAULT NULL;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
    SELECT TrangThaiLH, TrangThaiCoc, TIMESTAMP(NgayHen, GioBatDau) INTO v_tt, v_coc, v_gio
      FROM LICHHEN WHERE MaLH = p_malh AND MaKH = p_makh
       FOR UPDATE;
    IF v_tt IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50060, MESSAGE_TEXT = 'Không tìm thấy lịch hẹn của khách';
    END IF;
    IF v_tt NOT IN ('ChoXacNhan','DaXacNhan') THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50061, MESSAGE_TEXT = 'BR05: Lịch hẹn không ở trạng thái được hủy';
    END IF;
    IF NOW() > DATE_SUB(v_gio, INTERVAL 2 HOUR) THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50062, MESSAGE_TEXT = 'BR05: Sát giờ hẹn dưới 2 giờ, vui lòng liên hệ tiệm';
    END IF;
    -- Lịch đã cọc mà khách tự hủy trước >= 2 giờ: đánh dấu CanHoan (quản lý hoàn 100% cọc ngoài hệ thống)
    UPDATE LICHHEN
       SET TrangThaiLH = 'DaHuy',
           TrangThaiCoc = IF(v_coc = 'DaCoc', 'CanHoan', v_coc)
     WHERE MaLH = p_malh;
  COMMIT;
END$$

-- Lập hóa đơn (BR08): tự tính giảm giá theo hạng (Bạc 5%, Vàng/VIP 10%) và trừ tiền cọc đã thu, khóa FOR UPDATE
CREATE PROCEDURE sp_LapHoaDon(IN p_malh INT, IN p_nv INT, IN p_pt VARCHAR(30))
BEGIN
  DECLARE v_tt VARCHAR(25) DEFAULT NULL;
  DECLARE v_tong DECIMAL(12,0) DEFAULT 0;
  DECLARE v_pct DECIMAL(4,2) DEFAULT 0;
  DECLARE v_giam DECIMAL(12,0) DEFAULT 0;
  DECLARE v_coc DECIMAL(12,0) DEFAULT 0;
  DECLARE v_hang VARCHAR(20) DEFAULT 'THUONG';
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
    SELECT l.TrangThaiLH,
           IF(l.TrangThaiCoc = 'DaCoc', l.TienCoc, 0),
           CASE k.HangThanhVien
             WHEN 'BAC'  THEN 0.05
             WHEN 'VANG' THEN 0.10
             WHEN 'VIP'  THEN 0.10
             ELSE 0
           END,
           k.HangThanhVien
      INTO v_tt, v_coc, v_pct, v_hang
      FROM LICHHEN l
      JOIN KHACHHANG k ON k.MaKH = l.MaKH
     WHERE l.MaLH = p_malh
       FOR UPDATE;

    IF v_tt IS NULL OR v_tt <> 'HoanThanh' THEN
      SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50030, MESSAGE_TEXT = 'BR08: Chỉ lập hóa đơn cho lịch hẹn đã Hoàn thành';
    END IF;

    SELECT IFNULL(SUM(DonGiaApDung), 0) INTO v_tong
      FROM CHITIET_LICHHEN WHERE MaLH = p_malh;

    SET v_giam = ROUND(v_tong * IFNULL(v_pct, 0), 0);
    -- ThanhTien = TongTienDV - GiamGia; khách trả nốt SoTienConLai = ThanhTien - TienCocDaTru
    INSERT INTO HOADON (MaLH, NVThuNgan, TongTienDV, GiamGia, HangThanhVienApDung, ThanhTien, TienCocDaTru, SoTienConLai, PhuongThucTT)
    VALUES (p_malh, p_nv, v_tong, v_giam, v_hang, v_tong - v_giam, v_coc, v_tong - v_giam - v_coc, p_pt);
  COMMIT;
END$$

DELIMITER ;

/* ---------------------------------------------------------------------
   DỮ LIỆU MẪU  (mật khẩu mẫu của MỌI tài khoản = 'password' – chỉ để test)
   1 quản lý, 6 thợ, 3 khách, 6 dịch vụ, ca làm việc, lịch hẹn ở đủ 5 trạng thái
   --------------------------------------------------------------------- */
SET @pw = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

INSERT INTO NGUOIDUNG (HoTen, SoDienThoai, Email, MatKhauHash, VaiTro) VALUES
 ('Nguyễn Hoài Nam',       '0900000001', 'quanly@tiemtoc.vn',    @pw, 'QUANLY'),    -- 1
 ('Trương Minh Khang',     '0900000011', 'tho1@gmail.com',     @pw, 'THOCAT'),    -- 2
 ('Đặng Chí Dũng',         '0900000012', 'tho2@gmail.com',      @pw, 'THOCAT'),    -- 3
 ('Đặng Hồ Đăng Khôi',     '0900000013', 'tho3@gmail.com',      @pw, 'THOCAT'),    -- 4
 ('Trần Đăng Khoa',        '0900000014', 'tho4@gmail.com',      @pw, 'THOCAT'),    -- 5
 ('Trần Thanh Huy',        '0900000015', 'tho5@gmail.com',  @pw, 'THOCAT'),    -- 6
 ('Nguyễn Trần Anh Luân',  '0900000016', 'tho6@gmail.com',      @pw, 'THOCAT'),    -- 7
 ('Nguyễn Văn An',         '0911111111', 'khach1@gmail.com',         @pw, 'KHACHHANG'), -- 8
 ('Trần Hoàng Nam',        '0922222222', 'khach2@gmail.com',        @pw, 'KHACHHANG'), -- 9
 ('Lý Gia Huy',            '0933333333', 'khach3@gmail.com',        @pw, 'KHACHHANG'); -- 10

INSERT INTO KHACHHANG (MaND, HangThanhVien, DiemTichLuy) VALUES
 (8,  'BAC',    60),   -- MaKH 1
 (9,  'VANG',  160),   -- MaKH 2
 (10, 'THUONG',  0);   -- MaKH 3

INSERT INTO THOCATTOC (MaND, ChuyenMon, SoNamKN, AnhDaiDien) VALUES
 (2, 'Undercut, Fade, Cắt tạo kiểu nam',     7,  '/img/tho/khang.jpg'),  -- MaTho 1
 (3, 'Layer, Uốn Premlock, Nhuộm',           5,  '/img/tho/dung.jpg'),   -- MaTho 2
 (4, 'Cắt cổ điển, Cạo mặt, Chăm sóc da',    10, '/img/tho/khoi.jpg'),   -- MaTho 3
 (5, 'Fade, Taper, Cắt tóc nam công sở',     6,  '/img/tho/khoa.jpg'),   -- MaTho 4
 (6, 'Layer, Side part, Tạo kiểu vuốt sáp',  4,  '/img/tho/huy.jpg'),    -- MaTho 5
 (7, 'Uốn, Nhuộm, Chăm sóc tóc',             8,  '/img/tho/luan.jpg');   -- MaTho 6

INSERT INTO DICHVU (TenDV, LoaiDV, DonGia, ThoiLuongPhut) VALUES
 ('Cắt tóc tạo kiểu',          'CatGoi',   100000, 30),  -- 1
 ('Gội đầu massage',           'CatGoi',    50000, 20),  -- 2
 ('Combo Cắt gội 7 bước',      'Combo',    150000, 45),  -- 3
 ('Uốn Premlock',              'UonToc',   400000, 90),  -- 4
 ('Nhuộm tóc thời trang',      'NhuomToc', 350000, 90),  -- 5
 ('Lấy ráy tai + chăm sóc da', 'CatGoi',    60000, 15);  -- 6

-- Ca làm việc 08:30 – 22:30 từ 3 ngày trước đến 14 ngày sau hôm nay
SET @today = CURDATE();
INSERT INTO CALAMVIEC (MaTho, NgayLamViec, GioBatDau, GioKetThuc, SoKhachToiDa, TrangThaiCa)
SELECT t.MaTho, DATE_ADD(@today, INTERVAL d.n DAY), '08:30:00', '22:30:00', 12, 'DANGMO'
FROM THOCATTOC t
CROSS JOIN (SELECT -3 AS n UNION ALL SELECT -2 UNION ALL SELECT -1 UNION ALL SELECT 0
            UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
            UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
            UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12
            UNION ALL SELECT 13 UNION ALL SELECT 14) d;

SET @d_2 = DATE_SUB(@today, INTERVAL 2 DAY);
SET @d_1 = DATE_SUB(@today, INTERVAL 1 DAY);
SET @d1  = DATE_ADD(@today, INTERVAL 1 DAY);
SET @d2  = DATE_ADD(@today, INTERVAL 2 DAY);

-- Quy ước seed: TienCoc = 30% TongTienTamTinh. Lịch ChoXacNhan -> DaXacNhan tự chuyển TrangThaiCoc = DaCoc.
-- (1) Lịch đã hoàn thành + hóa đơn: An (hạng Bạc, giảm 5%) cắt combo với thợ 1
--     Tổng 150.000 - giảm 7.500 = 142.500; đã cọc 45.000; khách trả nốt 97.500
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,GhiChuKhach,TrangThaiLH,NgayTaoLH)
VALUES (1,1,@d_2,'09:00:00','09:45:00',45,150000,45000,'Undercut như lần trước','ChoXacNhan',DATE_SUB(NOW(), INTERVAL 4 DAY));
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,3,150000,45);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan'  WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='DangPhucVu' WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='HoanThanh'  WHERE MaLH=@id;
CALL sp_LapHoaDon(@id, 1, 'TIENMAT');

-- (2) Lịch đã hoàn thành + hóa đơn: Nam (hạng Vàng, giảm 10%) cắt và gội với thợ 2
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH,NgayTaoLH)
VALUES (2,2,@d_1,'14:00:00','14:50:00',50,150000,45000,'ChoXacNhan',DATE_SUB(NOW(), INTERVAL 3 DAY));
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,1,100000,30), (@id,2,50000,20);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan'  WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='DangPhucVu' WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='HoanThanh'  WHERE MaLH=@id;
CALL sp_LapHoaDon(@id, 1, 'CHUYENKHOAN_QR');

-- (3) Lịch đã hoàn thành + hóa đơn: Huy (hạng Thường, không giảm) với thợ 3
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH,NgayTaoLH)
VALUES (3,3,@d_1,'10:00:00','10:30:00',30,100000,30000,'ChoXacNhan',DATE_SUB(NOW(), INTERVAL 2 DAY));
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,1,100000,30);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan'  WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='DangPhucVu' WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='HoanThanh'  WHERE MaLH=@id;
CALL sp_LapHoaDon(@id, 1, 'TIENMAT');

-- (4) Lịch đã hủy: khách đã cọc nhưng đến trễ quá 30 phút, quản lý hủy tay và KHÔNG hoàn cọc (MatCoc)
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH,NgayTaoLH)
VALUES (3,1,@d_1,'16:00:00','16:30:00',30,100000,30000,'ChoXacNhan',DATE_SUB(NOW(), INTERVAL 3 DAY));
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,1,100000,30);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan' WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='DaHuy', TrangThaiCoc='MatCoc' WHERE MaLH=@id;

-- (5) Lịch đang phục vụ hôm nay (thợ 4)
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH)
VALUES (2,4,@today,'08:30:00','09:00:00',30,100000,30000,'ChoXacNhan');
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,1,100000,30);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan'  WHERE MaLH=@id;
UPDATE LICHHEN SET TrangThaiLH='DangPhucVu' WHERE MaLH=@id;

-- (6) Lịch đã xác nhận (đã cọc) hôm nay (thợ 1), để thợ bấm "Bắt đầu phục vụ"
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH)
VALUES (2,1,@today,'20:00:00','20:30:00',30,100000,30000,'ChoXacNhan');
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,1,100000,30);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan' WHERE MaLH=@id;

-- (7) Lịch sắp tới đã xác nhận (đã cọc): An (thợ 1)
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,TrangThaiLH)
VALUES (1,1,@d1,'10:00:00','10:45:00',45,150000,45000,'ChoXacNhan');
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,3,150000,45);
UPDATE LICHHEN SET TrangThaiLH='DaXacNhan' WHERE MaLH=@id;

-- (8) Lịch sắp tới đang chờ nhận cọc (ChuaCoc): Huy (thợ 2), cọc 120.000 trên 400.000
INSERT INTO LICHHEN (MaKH,MaTho,NgayHen,GioBatDau,GioKetThucDK,TongThoiLuong,TongTienTamTinh,TienCoc,GhiChuKhach,TrangThaiLH)
VALUES (3,2,@d2,'15:00:00','16:30:00',90,400000,120000,'Muốn uốn nhẹ','ChoXacNhan');
SET @id = LAST_INSERT_ID();
INSERT INTO CHITIET_LICHHEN (MaLH,MaDV,DonGiaApDung,ThoiLuongPhut) VALUES (@id,4,400000,90);

/* =====================================================================
   HÓA ĐƠN TẠI QUẦY (khách không đặt lịch trước)
   Thêm cột LoaiLich (ONLINE | TAIQUAY) và cho phép lịch tại quầy có cọc = 0.
   ===================================================================== */
-- 1) Cột đánh dấu loại lịch: ONLINE (đặt trước) | TAIQUAY (khách vãng lai)
ALTER TABLE LICHHEN
  ADD COLUMN LoaiLich VARCHAR(10) NOT NULL DEFAULT 'ONLINE';

ALTER TABLE LICHHEN
  ADD CONSTRAINT ck_lh_loai CHECK (LoaiLich IN ('ONLINE','TAIQUAY'));

-- 2) Lịch tại quầy không có cọc: TienCoc = 0 (lịch online vẫn bắt buộc cọc 30%)
ALTER TABLE LICHHEN DROP CONSTRAINT ck_lh_coc;

ALTER TABLE LICHHEN
  ADD CONSTRAINT ck_lh_coc CHECK (
    TienCoc = ROUND(TongTienTamTinh * 0.30, 0)
    OR (LoaiLich = 'TAIQUAY' AND TienCoc = 0)
  );

DELIMITER $$

-- 3) Cho phép tạo lịch tại quầy ở trạng thái Hoàn thành + Chưa cọc
DROP TRIGGER IF EXISTS trg_lh_insert$$
CREATE TRIGGER trg_lh_insert BEFORE INSERT ON LICHHEN FOR EACH ROW
BEGIN
  IF NOT ((NEW.TrangThaiLH = 'ChoXacNhan' AND NEW.TrangThaiCoc = 'ChuaCoc')
       OR (NEW.TrangThaiLH IN ('DaXacNhan','DangPhucVu','HoanThanh') AND NEW.TrangThaiCoc = 'DaCoc')
       OR (NEW.TrangThaiLH = 'DaHuy' AND NEW.TrangThaiCoc IN ('ChuaCoc','CanHoan','MatCoc'))
       OR (NEW.LoaiLich = 'TAIQUAY' AND NEW.TrangThaiLH = 'HoanThanh'
           AND NEW.TrangThaiCoc = 'ChuaCoc' AND NEW.TienCoc = 0)) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50023, MESSAGE_TEXT = 'Trạng thái cọc không khớp trạng thái lịch hẹn';
  END IF;
  CALL sp_chk_lichhen(0, NEW.MaKH, NEW.MaTho, NEW.NgayHen, NEW.GioBatDau, NEW.GioKetThucDK,
                      NEW.TongThoiLuong, NEW.TrangThaiLH, 1);
END$$

-- 4) Cho phép thêm dịch vụ vào lịch tại quầy (chưa có hóa đơn) dù đã Hoàn thành
DROP TRIGGER IF EXISTS trg_ct_check$$
CREATE TRIGGER trg_ct_check BEFORE INSERT ON CHITIET_LICHHEN FOR EACH ROW
BEGIN
  IF IFNULL((SELECT TrangThaiDV FROM DICHVU WHERE MaDV = NEW.MaDV), -1) <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50020, MESSAGE_TEXT = 'BR06: Dịch vụ đã ngừng phục vụ';
  END IF;
  IF (IFNULL((SELECT TrangThaiLH FROM LICHHEN WHERE MaLH = NEW.MaLH), '') IN ('HoanThanh','DaHuy')
      AND IFNULL((SELECT LoaiLich FROM LICHHEN WHERE MaLH = NEW.MaLH), '') <> 'TAIQUAY')
     OR EXISTS (SELECT 1 FROM HOADON WHERE MaLH = NEW.MaLH) THEN
    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50021, MESSAGE_TEXT = 'Không được thêm chi tiết cho lịch hẹn đã kết thúc hoặc đã lập hóa đơn';
  END IF;
END$$

DELIMITER ;
