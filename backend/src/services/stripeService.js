const Stripe = require('stripe');

// Lazily initialised so missing key only throws at call time, not at import
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not configured');
  return Stripe(key);
};

// ─── Customer ────────────────────────────────────────────────────────────────

/**
 * Find an existing Stripe customer by email or create a new one.
 * We store one customer per email to avoid duplicates.
 */
const getOrCreateCustomer = async (email) => {
  const stripe = getStripe();
  const existing = await stripe.customers.list({ email, limit: 1 });
  if (existing.data.length > 0) return existing.data[0];
  return stripe.customers.create({ email });
};

// ─── Subscription intent ─────────────────────────────────────────────────────

/**
 * Create a Stripe customer + an incomplete subscription for the configured
 * monthly price.  Returns the subscription ID and the PaymentIntent client
 * secret so the frontend can render a PaymentElement and confirm the payment.
 */
const createSubscriptionIntent = async (email) => {
  const stripe = getStripe();
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) throw new Error('STRIPE_PRICE_ID is not configured');

  const customer = await getOrCreateCustomer(email);

  const subscription = await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: priceId }],
    payment_behavior: 'default_incomplete',
    payment_settings: { save_default_payment_method: 'on_subscription' },
    expand: ['latest_invoice.payment_intent', 'latest_invoice.confirmation_secret'],
  });

  const latestInvoice = subscription.latest_invoice;

  const paymentIntentClientSecret =
    latestInvoice && typeof latestInvoice !== 'string'
      ? latestInvoice.payment_intent?.client_secret
      : null;

  // Stripe's newer APIs may return the Invoice confirmation secret instead of
  // exposing latest_invoice.payment_intent.client_secret directly.
  const confirmationClientSecret =
    latestInvoice && typeof latestInvoice !== 'string'
      ? latestInvoice.confirmation_secret?.client_secret
      : null;

  const clientSecret = paymentIntentClientSecret || confirmationClientSecret;

  if (!clientSecret) {
    throw new Error(
      'Stripe did not return a payment confirmation client secret. Check STRIPE_PRICE_ID, API version compatibility, and Stripe logs for this customer.'
    );
  }

  return {
    subscriptionId: subscription.id,
    customerId: customer.id,
    clientSecret,
  };
};

// ─── Verification ─────────────────────────────────────────────────────────────

/**
 * Retrieve a subscription from Stripe and confirm it is in a payable state.
 * Accepts 'active' (first invoice paid) or 'trialing'.
 * Also accepts 'incomplete' briefly while Stripe processes the first payment.
 */
const verifySubscription = async (subscriptionId) => {
  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  const validStatuses = ['active', 'trialing', 'incomplete'];
  if (!validStatuses.includes(subscription.status)) {
    throw new Error(
      `Subscription is not active. Current status: ${subscription.status}. Please complete payment before registering.`
    );
  }

  return subscription;
};

// ─── Cancellation ─────────────────────────────────────────────────────────────

/**
 * Mark a subscription to cancel at the end of the current billing period.
 * This keeps access until the paid period expires.
 */
const cancelSubscriptionAtPeriodEnd = async (subscriptionId) => {
  const stripe = getStripe();

  return stripe.subscriptions.update(subscriptionId, {
    cancel_at_period_end: true,
  });
};

// ─── Immediate cancellation (for account deletion) ─────────────────────────

/**
 * Immediately cancel a subscription (does not wait for period end).
 * Used during account deletion to revoke access right away.
 */
const cancelSubscriptionImmediately = async (subscriptionId) => {
  const stripe = getStripe();
  try {
    return await stripe.subscriptions.cancel(subscriptionId);
  } catch (err) {
    // If subscription is already cancelled or doesn't exist, don't block deletion
    if (err.code === 'resource_missing') return null;
    throw err;
  }
};

/**
 * Delete a Stripe customer record entirely.
 * Used during account deletion to remove all payment data from Stripe.
 */
const deleteCustomer = async (customerId) => {
  const stripe = getStripe();
  try {
    return await stripe.customers.del(customerId);
  } catch (err) {
    // If customer doesn't exist, don't block deletion
    if (err.code === 'resource_missing') return null;
    throw err;
  }
};

// ─── One-time workout product checkout ───────────────────────────────────────

/**
 * Create a Stripe Checkout Session for a one-time workout program purchase.
 * The session embeds the user's MongoDB _id as client_reference_id and the
 * stripe_product_id in metadata so the webhook can unlock it automatically.
 *
 * Discount priority (mutually exclusive per Stripe API rules):
 *   1. couponId   — auto-applies a Stripe Coupon ID server-side (e.g. "freebie").
 *                   Customer sees the discount pre-applied; no code entry needed.
 *   2. promoCode  — auto-applies a Stripe Promotion Code ID (promo_...) server-side.
 *   3. (neither)  — shows the "Add promotion code" field so customers can type one.
 *
 * NOTE: Stripe forbids combining `discounts` and `allow_promotion_codes` in the
 * same session — we switch between them based on whether a discount is supplied.
 */
const createWorkoutCheckoutSession = async ({
  userId,
  userEmail,
  priceId,
  stripeProductId,
  successUrl,
  cancelUrl,
  couponId,    // optional — Stripe Coupon ID (e.g. "freebie")
  promoCode,   // optional — Stripe Promotion Code ID (promo_xxxxx)
}) => {
  const stripe = getStripe();

  const customer = await getOrCreateCustomer(userEmail);

  // Build discount params — only one of the three paths is active at a time.
  let discountParams = {};
  if (couponId) {
    discountParams = { discounts: [{ coupon: couponId }] };
  } else if (promoCode) {
    discountParams = { discounts: [{ promotion_code: promoCode }] };
  } else {
    discountParams = { allow_promotion_codes: true };
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer: customer.id,
    client_reference_id: String(userId),
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: {
      stripe_product_id: stripeProductId,
      stripe_price_id: priceId,
      user_id: String(userId),
    },
    ...discountParams,
  });

  return session;
};

// ─── Webhook signature ────────────────────────────────────────────────────────

/**
 * Verify that a webhook payload was genuinely sent by Stripe using the
 * STRIPE_WEBHOOK_SECRET signing secret from the Stripe dashboard.
 */
const constructWebhookEvent = (rawBody, signature) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
  return getStripe().webhooks.constructEvent(rawBody, signature, secret);
};

/**
 * Retrieve the current state of a Stripe subscription by ID. Returns null
 * if Stripe can't find it (e.g. the sub was deleted on the Stripe side).
 * Used to re-verify when our local currentPeriodEnd looks stale.
 */
const retrieveSubscription = async (subscriptionId) => {
  try {
    return await getStripe().subscriptions.retrieve(subscriptionId);
  } catch (err) {
    if (err?.code === 'resource_missing') return null;
    throw err;
  }
};

module.exports = {
  getOrCreateCustomer,
  createSubscriptionIntent,
  verifySubscription,
  retrieveSubscription,
  cancelSubscriptionAtPeriodEnd,
  cancelSubscriptionImmediately,
  deleteCustomer,
  constructWebhookEvent,
  createWorkoutCheckoutSession,
};
