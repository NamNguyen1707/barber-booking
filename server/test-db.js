require('dotenv').config();
const { query } = require('./src/config/db');

(async () => {
  try {
    const r = await query('SELECT COUNT(*) AS n FROM NGUOIDUNG');
    console.log('OK, số tài khoản:', r[0].n);
  } catch (e) {
    console.error('LỖI:', e.code, e.message);
  }
  process.exit();
})();