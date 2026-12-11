/** Eating-out fixes: drinks in every AI prompt, honest unclear photos,
 *  copy that scales with how far over the day is. Pure, no DB, no AI call. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../src/services/sazon/engine');
const { analyzeDay, cautionFor } = require('../src/services/sazon/guidance');
const { DRINK_RULES, PHOTO_CLARITY_RULES, PHOTO_MAX_OUTPUT_TOKENS, normalizePhotoResult } =
  require('../src/services/aiService');

test('drink rules: named drinks, counts, ethanol calories without fake macros', () => {
  for (const drink of ['mimosas', 'tequila', 'wine', 'beer', 'coffee', 'juice', 'shots']) {
    assert.match(DRINK_RULES, new RegExp(drink, 'i'), drink);
  }
  assert.match(DRINK_RULES, /Count every glass, shot, can, bottle or cup/);
  assert.match(DRINK_RULES, /ethanol is about 7 kcal per gram/);
  assert.match(DRINK_RULES, /0g protein, 0g carbs, 0g fat/);
  assert.match(DRINK_RULES, /NEVER add fake carbs, fat or protein/);
  // All three logging prompts (chat, photo-only, text) carry the rules.
  const src = fs.readFileSync(path.join(__dirname, '../src/services/aiService.js'), 'utf8');
  assert.equal((src.match(/\$\{DRINK_RULES\}/g) || []).length, 3);
  assert.equal((src.match(/\$\{PHOTO_CLARITY_RULES\}/g) || []).length, 1);
  assert.ok(PHOTO_MAX_OUTPUT_TOKENS >= 3072, 'multi-item photo is not truncated at 1024');
  assert.match(src, /maxOutputTokens: PHOTO_MAX_OUTPUT_TOKENS/);
});

test('unclear photo: honest empty result, never invented items', () => {
  assert.match(PHOTO_CLARITY_RULES, /EMPTY items list/);
  assert.match(PHOTO_CLARITY_RULES, /Never invent likely items/);
  const unclear = normalizePhotoResult({
    summary: 'Got it!', confidence: 'unclear', note: 'Too dark to make out the plate.',
    items: [{ name: 'Invented burger', calories: 800 }],
  });
  assert.deepEqual([unclear.done, unclear.items, unclear.confidence], [false, [], 'unclear']);
  assert.match(unclear.reply, /Too dark/);
  assert.equal(normalizePhotoResult({ confidence: 'high', items: [] }).done, false);
  const low = normalizePhotoResult({
    summary: 'Logged what was clear.', confidence: 'low', note: 'Side dish left out.',
    items: [{ name: 'Mimosa (2 glasses)', quantity: 360, unit: 'ml', calories: 240, protein: 0, carbs: 18, fat: 0, fiber: 0 }],
  });
  assert.deepEqual([low.done, low.confidence, low.note], [true, 'low', 'Side dish left out.']);
});

const targets = { calories: 1900, protein: 180, carbs: 220, fat: 60 };
const mealCounts = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };
const logged = (slotId, macros) => ({ slotId, mealId: slotId, name: 'Out', macros });
const dayWith = (b, l) => engine.computeDay({
  targets, mealCounts, loggedMeals: [logged('breakfast-1', b), logged('lunch-1', l)],
});
const half = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v / 2]));

test('copy: Fat is, over scales by magnitude, zero budget promises no rebalance', () => {
  const fatTight = analyzeDay(dayWith(
    { calories: 500, protein: 45, carbs: 50, fat: 28 },
    { calories: 500, protein: 45, carbs: 50, fat: 22 }));
  assert.equal(fatTight.headline, 'Fat is nearly there.');

  const little = analyzeDay(dayWith(...[0, 0].map(() => half(
    { calories: 1980, protein: 175, carbs: 215, fat: 57 }))));
  assert.match(little.headline, /A little over on calories/);
  const moderate = analyzeDay(dayWith(...[0, 0].map(() => half(
    { calories: 2100, protein: 190, carbs: 230, fat: 65 }))));
  assert.equal(moderate.headline, 'Over on calories today.');
  assert.match(moderate.detail, /may not fully balance/);
  const well = analyzeDay(dayWith(...[0, 0].map(() => half(
    { calories: 2700, protein: 200, carbs: 260, fat: 75 }))));
  assert.equal(well.headline, 'Well over on calories today.');
  assert.match(well.detail, /800 kcal over/);
  assert.match(well.detail, /can't balance that away/);
  assert.doesNotMatch(well.headline, /easy to balance/);

  const budget = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const macros = { calories: 420, protein: 35, carbs: 30, fat: 14 };
  const caution = cautionFor({ macros, budget, fit: engine.fitFor(macros, budget) });
  assert.match(caution, /No calories left/);
  assert.match(caution, /adds 420 kcal/);
  assert.doesNotMatch(caution, /will adjust around it/);
  const drink = cautionFor(
    { macros: { calories: 97, protein: 0, carbs: 0, fat: 0 }, budget,
      fit: engine.fitFor({ calories: 97, protein: 0, carbs: 0, fat: 0 }, budget) },
    { alcohol: true });
  assert.match(drink, /No calories left/);
  assert.match(drink, /can't carry your protein/);
});
