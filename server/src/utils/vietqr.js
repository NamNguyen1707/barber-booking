function buildPaymentQr(soTien, noiDung) {
  const bankId = (process.env.VIETQR_BANK_ID || '').trim();
  const accountNo = (process.env.VIETQR_ACCOUNT_NO || '').trim();
  if (!bankId || !accountNo) return null;

  const accountName = process.env.VIETQR_ACCOUNT_NAME || '';
  const template = process.env.VIETQR_TEMPLATE || 'compact2';
  const nganHang = process.env.VIETQR_BANK_NAME || bankId;
  const amount = Number(soTien) || 0;
  const url = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${amount}&addInfo=${encodeURIComponent(
    noiDung
  )}&accountName=${encodeURIComponent(accountName)}`;

  return {
    url,
    soTien: amount,
    noiDung,
    nganHang,
    soTaiKhoan: accountNo,
    chuTaiKhoan: accountName,
  };
}

module.exports = { buildPaymentQr };
