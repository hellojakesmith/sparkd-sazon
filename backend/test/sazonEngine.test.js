const { test } = require('node:test');
const assert = require('node:assert/strict');
const e = require('../src/services/sazon/engine');
const { requireCoach } = require('../src/middleware/auth');
const { roleForEmail } = require('../src/services/sazon/config');

const TARGETS = { calories: 1800, protein: 150, carbs: 170, fat: 58 };
const COUNTS = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };
const day = (over = {}) => e.computeDay({ targets: TARGETS, mealCounts: COUNTS, ...over });
const slot = (d, id) => d.slots.find((s) => s.id === id);
const budgetSum = (d) => e.roundMacros(e.sumMacros(d.slots.filter((s) => s.budget).map((s) => s.budget)));

test('1/1/1/2 weights reserve 25/30/30/7.5/7.5 of the day', () => {
  const d = day();
  assert.deepEqual(d.slots.map((s) => s.id), ['breakfast-1', 'lunch-1', 'dinner-1', 'snack-1', 'snack-2']);
  assert.equal(slot(d, 'breakfast-1').budget.calories, 450);
  assert.equal(slot(d, 'lunch-1').budget.calories, 540);
  assert.equal(slot(d, 'dinner-1').budget.calories, 540);
  assert.equal(slot(d, 'snack-1').budget.calories, 135);
  assert.equal(slot(d, 'breakfast-1').label, 'Breakfast');
  assert.equal(slot(d, 'snack-2').label, 'Snack 2');
  assert.equal(slot(d, 'snack-2').index, 2);
});

test('empty-slot budgets sum to remaining exactly, odd targets included', () => {
  for (const targets of [TARGETS, { calories: 1731, protein: 143.7, carbs: 161.3, fat: 54.9 }]) {
    const d = e.computeDay({ targets, mealCounts: COUNTS });
    assert.deepEqual(budgetSum(d), d.remaining);
  }
});

test('snack counts 0-3 normalise and still sum to the day', () => {
  for (const snack of [0, 1, 2, 3]) {
    const d = day({ mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack } });
    assert.equal(d.slots.length, 3 + snack);
    assert.deepEqual(budgetSum(d), TARGETS);
  }
  // No snacks: breakfast is 25/85 of the day, not a flat 25%.
  assert.equal(slot(day({ mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 0 } }), 'breakfast-1').budget.calories, 530);
});

test('a recipe selection redistributes what is left, never all to the next meal', () => {
  const d = day({ selections: { 'breakfast-1': { recipeId: 'r1', name: 'Huevos', photoUrl: null, macros: { calories: 400, protein: 35, carbs: 40, fat: 12 } } } });
  assert.equal(slot(d, 'breakfast-1').status, 'recipe');
  assert.equal(slot(d, 'breakfast-1').budget, null);
  assert.deepEqual(d.remaining, { calories: 1400, protein: 115, carbs: 130, fat: 46 });
  assert.deepEqual(budgetSum(d), d.remaining);
  assert.ok(slot(d, 'lunch-1').budget.calories < d.remaining.calories);
  assert.equal(slot(d, 'lunch-1').budget.calories, slot(d, 'dinner-1').budget.calories);
});

test('carb-heavy off-menu lunch shrinks dinner carbs (and only via the ledger)', () => {
  const before = slot(day(), 'dinner-1').budget;
  const d = day({ loggedMeals: [{ slotId: 'lunch-1', mealId: 'm1', name: 'Burrito', macros: { calories: 800, protein: 30, carbs: 110, fat: 25 } }] });
  assert.equal(slot(d, 'lunch-1').status, 'logged');
  assert.deepEqual(slot(d, 'lunch-1').selection.mealIds, ['m1']);
  assert.ok(slot(d, 'dinner-1').budget.carbs < before.carbs, `${slot(d, 'dinner-1').budget.carbs} !< ${before.carbs}`);
  assert.deepEqual(budgetSum(d), d.remaining);
});

test('unassigned logged food deducts but fills no slot; vanished-slot food too', () => {
  const d = day({ loggedMeals: [
    { slotId: null, mealId: 'a', name: 'Coffee', macros: { calories: 100, protein: 2, carbs: 12, fat: 4 } },
    { slotId: 'snack-4', mealId: 'b', name: 'Old slot', macros: { calories: 50, protein: 1, carbs: 6, fat: 2 } },
  ] });
  assert.deepEqual(d.unassigned, { calories: 150, protein: 3, carbs: 18, fat: 6 });
  assert.ok(d.slots.every((s) => s.status === 'empty'));
  assert.deepEqual(budgetSum(d), d.remaining);
});

test('swap and remove restore the ledger; vanished recipe selections are ignored', () => {
  const sel = (macros) => ({ 'lunch-1': { recipeId: 'r', name: 'X', photoUrl: null, macros } });
  const a = day({ selections: sel({ calories: 540, protein: 45, carbs: 51, fat: 17.4 }) });
  const swapped = day({ selections: sel({ calories: 300, protein: 20, carbs: 30, fat: 10 }) });
  assert.notDeepEqual(a.remaining, swapped.remaining);
  assert.deepEqual(day({ selections: {} }), day());
  const shrunk = e.computeDay({
    targets: TARGETS, mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 0 },
    selections: { 'snack-1': { recipeId: 'r', name: 'Gone', photoUrl: null, macros: { calories: 135, protein: 11, carbs: 13, fat: 4 } } },
  });
  assert.deepEqual(shrunk.consumed, { calories: 0, protein: 0, carbs: 0, fat: 0 });
});

test('logged food beats a recipe in the same slot; over-target budgets floor at 0', () => {
  const d = day({
    selections: { 'lunch-1': { recipeId: 'r', name: 'Planned', photoUrl: null, macros: { calories: 500, protein: 40, carbs: 50, fat: 15 } } },
    loggedMeals: [{ slotId: 'lunch-1', mealId: 'm', name: 'Actual', macros: { calories: 2000, protein: 60, carbs: 220, fat: 80 } }],
  });
  assert.equal(slot(d, 'lunch-1').status, 'logged');
  assert.ok(d.remaining.calories < 0);
  assert.ok(d.slots.filter((s) => s.budget).every((s) => s.budget.calories === 0 && s.budget.carbs === 0));
  assert.ok(slot(d, 'dinner-1').budget.protein > 0); // protein still owed
});

const BOWL = [
  { foodId: 'chicken', name: 'Chicken', unit: 'g', baseAmount: 150, tag: 'protein', baseMacros: { calories: 204, protein: 42, carbs: 0, fat: 4.05 } },
  { foodId: 'rice', name: 'Rice', unit: 'g', baseAmount: 150, tag: 'carb', baseMacros: { calories: 204, protein: 4.05, carbs: 46.05, fat: 0.45 } },
  { foodId: 'beans', name: 'Beans', unit: 'g', baseAmount: 100, tag: 'carb', baseMacros: { calories: 85, protein: 5.5, carbs: 15, fat: 0.3 } },
  { foodId: 'avo', name: 'Avocado', unit: 'g', baseAmount: 50, tag: 'fat', baseMacros: { calories: 80, protein: 1, carbs: 4, fat: 6.75 } },
  { foodId: 'salsa', name: 'Salsa', unit: 'g', baseAmount: 50, tag: 'fixed', baseMacros: { calories: 18, protein: 0.75, carbs: 3.5, fat: 0.1 } },
];

test('scaling approaches the budget with cross-macro contributions counted', () => {
  const budget = slot(day(), 'lunch-1').budget;
  const r = e.scaleRecipe(BOWL, budget);
  assert.ok(Math.abs(r.macros.protein - budget.protein) <= 2, JSON.stringify(r.macros));
  assert.ok(Math.abs(r.macros.carbs - budget.carbs) <= 2);
  assert.ok(Math.abs(r.macros.fat - budget.fat) <= 1.5);
  assert.ok(Math.abs(r.macros.calories - budget.calories) <= 25);
  assert.ok(['best', 'good'].includes(r.fit.label));
  // Carb-tagged ingredients keep Diana's proportions to each other.
  const rice = r.ingredients.find((i) => i.foodId === 'rice');
  const beans = r.ingredients.find((i) => i.foodId === 'beans');
  assert.ok(Math.abs(rice.amount / 150 - beans.amount / 100) < 0.02);
});

test('fixed toppings never move (seasonings/liquids: sazonJointSolve)', () => {
  const r = e.scaleRecipe(BOWL, { calories: 300, protein: 20, carbs: 30, fat: 8 });
  assert.equal(r.ingredients.find((i) => i.foodId === 'salsa').amount, 50);
});

test('bounds: 0.25x-3x, no negatives, even for absurd budgets', () => {
  for (const budget of [{ calories: 4000, protein: 400, carbs: 400, fat: 150 }, { calories: 50, protein: 2, carbs: 3, fat: 1 }]) {
    const r = e.scaleRecipe(BOWL, budget);
    for (const i of r.ingredients.filter((x) => x.tag !== 'fixed')) {
      assert.ok(i.amount >= i.baseAmount * 0.25 - 0.1 && i.amount <= i.baseAmount * 3 + 0.1, `${i.foodId} ${i.amount}`);
      assert.ok(i.amount > 0);
    }
  }
});

test('missing tag falls back to present tags and reports the gap', () => {
  const noFat = BOWL.filter((i) => i.tag !== 'fat');
  const r = e.scaleRecipe(noFat, slot(day(), 'lunch-1').budget);
  assert.ok(r.macros.fat < r.budget.fat);
  assert.ok(r.fit.deltas.fat < 0);
  assert.ok(Math.abs(r.macros.protein - r.budget.protein) <= 4);
});

test('poor fit is honest: a fat bomb cannot pose as a lean lunch', () => {
  const bomb = [
    { foodId: 'oil', name: 'Oil', unit: 'g', baseAmount: 60, tag: 'fixed', baseMacros: { calories: 510, protein: 0, carbs: 0, fat: 58 } },
    { foodId: 'chicken', name: 'Chicken', unit: 'g', baseAmount: 100, tag: 'protein', baseMacros: { calories: 136, protein: 28, carbs: 0, fat: 2.7 } },
  ];
  const r = e.scaleRecipe(bomb, slot(day(), 'lunch-1').budget);
  assert.equal(r.fit.label, 'poor');
  assert.ok(r.fit.deltas.fat > 30);
  assert.deepEqual(r.fit.deltas, e.roundMacros(e.subMacros(r.macros, r.budget)));
});

test('all-fixed recipe is served as written', () => {
  const r = e.scaleRecipe(BOWL.map((i) => ({ ...i, tag: 'fixed' })), slot(day(), 'lunch-1').budget);
  assert.ok(r.ingredients.every((i) => i.amount === i.baseAmount));
});

test('requireCoach: client is 403, coach passes', () => {
  const run = (req) => {
    let status = null; let nexted = false;
    requireCoach(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => { nexted = true; });
    return { status, nexted };
  };
  assert.deepEqual(run({ user: { role: 'client' } }), { status: 403, nexted: false });
  assert.deepEqual(run({ user: null }), { status: 403, nexted: false });
  assert.deepEqual(run({ user: { role: 'coach' } }), { status: null, nexted: true });
});

test('COACH_EMAILS allowlist is case-insensitive and comma-separated', () => {
  process.env.COACH_EMAILS = 'Diana@Example.com, other@example.com';
  assert.equal(roleForEmail('diana@example.com'), 'coach');
  assert.equal(roleForEmail('client@example.com'), 'client');
  delete process.env.COACH_EMAILS;
});
