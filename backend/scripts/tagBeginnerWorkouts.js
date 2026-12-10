/**
 * tagBeginnerWorkouts.js
 *
 * For the 4-week Beginner Shred product:
 *   1. Clears all tags from every Workout with stripe_product_id = PROD_BEGINNER
 *   2. Reads new-4week-workouts.json and builds a week/day tag map per unique exercise
 *   3. For each unique exercise:
 *        - Looks up by source_video_url first; falls back to title + product
 *        - If found: sets tags (week_X_day_Y for every slot it appears in) and
 *          ensures source_video_url / source_thumbnail_url are stored
 *        - If not found: creates a new Workout document with all data + tags
 *   4. Rebuilds ProgramDay records so the program schedule matches the JSON
 *
 * Usage:
 *   node scripts/tagBeginnerWorkouts.js [path/to/new-4week-workouts.json]
 */

'use strict';

const fs       = require('fs');
const path     = require('path');
const mongoose = require('mongoose');
const Workout              = require('../src/models/Workout');
const ProgramDay           = require('../src/models/ProgramDay');
const WorkoutProductConfig = require('../src/models/WorkoutProductConfig');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const PROD_BEGINNER = 'sparkd_sazon_product_1';
const DOW_NAMES     = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ─── helpers ─────────────────────────────────────────────────────────────────

function readJson(filePath) {
  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);

  const data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('Expected a non-empty JSON array.');
  }
  return { abs, data };
}

/**
 * Returns the lookup key for an exercise.
 * Exercises with a video URL are keyed by that URL (unique DB index).
 * Exercises without a video URL are keyed by their normalised title.
 */
function identity(ex) {
  return ex.video ? `video:${ex.video}` : `title:${ex.title.trim().toLowerCase()}`;
}

function weekDayTag(week, day) {
  return `week_${week}_day_${day}`;
}

// ─── phase 1 : aggregate tags per unique exercise ────────────────────────────

function buildExerciseMap(data) {
  // key  → { representative exercise data, tags: Set }
  const map = new Map();

  for (const ex of data) {
    if (!ex.title) throw new Error(`Exercise missing title (week ${ex.week}, day ${ex.day})`);
    if (!Number.isInteger(ex.week) || ex.week < 1)
      throw new Error(`Invalid week on "${ex.title}"`);
    if (!Number.isInteger(ex.day) || ex.day < 1 || ex.day > 7)
      throw new Error(`Invalid day on "${ex.title}"`);

    const key = identity(ex);
    const tag = weekDayTag(ex.week, ex.day);

    if (!map.has(key)) {
      map.set(key, { ex, tags: new Set() });
    }
    map.get(key).tags.add(tag);
  }

  return map;
}

// ─── phase 2 : build schedule map for ProgramDay rebuild ─────────────────────

function buildPlanFromData(data) {
  const plan = new Map();   // "week-day" → ordered exercise list
  let maxWeek = 0;

  for (const ex of data) {
    const key = `${ex.week}-${ex.day}`;
    if (!plan.has(key)) plan.set(key, []);
    plan.get(key).push(ex);
    if (ex.week > maxWeek) maxWeek = ex.week;
  }

  // sort each day's exercises by their declared order
  for (const list of plan.values()) {
    list.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  return { plan, maxWeek };
}

// ─── phase 3 : upsert exercises + apply tags ─────────────────────────────────

async function upsertExercises(exerciseMap) {
  let created = 0;
  let updated = 0;
  const results = []; // { key, mongoId, tags, title }

  for (const [key, { ex, tags }] of exerciseMap) {
    const tagsArray = Array.from(tags).sort();

    // Build filter
    const filter = ex.video
      ? { source_video_url: ex.video }
      : { title: ex.title.trim(), stripe_product_id: PROD_BEGINNER };

    // Build $set payload
    const setFields = {
      title:             ex.title.trim(),
      body_part:         ex.body_part   || '',
      category:          ex.category    || '',
      muscle_group:      ex.muscle_group || '',
      section:           ex.section     || 'strength',
      stripe_product_id: PROD_BEGINNER,
      tags:              tagsArray,
    };

    if (ex.video)     setFields.source_video_url     = ex.video;
    if (ex.thumbnail) setFields.source_thumbnail_url = ex.thumbnail;

    const update = { $set: setFields };

    // If no video in JSON, don't wipe an existing video URL that may already
    // be stored (only clear when explicitly empty for no-video exercises)
    if (!ex.video) {
      update.$unset = { source_video_url: '', source_thumbnail_url: '' };
    }

    const existing = await Workout.findOne(filter).select('_id').lean();
    const doc = await Workout.findOneAndUpdate(filter, update, {
      upsert: true,
      new: true,
    });

    if (existing) updated++;
    else          created++;

    const tagList = tagsArray.join(', ');
    const status  = existing ? 'updated' : 'created';
    console.log(`  [${status}] "${ex.title}" — tags: ${tagList}`);

    results.push({ key, mongoId: doc._id, tags: tagsArray, title: ex.title.trim(), ex });
  }

  console.log(`\n  Exercises → ${created} created, ${updated} updated`);
  return results;
}

// ─── phase 4 : rebuild ProgramDay records ────────────────────────────────────

async function rebuildProgramDays(data) {
  const { plan, maxWeek } = buildPlanFromData(data);

  // Load all PROD_BEGINNER exercises from DB so we can resolve IDs
  const allExercises = await Workout.find({ stripe_product_id: PROD_BEGINNER })
    .select('_id title source_video_url')
    .lean();

  if (allExercises.length === 0) {
    throw new Error('No Beginner Shred exercises found in DB after upsert phase.');
  }

  // Build lookup: video URL → id  AND  title → id
  const byVideo = new Map();
  const byTitle = new Map();
  for (const e of allExercises) {
    if (e.source_video_url) byVideo.set(e.source_video_url, e._id);
    byTitle.set(e.title.trim().toLowerCase(), e._id);
  }

  let dayIndex = 1;

  for (let week = 1; week <= maxWeek; week++) {
    for (let dow = 1; dow <= 7; dow++) {
      const key         = `${week}-${dow}`;
      const dayExs      = plan.get(key) || [];
      const exerciseIds = [];

      for (const ex of dayExs) {
        const id = ex.video
          ? byVideo.get(ex.video) || byTitle.get(ex.title.trim().toLowerCase())
          : byTitle.get(ex.title.trim().toLowerCase());

        if (!id) {
          throw new Error(
            `Could not map "${ex.title}" (week ${week}, day ${dow}) to a Workout document.`
          );
        }
        exerciseIds.push(id);
      }

      const isWorkout = exerciseIds.length > 0;
      const label     = isWorkout
        ? `Week ${week} · ${DOW_NAMES[dow]} · Workout`
        : `Week ${week} · ${DOW_NAMES[dow]} · Rest Day`;

      await ProgramDay.findOneAndUpdate(
        { stripe_product_id: PROD_BEGINNER, day_index: dayIndex },
        {
          stripe_product_id: PROD_BEGINNER,
          day_index:         dayIndex,
          week_number:       week,
          day_of_week:       dow,
          label,
          rest_day:          !isWorkout,
          exercise_ids:      exerciseIds,
          estimated_minutes: isWorkout ? 35 : 0,
        },
        { upsert: true, new: true }
      );

      dayIndex++;
    }
  }

  // Remove any leftover days beyond the new total
  await ProgramDay.deleteMany({
    stripe_product_id: PROD_BEGINNER,
    day_index:         { $gt: maxWeek * 7 },
  });

  const total = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });
  console.log(`  ProgramDays → ${total} records (${maxWeek} weeks × 7 days)`);
}

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  const jsonArg        = process.argv[2] || 'scripts/new-4week-workouts.json';
  const { abs, data } = readJson(jsonArg);

  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(`📄 File: ${abs}\n`);

  // ── Step 1: clear stale WorkoutProductConfig + existing tags ─────────────
  console.log('── Step 1: Clearing WorkoutProductConfig + existing tags ──');
  const cfgResult = await WorkoutProductConfig.deleteMany({ stripe_product_id: PROD_BEGINNER });
  console.log(`  Deleted ${cfgResult.deletedCount} WorkoutProductConfig record(s)`);
  const clearResult = await Workout.updateMany(
    { stripe_product_id: PROD_BEGINNER },
    { $set: { tags: [] } }
  );
  console.log(`  Cleared tags on ${clearResult.modifiedCount} exercises\n`);

  // ── Step 2: build per-exercise tag map ────────────────────────────────────
  console.log('── Step 2: Building tag map from JSON ──');
  const exerciseMap = buildExerciseMap(data);
  console.log(`  ${exerciseMap.size} unique exercises across ${data.length} JSON entries\n`);

  // ── Step 3: upsert each unique exercise ───────────────────────────────────
  console.log('── Step 3: Upserting exercises + applying tags ──');
  await upsertExercises(exerciseMap);

  // ── Step 3b: delete stale exercises (in DB but not in new JSON) ───────────
  console.log('\n── Step 3b: Removing stale exercises ──');
  const incomingVideos = new Set();
  const incomingTitles = new Set();
  for (const { ex } of exerciseMap.values()) {
    if (ex.video) incomingVideos.add(ex.video);
    else          incomingTitles.add(ex.title.trim().toLowerCase());
  }

  const allBeginnerDocs = await Workout.find({ stripe_product_id: PROD_BEGINNER })
    .select('_id title source_video_url')
    .lean();

  const staleIds = allBeginnerDocs
    .filter((w) => {
      if (w.source_video_url) return !incomingVideos.has(w.source_video_url);
      return !incomingTitles.has((w.title || '').trim().toLowerCase());
    })
    .map((w) => w._id);

  if (staleIds.length) {
    const staleNames = allBeginnerDocs
      .filter((w) => staleIds.some((id) => id.equals(w._id)))
      .map((w) => `"${w.title}"`);
    console.log(`  Removing ${staleIds.length} stale exercise(s): ${staleNames.join(', ')}`);
    await Workout.deleteMany({ _id: { $in: staleIds } });
  } else {
    console.log('  No stale exercises found.');
  }

  // ── Step 4: rebuild ProgramDays ───────────────────────────────────────────
  console.log('\n── Step 4: Rebuilding ProgramDays ──');
  await rebuildProgramDays(data);

  // ── Final summary ─────────────────────────────────────────────────────────
  const finalCount = await Workout.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const finalDays  = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });
  console.log(`\n── Done ──`);
  console.log(`Beginner Shred exercises in DB : ${finalCount}`);
  console.log(`Beginner Shred ProgramDays     : ${finalDays}`);

  await mongoose.disconnect();
  console.log('✅ Disconnected.');
}

main().catch(async (err) => {
  console.error('\n❌ Fatal:', err.message);
  try { await mongoose.disconnect(); } catch (_) {}
  process.exit(1);
});
