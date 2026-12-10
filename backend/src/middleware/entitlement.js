const { getEntitlement } = require('../services/entitlement');

/** Server gate for client data routes (Sazon, meals, foods, AI logging,
 *  legacy recipes). Profile/settings/billing/auth stay open so a locked-out
 *  client can always see their account and pay. Decision: services/entitlement. */
const requireEntitlement = async (req, res, next) => {
  try {
    if ((await getEntitlement(req.user)).entitled) return next();
    return res.status(402).json({
      success: false,
      message: 'An active Spark\'d Sazon subscription is required.',
      code: 'subscription_required',
    });
  } catch (err) { return next(err); }
};
module.exports = { requireEntitlement };
