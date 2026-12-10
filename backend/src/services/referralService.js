/**
 * Referral attribution — and only attribution. Every user gets one stable,
 * server-generated code; a code entered at registration records who
 * referred them (User.referredBy). No rewards, coupons or Stripe anything:
 * what Diana does with "Ana brought in Bea" is a coaching decision, read
 * through the coach MCP insights, never a payment rule in code.
 *
 * Code format: 8 uppercase characters from an unambiguous alphabet (no
 * I/O/0/1, so a code read aloud or off a screenshot survives), e.g.
 * "K7M2QX9P". Entry is forgiving: case-insensitive, and spaces/hyphens
 * anywhere are ignored ("k7m2-qx9p" and " K7M2 QX9P " both match).
 */
const crypto = require('crypto');
const User = require('../models/User');
const { badRequest } = require('../utils/contactFields');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const MAX_ATTEMPTS = 10;

const REFERRAL_CODE_ERROR =
  'Referral code not recognized. Check the code and try again, or leave it blank.';

/** Entered code -> canonical form, or null when blank/absent. */
function normalizeReferralCode(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw badRequest(REFERRAL_CODE_ERROR);
  if (!value.trim()) return null;
  const code = value.toUpperCase().replace(/[\s-]/g, '');
  // Something was typed but nothing code-like survived ("---", "!!!"):
  // that is a bad code, not a blank field.
  if (!/^[A-Z0-9]+$/.test(code)) throw badRequest(REFERRAL_CODE_ERROR);
  return code;
}

function generateReferralCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return code;
}

/** A fresh code that is not `exclude` (the code just entered, at signup). */
function generateReferralCodeExcept(exclude) {
  let code = generateReferralCode();
  while (code === exclude) code = generateReferralCode();
  return code;
}

/**
 * Resolve an entered code to its (active) owner, or null when no code was
 * entered. An entered code that matches nobody is a 400 — registration
 * must fail loudly rather than silently drop the attribution.
 */
async function resolveReferrer(enteredCode) {
  const code = normalizeReferralCode(enteredCode);
  if (!code) return { code: null, referrer: null };
  const referrer = await User.findOne({ referralCode: code, isActive: { $ne: false } })
    .select('_id referralCode')
    .lean();
  if (!referrer) throw badRequest(REFERRAL_CODE_ERROR);
  return { code, referrer };
}

/**
 * Backfill a legacy/demo user who predates referral codes. Race-safe: the
 * claim is one atomic update that only fires while the field is still
 * missing, so concurrent requests converge on whichever code landed first
 * (the loser re-reads it) and the code is stable from then on. A collision
 * with someone else's code (unique index) retries with a fresh one.
 */
async function ensureUserHasReferralCode(user) {
  if (!user || user.referralCode) return user;
  let lastError = null;
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    try {
      const claimed = await User.findOneAndUpdate(
        {
          _id: user._id,
          $or: [
            { referralCode: { $exists: false } },
            { referralCode: null },
            { referralCode: '' },
          ],
        },
        { $set: { referralCode: generateReferralCode() } },
        { new: true, projection: { referralCode: 1 } }
      ).lean();
      if (claimed?.referralCode) {
        user.referralCode = claimed.referralCode;
        return user;
      }
      // Another request claimed one first (or the user is gone): take theirs.
      const current = await User.findById(user._id).select('referralCode').lean();
      if (current?.referralCode) {
        user.referralCode = current.referralCode;
        return user;
      }
      if (!current) return user;
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.referralCode) {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('Unable to generate a unique referral code');
}

module.exports = {
  REFERRAL_CODE_ERROR,
  normalizeReferralCode,
  generateReferralCode,
  generateReferralCodeExcept,
  resolveReferrer,
  ensureUserHasReferralCode,
};
