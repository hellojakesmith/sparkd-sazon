import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import logo from '../../assets/logo.png';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';
import { iapService } from '../services/iapService';
import { subscriptionService } from '../services/subscriptionService';

const staggerContainer = staggerContainerFactory(0.08);

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: spring.snappy },
};

/**
 * Shown to logged-in users whose subscription has expired/cancelled.
 * On iOS: triggers a native IAP purchase via StoreKit, then tells backend to reactivate.
 * On web: redirects to Stripe checkout page on getsparkd.life.
 */
export function Resubscribe() {
  const navigate = useNavigate();
  const { refreshUser, logout } = useAuth();
  const isNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

  const [iapPrice, setIapPrice] = useState<string | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [processing, setProcessing] = useState(false);

  // If the user somehow landed here with an already-active subscription
  // (e.g. they resubscribed on another device), bounce them into the app.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await subscriptionService.getStatus();
        if (!cancelled && status.isActive) {
          navigate('/', { replace: true });
        }
      } catch (err) {
        // Stay on /resubscribe if we can't verify — fail-closed.
        console.error('[Resubscribe] Failed to verify status on mount:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  useEffect(() => {
    if (!isNative) {
      setLoadingProduct(false);
      return;
    }
    (async () => {
      try {
        const product = await iapService.getSubscriptionProduct();
        if (product) setIapPrice(product.priceString);
      } catch (err) {
        console.error('[Resubscribe] Failed to load IAP product:', err);
      } finally {
        setLoadingProduct(false);
      }
    })();
  }, [isNative]);

  const handleResubscribeNative = async () => {
    setProcessing(true);
    try {
      const purchase = await iapService.purchaseSubscription();
      await subscriptionService.resubscribeWithApple({
        receipt: purchase.receipt,
        jwsRepresentation: purchase.jwsRepresentation,
        productIdentifier: purchase.productIdentifier,
        transactionId: purchase.transactionId,
        environment: purchase.environment,
      });
      await refreshUser();
      toast.success('Welcome back! Your subscription is active.');
      navigate('/');
    } catch (err: unknown) {
      console.error('[Resubscribe] Error:', err);
      const msg = err instanceof Error ? err.message : 'Failed to resubscribe';
      const code = (err as any)?.code;
      if (code === 'USER_CANCELLED' || msg.toLowerCase().includes('cancel')) {
        return;
      }
      toast.error(msg);
    } finally {
      setProcessing(false);
    }
  };

  const handleResubscribeWeb = () => {
    window.open('https://getsparkd.life/register', '_blank');
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="min-h-screen bg-white text-gray-900 flex flex-col"
    >
      <div className="flex-1 max-w-md mx-auto w-full px-6 py-8 flex flex-col justify-center">
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          <motion.div variants={fadeUp} className="mb-8 text-center">
            <motion.img
              src={logo}
              alt="Nutra Vida"
              className="w-20 h-20 rounded-2xl shadow-[0_12px_28px_rgba(26,26,26,0.10)] mx-auto mb-4"
            />
            <h1 className="text-3xl font-bold mb-2">Welcome Back</h1>
            <p className="text-gray-500 text-sm">
              Your subscription has ended. Resubscribe to pick up where you left off.
            </p>
          </motion.div>

          <motion.div
            variants={fadeUp}
            className="bg-white rounded-[20px] border border-[#EDE6DF] p-5 mb-6 space-y-3 shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
          >
            {[
              'AI-generated meal plans',
              'Macro tracking & food logging',
              'USDA food database (900k+ foods)',
              'Community & recipe sharing',
              'AI chatbot',
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
                <span className="text-sm text-gray-700">{feature}</span>
              </div>
            ))}
          </motion.div>

          {isNative ? (
            <>
              <motion.div variants={fadeUp} className="text-center mb-4">
                <div className="flex items-baseline justify-center gap-1 min-h-[48px]">
                  {loadingProduct ? (
                    <svg className="animate-spin w-6 h-6 text-[#2F5D50]" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                  ) : iapPrice ? (
                    <>
                      <span className="text-4xl font-bold text-gray-900">{iapPrice}</span>
                      <span className="text-gray-500 text-sm">/month</span>
                    </>
                  ) : (
                    <p className="text-sm text-amber-700 font-semibold">
                      Subscription unavailable. Please try again later.
                    </p>
                  )}
                </div>
                {iapPrice && <p className="text-xs text-gray-400 mt-1">Cancel anytime · No hidden fees</p>}
              </motion.div>

              <motion.div variants={fadeUp}>
                <motion.div whileTap={tap.button} transition={spring.snappy}>
                  <Button
                    onClick={handleResubscribeNative}
                    disabled={processing || loadingProduct || !iapPrice}
                    className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] flex items-center justify-center gap-2 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
                  >
                    {processing ? 'Processing...' : 'Resubscribe'}
                  </Button>
                </motion.div>
              </motion.div>

              <motion.p variants={fadeUp} className="text-[10px] text-gray-400 text-center leading-relaxed mt-4">
                Payment is charged to your Apple ID. <strong>Nutra Vida Premium</strong> is a <strong>monthly auto-renewing subscription</strong> priced at <strong>{iapPrice ?? 'the listed amount'}/month</strong>. Subscription auto-renews unless canceled at least 24 hours before the end of the period. Manage in Settings on the App Store.
              </motion.p>

              <motion.p variants={fadeUp} className="text-[10px] text-gray-400 text-center leading-relaxed mt-2">
                By resubscribing, you agree to our{' '}
                <a href="/eula" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] underline font-medium">
                  Terms of Use (EULA)
                </a>
                {' '}and{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] underline font-medium">
                  Privacy Policy
                </a>.
              </motion.p>
            </>
          ) : (
            <motion.div variants={fadeUp}>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  onClick={handleResubscribeWeb}
                  className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] flex items-center justify-center gap-2 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
                >
                  <ExternalLink className="w-5 h-5" />
                  Resubscribe on Web
                </Button>
              </motion.div>
            </motion.div>
          )}

          <motion.div variants={fadeUp} className="mt-6 text-center">
            <button
              onClick={handleSignOut}
              className="text-sm text-gray-500 hover:text-gray-700 underline"
            >
              Sign out
            </button>
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  );
}
