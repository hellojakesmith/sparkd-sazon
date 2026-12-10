import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { subscriptionService, SubscriptionStatus } from '../services/subscriptionService';
import { PAYWALL_ENABLED } from '../lib/paywall';

interface SubscriptionGuardProps {
  children: React.ReactNode;
}

/**
 * Gates access to the main app based on subscription status.
 *
 * Flow:
 * 1. User logs in (ProtectedRoute verifies authentication)
 * 2. This guard fetches the user's subscription status from backend
 * 3. If `isActive === false` → redirect to /resubscribe
 * 4. If active → render children
 *
 * Stripe only — /billing/status reads webhook-synced state.
 */
export function SubscriptionGuard({ children }: SubscriptionGuardProps) {
  // VITE_PAYWALL_ENABLED unset/false: no guard at all, no status call.
  if (!PAYWALL_ENABLED) return <>{children}</>;
  return <ActiveSubscriptionGuard>{children}</ActiveSubscriptionGuard>;
}

function ActiveSubscriptionGuard({ children }: SubscriptionGuardProps) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    setSlowLoad(false);
    const slowTimer = setTimeout(() => setSlowLoad(true), 2000);

    let cancelled = false;
    (async () => {
      // Retry before failing closed on a transient network error.
      const delays = [500, 1500, 3000];
      const tryOnce = () => subscriptionService.getStatus();
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= delays.length; attempt++) {
        if (cancelled) return;
        try {
          const data = await tryOnce();
          if (!cancelled) {
            setStatus(data);
            setIsLoading(false);
          }
          return;
        } catch (err) {
          lastErr = err;
          if (attempt < delays.length) {
            await new Promise((r) => setTimeout(r, delays[attempt]));
          }
        }
      }

      // All retries exhausted — fail closed.
      console.error('[SubscriptionGuard] Status check failed after retries:', lastErr);
      if (!cancelled) {
        setStatus({
          hasSubscription: false,
          status: 'unknown',
          isActive: false,
          provider: null,
          currentPeriodEnd: null,
          willCancelAtPeriodEnd: false,
          plan: null, source: null, trialEnd: null, trialUsed: false,
          trialEligible: false, trialDays: 7, coupon: null, hasStripeCustomer: false,
        });
        setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, [isAuthenticated, location.pathname]);

  if (user?.role === 'coach') return <>{children}</>;
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--sazon-surface)] flex flex-col items-center justify-center px-6 gap-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-12 h-12 border-4 border-[var(--sazon-burgundy)] border-t-transparent rounded-full animate-spin"
        />
        {slowLoad && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm text-gray-500 text-center max-w-xs"
          >
            Checking your subscription…
          </motion.p>
        )}
      </div>
    );
  }

  // If user is logged in but has no active subscription, lock them on /resubscribe
  // until they either resubscribe or sign out. The only exempt route is
  // /resubscribe itself (otherwise we'd redirect-loop).
  if (
    status &&
    !status.isActive &&
    !['/resubscribe', '/settings', '/profile'].includes(location.pathname) // account + billing stay open
  ) {
    return <Navigate to="/resubscribe" replace />;
  }

  return <>{children}</>;
}
