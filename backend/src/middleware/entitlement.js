const Subscription = require('../models/Subscription');
const { isPaywallEnabled } = require('../services/sazon/config');
const { isActive } = require('../services/stripeBilling');

/**
 * Server entitlement for Sazon data routes.
 * Off unless PAYWALL_ENABLED=true, so local dev/demo/screenshots work.
 * Coach always bypasses (Diana's panel must never lock her out).
 * Clients need a current Stripe subscription (webhook-synced);
 * account creation alone grants nothing when the paywall is on.
 */
const requireEntitlement = async (req, res, next) => {
  try {
    if (!isPaywallEnabled() || req.user?.role === 'coach') return next();
    const sub = await Subscription.findOne({ userId: req.user._id, provider: 'stripe' }).sort({ updatedAt: -1 }).lean();
    const active = isActive(sub);
    if (!active) {
      return res.status(402).json({
        success: false,
        message: 'An active Spark\'d Sazon subscription is required.',
        code: 'subscription_required',
      });
    }
    return next();
  } catch (err) { return next(err); }
};

module.exports = { requireEntitlement };
