// Kiểu tóc nổi bật của từng thợ (hiện trong popup thông tin thợ ở trang chủ).
// Ảnh đặt trong client/public/img/kieutoc/ và đặt tên theo mẫu: khang1.jpg, khang2.jpg, khang3.jpg ...
// Tên thợ lấy theo từ cuối của họ tên: Trương Minh Khang -> khang, Đặng Chí Dũng -> dung ...

const IMAGE_EXT = 'jpg'; // nếu ảnh là .png hoặc .webp thì đổi ở đây

const BARBER_STYLES = {
  khang: ['Undercut', 'Low Fade', 'Textured Crop'],
  dung: ['Layer nam', 'Uốn Premlock', 'Nhuộm thời trang'],
  khoi: ['Classic Side Part', 'Pompadour cổ điển', 'Cạo mặt khăn nóng'],
  khoa: ['Taper Fade', 'Mid Fade', 'Tóc nam công sở'],
  huy: ['Layer Side Part', 'Vuốt sáp Quiff', 'Side Part gọn gàng'],
  luan: ['Uốn xoăn nhẹ', 'Nhuộm nâu khói', 'Phục hồi tóc'],
};

// "Trương Minh Khang" -> "khang"
export function getBarberKey(hoTen = '') {
  const lastWord = String(hoTen).trim().split(/\s+/).pop() || '';
  return lastWord
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export function getBarberStyles(hoTen) {
  const key = getBarberKey(hoTen);
  return (BARBER_STYLES[key] || []).map((name, i) => ({
    name,
    image: `/img/kieutoc/${key}${i + 1}.${IMAGE_EXT}`,
  }));
}
