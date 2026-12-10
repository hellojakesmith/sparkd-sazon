/**
 * Canonical Instagram-handle and phone-number normalization, shared by
 * registration (POST /auth/register), PUT /auth/contact and
 * PUT /auth/social-links so every write path stores the same shape.
 *
 * Instagram is optional (undefined / null / blank -> null). Phone is
 * required at registration and cannot be blanked later (see
 * requirePhoneNumber); the bare normalizer still returns null for blank so
 * callers can distinguish "absent" from "invalid". Anything present but
 * not confidently valid throws a 400 with a message
 * the client can show as-is — nothing ambiguous is ever stored.
 */

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

const INSTAGRAM_ERROR =
  'Instagram handle must be 1-30 letters, numbers, dots or underscores (no leading, trailing or consecutive dots).';

/**
 * Accepts "name", "@name" or an instagram.com/name URL (with or without
 * scheme, www, trailing slash or query). Stores the bare handle, lowercase,
 * without "@".
 */
function normalizeInstagramHandle(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw badRequest(INSTAGRAM_ERROR);
  let handle = value.trim();
  if (!handle) return null;

  const url = handle.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)\/?(?:[?#]\S*)?$/i);
  if (url) handle = url[1];
  else if (handle.startsWith('@')) handle = handle.slice(1);
  handle = handle.toLowerCase();

  if (
    !/^[a-z0-9._]{1,30}$/.test(handle)
    || handle.startsWith('.')
    || handle.endsWith('.')
    || handle.includes('..')
  ) {
    throw badRequest(INSTAGRAM_ERROR);
  }
  return handle;
}

const PHONE_ERROR =
  'Phone number must be a 10-digit US number or an international number starting with + (for example (512) 555-0147 or +52 55 1234 5678).';

// NANP: area code and exchange both start 2-9.
const isNanp = (digits10) => /^[2-9]\d{2}[2-9]\d{6}$/.test(digits10);

/**
 * Stores E.164. Confident cases only:
 *  - 10 digits                -> US/Canada, +1XXXXXXXXXX
 *  - 11 digits starting 1     -> +1XXXXXXXXXX
 *  - "+" (or "00") + 8-15 digits -> international as given (+1 numbers
 *    must still be a real 11-digit NANP number)
 * A bare non-US number without "+" is ambiguous (which country?) and is
 * rejected, as are letters, extensions and anything too short/long.
 */
function normalizePhoneNumber(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw badRequest(PHONE_ERROR);
  let raw = value.trim();
  if (!raw) return null;
  if (!/^\+?[\d\s().-]+$/.test(raw)) throw badRequest(PHONE_ERROR);
  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;

  const international = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');

  if (international) {
    if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) {
      throw badRequest(PHONE_ERROR);
    }
    if (digits.startsWith('1') && !(digits.length === 11 && isNanp(digits.slice(1)))) {
      throw badRequest(PHONE_ERROR);
    }
    return `+${digits}`;
  }
  if (digits.length === 10 && isNanp(digits)) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1') && isNanp(digits.slice(1))) return `+${digits}`;
  throw badRequest(PHONE_ERROR);
}

/** A phone that must be there: blank/missing is a clear 400, invalid too. */
function requirePhoneNumber(value) {
  const phone = normalizePhoneNumber(value);
  if (!phone) throw badRequest('Phone number is required.');
  return phone;
}

/**
 * TikTok/Facebook stay free-form handles or links (existing Settings UI);
 * only shape is enforced. Blank clears.
 */
function normalizeSocialText(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim().length > 200) {
    throw badRequest(`${label} must be text of at most 200 characters.`);
  }
  return value.trim() || null;
}

/** The socialLinks object every client response carries, nulls included. */
const socialLinksView = (user) => ({
  instagram: user?.socialLinks?.instagram ?? null,
  tiktok: user?.socialLinks?.tiktok ?? null,
  facebook: user?.socialLinks?.facebook ?? null,
});

module.exports = {
  badRequest,
  normalizeInstagramHandle,
  normalizePhoneNumber,
  requirePhoneNumber,
  normalizeSocialText,
  socialLinksView,
};
