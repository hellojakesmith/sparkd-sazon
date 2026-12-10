/**
 * Unset/false (local dev/demo): no guard. True (production mobile web):
 * clients need an active/trialing Stripe subscription or coupon free time;
 * coach always bypasses. Backend PAYWALL_ENABLED=true enforces the same
 * on Sazon, meals, foods, AI and legacy recipe routes.
 */
export const PAYWALL_ENABLED = import.meta.env.VITE_PAYWALL_ENABLED === 'true';
