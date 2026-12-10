/**
 * Spark'd Sazon — the ONE source for meal weights, the paywall flag and the
 * coach allowlist. Served to the frontend via GET /sazon/config; nothing
 * else in the codebase may hard-code these numbers.
 */

// Relative share of the day per slot, before normalising over the slots a
// client actually configured (1/1/1/2 sums to 100 exactly).
const MEAL_WEIGHTS = Object.freeze({ breakfast: 25, lunch: 30, dinner: 30, snack: 7.5 });

const SLOT_TYPES = Object.freeze(['breakfast', 'lunch', 'dinner', 'snack']);
const DEFAULT_MEAL_COUNTS = Object.freeze({ breakfast: 1, lunch: 1, dinner: 1, snack: 2 });

// Scaled ingredient bounds, as a multiple of Diana's base amount.
const SCALE_MIN = 0.25;
const SCALE_MAX = 3;

// Jake's pricing: $5/month or $50/year via Stripe (mobile web), a 7-day
// card-required trial for new subscribers (once per user) and coach coupons
// in our own DB (services/entitlement.js). Gate off unless
// PAYWALL_ENABLED=true; coach bypasses.
const isPaywallEnabled = () => String(process.env.PAYWALL_ENABLED || '').toLowerCase() === 'true';

// COACH_EMAILS: comma-separated allowlist. Applied at registration and on
// login (promotion only — a stored coach is never demoted by env changes).
// scripts/promoteCoach.js is the manual alternative.
const coachEmails = () =>
  String(process.env.COACH_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

const roleForEmail = (email) =>
  coachEmails().includes(String(email || '').trim().toLowerCase()) ? 'coach' : 'client';

module.exports = {
  MEAL_WEIGHTS,
  SLOT_TYPES,
  DEFAULT_MEAL_COUNTS,
  SCALE_MIN,
  SCALE_MAX,
  isPaywallEnabled,
  coachEmails,
  roleForEmail,
};
