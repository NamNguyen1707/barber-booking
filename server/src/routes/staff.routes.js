const router = require('express').Router();
const ctrl = require('../controllers/staff.controller');
const { verifyToken, requireRole } = require('../middlewares/auth');

router.use(verifyToken, requireRole('THOCAT', 'QUANLY'));

router.get('/bookings', ctrl.list);
router.patch('/bookings/:id/status', ctrl.setStatus);

module.exports = router;