/**
 * seedWorkouts.js — Fast seed for Workout + ProgramDay documents
 *
 * Uses S3 URLs directly from the JSON files (no video download needed).
 * Safe to re-run — upserts by title + stripe_product_id.
 *
 * Usage:
 *   node scripts/seedWorkouts.js
 */

'use strict';

const path     = require('path');
const mongoose = require('mongoose');
const Workout  = require('../src/models/Workout');
const ProgramDay = require('../src/models/ProgramDay');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const PROD_BEGINNER = 'sparkd_sazon_product_1';
const PROD_ADVANCED = 'sparkd_sazon_product_2';

const DOW_NAME = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ── Helpers ──────────────────────────────────────────────────────────────────

function getExerciseIdentity(ex) {
  if (ex.video) return `video:${ex.video}`;
  return `title:${ex.title}`;
}

function buildPlanFromJson(exercises) {
  const plan = new Map();
  let maxWeek = 0;

  for (const ex of exercises) {
    if (!Number.isInteger(ex.week) || ex.week <= 0) continue;
    if (!Number.isInteger(ex.day) || ex.day < 1 || ex.day > 7) continue;
    const key = `${ex.week}-${ex.day}`;
    const current = plan.get(key) || [];
    current.push(ex);
    plan.set(key, current);
    maxWeek = Math.max(maxWeek, ex.week);
  }

  for (const dayExercises of plan.values()) {
    dayExercises.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  return { plan, maxWeek };
}

function chunkCycled(exercises, size, numChunks) {
  const chunks = [];
  for (let i = 0; i < numChunks; i++) {
    const chunk = [];
    for (let j = 0; j < size; j++) {
      chunk.push(exercises[(i * size + j) % exercises.length]);
    }
    chunks.push(chunk);
  }
  return chunks;
}

async function upsertWorkouts(jsonFile) {
  const exercises = require(jsonFile);
  let created = 0, updated = 0;

  for (const ex of exercises) {
    // Use source_video_url as unique key when present (matches the DB index),
    // otherwise fall back to title + product — this avoids duplicate key errors.
    const filter = ex.video
      ? { source_video_url: ex.video }
      : { title: ex.title, stripe_product_id: ex.stripe_product_id };

    const doc = {
      title:               ex.title,
      body_part:           ex.body_part   || '',
      category:            ex.category    || '',
      muscle_group:        ex.muscle_group || '',
      section:             ex.section     || 'strength',
      sets:                ex.sets        || null,
      reps:                ex.reps        || null,
      reps_note:           ex.reps_note   || '',
      stripe_product_id:   ex.stripe_product_id,
      tags:                ex.tags        || [],
    };

    if (ex.video) doc.source_video_url = ex.video;
    if (ex.thumbnail) doc.source_thumbnail_url = ex.thumbnail;

    const update = { $set: doc };
    if (!ex.video) update.$unset = { ...(update.$unset || {}), source_video_url: '' };
    if (!ex.thumbnail) update.$unset = { ...(update.$unset || {}), source_thumbnail_url: '' };

    const existing = await Workout.findOne(filter);
    await Workout.findOneAndUpdate(filter, update, { upsert: true, new: true });
    if (existing) updated++; else created++;
  }

  console.log(`  ${created} created, ${updated} updated`);
  return exercises;
}

async function seedProgramDays({ productId, totalWeeks, workoutDows, exercisesPerDay, estMinutes, planFromJson }) {
  const exercises = await Workout.find({ stripe_product_id: productId }).lean();
  if (exercises.length === 0) {
    console.log(`  ⚠️  No exercises found for ${productId}`);
    return;
  }
  console.log(`  Found ${exercises.length} exercises → building schedule…`);

  const byIdentity = new Map();
  for (const exercise of exercises) {
    if (exercise.source_video_url) {
      byIdentity.set(`video:${exercise.source_video_url}`, exercise._id);
    }
    byIdentity.set(`title:${exercise.title}`, exercise._id);
  }

  const hasJsonPlan = Boolean(planFromJson?.plan?.size);
  const workoutDowSet = hasJsonPlan ? null : new Set(workoutDows);
  const workoutDaysCount = hasJsonPlan ? 0 : totalWeeks * workoutDows.length;
  const sessions = hasJsonPlan ? [] : chunkCycled(exercises, exercisesPerDay, workoutDaysCount);
  let sessionIdx = 0;

  let dayIndex = 1, created = 0, updated = 0;

  for (let week = 1; week <= totalWeeks; week++) {
    for (let dow = 1; dow <= 7; dow++) {
      let exerciseIds = [];
      let label;
      let isWorkout;

      if (hasJsonPlan) {
        const dayExercises = planFromJson.plan.get(`${week}-${dow}`) || [];
        exerciseIds = dayExercises.map((ex) => byIdentity.get(getExerciseIdentity(ex))).filter(Boolean);
        isWorkout = exerciseIds.length > 0;
        label = isWorkout
          ? `Week ${week} · ${DOW_NAME[dow]} · Workout`
          : `Week ${week} · ${DOW_NAME[dow]} · Rest Day`;
      } else {
        isWorkout = workoutDowSet.has(dow);
        label = isWorkout
          ? `Week ${week} · ${DOW_NAME[dow]} · Session ${sessionIdx + 1}`
          : `Week ${week} · ${DOW_NAME[dow]} · Rest Day`;

        exerciseIds = isWorkout
          ? sessions[sessionIdx].map((e) => e._id)
          : [];
      }

      const filter = { stripe_product_id: productId, day_index: dayIndex };
      const existing = await ProgramDay.findOne(filter);
      await ProgramDay.findOneAndUpdate(
        filter,
        {
          stripe_product_id: productId,
          day_index: dayIndex,
          week_number: week,
          day_of_week: dow,
          label,
          rest_day: !isWorkout,
          exercise_ids: exerciseIds,
          estimated_minutes: isWorkout ? estMinutes : 0,
        },
        { upsert: true, new: true }
      );

      if (existing) updated++; else created++;
      if (isWorkout) sessionIdx++;
      dayIndex++;
    }
  }

  console.log(`  Days: ${created} created, ${updated} updated`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // ── Beginner Shred (4 weeks) ──────────────────────────────────────────────
  console.log('── Beginner Shred (4 weeks, mapped from JSON week/day) ──');
  const beginnerJson = await upsertWorkouts(path.join(__dirname, 'new-4week-workouts.json'));
  const beginnerPlan = buildPlanFromJson(beginnerJson);
  await seedProgramDays({
    productId:       PROD_BEGINNER,
    totalWeeks:      beginnerPlan.maxWeek || 4,
    workoutDows:     [1, 3, 5],   // Mon, Wed, Fri
    exercisesPerDay: 6,
    estMinutes:      35,
    planFromJson:    beginnerPlan,
  });
  console.log('  ✅ Done\n');

  // ── Advanced Shred (8 weeks) ──────────────────────────────────────────────
  console.log('── Advanced Shred (8 weeks, Mon/Tue/Thu/Fri) ──');
  await upsertWorkouts(path.join(__dirname, '8week-workouts.json'));
  await seedProgramDays({
    productId:       PROD_ADVANCED,
    totalWeeks:      8,
    workoutDows:     [1, 2, 4, 5], // Mon, Tue, Thu, Fri
    exercisesPerDay: 8,
    estMinutes:      50,
  });
  console.log('  ✅ Done\n');

  // ── Express (no program days, just exercises) ─────────────────────────────
  console.log('── 30 Min Express (free) ──');
  await upsertWorkouts(path.join(__dirname, 'express-workouts.json'));
  const expCount = await Workout.countDocuments({ stripe_product_id: 'sparkd_sazon_product_6' });
  console.log(`  ${expCount} express exercises in DB`);
  console.log('  ✅ Done\n');

  // ── Summary ───────────────────────────────────────────────────────────────
  const bDays = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const aDays = await ProgramDay.countDocuments({ stripe_product_id: PROD_ADVANCED });
  const bEx   = await Workout.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const aEx   = await Workout.countDocuments({ stripe_product_id: PROD_ADVANCED });
  const eEx   = await Workout.countDocuments({ stripe_product_id: 'sparkd_sazon_product_6' });
  console.log('── Final DB counts ──');
  console.log(`  Beginner Shred: ${bEx} exercises, ${bDays} program days`);
  console.log(`  Advanced Shred: ${aEx} exercises, ${aDays} program days`);
  console.log(`  Express:        ${eEx} exercises`);

  await mongoose.disconnect();
  console.log('\n✅ Seed complete.');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
