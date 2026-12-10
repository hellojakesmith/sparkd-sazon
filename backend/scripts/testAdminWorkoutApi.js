/**
 * testAdminWorkoutApi.js
 *
 * Smoke-tests the internal admin workout-product APIs against a running server.
 *
 * Usage:
 *   INTERNAL_API_KEY=<key> node scripts/testAdminWorkoutApi.js
 *
 * Optional env vars:
 *   BASE_URL   — defaults to http://localhost:8000/api/v1
 *   PRODUCT    — which product to focus on (express | beginner | advanced)
 *                defaults to 'beginner'
 */

'use strict';

require('dotenv').config();

const BASE_URL   = process.env.BASE_URL   || 'http://localhost:8000/api/v1';
const API_KEY    = process.env.INTERNAL_API_KEY;
const TARGET     = process.env.PRODUCT    || 'beginner';

const PRODUCTS = {
  express:  'sparkd_sazon_product_6',
  beginner: 'sparkd_sazon_product_1',
  advanced: 'sparkd_sazon_product_2',
};

const ADMIN = `${BASE_URL}/admin/workout-products`;

if (!API_KEY) {
  console.error('❌  INTERNAL_API_KEY env var is required.');
  console.error('    Run: INTERNAL_API_KEY=<key> node scripts/testAdminWorkoutApi.js');
  process.exit(1);
}

// ─── request helper ───────────────────────────────────────────────────────────

async function req(method, path, body) {
  const url  = path.startsWith('http') ? path : `${ADMIN}${path}`;
  const opts = {
    method,
    headers: {
      'x-internal-api-key': API_KEY,
      'Content-Type': 'application/json',
    },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  const res  = await fetch(url, opts);
  const json = await res.json();
  return { status: res.status, ...json };
}

// ─── display helpers ──────────────────────────────────────────────────────────

const BOLD  = '\x1b[1m';
const CYAN  = '\x1b[36m';
const GREEN = '\x1b[32m';
const RED   = '\x1b[31m';
const DIM   = '\x1b[2m';
const RESET = '\x1b[0m';

function header(text) {
  console.log(`\n${BOLD}${CYAN}══ ${text} ══${RESET}`);
}

function ok(label, detail = '') {
  console.log(`  ${GREEN}✓${RESET} ${label}${detail ? `  ${DIM}${detail}${RESET}` : ''}`);
}

function fail(label, detail = '') {
  console.log(`  ${RED}✗${RESET} ${label}${detail ? `  ${DIM}${detail}${RESET}` : ''}`);
}

function row(label, value) {
  console.log(`    ${DIM}${label.padEnd(22)}${RESET}${value}`);
}

// ─── tests ────────────────────────────────────────────────────────────────────

async function testOverview() {
  header('GET /  —  overview of all products');

  const res = await req('GET', '/');
  if (!res.success) { fail('Overview request failed', res.message); return; }

  for (const p of res.data) {
    ok(p.name);
    row('product_id',     p.product_id);
    row('type',           p.type);
    row('exercises',      p.exercise_count);
    row('program_days',   p.program_days);
    row('weeks',          p.weeks || '—');
  }
}

async function testListExercises(productId, productName) {
  header(`GET /${productId}/exercises  —  list all (${productName})`);

  const res = await req('GET', `/${productId}/exercises`);
  if (!res.success) { fail('Request failed', res.message); return; }

  ok(`${res.count} exercises returned`);

  // Show first 3
  for (const ex of res.data.slice(0, 3)) {
    row(ex.title, `[${ex.section}]  tags: ${(ex.tags || []).slice(0, 3).join(', ')}${(ex.tags || []).length > 3 ? '…' : ''}`);
  }
  if (res.count > 3) console.log(`    ${DIM}... and ${res.count - 3} more${RESET}`);

  return res.data;
}

async function testFilterByWeekDay(productId) {
  header(`GET /${productId}/exercises?week=1&day=1  —  filter by week/day`);

  const res = await req('GET', `/${productId}/exercises?week=1&day=1`);
  if (!res.success) { fail('Request failed', res.message); return; }

  ok(`${res.count} exercises for week 1, day 1`);
  for (const ex of res.data) {
    row(ex.title, ex.section);
  }
}

async function testUpsertExercise(productId) {
  header(`POST /${productId}/exercises  —  upsert a test exercise`);

  const testExercise = {
    title:               '_Test Exercise (API Demo)',
    body_part:           'Full Body',
    category:            'Strength',
    muscle_group:        'Core',
    section:             'warmup',
    tags:                ['week_1_day_1'],
    source_video_url:    null,
    source_thumbnail_url: null,
  };

  const res = await req('POST', `/${productId}/exercises`, testExercise);
  if (!res.success) { fail('Upsert failed', res.message); return null; }

  ok(`Exercise ${res.action}`, `id: ${res.data._id}`);
  row('title',   res.data.title);
  row('section', res.data.section);
  row('tags',    (res.data.tags || []).join(', ') || '—');

  return res.data._id;
}

async function testPatchExercise(productId, exerciseId) {
  header(`PATCH /${productId}/exercises/${exerciseId}  —  update fields`);

  const res = await req('PATCH', `/${productId}/exercises/${exerciseId}`, {
    reps:      12,
    sets:      3,
    reps_note: 'each side',
    tags:      ['week_1_day_1', 'week_2_day_1'],
  });

  if (!res.success) { fail('Patch failed', res.message); return; }

  ok('Exercise updated');
  row('sets',      res.data.sets);
  row('reps',      res.data.reps);
  row('reps_note', res.data.reps_note);
  row('tags',      (res.data.tags || []).join(', '));
}

async function testGetSchedule(productId, productName) {
  header(`GET /${productId}/schedule  —  full schedule (${productName})`);

  const res = await req('GET', `/${productId}/schedule`);
  if (!res.success) { fail('Request failed', res.message); return; }

  ok(`${res.total_weeks} weeks, ${res.total_days} days`);

  // Print week 1 summary
  const week1 = res.data.find((w) => w.week_number === 1);
  if (week1) {
    console.log(`\n    ${DIM}Week 1 preview:${RESET}`);
    for (const day of week1.days) {
      const label = day.rest_day
        ? 'Rest'
        : `${day.exercise_ids.length} exercises`;
      row(`Day ${day.day_index} (${['','Mon','Tue','Wed','Thu','Fri','Sat','Sun'][day.day_of_week]})`, label);
    }
  }

  return res;
}

async function testPatchScheduleDay(productId, scheduleRes) {
  // Find the first workout day in week 1
  const week1  = scheduleRes?.data?.find((w) => w.week_number === 1);
  const day    = week1?.days?.find((d) => !d.rest_day);
  if (!day) { console.log('  (no workout day found to test PATCH schedule)'); return; }

  header(`PATCH /${productId}/schedule/${day.day_index}  —  update day's exercises`);

  // Resubmit same exercise list (no-op change — just validates the endpoint)
  const currentIds = (day.exercise_ids || []).map((e) => (e._id || e).toString());
  const res = await req('PATCH', `/${productId}/schedule/${day.day_index}`, {
    exercise_ids: currentIds,
  });

  if (!res.success) { fail('PATCH schedule failed', res.message); return; }

  ok(`Day ${day.day_index} updated`, `${(res.data.exercise_ids || []).length} exercises`);
  row('label',    res.data.label);
  row('rest_day', res.data.rest_day);
}

async function testDeleteExercise(productId, exerciseId) {
  header(`DELETE /${productId}/exercises/${exerciseId}  —  cleanup test exercise`);

  const res = await req('DELETE', `/${productId}/exercises/${exerciseId}`);
  if (!res.success) { fail('Delete failed', res.message); return; }

  ok(res.message);
}

async function testExpressProduct() {
  const productId = PRODUCTS.express;
  header(`── Express 30-Min (${productId}) ──`);

  await testListExercises(productId, '30-Min Express');

  // Upsert + patch + delete a test exercise
  const newId = await testUpsertExercise(productId);
  if (newId) {
    await testPatchExercise(productId, newId);
    await testDeleteExercise(productId, newId);
  }
}

async function testMultiWeekProduct(key) {
  const productId   = PRODUCTS[key];
  const productName = key === 'beginner' ? 'Beginner Shred (4-week)' : 'Advanced Shred (8-week)';

  header(`── ${productName} (${productId}) ──`);

  await testListExercises(productId, productName);
  await testFilterByWeekDay(productId);

  // Upsert + patch + delete test exercise
  const newId = await testUpsertExercise(productId);
  if (newId) {
    await testPatchExercise(productId, newId);
    await testDeleteExercise(productId, newId);
  }

  const schedRes = await testGetSchedule(productId, productName);
  await testPatchScheduleDay(productId, schedRes);
}

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`${BOLD}Admin Workout API — smoke test${RESET}`);
  console.log(`${DIM}Base URL : ${BASE_URL}${RESET}`);
  console.log(`${DIM}Target   : ${TARGET}${RESET}`);

  // Always show overview
  await testOverview();

  if (TARGET === 'all') {
    await testExpressProduct();
    await testMultiWeekProduct('beginner');
    await testMultiWeekProduct('advanced');
  } else if (TARGET === 'express') {
    await testExpressProduct();
  } else if (TARGET === 'beginner') {
    await testMultiWeekProduct('beginner');
  } else if (TARGET === 'advanced') {
    await testMultiWeekProduct('advanced');
  } else {
    console.error(`\n❌  Unknown PRODUCT "${TARGET}". Use: express | beginner | advanced | all`);
    process.exit(1);
  }

  console.log(`\n${GREEN}${BOLD}✓ Done${RESET}\n`);
}

main().catch((err) => {
  console.error(`\n${RED}Fatal:${RESET}`, err.message);
  process.exit(1);
});
