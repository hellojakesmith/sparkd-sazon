const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const Sentry = require('../config/sentry');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Order = require('../models/Order');
const UserProduct = require('../models/UserProduct');
const UserProfile = require('../models/UserProfile');
const UserSettings = require('../models/UserSettings');
const MealPlan = require('../models/MealPlan');
const Meal = require('../models/Meal');
const Recipe = require('../models/Recipe');
const UserEnrollment = require('../models/UserEnrollment');
const Streak = require('../models/Streak');
const CommunityPost = require('../models/CommunityPost');
const PostComment = require('../models/PostComment');
const PostLike = require('../models/PostLike');
const PostSave = require('../models/PostSave');
const CommentLike = require('../models/CommentLike');
const CommunityPoll = require('../models/CommunityPoll');
const PollVote = require('../models/PollVote');
const stripeService = require('./stripeService');
const appleIAPService = require('./appleIAPService');
const crypto = require('crypto');
const { generateUniqueUsername } = require('../utils/usernameGenerator');
const { ensureUserHasUsername } = require('./usernameService');
const { ensureUserFollowsDefaultCreators } = require('./defaultFollowService');

// Generate access token
const generateAccessToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

// Generate refresh token
const generateRefreshToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRE || '30d',
  });
};

// Register new user
const registerUser = async (userData) => {
  const { email, password, firstName, lastName, stripeSubscriptionId, couponCode, dietaryPreference = 'no_restrictions' } = userData;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new Error('User already exists with this email');
  }

  // ── Coupon code path ────────────────────────────────────────────────────────
  if (couponCode) {
    const validCode = process.env.COUPON_CODE || '';
    if (!validCode || couponCode.trim().toLowerCase() !== validCode.toLowerCase()) {
      throw new Error('Invalid coupon code');
    }

    // Coupon is valid — create user without a Stripe subscription
    const tenantId = crypto.randomUUID();
    const username = await generateUniqueUsername(User);
    const user = await User.create({
      tenantId,
      email,
      password,
      firstName,
      lastName,
      dietaryPreference,
      username,
      subscription: { status: 'active' },
    });

    await ensureUserFollowsDefaultCreators(user._id);

    const accessToken = generateAccessToken(user._id);
    const refreshToken = generateRefreshToken(user._id);
    user.refreshTokens.push({ token: refreshToken });
    await user.save();

    await Order.create({
      user_id:       user._id,
      type:          'coupon',
      status:        'completed',
      items:         [{ name: 'Nutra Vida — Coupon Access', amount: 0 }],
      subtotal:      0,
      total:         0,
      billing_email: email,
      coupon_code:   couponCode,
      completed_at:  new Date(),
    });

    // Track app access as a UserProduct record
    const appProductId = process.env.STRIPE_APP_PRODUCT_ID;
    if (appProductId) {
      await UserProduct.findOneAndUpdate(
        { user_id: user._id, stripe_product_id: appProductId },
        { user_id: user._id, stripe_product_id: appProductId, purchase_type: 'free', purchased_at: new Date(), is_active: true },
        { upsert: true }
      );
    }

    return { user, accessToken, refreshToken };
  }

  // ── Stripe subscription path ─────────────────────────────────────────────────
  if (!stripeSubscriptionId) {
    throw new Error('A payment subscription or coupon code is required to register');
  }

  // Ensure the Stripe subscription ID hasn't already been used for another account
  const existingSubscription = await Subscription.findOne({ stripeSubscriptionId });
  if (existingSubscription) {
    throw new Error('This subscription is already linked to an account');
  }

  // Verify the subscription is valid with Stripe
  let stripeSub;
  try {
    stripeSub = await stripeService.verifySubscription(stripeSubscriptionId);
  } catch (err) {
    throw new Error(`Payment verification failed: ${err.message}`);
  }

  // Generate tenant ID
  const tenantId = crypto.randomUUID();

  // Auto-generate a unique public handle (e.g. "clever-poincare")
  const username = await generateUniqueUsername(User);

  // Create the user with an embedded subscription summary
  const user = await User.create({
    tenantId,
    email,
    password,
    firstName,
    lastName,
    dietaryPreference,
    username,
    subscription: {
      stripeSubscriptionId,
      stripeCustomerId: stripeSub.customer,
      stripePriceId: stripeSub.items?.data?.[0]?.price?.id,
      status: stripeSub.status,
      currentPeriodEnd: stripeSub.current_period_end
        ? new Date(stripeSub.current_period_end * 1000)
        : undefined,
    },
  });

  await ensureUserFollowsDefaultCreators(user._id);

  // Create a detailed Subscription record for lifecycle tracking via webhooks
  await Subscription.create({
    userId: user._id,
    tenantId,
    stripeSubscriptionId,
    stripeCustomerId: stripeSub.customer,
    stripePriceId: stripeSub.items?.data?.[0]?.price?.id,
    status: stripeSub.status,
    currentPeriodStart: stripeSub.current_period_start
      ? new Date(stripeSub.current_period_start * 1000)
      : undefined,
    currentPeriodEnd: stripeSub.current_period_end
      ? new Date(stripeSub.current_period_end * 1000)
      : undefined,
  });

  const priceAmount = stripeSub.items?.data?.[0]?.price?.unit_amount;
  const amount = priceAmount ? priceAmount / 100 : 0;
  const stripePriceId = stripeSub.items?.data?.[0]?.price?.id;

  await Order.create({
    user_id:                user._id,
    type:                   'subscription',
    status:                 'completed',
    items:                  [{ name: 'Nutra Vida — Monthly Subscription', stripe_price_id: stripePriceId, amount }],
    subtotal:               amount,
    total:                  amount,
    currency:               stripeSub.items?.data?.[0]?.price?.currency || 'usd',
    stripe_customer_id:     String(stripeSub.customer),
    stripe_subscription_id: stripeSubscriptionId,
    billing_email:          email,
    completed_at:           new Date(),
  });

  // Track app subscription as a UserProduct record
  const appProductId = process.env.STRIPE_APP_PRODUCT_ID || stripeSub.items?.data?.[0]?.price?.product;
  if (appProductId) {
    await UserProduct.findOneAndUpdate(
      { user_id: user._id, stripe_product_id: String(appProductId) },
      {
        user_id:               user._id,
        stripe_product_id:     String(appProductId),
        stripe_price_id:       stripePriceId,
        purchase_type:         'subscription',
        purchased_at:          new Date(),
        is_active:             true,
      },
      { upsert: true }
    );
  }

  // Generate tokens
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  // Save refresh token
  user.refreshTokens.push({ token: refreshToken });
  await user.save();

  return {
    user,
    accessToken,
    refreshToken,
  };
};

/**
 * Look up a user by email, tolerating the Gmail dot-stripping dance that
 * express-validator.normalizeEmail() used to do.
 *
 * Background: the web /register route ran normalizeEmail() so it stored
 * "hellosmithjake@gmail.com" for "hello.smith.jake@gmail.com".
 * The iOS /register-iap route never ran validation, so its users were
 * stored with dots intact.
 *
 * To unblock both populations, we try the incoming email as-is, then
 * flip between the dotted and un-dotted forms if the domain is Gmail.
 * Matches are case-insensitive because the schema stores lowercase.
 */
const findUserByEmailFlexible = async (email) => {
  if (!email) return null;
  const normalized = String(email).trim().toLowerCase();

  // Exact match first
  let user = await User.findOne({ email: normalized }).select('+password');
  if (user) return user;

  // Only Gmail/Googlemail have the dot-equivalence rule
  const [local, domain] = normalized.split('@');
  if (!domain) return null;
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return null;

  const stripped = local.replace(/\./g, '');
  const alt = stripped === local
    ? // Input had no dots — try dotted candidates (we only know about
      // collapsed forms in our DB, so no dotted variants to try)
      null
    : `${stripped}@${domain}`;

  if (alt && alt !== normalized) {
    user = await User.findOne({ email: alt }).select('+password');
    if (user) return user;
  }

  return null;
};

// Login user
const loginUser = async (email, password) => {
  // Find user (tolerating Gmail dot-stripping mismatch between old/new accounts)
  const user = await findUserByEmailFlexible(email);

  if (!user) {
    throw new Error('Invalid credentials');
  }

  // Check if account is active
  if (!user.isActive) {
    throw new Error('Account is deactivated');
  }

  // Backfill legacy users that registered before username rollout.
  await ensureUserHasUsername(user);

  // Validate password
  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new Error('Invalid credentials');
  }

  // Update last login
  await user.updateLastLogin();

  // Generate tokens
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  // Save refresh token
  user.refreshTokens.push({ token: refreshToken });
  await user.save();

  // Remove password from response
  user.password = undefined;

  return {
    user,
    accessToken,
    refreshToken,
  };
};

// Refresh access token
const refreshAccessToken = async (refreshToken) => {
  try {
    const decoded = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
      throw new Error('Invalid refresh token');
    }

    // Backfill legacy users that registered before username rollout.
    await ensureUserHasUsername(user);

    // Check if refresh token exists in user's tokens
    const tokenExists = user.refreshTokens.some((t) => t.token === refreshToken);
    if (!tokenExists) {
      throw new Error('Invalid refresh token');
    }

    // Generate new access token
    const accessToken = generateAccessToken(user._id);

    return { accessToken, user };
  } catch (error) {
    throw new Error('Invalid refresh token');
  }
};

// Change user password
const changePassword = async (userId, currentPassword, newPassword) => {
  const user = await User.findById(userId).select('+password');

  if (!user) {
    throw new Error('User not found');
  }

  const isPasswordValid = await user.comparePassword(currentPassword);
  if (!isPasswordValid) {
    throw new Error('Current password is incorrect');
  }

  user.password = newPassword;
  // Invalidate all existing refresh tokens on password change
  user.refreshTokens = [];
  await user.save();
};

// Logout user (remove refresh token)
const logoutUser = async (userId, refreshToken) => {
  const user = await User.findById(userId);
  if (user) {
    user.refreshTokens = user.refreshTokens.filter((t) => t.token !== refreshToken);
    await user.save();
  }
};

/**
 * Reactivate an existing user after a new Apple IAP purchase.
 * Used when a user who had previously cancelled (or never finished
 * registration) purchases a new subscription and we need to link it
 * to their existing account instead of creating a duplicate.
 *
 * @param {ObjectId} userId - Existing user _id
 * @param {object} validation - Result from appleIAPService.validatePurchase
 */
const reactivateExistingUser = async (userId, validation) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found during reactivation');
  }

  // Update User.subscription embedded summary
  user.subscription = {
    ...(user.subscription?.toObject ? user.subscription.toObject() : user.subscription || {}),
    status: 'active',
    currentPeriodEnd: validation.expiresDate ? new Date(validation.expiresDate) : undefined,
  };
  // Re-activate the account if it had been deactivated
  if (user.isActive === false) {
    user.isActive = true;
  }

  // Upsert the Subscription record (keyed by originalTransactionId)
  if (validation.originalTransactionId) {
    await Subscription.findOneAndUpdate(
      {
        provider: 'apple',
        appleOriginalTransactionId: validation.originalTransactionId,
      },
      {
        userId: user._id,
        tenantId: user.tenantId,
        provider: 'apple',
        appleOriginalTransactionId: validation.originalTransactionId,
        appleProductId: validation.productId,
        appleEnvironment: validation.environment || null,
        status: validation.isValid ? 'active' : 'expired',
        currentPeriodEnd: validation.expiresDate ? new Date(validation.expiresDate) : undefined,
        willCancelAtPeriodEnd: validation.willCancel === true,
        lastSyncedAt: new Date(),
      },
      { upsert: true, new: true }
    );
  }

  // Issue fresh tokens
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);
  user.refreshTokens.push({ token: refreshToken });
  await user.save();

  // Track reactivation as an Order for audit/receipts
  await Order.create({
    user_id: user._id,
    type: 'iap',
    status: 'completed',
    items: [{ name: 'Nutra Vida — iOS Subscription (reactivated)', amount: 0 }],
    subtotal: 0,
    total: 0,
    billing_email: user.email,
    completed_at: new Date(),
    notes: validation.environment ? `Apple environment: ${validation.environment}; reactivation` : 'Reactivation',
  });

  // Don't expose password hash
  user.password = undefined;

  return { user, accessToken, refreshToken };
};

/**
 * For a logged-in user who cancelled and is resubscribing.
 * Validates the new Apple purchase and re-activates their subscription.
 *
 * @param {ObjectId} userId - The logged-in user's _id
 * @param {object} purchaseData - { receipt?, jwsRepresentation? }
 */
const resubscribeWithIAP = async (userId, purchaseData) => {
  const { receipt, jwsRepresentation } = purchaseData;
  if (!receipt && !jwsRepresentation) {
    throw new Error('Either Apple receipt or jwsRepresentation is required');
  }

  const validation = await appleIAPService.validatePurchase({ receipt, jwsRepresentation });
  if (!validation.isValid) {
    throw new Error('Apple subscription is not active. Please complete your purchase first.');
  }

  // If the transaction is already linked to another account, reject
  if (validation.originalTransactionId) {
    const existingSub = await Subscription.findOne({
      provider: 'apple',
      appleOriginalTransactionId: validation.originalTransactionId,
    });
    if (existingSub && existingSub.userId.toString() !== userId.toString()) {
      throw new Error('This Apple purchase is already linked to another account. Please contact support.');
    }
  }

  const result = await reactivateExistingUser(userId, validation);
  return {
    user: result.user,
    subscription: {
      status: 'active',
      currentPeriodEnd: validation.expiresDate,
      environment: validation.environment,
    },
  };
};

// Register user with Apple In-App Purchase
const registerWithIAP = async (userData) => {
  const {
    email,
    password,
    firstName,
    lastName,
    dietaryPreference = 'no_restrictions',
    receipt,
    jwsRepresentation,
  } = userData;

  // Accept either legacy receipt (pre-iOS 15) or JWS (StoreKit 2, iOS 15+).
  // StoreKit 2 no longer returns the legacy receipt on fresh purchases —
  // iOS 15+ apps always get jwsRepresentation and must validate that.
  if (!receipt && !jwsRepresentation) {
    throw new Error('Either Apple receipt or jwsRepresentation is required for IAP registration');
  }

  // Validate with Apple (prefers JWS when available)
  const validation = await appleIAPService.validatePurchase({ receipt, jwsRepresentation });
  if (!validation.isValid) {
    throw new Error('Apple subscription is not active. Please complete your purchase first.');
  }

  // Check if this Apple transaction is already tied to a user account.
  // Scenarios:
  //   (a) Transaction tied to a user matching this email → reactivate that account
  //       (recovery: user registered before, subscription expired/cancelled, now resubscribing)
  //   (b) Transaction tied to a DIFFERENT email → transfer ownership to the new
  //       account (last-write-wins). The old account is kept (so the user's
  //       history is preserved) but its subscription is detached so it no
  //       longer appears paid.
  //   (c) Transaction new to us → create fresh account below
  if (validation.originalTransactionId) {
    const existingSub = await Subscription.findOne({
      provider: 'apple',
      appleOriginalTransactionId: validation.originalTransactionId,
    }).populate('userId');
    if (existingSub && existingSub.userId) {
      if (existingSub.userId.email === email) {
        // Same email → reactivate the existing account
        console.log(`[authService] Reactivating existing account for ${email} via Apple transaction ${validation.originalTransactionId}`);
        return reactivateExistingUser(existingSub.userId._id, validation);
      }
      // Different email → transfer ownership to the new account.
      console.warn(
        `[authService] IAP transaction ${validation.originalTransactionId} transferring from ${existingSub.userId.email} to ${email}`
      );

      const oldUserId = existingSub.userId._id;

      // Detach the subscription from the old account so it no longer appears
      // paid. The account itself is left intact (user data, login, etc.).
      await User.findByIdAndUpdate(oldUserId, {
        $set: {
          'subscription.status': 'transferred',
          'subscription.currentPeriodEnd': null,
        },
      });

      // Deactivate the old account's app UserProduct entry (so permission
      // checks that rely on UserProduct.is_active see it as inactive).
      const appProductIdForTransfer = process.env.STRIPE_APP_PRODUCT_ID;
      if (appProductIdForTransfer) {
        await UserProduct.updateOne(
          { user_id: oldUserId, stripe_product_id: appProductIdForTransfer },
          { $set: { is_active: false } }
        );
      }

      // Remove the old Subscription record; the new-user path below will
      // create a fresh one. This keeps the appleOriginalTransactionId
      // lookup deterministic (one live Subscription per transaction).
      await Subscription.deleteOne({ _id: existingSub._id });

      // Fall through to the "create new user" logic below.
    }
  }

  // Check if user already exists with this email (no linked subscription yet)
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    // Account exists but no subscription linked to this transaction. This can
    // happen if the user cancelled previously and is now resubscribing with a
    // fresh StoreKit transaction. Password-verify them and reactivate.
    if (!password) {
      throw new Error('An account with this email already exists. Please sign in to reactivate your subscription.');
    }
    const existingWithPw = await User.findById(existingUser._id).select('+password');
    const isValidPassword = await existingWithPw.comparePassword(password);
    if (!isValidPassword) {
      throw new Error('An account with this email already exists. Please sign in with your correct password to reactivate.');
    }
    console.log(`[authService] Linking new Apple subscription to existing user ${email}`);
    return reactivateExistingUser(existingUser._id, validation);
  }

  // Create user (follows same pattern as coupon code path)
  const tenantId = crypto.randomUUID();
  const username = await generateUniqueUsername(User);
  const user = await User.create({
    tenantId,
    email,
    password,
    firstName,
    lastName,
    dietaryPreference,
    username,
    // Mirror Apple identifiers onto the User as a backup. If Subscription.create
    // below fails for any reason, refresh-subscription / webhook fallbacks
    // can still locate the user's Apple subscription from these fields.
    subscription: {
      status: 'active',
      currentPeriodEnd: validation.expiresDate ? new Date(validation.expiresDate) : undefined,
      appleOriginalTransactionId: validation.originalTransactionId,
      appleProductId: validation.productId,
    },
  });

  await ensureUserFollowsDefaultCreators(user._id);

  // Create Subscription record (source of truth for subscription lifecycle).
  // We track environment (Sandbox/Production) so we never count sandbox
  // test accounts as paying customers in production metrics/billing reports.
  // Wrapped in try/catch because failing here would leave a half-created
  // account the user couldn't recover from — the user doc + receipt are
  // already valid, so log loudly and continue. refresh-subscription has a
  // self-heal path that will create the record on next app launch.
  try {
    await Subscription.create({
      userId: user._id,
      tenantId,
      provider: 'apple',
      appleOriginalTransactionId: validation.originalTransactionId,
      appleProductId: validation.productId,
      appleEnvironment: validation.environment || null,
      status: validation.isValid ? 'active' : 'expired',
      currentPeriodEnd: validation.expiresDate ? new Date(validation.expiresDate) : undefined,
      willCancelAtPeriodEnd: validation.willCancel === true,
      lastSyncedAt: new Date(),
    });
  } catch (err) {
    console.error('[authService] Subscription.create failed during IAP register:', {
      userId: user._id?.toString(),
      originalTransactionId: validation.originalTransactionId,
      err: err?.message,
    });
    if (Sentry?.captureException) Sentry.captureException(err);
  }

  // Generate tokens
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);
  user.refreshTokens.push({ token: refreshToken });
  await user.save();

  // Create Order record for IAP
  await Order.create({
    user_id: user._id,
    type: 'iap',
    status: 'completed',
    items: [{ name: 'Nutra Vida — iOS Subscription', amount: 0 }],
    subtotal: 0,
    total: 0,
    billing_email: email,
    completed_at: new Date(),
    notes: validation.environment ? `Apple environment: ${validation.environment}` : undefined,
  });

  // Track as UserProduct
  const appProductId = process.env.STRIPE_APP_PRODUCT_ID;
  if (appProductId) {
    await UserProduct.findOneAndUpdate(
      { user_id: user._id, stripe_product_id: appProductId },
      { user_id: user._id, stripe_product_id: appProductId, purchase_type: 'subscription', purchased_at: new Date(), is_active: true },
      { upsert: true }
    );
  }

  return { user, accessToken, refreshToken };
};

// Delete user account and all associated data
const deleteAccount = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');

  // ── 1. Stripe cleanup ──────────────────────────────────────────────────────
  // Gather Stripe IDs from both places they can live: the embedded
  // user.subscription doc and the separate Subscription collection. This
  // ensures we cancel every active Stripe subscription when a user
  // permanently deletes their account — the app must not keep billing someone
  // after their account is gone.
  const stripeSubIds = new Set();
  const stripeCustomerIds = new Set();

  if (user.subscription?.stripeSubscriptionId) {
    stripeSubIds.add(user.subscription.stripeSubscriptionId);
  }
  if (user.subscription?.stripeCustomerId) {
    stripeCustomerIds.add(user.subscription.stripeCustomerId);
  }

  try {
    const subs = await Subscription.find({ userId, provider: 'stripe' });
    for (const s of subs) {
      if (s.stripeSubscriptionId) stripeSubIds.add(s.stripeSubscriptionId);
      if (s.stripeCustomerId) stripeCustomerIds.add(s.stripeCustomerId);
    }
  } catch (_) { /* non-fatal */ }

  for (const subId of stripeSubIds) {
    try { await stripeService.cancelSubscriptionImmediately(subId); } catch (_) { /* non-fatal */ }
  }
  for (const custId of stripeCustomerIds) {
    try { await stripeService.deleteCustomer(custId); } catch (_) { /* non-fatal */ }
  }

  // ── 2. GridFS cleanup ──────────────────────────────────────────────────────
  try {
    const db = mongoose.connection.db;
    const bucket = new GridFSBucket(db);

    // Delete profile photo
    if (user.profilePhotoFileId) {
      try { await bucket.delete(new mongoose.Types.ObjectId(user.profilePhotoFileId)); } catch (_) { /* non-fatal */ }
    }

    // Delete all GridFS files uploaded by this user
    const userFiles = await db.collection('fs.files')
      .find({ 'metadata.userId': userId.toString() })
      .toArray();
    for (const file of userFiles) {
      try { await bucket.delete(file._id); } catch (_) { /* non-fatal */ }
    }

    // Also check for ObjectId-based userId in metadata
    const userFilesById = await db.collection('fs.files')
      .find({ 'metadata.userId': new mongoose.Types.ObjectId(userId) })
      .toArray();
    for (const file of userFilesById) {
      try { await bucket.delete(file._id); } catch (_) { /* non-fatal */ }
    }
  } catch (_) { /* GridFS errors should not block deletion */ }

  // ── 3. Delete all user data from collections ───────────────────────────────
  await Promise.all([
    UserProfile.deleteMany({ userId }),
    UserSettings.deleteMany({ userId }),
    Subscription.deleteMany({ userId }),
    Order.deleteMany({ user_id: userId }),
    MealPlan.deleteMany({ userId }),
    Meal.deleteMany({ userId }),
    Recipe.deleteMany({ userId, isPreset: { $ne: true } }),
    UserProduct.deleteMany({ user_id: userId }),
    UserEnrollment.deleteMany({ user_id: userId }),
    Streak.deleteMany({ userId }),
    CommunityPost.deleteMany({ userId }),
    PostComment.deleteMany({ userId }),
    PostLike.deleteMany({ userId }),
    PostSave.deleteMany({ userId }),
    CommentLike.deleteMany({ userId }),
    CommunityPoll.deleteMany({ userId }),
    PollVote.deleteMany({ userId }),
  ]);

  // ── 4. Remove user from other users' following arrays ──────────────────────
  await User.updateMany(
    { following: userId },
    { $pull: { following: userId } }
  );

  // ── 5. Delete the user document ────────────────────────────────────────────
  await User.findByIdAndDelete(userId);

  return { deleted: true };
};

module.exports = {
  registerUser,
  registerWithIAP,
  resubscribeWithIAP,
  loginUser,
  refreshAccessToken,
  logoutUser,
  changePassword,
  deleteAccount,
};
