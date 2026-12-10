const express = require('express');
const router = express.Router();
const { protect, requireCoach } = require('../middleware/auth');
const coupons = require('../services/couponService');

/** Our database coupons, mounted at /billing/coupons. Redeem is for the
 *  signed-in client (paywall/Settings); everything else is coach-only. */
const handle = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json({ success: true, data: await fn(req) }); } catch (err) { next(err); }
};
router.use(protect);
router.post('/redeem', handle((req) => coupons.redeemCoupon(req.user, req.body?.code ?? req.body?.couponCode, {
  source: ['paywall', 'settings'].includes(req.body?.source) ? req.body.source : 'api',
})));
router.use(requireCoach);
router.get('/', handle(async () => ({ coupons: await coupons.listCoupons() })));
router.post('/', handle((req) => coupons.createCoupon(req.user._id, req.body), 201));
router.get('/redemptions', handle(async () => ({ redemptions: await coupons.listRedemptions() })));
router.put('/:id', handle((req) => coupons.updateCoupon(req.params.id, req.body)));
router.post('/:id/deactivate', handle((req) => coupons.deactivateCoupon(req.params.id)));
router.get('/:id/redemptions', handle(async (req) => ({ redemptions: await coupons.listRedemptions(req.params.id) })));
module.exports = router;
