/**
 * seedProgramDays.js — Seed day-by-day workout schedules for paid programs
 *
 * Run AFTER mongodata.py has seeded exercises for Beginner Shred + Advanced Shred:
 *   node scripts/seedProgramDays.js
 *
 * Safe to re-run — uses upserts. Existing day records are updated, not duplicated.
 *
 * Schedule structure:
 *   Beginner Shred (4 weeks): 3 workout days/week (Mon/Wed/Fri), 4 rest days/week
 *   Advanced Shred (8 weeks): 4 workout days/week (Mon/Tue/Thu/Fri), 3 rest days/week
 */

'use strict';

const mongoose   = require('mongoose');
const Workout    = require('../src/models/Workout');
const ProgramDay = require('../src/models/ProgramDay');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const PROD_BEGINNER = 'sparkd_sazon_product_1';
const PROD_ADVANCED = 'sparkd_sazon_product_2';

// Day-of-week labels (1=Mon … 7=Sun)
const DOW_NAME = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Split an exercise array into chunks of `size`, cycling if needed.
 * Returns an array of arrays.
 */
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

/**
 * Upsert a single ProgramDay document.
 */
async function upsertDay(data) {
  await ProgramDay.findOneAndUpdate(
    { stripe_product_id: data.stripe_product_id, day_index: data.day_index },
    data,
    { upsert: true, new: true }
  );
}

/**
 * Build and upsert all days for a program.
 *
 * @param {string} productId     Stripe product ID
 * @param {number} totalWeeks    Number of weeks in the program
 * @param {number[]} workoutDows Day-of-week numbers that are workout days (1=Mon…7=Sun)
 * @param {ObjectId[]} exercises All exercise IDs for this product
 * @param {number} exercisesPerDay  How many exercises per session
 * @param {number} estMinutes    Estimated session length in minutes
 */
async function seedProgram({ productId, totalWeeks, workoutDows, exercises, exercisesPerDay, estMinutes }) {
  const totalDays     = totalWeeks * 7;
  const workoutDowSet = new Set(workoutDows);

  // Figure out how many workout sessions exist
  let workoutSessionIndex = 0;
  const workoutDaysCount = totalWeeks * workoutDows.length;

  // Pre-chunk exercises into sessions (cycling through all exercises)
  const sessions = chunkCycled(exercises, exercisesPerDay, workoutDaysCount);

  let dayIndex = 1;
  let created  = 0;
  let updated  = 0;

  for (let week = 1; week <= totalWeeks; week++) {
    for (let dow = 1; dow <= 7; dow++) {
      const isWorkout = workoutDowSet.has(dow);

      // Build a human-readable label
      const weekLabel  = `Week ${week}`;
      const dowLabel   = DOW_NAME[dow];
      const sessionNum = isWorkout ? workoutSessionIndex + 1 : null;
      const label      = isWorkout
        ? `${weekLabel} · ${dowLabel} · Session ${sessionNum}`
        : `${weekLabel} · ${dowLabel} · Rest Day`;

      const exerciseIds = isWorkout ? sessions[workoutSessionIndex].map((e) => e._id) : [];

      const existing = await ProgramDay.findOne({ stripe_product_id: productId, day_index: dayIndex });

      await upsertDay({
        stripe_product_id: productId,
        day_index:         dayIndex,
        week_number:       week,
        day_of_week:       dow,
        label,
        rest_day:          !isWorkout,
        exercise_ids:      exerciseIds,
        estimated_minutes: isWorkout ? estMinutes : 0,
      });

      if (existing) updated++; else created++;
      if (isWorkout) workoutSessionIndex++;
      dayIndex++;
    }
  }

  console.log(`  Created ${created} new days, updated ${updated} existing days (${totalDays} total)`);
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // ─── Beginner Shred ───────────────────────────────────────────────────────
  console.log('── Beginner Shred (4 weeks, Mon/Wed/Fri) ──');
  const beginnerExercises = await Workout.find({ stripe_product_id: PROD_BEGINNER }).lean();

  if (beginnerExercises.length === 0) {
    console.log('  ⚠️  No exercises found — run mongodata.py with Beginner Shred exercises first.\n');
  } else {
    console.log(`  Found ${beginnerExercises.length} exercises.`);
    await seedProgram({
      productId:       PROD_BEGINNER,
      totalWeeks:      4,
      workoutDows:     [1, 3, 5], // Mon, Wed, Fri
      exercises:       beginnerExercises,
      exercisesPerDay: 6,
      estMinutes:      35,
    });
    console.log('  ✅ Beginner Shred schedule seeded.\n');
  }

  // ─── Advanced Shred ───────────────────────────────────────────────────────
  console.log('── Advanced Shred (8 weeks, Mon/Tue/Thu/Fri) ──');
  const advancedExercises = await Workout.find({ stripe_product_id: PROD_ADVANCED }).lean();

  if (advancedExercises.length === 0) {
    console.log('  ⚠️  No exercises found — run mongodata.py with Advanced Shred exercises first.\n');
  } else {
    console.log(`  Found ${advancedExercises.length} exercises.`);
    await seedProgram({
      productId:       PROD_ADVANCED,
      totalWeeks:      8,
      workoutDows:     [1, 2, 4, 5], // Mon, Tue, Thu, Fri
      exercises:       advancedExercises,
      exercisesPerDay: 8,
      estMinutes:      50,
    });
    console.log('  ✅ Advanced Shred schedule seeded.\n');
  }

  // ─── Summary ──────────────────────────────────────────────────────────────
  const bDays = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const aDays = await ProgramDay.countDocuments({ stripe_product_id: PROD_ADVANCED });
  console.log('── Summary ──');
  console.log(`  Beginner Shred: ${bDays} program days`);
  console.log(`  Advanced Shred: ${aDays} program days`);

  await mongoose.disconnect();
  console.log('\n✅ Done.');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
