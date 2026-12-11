/** Jake 2026-12-10: off-menu breakfast logged in the food logger (Log tab,
 *  Breakfast meal type, no slot chip -> no sazonSlotId) deducted from totals
 *  but never showed on Today's plan. Own DB; skips without Mongo. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const base = process.env.SAZON_TEST_MONGODB_URI;
const targets = { calories: 1900, protein: 180, carbs: 220, fat: 60 };
const DATE = '2026-12-10';
let mongoose; let svc; let mealSvc; let userId;

before(async () => {
  if (!base) return;
  process.env.SAZON_AUTO_SEED_MENU = 'false';
  mongoose = require('mongoose');
  await mongoose.connect(`${base.replace(/\/$/, '')}-loggedslot`);
  await mongoose.connection.dropDatabase();
  const Food = require('../src/models/GetSparkdFood');
  const Recipe = require('../src/models/CoachRecipe');
  await Food.create([
    { gsId: 'l-chicken', name: 'Chicken', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 'l-rice', name: 'Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
  ]);
  const coachId = new mongoose.Types.ObjectId();
  const ings = [{ foodId: 'l-chicken', amount: 150, tag: 'protein' }, { foodId: 'l-rice', amount: 150, tag: 'carb' }];
  const mk = (name, category, extra = {}) => ({ coachId, name, category, status: 'published', ingredients: ings, ...extra });
  await Recipe.create([
    mk('Breakfast A', 'breakfast'),
    mk('Main A', 'lunch', { eligibleCategories: ['lunch', 'dinner'] }),
    mk('Main B', 'dinner', { eligibleCategories: ['lunch', 'dinner'] }),
    mk('Snack A', 'snack'), mk('Snack B', 'snack'), mk('Snack C', 'snack'), mk('Snack D', 'snack'), mk('Main C', 'dinner', { eligibleCategories: ['lunch', 'dinner'] }),
  ]);
  svc = require('../src/services/sazon/sazonService');
  mealSvc = require('../src/services/mealService');
  userId = new mongoose.Types.ObjectId();
  await svc.saveSetup(userId, 't1', { targets, mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 2 } });
});
after(async () => { if (mongoose) await mongoose.connection.close(); });
const maybe = base ? test : test.skip;

const log = (name, extra = {}) => mealSvc.createMeal(userId, 't1', {
  type: 'breakfast', quantity: 100, sazonDate: DATE, // NO sazonSlotId: the bug
  timestamp: '2026-12-11T02:26:00.000Z', // 8:26pm CST Dec 10 = next UTC day
  foodItem: { name, calories: 320, protein: 24, carbs: 30, fat: 10, servingSize: 100, servingUnit: 'g' },
  ...extra,
});

maybe('slot-less logged breakfast fills the breakfast slot, local date wins over UTC', async () => {
  await log('Eggs and toast');
  await log('Greek yogurt', { foodItem: { name: 'Greek yogurt', calories: 120, protein: 17, carbs: 6, fat: 0, servingSize: 100, servingUnit: 'g' } });
  const day = await svc.getToday(userId, 't1', DATE);
  const b = day.slots.find((s) => s.id === 'breakfast-1');
  assert.equal(b.status, 'logged');
  assert.equal(b.selection.macros.calories, 440);
  assert.deepEqual(b.selection.items.map((i) => i.name), ['Eggs and toast', 'Greek yogurt']);
  assert.ok(!day.quickAdds.some((q) => q.slotId === 'breakfast-1'), 'no quick add for a filled slot');
  assert.equal(day.consumed.calories, 440);
  assert.equal(day.unassignedMeals.length, 0);
  // Evening CST entry does not leak into the UTC-next day.
  const tomorrow = await svc.getToday(userId, 't1', '2026-12-11');
  assert.equal(tomorrow.slots.find((s) => s.id === 'breakfast-1').status, 'empty');
  assert.equal(tomorrow.consumed.calories, 0);
  // Plan My Day keeps the logged breakfast.
  const aiPlan = require('../src/services/sazon/aiPlan');
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  const plan = await svc.planDay(userId, 't1', { date: DATE });
  aiPlan._setTestChooser(null);
  assert.ok(plan.kept.some((k) => k.slotId === 'breakfast-1'));
  assert.ok(!plan.items.some((i) => i.slotId === 'breakfast-1'));
});

maybe('clearing a logged slot stays cleared and the food is visible by name', async () => {
  const day = await svc.clearSlot(userId, 't1', 'breakfast-1', DATE);
  assert.equal(day.slots.find((s) => s.id === 'breakfast-1').status, 'empty');
  assert.deepEqual(day.unassignedMeals.map((m) => m.name).sort(), ['Eggs and toast', 'Greek yogurt']);
  assert.equal(day.unassigned.calories, 440); // real food still deducts
  const again = await svc.getToday(userId, 't1', DATE);
  assert.equal(again.slots.find((s) => s.id === 'breakfast-1').status, 'empty', 'read-time mapping must not resurrect it');
});

maybe('Plan My Day auto-applies; Shuffle replaces only auto-planned', async () => {
  const u = new mongoose.Types.ObjectId();
  await svc.saveSetup(u, 't2', { targets, mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 2 } });
  const b = await require('../src/models/CoachRecipe').findOne({ name: 'Breakfast A' }).lean();
  await svc.selectRecipe(u, 't2', 'breakfast-1', { date: DATE, recipeId: String(b._id) });
  await mealSvc.createMeal(u, 't2', { type: 'lunch', quantity: 100, sazonDate: DATE,
    foodItem: { name: 'Tacos', calories: 550, protein: 40, carbs: 45, fat: 18, servingSize: 100, servingUnit: 'g' } });
  const aiPlan = require('../src/services/sazon/aiPlan');
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  try {
    const r = await svc.planDay(u, 't2', { date: DATE, apply: true, nonce: 'a' });
    assert.ok(r.day.slots.every((x) => x.status !== 'empty'), 'applied, no preview');
    assert.deepEqual(r.plannedSlotIds.sort(), ['dinner-1', 'snack-1', 'snack-2']);
    assert.ok(r.day.slots.filter((x) => r.plannedSlotIds.includes(x.id)).every((x) => x.selection.source === 'plan'));
    const before = Object.fromEntries(r.day.slots.map((x) => [x.id, x.selection?.recipeId || x.selection?.name]));
    const r2 = await svc.planDay(u, 't2', { date: DATE, apply: true, shuffle: true, nonce: 'b' });
    for (const id of ['dinner-1', 'snack-1', 'snack-2']) {
      assert.notEqual(r2.day.slots.find((x) => x.id === id).selection.recipeId, before[id], `${id} shuffled`);
    }
    assert.equal(r2.day.slots.find((x) => x.id === 'breakfast-1').selection.recipeId, String(b._id));
    assert.equal(r2.day.slots.find((x) => x.id === 'breakfast-1').selection.source, 'manual');
    assert.equal(r2.day.slots.find((x) => x.id === 'lunch-1').status, 'logged');
  } finally { aiPlan._setTestChooser(null); }
});
