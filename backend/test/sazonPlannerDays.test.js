/**
 * Planner horizons (Jake, 2026-12-10): exactly 1, 3 or 7 days. New writes
 * reject everything else; a plan saved under the retired 30-day horizon
 * migrates on read to 7 days with its selections kept and its portion
 * counts re-derived. Unit tests always run; integration needs a real
 * (local) Mongo and is skipped unless SAZON_TEST_MONGODB_URI points at a
 * throwaway database. Own database (name + "-plannerdays"), dropped first.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PLANNER_DAYS, normalizePlannerDays } = require('../src/services/sazon/config');

test('planner horizons are 1/3/7; stored values clamp down, never up', () => {
  assert.deepEqual([...PLANNER_DAYS], [1, 3, 7]);
  assert.deepEqual([1, 3, 7].map(normalizePlannerDays), [1, 3, 7]);
  assert.equal(normalizePlannerDays(30), 7); // the retired horizon
  assert.equal(normalizePlannerDays(14), 7);
  assert.equal(normalizePlannerDays(5), 3);
  assert.equal(normalizePlannerDays(2), 1);
  assert.equal(normalizePlannerDays(null), 7); // missing/corrupt = default
  assert.equal(normalizePlannerDays(0), 7);
});

function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-plannerdays`;
  return url.toString();
}
const URI = testUri();
const maybe = URI ? test : test.skip;
let mongoose; let planner; let SazonPlanner; let client; let fresh; const id = {};

before(async () => {
  if (!URI) return;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  const User = require('../src/models/User');
  const UserProfile = require('../src/models/UserProfile');
  const CoachRecipe = require('../src/models/CoachRecipe');
  const GetSparkdFood = require('../src/models/GetSparkdFood');
  SazonPlanner = require('../src/models/SazonPlanner');
  planner = require('../src/services/sazon/planner');
  await GetSparkdFood.create([
    { gsId: 'p-chicken', name: 'Chicken Breast', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 'p-rice', name: 'Jasmine Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
    { gsId: 'p-avo', name: 'Avocado', calories: 160, protein: 2, carbs: 8, fat: 13.5, servingSize: 100, servingUnit: 'g' },
    // Fixed 30 g in every recipe: the grocery line is portions x 30, exactly.
    { gsId: 'p-salsa', name: 'Salsa', calories: 36, protein: 1.5, carbs: 7, fat: 0.2, servingSize: 100, servingUnit: 'g' },
  ]);
  const coach = await User.create({ tenantId: 't-coach', email: 'coach@days.local', password: 'test-pass-1', role: 'coach' });
  const make = async (key, category, extra = {}) => {
    const r = await CoachRecipe.create({
      coachId: coach._id, name: key, category, status: 'published', instructions: ['Cook'],
      ingredients: [
        { foodId: 'p-chicken', amount: 120, tag: 'protein' },
        { foodId: 'p-rice', amount: 120, tag: 'carb' },
        { foodId: 'p-avo', amount: 40, tag: 'fat' },
        { foodId: 'p-salsa', amount: 30, tag: 'fixed' },
      ], ...extra,
    });
    id[key] = String(r._id);
  };
  await make('b1', 'breakfast'); await make('b2', 'breakfast'); await make('b3', 'breakfast');
  await make('dual1', 'lunch', { eligibleCategories: ['lunch', 'dinner'] });
  await make('dual2', 'lunch', { eligibleCategories: ['lunch', 'dinner'] });
  await make('lunchOnly', 'lunch');
  await make('snack', 'snack');
  await make('draft', 'breakfast', { status: 'draft' });
  const mk = async (email) => {
    const u = await User.create({ tenantId: `t-${email}`, email, password: 'test-pass-1', role: 'client' });
    await UserProfile.create({
      userId: u._id, tenantId: u.tenantId, dailyCalories: 1800,
      macros: { protein: 150, carbs: 170, fat: 58 },
      mealPreferences: { breakfast: 1, lunch: 1, dinner: 1, snacks: 2 },
    });
    return u;
  };
  client = await mk('client@days.local');
  fresh = await mk('fresh@days.local');
});
after(async () => { if (mongoose) await mongoose.connection.close(); });

const picks = (...keys) => keys.map((k) => ({ recipeId: id[k], times: null }));
const times = (plan) => Object.fromEntries(plan.selections.map((s) => [s.recipe.name, s.times]));
const salsa = (plan) => plan.groceries.find((g) => g.foodId === 'p-salsa');

maybe('1, 3 and 7 days accepted; 3-day counts and groceries are exact', async () => {
  assert.equal((await planner.getPlanner(fresh._id, fresh.tenantId)).days, 7); // default

  let plan = await planner.savePlanner(client._id, client.tenantId,
    { days: 1, selections: picks('b1', 'b2', 'dual1') });
  assert.equal(plan.days, 1);
  assert.deepEqual(times(plan), { b1: 1, b2: 1, dual1: 2 }); // 1 each over 1 occasion; dual pools lunch+dinner

  // 3 days, 1/1/1/2 meals: breakfasts 2+1, dual dishes pool 3 lunch + 3
  // dinner occasions 3+3, one snack shops all 6 snack occasions.
  plan = await planner.savePlanner(client._id, client.tenantId,
    { days: 3, selections: picks('b1', 'b2', 'dual1', 'dual2', 'snack') });
  assert.equal(plan.days, 3);
  assert.deepEqual(times(plan), { b1: 2, b2: 1, dual1: 3, dual2: 3, snack: 6 });
  assert.deepEqual(plan.coverage.map((c) => [c.kind, c.planned, c.occasions, c.over]),
    [['breakfast', 3, 3, 0], ['lunch', 3, 3, 0], ['dinner', 3, 3, 0], ['snack', 6, 6, 0]]);
  assert.equal(plan.summary.portions, 15);
  assert.equal(salsa(plan).amount, 450); // 15 portions x 30 g fixed, one line
  assert.deepEqual(salsa(plan).contributors.map((c) => c.times).sort(), [1, 2, 3, 3, 6]);
  assert.ok(Math.abs(plan.averageDailyMacros.calories - 1800) < 120,
    JSON.stringify(plan.averageDailyMacros)); // daily average divides by 3, not 7

  // A lunch-only dish stays capped to lunch inside the 3-day pool.
  plan = await planner.savePlanner(client._id, client.tenantId,
    { days: 3, selections: picks('dual1', 'lunchOnly') });
  assert.deepEqual(times(plan), { dual1: 3, lunchOnly: 3 });
  assert.deepEqual(plan.coverage.filter((c) => ['lunch', 'dinner'].includes(c.kind))
    .map((c) => [c.planned, c.occasions]), [[3, 3], [3, 3]]);

  plan = await planner.savePlanner(client._id, client.tenantId,
    { days: 7, selections: picks('b1', 'dual1') });
  assert.deepEqual([plan.days, times(plan)], [7, { b1: 7, dual1: 14 }]);
});

maybe('30 (and every other horizon) is rejected on write, plan untouched', async () => {
  for (const days of [30, 14, 2, 0, -3, 'month', null, undefined]) {
    await assert.rejects(
      planner.savePlanner(client._id, client.tenantId, { days, selections: picks('b1') }),
      (err) => err.statusCode === 400 && /days must be 1, 3 or 7/.test(err.message),
      `days=${days}`);
  }
  const stored = await SazonPlanner.findOne({ userId: client._id }).lean();
  assert.equal(stored.days, 7); // the last good save, not a rejected one
  assert.equal(stored.selections.length, 2);
});

maybe('a saved 30-day plan migrates on read: 7 days, selections kept, counts re-derived', async () => {
  const vanished = new mongoose.Types.ObjectId();
  const legacy = [
    { recipeId: id.b1, times: 40 }, // explicit over-plan, not just defaults
    { recipeId: id.b2, times: 10 },
    { recipeId: id.b3, times: 0 }, // stepped to zero by the client
    { recipeId: id.dual1, times: 30 },
    { recipeId: id.dual2, times: 30 },
    { recipeId: id.snack, times: 60 },
    { recipeId: id.draft, times: 15 }, // off the menu since
    { recipeId: vanished, times: 30 }, // recipe gone entirely
  ];
  // Raw write, exactly as the old enum stored it (the new one would refuse).
  await SazonPlanner.collection.updateOne({ userId: client._id },
    { $set: { days: 30, checked: ['p-salsa|g'],
      selections: legacy.map((s) => ({ ...s, recipeId: new mongoose.Types.ObjectId(s.recipeId) })) } });

  const plan = await planner.getPlanner(client._id, client.tenantId);
  assert.equal(plan.days, 7);
  // Breakfast pool re-derives over the live+off-menu positive picks (3/2/2);
  // the zero stays zero; duals pool 14; snacks 14. Nothing over its pool.
  assert.deepEqual(times(plan), { b1: 3, b2: 2, b3: 0, dual1: 7, dual2: 7, snack: 14 });
  assert.deepEqual(plan.unavailable.map((u) => [u.recipeId, u.times]),
    [[id.draft, 2], [String(vanished), 1]]);
  assert.ok(plan.coverage.every((c) => c.over === 0), JSON.stringify(plan.coverage));
  assert.equal(plan.summary.portions, 33);
  assert.equal(salsa(plan).amount, 990); // 33 x 30 g — never the 30-day amounts
  assert.equal(plan.summary.checked, 0); // amounts changed, checks clear

  const stored = await SazonPlanner.findOne({ userId: client._id }).lean();
  assert.equal(stored.days, 7);
  assert.deepEqual(stored.selections.map((s) => String(s.recipeId)),
    legacy.map((s) => String(s.recipeId))); // every selection, in order
  assert.deepEqual(stored.selections.map((s) => s.times), [3, 2, 0, 7, 7, 14, 2, 1]);
  assert.deepEqual(stored.checked, []);

  // Reading again (concurrently) is stable — no re-migration, no version race.
  await SazonPlanner.collection.updateOne({ userId: client._id }, { $set: { days: 30 } });
  const reads = await Promise.all(Array.from({ length: 3 },
    () => planner.getPlanner(client._id, client.tenantId)));
  assert.ok(reads.every((r) => r.days === 7 && r.summary.portions === 33));
});
