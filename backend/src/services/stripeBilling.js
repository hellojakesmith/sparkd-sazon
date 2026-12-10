/**
 * Stripe subscriptions for the mobile web app: $5/month or $50/year.
 * Checkout (hosted, no card data here), Billing Portal, and signed
 * webhooks as the entitlement source of truth. No trial, no coupons,
 * no shop/orders, no hardcoded keys or Price IDs — all from env.
 * Test mode is just test keys + test Price IDs (see README).
 */
const Stripe = require('stripe');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const StripeWebhookEvent = require('../models/StripeWebhookEvent');

const PLANS = {
  monthly: { label: 'Monthly', period: '/month', intended: '$5', env: 'STRIPE_PRICE_MONTHLY' },
  yearly: { label: 'Yearly', period: '/year', intended: '$50', env: 'STRIPE_PRICE_YEARLY' },
};
const configured = () => Boolean(process.env.STRIPE_SECRET_KEY
  && process.env.STRIPE_PRICE_MONTHLY && process.env.STRIPE_PRICE_YEARLY);
let client;
function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    const e = new Error('Stripe is not configured on this server.'); e.statusCode = 503; throw e;
  }
  client = client || new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}
const webUrl = () => (process.env.PUBLIC_WEB_URL || 'http://localhost:5173').replace(/\/$/, '');
// Active only. Cancel-at-period-end stays active until the period ends;
// past_due/unpaid/canceled/expired have no access.
const isActive = (sub) => Boolean(sub && sub.status === 'active'
  && (!sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date()));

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
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null, plans };
}

async function status(userId) {
  const sub = await Subscription.findOne({ userId, provider: 'stripe' }).sort({ updatedAt: -1 }).lean();
  return { hasSubscription: Boolean(sub), status: sub?.status || 'none', isActive: isActive(sub),
    provider: sub ? 'stripe' : null, plan: sub?.plan || null,
    currentPeriodEnd: sub?.currentPeriodEnd || null,
    willCancelAtPeriodEnd: Boolean(sub?.willCancelAtPeriodEnd) };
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
  if (!PLANS[plan]) { const e = new Error('plan must be monthly or yearly'); e.statusCode = 400; throw e; }
  if (!configured()) { const e = new Error('Stripe is not configured on this server.'); e.statusCode = 503; throw e; }
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: await customerFor(user),
    client_reference_id: String(user._id),
    line_items: [{ price: process.env[PLANS[plan].env], quantity: 1 }],
    allow_promotion_codes: false,
    metadata: { userId: String(user._id), plan },
    subscription_data: { metadata: { userId: String(user._id), plan } },
    success_url: `${webUrl()}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${webUrl()}/resubscribe?canceled=1`,
  });
  return { url: session.url };
}

async function portal(user) {
  if (!user.stripeCustomerId) { const e = new Error('No Stripe customer for this account yet.'); e.statusCode = 400; throw e; }
  const session = await stripe().billingPortal.sessions.create(
    { customer: user.stripeCustomerId, return_url: `${webUrl()}/settings` });
  return { url: session.url };
}

async function syncSubscription(obj, fallbackUserId) {
  if (!obj?.id) return;
  const user = (obj.metadata?.userId && await User.findById(obj.metadata.userId).catch(() => null))
    || (fallbackUserId && await User.findById(fallbackUserId).catch(() => null))
    || await User.findOne({ stripeCustomerId: obj.customer });
  if (!user) return;
  const priceId = obj.items?.data?.[0]?.price?.id || null;
  const plan = obj.metadata?.plan
    || (priceId === process.env.STRIPE_PRICE_MONTHLY ? 'monthly'
      : priceId === process.env.STRIPE_PRICE_YEARLY ? 'yearly' : null);
  const item = obj.items?.data?.[0] || {};
  const periodStart = obj.current_period_start || item.current_period_start;
  const periodEnd = obj.current_period_end || item.current_period_end;
  const fields = {
    userId: user._id, tenantId: user.tenantId, provider: 'stripe',
    stripeCustomerId: obj.customer, stripeSubscriptionId: obj.id, stripePriceId: priceId,
    plan, status: obj.status,
    currentPeriodStart: periodStart ? new Date(periodStart * 1000) : null,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
    willCancelAtPeriodEnd: Boolean(obj.cancel_at_period_end), lastSyncedAt: new Date(),
  };
  await Subscription.findOneAndUpdate({ stripeSubscriptionId: obj.id }, fields, { upsert: true, new: true });
  await User.findByIdAndUpdate(user._id, { stripeCustomerId: obj.customer,
    'subscription.status': obj.status, 'subscription.currentPeriodEnd': fields.currentPeriodEnd });
}

async function handleEvent(event) {
  const obj = event.data.object;
  if (event.type === 'checkout.session.completed' && obj.subscription) {
    const sub = typeof obj.subscription === 'string'
      ? await stripe().subscriptions.retrieve(obj.subscription) : obj.subscription;
    await syncSubscription(sub, obj.client_reference_id || obj.metadata?.userId);
  } else if (event.type.startsWith('customer.subscription.')) {
    await syncSubscription(obj);
  } else if (['invoice.paid', 'invoice.payment_failed'].includes(event.type)) {
    const id = obj.subscription || obj.parent?.subscription_details?.subscription;
    if (id) await syncSubscription(await stripe().subscriptions.retrieve(id));
  }
}

async function webhook(req) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    const e = new Error('STRIPE_WEBHOOK_SECRET is not configured.'); e.statusCode = 503; throw e;
  }
  let event;
  try {
    event = stripe().webhooks.constructEvent(req.rawBody, req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    const e = new Error('Invalid Stripe signature.'); e.statusCode = 400; throw e;
  }
  try { await StripeWebhookEvent.create({ eventId: event.id, type: event.type }); }
  catch (err) { if (err.code === 11000) return { received: true, duplicate: true }; throw err; }
  try { await handleEvent(event); }
  catch (err) { await StripeWebhookEvent.deleteOne({ eventId: event.id }); throw err; }
  return { received: true };
}

module.exports = { config, status, checkout, portal, webhook, isActive, configured, syncSubscription };
