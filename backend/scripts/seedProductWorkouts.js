'use strict';

/**
 * seedProductWorkouts.js
 *
 * Reads every file in scripts/product-configs/ and creates/updates
 * WorkoutProductConfig records linking Workout documents to products.
 *
 * Each product-configs/<stripe_product_id>.json is an ordered array of:
 *   { video_url, section, sets, reps, reps_note, order }
 *
 * The script looks up each exercise by source_video_url, then upserts the
 * WorkoutProductConfig record. Exercises not found in the library are skipped
 * with a warning — run seedExerciseLibrary.js first.
 *
 * Usage:
 *   node scripts/seedProductWorkouts.js
 *   node scripts/seedProductWorkouts.js sparkd_sazon_product_6   # single product
 */

const path = require('path');
const fs   = require('fs');
const mongoose = require('mongoose');
const Workout            = require('../src/models/Workout');
const WorkoutProductConfig = require('../src/models/WorkoutProductConfig');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const CONFIG_DIR = path.join(__dirname, 'product-configs');

async function seedProduct(stripeProductId) {
  const configPath = path.join(CONFIG_DIR, `${stripeProductId}.json`);
  if (!fs.existsSync(configPath)) {
    console.warn(`  No config file found: ${configPath}`);
    return;
  }

  const entries = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  console.log(`\nSeeding ${stripeProductId} (${entries.length} exercises)...`);

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const entry of entries) {
    const workout = await Workout.findOne({ source_video_url: entry.video_url });
    if (!workout) {
      console.warn(`  SKIP (not in library): ${entry.video_url}`);
      skipped++;
      continue;
    }

    await WorkoutProductConfig.findOneAndUpdate(
      { stripe_product_id: stripeProductId, workout_id: workout._id },
      {
        $set: {
          section:   entry.section   || 'strength',
          sets:      entry.sets      ?? null,
          reps:      entry.reps      ?? null,
          reps_note: entry.reps_note || '',
          order:     entry.order     ?? 0,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const marker = created + updated === 0 ? 'create' : 'upsert';
    console.log(`  [${entry.section}] ${workout.title}`);
    created++;
  }

  console.log(`  → ${created} upserted, ${skipped} skipped`);
}

async function run() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  const targetProduct = process.argv[2];

  if (targetProduct) {
    await seedProduct(targetProduct);
  } else {
    const files = fs.readdirSync(CONFIG_DIR).filter(f => f.endsWith('.json'));
    for (const f of files) {
      await seedProduct(path.basename(f, '.json'));
    }
  }

  console.log('\nDone.');
  await mongoose.disconnect();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
