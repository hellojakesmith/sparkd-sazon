const Subscription = require('../models/Subscription');
const User = require('../models/User');
const Order = require('../models/Order');
const appleIAPService = require('../services/appleIAPService');
const authService = require('../services/authService');
const stripeService = require('../services/stripeService');
const mixpanel = require('../config/mixpanel');
const Sentry = require('../config/sentry');

/**
 * If a Stripe subscription's currentPeriodEnd is in the past, pull fresh
 * data from the Stripe API and update our local record. This protects
 * against missed webhooks — users shouldn't get kicked to /resubscribe
 * just because a webhook was dropped.
 *
 * Safe no-op for Apple subscriptions (we can't query Apple without a
 * receipt and the App Store Server Notifications v2 webhooks are the
 * source of truth there).
 */
const reverifyIfStale = async (subscription) => {
  if (!subscription) return subscription;
  if (subscription.provider !== 'stripe' || !subscription.stripeSubscriptionId) {
    return subscription;
  }
  const now = new Date();
  const end = subscription.currentPeriodEnd;
  if (end && end > now) return subscription; // still valid

  try {
    const fresh = await stripeService.retrieveSubscription(subscription.stripeSubscriptionId);
    if (!fresh) return subscription;

    subscription.status = fresh.status;
    if (fresh.current_period_start) {
      subscription.currentPeriodStart = new Date(fresh.current_period_start * 1000);
    }
    if (fresh.current_period_end) {
      subscription.currentPeriodEnd = new Date(fresh.current_period_end * 1000);
    }
    subscription.willCancelAtPeriodEnd = !!fresh.cancel_at_period_end;
    subscription.lastSyncedAt = new Date();
    await subscription.save();

    // Mirror on User for fast middleware reads.
    await User.findByIdAndUpdate(subscription.userId, {
      'subscription.status':           subscription.status,
      'subscription.currentPeriodEnd': subscription.currentPeriodEnd,
    });
  } catch (err) {
    console.error('[iapController] Failed to re-verify Stripe subscription:', err?.message);
  }
  return subscription;
};

/**
 * Map Apple notification types to our internal subscription status values.
 * Apple v2 notification types:
 * https://developer.apple.com/documentation/appstoreservernotifications/notificationtype
 */
const APPLE_NOTIFICATION_TO_STATUS = {
  SUBSCRIBED: 'active',
  DID_RENEW: 'active',
  DID_CHANGE_RENEWAL_STATUS: null, // Handled based on subtype (willCancel)
  OFFER_REDEEMED: 'active',
  DID_FAIL_TO_RENEW: 'in_billing_retry',
  GRACE_PERIOD_EXPIRED: 'expired',
  EXPIRED: 'expired',
  REFUND: 'canceled',
  REVOKE: 'revoked',
  DID_CHANGE_RENEWAL_PREF: 'active',
  PRICE_INCREASE: null,
  RENEWAL_EXTENDED: 'active',
  TEST: null,
};

/**
 * Handle App Store Server Notifications v2 webhook from Apple.
 *
 * Apple POSTs a JWT-signed JSON payload here for every subscription
 * lifecycle event. We decode it, find the corresponding Subscription
 * record, and update the status.
 *
 * IMPORTANT: For production use, the signedPayload (JWS) should be
 * verified using Apple's public keys to prevent spoofing. This
 * implementation decodes without verification for now — add JWS
 * signature verification before going live.
 *
 * @route POST /api/v1/iap/apple-webhook
 */
const handleAppleWebhook = async (req, res) => {
  try {
    const { signedPayload } = req.body || {};
    if (!signedPayload) {
      console.error('[iapController] Webhook missing signedPayload');
      return res.status(400).json({ success: false, message: 'Missing signedPayload' });
    }

    // Decode JWS without verification (TODO: verify signature with Apple's public keys)
    const parts = signedPayload.split('.');
    if (parts.length !== 3) {
      console.error('[iapController] Invalid JWS format');
      return res.status(400).json({ success: false, message: 'Invalid JWS' });
    }
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));

    console.log('[iapController] Apple webhook received:', {
      notificationType: payload.notificationType,
      subtype: payload.subtype,
      environment: payload.data?.environment,
      notificationUUID: payload.notificationUUID,
    });

    // The inner transactionInfo and renewalInfo are also JWS-signed — decode them
    const transactionInfo = payload.data?.signedTransactionInfo
      ? JSON.parse(Buffer.from(payload.data.signedTransactionInfo.split('.')[1], 'base64').toString('utf-8'))
      : null;
    const renewalInfo = payload.data?.signedRenewalInfo
      ? JSON.parse(Buffer.from(payload.data.signedRenewalInfo.split('.')[1], 'base64').toString('utf-8'))
      : null;

    const originalTransactionId = transactionInfo?.originalTransactionId
      || renewalInfo?.originalTransactionId;

    if (!originalTransactionId) {
      console.error('[iapController] Webhook missing originalTransactionId');
      // Still respond 200 so Apple doesn't retry indefinitely
      return res.status(200).json({ received: true, error: 'Missing originalTransactionId' });
    }

    // Find the subscription by originalTransactionId
    let subscription = await Subscription.findOne({
      provider: 'apple',
      appleOriginalTransactionId: originalTransactionId,
    });

    // Fallback: a user from the dup-key era may have a User doc that
    // mirrors the originalTransactionId on subscription.appleOriginalTransactionId
    // but no row in the Subscription collection. Look them up and create
    // the missing record so this and future webhooks land correctly.
    if (!subscription) {
      const orphanUser = await User.findOne({
        'subscription.appleOriginalTransactionId': originalTransactionId,
      });
      if (orphanUser) {
        console.warn(`[iapController] Webhook recovered orphan user ${orphanUser._id} for originalTransactionId ${originalTransactionId} — creating Subscription doc`);
        subscription = await Subscription.create({
          userId: orphanUser._id,
          tenantId: orphanUser.tenantId,
          provider: 'apple',
          appleOriginalTransactionId: originalTransactionId,
          appleProductId: transactionInfo?.productId || orphanUser.subscription?.appleProductId,
          appleEnvironment: payload.data?.environment || null,
          status: 'active',
          currentPeriodEnd: transactionInfo?.expiresDate
            ? new Date(transactionInfo.expiresDate)
            : orphanUser.subscription?.currentPeriodEnd,
          willCancelAtPeriodEnd: renewalInfo?.autoRenewStatus === 0,
          lastSyncedAt: new Date(),
        });
      }
    }

    if (!subscription) {
      // Loud signal — a paying customer's renewal/cancel can't reach us.
      // Sentry will surface it; the 200 keeps Apple from retrying forever.
      console.error(`[iapController] No subscription or orphan user matched originalTransactionId ${originalTransactionId} (${payload.notificationType})`);
      if (Sentry?.captureMessage) {
        Sentry.captureMessage('Apple webhook unmatched originalTransactionId', {
          level: 'error',
          extra: {
            originalTransactionId,
            notificationType: payload.notificationType,
            subtype: payload.subtype,
            environment: payload.data?.environment,
          },
        });
      }
      return res.status(200).json({ received: true, error: 'Subscription not found' });
    }

    // Map notification to status
    const nextStatus = APPLE_NOTIFICATION_TO_STATUS[payload.notificationType];
    if (nextStatus) {
      subscription.status = nextStatus;
    }

    // Update expiration, cancel flag, environment from the transaction/renewal info
    if (transactionInfo?.expiresDate) {
      subscription.currentPeriodEnd = new Date(transactionInfo.expiresDate);
    }
    if (renewalInfo) {
      subscription.willCancelAtPeriodEnd = renewalInfo.autoRenewStatus === 0;
    }
    if (payload.data?.environment) {
      subscription.appleEnvironment = payload.data.environment;
    }
    subscription.lastSyncedAt = new Date();

    await subscription.save();

    // Mirror the status on User.subscription for fast access reads
    await User.findByIdAndUpdate(subscription.userId, {
      'subscription.status': subscription.status,
      'subscription.currentPeriodEnd': subscription.currentPeriodEnd,
    });

    // Track refunds as Order status updates
    if (payload.notificationType === 'REFUND') {
      await Order.updateMany(
        { user_id: subscription.userId, type: 'iap' },
        { status: 'refunded' }
      );
    }

    console.log(`[iapController] Subscription ${subscription._id} updated to status=${subscription.status}`);

    // Mixpanel — track subscription lifecycle so we can see renewals and churn.
    const appleUser = await User.findById(subscription.userId).lean();
    if (payload.notificationType === 'DID_RENEW') {
      mixpanel.track(appleUser, 'subscription_renewed', {
        provider: 'apple',
        productId: transactionInfo?.productId,
      });
    } else if (['CANCEL', 'DID_FAIL_TO_RENEW', 'REFUND', 'EXPIRED'].includes(payload.notificationType)) {
      mixpanel.track(appleUser, 'subscription_cancelled', {
        provider: 'apple',
        productId: transactionInfo?.productId,
        reason: payload.notificationType.toLowerCase(),
      });
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error('[iapController] Apple webhook error:', err);
    // Return 200 to stop Apple's retry loop — log the error for investigation
    res.status(200).json({ received: true, error: err.message });
  }
};

/**
 * Refresh the authenticated user's subscription status by re-validating
 * their stored latest receipt with Apple. Useful when the app wants to
 * check for status changes (cancellations, renewals) without a fresh
 * receipt from the device.
 *
 * @route POST /api/v1/iap/refresh-subscription
 * @access Private
 */
const refreshSubscription = async (req, res, next) => {
  try {
    const { receipt } = req.body;
    if (!receipt) {
      return res.status(400).json({ success: false, message: 'Receipt is required' });
    }

    // Validate first so the receipt is always our source of truth and we can
    // self-heal users whose Subscription record never made it into the DB
    // (e.g. the historical dup-key bug on stripeSubscriptionId_1).
    const validation = await appleIAPService.validateReceipt(receipt);

    let subscription = await Subscription.findOne({
      userId: req.user._id,
      provider: 'apple',
    }).sort({ createdAt: -1 });

    if (!subscription) {
      console.warn(`[iapController] No Apple subscription doc for user ${req.user._id} — creating from validated receipt`);
      subscription = await Subscription.create({
        userId: req.user._id,
        tenantId: req.user.tenantId,
        provider: 'apple',
        appleOriginalTransactionId: validation.originalTransactionId,
        appleProductId: validation.productId,
        appleEnvironment: validation.environment || null,
        status: validation.isValid
          ? (validation.isInGracePeriod ? 'in_grace_period' : 'active')
          : 'expired',
        currentPeriodEnd: validation.expiresDate ? new Date(validation.expiresDate) : undefined,
        willCancelAtPeriodEnd: validation.willCancel === true,
        lastSyncedAt: new Date(),
      });
    } else {
      // Update the subscription record with fresh info from Apple
      subscription.status = validation.isValid
        ? (validation.isInGracePeriod ? 'in_grace_period' : 'active')
        : 'expired';
      if (validation.expiresDate) {
        subscription.currentPeriodEnd = new Date(validation.expiresDate);
      }
      if (validation.willCancel !== null) {
        subscription.willCancelAtPeriodEnd = validation.willCancel;
      }
      if (validation.environment) {
        subscription.appleEnvironment = validation.environment;
      }
      // Backfill the originalTransactionId if it's somehow missing — needed
      // for Apple Server Notifications to find this row at renewal time.
      if (!subscription.appleOriginalTransactionId && validation.originalTransactionId) {
        subscription.appleOriginalTransactionId = validation.originalTransactionId;
      }
      subscription.lastSyncedAt = new Date();
      await subscription.save();
    }

    // Mirror on User
    await User.findByIdAndUpdate(subscription.userId, {
      'subscription.status': subscription.status,
      'subscription.currentPeriodEnd': subscription.currentPeriodEnd,
    });

    res.status(200).json({
      success: true,
      data: {
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        willCancelAtPeriodEnd: subscription.willCancelAtPeriodEnd,
        environment: subscription.appleEnvironment,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Resubscribe an already-logged-in user with a fresh Apple purchase.
 * Used when a user's subscription had expired/cancelled and they're
 * purchasing again. Re-links the new transaction to their existing
 * account and marks the subscription active.
 *
 * @route POST /api/v1/iap/resubscribe
 * @access Private
 */
const resubscribe = async (req, res, next) => {
  try {
    console.log('[iapController] resubscribe called', {
      userId: req.user?._id?.toString(),
      hasReceipt: !!req.body?.receipt,
      hasJws: !!req.body?.jwsRepresentation,
    });
    const result = await authService.resubscribeWithIAP(req.user._id, req.body);
    console.log('[iapController] resubscribe success', { userId: req.user._id });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[iapController] resubscribe failed:', error.message);
    next(error);
  }
};

/**
 * Return the authenticated user's subscription status.
 * Frontend uses this to decide whether to show a paywall/resubscribe UI.
 *
 * @route GET /api/v1/iap/subscription-status
 * @access Private
 */
const getSubscriptionStatus = async (req, res, next) => {
  try {
    const user = req.user;
    let subscription = await Subscription.findOne({ userId: user._id })
      .sort({ updatedAt: -1 });

    // If the stored period end has passed, pull fresh data from Stripe before
    // deciding the user is inactive — a missed webhook shouldn't lock them
    // out if they actually paid.
    subscription = await reverifyIfStale(subscription);

    if (!subscription) {
      // No dedicated Subscription record. Fall back to User.subscription
      // embedded doc — this covers legacy users, coupon-code registrations,
      // and any account where we haven't written a Subscription record yet
      // but the user still has access per the User document.
      const userSubStatus = user.subscription?.status;
      const userSubEnd = user.subscription?.currentPeriodEnd;
      const isActiveByUser = userSubStatus === 'active' ||
        userSubStatus === 'trialing' ||
        (userSubEnd && new Date(userSubEnd) > new Date());

      return res.status(200).json({
        success: true,
        data: {
          hasSubscription: !!userSubStatus && userSubStatus !== 'none',
          status: userSubStatus || 'none',
          isActive: !!isActiveByUser,
          provider: null,
          currentPeriodEnd: userSubEnd || null,
          willCancelAtPeriodEnd: false,
          environment: null,
        },
      });
    }

    const now = new Date();
    // User still has access if currentPeriodEnd is in the future, even if
    // they cancelled (willCancelAtPeriodEnd: true). Access ends when the
    // paid period ends.
    const isActive = subscription.currentPeriodEnd
      ? subscription.currentPeriodEnd > now
      : ['active', 'trialing', 'in_grace_period'].includes(subscription.status);

    res.status(200).json({
      success: true,
      data: {
        hasSubscription: true,
        status: subscription.status,
        isActive,
        provider: subscription.provider,
        currentPeriodEnd: subscription.currentPeriodEnd,
        willCancelAtPeriodEnd: subscription.willCancelAtPeriodEnd,
        environment: subscription.appleEnvironment,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { handleAppleWebhook, refreshSubscription, resubscribe, getSubscriptionStatus };
