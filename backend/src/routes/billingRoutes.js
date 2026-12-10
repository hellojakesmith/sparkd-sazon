const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const billing = require('../services/stripeBilling');
const couponRoutes = require('./couponRoutes');

const handle = (fn) => async (req, res, next) => {
  try { res.json({ success: true, data: await fn(req) }); } catch (err) { next(err); }
};
// Signed by Stripe (raw body captured in server.js); no user auth.
router.post('/webhook', handle((req) => billing.webhook(req)));
router.get('/config', protect, handle(() => billing.config()));
router.get('/status', protect, handle((req) => billing.status(req.user)));
router.post('/checkout', protect, handle((req) => billing.checkout(req.user, req.body?.plan)));
router.post('/portal', protect, handle((req) => billing.portal(req.user)));
router.post('/resync', protect, handle((req) => billing.resync(req.user))); // own user only
router.use('/coupons', couponRoutes);
module.exports = router;
