import { useEffect, useState } from 'react';
import { apiClient } from '../services/api';

/**
 * The BACKEND is the source of truth for the paywall (PAYWALL_ENABLED),
 * read from public GET /billing/config. There is deliberately no
 * VITE_PAYWALL_ENABLED: a missing build-time flag once made the whole
 * registration payment step silently vanish. Paywall on: clients need an
 * active/trialing Stripe subscription or coupon free time, coach bypasses,
 * and the backend enforces the same on data routes. Off: open local dev.
 * If the config cannot be read we fail CLOSED (paywall on) — the app needs
 * the backend anyway, and payment must never vanish on a hiccup.
 */
let cached: Promise<boolean> | null = null;

export function getPaywallEnabled(): Promise<boolean> {
  cached = cached || apiClient.get<{ paywallEnabled: boolean }>('/billing/config')
    .then((r) => Boolean(r.data?.paywallEnabled))
    .catch(() => { cached = null; return true; });
  return cached;
}

/** null while loading. */
export function usePaywallEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => { let live = true; void getPaywallEnabled().then((v) => { if (live) setEnabled(v); }); return () => { live = false; }; }, []);
  return enabled;
}
