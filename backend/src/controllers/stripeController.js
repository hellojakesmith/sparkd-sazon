const stripeService = require('../services/stripeService');
const appleIAPService = require('../services/appleIAPService');
const Subscription = require('../models/Subscription');
const User = require('../models/User');
const UserProduct = require('../models/UserProduct');
const Order = require('../models/Order');
const mixpanel = require('../config/mixpanel');

// @desc    Create a Stripe customer + incomplete subscription and return the
//          PaymentIntent client secret so the frontend can render the card form.
// @route   POST /api/v1/stripe/create-subscription-intent
// @access  Public (called before account exists)
const createSubscriptionIntent = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'A valid email is required' });
    }

    const { subscriptionId, customerId, clientSecret } =
      await stripeService.createSubscriptionIntent(email);

    res.status(200).json({
      success: true,
      data: { subscriptionId, customerId, clientSecret },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a Stripe Checkout Session for a one-time workout program purchase.
// @route   POST /api/v1/stripe/workout-checkout
// @access  Private
//
// Optional body fields for discounts (mutually exclusive — Stripe rejects both at once):
//   coupon_id  — Stripe Coupon ID to auto-apply (e.g. "freebie")
//   promo_code — Stripe Promotion Code ID (promo_xxxxx) to auto-apply
// If neither is provided the checkout shows an "Add promotion code" input.
const createWorkoutCheckout = async (req, res, next) => {
  try {
    const { price_id, stripe_product_id, coupon_id, promo_code } = req.body;

    if (!price_id || !stripe_product_id) {
      return res.status(400).json({ success: false, message: 'price_id and stripe_product_id are required' });
    }

    const appScheme = process.env.APP_SCHEME || 'getsparkd';
    const successUrl = `${appScheme}://workout-purchase-success?product=${encodeURIComponent(stripe_product_id)}`;
    const cancelUrl  = `${appScheme}://workout-purchase-cancel`;

    const session = await stripeService.createWorkoutCheckoutSession({
      userId: req.user.id,
      userEmail: req.user.email,
      priceId: price_id,
      stripeProductId: stripe_product_id,
      successUrl,
      cancelUrl,
      couponId:  coupon_id  || null,
      promoCode: promo_code || null,
    });

    res.status(200).json({ success: true, data: { url: session.url, session_id: session.id } });
  } catch (error) {
    next(error);
  }
};

// @desc    Handle Stripe webhook events to keep subscription status in sync.
// @route   POST /api/v1/stripe/webhook
// @access  Public (verified by Stripe signature)
const handleWebhook = async (req, res) => {
  let event;
  try {
    event = stripeService.constructWebhookEvent(
      req.rawBody,
      req.headers['stripe-signature']
    );
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err.message);
    return res.status(400).json({ success: false, message: `Webhook error: ${err.message}` });
  }

  try {
    const { type, data } = event;
    const obj = data.object;

    console.log(`Stripe webhook received: ${type}`);

    switch (type) {
      // One-time workout product purchase completed
      case 'checkout.session.completed': {
        const stripeProductId = obj.metadata?.stripe_product_id;
        const stripePriceId   = obj.metadata?.stripe_price_id;
        const userId = obj.client_reference_id || obj.metadata?.user_id;

        if (stripeProductId && userId) {
          // 1. Denormalized fast-access on User (for auth middleware speed)
          await User.findByIdAndUpdate(userId, {
            $addToSet: { purchased_workout_products: stripeProductId },
          });

          // 2. Full purchase record in UserProduct
          await UserProduct.findOneAndUpdate(
            { user_id: userId, stripe_product_id: stripeProductId },
            {
              user_id:               userId,
              stripe_product_id:     stripeProductId,
              stripe_price_id:       stripePriceId || obj.metadata?.price_id,
              stripe_session_id:     obj.id,
              stripe_payment_intent: obj.payment_intent,
              purchase_type:         'one_time',
              purchased_at:          new Date(),
              is_active:             true,
            },
            { upsert: true, new: true }
          );

          console.log(`Unlocked product ${stripeProductId} for user ${userId}`);

          // Create Order record for one-time purchase
          const product = await (require('../models/Product')).findOne({ stripe_product_id: stripeProductId }).lean();
          const amount  = obj.amount_total ? obj.amount_total / 100 : 0;
          await Order.create({
            user_id:               userId,
            type:                  'one_time',
            status:                'completed',
            items:                 [{
              stripe_product_id:   stripeProductId,
              stripe_price_id:     obj.metadata?.stripe_price_id,
              name:                product?.name || stripeProductId,
              amount,
              quantity:            1,
            }],
            subtotal:              amount,
            total:                 amount,
            currency:              obj.currency || 'usd',
            stripe_customer_id:    obj.customer,
            stripe_session_id:     obj.id,
            stripe_payment_intent: obj.payment_intent,
            billing_email:         obj.customer_details?.email || obj.customer_email,
            completed_at:          new Date(),
          });

          const buyer = await User.findById(userId).lean();
          mixpanel.track(buyer, 'workout_purchased', {
            stripe_product_id: stripeProductId,
            productName: product?.name,
            amount,
            currency: obj.currency || 'usd',
          });
        }
        break;
      }

      // Subscription status changed (renewal, reactivation, trial end, etc.)
      case 'customer.subscription.updated': {
        const sub = await Subscription.findOneAndUpdate(
          { stripeSubscriptionId: obj.id },
          {
            status:                 obj.status,
            currentPeriodStart:     new Date(obj.current_period_start * 1000),
            currentPeriodEnd:       new Date(obj.current_period_end   * 1000),
            willCancelAtPeriodEnd:  !!obj.cancel_at_period_end,
            lastSyncedAt:           new Date(),
          },
          { new: true }
        );
        // Mirror status on the User document for fast middleware access
        if (sub) {
          await User.findByIdAndUpdate(sub.userId, {
            'subscription.status':           obj.status,
            'subscription.currentPeriodEnd': new Date(obj.current_period_end * 1000),
          });
        }
        break;
      }

      // Subscription cancelled (immediately or at period end)
      case 'customer.subscription.deleted': {
        const sub = await Subscription.findOneAndUpdate(
          { stripeSubscriptionId: obj.id },
          { status: 'canceled' },
          { new: true }
        );
        if (sub) {
          // Mirror cancellation on User
          await User.findByIdAndUpdate(sub.userId, {
            'subscription.status': 'canceled',
          });
          // Deactivate the app-access UserProduct record
          const appProductId = process.env.STRIPE_APP_PRODUCT_ID;
          if (appProductId) {
            await UserProduct.findOneAndUpdate(
              { user_id: sub.userId, stripe_product_id: appProductId },
              { is_active: false, revoked_at: new Date(), revoke_reason: 'subscription_canceled' }
            );
          }
          const cancelledUser = await User.findById(sub.userId).lean();
          mixpanel.track(cancelledUser, 'subscription_cancelled', {
            provider: 'stripe',
            stripeSubscriptionId: obj.id,
          });
        }
        break;
      }

      // Invoice paid — keep subscription active and create renewal order
      case 'invoice.payment_succeeded': {
        if (obj.subscription) {
          // Stripe includes the period on each invoice line item. Use it so
          // currentPeriodEnd is refreshed on every successful payment, even
          // if customer.subscription.updated arrives late (or not at all).
          const line        = obj.lines?.data?.[0];
          const periodStart = line?.period?.start ? new Date(line.period.start * 1000) : null;
          const periodEnd   = line?.period?.end   ? new Date(line.period.end   * 1000) : null;

          const update = {
            status:            'active',
            lastPaymentDate:   new Date(),
            lastPaymentAmount: obj.amount_paid / 100,
            lastSyncedAt:      new Date(),
          };
          if (periodStart) update.currentPeriodStart = periodStart;
          if (periodEnd)   update.currentPeriodEnd   = periodEnd;

          const sub = await Subscription.findOneAndUpdate(
            { stripeSubscriptionId: obj.subscription },
            update,
            { new: true }
          );

          // Mirror active status on User (handles recovery from past_due too)
          if (sub) {
            const userUpdate = { 'subscription.status': 'active' };
            if (periodEnd) userUpdate['subscription.currentPeriodEnd'] = periodEnd;
            await User.findByIdAndUpdate(sub.userId, userUpdate);
          }

          // Create renewal Order — skip subscription_create (authService handles that at registration)
          if (obj.billing_reason !== 'subscription_create' && sub) {
            const amount = obj.amount_paid ? obj.amount_paid / 100 : 0;
            await Order.create({
              user_id:                sub.userId,
              type:                   'subscription_renewal',
              status:                 'completed',
              items:                  [{ name: 'Nutra Vida — Monthly Renewal', stripe_price_id: obj.lines?.data?.[0]?.price?.id, amount }],
              subtotal:               amount,
              total:                  amount,
              currency:               obj.currency || 'usd',
              stripe_customer_id:     obj.customer,
              stripe_subscription_id: obj.subscription,
              stripe_invoice_id:      obj.id,
              stripe_payment_intent:  obj.payment_intent,
              billing_email:          obj.customer_email,
              completed_at:           new Date(),
            });
            const renewedUser = await User.findById(sub.userId).lean();
            mixpanel.track(renewedUser, 'subscription_renewed', {
              provider: 'stripe',
              amount,
              currency: obj.currency || 'usd',
            });
          } else if (obj.billing_reason === 'subscription_create' && sub) {
            const amount = obj.amount_paid ? obj.amount_paid / 100 : 0;
            const newUser = await User.findById(sub.userId).lean();
            mixpanel.track(newUser, 'subscription_purchased', {
              provider: 'stripe',
              amount,
              currency: obj.currency || 'usd',
            });
          }
        }
        break;
      }

      // Payment failed — mark subscription past_due on both collections
      case 'invoice.payment_failed': {
        if (obj.subscription) {
          const sub = await Subscription.findOneAndUpdate(
            { stripeSubscriptionId: obj.subscription },
            { status: 'past_due' },
            { new: true }
          );
          if (sub) {
            await User.findByIdAndUpdate(sub.userId, {
              'subscription.status': 'past_due',
            });
          }
        }
        break;
      }

      // Refund issued — mark the order refunded and revoke product access
      case 'charge.refunded': {
        const paymentIntentId = obj.payment_intent;
        if (!paymentIntentId) break;

        const order = await Order.findOneAndUpdate(
          { stripe_payment_intent: paymentIntentId },
          { status: 'refunded' },
          { new: true }
        );
        if (!order) break;

        if (order.type === 'one_time') {
          // Revoke each workout product included in this order
          for (const item of order.items) {
            if (!item.stripe_product_id) continue;
            await UserProduct.findOneAndUpdate(
              { user_id: order.user_id, stripe_product_id: item.stripe_product_id },
              { is_active: false, revoked_at: new Date(), revoke_reason: 'refunded' }
            );
            await User.findByIdAndUpdate(order.user_id, {
              $pull: { purchased_workout_products: item.stripe_product_id },
            });
          }
          console.log(`Revoked workout access for user ${order.user_id} — refund on ${paymentIntentId}`);
        }

        if (order.type === 'subscription') {
          // Stripe will cancel the subscription and fire customer.subscription.deleted,
          // which handles revoking app access. Log for visibility.
          console.log(`Subscription refunded for user ${order.user_id} — awaiting subscription.deleted`);
        }
        break;
      }

      default:
        break;
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.error('Stripe webhook processing error:', error);
    // Always return 200 so Stripe does not retry endlessly
    res.status(200).json({ received: true, error: 'Processing error' });
  }
};

// @desc    Cancel the current user's subscription at period end.
// @route   POST /api/v1/stripe/cancel-subscription
// @access  Private
const cancelSubscription = async (req, res, next) => {
  try {
    const subscriptionId = req.user?.subscription?.stripeSubscriptionId;

    if (!subscriptionId) {
      return res.status(400).json({
        success: false,
        message: 'No Stripe subscription found for this account',
      });
    }

    const updatedSubscription = await stripeService.cancelSubscriptionAtPeriodEnd(subscriptionId);

    const nextPeriodEnd = updatedSubscription.current_period_end
      ? new Date(updatedSubscription.current_period_end * 1000)
      : req.user.subscription.currentPeriodEnd;

    req.user.subscription.status = updatedSubscription.status;
    req.user.subscription.currentPeriodEnd = nextPeriodEnd;
    await req.user.save();

    await Subscription.findOneAndUpdate(
      { stripeSubscriptionId: subscriptionId },
      {
        status: updatedSubscription.status,
        currentPeriodEnd: nextPeriodEnd,
      }
    );

    res.status(200).json({
      success: true,
      message: 'Your subscription will cancel at the end of the current billing period',
      data: {
        status: updatedSubscription.status,
        cancelAtPeriodEnd: !!updatedSubscription.cancel_at_period_end,
        currentPeriodEnd: nextPeriodEnd,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Apple IAP receipt and unlock a workout product
// @route   POST /api/v1/stripe/iap-unlock-workout
// @access  Private
const iapUnlockWorkout = async (req, res, next) => {
  try {
    const { receipt, jwsRepresentation, apple_product_id, stripe_product_id } = req.body;
    console.log('[stripeController] iap-unlock-workout called', {
      userId: req.user?._id?.toString(),
      apple_product_id,
      stripe_product_id,
      hasReceipt: !!receipt,
      hasJws: !!jwsRepresentation,
    });

    if (!receipt && !jwsRepresentation) {
      console.error('[stripeController] iap-unlock-workout: missing receipt and jwsRepresentation');
      return res.status(400).json({ success: false, message: 'Apple receipt or jwsRepresentation is required' });
    }
    if (!stripe_product_id) {
      console.error('[stripeController] iap-unlock-workout: missing stripe_product_id');
      return res.status(400).json({ success: false, message: 'stripe_product_id is required' });
    }

    // Validate with Apple (prefers JWS for StoreKit 2 / iOS 15+)
    const validation = await appleIAPService.validatePurchase({ receipt, jwsRepresentation });
    if (!validation.isValid) {
      console.error('[stripeController] iap-unlock-workout: purchase invalid');
      return res.status(402).json({ success: false, message: 'Purchase could not be verified with Apple' });
    }
    console.log('[stripeController] iap-unlock-workout: purchase validated, unlocking product');

    const userId = req.user._id;

    // Unlock the product (same logic as webhook checkout.session.completed)
    await User.findByIdAndUpdate(userId, {
      $addToSet: { purchased_workout_products: stripe_product_id },
    });

    await UserProduct.findOneAndUpdate(
      { user_id: userId, stripe_product_id },
      {
        user_id: userId,
        stripe_product_id,
        purchase_type: 'one_time',
        purchased_at: new Date(),
        is_active: true,
      },
      { upsert: true, new: true }
    );

    await Order.create({
      user_id: userId,
      type: 'one_time',
      status: 'completed',
      items: [{ stripe_product_id, name: apple_product_id || 'iOS Workout Purchase', amount: 0, quantity: 1 }],
      subtotal: 0,
      total: 0,
      billing_email: req.user.email,
      completed_at: new Date(),
    });

    console.log('[stripeController] iap-unlock-workout: success');
    res.status(200).json({
      success: true,
      message: 'Workout unlocked successfully',
    });
  } catch (error) {
    console.error('[stripeController] iap-unlock-workout failed:', error.message);
    next(error);
  }
};

module.exports = { createSubscriptionIntent, handleWebhook, cancelSubscription, createWorkoutCheckout, iapUnlockWorkout };
