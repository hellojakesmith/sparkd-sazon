require('dotenv').config();
const mongoose = require('mongoose');
const Workout = require('../models/Workout');
const ProgramDay = require('../models/ProgramDay');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/sparkd-sazon';

// Program schedule definitions
// Each program has an array of week patterns. Each week pattern has 7 days (Mon-Sun).
// day entry: { label, rest } or { label, filter }
// filter: function(workout) => boolean — picks exercises for that day

const SCHEDULES = [
  // ── Beginner Shred 4 Week (sparkd_sazon_product_1) ──
  {
    stripe_product_id: 'sparkd_sazon_product_1',
    weeks: 4,
    sessions_per_week: 3,
    estimated_minutes: 30,
    week_pattern: [
      { label: 'Full Body Circuit A', rest: false, tags: ['full body'] },
      { label: 'Rest',                rest: true },
      { label: 'Full Body Circuit B', rest: false, tags: ['full body'] },
      { label: 'Rest',                rest: true },
      { label: 'Full Body Circuit C', rest: false, tags: ['full body'] },
      { label: 'Active Recovery',     rest: true },
      { label: 'Rest',                rest: true },
    ],
  },

  // ── 6 Week Glute Builder (sparkd_sazon_product_5) ──
  {
    stripe_product_id: 'sparkd_sazon_product_5',
    weeks: 6,
    sessions_per_week: 3,
    estimated_minutes: 40,
    week_pattern: [
      { label: 'Glute Day A — Hip Thrusts & Bridges', rest: false, tags: ['glute_a'] },
      { label: 'Rest',                                rest: true },
      { label: 'Glute Day B — Abductions & Kickbacks', rest: false, tags: ['glute_b'] },
      { label: 'Rest',                                rest: true },
      { label: 'Glute Day C — Full Glute Circuit',    rest: false, tags: ['glute_c'] },
      { label: 'Active Recovery',                     rest: true },
      { label: 'Rest',                                rest: true },
    ],
  },

  // ── 8 Week Lower Body Sculpt (sparkd_sazon_product_4) ──
  {
    stripe_product_id: 'sparkd_sazon_product_4',
    weeks: 8,
    sessions_per_week: 3,
    estimated_minutes: 45,
    week_pattern: [
      { label: 'Quad Day — Squats & Lunges',    rest: false, tags: ['quad'] },
      { label: 'Rest',                           rest: true },
      { label: 'Hamstring Day — RDLs & Curls',  rest: false, tags: ['hamstring'] },
      { label: 'Rest',                           rest: true },
      { label: 'Lower Body Power Circuit',       rest: false, tags: ['lower_power'] },
      { label: 'Active Recovery',                rest: true },
      { label: 'Rest',                           rest: true },
    ],
  },

  // ── Advanced Shred 8 Week (sparkd_sazon_product_2) ──
  {
    stripe_product_id: 'sparkd_sazon_product_2',
    weeks: 8,
    sessions_per_week: 4,
    estimated_minutes: 50,
    week_pattern: [
      { label: 'Upper Body Burn',     rest: false, tags: ['upper'] },
      { label: 'Lower Body Shred',    rest: false, tags: ['lower'] },
      { label: 'Rest',                rest: true },
      { label: 'Full Body HIIT A',    rest: false, tags: ['full_a'] },
      { label: 'Full Body HIIT B',    rest: false, tags: ['full_b'] },
      { label: 'Active Recovery',     rest: true },
      { label: 'Rest',                rest: true },
    ],
  },

  // ── 12 Week Lean Muscle (sparkd_sazon_product_3) ──
  {
    stripe_product_id: 'sparkd_sazon_product_3',
    weeks: 12,
    sessions_per_week: 4,
    estimated_minutes: 55,
    week_pattern: [
      { label: 'Upper Push — Chest & Shoulders',  rest: false, tags: ['push'] },
      { label: 'Lower Body — Quads & Glutes',     rest: false, tags: ['lower'] },
      { label: 'Rest',                             rest: true },
      { label: 'Upper Pull — Back & Biceps',       rest: false, tags: ['pull'] },
      { label: 'Full Body Strength',               rest: false, tags: ['full'] },
      { label: 'Active Recovery',                  rest: true },
      { label: 'Rest',                             rest: true },
    ],
  },
];

/**
 * Pick exercises from the pool for a given day slot.
 * Cycles through exercises so every day of the program gets coverage.
 */
function pickExercises(pool, dayIndex, count = 6) {
  if (!pool.length) return [];
  const start = ((dayIndex - 1) * count) % pool.length;
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push(pool[(start + i) % pool.length]);
  }
  return result;
}

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  for (const schedule of SCHEDULES) {
    const { stripe_product_id, weeks, week_pattern, estimated_minutes } = schedule;

    // Load all exercises for this program
    const exercises = await Workout.find({ stripe_product_id }, '_id body_part muscle_group section').lean();
    console.log(`\n${stripe_product_id}: ${exercises.length} exercises found`);

    if (!exercises.length) {
      console.log('  ⚠ No exercises — skipping (run mongodata.py first)');
      continue;
    }

    // Remove existing days for this program
    await ProgramDay.deleteMany({ stripe_product_id });

    let day_index = 1;
    const days = [];

    for (let week = 1; week <= weeks; week++) {
      for (let dow = 1; dow <= 7; dow++) {
        const slot = week_pattern[dow - 1];
        const entry = {
          stripe_product_id,
          day_index,
          week_number: week,
          day_of_week: dow,
          label: slot.label,
          rest_day: slot.rest,
          exercise_ids: [],
          estimated_minutes: slot.rest ? 0 : estimated_minutes,
        };

        if (!slot.rest) {
          const picked = pickExercises(exercises, day_index, 6);
          entry.exercise_ids = picked.map((e) => e._id);
        }

        days.push(entry);
        day_index++;
      }
    }

    await ProgramDay.insertMany(days);
    console.log(`  ✅ Seeded ${days.length} days (${weeks} weeks × 7)`);
  }

  console.log('\n✅ Program schedule seed complete.');
  await mongoose.disconnect();
}

seed().catch((err) => { console.error(err); process.exit(1); });
