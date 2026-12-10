'use strict';

/**
 * seedExerciseLibrary.js
 *
 * Upserts every exercise in all-exercises.json into the Workout collection.
 * Does NOT set stripe_product_id — exercises are product-agnostic.
 * Use source_video_url as the deduplication key (matches the unique sparse index).
 *
 * Usage:
 *   node scripts/seedExerciseLibrary.js
 */

const mongoose = require('mongoose');
const Workout = require('../src/models/Workout');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

async function run() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  const exercises = require('./all-exercises.json');
  let created = 0;
  let updated = 0;

  for (const ex of exercises) {
    const videoUrl = ex.video || ex.source_video_url || null;

    const doc = {
      title:                ex.title,
      body_part:            ex.body_part   || '',
      category:             ex.category    || '',
      muscle_group:         ex.muscle_group || '',
      source_video_url:     videoUrl,
      source_thumbnail_url: ex.thumbnail   || null,
      tags:                 ex.tags        || [],
    };

    if (videoUrl) {
      const result = await Workout.findOneAndUpdate(
        { source_video_url: videoUrl },
        { $set: doc },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      if (result.createdAt === result.updatedAt) {
        created++;
      } else {
        updated++;
      }
    } else {
      // No video URL — match by title only
      const existing = await Workout.findOne({ title: ex.title });
      if (existing) {
        await Workout.updateOne({ _id: existing._id }, { $set: doc });
        updated++;
      } else {
        await Workout.create(doc);
        created++;
      }
    }

    console.log(`  ${ex.title}`);
  }

  console.log(`\nDone. Created ${created}, updated ${updated} exercises.`);
  await mongoose.disconnect();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
