/**
 * Clean an Instagram handle for display/sending: accepts "@name", "name",
 * or a pasted instagram.com URL and returns just the handle. The backend
 * still validates — this only avoids sending obvious junk.
 */
export function normalizeInstagramHandle(value: string): string {
  let handle = value.trim();
  const urlMatch = handle.match(/instagram\.com\/([^/?#\s]+)/i);
  if (urlMatch) handle = urlMatch[1];
  return handle.replace(/^@+/, '').replace(/\/+$/, '').trim();
}

/** Referral codes are stable, case-insensitive codes — send them uppercase. */
export function normalizeReferralCode(value: string): string {
  return value.trim().toUpperCase();
}

export const PHONE_REQUIRED_ERROR = 'Phone number is required';
export const PHONE_INVALID_ERROR =
  'Phone number must be a 10-digit US number or an international number starting with +';

/** Mirrors backend utils/contactFields.js; backend remains the authority. */
export function phoneNumberError(value: string): string | null {
  let raw = value.trim();
  if (!raw) return PHONE_REQUIRED_ERROR;
  if (!/^\+?[\d\s().-]+$/.test(raw)) return PHONE_INVALID_ERROR;
  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;
  const international = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  const isNanp = (d: string) => /^[2-9]\d{2}[2-9]\d{6}$/.test(d);
  if (international) {
    if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) return PHONE_INVALID_ERROR;
    if (digits.startsWith('1') && !(digits.length === 11 && isNanp(digits.slice(1)))) return PHONE_INVALID_ERROR;
    return null;
  }
  if (digits.length === 10 && isNanp(digits)) return null;
  if (digits.length === 11 && digits.startsWith('1') && isNanp(digits.slice(1))) return null;
  return PHONE_INVALID_ERROR;
}

/**
 * Exact marketing consent copy shown at the checkboxes. Backend
 * utils/marketingConsent.js stores these same strings + version with the
 * consent record — keep them in sync. Texts are ALWAYS their own checkbox:
 * carrier A2P 10DLC review rejects SMS consent bundled with email/other
 * consent. It is optional and unchecked by default; email/Instagram marketing lives in the Privacy Policy.
 */
export const MARKETING_TEXTS_CONSENT =
  "Text me offers and updates from Spark'd Sazon / Diana at the number above, including by automated text. Consent is not a condition of purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.";
