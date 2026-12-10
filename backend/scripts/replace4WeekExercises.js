/**
 * replace4WeekExercises.js
 *
 * Replace the 4-week (Beginner Shred) exercise library from a JSON file,
 * remove old exercises not present in the new list, and reseed ProgramDay.
 *
 * Usage:
 *   node scripts/replace4WeekExercises.js [jsonFile]
 *
 * Example:
 *   node scripts/replace4WeekExercises.js scripts/new-4week-workouts.json
 */

'use strict';

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Workout = require('../src/models/Workout');
const ProgramDay = require('../src/models/ProgramDay');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const PROD_BEGINNER = 'sparkd_sazon_product_1';
const DOW_NAME = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function readJson(filePath) {
  const absolutePath = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`JSON file not found: ${absolutePath}`);
  }

  const content = fs.readFileSync(absolutePath, 'utf8');
  const data = JSON.parse(content);

  if (!Array.isArray(data)) {
    throw new Error('Expected a JSON array of exercises.');
  }

  return { absolutePath, data };
}

function normalizeExercise(ex) {
  const normalized = {
    title: ex.title,
    body_part: ex.body_part || '',
    category: ex.category || '',
    muscle_group: ex.muscle_group || '',
    section: ex.section || 'strength',
    sets: ex.sets || null,
    reps: ex.reps || null,
    reps_note: ex.reps_note || '',
    stripe_product_id: PROD_BEGINNER,
    tags: ex.tags || [],
  };

  if (ex.video) normalized.source_video_url = ex.video;
  if (ex.thumbnail) normalized.source_thumbnail_url = ex.thumbnail;

  return normalized;
}

function buildUpdateOps(normalized) {
  const update = { $set: { ...normalized } };

  if (!normalized.source_video_url) {
    delete update.$set.source_video_url;
    update.$unset = { ...(update.$unset || {}), source_video_url: '' };
  }

  if (!normalized.source_thumbnail_url) {
    delete update.$set.source_thumbnail_url;
    update.$unset = { ...(update.$unset || {}), source_thumbnail_url: '' };
  }

  return update;
}

function getExerciseIdentity(ex) {
  if (ex.video) return `video:${ex.video}`;
  return `title:${ex.title}`;
}

function buildPlanFromJson(data) {
  const plan = new Map();
  let maxWeek = 0;

  for (const ex of data) {
    if (!Number.isInteger(ex.week) || ex.week <= 0) {
      throw new Error(`Invalid week on exercise "${ex.title}". Expected positive integer.`);
    }
    if (!Number.isInteger(ex.day) || ex.day < 1 || ex.day > 7) {
      throw new Error(`Invalid day on exercise "${ex.title}". Expected integer from 1-7.`);
    }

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

async function reseedProgramDays(data) {
  const { plan, maxWeek } = buildPlanFromJson(data);

  const exercises = await Workout.find({ stripe_product_id: PROD_BEGINNER })
    .select('_id title source_video_url')
    .lean();
  if (exercises.length === 0) {
    throw new Error('No Beginner Shred exercises found after replacement.');
  }

  const byIdentity = new Map();
  for (const exercise of exercises) {
    if (exercise.source_video_url) {
      byIdentity.set(`video:${exercise.source_video_url}`, exercise._id);
    }
    byIdentity.set(`title:${exercise.title}`, exercise._id);
  }

  let dayIndex = 1;
  for (let week = 1; week <= maxWeek; week++) {
    for (let dow = 1; dow <= 7; dow++) {
      const key = `${week}-${dow}`;
      const dayExercises = plan.get(key) || [];
      const exerciseIds = dayExercises
        .map((ex) => {
          const id = byIdentity.get(getExerciseIdentity(ex));
          if (!id) {
            throw new Error(
              `Could not map exercise "${ex.title}" (week ${week}, day ${dow}) to Workout document.`
            );
          }
          return id;
        });

      const isWorkout = exerciseIds.length > 0;
      const label = isWorkout
        ? `Week ${week} · ${DOW_NAME[dow]} · Workout`
        : `Week ${week} · ${DOW_NAME[dow]} · Rest Day`;

      await ProgramDay.findOneAndUpdate(
        { stripe_product_id: PROD_BEGINNER, day_index: dayIndex },
        {
          stripe_product_id: PROD_BEGINNER,
          day_index: dayIndex,
          week_number: week,
          day_of_week: dow,
          label,
          rest_day: !isWorkout,
          exercise_ids: exerciseIds,
          estimated_minutes: isWorkout ? 35 : 0,
        },
        { upsert: true, new: true }
      );

      dayIndex++;
    }
  }

  await ProgramDay.deleteMany({
    stripe_product_id: PROD_BEGINNER,
    day_index: { $gt: maxWeek * 7 },
  });
}

async function main() {
  const jsonArg = process.argv[2] || 'scripts/new-4week-workouts.json';
  const { absolutePath, data } = readJson(jsonArg);

  if (data.length === 0) {
    throw new Error('Input JSON has no exercises.');
  }

  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(`📄 Using file: ${absolutePath}`);

  const incomingVideos = new Set();
  const incomingTitles = new Set();

  let created = 0;
  let updated = 0;

  for (const ex of data) {
    const normalized = normalizeExercise(ex);

    if (!normalized.title) {
      throw new Error('Each exercise must include a title.');
    }

    const filter = normalized.source_video_url
      ? { source_video_url: normalized.source_video_url }
      : { title: normalized.title, stripe_product_id: PROD_BEGINNER };

    const existing = await Workout.findOne(filter);
    await Workout.findOneAndUpdate(filter, buildUpdateOps(normalized), {
      upsert: true,
      new: true,
    });

    if (existing) updated++;
    else created++;

    if (normalized.source_video_url) incomingVideos.add(normalized.source_video_url);
    incomingTitles.add(normalized.title);
  }

  const existingBeginner = await Workout.find({ stripe_product_id: PROD_BEGINNER })
    .select('_id title source_video_url')
    .lean();

  const staleIds = existingBeginner
    .filter((w) => {
      if (w.source_video_url) return !incomingVideos.has(w.source_video_url);
      return !incomingTitles.has(w.title);
    })
    .map((w) => w._id);

  const deleteResult = staleIds.length
    ? await Workout.deleteMany({ _id: { $in: staleIds } })
    : { deletedCount: 0 };

  await reseedProgramDays(data);

  const finalExerciseCount = await Workout.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const finalProgramDays = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });

  console.log('\n── 4-Week replacement complete ──');
  console.log(`Created: ${created}`);
  console.log(`Updated: ${updated}`);
  console.log(`Deleted old exercises: ${deleteResult.deletedCount || 0}`);
  console.log(`Final Beginner exercises: ${finalExerciseCount}`);
  console.log(`Final Beginner program days: ${finalProgramDays}`);

  await mongoose.disconnect();
  console.log('\n✅ Done.');
}

main().catch(async (err) => {
  console.error('Fatal:', err.message);
  try {
    await mongoose.disconnect();
  } catch (disconnectError) {
    console.error('Disconnect error:', disconnectError.message);
  }
  process.exit(1);
});
