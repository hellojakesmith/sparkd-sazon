/**
 * Unset/false (local dev/demo): no guard. True (production mobile web):
 * clients need an active Stripe subscription; coach always bypasses.
 * Backend PAYWALL_ENABLED=true enforces the same on Sazon data routes.
 */
export const PAYWALL_ENABLED = import.meta.env.VITE_PAYWALL_ENABLED === 'true';
