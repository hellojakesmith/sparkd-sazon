import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import logo from '../../assets/sparkd-sazon-logo.png';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { subscriptionService, type BillingConfig } from '../services/subscriptionService';

const FEATURES = [
  "Diana's recipes, portioned to your targets",
  'Your day rebalances around every meal',
  'Grocery Planner for a day, week or month',
  'Full food logger for off-menu eating',
];

/** Stripe Checkout paywall. Hosted by Stripe — no card data in this app. */
export function Resubscribe() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { logout } = useAuth();
  const [config, setConfig] = useState<BillingConfig | null>(null);
  const [selected, setSelected] = useState<'monthly' | 'yearly'>('monthly');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    subscriptionService.getConfig().then(setConfig).catch(() => setConfig(null));
    subscriptionService.getStatus()
      .then((s) => { if (s.isActive) navigate('/', { replace: true }); }).catch(() => {});
  }, [navigate]);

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
          <h1 className="sazon-display text-[32px] text-[var(--sazon-espresso)]">Spark'd Sazon</h1>
          <p className="text-sm text-[var(--sazon-muted)] mt-1">Pick what sounds good. We'll take care of the portions.</p>
          {params.get('canceled') && <p className="text-sm font-semibold text-amber-700 mt-3">Checkout canceled — nothing was charged.</p>}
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
              <p className="text-[11px] text-[var(--sazon-faint)] mt-1">Auto-renewing</p>
            </button>
          ))}
        </div>
        {!config?.configured && (
          <p className="text-center text-[12px] font-semibold text-amber-700">
            Stripe checkout is not configured here — intended pricing shown for development.
          </p>
        )}
        <Button variant="exotic" className="w-full" size="lg" disabled={busy || !config?.configured}
          onClick={() => void go(() => subscriptionService.checkout(selected))}>
          {busy ? 'Opening Stripe…' : 'Subscribe with Stripe'}
        </Button>
        <p className="text-center">
          <button className="text-sm font-semibold text-[var(--sazon-burgundy)]" disabled={busy}
            onClick={() => void go(() => subscriptionService.portal())}>Manage billing</button>
        </p>
        <p className="text-[11px] text-gray-400 text-center leading-relaxed">
          Secure checkout and billing are handled by Stripe. Subscriptions renew automatically
          until canceled in the Billing Portal. By subscribing you agree to our{' '}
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

/** Stripe success return: entitlement comes from the webhook, so poll status. */
export function BillingSuccess() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Confirming your subscription…');
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
        const s = await subscriptionService.getStatus();
        if (s.isActive) { clearInterval(timer); navigate('/onboarding', { replace: true }); return; }
      } catch { /* retry */ }
      if (tries >= 10) { clearInterval(timer); setMessage('Payment received, but confirmation is taking a moment. Refresh in a few seconds.'); }
    }, 1500);
    return () => clearInterval(timer);
  }, [navigate]);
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
