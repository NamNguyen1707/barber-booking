// Giới hạn đăng nhập sai: tối đa 10 lần sai / 15 phút cho mỗi (IP + tài khoản).
// Lưu trong bộ nhớ của server nên đủ dùng cho đồ án.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 10;
const attempts = new Map(); // key -> { count, resetAt }

function keyOf(req) {
  const account = String(req.body?.account || '').trim().toLowerCase();
  return `${req.ip}|${account}`;
}

function loginLimiter(req, res, next) {
  const key = keyOf(req);
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt <= now) attempts.delete(key);

  const current = attempts.get(key);
  if (current && current.count >= MAX_FAILS) {
    const minutes = Math.ceil((current.resetAt - now) / 60000);
    return res
      .status(429)
      .json({ message: `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút.` });
  }

  res.on('finish', () => {
    if (res.statusCode === 401) {
      const e = attempts.get(key) || { count: 0, resetAt: Date.now() + WINDOW_MS };
      e.count += 1;
      attempts.set(key, e);
    } else if (res.statusCode < 400) {
      attempts.delete(key);
    }
  });
  next();
}

// Dọn bộ nhớ định kỳ
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k);
}, WINDOW_MS).unref();

module.exports = loginLimiter;
