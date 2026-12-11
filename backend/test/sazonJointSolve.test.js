/**
 * Bounded solver + joint day/planner portions (2026-12-11 audit fixes).
 * Pure tests run the real engine/service math on Diana's real menu;
 * integration (own DB, skipped without SAZON_TEST_MONGODB_URI) covers the
 * DB wiring: resolved-slot menu eligibility, future-plan reflow, snapshot
 * detail, and planner counts after a meal-count change.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/services/sazon/engine');
const guidance = require('../src/services/sazon/guidance');
const sazon = require('../src/services/sazon/sazonService');
const planner = require('../src/services/sazon/planner');
const { MENU } = require('../src/data/menu/menuData');
const { CATALOG } = require('../src/data/menu/catalog');

const foodMap = new Map(CATALOG.map((c) => [c.foodId, {
  gsId: c.foodId, name: c.name, calories: c.calories, protein: c.protein,
  carbs: c.carbs, fat: c.fat, servingSize: c.servingSize, servingUnit: c.unit,
  servingNote: '', category: c.aisle,
}]));
const recipe = (name) => {
  const r = MENU.find((x) => x.name === name);
  assert.ok(r, name);
  return { ...r, _id: r.sourceId, externalId: r.sourceId };
};
const RECIPES = MENU.filter((r) => r.status === 'published')
  .map((r) => ({ ...r, _id: r.sourceId, externalId: r.sourceId }));
const TARGETS = { calories: 1800, protein: 160, carbs: 160, fat: 58 };
const COUNTS = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };

function jointDay(picks, { targets = TARGETS, counts = COUNTS, loggedMeals = [] } = {}) {
  const selections = Object.fromEntries(Object.entries(picks).map(([slotId, r]) =>
    [slotId, { recipeId: r.sourceId, name: r.name, macros: engine.zeroMacros() }]));
  const day = engine.computeDay({ targets, mealCounts: counts, selections, loggedMeals });
  const { scaled, budgets } = sazon.jointScaleDay({
    targets, day, recipeBySlot: new Map(Object.entries(picks)), foodMap,
  });
  for (const [slotId, out] of scaled) if (out) selections[slotId] = { ...selections[slotId], macros: out.macros };
  return { scaled, budgets, final: engine.computeDay({ targets, mealCounts: counts, selections, loggedMeals }) };
}

test('solver regression: Loaded Chili Fries at a lean budget is not pinned at 3x beef', async () => {
  // Audit case. The old clamp-all-violators pass served 450 g of beef,
  // 901 kcal / 110 g protein / 33.9 g fat against this budget.
  const budget = { calories: 678, protein: 69.9, carbs: 78.9, fat: 8.2 };
  const out = await sazon.scaledRecipe(recipe('Loaded Chili Fries'), budget, foodMap);
  const beef = out.ingredients.find((i) => /Ground beef/.test(i.name));
  assert.ok(beef.amount < 200, `beef ${beef.amount}g`);
  assert.ok(Math.abs(out.fit.deltas.calories) <= 75, JSON.stringify(out.macros));
  assert.ok(out.fit.deltas.fat <= 5, JSON.stringify(out.macros));
  assert.notEqual(out.fit.label, 'best'); // protein is honestly short
});

test('bounded least squares: a bound that should release does', () => {
  // Unconstrained optimum violates both bounds in opposite directions;
  // the true bounded optimum leaves one factor free in the interior.
  const rows = [
    { a: [1, 1], b: 1 },
    { a: [1, -1], b: 3 },
    { a: [0.2, 0], b: 0.2 },
  ];
  const x = engine.solveBoundedLSQ(rows, 2, 0.25, 3);
  let best = null;
  for (let a = 0.25; a <= 3.001; a += 0.01) for (let b = 0.25; b <= 3.001; b += 0.01) {
    const score = rows.reduce((s, r) => s + (r.a[0] * a + r.a[1] * b - r.b) ** 2, 0);
    if (!best || score < best.score) best = { a, b, score };
  }
  assert.ok(Math.abs(x[0] - best.a) < 0.05 && Math.abs(x[1] - best.b) < 0.05,
    `${x} vs grid ${best.a},${best.b}`);
});

test('missing tags are one-sided: no chasing unreachable carbs, overshoot still counts', async () => {
  const chicken = recipe('Juicy Chicken Breast with "Put That Sh*t On Everything" Sauce');
  const out = await sazon.scaledRecipe(chicken,
    { calories: 972, protein: 63, carbs: 112.1, fat: 28.8 }, foodMap);
  assert.equal(out.scaling, 'partial');
  assert.ok(Math.abs(out.macros.protein - 63) <= 2, JSON.stringify(out.macros)); // protein, not 3x
  assert.ok(out.fit.deltas.carbs < -50); // gap reported, never faked
  assert.match(out.caution, /carbs short/);
  // A fatty protein against a tiny fat budget: the fat row has no tag, but
  // its overshoot still pulls the portion down.
  const fatty = [{ foodId: 'x', name: 'Salmon', unit: 'g', baseAmount: 170, tag: 'protein',
    baseMacros: { calories: 354, protein: 34, carbs: 0, fat: 22 } }];
  const lean = engine.scaleRecipe(fatty, { calories: 600, protein: 60, carbs: 60, fat: 8 });
  assert.ok(lean.macros.protein < 55, JSON.stringify(lean.macros));
});

test('practical quantities: whole eggs, half cans, measurable grams, macros from final amounts', async () => {
  const out = await sazon.scaledRecipe(recipe('Egg Salad, Chips & Dip'),
    { calories: 540, protein: 48, carbs: 48, fat: 17 }, foodMap);
  const egg = out.ingredients.find((i) => i.unit === 'egg');
  assert.equal(egg.amount % 1, 0);
  for (const i of out.ingredients.filter((x) => x.unit === 'g' && x.tag !== 'fixed')) {
    if (i.amount >= 100) assert.equal(i.amount % 5, 0, `${i.name} ${i.amount}`);
    else if (i.amount >= 10) assert.equal(i.amount % 1, 0, `${i.name} ${i.amount}`);
  }
  assert.deepEqual(out.macros,
    engine.roundMacros(engine.sumMacros(out.ingredients.map((i) => i.macros))));
  assert.equal(engine.practicalAmount({ unit: 'can', baseAmount: 1 }, 1.3), 1.5);
  assert.equal(engine.practicalAmount({ unit: 'tortilla', baseAmount: 3 }, 0.7), 1);
  assert.equal(engine.practicalAmount({ unit: 'bottle', baseAmount: 0.33 }, 0.4), 0.5);
});

test('fixed seasonings/liquids scale sublinearly; produce and pours never move', async () => {
  const small = await sazon.scaledRecipe(recipe('Protein Tres Leches Cake'),
    { calories: 107, protein: 18.4, carbs: 9.8, fat: 2.8 }, foodMap);
  const water = small.ingredients.find((i) => i.name === 'Water');
  const sweetener = small.ingredients.find((i) => /sweetener/i.test(i.name));
  assert.ok(water.amount < 70, `water ${water.amount}ml of 120`);
  assert.ok(sweetener.amount < 25, `sweetener ${sweetener.amount}g of 35`);
  const drink = await sazon.scaledRecipe(recipe('Ranch Water'),
    { calories: 600, protein: 50, carbs: 60, fat: 20 }, foodMap);
  assert.equal(drink.scaling, 'fixed');
  assert.ok(drink.ingredients.every((i) => i.amount === i.baseAmount));
  assert.match(drink.caution, /Fixed pour.*can't carry/);
});

test('joint day: recipes compensate, pick order does not matter, empty slots keep their reserve', () => {
  const picks = {
    'breakfast-1': recipe('Cottage Cheese Pancakes'),
    'lunch-1': recipe('Juicy Chicken Breast with "Put That Sh*t On Everything" Sauce'), // no carb/fat tag
    'dinner-1': recipe('Loaded Chili Fries'),
    'snack-1': recipe('Arroz Con Leche'),
    'snack-2': recipe('Pan Dulce'),
  };
  const { final, scaled } = jointDay(picks);
  const err = engine.subMacros(final.consumed, TARGETS);
  assert.ok(Math.abs(err.calories) <= 90, JSON.stringify(err));
  assert.ok(Math.abs(err.protein) <= 10 && Math.abs(err.carbs) <= 12, JSON.stringify(err));
  // Same dishes, reverse insertion: identical portions.
  const reversed = jointDay(Object.fromEntries(Object.entries(picks).reverse()));
  for (const slotId of Object.keys(picks)) {
    assert.deepEqual(reversed.scaled.get(slotId).macros, scaled.get(slotId).macros, slotId);
  }
  // One pick alone gets its nominal share, never the whole day.
  const alone = jointDay({ 'dinner-1': picks['dinner-1'] });
  assert.equal(alone.budgets.get('dinner-1').calories, 540);
  assert.ok(alone.scaled.get('dinner-1').macros.calories < 800);
});

test('joint day: a drink is a fixed constant whose calories come out of the meals', () => {
  const meals = {
    'breakfast-1': recipe('Cottage Cheese Pancakes'),
    'lunch-1': recipe('Chicken Burrito Bowl With High Protein Guac'),
    'dinner-1': recipe('Loaded Chili Fries'),
    'snack-1': recipe('Pan Dulce'),
  };
  const withDrink = jointDay({ ...meals, 'snack-2': recipe('Ranch Water') });
  const drink = withDrink.scaled.get('snack-2');
  assert.ok(drink.ingredients.every((i) => i.amount === i.baseAmount));
  assert.equal(drink.macros.calories, 147);
  const err = engine.subMacros(withDrink.final.consumed, TARGETS);
  // Ethanol calories carry no macros, so a perfect day is impossible — but
  // the day lands near the targets instead of a whole snack short/over.
  assert.ok(Math.abs(err.calories) <= 130, JSON.stringify(err));
  assert.ok(Math.abs(err.protein) <= 10, JSON.stringify(err));
});

test('planner portions compensate across kinds; a partial plan is never inflated', () => {
  const budgets = planner.budgetsByKind({ targets: TARGETS, mealCounts: COUNTS });
  const items = [
    { key: 'b', recipe: recipe('Cottage Cheese Pancakes'), budget: budgets.breakfast, times: 7 },
    { key: 'l', recipe: recipe('Juicy Chicken Breast with "Put That Sh*t On Everything" Sauce'), budget: budgets.lunch, times: 7 },
    { key: 'd', recipe: recipe('Loaded Chili Fries'), budget: budgets.dinner, times: 7 },
    { key: 's', recipe: recipe('Pan Dulce'), budget: budgets.snack, times: 14 },
  ];
  const joint = planner.compensatedPortions(items, foodMap);
  const avg = engine.scaleMacros(
    engine.sumMacros(items.map((x) => engine.scaleMacros(joint.get(x.key).macros, x.times))), 1 / 7);
  const err = engine.subMacros(avg, TARGETS);
  assert.ok(Math.abs(err.calories) <= 100, JSON.stringify(err));
  assert.ok(Math.abs(err.protein) <= 10, JSON.stringify(err));
  const partial = planner.compensatedPortions([items[0]], foodMap);
  assert.ok(partial.get('b').macros.calories < budgets.breakfast.calories + 150);
});

test('honesty: worst macro caps the label, under-shoot and last-slot copy, unquantified not counted', async () => {
  const fit = engine.fitFor({ calories: 500, protein: 30, carbs: 50, fat: 15 },
    { calories: 500, protein: 50, carbs: 50, fat: 15 });
  assert.ok(['fair', 'poor'].includes(fit.label), JSON.stringify(fit));
  assert.equal(fit.worstMacro, 'protein');
  const scaled = { budget: { calories: 500, protein: 50, carbs: 50, fat: 15 },
    macros: { calories: 350, protein: 48, carbs: 20, fat: 14 } };
  scaled.fit = engine.fitFor(scaled.macros, scaled.budget);
  assert.match(guidance.cautionFor(scaled), /carbs short.*rest of your day will adjust/s);
  assert.match(guidance.cautionFor(scaled, { isLastSlot: true }), /last open meal/);
  assert.doesNotMatch(guidance.cautionFor(scaled, { isLastSlot: true }), /rest of your day will adjust/);
  const baleadas = await sazon.scaledRecipe(recipe('Mini Baleadas'),
    { calories: 450, protein: 40, carbs: 40, fat: 14 }, foodMap, { budgetKind: 'typical' });
  assert.equal(baleadas.budgetKind, 'typical');
  assert.equal(baleadas.isBestFit, false); // a lone recipe never badges itself
  assert.ok(!baleadas.unquantifiedIngredients.some((x) => /1 cup black beans/i.test(x)),
    JSON.stringify(baleadas.unquantifiedIngredients)); // weighed in the list already
  assert.ok(baleadas.unquantified.every((x) => x.countedInMacros === false));
});

test('off-menu lunch: a chosen dinner auto-adjusts, an empty dinner gets suggestions', () => {
  const lunch = { slotId: 'lunch-1', mealId: 'm', name: 'Pasta out',
    macros: { calories: 850, protein: 25, carbs: 125, fat: 22 } };
  // Dinner already selected: the joint reflow the log triggers drops its
  // carbs hard and preserves (here raises) protein toward what is left.
  const dinner = recipe('Chicken Burrito Bowl With High Protein Guac');
  const before = jointDay({ 'dinner-1': dinner }).scaled.get('dinner-1');
  const after = jointDay({ 'dinner-1': dinner }, { loggedMeals: [lunch] }).scaled.get('dinner-1');
  assert.ok(after.macros.carbs < before.macros.carbs - 20,
    `carbs ${before.macros.carbs} -> ${after.macros.carbs}`);
  assert.ok(after.macros.protein >= before.macros.protein,
    `protein ${before.macros.protein} -> ${after.macros.protein}`);
  assert.ok(after.macros.calories < before.macros.calories);

  // Dinner empty: real published, non-alcohol recipes portioned to the
  // actual remaining reserve, ranked for the gap the lunch left.
  const day = engine.computeDay({ targets: TARGETS, mealCounts: COUNTS, loggedMeals: [lunch] });
  const sugg = sazon.suggestionsForDay(day, RECIPES, foodMap, guidance.analyzeDay(day));
  const dinnerSlot = day.slots.find((x) => x.id === 'dinner-1');
  const list = sugg.get('dinner-1');
  assert.equal(list.length, 3);
  assert.deepEqual(sugg.get('lunch-1'), []); // filled slot
  for (const x of list) {
    assert.ok(x.recipeId && x.name && 'photoUrl' in x && x.macros && x.fit && 'caution' in x);
    assert.deepEqual(x.budget, dinnerSlot.budget);
    assert.equal(x.budgetKind, 'slot');
    assert.ok(!RECIPES.find((r) => r.sourceId === x.recipeId).alcohol);
    assert.ok(sazon.eligibleOf(RECIPES.find((r) => r.sourceId === x.recipeId)).includes('dinner'));
  }
  // The lead actually closes the carb-tight gap: near the 15 g carb reserve,
  // carrying the protein the pasta did not.
  assert.ok(list[0].macros.carbs <= dinnerSlot.budget.carbs + 8, JSON.stringify(list[0]));
  assert.ok(list[0].macros.protein >= dinnerSlot.budget.protein - 10, JSON.stringify(list[0]));
  // No two open slots lead with the same dish; snacks never suggest a drink.
  const leads = [...sugg.values()].filter((x) => x.length).map((x) => x[0].recipeId);
  assert.equal(new Set(leads).size, leads.length);
  assert.ok(sugg.get('snack-1').every((x) => !RECIPES.find((r) => r.sourceId === x.recipeId).alcohol));
});

// ── Integration ──────────────────────────────────────────────────────────────
function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-jointsolve`;
  return url.toString();
}
const URI = testUri();
const maybe = URI ? test : test.skip;
let mongoose; const id = {};
const dayStr = (offset) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
let mkClient;

before(async () => {
  if (!URI) return;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  const User = require('../src/models/User');
  const CoachRecipe = require('../src/models/CoachRecipe');
  const GetSparkdFood = require('../src/models/GetSparkdFood');
  await GetSparkdFood.create([
    { gsId: 'j-chicken', name: 'Chicken', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 'j-rice', name: 'Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
    { gsId: 'j-avo', name: 'Avocado', calories: 160, protein: 2, carbs: 8, fat: 13.5, servingSize: 100, servingUnit: 'g' },
    { gsId: 'j-salsa', name: 'Salsa', calories: 36, protein: 1.5, carbs: 7, fat: 0.2, servingSize: 100, servingUnit: 'g' },
  ]);
  const coach = await User.create({ tenantId: 't-coach', email: 'coach@joint.local', password: 'test-pass-1', role: 'coach' });
  const make = async (key, category, extra = {}) => {
    const r = await CoachRecipe.create({
      coachId: coach._id, name: key, category, status: 'published',
      description: 'A bowl', instructions: ['Cook it'], prepTimeMinutes: 5, cookTimeMinutes: 10,
      unquantifiedIngredients: ['Salt to taste'],
      ingredients: [
        { foodId: 'j-chicken', amount: 120, tag: 'protein' },
        { foodId: 'j-rice', amount: 120, tag: 'carb' },
        { foodId: 'j-avo', amount: 40, tag: 'fat' },
        { foodId: 'j-salsa', amount: 30, tag: 'fixed' },
      ], ...extra,
    });
    id[key] = String(r._id);
  };
  await make('lunchOnly', 'lunch');
  await make('dinnerOnly', 'dinner');
  await make('dual', 'lunch', { eligibleCategories: ['lunch', 'dinner'] });
  await make('snack', 'snack');
  await make('breakfast', 'breakfast');
  mkClient = async (email) => {
    const u = await User.create({ tenantId: `t-${email}`, email, password: 'test-pass-1', role: 'client' });
    await sazon.saveSetup(u._id, u.tenantId, { targets: TARGETS, mealCounts: COUNTS, date: dayStr(0) });
    return u;
  };
});
after(async () => { if (mongoose) await mongoose.connection.close(); });

maybe('menu eligibility follows the resolved slot; snapshot carries the cookable detail', async () => {
  const u = await mkClient('menu@joint.local');
  const date = dayStr(0);
  const afterPick = await sazon.selectRecipe(u._id, u.tenantId, 'lunch-1', { date, recipeId: id.lunchOnly });
  const sel = afterPick.slots.find((x) => x.id === 'lunch-1').selection;
  assert.deepEqual(sel.instructions, ['Cook it']);
  assert.ok(sel.ingredients.length && sel.macros.calories > 0);
  assert.equal(sel.description, 'A bowl');
  assert.equal(sel.scaling, 'scaled');
  assert.deepEqual(sel.unquantified, [{ text: 'Salt to taste', countedInMacros: false }]);
  assert.ok(sel.budget && sel.fit);
  // Dinner is the open lunch/dinner slot now: the lunch-only dish is gone.
  const menu = await sazon.getMenu(u._id, u.tenantId, { tab: 'lunch_dinners', date });
  assert.equal(menu.slotId, 'dinner-1');
  assert.equal(menu.budgetKind, 'slot');
  assert.ok(!menu.recipes.some((r) => r.name === 'lunchOnly'), menu.recipes.map((r) => r.name).join());
  assert.ok(menu.recipes.filter((r) => r.isBestFit).length <= 1);
  assert.deepEqual(menu.unavailable, []);
});

maybe('setup change reflows future plans, never the past; unassigned anchor reflows', async () => {
  const u = await mkClient('future@joint.local');
  const pick = async (date) => (await sazon.selectRecipe(u._id, u.tenantId, 'dinner-1',
    { date, recipeId: id.dual })).slots.find((x) => x.id === 'dinner-1').selection;
  const past = await pick(dayStr(-3));
  const future = await pick(dayStr(7));
  await sazon.saveSetup(u._id, u.tenantId, {
    targets: { calories: 2600, protein: 210, carbs: 260, fat: 78 }, mealCounts: COUNTS, date: dayStr(0),
  });
  const futureAfter = (await sazon.getToday(u._id, u.tenantId, dayStr(7)))
    .slots.find((x) => x.id === 'dinner-1').selection;
  const pastAfter = (await sazon.getToday(u._id, u.tenantId, dayStr(-3)))
    .slots.find((x) => x.id === 'dinner-1').selection;
  assert.ok(futureAfter.macros.calories > future.macros.calories + 100,
    `${future.macros.calories} -> ${futureAfter.macros.calories}`);
  assert.deepEqual(pastAfter.macros, past.macros);
  // 'unassigned' is not an anchor and never a silent no-op.
  const day = await sazon.reflowDay(u._id, u.tenantId, dayStr(7), 'unassigned');
  assert.ok(day.slots.find((x) => x.id === 'dinner-1').selection.macros.calories > 0);
});

maybe('planner: meal-count change re-derives counts, deltas and warnings returned', async () => {
  const u = await mkClient('planner@joint.local');
  let plan = await planner.savePlanner(u._id, u.tenantId, { days: 7, selections: [
    { recipeId: id.breakfast, times: null }, { recipeId: id.dual, times: null },
    { recipeId: id.snack, times: null }] });
  assert.equal(plan.selections.find((x) => x.recipe.name === 'snack').times, 14);
  assert.ok(plan.averageDailyDeltas && Array.isArray(plan.warnings));
  assert.ok(plan.selections.every((x) => x.recipe.compensated));
  await sazon.saveSetup(u._id, u.tenantId, {
    targets: TARGETS, mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 1 }, date: dayStr(0),
  });
  plan = await planner.getPlanner(u._id, u.tenantId);
  assert.equal(plan.selections.find((x) => x.recipe.name === 'snack').times, 7); // not 14
  assert.ok(plan.coverage.every((c) => c.over === 0), JSON.stringify(plan.coverage));
});

maybe('off-menu lunch: blank stays blank, then dinner suggestions and auto-rescale', async () => {
  const Meal = require('../src/models/Meal');
  const u = await mkClient('suggest@joint.local');
  const date = dayStr(0);
  const blank = await sazon.getToday(u._id, u.tenantId, date);
  assert.ok(blank.slots.every((x) => Array.isArray(x.suggestions) && !x.suggestions.length),
    'Dec 10 rule: a blank day suggests nothing');
  await Meal.create({
    tenantId: u.tenantId, userId: u._id, type: 'lunch', quantity: 1,
    sazonDate: date, sazonSlotId: 'lunch-1',
    foodItem: { name: 'Pasta out', servingSize: 1, servingUnit: 'serving',
      calories: 850, protein: 25, carbs: 125, fat: 22 },
  });
  const day = await sazon.getToday(u._id, u.tenantId, date);
  const dinner = day.slots.find((x) => x.id === 'dinner-1');
  assert.ok(dinner.suggestions.length >= 1, 'empty dinner suggests automatically');
  assert.ok(dinner.suggestions.every((x) => x.recipeId && x.name && x.macros && x.fit
    && x.budgetKind === 'slot'));
  assert.deepEqual(dinner.suggestions[0].budget, dinner.budget);
  assert.deepEqual(day.slots.find((x) => x.id === 'lunch-1').suggestions, []);

  // Dinner chosen first, then the off-menu lunch lands: portions move.
  const v = await mkClient('rescale@joint.local');
  const before = (await sazon.selectRecipe(v._id, v.tenantId, 'dinner-1',
    { date, recipeId: id.dual })).slots.find((x) => x.id === 'dinner-1').selection;
  await Meal.create({
    tenantId: v.tenantId, userId: v._id, type: 'lunch', quantity: 1,
    sazonDate: date, sazonSlotId: 'lunch-1',
    foodItem: { name: 'Pasta out', servingSize: 1, servingUnit: 'serving',
      calories: 850, protein: 25, carbs: 125, fat: 22 },
  });
  const after = (await sazon.reflowDay(v._id, v.tenantId, date, 'lunch-1'))
    .slots.find((x) => x.id === 'dinner-1').selection;
  assert.ok(after.macros.carbs < before.macros.carbs - 15,
    `carbs ${before.macros.carbs} -> ${after.macros.carbs}`);
  assert.ok(after.macros.protein >= before.macros.protein - 5,
    `protein ${before.macros.protein} -> ${after.macros.protein}`);
});
