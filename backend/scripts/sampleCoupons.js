/**
 * SAMPLE coupons — DEV SEED ONLY (seedSazonDev refuses production and
 * non-local databases). Guessable codes must never exist in production;
 * TITILOVESJAKE (ensured at boot) is the only real coupon.
 * One per supported use case: every duration, new-users-only, caps,
 * stacking, time windows (including codes that SHOULD fail), inactive,
 * exhausted, and Diana's likely scenarios mapped to real settings.
 * $setOnInsert only: re-seeding never resets redemption counts or edits.
 */
const Coupon = require('../src/models/Coupon');

const DAY = 86400000;
function sampleCoupons(now = new Date()) {
  const d = (n) => new Date(now.getTime() + n * DAY);
  const base = { maxRedemptions: null, perUserLimit: 1, validFrom: null, validUntil: null,
    active: true, newUsersOnly: false, redemptionCount: 0, createdBy: null };
  const c = (code, description, duration, extra = {}) =>
    ({ ...base, code, description: `SAMPLE — ${description}`, duration, ...extra });
  const days = (amount) => ({ amount, unit: 'days' });
  const months = (amount) => ({ amount, unit: 'months' });
  return [
    // Durations
    c('SAMPLE7DAYS', '7 days free', days(7)),
    c('SAMPLE14DAYS', '14 days free', days(14)),
    c('SAMPLE30DAYS', '30 days free', days(30)),
    c('SAMPLE1MONTH', '1 calendar month free', months(1)),
    c('SAMPLE3MONTHS', '3 calendar months free', months(3)),
    c('SAMPLE6MONTHS', '6 calendar months free', months(6)),
    c('SAMPLE1YEAR', '1 year free', { amount: 1, unit: 'years' }),
    c('SAMPLELIFETIME', 'free for life', { amount: null, unit: 'lifetime' }),
    // Rules / limits
    c('SAMPLEWELCOME', 'new users only, 14 days (fails if you ever subscribed or redeemed)', days(14), { newUsersOnly: true }),
    c('SAMPLEFIRST10', 'first 10 people, 1 month each', months(1), { maxRedemptions: 10 }),
    c('SAMPLESINGLEUSE', 'single use total, 3 months', months(3), { maxRedemptions: 1 }),
    c('SAMPLESTACK', '7 days, up to 3x per person — each redemption extends free-until', days(7), { perUserLimit: 3 }),
    // Time windows (relative to first seed)
    c('SAMPLEPROMO', 'influencer promo: 1 month, max 100, redeemable for 30 days from seed', months(1),
      { maxRedemptions: 100, validFrom: d(-1), validUntil: d(30) }),
    c('SAMPLENOTSTARTED', 'SHOULD FAIL: not active yet (starts 7 days after seed)', months(1),
      { validFrom: d(7), validUntil: d(37) }),
    c('SAMPLEEXPIRED', 'SHOULD FAIL: expired', months(1), { validFrom: d(-30), validUntil: d(-1) }),
    c('SAMPLEINACTIVE', 'SHOULD FAIL: deactivated', months(1), { active: false }),
    c('SAMPLEEXHAUSTED', 'SHOULD FAIL: fully redeemed (count pre-set in dev seed, no fake user)', months(1),
      { maxRedemptions: 1, redemptionCount: 1 }),
    // Diana's scenarios, real settings only
    c('SAMPLECOMEBACK', 'win-back: 30 days, returning users welcome (not new-users-only)', days(30)),
    c('SAMPLECOACHING', 'coaching clients included: 6 months', months(6)),
    c('SAMPLEFAMILY', 'friends & family: 1 year, max 5 people', { amount: 1, unit: 'years' }, { maxRedemptions: 5 }),
  ];
}

async function seedSampleCoupons(now = new Date()) {
  const out = [];
  for (const coupon of sampleCoupons(now)) {
    await Coupon.updateOne({ code: coupon.code }, { $setOnInsert: coupon }, { upsert: true });
    out.push(await Coupon.findOne({ code: coupon.code }).lean());
  }
  return out;
}

module.exports = { sampleCoupons, seedSampleCoupons };
