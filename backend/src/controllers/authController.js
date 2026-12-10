const crypto = require('crypto');
const authService = require('../services/authService');
const emailService = require('../services/emailService');
const User = require('../models/User');
const mixpanel = require('../config/mixpanel');

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

const hashResetToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const buildResetUrl = (token) => {
  const base = (process.env.PUBLIC_WEB_URL || 'http://localhost:5173').replace(/\/$/, '');
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
};

// @desc    Validate a coupon code without registering
// @route   POST /api/v1/auth/validate-coupon
// @access  Public
const validateCoupon = (req, res) => {
  const { code } = req.body;
  const validCode = process.env.COUPON_CODE || '';
  const isValid =
    Boolean(validCode) &&
    typeof code === 'string' &&
    code.trim().toLowerCase() === validCode.toLowerCase();
  res.status(200).json({ success: true, data: { valid: isValid } });
};

// @desc    Register new user
// @route   POST /api/v1/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { user, accessToken, refreshToken } = await authService.registerUser(req.body);

    mixpanel.trackRegistered(user, 'email');

    res.status(201).json({
      success: true,
      data: {
        user,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/v1/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, accessToken, refreshToken } = await authService.loginUser(email, password);

    mixpanel.trackLoggedIn(user, 'email');

    res.status(200).json({
      success: true,
      data: {
        user,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current user
// @route   GET /api/v1/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      data: req.user,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Refresh access token
// @route   POST /api/v1/auth/refresh
// @access  Public
const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required',
      });
    }

    const { accessToken, user } = await authService.refreshAccessToken(refreshToken);

    res.status(200).json({
      success: true,
      data: {
        accessToken,
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user
// @route   POST /api/v1/auth/logout
// @access  Private
const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    await authService.logoutUser(req.user._id, refreshToken);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Change user password
// @route   PUT /api/v1/auth/password
// @access  Private
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword(req.user._id, currentPassword, newPassword);

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Register user with Apple In-App Purchase
// @route   POST /api/v1/auth/register-iap
// @access  Public
const registerWithIAP = async (req, res, next) => {
  try {
    console.log('[authController] register-iap called', {
      email: req.body?.email,
      hasReceipt: !!req.body?.receipt,
      receiptLength: req.body?.receipt?.length,
      hasJwsRepresentation: !!req.body?.jwsRepresentation,
      hasTransactionId: !!req.body?.transactionId,
      productIdentifier: req.body?.productIdentifier,
    });
    const { user, accessToken, refreshToken } = await authService.registerWithIAP(req.body);
    console.log('[authController] register-iap success', { userId: user._id });

    mixpanel.trackRegistered(user, 'iap');
    mixpanel.track(user, 'subscription_purchased', {
      provider: 'apple',
      productId: req.body?.productIdentifier,
    });

    res.status(201).json({
      success: true,
      data: {
        user,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    console.error('[authController] register-iap failed:', error.message);
    next(error);
  }
};

// @desc    Delete user account and all associated data
// @route   POST /api/v1/auth/delete-account
// @access  Private
const deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required to delete your account' });
    }

    // Re-verify password before deletion
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    mixpanel.track(req.user, 'account_deleted', {
      email: req.user.email,
      accountAgeDays: req.user.createdAt
        ? Math.floor((Date.now() - new Date(req.user.createdAt).getTime()) / 86400000)
        : null,
    });

    await authService.deleteAccount(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Account deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Start password-reset flow. Always responds 200 so callers can't
//          enumerate which emails are registered.
// @route   POST /api/v1/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const genericResponse = {
      success: true,
      message: 'If that email is registered, we just sent a reset link.',
    };
    if (!email) return res.status(200).json(genericResponse);

    // Gmail dot-equivalence: try both forms so users who registered via
    // /register (web, normalizeEmail stripped dots) and users who registered
    // via /register-iap (no normalize) both get reset links.
    const domain = (email.split('@')[1] || '').toLowerCase();
    const candidates = [email];
    if (domain === 'gmail.com' || domain === 'googlemail.com') {
      const [local] = email.split('@');
      const stripped = local.replace(/\./g, '');
      if (stripped !== local) candidates.push(`${stripped}@${domain}`);
    }

    let user = null;
    for (const candidate of candidates) {
      user = await User.findOne({ email: candidate });
      if (user) break;
    }
    if (!user) return res.status(200).json(genericResponse);

    // Generate a fresh one-time token — store only the hash in the DB.
    const rawToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = hashResetToken(rawToken);
    user.passwordResetExpires   = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await user.save();

    const resetUrl = buildResetUrl(rawToken);
    try {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        firstName: user.firstName,
        resetUrl,
      });
    } catch (mailErr) {
      // Log but don't leak mailer failure to the client.
      console.error('[authController] Failed to send reset email:', mailErr?.message);
    }

    res.status(200).json(genericResponse);
  } catch (error) {
    next(error);
  }
};

// @desc    Complete the password-reset flow.
// @route   POST /api/v1/auth/reset-password
// @access  Public
const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: 'Reset token is required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.',
      });
    }

    const hash = hashResetToken(token);
    const user = await User.findOne({
      passwordResetTokenHash: hash,
      passwordResetExpires: { $gt: new Date() },
    }).select('+password +passwordResetTokenHash +passwordResetExpires');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'This reset link is invalid or has expired. Request a new one.',
      });
    }

    user.password = newPassword; // pre-save hook re-hashes
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    // Invalidate every existing refresh token — force a fresh login everywhere.
    user.refreshTokens = [];
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password updated. Please sign in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  registerWithIAP,
  login,
  getMe,
  refresh,
  logout,
  changePassword,
  validateCoupon,
  deleteAccount,
  forgotPassword,
  resetPassword,
};
