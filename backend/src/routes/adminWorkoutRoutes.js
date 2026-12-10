'use strict';

/**
 * adminWorkoutRoutes.js
 *
 * Internal-only endpoints for managing the three workout products:
 *   - Express 30-Min  : sparkd_sazon_product_6  (single session)
 *   - Beginner Shred  : sparkd_sazon_product_1  (4-week program)
 *   - Advanced Shred  : sparkd_sazon_product_2  (8-week program)
 *
 * All routes require the x-internal-api-key header.
 *
 * Mounted at: /api/v1/admin/workout-products
 *
 * ── Exercise management (all products) ────────────────────────────────────
 *   GET    /:product_id/exercises               — list all exercises
 *   POST   /:product_id/exercises               — upsert an exercise
 *   PATCH  /:product_id/exercises/:exercise_id  — update exercise fields
 *   DELETE /:product_id/exercises/:exercise_id  — delete exercise
 *
 * ── Single-session sync (Express 30-Min only) ─────────────────────────────
 *   POST   /:product_id/exercises/sync          — full resync from JSON body
 *                                                 (mirrors migrateExpressWorkouts.js)
 *
 * ── Schedule management (Beginner / Advanced only) ────────────────────────
 *   GET    /:product_id/schedule                — full schedule (by week)
 *   PATCH  /:product_id/schedule/:day_index     — update one day's exercise list
 *   POST   /:product_id/schedule/rebuild        — rebuild ProgramDays from JSON body
 *
 * ── Overview ──────────────────────────────────────────────────────────────
 *   GET    /                                    — all products, counts, health
 */

const express  = require('express');
const router   = express.Router();
const mongoose = require('mongoose');
const Workout              = require('../models/Workout');
const ProgramDay           = require('../models/ProgramDay');
const WorkoutProductConfig = require('../models/WorkoutProductConfig');

// ─── constants ───────────────────────────────────────────────────────────────

const PRODUCTS = {
  express:  'sparkd_sazon_product_6',
  beginner: 'sparkd_sazon_product_1',
  advanced: 'sparkd_sazon_product_2',
};

const MULTI_WEEK_PRODUCTS    = new Set([PRODUCTS.beginner, PRODUCTS.advanced]);
const SINGLE_SESSION_PRODUCTS = new Set([PRODUCTS.express]);
const ALLOWED_PRODUCTS        = new Set(Object.values(PRODUCTS));
const DOW_NAMES               = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ─── auth middleware ──────────────────────────────────────────────────────────

function requireInternalApiKey(req, res, next) {
  const expectedKey = process.env.INTERNAL_API_KEY;
  if (!expectedKey) {
    return res.status(503).json({ success: false, message: 'INTERNAL_API_KEY not configured' });
  }
  const key = req.header('x-internal-api-key');
  if (!key || key !== expectedKey) {
    return res.status(401).json({ success: false, message: 'Invalid internal API key' });
  }
  next();
}

router.use(requireInternalApiKey);

// ─── product guard middleware ─────────────────────────────────────────────────

function requireKnownProduct(req, res, next) {
  const { product_id } = req.params;
  if (!ALLOWED_PRODUCTS.has(product_id)) {
    return res.status(400).json({
      success: false,
      message: `Unknown product_id. Must be one of: ${[...ALLOWED_PRODUCTS].join(', ')}`,
    });
  }
  next();
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function exerciseFields() {
  return 'title body_part category muscle_group section sets reps reps_note ' +
         'stripe_product_id source_video_url source_thumbnail_url ' +
         'video_file_id thumbnail_file_id video_content_type thumbnail_content_type ' +
         'duration_seconds tags createdAt updatedAt';
}

function buildExerciseUpdate(body) {
  const allowed = [
    'title', 'body_part', 'category', 'muscle_group', 'section',
    'sets', 'reps', 'reps_note', 'duration_seconds', 'tags',
    'source_video_url', 'source_thumbnail_url',
    'video_content_type', 'thumbnail_content_type',
  ];
  const $set   = {};
  const $unset = {};

  for (const field of allowed) {
    if (!(field in body)) continue;
    const val = body[field];
    if (val === null || val === '') {
      $unset[field] = '';
    } else {
      $set[field] = val;
    }
  }

  return { $set, ...(Object.keys($unset).length ? { $unset } : {}) };
}

async function syncProgramDayForProduct(productId) {
  // Re-read all exercises for this product and rebuild ProgramDays from their tags.
  // Tags follow the format week_X_day_Y.
  const exercises = await Workout.find({ stripe_product_id: productId })
    .select('_id title source_video_url tags')
    .lean();

  if (!exercises.length) return { days_rebuilt: 0 };

  // Build plan: "week-dow" → ordered list of exercise IDs.
  // An exercise may appear in multiple slots (tags). We accumulate all of them.
  const plan    = new Map();  // "week-dow" → Set<exerciseId>
  let maxWeek   = 0;

  for (const ex of exercises) {
    for (const tag of ex.tags || []) {
      const m = tag.match(/^week_(\d+)_day_(\d+)$/);
      if (!m) continue;
      const week = parseInt(m[1], 10);
      const dow  = parseInt(m[2], 10);
      const key  = `${week}-${dow}`;
      if (!plan.has(key)) plan.set(key, []);
      plan.get(key).push(ex._id);
      if (week > maxWeek) maxWeek = week;
    }
  }

  if (maxWeek === 0) return { days_rebuilt: 0 };

  let dayIndex = 1;
  let rebuilt  = 0;

  for (let week = 1; week <= maxWeek; week++) {
    for (let dow = 1; dow <= 7; dow++) {
      const key         = `${week}-${dow}`;
      const exerciseIds = plan.get(key) || [];
      const isWorkout   = exerciseIds.length > 0;
      const label       = isWorkout
        ? `Week ${week} · ${DOW_NAMES[dow]} · Workout`
        : `Week ${week} · ${DOW_NAMES[dow]} · Rest Day`;

      await ProgramDay.findOneAndUpdate(
        { stripe_product_id: productId, day_index: dayIndex },
        {
          stripe_product_id: productId,
          day_index, week_number: week, day_of_week: dow,
          label, rest_day: !isWorkout,
          exercise_ids: exerciseIds,
          estimated_minutes: isWorkout ? 35 : 0,
        },
        { upsert: true, new: true }
      );

      dayIndex++;
      rebuilt++;
    }
  }

  await ProgramDay.deleteMany({
    stripe_product_id: productId,
    day_index:         { $gt: maxWeek * 7 },
  });

  return { days_rebuilt: rebuilt, weeks: maxWeek };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /  — overview of all three products
// ─────────────────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const productIds = Object.values(PRODUCTS);

    const [exerciseCounts, dayCounts] = await Promise.all([
      Workout.aggregate([
        { $match: { stripe_product_id: { $in: productIds } } },
        { $group: { _id: '$stripe_product_id', count: { $sum: 1 } } },
      ]),
      ProgramDay.aggregate([
        { $match: { stripe_product_id: { $in: productIds } } },
        { $group: { _id: '$stripe_product_id', days: { $sum: 1 }, max_week: { $max: '$week_number' } } },
      ]),
    ]);

    const exMap  = Object.fromEntries(exerciseCounts.map((c) => [c._id, c.count]));
    const dayMap = Object.fromEntries(dayCounts.map((c) => [c._id, c]));

    const data = [
      { name: '30-Min Express',  product_id: PRODUCTS.express,  type: 'single_session' },
      { name: 'Beginner Shred',  product_id: PRODUCTS.beginner, type: 'multi_week' },
      { name: 'Advanced Shred',  product_id: PRODUCTS.advanced, type: 'multi_week' },
    ].map((p) => ({
      ...p,
      exercise_count:  exMap[p.product_id]  ?? 0,
      program_days:    dayMap[p.product_id]?.days     ?? 0,
      weeks:           dayMap[p.product_id]?.max_week ?? 0,
    }));

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /:product_id/exercises  — list all exercises for a product
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:product_id/exercises', requireKnownProduct, async (req, res) => {
  try {
    const { product_id } = req.params;
    const { section, week, day } = req.query;

    const filter = { stripe_product_id: product_id };

    // Optional filter by section
    if (section) filter.section = section;

    // Optional filter by week/day tag
    if (week || day) {
      const tagPattern = [];
      if (week && day) tagPattern.push(`week_${week}_day_${day}`);
      else if (week)   tagPattern.push(new RegExp(`^week_${week}_day_`));
      else             tagPattern.push(new RegExp(`_day_${day}$`));

      filter.tags = { $in: tagPattern };
    }

    const exercises = await Workout.find(filter)
      .select(exerciseFields())
      .sort({ section: 1, createdAt: 1 })
      .lean();

    res.json({ success: true, count: exercises.length, data: exercises });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /:product_id/exercises  — create or upsert an exercise
//
// Body:
//   title*            string
//   source_video_url  string   (used as unique key when present)
//   source_thumbnail_url string
//   body_part         string
//   category          string
//   muscle_group      string
//   section           string   warmup | strength | cooldown
//   sets              number
//   reps              number
//   reps_note         string
//   tags              string[] e.g. ["week_1_day_1","week_1_day_5"]
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:product_id/exercises', requireKnownProduct, async (req, res) => {
  try {
    const { product_id } = req.params;
    const body = req.body || {};

    if (!body.title) {
      return res.status(400).json({ success: false, message: 'title is required' });
    }

    const filter = body.source_video_url
      ? { source_video_url: body.source_video_url }
      : { title: body.title.trim(), stripe_product_id: product_id };

    const setFields = {
      title:             body.title.trim(),
      stripe_product_id: product_id,
      body_part:         body.body_part    || '',
      category:          body.category     || '',
      muscle_group:      body.muscle_group || '',
      section:           body.section      || 'strength',
      sets:              body.sets         ?? null,
      reps:              body.reps         ?? null,
      reps_note:         body.reps_note    || '',
      tags:              body.tags         || [],
    };

    if (body.source_video_url)     setFields.source_video_url     = body.source_video_url;
    if (body.source_thumbnail_url) setFields.source_thumbnail_url = body.source_thumbnail_url;

    const existing = await Workout.findOne(filter).lean();
    const doc = await Workout.findOneAndUpdate(
      filter,
      { $set: setFields },
      { upsert: true, new: true }
    );

    // For single-session products (e.g. Express 30-Min) also keep
    // WorkoutProductConfig in sync so the public endpoint shows it.
    if (SINGLE_SESSION_PRODUCTS.has(product_id)) {
      // Determine the next order position if this is a new exercise
      let order = body.order ?? null;
      if (order === null) {
        const lastCfg = await WorkoutProductConfig.findOne({ stripe_product_id: product_id })
          .sort({ order: -1 })
          .select('order')
          .lean();
        order = (lastCfg?.order ?? 0) + 1;
      }

      await WorkoutProductConfig.findOneAndUpdate(
        { stripe_product_id: product_id, workout_id: doc._id },
        {
          $set: {
            stripe_product_id: product_id,
            workout_id:        doc._id,
            section:           body.section   || doc.section || 'strength',
            sets:              body.sets       ?? doc.sets   ?? null,
            reps:              body.reps       ?? doc.reps   ?? null,
            reps_note:         body.reps_note  ?? doc.reps_note ?? '',
            order,
          },
        },
        { upsert: true, new: true }
      );
    }

    res.status(existing ? 200 : 201).json({
      success: true,
      action:  existing ? 'updated' : 'created',
      data:    doc,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /:product_id/exercises/:exercise_id  — update exercise fields
//
// Supports partial updates. Pass null or "" to clear optional fields.
// Passing tags replaces the entire tags array.
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/:product_id/exercises/:exercise_id', requireKnownProduct, async (req, res) => {
  try {
    const { product_id, exercise_id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(exercise_id)) {
      return res.status(400).json({ success: false, message: 'Invalid exercise_id' });
    }

    const exercise = await Workout.findOne({ _id: exercise_id, stripe_product_id: product_id });
    if (!exercise) {
      return res.status(404).json({ success: false, message: 'Exercise not found for this product' });
    }

    const update = buildExerciseUpdate(req.body || {});
    if (!Object.keys(update.$set || {}).length && !Object.keys(update.$unset || {}).length) {
      return res.status(400).json({ success: false, message: 'No valid fields to update' });
    }

    const updated = await Workout.findByIdAndUpdate(exercise_id, update, { new: true });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /:product_id/exercises/:exercise_id  — remove exercise from product
//
// Deletes the Workout document and removes it from all ProgramDay exercise_ids.
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/:product_id/exercises/:exercise_id', requireKnownProduct, async (req, res) => {
  try {
    const { product_id, exercise_id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(exercise_id)) {
      return res.status(400).json({ success: false, message: 'Invalid exercise_id' });
    }

    const exercise = await Workout.findOne({ _id: exercise_id, stripe_product_id: product_id });
    if (!exercise) {
      return res.status(404).json({ success: false, message: 'Exercise not found for this product' });
    }

    await Promise.all([
      Workout.findByIdAndDelete(exercise_id),
      ProgramDay.updateMany(
        { stripe_product_id: product_id },
        { $pull: { exercise_ids: new mongoose.Types.ObjectId(exercise_id) } }
      ),
      WorkoutProductConfig.deleteMany({ workout_id: exercise_id }),
    ]);

    res.json({ success: true, message: `Deleted "${exercise.title}"` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /:product_id/exercises/sync  — full resync for single-session products
//
// Replaces ALL WorkoutProductConfig rows and Workout docs for this product
// with the exercises provided in the request body (same format as express-workouts.json).
//
// Body: array of exercise objects
//   [{ title, section, sets, reps, reps_note, body_part, category,
//      muscle_group, video (source_video_url), thumbnail (source_thumbnail_url) }, ...]
//
// Steps:
//   1. Delete all WorkoutProductConfig rows for this product
//   2. Delete all Workout docs owned by this product
//   3. Upsert Workout docs (keyed on video URL when present)
//   4. Create WorkoutProductConfig rows in array order
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:product_id/exercises/sync', requireKnownProduct, async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!SINGLE_SESSION_PRODUCTS.has(product_id)) {
      return res.status(400).json({
        success: false,
        message: 'exercises/sync is only for single-session products (e.g. Express 30-Min). ' +
                 'Use schedule/rebuild for multi-week products.',
      });
    }

    const data = req.body;
    if (!Array.isArray(data) || data.length === 0) {
      return res.status(400).json({ success: false, message: 'Body must be a non-empty JSON array' });
    }

    for (const ex of data) {
      if (!ex.title) {
        return res.status(400).json({ success: false, message: 'Every exercise must have a title' });
      }
    }

    // ── Step 1: wipe WorkoutProductConfig ──────────────────────────────────
    const { deletedCount: cfgDeleted } = await WorkoutProductConfig.deleteMany({ stripe_product_id: product_id });

    // ── Step 2: wipe Workout docs for this product ──────────────────────────
    const { deletedCount: exDeleted } = await Workout.deleteMany({ stripe_product_id: product_id });

    // ── Step 3: upsert Workout docs ─────────────────────────────────────────
    let created = 0;
    let updated = 0;
    const configs = [];

    for (const [i, ex] of data.entries()) {
      const videoUrl = ex.video || ex.source_video_url || null;
      const thumbUrl = ex.thumbnail || ex.source_thumbnail_url || null;

      const filter = videoUrl
        ? { source_video_url: videoUrl }
        : { title: ex.title.trim(), stripe_product_id: product_id };

      const setFields = {
        title:             ex.title.trim(),
        stripe_product_id: product_id,
        body_part:         ex.body_part    || '',
        category:          ex.category     || '',
        muscle_group:      ex.muscle_group || '',
        section:           ex.section      || 'strength',
        tags:              [],
      };
      if (videoUrl) setFields.source_video_url     = videoUrl;
      if (thumbUrl) setFields.source_thumbnail_url = thumbUrl;

      const existingDoc = await Workout.findOne(filter).select('_id').lean();
      const doc = await Workout.findOneAndUpdate(filter, { $set: setFields }, { upsert: true, new: true });
      if (existingDoc) updated++; else created++;

      configs.push({
        stripe_product_id: product_id,
        workout_id:        doc._id,
        section:           ex.section   || 'strength',
        sets:              ex.sets      ?? null,
        reps:              ex.reps      ?? null,
        reps_note:         ex.reps_note || '',
        order:             i + 1,
      });
    }

    // ── Step 4: create WorkoutProductConfig rows in order ──────────────────
    await WorkoutProductConfig.insertMany(configs);

    res.json({
      success: true,
      summary: {
        workout_docs_deleted:   exDeleted,
        config_rows_deleted:    cfgDeleted,
        exercises_created:      created,
        exercises_updated:      updated,
        config_rows_created:    configs.length,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /:product_id/schedule  — full program schedule grouped by week
// (multi-week products only)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:product_id/schedule', requireKnownProduct, async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!MULTI_WEEK_PRODUCTS.has(product_id)) {
      return res.status(400).json({
        success: false,
        message: 'Schedule is only available for multi-week products (Beginner/Advanced Shred)',
      });
    }

    const days = await ProgramDay.find({ stripe_product_id: product_id })
      .sort({ day_index: 1 })
      .populate('exercise_ids', exerciseFields())
      .lean();

    // Group by week for easier consumption
    const byWeek = {};
    for (const day of days) {
      const w = day.week_number;
      if (!byWeek[w]) byWeek[w] = [];
      byWeek[w].push(day);
    }

    const weeks = Object.entries(byWeek)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([week_number, days]) => ({ week_number: Number(week_number), days }));

    res.json({
      success: true,
      product_id,
      total_days:  days.length,
      total_weeks: weeks.length,
      data: weeks,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /:product_id/schedule/:day_index  — update one day's exercise list
//
// Body:
//   exercise_ids  ObjectId[]   ordered list of exercise IDs for this day
//   rest_day      boolean      (optional) mark as rest day — clears exercise_ids
//   label         string       (optional) override the day label
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/:product_id/schedule/:day_index', requireKnownProduct, async (req, res) => {
  try {
    const { product_id, day_index } = req.params;
    const idx = parseInt(day_index, 10);

    if (!MULTI_WEEK_PRODUCTS.has(product_id)) {
      return res.status(400).json({ success: false, message: 'Schedule is only available for multi-week products' });
    }

    if (isNaN(idx) || idx < 1) {
      return res.status(400).json({ success: false, message: 'day_index must be a positive integer' });
    }

    const programDay = await ProgramDay.findOne({ stripe_product_id: product_id, day_index: idx });
    if (!programDay) {
      return res.status(404).json({ success: false, message: `Day ${idx} not found for this product` });
    }

    const { exercise_ids, rest_day, label } = req.body || {};
    const $set = {};

    if (typeof rest_day === 'boolean') {
      $set.rest_day     = rest_day;
      $set.exercise_ids = rest_day ? [] : (exercise_ids || []);
    } else if (Array.isArray(exercise_ids)) {
      // Validate all IDs belong to this product
      const validIds = exercise_ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
      const found = await Workout.find({
        _id: { $in: validIds },
        stripe_product_id: product_id,
      }).select('_id').lean();

      if (found.length !== validIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more exercise_ids not found for this product',
        });
      }
      $set.exercise_ids = found.map((e) => e._id);
      $set.rest_day     = found.length === 0;
    }

    if (label) $set.label = label;

    const updated = await ProgramDay.findByIdAndUpdate(
      programDay._id,
      { $set },
      { new: true }
    ).populate('exercise_ids', exerciseFields());

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /:product_id/schedule/rebuild  — rebuild ProgramDays from a JSON body
//
// Accepts the same array format as new-4week-workouts.json:
//   [{ week, day, order, title, video, thumbnail, body_part, category,
//      muscle_group, section }, ...]
//
// Steps:
//   1. Clears WorkoutProductConfig + tags for this product
//   2. Upserts all exercises with week_X_day_Y tags
//   3. Removes exercises no longer in the list
//   4. Rebuilds ProgramDay records
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:product_id/schedule/rebuild', requireKnownProduct, async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!MULTI_WEEK_PRODUCTS.has(product_id)) {
      return res.status(400).json({ success: false, message: 'Rebuild is only for multi-week products' });
    }

    const data = req.body;
    if (!Array.isArray(data) || data.length === 0) {
      return res.status(400).json({ success: false, message: 'Body must be a non-empty JSON array' });
    }

    // Validate entries
    for (const ex of data) {
      if (!ex.title)                          throw Object.assign(new Error(`Missing title`), { status: 400 });
      if (!Number.isInteger(ex.week) || ex.week < 1)  throw Object.assign(new Error(`Invalid week on "${ex.title}"`), { status: 400 });
      if (!Number.isInteger(ex.day)  || ex.day < 1 || ex.day > 7) throw Object.assign(new Error(`Invalid day on "${ex.title}"`), { status: 400 });
    }

    // ── Step 1: clear WorkoutProductConfig + tags ──────────────────────────
    await WorkoutProductConfig.deleteMany({ stripe_product_id: product_id });
    await Workout.updateMany({ stripe_product_id: product_id }, { $set: { tags: [] } });

    // ── Step 2: build per-exercise tag map ────────────────────────────────
    const exerciseMap = new Map(); // identity → { ex (representative), tags: Set }
    for (const ex of data) {
      const key = ex.video ? `video:${ex.video}` : `title:${ex.title.trim().toLowerCase()}`;
      const tag = `week_${ex.week}_day_${ex.day}`;
      if (!exerciseMap.has(key)) exerciseMap.set(key, { ex, tags: new Set() });
      exerciseMap.get(key).tags.add(tag);
    }

    // ── Step 3: upsert exercises ───────────────────────────────────────────
    let created = 0;
    let updated = 0;
    const incomingVideos = new Set();
    const incomingTitles = new Set();

    for (const [, { ex, tags }] of exerciseMap) {
      const tagsArray = Array.from(tags).sort();
      const filter    = ex.video
        ? { source_video_url: ex.video }
        : { title: ex.title.trim(), stripe_product_id: product_id };

      const setFields = {
        title:             ex.title.trim(),
        stripe_product_id: product_id,
        body_part:         ex.body_part    || '',
        category:          ex.category     || '',
        muscle_group:      ex.muscle_group || '',
        section:           ex.section      || 'strength',
        tags:              tagsArray,
      };

      if (ex.video)     setFields.source_video_url     = ex.video;
      if (ex.thumbnail) setFields.source_thumbnail_url = ex.thumbnail;

      const update = { $set: setFields };
      if (!ex.video) update.$unset = { source_video_url: '', source_thumbnail_url: '' };

      const existing = await Workout.findOne(filter).select('_id').lean();
      await Workout.findOneAndUpdate(filter, update, { upsert: true, new: true });
      if (existing) updated++; else created++;

      if (ex.video) incomingVideos.add(ex.video);
      else          incomingTitles.add(ex.title.trim().toLowerCase());
    }

    // ── Step 4: remove stale exercises ────────────────────────────────────
    const allDocs = await Workout.find({ stripe_product_id: product_id }).select('_id title source_video_url').lean();
    const staleIds = allDocs
      .filter((w) => w.source_video_url
        ? !incomingVideos.has(w.source_video_url)
        : !incomingTitles.has((w.title || '').trim().toLowerCase()))
      .map((w) => w._id);

    let deleted = 0;
    if (staleIds.length) {
      await Workout.deleteMany({ _id: { $in: staleIds } });
      await ProgramDay.updateMany(
        { stripe_product_id: product_id },
        { $pull: { exercise_ids: { $in: staleIds } } }
      );
      deleted = staleIds.length;
    }

    // ── Step 5: rebuild ProgramDays ───────────────────────────────────────
    const { days_rebuilt, weeks } = await syncProgramDayForProduct(product_id);

    res.json({
      success: true,
      summary: { created, updated, deleted, days_rebuilt, weeks },
    });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

module.exports = router;
