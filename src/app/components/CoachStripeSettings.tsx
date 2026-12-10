import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { CARD } from './sazon';
import {
  subscriptionService, type StripePriceSetting, type StripePriceVerification, type StripeSettings,
} from '../services/subscriptionService';

/**
 * Billing setup for the coach: the Stripe price IDs checkout sells.
 * Price IDs only — secret keys stay in the server env and are reported here
 * as configured-or-not, never shown or typed. An ID set here wins over the
 * server env; clearing the field (and saving) falls back to the env.
 */

type PlanKey = 'monthly' | 'yearly';
const PLANS: Array<{ key: PlanKey; label: string; bodyKey: 'monthlyPriceId' | 'yearlyPriceId' }> = [
  { key: 'monthly', label: 'Monthly', bodyKey: 'monthlyPriceId' },
  { key: 'yearly', label: 'Yearly', bodyKey: 'yearlyPriceId' },
];
/** undefined = not checked (or edited since); null = checked, nothing to verify. */
type Checked = { [K in PlanKey]: StripePriceVerification | null | undefined };

const money = (amount: number | null, currency: string | null) => {
  if (amount == null) return null;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: (currency || 'usd').toUpperCase() })
      .format(amount / 100);
  } catch { return `${(amount / 100).toFixed(2)} ${(currency || '').toUpperCase()}`.trim(); }
};

function SourceBadge({ source }: { source: StripePriceSetting['source'] }) {
  return (
    <span className={`rounded-full text-[11px] font-black uppercase tracking-wide px-2.5 py-1 ${
      source ? 'bg-[var(--sazon-taupe-soft)] text-[var(--sazon-burgundy)]' : 'bg-amber-100 text-amber-800'
    }`}>
      {source === 'app' ? 'Set in app' : source === 'env' ? 'From server env' : 'Not set'}
    </span>
  );
}

function VerificationResult({ result }: { result: StripePriceVerification | null }) {
  if (!result) {
    return <p className="text-sm font-semibold text-amber-800">No price ID to verify for this plan.</p>;
  }
  const amount = result.formattedAmount || money(result.amount, result.currency);
  const per = !result.interval || amount?.includes('/') ? ''
    : result.intervalCount && result.intervalCount > 1
      ? ` every ${result.intervalCount} ${result.interval}s` : `/${result.interval}`;
  return (
    <div className="space-y-2">
      {result.status === 'verified' ? (
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--sazon-espresso)]">
          <CheckCircle2 className="w-4 h-4 text-[var(--sazon-burgundy)] flex-shrink-0" />
          Verified in Stripe{amount ? ` — ${amount}${per}` : ''}
          {result.active === false ? ' · inactive' : ''}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" /> Not verified with Stripe
        </p>
      )}
      {result.priceId && <p className="text-xs font-mono break-all text-[var(--sazon-faint)]">{result.priceId}</p>}
      {(result.warning || result.status === 'unverified') && (
        <p role="alert" className="flex gap-2 rounded-[14px] border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900 leading-relaxed">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          {result.warning || 'Stripe could not confirm this price — the Stripe secret key may not be configured on the server.'}
        </p>
      )}
    </div>
  );
}

export function CoachStripeSettings() {
  const [settings, setSettings] = useState<StripeSettings | null>(null);
  const [fields, setFields] = useState<Record<PlanKey, string>>({ monthly: '', yearly: '' });
  const [checked, setChecked] = useState<Checked | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const section = useRef<HTMLElement>(null);

  const apply = useCallback((s: StripeSettings) => {
    setSettings(s);
    setFields({ monthly: s.prices.monthly.appPriceId ?? '', yearly: s.prices.yearly.appPriceId ?? '' });
  }, []);
  const load = useCallback(() => {
    setLoadError(null);
    subscriptionService.getStripeSettings().then(apply)
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load Stripe settings'));
  }, [apply]);
  useEffect(load, [load]);
  // Arriving from the paywall's "set it up" link, once the section has rendered.
  useEffect(() => {
    if (settings && window.location.hash === '#billing-stripe') section.current?.scrollIntoView();
  }, [settings]);

  const edit = (key: PlanKey, value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    setChecked((c) => (c ? { ...c, [key]: undefined } : c)); // an old check no longer describes this field
    setError(null);
  };

  const save = async () => {
    setBusy('save'); setError(null);
    try {
      // Both fields every time: empty clears the app value (env takes over).
      const { verification, ...saved } = await subscriptionService.updateStripeSettings({
        monthlyPriceId: fields.monthly.trim() || null,
        yearlyPriceId: fields.yearly.trim() || null,
      });
      apply(saved); setChecked(verification);
      if (verification.monthly?.warning || verification.yearly?.warning) {
        toast.warning('Stripe price IDs saved — check the warnings below.');
      } else toast.success('Stripe price IDs saved.');
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Could not save the Stripe price IDs';
      setError(m); toast.error(m);
    } finally { setBusy(null); }
  };

  const test = async () => {
    setBusy('test'); setError(null);
    try {
      // IDs typed above; a blank field is omitted, so the server checks
      // whichever ID is in use for that plan.
      const body: Partial<Record<'monthlyPriceId' | 'yearlyPriceId', string>> = {};
      PLANS.forEach(({ key, bodyKey }) => { if (fields[key].trim()) body[bodyKey] = fields[key].trim(); });
      setChecked(await subscriptionService.testStripeSettings(body));
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Could not test the Stripe prices';
      setError(m); toast.error(m);
    } finally { setBusy(null); }
  };

  const status = settings && [
    ['Stripe secret key', settings.stripe.secretKeyConfigured ? 'Configured' : 'Not configured', settings.stripe.secretKeyConfigured],
    ['Webhook secret', settings.stripe.webhookSecretConfigured ? 'Configured' : 'Not configured', settings.stripe.webhookSecretConfigured],
    ['Publishable key', settings.stripe.publishableKeyConfigured ? 'Configured' : 'Not configured', settings.stripe.publishableKeyConfigured],
    ['Paywall', settings.stripe.paywallEnabled ? 'On' : 'Off', settings.stripe.paywallEnabled],
    ['Test mode', settings.stripe.testMode ? 'On' : 'Off', !settings.stripe.testMode],
  ] as const;

  return (
    <section ref={section} id="billing-stripe" className="space-y-3 scroll-mt-6">
      <h2 className="text-[13px] font-black uppercase tracking-widest text-[var(--sazon-faint)]">Billing — Stripe price IDs</h2>
      <div className={`${CARD} p-5 space-y-4`}>
        {!settings ? (
          loadError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm font-semibold text-amber-800">{loadError}</p>
              <Button variant="outline" onClick={load}>Try again</Button>
            </div>
          ) : <p className="text-sm text-[var(--sazon-muted)]">Loading Stripe settings…</p>
        ) : (
          <>
            <p className="text-sm text-[var(--sazon-muted)] leading-relaxed">
              The Stripe prices checkout sells. In the Stripe Dashboard go to{' '}
              <strong className="text-[var(--sazon-espresso)]">Product catalog → your product → the price</strong>,
              and copy its <span className="font-mono">price_…</span> ID (the price, not the{' '}
              <span className="font-mono">prod_…</span> product). Only price IDs live here — Stripe secret
              keys stay in the server env and are never shown in the app.
            </p>
            <div className="flex flex-wrap gap-2">
              {status && status.map(([label, value, good]) => (
                <span key={label} className="inline-flex items-center gap-2 rounded-full border border-[var(--sazon-border)] bg-[var(--sazon-taupe-soft)] px-3 py-1.5 text-xs text-[var(--sazon-muted)]">
                  <span className={`w-2 h-2 rounded-full ${good ? 'bg-[var(--sazon-burgundy)]' : 'bg-amber-500'}`} />
                  {label}: <strong className="text-[var(--sazon-espresso)]">{value}</strong>
                </span>
              ))}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {PLANS.map(({ key, label }) => {
                const p = settings.prices[key];
                return (
                  <div key={key} className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`stripe-${key}`} className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)]">
                        {label} · expected {money(p.expectedAmount, p.expectedCurrency)}/{p.interval}
                      </label>
                      <SourceBadge source={p.source} />
                    </div>
                    <div className="flex gap-2">
                      <Input id={`stripe-${key}`} value={fields[key]} onChange={(e) => edit(key, e.target.value)}
                        placeholder={p.envPriceId ?? 'price_…'}
                        autoCapitalize="none" autoCorrect="off" spellCheck={false}
                        className="bg-white border-[var(--sazon-border)] h-11 rounded-[14px] font-mono text-sm min-w-0" />
                      {fields[key] && (
                        <button type="button" onClick={() => edit(key, '')}
                          className="text-sm font-bold text-[var(--sazon-burgundy)] shrink-0 px-1">
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-[var(--sazon-muted)]">
                      {p.effectivePriceId
                        ? <>In use now: <span className="font-mono text-[13px] break-all text-[var(--sazon-espresso)]">{p.effectivePriceId}</span></>
                        : 'Nothing in use for this plan yet.'}
                    </p>
                    <p className="text-xs text-[var(--sazon-faint)] leading-relaxed">
                      {p.envPriceId && p.appPriceId
                        ? <>Clearing this field and saving falls back to the server env (<span className="font-mono break-all">{p.envPriceId}</span>).</>
                        : p.envPriceId
                          ? 'This field is empty, so the server env ID above is in use. Enter an ID here to override it.'
                          : 'No server env fallback — the ID set here is the only one.'}
                    </p>
                    {checked && checked[key] !== undefined && <VerificationResult result={checked[key] ?? null} />}
                  </div>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="flex gap-2 rounded-[14px] border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900 leading-relaxed">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" /> {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={Boolean(busy)} onClick={() => void save()}>
                {busy === 'save' ? 'Saving…' : 'Save price IDs'}
              </Button>
              <Button variant="outline" disabled={Boolean(busy)} onClick={() => void test()}>
                {busy === 'test' ? 'Testing…' : 'Test connection & prices'}
              </Button>
            </div>
            <p className="text-xs text-[var(--sazon-faint)] leading-relaxed">
              Saving checks both IDs with Stripe when the server key is configured; an empty field clears the ID set in the app.
              Testing checks the IDs typed above — or the ID in use, where a field is blank — without saving.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
