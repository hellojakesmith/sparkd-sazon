/**
 * Stripe subscriptions for the mobile web app: $5/month or $50/year, with a
 * 7-day free trial for NEW subscribers (both plans, card required up front,
 * auto-renews unless canceled; once per user — any prior subscription or
 * trial means no trial on resubscribe). Free coupon time is OUR database
 * (services/couponService), never a Stripe promotion code, and never burns
 * the trial.
 *
 * Checkout (hosted, no card data here), Billing Portal, signed webhooks as
 * the source of truth, plus an own-user resync for missed webhooks. No
 * hardcoded keys or Price IDs — all from env. Access is decided ONLY by
 * services/entitlement (active/trialing with a future period end, or a
 * coupon grant; past_due has no access).
 *
 * The Stripe client is injectable (setStripeClient) so invoice/checkout/
 * resync paths are testable with a mock — tests never call Stripe.
 */
const Stripe = require('stripe');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const StripeWebhookEvent = require('../models/StripeWebhookEvent');
const { getEntitlement, isStripeEntitled } = require('./entitlement');

const PLANS = {
  monthly: { label: 'Monthly', period: '/month', intended: '$5', env: 'STRIPE_PRICE_MONTHLY' },
  yearly: { label: 'Yearly', period: '/year', intended: '$50', env: 'STRIPE_PRICE_YEARLY' },
};
const TRIAL_DAYS = 7;
const err = (msg, statusCode) => { const e = new Error(msg); e.statusCode = statusCode; return e; };
const configured = () => Boolean(process.env.STRIPE_SECRET_KEY
  && process.env.STRIPE_PRICE_MONTHLY && process.env.STRIPE_PRICE_YEARLY);
let client = null;
let injected = null;
/** Test DI: pass a mock client, or null to restore the real one. */
function setStripeClient(mock) { injected = mock || null; }
function stripe() {
  if (injected) return injected;
  if (!process.env.STRIPE_SECRET_KEY) throw err('Stripe is not configured on this server.', 503);
  client = client || new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}
const webUrl = () => (process.env.PUBLIC_WEB_URL || 'http://localhost:5173').replace(/\/$/, '');
// Back-compat name; the decision itself lives in services/entitlement.
const isActive = (sub) => isStripeEntitled(sub);

async function config() {
  const plans = [];
  for (const [id, p] of Object.entries(PLANS)) {
    let price = null;
    if (configured()) {
      try {
        const obj = await stripe().prices.retrieve(process.env[p.env]);
        if (obj.active && obj.unit_amount != null) {
          price = new Intl.NumberFormat('en-US', { style: 'currency', currency: obj.currency })
            .format(obj.unit_amount / 100);
        }
      } catch { /* unavailable below */ }
    }
    plans.push({ id, label: p.label, period: p.period, intended: p.intended, price });
  }
  return { configured: configured() && plans.every((p) => p.price),
    testMode: String(process.env.STRIPE_SECRET_KEY || '').startsWith('sk_test_'),
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null, trialDays: TRIAL_DAYS, plans };
}

/** Once per user: trialUsed (webhook-stamped) or ANY prior Stripe
 *  subscription record disqualifies. Coupon grants do not. */
const trialEligible = (user, subscriptions) => !user?.trialUsed && subscriptions.length === 0;

async function status(userOrId) {
  const user = userOrId?._id ? userOrId : await User.findById(userOrId).lean();
  const ent = await getEntitlement(user || userOrId);
  const sub = ent.subscription;
  return {
    hasSubscription: Boolean(sub),
    status: sub?.status || 'none',
    // Real billing access (Stripe or coupon), not the dev/coach bypass —
    // the guard only runs when the paywall is on and bypasses coach itself.
    isActive: ent.billingActive,
    source: ent.stripeActive ? 'stripe' : ent.coupon ? 'coupon' : null,
    provider: sub ? 'stripe' : null, plan: sub?.plan || null,
    currentPeriodEnd: sub?.currentPeriodEnd || null,
    willCancelAtPeriodEnd: Boolean(sub?.willCancelAtPeriodEnd),
    trialEnd: sub?.trialEnd || null,
    trialUsed: Boolean(user?.trialUsed),
    trialEligible: trialEligible(user, ent.subscriptions),
    trialDays: TRIAL_DAYS,
    coupon: ent.coupon ? { code: ent.coupon.code, freeUntil: ent.coupon.freeUntil, lifetime: Boolean(ent.coupon.lifetime) } : null,
    hasStripeCustomer: Boolean(user?.stripeCustomerId),
  };
}

async function customerFor(user) {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await stripe().customers.create(
    { email: user.email, name: [user.firstName, user.lastName].filter(Boolean).join(' ') || undefined,
      metadata: { userId: String(user._id) } },
    { idempotencyKey: `sazon-customer-${user._id}` });
  await User.findByIdAndUpdate(user._id, { stripeCustomerId: customer.id });
  return customer.id;
}

async function checkout(user, plan) {
  if (!PLANS[plan]) throw err('plan must be monthly or yearly', 400);
  if (!configured()) throw err('Stripe is not configured on this server.', 503);
  const ent = await getEntitlement(user);
  if (ent.coupon?.lifetime) {
    throw err('You have free access for life — there is nothing to subscribe to.', 409);
  }
  if (ent.stripeActive) {
    throw err('You already have an active subscription — manage it in the Billing Portal instead of subscribing twice.', 409);
  }
  const trial = trialEligible(user, ent.subscriptions);
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: await customerFor(user),
    client_reference_id: String(user._id),
    line_items: [{ price: process.env[PLANS[plan].env], quantity: 1 }],
    allow_promotion_codes: false, // coupons are ours, in-app
    payment_method_collection: 'always', // card required, trial included
    metadata: { userId: String(user._id), plan },
    subscription_data: {
      metadata: { userId: String(user._id), plan },
      ...(trial ? { trial_period_days: TRIAL_DAYS } : {}),
    },
    success_url: `${webUrl()}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${webUrl()}/resubscribe?canceled=1`,
  });
  return { url: session.url, trialDays: trial ? TRIAL_DAYS : 0 };
}

async function portal(user) {
  if (!user.stripeCustomerId) throw err('No Stripe customer for this account yet.', 400);
  const session = await stripe().billingPortal.sessions.create(
    { customer: user.stripeCustomerId, return_url: `${webUrl()}/settings` });
  return { url: session.url };
}

const ts = (v) => (v ? new Date(v * 1000) : null);

/**
 * Apply one Stripe subscription object. Returns {applied|ignored|unknownUser}.
 * Ordering: an event strictly older than the last applied to this sub is
 * ignored (equal timestamps apply — Stripe `created` is second-granular).
 * `force` (resync: authoritative current state) always applies and never
 * regresses lastEventCreated. Unknown user is reported, never swallowed.
 */
async function syncSubscription(obj, fallbackUserId, { event = null, force = false } = {}) {
  if (!obj?.id) return { ignored: 'no subscription id' };
  const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
  const user = (obj.metadata?.userId && await User.findById(obj.metadata.userId).catch(() => null))
    || (fallbackUserId && await User.findById(fallbackUserId).catch(() => null))
    || (customerId && await User.findOne({ stripeCustomerId: customerId }));
  if (!user) return { unknownUser: true, stripeSubscriptionId: obj.id };

  const existing = await Subscription.findOne({ stripeSubscriptionId: obj.id }).lean();
  const eventCreated = event?.created ? ts(event.created) : null;
  if (!force && eventCreated && existing?.lastEventCreated
      && eventCreated < new Date(existing.lastEventCreated)) {
    return { ignored: 'out-of-order event', stripeSubscriptionId: obj.id };
  }

  const item = obj.items?.data?.[0] || {};
  const price = item.price || {};
  // Price FIRST (a portal plan switch changes the price, not our old
  // metadata), then the price's own interval, metadata only as a last resort.
  const plan = (price.id && price.id === process.env.STRIPE_PRICE_MONTHLY ? 'monthly'
    : price.id && price.id === process.env.STRIPE_PRICE_YEARLY ? 'yearly'
      : price.recurring?.interval === 'month' ? 'monthly'
        : price.recurring?.interval === 'year' ? 'yearly'
          : ['monthly', 'yearly'].includes(obj.metadata?.plan) ? obj.metadata.plan : null);
  const fields = {
    userId: user._id, tenantId: user.tenantId, provider: 'stripe',
    stripeCustomerId: customerId, stripeSubscriptionId: obj.id, stripePriceId: price.id || null,
    plan, status: obj.status,
    currentPeriodStart: ts(obj.current_period_start || item.current_period_start),
    currentPeriodEnd: ts(obj.current_period_end || item.current_period_end),
    willCancelAtPeriodEnd: Boolean(obj.cancel_at_period_end),
    canceledAt: ts(obj.canceled_at), cancelAt: ts(obj.cancel_at), endedAt: ts(obj.ended_at),
    trialStart: ts(obj.trial_start), trialEnd: ts(obj.trial_end),
    amount: price.unit_amount ?? null, currency: price.currency || null,
    interval: price.recurring?.interval || null, intervalCount: price.recurring?.interval_count ?? null,
    lastSyncedAt: new Date(),
    ...(eventCreated && (!existing?.lastEventCreated || eventCreated >= new Date(existing.lastEventCreated))
      ? { lastEventCreated: eventCreated, lastEventId: event.id, lastEventType: event.type } : {}),
  };
  await Subscription.findOneAndUpdate({ stripeSubscriptionId: obj.id }, fields,
    { upsert: true, new: true, runValidators: true });
  // Customer id + trial stamp only. users.subscription is deprecated:
  // nothing reads or writes it; Subscription + CouponRedemption are truth.
  const trialed = obj.status === 'trialing' || obj.trial_start || obj.trial_end;
  await User.findByIdAndUpdate(user._id, {
    ...(customerId ? { stripeCustomerId: customerId } : {}),
    ...(trialed && !user.trialUsed ? { trialUsed: true, trialUsedAt: ts(obj.trial_start) || new Date() } : {}),
  });
  return { applied: true, stripeSubscriptionId: obj.id };
}

async function handleCustomerDeleted(obj, event) {
  const customerId = obj.id;
  const eventCreated = event?.created ? ts(event.created) : new Date();
  const subs = await Subscription.find({ stripeCustomerId: customerId }).lean();
  for (const sub of subs) {
    if (sub.lastEventCreated && eventCreated < new Date(sub.lastEventCreated)) continue;
    await Subscription.findByIdAndUpdate(sub._id, {
      status: 'canceled', endedAt: sub.endedAt || eventCreated, canceledAt: sub.canceledAt || eventCreated,
      willCancelAtPeriodEnd: false, lastSyncedAt: new Date(),
      lastEventCreated: eventCreated, lastEventId: event?.id, lastEventType: event?.type,
    });
  }
  // Detach the dead customer so a future checkout mints a fresh one.
  // trialUsed and subscription history stay — no second trial via deletion.
  await User.updateMany({ stripeCustomerId: customerId }, { $unset: { stripeCustomerId: '' } });
  return { applied: true };
}

async function handleEvent(event) {
  const obj = event.data.object;
  let result = { ignored: 'unhandled type' };
  if (event.type === 'checkout.session.completed' && obj.subscription) {
    const sub = typeof obj.subscription === 'string'
      ? await stripe().subscriptions.retrieve(obj.subscription) : obj.subscription;
    result = await syncSubscription(sub, obj.client_reference_id || obj.metadata?.userId, { event });
  } else if (event.type === 'customer.subscription.trial_will_end') {
    result = await syncSubscription(obj, null, { event });
    console.info(`[billing] trial_will_end sub=${obj.id} trialEnd=${ts(obj.trial_end)?.toISOString() || 'unknown'}`);
  } else if (event.type.startsWith('customer.subscription.')) {
    result = await syncSubscription(obj, null, { event });
  } else if (['invoice.paid', 'invoice.payment_failed'].includes(event.type)) {
    const id = (typeof obj.subscription === 'string' ? obj.subscription : obj.subscription?.id)
      || obj.parent?.subscription_details?.subscription;
    // Re-read the subscription: trial->active, or payment failure -> past_due
    // (which entitlement treats as no access) comes from Stripe, not a guess.
    if (id) result = await syncSubscription(await stripe().subscriptions.retrieve(id), null, { event });
    else result = { ignored: 'invoice without subscription' };
  } else if (event.type === 'customer.deleted') {
    result = await handleCustomerDeleted(obj, event);
  }
  if (result.unknownUser) {
    // Fail the delivery so Stripe retries (the user/customer link may land
    // moments later) instead of marking it processed and losing it forever.
    throw err(`Stripe event ${event.id} (${event.type}) has no known user yet; retry.`, 503);
  }
  return result;
}

/** Claim an event: fresh insert, or reclaim failed/stale-processing. Only a
 *  processed event (or one actively processing; legacy no-status rows count as processed) is a duplicate. */
async function claimEvent(event) {
  try {
    await StripeWebhookEvent.create({ eventId: event.id, type: event.type, status: 'processing' });
    return true;
  } catch (e) { if (e.code !== 11000) throw e; }
  const stale = new Date(Date.now() - 5 * 60 * 1000);
  const reclaimed = await StripeWebhookEvent.findOneAndUpdate(
    { eventId: event.id, $or: [{ status: 'failed' }, { status: 'processing', updatedAt: { $lt: stale } }] },
    { $set: { status: 'processing', type: event.type }, $inc: { attempts: 1 } }, { new: true });
  return Boolean(reclaimed);
}

async function webhook(req) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw err('STRIPE_WEBHOOK_SECRET is not configured.', 503);
  let event;
  try {
    event = stripe().webhooks.constructEvent(req.rawBody, req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET);
  } catch { throw err('Invalid Stripe signature.', 400); }
  if (!(await claimEvent(event))) return { received: true, duplicate: true };
  try {
    const result = await handleEvent(event);
    await StripeWebhookEvent.findOneAndUpdate({ eventId: event.id },
      { status: 'processed', processedAt: new Date(), lastError: null });
    return { received: true, ...(result.ignored ? { ignored: result.ignored } : {}) };
  } catch (e) {
    await StripeWebhookEvent.findOneAndUpdate({ eventId: event.id },
      { status: 'failed', lastError: String(e.message || e).slice(0, 500) });
    throw e;
  }
}

/** Own-user resync after a missed webhook: re-read this customer's
 *  subscriptions from Stripe and apply them as current truth. */
async function resync(user) {
  if (!user.stripeCustomerId) return status(user);
  const list = await stripe().subscriptions.list(
    { customer: user.stripeCustomerId, status: 'all', limit: 100 });
  for (const sub of list.data || []) await syncSubscription(sub, user._id, { force: true });
  return status(await User.findById(user._id).lean() || user);
}

module.exports = {
  config, status, checkout, portal, webhook, resync, isActive, configured,
  syncSubscription, handleEvent, setStripeClient, trialEligible, TRIAL_DAYS,
};
