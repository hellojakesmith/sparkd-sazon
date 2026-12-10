/**
 * Optional macro calculator: Nutra Vida default-path goldens (always run)
 * + API/setup integration (own DB, name + "-calculator", because the other
 * suites drop theirs and node --test runs files in parallel). Integration
 * is skipped unless SAZON_TEST_MONGODB_URI points at a throwaway database,
 * e.g. SAZON_TEST_MONGODB_URI=mongodb://127.0.0.1:27099/sazon-test npm test
 * Dropped at the start — never point this at real data.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { calculateMacros } = require('../src/services/sazon/macroCalculator');

// Golden values computed from Nutra Vida aiService.calculateMacros
// (HEAD 10a08e8) default branch + macroTargets fiber. A/B are imperial
// entries converted unrounded (5'5" 150lb, 5'10" 165lb).
const GOLDENS = [
  [{ gender: 'female', age: 35, heightCm: 165.1, weightKg: 68.0388, activityLevel: 'moderate', goal: 'lose' },
    { calories: 1707, protein: 116, carbs: 205, fat: 47 }, 24],
  [{ gender: 'male', age: 30, heightCm: 177.8, weightKg: 74.8427, activityLevel: 'moderate', goal: 'maintain' },
    { calories: 2658, protein: 105, carbs: 359, fat: 89 }, 37],
  [{ gender: 'female', age: 28, heightCm: 165, weightKg: 62, activityLevel: 'active', goal: 'build' },
    { calories: 2562, protein: 124, carbs: 357, fat: 71 }, 36],
  [{ gender: 'other', age: 45, heightCm: 170, weightKg: 80, activityLevel: 'sedentary', goal: 'lose' },
    { calories: 1497, protein: 136, carbs: 144, fat: 42 }, 21],
  // No calorie floor was added: small/older/sedentary/lose stays as calculated.
  [{ gender: 'female', age: 60, heightCm: 150, weightKg: 90, activityLevel: 'sedentary', goal: 'lose' },
    { calories: 1321, protein: 153, carbs: 94, fat: 37 }, 20],
];

test('calculator matches Nutra Vida default path exactly (goldens)', () => {
  for (const [input, targets, fiber] of GOLDENS) {
    const r = calculateMacros(input);
    assert.deepEqual(r.targets, targets, JSON.stringify(input));
    assert.equal(r.fiber, fiber);
    assert.deepEqual(r.inputs, input);
  }
});

test('unrounded imperial conversion lands on golden A', () => {
  const r = calculateMacros({
    gender: 'female', age: 35, heightCm: (5 * 12 + 5) * 2.54, weightKg: 150 * 0.453592,
    activityLevel: 'moderate', goal: 'lose',
  });
  assert.deepEqual(r.targets, GOLDENS[0][1]);
});

test('calculator validation: sane ranges, unknown enums never defaulted', () => {
  const ok = { ...GOLDENS[0][0] };
  for (const bad of [
    { age: 17 }, { age: 121 }, { age: 35.5 }, { heightCm: 89 }, { heightCm: 261 },
    { weightKg: 24 }, { weightKg: 401 }, { gender: 'f' }, { activityLevel: 'very_active' },
    { goal: 'cut' }, { heightCm: 'tall' }, { age: undefined },
  ]) {
    assert.throws(() => calculateMacros({ ...ok, ...bad }),
      (e) => e.statusCode === 400, JSON.stringify(bad));
  }
  assert.throws(() => calculateMacros(), (e) => e.statusCode === 400);
  // No diet preference exists: sending one changes nothing.
  assert.deepEqual(calculateMacros({ ...ok, dietaryPreference: 'keto' }).targets, GOLDENS[0][1]);
});

// ── Integration ─────────────────────────────────────────────────────────────

function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-calculator`;
  return url.toString();
}
const URI = testUri();
let server; let base; let mongoose; let token; let UserProfile;

async function call(method, path, { body, auth = true } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text };
}

before(async () => {
  if (!URI) return;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'sazon-test-secret';
  delete process.env.PAYWALL_ENABLED;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  UserProfile = require('../src/models/UserProfile');
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', require('../src/routes/authRoutes'));
  app.use('/api/v1/sazon', require('../src/routes/sazonRoutes'));
  app.use(require('../src/middleware/errorHandler'));
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const reg = await call('POST', '/auth/register', {
    auth: false,
    body: { email: 'calc@test.local', password: 'test-pass-1', firstName: 'Ana', phoneNumber: '512-555-0147' },
  });
  assert.equal(reg.status, 201, reg.text);
  token = reg.json.data.accessToken;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (mongoose) await mongoose.connection.close();
});

const maybe = URI ? test : test.skip;
const counts = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };

maybe('preview writes nothing; invalid inputs and no auth are refused', async () => {
  const r = await call('POST', '/sazon/setup/calculate-macros', { body: GOLDENS[0][0] });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.data.targets, GOLDENS[0][1]);
  assert.equal(r.json.data.fiber, 24);
  assert.equal(await UserProfile.countDocuments(), 0, 'preview must not create a profile');
  const bad = await call('POST', '/sazon/setup/calculate-macros', { body: { ...GOLDENS[0][0], age: 12 } });
  assert.equal(bad.status, 400);
  assert.match(bad.json.message, /age/);
  const anon = await call('POST', '/sazon/setup/calculate-macros', { body: GOLDENS[0][0], auth: false });
  assert.equal(anon.status, 401);
});

maybe('coach save is the default source; calculated save stores inputs + fresh fiber', async () => {
  // No source sent (older client): coach, fiber derived once.
  let r = await call('PUT', '/sazon/setup', {
    body: { targets: { calories: 2000, protein: 150, carbs: 200, fat: 67 }, mealCounts: counts },
  });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.data.targetsSource, 'coach');
  let profile = await UserProfile.findOne().lean();
  assert.equal(profile.macros.fiber, 28);
  assert.equal(profile.height, undefined);

  // Calculated, then edited by the client (1707 -> 1700): stored as
  // confirmed, never recomputed; inputs land in profile fields; fiber
  // re-derived from confirmed calories instead of keeping the stale 28.
  r = await call('PUT', '/sazon/setup', {
    body: {
      targets: { calories: 1700, protein: 116, carbs: 205, fat: 47 }, mealCounts: counts,
      targetsSource: 'calculated', calculatorInputs: GOLDENS[0][0],
    },
  });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.data.targetsSource, 'calculated');
  assert.equal(r.json.data.targets.calories, 1700);
  assert.equal('height' in r.json.data, false, 'setup never echoes body stats');
  profile = await UserProfile.findOne().lean();
  assert.equal(profile.height, 165.1);
  assert.equal(profile.weight, 68.0388);
  assert.equal(profile.age, 35);
  assert.equal(profile.gender, 'female');
  assert.equal(profile.activityLevel, 'moderate');
  assert.equal(profile.goal, 'lose');
  assert.equal(profile.macros.fiber, 24);

  // Coach numbers again: source flips, body stats neither written nor cleared.
  r = await call('PUT', '/sazon/setup', {
    body: {
      targets: { calories: 1850, protein: 140, carbs: 190, fat: 58 }, mealCounts: counts,
      targetsSource: 'coach', calculatorInputs: GOLDENS[2][0],
    },
  });
  assert.equal(r.json.data.targetsSource, 'coach');
  profile = await UserProfile.findOne().lean();
  assert.equal(profile.height, 165.1, 'coach save ignores calculatorInputs');
  assert.equal(profile.macros.fiber, 24, 'coach save keeps existing fiber');

  const badSource = await call('PUT', '/sazon/setup', {
    body: { targets: { calories: 1850, protein: 140, carbs: 190, fat: 58 }, mealCounts: counts, targetsSource: 'ai' },
  });
  assert.equal(badSource.status, 400);
  const badInputs = await call('PUT', '/sazon/setup', {
    body: {
      targets: { calories: 1850, protein: 140, carbs: 190, fat: 58 }, mealCounts: counts,
      targetsSource: 'calculated', calculatorInputs: { ...GOLDENS[0][0], weightKg: 5 },
    },
  });
  assert.equal(badInputs.status, 400);
});
