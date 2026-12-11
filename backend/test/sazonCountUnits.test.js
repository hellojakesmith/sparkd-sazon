const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAiItems, fixSnapshotUnit } = require('../src/utils/countUnits');
const { _internals } = require('../src/services/myRecipeService');

test('3 whole eggs are a count, never 3 g; plausible macros kept', () => {
  const [egg] = normalizeAiItems([{ name: 'Egg (Whole)', quantity: 3, unit: 'g', calories: 216, protein: 18.9, carbs: 1.8, fat: 15, fiber: 0 }]);
  assert.deepEqual([egg.quantity, egg.unit, egg.calories, egg.protein], [3, 'whole', 216, 18.9]);
});

test('egg macros that cannot be eggs are repaired from the verified egg', () => {
  const [egg] = normalizeAiItems([{ name: 'Eggs', quantity: 3, unit: 'g', calories: 4, protein: 0.4, carbs: 0, fat: 0.3, fiber: 0 }]);
  assert.deepEqual([egg.unit, egg.calories, egg.protein, egg.fat], ['whole', 216, 18.9, 15]);
});

test('weighed eggs, egg whites and other grams are untouched', () => {
  const items = normalizeAiItems([
    { name: 'Scrambled eggs', quantity: 150, unit: 'g', calories: 220 },
    { name: 'Egg whites', quantity: 100, unit: 'g', calories: 52 },
    { name: 'Banana', quantity: 100, unit: 'g', calories: 89 },
    { name: 'Egg (Whole)', quantity: 3, unit: 'whole', calories: 216 },
  ]);
  assert.deepEqual(items.map((i) => [i.quantity, i.unit]), [[150, 'g'], [100, 'g'], [100, 'g'], [3, 'whole']]);
});

test('logger/My Recipe snapshot: AI-shaped 3 g eggs become 3 whole, 100g foods do not', () => {
  const [item] = _internals.validItems([{ foodItem: { name: 'Egg (Whole)', calories: 216, protein: 18.9, carbs: 1.8, fat: 15, servingSize: 3, servingUnit: 'g' }, quantity: 3 }]);
  assert.equal(item.foodItem.servingUnit, 'whole');
  assert.deepEqual(_internals.itemMacros(item), { calories: 216, protein: 18.9, carbs: 1.8, fat: 15, fiber: 0, sugar: 0, sodium: 0 });
  assert.equal(fixSnapshotUnit({ name: 'Egg', servingSize: 100, servingUnit: 'g' }, 3).servingUnit, 'g');
});
