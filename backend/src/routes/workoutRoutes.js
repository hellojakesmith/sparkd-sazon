const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const Workout = require('../models/Workout');
const WorkoutProductConfig = require('../models/WorkoutProductConfig');
const User = require('../models/User');
const ProgramDay = require('../models/ProgramDay');
const UserEnrollment = require('../models/UserEnrollment');
const { protect } = require('../middleware/auth');
const Product    = require('../models/Product');
const UserProduct = require('../models/UserProduct');
const mixpanel = require('../config/mixpanel');

function requireInternalApiKey(req, res, next) {
  const expectedKey = process.env.INTERNAL_API_KEY;
  if (!expectedKey) {
    return res.status(503).json({ success: false, message: 'INTERNAL_API_KEY is not configured' });
  }

  const providedKey = req.header('x-internal-api-key');
  if (!providedKey || providedKey !== expectedKey) {
    return res.status(401).json({ success: false, message: 'Invalid internal API key' });
  }

  next();
}

function getProgramImageUrl(req, stripeProductId) {
  if (process.env.PUBLIC_API_BASE_URL) {
    return `${process.env.PUBLIC_API_BASE_URL.replace(/\/$/, '')}/workouts/programs/${stripeProductId}/image`;
  }
  return `${req.protocol}://${req.get('host')}${req.baseUrl}/programs/${stripeProductId}/image`;
}

async function uploadToGridFS({ buffer, filename, contentType, metadata }) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);

  return await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, { contentType, metadata });
    uploadStream.on('finish', () => resolve(uploadStream.id));
    uploadStream.on('error', reject);
    uploadStream.end(buffer);
  });
}

// POST /api/v1/workouts/programs/:stripe_product_id/image — internal upload product image to GridFS
router.post('/programs/:stripe_product_id/image', requireInternalApiKey, async (req, res) => {
  try {
    const { stripe_product_id } = req.params;
    const { image_base64, content_type, filename } = req.body || {};
    if (!image_base64 || typeof image_base64 !== 'string') {
      return res.status(400).json({ success: false, message: 'image_base64 is required' });
    }

    const product = await Product.findOne({ stripe_product_id, type: 'workout' });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Workout product not found' });
    }

    const dataUrlMatch = image_base64.match(/^data:([^;]+);base64,(.+)$/);
    const detectedContentType = dataUrlMatch?.[1];
    const payload = (dataUrlMatch?.[2] || image_base64).replace(/\s/g, '');
    const fileBuffer = Buffer.from(payload, 'base64');
    if (!fileBuffer.length) {
      return res.status(400).json({ success: false, message: 'Invalid image_base64 payload' });
    }

    const nextContentType = content_type || detectedContentType || 'image/jpeg';
    const nextFilename = filename || `${stripe_product_id}-${Date.now()}.jpg`;
    const imageFileId = await uploadToGridFS({
      buffer: fileBuffer,
      filename: nextFilename,
      contentType: nextContentType,
      metadata: { kind: 'product_image', stripe_product_id },
    });

    if (product.image_file_id) {
      try {
        const db = mongoose.connection.db;
        const bucket = new GridFSBucket(db);
        await bucket.delete(product.image_file_id);
      } catch (_) {
        // Non-fatal if old file is already gone.
      }
    }

    const imageUrl = getProgramImageUrl(req, stripe_product_id);
    product.image_file_id = imageFileId;
    product.image_content_type = nextContentType;
    product.image_url = imageUrl;
    await product.save();

    res.json({
      success: true,
      data: {
        stripe_product_id,
        image_file_id: imageFileId,
        image_content_type: nextContentType,
        image_url: imageUrl,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/programs/:stripe_product_id/image — serve program image from GridFS (public)
router.get('/programs/:stripe_product_id/image', async (req, res) => {
  try {
    const { stripe_product_id } = req.params;
    const product = await Product.findOne({ stripe_product_id, type: 'workout' }).lean();
    if (!product || !product.image_file_id) {
      return res.status(404).json({ success: false, message: 'Program image not found' });
    }

    const db = mongoose.connection.db;
    const bucket = new GridFSBucket(db);
    res.set('Content-Type', product.image_content_type || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=86400');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');

    const stream = bucket.openDownloadStream(product.image_file_id);
    stream.on('error', () => res.status(404).json({ success: false, message: 'File not found in GridFS' }));
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/programs — program catalog with user access + exercise counts
router.get('/programs', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    // Load visible workout products from DB, sorted
    const products = await Product.find({ type: 'workout', visible: true, is_active: true }).sort({ sort_order: 1 }).lean();

    // What has this user purchased? (includes free by default)
    const userProductIds = new Set(user?.purchased_workout_products ?? ['sparkd_sazon_product_6']);

    // Count exercises per product — prefer WorkoutProductConfig (new arch), fall back to Workout.stripe_product_id
    const configCounts = await WorkoutProductConfig.aggregate([
      { $group: { _id: '$stripe_product_id', count: { $sum: 1 } } },
    ]);
    const configCountMap = Object.fromEntries(configCounts.map((c) => [c._id, c.count]));

    const legacyCounts = await Workout.aggregate([
      { $match: { stripe_product_id: { $exists: true, $ne: null } } },
      { $group: { _id: '$stripe_product_id', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(legacyCounts.map((c) => [c._id, c.count]));
    // WorkoutProductConfig counts win where present
    Object.assign(countMap, configCountMap);

    const programs = products.map((p) => ({
      ...p,
      unlocked: p.purchase_type === 'free' || userProductIds.has(p.stripe_product_id),
      exercise_count: countMap[p.stripe_product_id] ?? 0,
    }));

    res.json({ success: true, data: programs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts?product=<stripe_product_id> — exercises for a product (requires access)
router.get('/', protect, async (req, res) => {
  try {
    const { product } = req.query;
    if (!product) {
      return res.status(400).json({ success: false, message: 'product query param required' });
    }

    // Verify access
    const user = await User.findById(req.user.id);
    const userProducts = user?.purchased_workout_products ?? ['sparkd_sazon_product_6'];
    const programDef = await Product.findOne({ stripe_product_id: product });
    const hasAccess = programDef?.purchase_type === 'free' || userProducts.includes(product);

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'Purchase required to access this program' });
    }

    // Try WorkoutProductConfig first (new architecture)
    const configs = await WorkoutProductConfig.find({ stripe_product_id: product })
      .sort({ order: 1 })
      .populate('workout_id', 'title body_part category muscle_group source_video_url source_thumbnail_url video_file_id thumbnail_file_id video_content_type thumbnail_content_type duration_seconds tags')
      .lean();

    let workouts;
    if (configs.length > 0) {
      workouts = configs.map((cfg) => ({
        _id:                  cfg.workout_id._id,
        title:                cfg.workout_id.title,
        body_part:            cfg.workout_id.body_part,
        category:             cfg.workout_id.category,
        muscle_group:         cfg.workout_id.muscle_group,
        section:              cfg.section,
        sets:                 cfg.sets,
        reps:                 cfg.reps,
        reps_note:            cfg.reps_note,
        stripe_product_id:    product,
        duration_seconds:     cfg.workout_id.duration_seconds,
        tags:                 cfg.workout_id.tags,
        source_video_url:     cfg.workout_id.source_video_url,
        source_thumbnail_url: cfg.workout_id.source_thumbnail_url,
        video_file_id:        cfg.workout_id.video_file_id,
        thumbnail_file_id:    cfg.workout_id.thumbnail_file_id,
        order:                cfg.order,
      }));
    } else {
      // Legacy fallback: exercises with stripe_product_id baked in
      workouts = await Workout.find(
        { stripe_product_id: product },
        {
          title: 1, body_part: 1, category: 1, muscle_group: 1,
          section: 1, sets: 1, reps: 1, reps_note: 1,
          stripe_product_id: 1, duration_seconds: 1, tags: 1,
          source_video_url: 1, source_thumbnail_url: 1,
          video_file_id: 1, thumbnail_file_id: 1, createdAt: 1,
        }
      ).sort({ section: 1, createdAt: 1 }).lean();
    }

    res.json({ success: true, data: workouts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/workouts/unlock — grant a user access to a product after Stripe purchase
router.post('/unlock', protect, async (req, res) => {
  try {
    const { stripe_product_id } = req.body;
    if (!stripe_product_id) {
      return res.status(400).json({ success: false, message: 'stripe_product_id required' });
    }

    await User.findByIdAndUpdate(req.user.id, {
      $addToSet: { purchased_workout_products: stripe_product_id },
    });

    res.json({ success: true, message: 'Program unlocked' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/workouts/enroll — start a program (or re-start)
router.post('/enroll', protect, async (req, res) => {
  try {
    const { stripe_product_id, start_date } = req.body;
    if (!stripe_product_id) return res.status(400).json({ success: false, message: 'stripe_product_id required' });

    const startDate = start_date ? new Date(start_date) : new Date();
    startDate.setHours(0, 0, 0, 0);

    const enrollment = await UserEnrollment.findOneAndUpdate(
      { user_id: req.user.id, stripe_product_id },
      { start_date: startDate, is_active: true, completed_day_indices: [], paused_at: null },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/workouts/complete-day — mark a day as complete
router.post('/complete-day', protect, async (req, res) => {
  try {
    const { stripe_product_id, day_index } = req.body;
    const enrollment = await UserEnrollment.findOneAndUpdate(
      { user_id: req.user.id, stripe_product_id },
      { $addToSet: { completed_day_indices: day_index } },
      { new: true }
    );
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    mixpanel.track(req.user, 'workout_day_completed', {
      stripe_product_id,
      day_index,
      totalCompleted: enrollment.completed_day_indices?.length ?? null,
    });
    res.json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/workouts/uncomplete-day — undo a completed day
router.post('/uncomplete-day', protect, async (req, res) => {
  try {
    const { stripe_product_id, day_index } = req.body;
    const enrollment = await UserEnrollment.findOneAndUpdate(
      { user_id: req.user.id, stripe_product_id },
      { $pull: { completed_day_indices: day_index } },
      { new: true }
    );
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    res.json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/schedule/:stripe_product_id — get schedule view for a program
router.get('/schedule/:stripe_product_id', protect, async (req, res) => {
  try {
    const { stripe_product_id } = req.params;

    const enrollment = await UserEnrollment.findOne({ user_id: req.user.id, stripe_product_id });
    if (!enrollment) {
      return res.json({ success: true, data: { enrolled: false, completed_day_indices: [], days: [] } });
    }

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const startDate = new Date(enrollment.start_date);
    startDate.setHours(0, 0, 0, 0);
    const daysSinceStart = Math.floor((now - startDate) / (1000 * 60 * 60 * 24));
    const currentDayIndex = daysSinceStart + 1; // 1-based

    // Load all program days with exercises populated
    const days = await ProgramDay.find({ stripe_product_id })
      .sort({ day_index: 1 })
      .populate(
        'exercise_ids',
        'title muscle_group section sets reps reps_note body_part stripe_product_id ' +
        'source_video_url source_thumbnail_url video_file_id thumbnail_file_id ' +
        'video_content_type thumbnail_content_type duration_seconds tags'
      )
      .lean();

    const completedSet = new Set(enrollment.completed_day_indices);

    const enrichedDays = days.map((day) => ({
      ...day,
      is_today: day.day_index === currentDayIndex,
      is_past:  day.day_index < currentDayIndex,
      is_future: day.day_index > currentDayIndex,
      completed: completedSet.has(day.day_index),
    }));

    res.json({
      success: true,
      data: {
        enrolled: true,
        start_date: enrollment.start_date,
        current_day_index: currentDayIndex,
        completed_day_indices: enrollment.completed_day_indices,
        days: enrichedDays,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/:id — single workout metadata (requires auth)
router.get('/:id', protect, async (req, res) => {
  try {
    const workout = await Workout.findById(req.params.id);
    if (!workout) return res.status(404).json({ success: false, message: 'Workout not found' });
    res.json({ success: true, data: workout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/:id/thumbnail — serve thumbnail: GridFS first, then proxy S3
router.get('/:id/thumbnail', async (req, res) => {
  try {
    const workout = await Workout.findById(req.params.id);
    if (!workout) return res.status(404).json({ success: false, message: 'Workout not found' });

    res.set('Cache-Control', 'public, max-age=86400');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');

    // Serve from GridFS if available
    if (workout.thumbnail_file_id) {
      const db = mongoose.connection.db;
      const bucket = new GridFSBucket(db);
      res.set('Content-Type', workout.thumbnail_content_type || 'image/jpeg');
      const stream = bucket.openDownloadStream(workout.thumbnail_file_id);
      stream.on('error', () => res.status(404).end());
      stream.pipe(res);
      return;
    }

    // Fallback: proxy from S3 with Everfit referer (their bucket requires it)
    if (workout.source_thumbnail_url) {
      const upstream = await fetch(workout.source_thumbnail_url, {
        headers: { Referer: 'https://app.everfit.io/', 'User-Agent': 'Mozilla/5.0' },
      });
      if (!upstream.ok) return res.status(404).end();
      res.set('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
      const buf = await upstream.arrayBuffer();
      return res.end(Buffer.from(buf));
    }

    res.status(404).json({ success: false, message: 'Thumbnail not found' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/workouts/:id/video — stream video: GridFS first, then proxy S3 with range support
router.get('/:id/video', async (req, res) => {
  try {
    const workout = await Workout.findById(req.params.id);
    if (!workout) return res.status(404).json({ success: false, message: 'Video not found' });

    res.set('Cross-Origin-Resource-Policy', 'cross-origin');

    // Serve from GridFS if available
    if (workout.video_file_id) {
      const db = mongoose.connection.db;
      const bucket = new GridFSBucket(db);
      const files = await db.collection('fs.files').find({ _id: workout.video_file_id }).toArray();
      if (files.length) {
        const file = files[0];
        const fileSize = file.length;
        const contentType = workout.video_content_type || 'video/mp4';
        const rangeHeader = req.headers.range;

        if (rangeHeader) {
          const parts = rangeHeader.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
          res.status(206).set({
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=3600',
          });
          const stream = bucket.openDownloadStream(workout.video_file_id, { start, end: end + 1 });
          stream.on('error', () => res.status(404).end());
          stream.pipe(res);
        } else {
          res.set({
            'Content-Length': fileSize,
            'Content-Type': contentType,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=3600',
          });
          const stream = bucket.openDownloadStream(workout.video_file_id);
          stream.on('error', () => res.status(404).end());
          stream.pipe(res);
        }
        return;
      }
    }

    // Fallback: proxy from S3 — pass range header through so seeking works
    if (workout.source_video_url) {
      const upstreamHeaders = {
        Referer: 'https://app.everfit.io/',
        'User-Agent': 'Mozilla/5.0',
      };
      if (req.headers.range) upstreamHeaders['Range'] = req.headers.range;

      const upstream = await fetch(workout.source_video_url, { headers: upstreamHeaders });
      if (!upstream.ok && upstream.status !== 206) return res.status(404).end();

      // Forward relevant headers
      ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((h) => {
        const v = upstream.headers.get(h);
        if (v) res.set(h, v);
      });
      res.set('Cache-Control', 'public, max-age=3600');
      res.status(upstream.status);

      // Stream body
      const { Readable } = require('stream');
      if (upstream.body) {
        Readable.fromWeb(upstream.body).pipe(res);
      } else {
        const buf = await upstream.arrayBuffer();
        res.end(Buffer.from(buf));
      }
      return;
    }

    res.status(404).json({ success: false, message: 'Video not found' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
