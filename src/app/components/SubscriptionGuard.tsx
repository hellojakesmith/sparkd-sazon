import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { subscriptionService, SubscriptionStatus } from '../services/subscriptionService';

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
 * Works for both Apple IAP and Stripe subscriptions — the backend
 * /iap/subscription-status endpoint reads the Subscription model
 * regardless of provider.
 */
export function SubscriptionGuard({ children }: SubscriptionGuardProps) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    // Reset the "slow" flag whenever we kick off a fresh check, and surface
    // a progress message after ~2s so users don't feel stuck on the spinner
    // during a Heroku cold-start retry sequence.
    setSlowLoad(false);
    const slowTimer = setTimeout(() => setSlowLoad(true), 2000);

    let cancelled = false;
    (async () => {
      // Retry with exponential backoff before giving up. Heroku dyno cold
      // starts can take 10-20s on first request, so failing closed after a
      // single attempt would boot valid users to /resubscribe every time
      // they hit a cold backend.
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
          environment: null,
        });
        setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, [isAuthenticated, location.pathname]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex flex-col items-center justify-center px-6 gap-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-12 h-12 border-4 border-[#2F5D50] border-t-transparent rounded-full animate-spin"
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
    location.pathname !== '/resubscribe'
  ) {
    return <Navigate to="/resubscribe" replace />;
  }

  return <>{children}</>;
}
