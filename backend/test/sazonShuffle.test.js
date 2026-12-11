/** Plan My Day Shuffle: exclusions, not a nonce hint. Pure rotation
 * tiers plus real-Mongo plan -> shuffle -> shuffle (own DB), with a
 * stubborn mocked AI and with no AI at all. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const aiPlan = require('../src/services/sazon/aiPlan');

const slot = (id, label, ids) => ({ id, label, candidates: ids.map((x) => ({ id: x, name: x })) });
const pick = (slotId, recipeId) => ({ slotId, recipeId });

test('shuffle memory parses defensively and caps at six plans', () => {
  assert.deepEqual(aiPlan.parseShufflePlans(), []);
  assert.deepEqual(aiPlan.parseShufflePlans({ previousPlan: 'nope', shuffleHistory: [42, null] }), []);
  const plans = aiPlan.parseShufflePlans({
    previousPlan: [pick('lunch-1', 'a'), pick('lunch-1', 'dup'), pick('dinner-1', ''), { slotId: 7, recipeId: 'x' }],
    shuffleHistory: Array.from({ length: 9 }, (_, i) => [pick('lunch-1', `h${i}`)]),
  });
  assert.equal(plans.length, 6);
  assert.deepEqual(plans[0], [pick('lunch-1', 'a')]);
  assert.deepEqual(plans[1], [pick('lunch-1', 'h0')]);
});

test('rotation tiers: unseen, then oldest sighting, previous day last', () => {
  // Previous day: a at lunch, b at dinner. Earlier shuffles: c, then d.
  const plans = [
    [pick('lunch-1', 'a'), pick('dinner-1', 'b')],
    [pick('lunch-1', 'c')],
    [pick('lunch-1', 'd')],
  ];
  const allowed = (ids) => aiPlan.allowedCandidates(slot('lunch-1', 'Lunch', ids), plans).map((c) => c.id);
  assert.deepEqual(allowed(['a', 'b', 'c', 'd', 'e']), ['e']); // unseen wins
  assert.deepEqual(allowed(['a', 'b', 'c', 'd']), ['d']); // oldest, not a bounce to c
  assert.deepEqual(allowed(['a', 'b']), ['b']); // previous dinner before the same lunch
  assert.deepEqual(allowed(['a']), ['a']); // no alternative: keep, never invent
  // The AI prompt is built from allowedCandidates, so the model never
  // even sees a repeat while a fresh dish exists.
});

test('repair: fresh AI pick kept, constrained meal not robbed, stuck meal named', () => {
  const lunch = slot('lunch-1', 'Lunch', ['a', 'b', 'c']);
  const plans = [[pick('lunch-1', 'a')]];
  assert.equal(aiPlan.validatePicks([pick('lunch-1', 'c')], [lunch], 's', plans).get('lunch-1').id, 'c');
  assert.notEqual(aiPlan.validatePicks([pick('lunch-1', 'a')], [lunch], 's', plans).get('lunch-1').id, 'a');

  // Dinner can only change to x; lunch (x or y) must not take it first.
  const slots = [slot('lunch-1', 'Lunch', ['x', 'y']), slot('dinner-1', 'Dinner', ['x', 'd'])];
  const chosen = aiPlan.validatePicks([], slots, 's', [[pick('lunch-1', 'old'), pick('dinner-1', 'd')]]);
  assert.equal(chosen.get('dinner-1').id, 'x');
  assert.equal(chosen.get('lunch-1').id, 'y');

  const stuck = [slot('breakfast-1', 'Breakfast', ['a']), slot('lunch-1', 'Lunch', ['b', 'c'])];
  const before = [[pick('breakfast-1', 'a'), pick('lunch-1', 'b')]];
  const after = aiPlan.validatePicks([], stuck, 's', before);
  assert.equal(after.get('lunch-1').id, 'c');
  assert.match(aiPlan.repeatNote(stuck, after, before), /Breakfast stayed the same/);
  assert.equal(aiPlan.repeatNote(stuck, after, []), null);
});

// ── Integration ──────────────────────────────────────────────────────────────
const base = process.env.SAZON_TEST_MONGODB_URI;
let mongoose; let svc;
const targets = { calories: 1900, protein: 180, carbs: 220, fat: 60 };
const mealCounts = { breakfast: 1, lunch: 1, dinner: 1, snack: 1 };
before(async () => {
  if (!base) return;
  process.env.SAZON_AUTO_SEED_MENU = 'false';
  mongoose = require('mongoose');
  await mongoose.connect(`${base.replace(/\/$/, '')}-shuffle`);
  await mongoose.connection.dropDatabase();
  const Food = require('../src/models/GetSparkdFood');
  const Recipe = require('../src/models/CoachRecipe');
  await Food.create([
    { gsId: 's-chicken', name: 'Chicken', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 's-rice', name: 'Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
    { gsId: 's-avo', name: 'Avocado', calories: 160, protein: 2, carbs: 8, fat: 13.5, servingSize: 100, servingUnit: 'g' },
  ]);
  const coachId = new mongoose.Types.ObjectId();
  const ingredients = [
    { foodId: 's-chicken', amount: 150, tag: 'protein' },
    { foodId: 's-rice', amount: 150, tag: 'carb' },
    { foodId: 's-avo', amount: 50, tag: 'fat' },
  ];
  const mk = (name, category, extra = {}) => ({ coachId, name, category, status: 'published', ingredients, ...extra });
  await Recipe.create([
    ...[1, 2, 3, 4, 5].map((n) => mk(`Breakfast ${n}`, 'breakfast')),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => mk(`Main ${n}`, 'lunch', { eligibleCategories: ['lunch', 'dinner'] })),
    ...[1, 2, 3, 4, 5].map((n) => mk(`Snack ${n}`, 'snack')),
  ]);
  svc = require('../src/services/sazon/sazonService');
});
after(async () => { aiPlan._setTestChooser(null); if (mongoose) await mongoose.connection.close(); });
const maybe = base ? test : test.skip;

const picksOf = (plan) => plan.items.map(({ slotId, recipeId }) => ({ slotId, recipeId }));
const bySlot = (plan) => new Map(plan.items.map((i) => [i.slotId, i.recipeId]));
// Exactly what the frontend sends: plan on screen + the ones before it.
const shuffle = (seen, nonce) => ({
  nonce, previousPlan: picksOf(seen[0]), shuffleHistory: seen.slice(1).map(picksOf),
});
function assertEverySlotChanged(before, after, label) {
  assert.deepEqual([...bySlot(after).keys()].sort(), [...bySlot(before).keys()].sort(), label);
  for (const [slotId, recipeId] of bySlot(before)) {
    assert.notEqual(bySlot(after).get(slotId), recipeId, `${label}: ${slotId} repeated`);
  }
}
function assertDisjoint(plans, label) {
  const all = plans.flatMap((p) => p.items.map((i) => i.recipeId));
  assert.equal(new Set(all).size, all.length, `${label}: a dish came back`);
}
async function freshUser(tenant) {
  const userId = new mongoose.Types.ObjectId();
  await svc.saveSetup(userId, tenant, { targets, mealCounts });
  return userId;
}

maybe('AI hands back the same day every time: repair still shuffles, no bounce', async () => {
  const userId = await freshUser('shuffle-ai');
  const date = '2026-12-11';
  let stubborn = null; let seenByAI = null;
  aiPlan._setTestChooser(async (args) => {
    seenByAI = args.shufflePlans;
    if (stubborn) return stubborn; // the live bug: same best fits again
    const used = new Set();
    return args.slots.map((s) => {
      const c = s.candidates.find((x) => !used.has(x.id));
      used.add(c.id);
      return { slotId: s.id, recipeId: c.id };
    });
  });
  try {
    const plan = await svc.planDay(userId, 'shuffle-ai', { date });
    assert.equal(plan.source, 'ai');
    stubborn = picksOf(plan);
    const one = await svc.planDay(userId, 'shuffle-ai', { date, ...shuffle([plan], 'n1') });
    assert.deepEqual(seenByAI, [picksOf(plan)]); // exclusions reach the AI call
    assertEverySlotChanged(plan, one, 'shuffle 1');
    const two = await svc.planDay(userId, 'shuffle-ai', { date, ...shuffle([one, plan], 'n2') });
    assertEverySlotChanged(one, two, 'shuffle 2');
    assertEverySlotChanged(plan, two, 'shuffle 2 vs original');
    assertDisjoint([plan, one, two], 'AI shuffles'); // not even rearranged
  } finally { aiPlan._setTestChooser(null); }
});

maybe('no AI: fallback rotates the whole menu before anything returns', async () => {
  const userId = await freshUser('shuffle-fallback');
  const date = '2026-12-11';
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  try {
    const seen = [await svc.planDay(userId, 'shuffle-fallback', { date })];
    for (const nonce of ['n1', 'n2', 'n3']) {
      const next = await svc.planDay(userId, 'shuffle-fallback', { date, ...shuffle(seen, nonce) });
      assert.equal(next.source, 'fallback');
      assertEverySlotChanged(seen[0], next, `fallback ${nonce}`);
      seen.unshift(next);
    }
    // 8 mains / 2 a day: four days, zero dishes repeated anywhere.
    assertDisjoint(seen, 'fallback rotation');
    // Fifth day the mains are exhausted, so the OLDEST day's mains
    // return — rotation, never a bounce between the last two days.
    const fifth = await svc.planDay(userId, 'shuffle-fallback', { date, ...shuffle(seen, 'n4') });
    assertEverySlotChanged(seen[0], fifth, 'fallback n4');
    const oldestMains = new Set(seen[3].items.filter((i) => /lunch|dinner/.test(i.slotId)).map((i) => i.recipeId));
    assert.ok(fifth.items.filter((i) => /lunch|dinner/.test(i.slotId))
      .every((i) => oldestMains.has(i.recipeId)), 'oldest mains return first');
    assert.ok(fifth.items.every((i) => i.macros.calories > 0 && i.fit), 'still portioned fits');
  } finally { aiPlan._setTestChooser(null); }
});

maybe('shuffle moves only empty meals: chosen and logged stay put', async () => {
  const userId = await freshUser('shuffle-kept');
  const date = '2026-12-11';
  const bDoc = await require('../src/models/CoachRecipe').findOne({ category: 'breakfast', status: 'published' }).lean();
  const breakfast = { recipeId: String(bDoc._id), name: bDoc.name };
  await svc.selectRecipe(userId, 'shuffle-kept', 'breakfast-1', { date, recipeId: breakfast.recipeId });
  const Meal = require('../src/models/Meal');
  await Meal.create({
    tenantId: 'shuffle-kept', userId, type: 'lunch', quantity: 100, sazonDate: date, sazonSlotId: 'lunch-1',
    foodItem: { name: 'Pasta', calories: 500, protein: 35, carbs: 55, fat: 14, servingSize: 100, servingUnit: 'g' },
  });
  aiPlan._setTestChooser(async () => { throw new Error('no key'); });
  try {
    const plan = await svc.planDay(userId, 'shuffle-kept', { date });
    const next = await svc.planDay(userId, 'shuffle-kept', { date, ...shuffle([plan], 'n1') });
    assert.deepEqual(next.items.map((i) => i.slotId).sort(), ['dinner-1', 'snack-1']);
    assertEverySlotChanged(plan, next, 'kept shuffle');
    assert.equal(next.kept.find((k) => k.slotId === 'breakfast-1')?.name, breakfast.name);
    const after = await svc.getToday(userId, 'shuffle-kept', date);
    assert.equal(after.slots.find((s) => s.id === 'breakfast-1').selection.recipeId, breakfast.recipeId);
    assert.equal(after.slots.find((s) => s.id === 'lunch-1').status, 'logged');
  } finally { aiPlan._setTestChooser(null); }
});
