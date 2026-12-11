/** Macro guidance/quick-add: pure states + real-Mongo suggestions (own DB). */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/services/sazon/engine');
const { analyzeDay, rankCandidates, cautionFor } = require('../src/services/sazon/guidance');

const targets = { calories: 1900, protein: 180, carbs: 220, fat: 60 };
const mealCounts = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };
const logged = (slotId, macros) => ({ slotId, mealId: slotId || 'x', name: 'Food', macros });
const dayWith = (meals) => engine.computeDay({ targets, mealCounts, loggedMeals: meals });
const morning = (b, l) => dayWith([logged('breakfast-1', b), logged('lunch-1', l)]);

test('guidance states: blank, gaps, tight, under, over, inconsistent, complete', () => {
  assert.equal(analyzeDay(dayWith([])).state, 'blank');
  // Carb-heavy morning: protein skipped, dinner+snacks must carry it.
  assert.equal(analyzeDay(morning(
    { calories: 500, protein: 15, carbs: 80, fat: 12 },
    { calories: 500, protein: 25, carbs: 60, fat: 18 })).state, 'protein_gap');
  assert.equal(analyzeDay(morning(
    { calories: 450, protein: 45, carbs: 95, fat: 10 },
    { calories: 450, protein: 40, carbs: 85, fat: 15 })).state, 'carbs_tight');
  assert.equal(analyzeDay(morning(
    { calories: 500, protein: 45, carbs: 50, fat: 28 },
    { calories: 500, protein: 45, carbs: 50, fat: 22 })).state, 'fat_tight');
  // Tiny protein-forward morning: lots of calories still open.
  assert.equal(analyzeDay(morning(
    { calories: 150, protein: 50, carbs: 10, fat: 2 },
    { calories: 150, protein: 50, carbs: 10, fat: 3 })).state, 'under');
  assert.equal(analyzeDay(morning(
    { calories: 1000, protein: 85, carbs: 105, fat: 29 },
    { calories: 1000, protein: 85, carbs: 105, fat: 29 })).state, 'over');
  // Jake's screenshot shape: calories over, 61g carbs still showing.
  const mixed = analyzeDay(morning(
    { calories: 982, protein: 85, carbs: 80, fat: 27 },
    { calories: 982, protein: 84, carbs: 79, fat: 27 }));
  assert.equal(mixed.state, 'inconsistent');
  assert.match(mixed.detail, /61g carbs/);
  // Off-menu unassigned food counts and can trigger guidance.
  assert.notEqual(analyzeDay(dayWith([logged(null,
    { calories: 900, protein: 10, carbs: 150, fat: 20 })])).state, 'blank');
  const full = dayWith(['breakfast-1', 'lunch-1', 'dinner-1', 'snack-1', 'snack-2']
    .map((id) => logged(id, { calories: 380, protein: 36, carbs: 44, fat: 12 })));
  assert.equal(analyzeDay(full).state, 'complete');
});

test('ranking punishes overshooting the tight macro; caution never blocks', () => {
  const budget = { calories: 500, protein: 50, carbs: 20, fat: 15 };
  const mk = (name, macros) => ({ name, macros, budget, fit: engine.fitFor(macros, budget) });
  const ranked = rankCandidates([
    mk('Carb heavy', { calories: 500, protein: 50, carbs: 45, fat: 15 }),
    mk('Lower carb', { calories: 470, protein: 48, carbs: 18, fat: 15 }),
  ], { state: 'carbs_tight', focus: 'carbs' });
  assert.equal(ranked[0].name, 'Lower carb');
  assert.equal(ranked[0].why, 'Lower carb');
  assert.match(cautionFor(mk('x', { calories: 650, protein: 30, carbs: 45, fat: 25 })), /still add it/);
  assert.equal(cautionFor(mk('x', budget)), null);
});

// ── Integration: published/eligible/scaled quick adds, deduped ─────────────
const base = process.env.SAZON_TEST_MONGODB_URI;
let mongoose; let svc; let userId;
const DATE = '2026-12-10';
before(async () => {
  if (!base) return;
  process.env.SAZON_AUTO_SEED_MENU = 'false';
  mongoose = require('mongoose');
  await mongoose.connect(`${base.replace(/\/$/, '')}-guidance`);
  await mongoose.connection.dropDatabase();
  const Food = require('../src/models/GetSparkdFood');
  const Recipe = require('../src/models/CoachRecipe');
  await Food.create([
    { gsId: 'g-chicken', name: 'Chicken', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 'g-rice', name: 'Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
    { gsId: 'g-avo', name: 'Avocado', calories: 160, protein: 2, carbs: 8, fat: 13.5, servingSize: 100, servingUnit: 'g' },
  ]);
  const coachId = new mongoose.Types.ObjectId();
  const ings = [
    { foodId: 'g-chicken', amount: 150, tag: 'protein' },
    { foodId: 'g-rice', amount: 150, tag: 'carb' },
    { foodId: 'g-avo', amount: 50, tag: 'fat' },
  ];
  const mk = (name, category, extra = {}) => ({ coachId, name, category, status: 'published', ingredients: ings, ...extra });
  await Recipe.create([
    mk('Breakfast A', 'breakfast'), mk('Breakfast B', 'breakfast'),
    mk('Main A', 'lunch', { eligibleCategories: ['lunch', 'dinner'] }),
    mk('Main B', 'lunch', { eligibleCategories: ['lunch', 'dinner'] }),
    mk('Main C', 'dinner', { eligibleCategories: ['lunch', 'dinner'] }),
    mk('Snack A', 'snack'), mk('Snack B', 'snack'), mk('Snack C', 'snack'),
    mk('Draft Dinner', 'dinner', { status: 'draft' }),
    mk('Wine', 'snack', { alcohol: true }),
  ]);
  svc = require('../src/services/sazon/sazonService');
  userId = new mongoose.Types.ObjectId();
  await svc.saveSetup(userId, 't1', { targets, mealCounts });
});
after(async () => { if (mongoose) await mongoose.connection.close(); });
const maybe = base ? test : test.skip;

maybe('blank day: no warning box, no suggestions until something is eaten or chosen', async () => {
  const day = await svc.getToday(userId, 't1', DATE);
  assert.equal(day.guidance, null);
  assert.deepEqual(day.quickAdds, []);
  assert.ok(day.slots.every((x) => x.status === 'empty' && x.budget.calories > 0));
  assert.ok(day.slots.every((x) => !x.suggestions.length));
});


maybe('off-menu log triggers warning and automatic suggestions, manual pick works', async () => {
  const Meal = require('../src/models/Meal');
  await Meal.create({
    tenantId: 't1', userId, type: 'lunch', quantity: 100, sazonDate: DATE, sazonSlotId: 'lunch-1',
    foodItem: { name: 'Pasta', calories: 1100, protein: 20, carbs: 180, fat: 25, servingSize: 100, servingUnit: 'g' },
  });
  await Meal.create({
    tenantId: 't1', userId, type: 'breakfast', quantity: 100, sazonDate: DATE, sazonSlotId: 'breakfast-1',
    foodItem: { name: 'Toast', calories: 300, protein: 8, carbs: 50, fat: 6, servingSize: 100, servingUnit: 'g' },
  });
  const day = await svc.getToday(userId, 't1', DATE);
  assert.ok(day.guidance, 'at-risk box present');
  assert.deepEqual(day.quickAdds, []);
  // Jake 2026-12-11: the empty dinner suggests real recipes for what is left.
  const dinnerSlot = day.slots.find((x) => x.id === 'dinner-1');
  assert.ok(dinnerSlot.suggestions.length >= 1);
  assert.ok(dinnerSlot.suggestions.every((x) => x.name !== 'Wine' && x.name !== 'Draft Dinner'));
  assert.deepEqual(day.slots.find((x) => x.id === 'lunch-1').suggestions, []);
  const dinner = await require('../src/models/CoachRecipe').findOne({ name: 'Main A' }).lean();
  const after = await svc.selectRecipe(userId, 't1', 'dinner-1', { date: DATE, recipeId: String(dinner._id) });
  assert.equal(after.slots.find((s) => s.id === 'dinner-1').status, 'recipe');
  assert.equal(after.slots.find((s) => s.id === 'dinner-1').selection.source, 'manual');
});

maybe('Plan My Day: mocked AI, invalid/duplicate repair, fallback, variety, kept meals', async () => {
  const aiPlan = require('../src/services/sazon/aiPlan');
  const u2 = new mongoose.Types.ObjectId();
  await svc.saveSetup(u2, 't2', { targets, mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 1 } });
  // Valid mocked AI: last candidate each slot.
  aiPlan._setTestChooser(async ({ slots }) => slots.map((s) => ({
    slotId: s.id, recipeId: s.candidates[s.candidates.length - 1].id })));
  let plan = await svc.planDay(u2, 't2', { date: '2026-12-11' });
  assert.equal(plan.source, 'ai');
  assert.equal(plan.items.length, 4);
  assert.equal(new Set(plan.items.map((i) => i.recipeId)).size, 4);
  assert.ok(plan.totals.calories > 0 && plan.targets.calories === 1900);
  // Invalid IDs + duplicates are repaired to real eligible recipes.
  aiPlan._setTestChooser(async ({ slots }) => slots.map((s) => ({
    slotId: s.id, recipeId: s.id === 'lunch-1' || s.id === 'dinner-1' ? slots[1].candidates[0].id : 'invented-id' })));
  plan = await svc.planDay(u2, 't2', { date: '2026-12-11', nonce: 'x' });
  assert.equal(plan.items.length, 4);
  assert.equal(new Set(plan.items.map((i) => i.recipeId)).size, 4);
  assert.ok(plan.items.every((i) => i.name !== 'Draft Dinner' && i.name !== 'Wine'));
  // AI failure -> honest fallback, and shuffling can change the day.
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  const days = new Set();
  for (const nonce of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const p = await svc.planDay(u2, 't2', { date: '2026-12-11', nonce });
    assert.equal(p.source, 'fallback'); assert.ok(p.note);
    days.add(p.items.map((i) => i.recipeId).join(','));
  }
  assert.ok(days.size > 1, 'regenerate varies');
  aiPlan._setTestChooser(null);
  // Apply fills empty only; a filled slot in the payload is kept.
  const bDoc = await require('../src/models/CoachRecipe').findOne({ name: 'Breakfast A' }).lean();
  const b = { recipeId: String(bDoc._id) };
  await svc.selectRecipe(u2, 't2', 'breakfast-1', { date: '2026-12-11', recipeId: b.recipeId });
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  plan = await svc.planDay(u2, 't2', { date: '2026-12-11', nonce: 'z' });
  assert.equal(plan.kept.length, 1);
  assert.ok(!plan.items.some((i) => i.slotId === 'breakfast-1'));
  const applied = await svc.applyPlan(u2, 't2', { date: '2026-12-11',
    selections: [...plan.items, { slotId: 'breakfast-1', recipeId: plan.items[0].recipeId }] });
  assert.equal(applied.slots.find((s) => s.id === 'breakfast-1').selection.recipeId, b.recipeId);
  assert.ok(applied.slots.every((s) => s.status !== 'empty'));
  aiPlan._setTestChooser(null);
});

maybe('Plan My Day guard: no calories left is refused, not planned on a zero budget', async () => {
  const Meal = require('../src/models/Meal');
  const u3 = new mongoose.Types.ObjectId();
  await svc.saveSetup(u3, 't3', { targets, mealCounts });
  const log = (date, calories) => Meal.create({
    tenantId: 't3', userId: u3, type: 'lunch', quantity: 100, sazonDate: date, sazonSlotId: 'lunch-1',
    foodItem: { name: 'Brunch out', calories, protein: 60, carbs: 180, fat: 70, servingSize: 100, servingUnit: 'g' },
  });
  await log('2026-12-12', targets.calories + 100);
  await assert.rejects(svc.planDay(u3, 't3', { date: '2026-12-12', apply: true }),
    /100 kcal over today's target, so there's nothing left to plan/);
  await log('2026-12-13', targets.calories);
  await assert.rejects(svc.planDay(u3, 't3', { date: '2026-12-13', apply: true }),
    /already reached today's calorie target/);
  // Nothing was applied on either day.
  for (const date of ['2026-12-12', '2026-12-13']) {
    const day = await svc.getToday(u3, 't3', date);
    assert.ok(day.slots.every((x) => x.status !== 'recipe'), date);
  }
});
