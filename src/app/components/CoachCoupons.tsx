import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { CARD } from './sazon';
import { subscriptionService, fmtBillingDate, couponGrantLabel, type Coupon, type CouponRedemption } from '../services/subscriptionService';

/**
 * Diana's coupons: OUR codes, worth free time in the app (not Stripe promo
 * codes). No card needed to redeem; coupon time stacks; a coupon cannot be
 * redeemed while a Stripe subscription is active (it would be wasted);
 * deactivating never revokes free time already granted; coupon time never
 * burns the 7-day trial.
 */
const blank = { code: '', description: '', amount: '14', unit: 'days', max: '', perUser: '1',
  validFrom: '', validUntil: '', newUsersOnly: false };

export function CoachCoupons() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [reds, setReds] = useState<{ id: string; rows: CouponRedemption[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    subscriptionService.listCoupons().then(setCoupons)
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Could not load coupons'));
  }, []);
  useEffect(load, [load]);
  const set = (p: Partial<typeof blank>) => setForm((f) => ({ ...f, ...p }));

  const save = async () => {
    setBusy(true);
    const body = { code: form.code, description: form.description,
      durationAmount: form.unit === 'lifetime' ? undefined : Number(form.amount), durationUnit: form.unit,
      maxRedemptions: form.max ? Number(form.max) : null, perUserLimit: Number(form.perUser || 1),
      validFrom: form.validFrom ? new Date(form.validFrom).toISOString() : null,
      validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59`).toISOString() : null,
      newUsersOnly: form.newUsersOnly };
    try {
      if (editing) await subscriptionService.updateCoupon(editing, body);
      else await subscriptionService.createCoupon(body);
      toast.success(editing ? 'Coupon updated.' : 'Coupon created.');
      setForm(blank); setEditing(null); load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save that coupon'); }
    finally { setBusy(false); }
  };
  const edit = (c: Coupon) => {
    setEditing(c.id);
    setForm({ code: c.code, description: c.description, amount: String(c.duration.amount ?? 14),
      unit: c.duration.unit, max: c.maxRedemptions ? String(c.maxRedemptions) : '',
      perUser: String(c.perUserLimit), validFrom: c.validFrom?.slice(0, 10) || '',
      validUntil: c.validUntil?.slice(0, 10) || '', newUsersOnly: c.newUsersOnly });
  };
  const field = 'bg-white border-[var(--sazon-border)] h-11 rounded-[14px]';
  const label = 'text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] block mb-1';

  return (
    <section className="space-y-3">
      <h2 className="text-[13px] font-black uppercase tracking-widest text-[var(--sazon-faint)]">Coupons · {coupons.length}</h2>
      <div className={`${CARD} p-5 space-y-4`}>
        <p className="text-sm text-[var(--sazon-muted)] leading-relaxed">
          Your own codes for free time in the app — no card needed to redeem, and they never
          use up a client's 7-day trial. Deactivating stops new redemptions; free time already
          granted always stands.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className={label}>Code</label>
            <Input className={field} value={form.code} disabled={Boolean(editing)}
              onChange={(e) => set({ code: e.target.value.toUpperCase() })} placeholder="HOLA14" /></div>
          <div><label className={label}>Free for</label>
            <div className="flex gap-2">
              {form.unit !== 'lifetime' && (
                <Input className={field} type="number" min={1} max={120} value={form.amount}
                  onChange={(e) => set({ amount: e.target.value })} />)}
              <select className={`${field} px-2 border`} value={form.unit} onChange={(e) => set({ unit: e.target.value })}>
                <option value="days">days</option><option value="months">months</option><option value="years">years</option><option value="lifetime">for life</option>
              </select>
            </div></div>
          <div><label className={label}>Description</label>
            <Input className={field} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Instagram launch" /></div>
          <div><label className={label}>Max redemptions (blank = unlimited)</label>
            <Input className={field} type="number" min={1} value={form.max} onChange={(e) => set({ max: e.target.value })} /></div>
          <div><label className={label}>Per person</label>
            <Input className={field} type="number" min={1} max={100} value={form.perUser} onChange={(e) => set({ perUser: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm font-semibold pt-5">
            <input type="checkbox" checked={form.newUsersOnly} onChange={(e) => set({ newUsersOnly: e.target.checked })} />
            New users only
          </label>
          <div><label className={label}>Valid from</label>
            <Input className={field} type="date" value={form.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></div>
          <div><label className={label}>Valid until</label>
            <Input className={field} type="date" value={form.validUntil} onChange={(e) => set({ validUntil: e.target.value })} /></div>
        </div>
        <div className="flex gap-2">
          <Button disabled={busy || !form.code.trim()} onClick={() => void save()}>
            {editing ? 'Save coupon' : 'Create coupon'}
          </Button>
          {editing && <Button variant="outline" onClick={() => { setEditing(null); setForm(blank); }}>Cancel edit</Button>}
        </div>
        {coupons.map((c) => (
          <div key={c.id} className="border-t border-[var(--sazon-border)] pt-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="tracking-wide">{c.code}</strong>
              <span className="text-sm text-[var(--sazon-muted)]">
                {c.duration.unit === 'lifetime' ? 'free for life' : `${c.duration.amount} ${c.duration.unit} free`} · {c.redemptionCount}
                {c.maxRedemptions ? ` / ${c.maxRedemptions}` : ''} redeemed · {c.perUserLimit} per person
                {c.newUsersOnly ? ' · new users only' : ''}
                {c.validUntil ? ` · until ${fmtBillingDate(c.validUntil)}` : ''}
                {c.active ? '' : ' · deactivated'}
              </span>
              <span className="flex-1" />
              <button className="text-sm font-bold text-[var(--sazon-burgundy)]" onClick={() => edit(c)}>Edit</button>
              <button className="text-sm font-bold text-[var(--sazon-burgundy)]" onClick={async () => {
                try {
                  if (c.active) await subscriptionService.deactivateCoupon(c.id);
                  else await subscriptionService.updateCoupon(c.id, { active: true });
                  load();
                } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update'); }
              }}>{c.active ? 'Deactivate' : 'Reactivate'}</button>
              <button className="text-sm font-bold text-[var(--sazon-burgundy)]" onClick={async () => {
                setReds(reds?.id === c.id ? null : { id: c.id, rows: await subscriptionService.couponRedemptions(c.id) });
              }}>Redemptions</button>
            </div>
            {c.description && <p className="text-xs text-[var(--sazon-faint)]">{c.description}</p>}
            {reds?.id === c.id && (reds.rows.length === 0
              ? <p className="text-sm text-[var(--sazon-muted)]">No redemptions yet.</p>
              : reds.rows.map((r) => (
                <p key={r.id} className="text-sm text-[var(--sazon-muted)]">
                  {r.user?.name || r.user?.email || 'Deleted user'} · {fmtBillingDate(r.redeemedAt)} via {r.source} · {couponGrantLabel(r)}
                </p>)))}
          </div>
        ))}
      </div>
    </section>
  );
}
