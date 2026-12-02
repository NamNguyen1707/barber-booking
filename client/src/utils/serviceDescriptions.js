// Ánh xạ mô tả ngắn theo đúng TenDV trong bảng DICHVU (DB không có cột MoTaDV)
export const SERVICE_DESCRIPTIONS = {
  'The Regular': 'Tư vấn, cắt tóc, sấy tóc và tạo kiểu với sản phẩm Cinplus.',
  'The Signature': 'Cắt tóc, gội đầu thư giãn, xả tóc, sấy và tạo kiểu với sản phẩm Cinplus.',
  'The Refresh': 'Cắt tóc, xả tóc sạch nhanh, sấy và tạo kiểu với sản phẩm Cinplus.',
  'The Ultimate': 'Trọn gói The Signature kết hợp cạo râu khăn nóng truyền thống.',
  'Cạo râu khăn nóng': 'Thư giãn với quy trình cạo râu khăn nóng truyền thống.',
  'Gội đầu và xả tóc': 'Gội đầu thư giãn kết hợp xả tóc mềm mượt.',
  'Cạo trọc (Head Shave)': 'Cạo trọc bằng kem chuyên dụng kết hợp dưỡng da đầu sau cạo.',
  'Young 25 (Trẻ em <7t)': 'Cắt tóc và tạo kiểu gọn gàng dành riêng cho bé dưới 7 tuổi.',
  'Tạo kiểu tóc': 'Sấy và tạo kiểu tóc chuyên nghiệp với sản phẩm Cinplus cho sự kiện.',
  'Duỗi - Ép': 'Ép thẳng tóc, ép phồng chân tóc hoặc ép side part vào nếp.',
  'Uốn tạo kiểu': 'Uốn tạo kiểu cơ bản: uốn rũ, uốn gợn sóng, uốn phồng tự nhiên.',
  'Uốn xu hướng': 'Uốn tạo kiểu xu hướng: Premlock, Textured, Curly, Wavy.',
  'Nhuộm phổ thông': 'Nhuộm các tông màu thời trang phổ thông không cần tẩy tóc.',
  'Nhuộm & Tẩy': 'Nhuộm màu xu hướng có tẩy tóc (khói, trà sữa, neon...).',
};

const SERVICE_DESC_LOWERCASE = Object.fromEntries(
  Object.entries(SERVICE_DESCRIPTIONS).map(([name, desc]) => [name.trim().toLowerCase(), desc])
);

const SERVICE_DESC_BY_TYPE = {
  Combo: 'Trọn gói cắt tỉa, chăm sóc và tạo kiểu chuẩn mực tại Gent Cut.',
  CatGoi: 'Chăm sóc tóc và da đầu chuẩn mực cùng đội ngũ nghệ nhân.',
  UonToc: 'Uốn tạo kiểu giữ nếp tự nhiên, phù hợp từng chất tóc.',
  NhuomToc: 'Lên màu chuẩn sắc nét, bảo vệ sợi tóc bóng mượt.',
};

export function getServiceDescription(service) {
  if (service?.MoTaDV) return service.MoTaDV;
  const rawName = String(service?.TenDV || '').trim();
  if (SERVICE_DESCRIPTIONS[rawName]) return SERVICE_DESCRIPTIONS[rawName];
  const lowerName = rawName.toLowerCase();
  if (SERVICE_DESC_LOWERCASE[lowerName]) return SERVICE_DESC_LOWERCASE[lowerName];
  return (
    SERVICE_DESC_BY_TYPE[service?.LoaiDV] ||
    'Dịch vụ chăm sóc tóc nam chuyên nghiệp tại Gent Cut.'
  );
}
