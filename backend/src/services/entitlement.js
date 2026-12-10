/**
 * THE entitlement decision — one function, used by the route gate, billing
 * status, checkout/coupon guards and coach insights, so they can never
 * disagree.
 *
 * Access = paywall off (dev) OR coach OR any Stripe subscription that is
 * active/trialing with a currentPeriodEnd in the FUTURE (null end = no
 * access, never forever) OR an unexpired coupon grant (lifetime grants never expire). Everything else —
 * past_due, unpaid, paused, incomplete*, canceled — has NO access,
 * explicitly. "Any" matters: a canceled sub updated later than a live one
 * must not lock the user out (the old most-recently-updated bug).
 */
const Subscription = require('../models/Subscription');
const CouponRedemption = require('../models/CouponRedemption');
const { isPaywallEnabled } = require('./sazon/config');

const future = (d, now) => Boolean(d && new Date(d) > now);
const isStripeEntitled = (sub, now = new Date()) => Boolean(sub
  && ['active', 'trialing'].includes(sub.status) && future(sub.currentPeriodEnd, now));

/** Current subscription: an entitled one first (latest period end), else the
 *  most recently updated — for display, never as the access decision. */
function currentSubscription(subs = [], now = new Date()) {
  const entitled = subs.filter((s) => isStripeEntitled(s, now))
    .sort((a, b) => new Date(b.currentPeriodEnd) - new Date(a.currentPeriodEnd));
  if (entitled.length) return entitled[0];
  return [...subs].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))[0] || null;
}

const currentCouponGrant = (grants = [], now = new Date()) => grants
  .filter((g) => g.lifetime || future(g.freeUntil, now))
  .sort((a, b) => (Boolean(b.lifetime) - Boolean(a.lifetime))
    || (new Date(b.freeUntil || 0) - new Date(a.freeUntil || 0)))[0] || null;

/** Pure core over already-loaded records (insights batches use this). */
function entitlementFrom({ role, subscriptions = [], grants = [], now = new Date() } = {}) {
  const subscription = currentSubscription(subscriptions, now);
  const coupon = currentCouponGrant(grants, now);
  const stripeActive = subscriptions.some((s) => isStripeEntitled(s, now));
  const billingActive = stripeActive || Boolean(coupon);
  const bypass = !isPaywallEnabled() ? 'paywall_off' : role === 'coach' ? 'coach' : null;
  return {
    entitled: Boolean(bypass) || billingActive,
    billingActive, stripeActive, bypass,
    source: bypass || (stripeActive ? 'stripe' : coupon ? 'coupon' : null),
    subscription, coupon, subscriptions, grants,
  };
}

/** user: a User doc/lean object, or an id (role then unknown — pass the doc
 *  wherever the coach bypass matters). */
async function getEntitlement(user, { now = new Date() } = {}) {
  const userId = user?._id || user;
  const [subscriptions, grants] = await Promise.all([
    Subscription.find({ userId, provider: 'stripe' }).lean(),
    CouponRedemption.find({ userId }).lean(),
  ]);
  return entitlementFrom({ role: user?.role, subscriptions, grants, now });
}

module.exports = { getEntitlement, entitlementFrom, currentSubscription, currentCouponGrant, isStripeEntitled };
