const router = require('express').Router();
const ctrl = require('../controllers/invoice.controller');
const { verifyToken, requireRole } = require('../middlewares/auth');

router.use(verifyToken, requireRole('QUANLY'));

router.get('/', ctrl.list);
router.get('/booking/:maLH', ctrl.getByBooking);
router.post('/', ctrl.create);

module.exports = router;