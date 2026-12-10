'use strict';

/**
 * migrateExpressWorkouts.js
 *
 * Fully re-seeds the 30 Min Express workout product.
 *
 * What it does:
 *   1. Deletes all WorkoutProductConfig rows for sparkd_sazon_product_6
 *   2. Deletes all Workout docs whose source_video_url is in express-workouts.json
 *      (or that were previously tagged to this product)
 *   3. Upserts Workout docs from express-workouts.json (keyed on source_video_url)
 *   4. Creates WorkoutProductConfig rows in JSON order so the
 *      GET /api/v1/workouts?product=… endpoint returns them in the right sequence
 *
 * Usage:
 *   node scripts/migrateExpressWorkouts.js
 */

const path = require('path');
const mongoose = require('mongoose');
const Workout              = require('../src/models/Workout');
const WorkoutProductConfig = require('../src/models/WorkoutProductConfig');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const EXPRESS_PRODUCT_ID = 'sparkd_sazon_product_6';

async function run() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  const exercises = require('./express-workouts.json');

  // ── Step 1: wipe WorkoutProductConfig for this product ──────────────────────
  const { deletedCount: cfgDeleted } = await WorkoutProductConfig.deleteMany({
    stripe_product_id: EXPRESS_PRODUCT_ID,
  });
  console.log(`Deleted ${cfgDeleted} WorkoutProductConfig rows for ${EXPRESS_PRODUCT_ID}`);

  // ── Step 2: wipe Workout docs owned by this product ──────────────────────────
  const { deletedCount: exDeleted } = await Workout.deleteMany({
    stripe_product_id: EXPRESS_PRODUCT_ID,
  });
  console.log(`Deleted ${exDeleted} Workout docs for ${EXPRESS_PRODUCT_ID}`);

  // ── Step 3: upsert Workout docs (keyed on source_video_url) ──────────────────
  const workoutIds = [];

  for (const [i, ex] of exercises.entries()) {
    const filter = ex.video
      ? { source_video_url: ex.video }
      : { title: ex.title.trim(), stripe_product_id: EXPRESS_PRODUCT_ID };

    const doc = await Workout.findOneAndUpdate(
      filter,
      {
        $set: {
          title:                ex.title.trim(),
          body_part:            ex.body_part    || '',
          category:             ex.category     || '',
          muscle_group:         ex.muscle_group || '',
          section:              ex.section      || 'strength',
          stripe_product_id:    EXPRESS_PRODUCT_ID,
          source_video_url:     ex.video        || undefined,
          source_thumbnail_url: ex.thumbnail    || undefined,
          tags:                 [],
        },
      },
      { upsert: true, new: true }
    );

    workoutIds.push({
      workout_id: doc._id,
      section:    ex.section || 'strength',
      sets:       ex.sets    ?? null,
      reps:       ex.reps    ?? null,
      reps_note:  ex.reps_note || '',
      order:      i + 1,
      title:      ex.title,
    });

    console.log(`  [${i + 1}] Upserted: ${ex.title} (${ex.section})`);
  }

  // ── Step 4: seed WorkoutProductConfig in JSON order ───────────────────────
  for (const cfg of workoutIds) {
    await WorkoutProductConfig.create({
      stripe_product_id: EXPRESS_PRODUCT_ID,
      workout_id:        cfg.workout_id,
      section:           cfg.section,
      sets:              cfg.sets,
      reps:              cfg.reps,
      reps_note:         cfg.reps_note,
      order:             cfg.order,
    });
    console.log(`  [order ${cfg.order}] Config created: ${cfg.title}`);
  }

  console.log(
    `\nDone. Seeded ${workoutIds.length} exercises for 30 Min Express (${EXPRESS_PRODUCT_ID}).`
  );
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
