const router = require('express').Router();
const ctrl = require('../controllers/invoice.controller');
const walkin = require('../controllers/walkin.controller');
const { verifyToken, requireRole } = require('../middlewares/auth');

router.use(verifyToken, requireRole('QUANLY'));

router.get('/', ctrl.list);
router.get('/customer', walkin.lookup);
router.post('/walk-in/preview', walkin.preview);
router.post('/walk-in', walkin.create);
router.get('/booking/:maLH/preview', ctrl.preview);
router.get('/booking/:maLH', ctrl.getByBooking);
router.post('/', ctrl.create);

module.exports = router;