const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const {
  validate,
  registerValidation,
  loginValidation,
  changePasswordValidation,
  updateUsernameValidation,
} = require('../middleware/validation');
const User = require('../models/User');
const { getStreak } = require('../services/streakService');

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getApiBase(req) {
  if (process.env.PUBLIC_API_BASE_URL) return process.env.PUBLIC_API_BASE_URL.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

async function uploadToGridFS({ buffer, filename, contentType, metadata }) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType, metadata });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(buffer);
  });
}

// ─── Public routes ─────────────────────────────────────────────────────────────

router.post('/register', validate(registerValidation), authController.register);
router.post('/register-iap', authController.registerWithIAP);
router.post('/login', validate(loginValidation), authController.login);
router.post('/refresh', authController.refresh);
router.post('/validate-coupon', authController.validateCoupon);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

// ─── Protected routes ──────────────────────────────────────────────────────────

router.get('/me', protect, authController.getMe);

// GET /api/v1/auth/streak — own streak data
router.get('/streak', protect, async (req, res) => {
  try {
    const streak = await getStreak(req.user._id);
    res.json({ success: true, data: streak });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
router.post('/logout', protect, authController.logout);
router.put('/password', protect, validate(changePasswordValidation), authController.changePassword);
router.post('/delete-account', protect, authController.deleteAccount);

// PUT /api/v1/auth/username — update own username
router.put('/username', protect, validate(updateUsernameValidation), async (req, res) => {
  try {
    const normalizedUsername = String(req.body.username || '').trim().toLowerCase();
    const duplicate = await User.findOne({
      username: normalizedUsername,
      _id: { $ne: req.user._id },
      isActive: true,
    }).select('_id');

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'That username is already taken.',
      });
    }

    const user = await User.findById(req.user._id);
    user.username = normalizedUsername;
    await user.save();

    return res.json({
      success: true,
      data: {
        username: user.username,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/auth/avatar — upload profile photo (base64)
router.post('/avatar', protect, async (req, res) => {
  try {
    const { photoBase64 } = req.body;
    if (!photoBase64) return res.status(400).json({ success: false, message: 'photoBase64 is required.' });

    const match       = photoBase64.match(/^data:([^;]+);base64,(.+)$/);
    const contentType = match?.[1] || 'image/jpeg';
    const payload     = (match?.[2] || photoBase64).replace(/\s/g, '');
    const buffer      = Buffer.from(payload, 'base64');
    if (!buffer.length) return res.status(400).json({ success: false, message: 'Invalid image data.' });

    const filename = `avatar-${req.user._id}-${Date.now()}.jpg`;
    const user     = await User.findById(req.user._id);

    // Delete old photo from GridFS if it exists
    if (user.profilePhotoFileId) {
      try {
        const db = mongoose.connection.db;
        const bucket = new GridFSBucket(db);
        await bucket.delete(new mongoose.Types.ObjectId(user.profilePhotoFileId));
      } catch (_) { /* non-fatal */ }
    }

    const fileId      = await uploadToGridFS({ buffer, filename, contentType, metadata: { kind: 'avatar', userId: req.user._id } });
    const photoUrl    = `${getApiBase(req)}/api/v1/auth/avatar/${req.user._id}?v=${Date.now()}`;

    user.profilePhotoFileId      = fileId;
    user.profilePhotoContentType = contentType;
    user.profilePhotoUrl         = photoUrl;
    await user.save();

    res.json({ success: true, data: { profilePhotoUrl: photoUrl } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/auth/avatar/:userId — serve profile photo (public so img tags work)
router.get('/avatar/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).lean();
    if (!user || !user.profilePhotoFileId) {
      return res.status(404).json({ success: false, message: 'No profile photo.' });
    }

    const db     = mongoose.connection.db;
    const bucket = new GridFSBucket(db);
    res.set('Content-Type', user.profilePhotoContentType || 'image/jpeg');
    // Avatars are user-editable and we reuse a stable path (/avatar/:userId),
    // so disable browser/proxy caching to ensure profile photo updates show instantly.
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(user.profilePhotoFileId));
    stream.on('error', (err) => {
      if (res.headersSent) return res.end();
      res.status(err?.code === 'ENOENT' ? 404 : 500).json({ success: false, message: 'Profile photo unavailable.' });
    });
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/v1/auth/social-links — update Instagram / TikTok / Facebook handles
function normaliseHandle(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (trimmed.length > 200) return trimmed.slice(0, 200);
  return trimmed;
}

router.put('/social-links', protect, async (req, res) => {
  try {
    const { instagram, tiktok, facebook } = req.body || {};
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (!user.socialLinks) user.socialLinks = { instagram: null, tiktok: null, facebook: null };
    if (instagram !== undefined) user.socialLinks.instagram = normaliseHandle(instagram);
    if (tiktok    !== undefined) user.socialLinks.tiktok    = normaliseHandle(tiktok);
    if (facebook  !== undefined) user.socialLinks.facebook  = normaliseHandle(facebook);

    await user.save();
    res.json({ success: true, data: { socialLinks: user.socialLinks } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
