/**
 * Our database coupons (NOT Stripe promotion codes): coach creates a code
 * worth N days/months/years, or a lifetime, free; redeeming grants access with no card.
 *
 * Rules, decided here and surfaced in the coach panel copy:
 *  - Calendar math in UTC: days add days; months/years are calendar steps
 *    with the day clamped (Jan 31 + 1 month = Feb 28; Feb 29 + 1 year = Feb 28).
 *  - Stacking: with coupon time still running, a new grant extends from the
 *    current free-until (limits still apply). With an entitled Stripe
 *    subscription (active/trialing) redemption is BLOCKED with a clear
 *    message — Stripe billing would keep charging, so free time would be
 *    silently wasted; redeem after it ends instead.
 *  - newUsersOnly = no prior Stripe subscription and no prior coupon grant
 *    (registration always qualifies; so does a fresh account at the paywall).
 *  - Deactivation stops new redemptions, never revokes a grant.
 *  - Lifetime is a real grant (lifetime:true, freeUntil:null), never a fake
 *    far-future date. A lifetime user cannot redeem more coupons (nothing to
 *    extend) and checkout is blocked too, so they are never charged by mistake.
 *  - A coupon never burns the 7-day Stripe trial: after it expires, a user
 *    who never subscribed still gets the trial at checkout.
 * Race safety: the global cap is an atomic conditional increment on the
 * coupon; the per-user limit is a unique (coupon, user, slot) index. A slot
 * loss rolls the increment back.
 */
const Coupon = require('../models/Coupon');
const CouponRedemption = require('../models/CouponRedemption');
const { getEntitlement } = require('./entitlement');

const bad = (msg, code = 400) => { const e = new Error(msg); e.statusCode = code; return e; };

function normalizeCouponCode(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const code = String(raw).trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code)) throw bad('That coupon code does not look right — check it and try again.');
  return code;
}

/** UTC calendar addition with day-of-month clamping. */
function addDuration(from, { amount, unit }) {
  const d = new Date(from);
  if (unit === 'days') { d.setUTCDate(d.getUTCDate() + amount); return d; }
  const months = unit === 'years' ? amount * 12 : amount;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/** Window/active/cap checks with a clear message each. `now` injectable. */
function checkCouponUsable(coupon, now = new Date()) {
  if (!coupon) throw bad('That coupon code was not recognized.');
  if (!coupon.active) throw bad('That coupon code is no longer active.');
  if (coupon.validFrom && now < new Date(coupon.validFrom)) throw bad('That coupon code is not active yet.');
  if (coupon.validUntil && now > new Date(coupon.validUntil)) throw bad('That coupon code has expired.');
  if (coupon.maxRedemptions != null && coupon.redemptionCount >= coupon.maxRedemptions) {
    throw bad('That coupon code has been fully redeemed.');
  }
  return coupon;
}

/** Registration pre-check: everything knowable before the account exists,
 *  so a bad code is a clear 400 and NO account. Returns null for no code. */
async function validateCouponForRegistration(raw, now = new Date()) {
  const code = normalizeCouponCode(raw);
  if (!code) return null;
  return checkCouponUsable(await Coupon.findOne({ code }).lean(), now);
}

async function redeemCoupon(user, raw, { source = 'api', now = new Date() } = {}) {
  const code = normalizeCouponCode(raw);
  if (!code) throw bad('Enter a coupon code.');
  const coupon = checkCouponUsable(await Coupon.findOne({ code }).lean(), now);
  const ent = await getEntitlement(user, { now });
  if (ent.coupon?.lifetime) {
    throw bad('You already have free access for life, so another coupon would do nothing.', 409);
  }
  if (ent.stripeActive) {
    throw bad('You already have an active subscription, so a coupon would be wasted — redeem it after your subscription ends.', 409);
  }
  if (coupon.newUsersOnly && (ent.subscriptions.length || ent.grants.length)) {
    throw bad('That coupon code is for new users only.');
  }
  const mine = ent.grants.filter((g) => String(g.couponId) === String(coupon._id));
  if (mine.length >= coupon.perUserLimit) throw bad('You have already redeemed that coupon code.');

  // Atomic claim of one global redemption: conditions re-checked in the same
  // update, so two racers for the last seat cannot both win.
  const claimed = await Coupon.findOneAndUpdate({
    _id: coupon._id, active: true,
    $and: [
      { $or: [{ validFrom: null }, { validFrom: { $lte: now } }] },
      { $or: [{ validUntil: null }, { validUntil: { $gte: now } }] },
      { $or: [{ maxRedemptions: null }, { $expr: { $lt: ['$redemptionCount', '$maxRedemptions'] } }] },
    ],
  }, { $inc: { redemptionCount: 1 } }, { new: true }).lean();
  if (!claimed) throw bad('That coupon code is no longer available.');

  const lifetime = claimed.duration.unit === 'lifetime';
  // Timed grants stack from current free-until; lifetime starts now.
  const freeFrom = !lifetime && ent.coupon ? new Date(ent.coupon.freeUntil) : now;
  const freeUntil = lifetime ? null : addDuration(freeFrom, claimed.duration);
  try {
    for (let slot = 1; slot <= claimed.perUserLimit; slot += 1) {
      try {
        const grant = await CouponRedemption.create({
          userId: user._id, couponId: claimed._id, code: claimed.code,
          redeemedAt: now, freeFrom, freeUntil, lifetime, source, slot,
        });
        return { code: grant.code, freeFrom: grant.freeFrom, freeUntil: grant.freeUntil, lifetime: grant.lifetime, source: grant.source };
      } catch (err) { if (err.code !== 11000) throw err; /* slot taken: try next */ }
    }
    throw bad('You have already redeemed that coupon code.');
  } catch (err) {
    await Coupon.findByIdAndUpdate(claimed._id, { $inc: { redemptionCount: -1 } });
    throw err;
  }
}

// ── Coach CRUD (route/MCP enforce coach; this stays the one validator) ─────
function couponFields(body = {}, { partial = false } = {}) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  if (has('code') || !partial) out.code = normalizeCouponCode(body.code) || (() => { throw bad('A coupon code is required.'); })();
  const amount = body.duration?.amount ?? body.durationAmount;
  const unit = body.duration?.unit ?? body.durationUnit;
  if (amount !== undefined || unit !== undefined || !partial) {
    if (!['days', 'months', 'years', 'lifetime'].includes(unit)) throw bad('Duration unit must be days, months, years or lifetime.');
    if (unit === 'lifetime') out.duration = { amount: null, unit };
    else {
      if (!Number.isInteger(Number(amount)) || Number(amount) < 1 || Number(amount) > 120) throw bad('Duration amount must be a whole number from 1 to 120.');
      out.duration = { amount: Number(amount), unit };
    }
  }
  if (has('description')) out.description = String(body.description || '').trim().slice(0, 500);
  if (has('maxRedemptions')) {
    out.maxRedemptions = body.maxRedemptions == null || body.maxRedemptions === '' ? null : Number(body.maxRedemptions);
    if (out.maxRedemptions != null && (!Number.isInteger(out.maxRedemptions) || out.maxRedemptions < 1)) throw bad('Max redemptions must be a positive whole number, or blank for unlimited.');
  }
  if (has('perUserLimit')) {
    out.perUserLimit = Number(body.perUserLimit);
    if (!Number.isInteger(out.perUserLimit) || out.perUserLimit < 1 || out.perUserLimit > 100) throw bad('Per-user limit must be a whole number from 1 to 100.');
  }
  for (const k of ['validFrom', 'validUntil']) {
    if (has(k)) {
      out[k] = body[k] ? new Date(body[k]) : null;
      if (out[k] && Number.isNaN(out[k].getTime())) throw bad(`${k} must be a real date.`);
    }
  }
  if (out.validFrom && out.validUntil && out.validUntil < out.validFrom) throw bad('Valid-until must be after valid-from.');
  if (has('active')) out.active = Boolean(body.active);
  if (has('newUsersOnly')) out.newUsersOnly = Boolean(body.newUsersOnly);
  return out;
}

const couponView = (c) => c && ({
  id: String(c._id), code: c.code, description: c.description || '',
  duration: { amount: c.duration.amount, unit: c.duration.unit },
  maxRedemptions: c.maxRedemptions ?? null, perUserLimit: c.perUserLimit,
  validFrom: c.validFrom || null, validUntil: c.validUntil || null,
  active: c.active, newUsersOnly: c.newUsersOnly, redemptionCount: c.redemptionCount,
  createdBy: c.createdBy ? String(c.createdBy) : null,
  createdAt: c.createdAt, updatedAt: c.updatedAt,
});

async function listCoupons() {
  return (await Coupon.find().sort({ createdAt: -1 }).lean()).map(couponView);
}
async function createCoupon(coachId, body) {
  try {
    return couponView(await Coupon.create({ ...couponFields(body), createdBy: coachId || null }));
  } catch (err) {
    if (err.code === 11000) throw bad('A coupon with that code already exists.', 409);
    throw err;
  }
}
async function updateCoupon(id, body) {
  const fields = couponFields(body, { partial: true });
  delete fields.code; // code is identity; grants snapshot it — make a new coupon instead
  let updated;
  try { updated = await Coupon.findByIdAndUpdate(id, fields, { new: true, runValidators: true }).lean(); }
  catch (err) { if (err.name === 'CastError') throw bad('Coupon not found.', 404); throw err; }
  if (!updated) throw bad('Coupon not found.', 404);
  return couponView(updated);
}
const deactivateCoupon = (id) => updateCoupon(id, { active: false });

async function listRedemptions(couponId) {
  const filter = couponId ? { couponId } : {};
  let grants;
  try {
    grants = await CouponRedemption.find(filter).sort({ redeemedAt: -1 }).limit(500)
      .populate('userId', 'email firstName lastName').lean();
  } catch (err) { if (err.name === 'CastError') throw bad('Coupon not found.', 404); throw err; }
  return grants.map((g) => ({
    id: String(g._id), couponId: String(g.couponId), code: g.code,
    user: g.userId ? { id: String(g.userId._id), email: g.userId.email,
      name: [g.userId.firstName, g.userId.lastName].filter(Boolean).join(' ') || null } : null,
    redeemedAt: g.redeemedAt, freeFrom: g.freeFrom, freeUntil: g.freeUntil, lifetime: Boolean(g.lifetime), source: g.source,
  }));
}

/** Jake's real lifetime code. Inserted once if missing ($setOnInsert only):
 *  later edits/deactivation by Diana are never overwritten or resurrected.
 *  Unlimited redemptions as asked — cap or deactivate in the coach panel. */
async function ensureBuiltInCoupons() {
  try { await Coupon.updateOne({ code: 'TITILOVESJAKE' }, { $setOnInsert: {
    code: 'TITILOVESJAKE', description: 'Free for life',
    duration: { amount: null, unit: 'lifetime' },
    maxRedemptions: null, perUserLimit: 1, validFrom: null, validUntil: null,
    active: true, newUsersOnly: false, redemptionCount: 0, createdBy: null,
  } }, { upsert: true }); } catch (err) {
    // Concurrent cold starts can race the upsert into the unique code index;
    // the loser means the coupon exists, which is the whole point.
    if (err?.code !== 11000) throw err;
  }
}

module.exports = { ensureBuiltInCoupons,
  normalizeCouponCode, addDuration, checkCouponUsable, validateCouponForRegistration,
  redeemCoupon, listCoupons, createCoupon, updateCoupon, deactivateCoupon, listRedemptions,
  couponView,
};
