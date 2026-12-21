-- Run once on an existing database before deploying the updated server.
ALTER TABLE LICHHEN
  ADD COLUMN NgayHuy DATETIME NULL;

UPDATE LICHHEN
   SET NgayHuy = NgayTaoLH
 WHERE TrangThaiLH = 'DaHuy'
   AND MaLH > 0;

ALTER TABLE HOADON
  ADD COLUMN HangThanhVienApDung VARCHAR(20) NULL;

DROP TRIGGER IF EXISTS trg_hd_update;

-- A 5% discount uniquely identifies the Silver tier; other historical tiers are unknown.
UPDATE HOADON
   SET HangThanhVienApDung = 'BAC'
 WHERE GiamGia > 0
   AND GiamGia = ROUND(TongTienDV * 0.05, 0)
   AND MaHD > 0;

DROP TRIGGER IF EXISTS trg_lh_cancel_timestamp;
DELIMITER $$
CREATE TRIGGER trg_lh_cancel_timestamp BEFORE UPDATE ON LICHHEN FOR EACH ROW
BEGIN
  IF OLD.TrangThaiLH <> 'DaHuy' AND NEW.TrangThaiLH = 'DaHuy' THEN
    SET NEW.NgayHuy = CURRENT_TIMESTAMP;
  END IF;
END$$

CREATE TRIGGER trg_hd_update BEFORE UPDATE ON HOADON FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO = 50033, MESSAGE_TEXT = 'Không được chỉnh sửa hóa đơn đã thanh toán';
END$$

DROP PROCEDURE IF EXISTS sp_LapHoaDon$$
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
    INSERT INTO HOADON (MaLH, NVThuNgan, TongTienDV, GiamGia, HangThanhVienApDung, ThanhTien, TienCocDaTru, SoTienConLai, PhuongThucTT)
    VALUES (p_malh, p_nv, v_tong, v_giam, v_hang, v_tong - v_giam, v_coc, v_tong - v_giam - v_coc, p_pt);
  COMMIT;
END$$
DELIMITER ;
