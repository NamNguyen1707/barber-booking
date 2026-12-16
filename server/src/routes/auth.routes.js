const router = require('express').Router();
const c = require('../controllers/auth.controller');
const { verifyToken } = require('../middlewares/auth');
const loginLimiter = require('../middlewares/loginLimiter');

router.post('/register', c.register);
router.post('/login', loginLimiter, c.login);
router.post('/google', c.google);
router.get('/me', verifyToken, c.me);

module.exports = router;
