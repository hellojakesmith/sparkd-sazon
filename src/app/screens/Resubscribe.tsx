import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import logo from '../../assets/sparkd-sazon-logo.png';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { subscriptionService, couponGrantLabel, type BillingConfig, type SubscriptionStatus } from '../services/subscriptionService';

const FEATURES = [
  "Diana's recipes, portioned to your targets",
  'Your day rebalances around every meal',
  'Grocery Planner for a day, week or month',
  'Full food logger for off-menu eating',
];

/** Stripe Checkout plan/payment step. Hosted by Stripe — no card data in
 *  this app. One screen, three arrivals: registration step 2, an abandoned
 *  Checkout logging back in (finish setting up payment), and resubscribe. */
export function Resubscribe({ registration = false }: { registration?: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { logout, user } = useAuth();
  const [config, setConfig] = useState<BillingConfig | null>(null);
  const [selected, setSelected] = useState<'monthly' | 'yearly'>('monthly');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [code, setCode] = useState('');

  useEffect(() => {
    subscriptionService.getConfig().then(setConfig).catch(() => setConfig(null));
    subscriptionService.getStatus()
      .then((s) => { setStatus(s); if (s.isActive) navigate('/', { replace: true }); }).catch(() => {});
  }, [navigate]);

  const trial = Boolean(status?.trialEligible);
  const redeem = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const g = await subscriptionService.redeemCoupon(code.trim(), 'paywall');
      toast.success(`Coupon applied — ${couponGrantLabel(g)}.`);
      navigate('/onboarding', { replace: true });
    } catch (err) { toast.error(err instanceof Error ? err.message : 'That coupon could not be redeemed.'); setBusy(false); }
  };
  const go = async (fn: () => Promise<{ url: string }>) => {
    setBusy(true);
    try { window.location.assign((await fn()).url); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Billing is unavailable'); setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-6 py-8 flex flex-col justify-center"
      style={{ paddingTop: 'max(2rem, env(safe-area-inset-top))', paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
      <div className="max-w-md mx-auto w-full space-y-5">
        <div className="text-center">
          <img src={logo} alt="Spark'd Sazon" className="w-36 h-auto mx-auto mb-4" />
          {registration && <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--sazon-muted)] mb-2">Step 2 of 2</p>}
          <h1 className="sazon-display text-[32px] text-[var(--sazon-espresso)]">
            {registration ? 'Choose your plan' : status && !status.hasSubscription ? 'Finish setting up payment' : "Spark'd Sazon"}
          </h1>
          <p className="text-sm text-[var(--sazon-muted)] mt-1">
            {registration || (status && !status.hasSubscription)
              ? 'Your account is created. Add payment to finish — or redeem a coupon below, no card needed.'
              : "Pick what sounds good. We'll take care of the portions."}
          </p>
          {trial && <p className="text-sm font-bold text-[var(--sazon-burgundy)] mt-3">First 7 days free — card required, then it auto-renews. Cancel anytime.</p>}
          {params.get('canceled') && <p className="text-sm font-semibold text-amber-700 mt-3">Checkout canceled — nothing was charged. Your account is saved; finish whenever you're ready.</p>}
          {config?.testMode && <p className="text-xs font-extrabold uppercase tracking-widest text-amber-700 mt-3">Stripe test mode</p>}
        </div>
        <div className="bg-white rounded-[24px] border border-[var(--sazon-border)] p-5 space-y-3 shadow-[0_10px_24px_rgba(17,17,16,0.05)]">
          {FEATURES.map((f) => (
            <div key={f} className="flex items-center gap-3">
              <CheckCircle2 className="w-4 h-4 text-[var(--sazon-burgundy)] flex-shrink-0" />
              <span className="text-sm text-gray-700">{f}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {(config?.plans ?? [
            { id: 'monthly' as const, label: 'Monthly', period: '/month', intended: '$5', price: null },
            { id: 'yearly' as const, label: 'Yearly', period: '/year', intended: '$50', price: null },
          ]).map((plan) => (
            <button key={plan.id} type="button" onClick={() => setSelected(plan.id)} aria-pressed={selected === plan.id}
              className={`rounded-[20px] border bg-white p-4 text-left ${selected === plan.id ? 'border-[var(--sazon-espresso)] shadow-[0_10px_24px_rgba(17,17,16,0.08)]' : 'border-[var(--sazon-border)]'}`}>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--sazon-muted)]">{plan.label}</p>
              <p className="text-[26px] font-extrabold text-[var(--sazon-espresso)] mt-1">
                {plan.price ?? plan.intended}
                <span className="text-[12px] font-semibold text-[var(--sazon-muted)]">{plan.period}</span>
              </p>
              <p className="text-[11px] text-[var(--sazon-faint)] mt-1">{trial ? '7 days free, then auto-renews' : 'Auto-renewing'}</p>
            </button>
          ))}
        </div>
        {config && !config.plans.some((p) => p.price) && (
          <p className="text-center text-[12px] font-semibold text-amber-700 leading-relaxed">
            {user?.role === 'coach' ? (
              <>Stripe checkout isn't fully configured yet. Check the price IDs and status in the{' '}
                <Link to="/coach#billing-stripe" className="underline text-[var(--sazon-burgundy)]">
                  coach panel under Billing — Stripe price IDs</Link>.</>
            ) : "Subscriptions aren't available right now. Please try again soon."}
          </p>
        )}
        <Button variant="exotic" className="w-full" size="lg"
          disabled={busy || !config?.plans.find((p) => p.id === selected)?.price}
          onClick={() => void go(() => subscriptionService.checkout(selected, registration ? 'registration' : undefined))}>
          {busy ? 'Opening Stripe…' : trial ? 'Start 7-day free trial' : 'Subscribe with Stripe'}
        </Button>
        <div className="bg-white rounded-[24px] border border-[var(--sazon-border)] p-5 space-y-2">
          <p className="text-sm font-bold text-[var(--sazon-espresso)]">Have a coupon from Diana?</p>
          <p className="text-xs text-[var(--sazon-muted)]">Free time in the app, no card needed — and it never uses up your 7-day trial.</p>
          <div className="flex gap-2">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code"
              autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              className="bg-white border-[var(--sazon-border)] h-11 rounded-[16px] tracking-[0.08em]" />
            <Button onClick={() => void redeem()} disabled={busy || !code.trim()} className="h-11 rounded-[16px] font-semibold shrink-0">Redeem</Button>
          </div>
        </div>
        {status?.hasStripeCustomer && (
          <p className="text-center">
            <button className="text-sm font-semibold text-[var(--sazon-burgundy)]" disabled={busy}
              onClick={() => void go(() => subscriptionService.portal())}>Manage billing</button>
          </p>
        )}
        <p className="text-[11px] text-gray-400 text-center leading-relaxed">
          Secure checkout and billing are handled by Stripe. {trial ? 'Your card is collected now; the first 7 days are free and you are charged only if you do not cancel before the trial ends. ' : ''}
          Subscriptions renew automatically until canceled in the Billing Portal. By subscribing you agree to our{' '}
          <Link to="/terms" className="underline text-[var(--sazon-burgundy)]">Terms</Link> and{' '}
          <Link to="/privacy" className="underline text-[var(--sazon-burgundy)]">Privacy Policy</Link>.
        </p>
        <p className="text-center">
          <button className="text-sm text-gray-500 underline" onClick={async () => { await logout(); navigate('/login'); }}>Sign out</button>
        </p>
      </div>
    </div>
  );
}

/** Stripe success return. The webhook may not have landed yet, so the
 *  server verifies the Checkout Session with Stripe directly first, then
 *  we poll briefly — never a bounce back to the paywall. */
export function BillingSuccess() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [message, setMessage] = useState('Confirming your subscription…');
  useEffect(() => {
    let tries = 0;
    const sessionId = params.get('session_id');
    (sessionId ? subscriptionService.verifySession(sessionId) : subscriptionService.resync())
      .then((s) => { if (s.isActive) navigate('/onboarding', { replace: true }); })
      .catch(() => subscriptionService.resync().catch(() => {}));
    const timer = setInterval(async () => {
      tries += 1;
      try {
        const s = await subscriptionService.getStatus();
        if (s.isActive) { clearInterval(timer); navigate('/onboarding', { replace: true }); return; }
      } catch { /* retry */ }
      if (tries >= 10) { clearInterval(timer); setMessage('Payment received, but confirmation is taking a moment. Refresh in a few seconds.'); }
    }, 1500);
    return () => clearInterval(timer);
  }, [navigate, params]);
  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] flex items-center justify-center px-6 text-center">
      <div>
        <img src={logo} alt="Spark'd Sazon" className="w-32 mx-auto mb-5" />
        <h1 className="sazon-display text-[30px]">You're in.</h1>
        <p className="text-sm text-[var(--sazon-muted)] mt-2">{message}</p>
      </div>
    </div>
  );
}
