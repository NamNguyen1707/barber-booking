// Kiểu tóc nổi bật của từng thợ (hiện trong popup thông tin thợ ở trang chủ).
// Ảnh đặt trong client/public/img/kieutoc/ và đặt tên theo mẫu: khang1.jpg, khang2.jpg, khang3.jpg ...
// Tên thợ lấy theo từ cuối của họ tên: Trương Minh Khang -> khang, Đặng Chí Dũng -> dung ...

const IMAGE_EXT = 'jpg'; // nếu ảnh là .png hoặc .webp thì đổi ở đây

const BARBER_STYLES = {
  khang: ['Undercut', 'Low Fade', 'Textured Crop'],
  dung: ['Layer nam', 'Premlock', 'Two Block'],
  khoi: ['Classic Side Part', 'Textured Fringe', 'Slick Back'],
  khoa: ['Taper Fade', 'Mid Fade', 'Crew Cut'],
  huy: ['Layer Side Part', 'Quiff', 'Comma Hair'],
  luan: ['Wavy Perm', 'Blonde Crop', 'Curly Fringe'],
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
