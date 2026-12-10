/**
 * fixDb.js — One-time database repair script
 *
 * Run: node scripts/fixDb.js
 *
 * What it does:
 *  1. Re-tags the 6 Express exercises that currently have null stripe_product_id
 *  2. Creates the ProgramDay for the 30-Minute Express Workout (single session)
 *  3. Reports the status of Beginner Shred and Advanced Shred (need mongodata.py first)
 */

'use strict';

const mongoose = require('mongoose');
const Workout   = require('../src/models/Workout');
const ProgramDay = require('../src/models/ProgramDay');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

// Product IDs
const PROD_EXPRESS  = 'sparkd_sazon_product_6';
const PROD_BEGINNER = 'sparkd_sazon_product_1';
const PROD_ADVANCED = 'sparkd_sazon_product_2';

// The 6 express exercise titles (lowercase for comparison)
const EXPRESS_TITLES = new Set([
  'abductions (banded)',
  'hip thrust ( bw)',
  'sumo squat (db)',
  'hip thrust + 1 pulse db',
  'reverse lunge to balance',
  'rdl dumbbells',
]);

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // ─── Step 1: Fix null stripe_product_id on Express exercises ─────────────
  console.log('── Step 1: Re-tagging exercises with null stripe_product_id ──');

  const nullTagged = await Workout.find({
    $or: [{ stripe_product_id: null }, { stripe_product_id: { $exists: false } }],
  });

  let fixed = 0;
  for (const w of nullTagged) {
    const titleLower = (w.title || '').trim().toLowerCase();
    const productId = EXPRESS_TITLES.has(titleLower) ? PROD_EXPRESS : PROD_ADVANCED;
    await Workout.findByIdAndUpdate(w._id, { stripe_product_id: productId });
    console.log(`  ✓ "${w.title}" → ${productId === PROD_EXPRESS ? '30 Min Express' : 'Advanced Shred'}`);
    fixed++;
  }

  if (fixed === 0) {
    console.log('  Nothing to fix — all exercises already have a stripe_product_id.');
  } else {
    console.log(`  Fixed ${fixed} exercises.\n`);
  }

  // ─── Step 2: Create ProgramDay for 30-Minute Express ─────────────────────
  console.log('── Step 2: Seeding 30-Minute Express ProgramDay ──');

  const expressExercises = await Workout.find({ stripe_product_id: PROD_EXPRESS }).lean();

  if (expressExercises.length === 0) {
    console.log('  ⚠️  No Express exercises found — run mongodata.py with workouts.json first.');
  } else {
    const exerciseIds = expressExercises.map((e) => e._id);

    const existing = await ProgramDay.findOne({ stripe_product_id: PROD_EXPRESS, day_index: 1 });
    if (existing) {
      await ProgramDay.findByIdAndUpdate(existing._id, {
        exercise_ids: exerciseIds,
        label: 'Full Body Express',
        week_number: 1,
        day_of_week: 1,
        rest_day: false,
        estimated_minutes: 30,
      });
      console.log(`  ✓ Updated existing Express ProgramDay (${exerciseIds.length} exercises)`);
    } else {
      await ProgramDay.create({
        stripe_product_id: PROD_EXPRESS,
        day_index: 1,
        week_number: 1,
        day_of_week: 1,
        label: 'Full Body Express',
        rest_day: false,
        exercise_ids: exerciseIds,
        estimated_minutes: 30,
      });
      console.log(`  ✓ Created Express ProgramDay (${exerciseIds.length} exercises)`);
    }
  }

  // ─── Step 3: Report Beginner Shred + Advanced Shred status ───────────────
  console.log('\n── Step 3: Status check ──');

  const beginnerCount = await Workout.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const advancedCount = await Workout.countDocuments({ stripe_product_id: PROD_ADVANCED });
  const beginnerDays  = await ProgramDay.countDocuments({ stripe_product_id: PROD_BEGINNER });
  const advancedDays  = await ProgramDay.countDocuments({ stripe_product_id: PROD_ADVANCED });
  const expressCount  = await Workout.countDocuments({ stripe_product_id: PROD_EXPRESS });

  console.log(`\n  30-Minute Express:  ${expressCount} exercises, 1 program day`);
  console.log(`  Beginner Shred:     ${beginnerCount} exercises, ${beginnerDays} program days`);
  console.log(`  Advanced Shred:     ${advancedCount} exercises, ${advancedDays} program days`);

  if (beginnerCount === 0 || advancedCount === 0) {
    console.log('\n  ⚠️  Next steps:');
    if (beginnerCount === 0)
      console.log('    → Run mongodata.py with the Beginner Shred exercise JSON to seed exercises');
    if (advancedCount === 0)
      console.log('    → Run mongodata.py with the Advanced Shred exercise JSON to seed exercises');
    console.log('    → Then run: node scripts/seedProgramDays.js');
  } else {
    console.log('\n  ✅ All exercises are seeded. Run: node scripts/seedProgramDays.js');
  }

  await mongoose.disconnect();
  console.log('\n✅ Done.');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
