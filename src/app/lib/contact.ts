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
