/** Jake 2026-12-10: clients save their OWN recipes from the food logger.
 *  Private snapshots, server totals, one-tap log-again into a real slot with
 *  the day reflowing around it, plus the logger fast paths (recent foods,
 *  whole-meal log). Own DB; skips without Mongo. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const base = process.env.SAZON_TEST_MONGODB_URI;
let server; let api; let mongoose; let ana; let bea; let coach; let dinnerRecipeId;
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text, data: json?.data };
}

const YOGURT = { foodId: 'mr-yogurt', name: 'Greek Yogurt 0%', calories: 59, protein: 10.3, carbs: 3.6, fat: 0.4, servingSize: 100, servingUnit: 'g' };
// An AI estimate: no database food behind it at all.
const GRANOLA = { foodId: 'ai-log-granola-1', name: 'Granola', calories: 190, protein: 5, carbs: 28, fat: 7, servingSize: 45, servingUnit: 'g' };
const BOWL = [
  { foodItem: YOGURT, quantity: 200 },   // 118 cal, 20.6p
  { foodItem: GRANOLA, quantity: 45 },   // 190 cal, 5p
];

before(async () => {
  if (!base) return;
  process.env.JWT_SECRET = 'test-secret';
  process.env.SAZON_AUTO_SEED_MENU = 'false';
  delete process.env.PAYWALL_ENABLED;
  process.env.COACH_EMAILS = 'coach@test.local';
  mongoose = require('mongoose');
  await mongoose.connect(`${base.replace(/\/$/, '')}-myrecipes`);
  await mongoose.connection.dropDatabase();

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', require('../src/routes/authRoutes'));
  app.use('/api/v1/sazon', require('../src/routes/sazonRoutes'));
  app.use('/api/v1/meals', require('../src/routes/mealRoutes'));
  app.use('/api/v1/my-recipes', require('../src/routes/myRecipeRoutes'));
  app.use(require('../src/middleware/errorHandler'));
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  api = `http://127.0.0.1:${server.address().port}/api/v1`;

  const Food = require('../src/models/GetSparkdFood');
  await Food.create([
    { gsId: 'mr-yogurt', name: 'Greek Yogurt 0%', calories: 59, protein: 10.3, carbs: 3.6, fat: 0.4, servingSize: 100, servingUnit: 'g' },
    { gsId: 'mr-chicken', name: 'Chicken', calories: 136, protein: 28, carbs: 0, fat: 2.7, servingSize: 100, servingUnit: 'g' },
    { gsId: 'mr-rice', name: 'Rice', calories: 136, protein: 2.7, carbs: 30.7, fat: 0.3, servingSize: 100, servingUnit: 'g' },
  ]);
  const dinner = await require('../src/models/CoachRecipe').create({
    coachId: new mongoose.Types.ObjectId(), name: 'Diana Dinner', category: 'dinner',
    eligibleCategories: ['lunch', 'dinner'], status: 'published',
    ingredients: [{ foodId: 'mr-chicken', amount: 150, tag: 'protein' }, { foodId: 'mr-rice', amount: 150, tag: 'carb' }],
  });
  dinnerRecipeId = String(dinner._id);

  const register = async (email) => {
    const r = await call('POST', '/auth/register', { body: { email, password: 'test-pass-1', firstName: 'Cli', phoneNumber: '512-555-0147' } });
    assert.equal(r.status, 201, r.text);
    const token = r.data.accessToken;
    const setup = await call('PUT', '/sazon/setup', { token, body: {
      targets: { calories: 1800, protein: 150, carbs: 170, fat: 58 },
      mealCounts: { breakfast: 1, lunch: 1, dinner: 1, snack: 2 } } });
    assert.equal(setup.status, 200, setup.text);
    return token;
  };
  ana = await register('ana@test.local');
  bea = await register('bea@test.local');
  coach = await register('coach@test.local');
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (mongoose) await mongoose.connection.close();
});
const maybe = base ? test : test.skip;

let bowlId;
maybe('save: snapshots stored, totals are the server\'s, junk is a plain 400', async () => {
  assert.equal((await call('GET', '/my-recipes')).status, 401);
  const saved = await call('POST', '/my-recipes', { token: ana, body: {
    name: '  My yogurt bowl ', mealType: 'breakfast', items: BOWL, photoBase64: PHOTO,
    totals: { calories: 1, protein: 999 }, // client arithmetic: ignored
  } });
  assert.equal(saved.status, 201, saved.text);
  bowlId = saved.data.id;
  assert.equal(saved.data.name, 'My yogurt bowl');
  assert.equal(saved.data.totals.calories, 308);
  assert.equal(saved.data.totals.protein, 25.6);
  assert.equal(saved.data.items[0].macros.calories, 118);
  assert.equal(saved.data.items[1].foodItem.name, 'Granola'); // AI item, no DB food
  assert.match(saved.data.photoUrl, /^\/my-recipes\/[a-f0-9]+\/photo\?v=/);
  assert.equal((await call('GET', `/my-recipes/${bowlId}/photo`, { token: ana })).status, 200);
  // Photo is required and must be a real image, on both create paths.
  assert.equal((await call('POST', '/my-recipes', { token: ana, body: { name: 'No photo', mealType: 'breakfast', items: BOWL } })).status, 400);
  assert.equal((await call('POST', '/my-recipes', { token: ana, body: { name: 'Fake', mealType: 'breakfast', items: BOWL, photoBase64: 'data:image/jpeg;base64,' + Buffer.from('<html>nope</html>').toString('base64') } })).status, 400);

  for (const body of [
    { name: '', mealType: 'breakfast', items: BOWL },
    { name: 'x', mealType: 'brunch', items: BOWL },
    { name: 'x', mealType: 'breakfast', items: [] },
    { name: 'x', mealType: 'breakfast', items: [{ foodItem: YOGURT, quantity: 0 }] },
    { name: 'x', mealType: 'breakfast', items: [{ foodItem: { ...YOGURT, calories: -5 }, quantity: 100 }] },
    { name: 'x', mealType: 'breakfast', items: [{ foodItem: { ...YOGURT, servingSize: 0 }, quantity: 100 }] },
    { name: 'x', mealType: 'breakfast', items: [{ foodItem: YOGURT, quantity: 99999 }] },
  ]) assert.equal((await call('POST', '/my-recipes', { token: ana, body })).status, 400, JSON.stringify(body).slice(0, 80));

  const list = await call('GET', '/my-recipes', { token: ana });
  assert.deepEqual(list.data.map((r) => r.name), ['My yogurt bowl']);
});

maybe('private: another client sees nothing, every verb 404s, never Diana\'s menu', async () => {
  assert.deepEqual((await call('GET', '/my-recipes', { token: bea })).data, []);
  assert.equal((await call('GET', `/my-recipes/${bowlId}`, { token: bea })).status, 404);
  assert.equal((await call('PUT', `/my-recipes/${bowlId}`, { token: bea, body: { name: 'Mine now' } })).status, 404);
  assert.equal((await call('DELETE', `/my-recipes/${bowlId}`, { token: bea })).status, 404);
  assert.equal((await call('POST', `/my-recipes/${bowlId}/log`, { token: bea, body: { date: '2026-12-10', slotId: 'breakfast-1' } })).status, 404);
  assert.equal((await call('GET', '/my-recipes/not-an-id', { token: ana })).status, 404);
  // Photo too: other client AND the coach get 404; coach list/menu never see it.
  for (const token of [bea, coach]) {
    assert.equal((await call('GET', `/my-recipes/${bowlId}/photo`, { token })).status, 404);
    assert.equal((await call('GET', `/my-recipes/${bowlId}`, { token })).status, 404);
  }
  assert.deepEqual((await call('GET', '/my-recipes', { token: coach })).data, []);
  assert.ok(!JSON.stringify((await call('GET', '/sazon/coach/recipes', { token: coach })).data).includes('My yogurt bowl'));
  // Untouched, and nowhere on the menu either client is served.
  assert.equal((await call('GET', `/my-recipes/${bowlId}`, { token: ana })).data.name, 'My yogurt bowl');
  for (const token of [ana, bea]) {
    const menu = await call('GET', '/sazon/menu?tab=breakfasts&date=2026-12-10', { token });
    assert.ok(!JSON.stringify(menu.data).includes('My yogurt bowl'), 'saved recipe leaked onto the menu');
  }
  assert.equal(await require('../src/models/CoachRecipe').countDocuments({ name: 'My yogurt bowl' }), 0);
});

maybe('log again: saved amounts x 1.5 into the slot, Today shows it, dinner reflows', async () => {
  const DATE = '2026-12-10';
  const chosen = await call('POST', '/sazon/today/slots/dinner-1/recipe',
    { token: ana, body: { date: DATE, recipeId: dinnerRecipeId } });
  assert.equal(chosen.status, 200, chosen.text);
  const dinnerBefore = chosen.data.slots.find((s) => s.id === 'dinner-1').selection.macros.calories;

  const logged = await call('POST', `/my-recipes/${bowlId}/log`, { token: ana, body: {
    date: DATE, slotId: 'breakfast-1', mealType: 'breakfast', multiplier: 1.5 } });
  assert.equal(logged.status, 201, logged.text);
  assert.equal(logged.data.multiplier, 1.5);
  assert.equal(logged.data.totals.calories, 462); // 308 x 1.5 — NOT re-portioned to the budget
  assert.deepEqual(logged.data.meals.map((m) => m.quantity), [300, 67.5]);
  assert.ok(logged.data.meals.every((m) => m.sazonSlotId === 'breakfast-1' && m.sazonDate === DATE && m.type === 'breakfast'));

  const slot = logged.data.day.slots.find((s) => s.id === 'breakfast-1');
  assert.equal(slot.status, 'logged');
  assert.equal(slot.selection.macros.calories, 462);
  assert.deepEqual(slot.selection.items.map((i) => i.name), ['Greek Yogurt 0%', 'Granola']);
  // The already-chosen dinner after it re-scaled around the real breakfast.
  const dinnerAfter = logged.data.day.slots.find((s) => s.id === 'dinner-1').selection.macros.calories;
  assert.notEqual(dinnerAfter, dinnerBefore, `dinner ${dinnerBefore} -> ${dinnerAfter}`);
  assert.equal(logged.data.recipe.timesLogged, 1);

  // A slot of another type, an unknown slot and a wild multiplier are refused whole.
  assert.equal((await call('POST', `/my-recipes/${bowlId}/log`, { token: ana,
    body: { date: DATE, slotId: 'lunch-1', mealType: 'breakfast' } })).status, 400);
  assert.equal((await call('POST', `/my-recipes/${bowlId}/log`, { token: ana,
    body: { date: DATE, slotId: 'breakfast-9' } })).status, 400);
  assert.equal((await call('POST', `/my-recipes/${bowlId}/log`, { token: ana,
    body: { date: DATE, slotId: 'breakfast-1', multiplier: 9 } })).status, 400);
  // Her breakfast bowl can still be a snack: the slot decides, no lock-in.
  const snack = await call('POST', `/my-recipes/${bowlId}/log`, { token: ana,
    body: { date: '2026-12-14', slotId: 'snack-2', multiplier: 0.5 } });
  assert.equal(snack.status, 201, snack.text);
  assert.equal(snack.data.day.slots.find((s) => s.id === 'snack-2').selection.macros.calories, 154);
});

maybe('snapshot survives a food-database edit', async () => {
  await require('../src/models/GetSparkdFood').updateOne(
    { gsId: 'mr-yogurt' }, { $set: { calories: 999, protein: 1, name: 'Renamed Yogurt' } });
  const recipe = (await call('GET', `/my-recipes/${bowlId}`, { token: ana })).data;
  assert.equal(recipe.items[0].foodItem.name, 'Greek Yogurt 0%');
  assert.equal(recipe.items[0].foodItem.calories, 59);
  assert.equal(recipe.totals.calories, 308);
  const logged = await call('POST', `/my-recipes/${bowlId}/log`, { token: ana,
    body: { date: '2026-12-11', slotId: 'breakfast-1' } });
  assert.equal(logged.data.totals.calories, 308);
  assert.equal(logged.data.day.slots.find((s) => s.id === 'breakfast-1').selection.macros.calories, 308);
});

maybe('whole meal in one call; a bad item logs nothing; slotless still lands (PR #16)', async () => {
  const DATE = '2026-12-12';
  const bad = await call('POST', '/my-recipes/log-items', { token: ana, body: {
    date: DATE, slotId: 'lunch-1',
    items: [BOWL[0], { foodItem: { ...GRANOLA, calories: 'lots' }, quantity: 45 }] } });
  assert.equal(bad.status, 400);
  let day = (await call('GET', `/sazon/today?date=${DATE}`, { token: ana })).data;
  assert.equal(day.consumed.calories, 0, 'half a meal must never land');

  const ok = await call('POST', '/my-recipes/log-items', { token: ana, body: {
    date: DATE, mealType: 'lunch', items: BOWL } }); // no slot: mapped by type
  assert.equal(ok.status, 201, ok.text);
  day = ok.data.day;
  assert.equal(day.slots.find((s) => s.id === 'lunch-1').status, 'logged');
  assert.equal(day.slots.find((s) => s.id === 'lunch-1').selection.macros.calories, 308);
});

maybe('save today\'s logged group, edit name + amounts, recents, delete', async () => {
  const DATE = '2026-12-13';
  const logged = await call('POST', '/my-recipes/log-items', { token: ana, body: {
    date: DATE, slotId: 'dinner-1', items: BOWL } });
  const mealIds = logged.data.meals.map((m) => m._id);
  // Bea cannot build a recipe out of Ana's meals.
  assert.equal((await call('POST', '/my-recipes/from-meals', { token: bea,
    body: { name: 'Stolen', mealIds, photoBase64: PHOTO } })).status, 404);
  assert.equal((await call('POST', '/my-recipes/from-meals', { token: ana,
    body: { name: 'No photo', mealIds } })).status, 400);

  const saved = await call('POST', '/my-recipes/from-meals', { token: ana,
    body: { name: 'Lazy dinner', mealType: 'dinner', mealIds, photoBase64: PHOTO } });
  assert.equal(saved.status, 201, saved.text);
  assert.equal(saved.data.totals.calories, 308);

  const edited = await call('PUT', `/my-recipes/${saved.data.id}`, { token: ana, body: {
    name: 'Lazy dinner, lighter',
    items: [{ foodItem: YOGURT, quantity: 100 }] } });
  assert.equal(edited.data.name, 'Lazy dinner, lighter');
  assert.equal(edited.data.totals.calories, 59);
  assert.equal(edited.data.items.length, 1);

  const recents = (await call('GET', '/my-recipes/recent-foods', { token: ana })).data;
  const names = recents.map((r) => r.foodItem.name);
  assert.equal(names.filter((n) => n === 'Greek Yogurt 0%').length, 1, 'deduped by food id');
  assert.equal(names.filter((n) => n === 'Granola').length, 1, 'AI food deduped by name');
  assert.ok(recents.find((r) => r.foodItem.name === 'Granola').timesLogged >= 3);
  assert.deepEqual((await call('GET', '/my-recipes/recent-foods', { token: bea })).data, []);

  const photoFileId = (await require('../src/models/MyRecipe').findById(saved.data.id).lean()).photoFileId;
  assert.ok(photoFileId);
  assert.equal((await call('DELETE', `/my-recipes/${saved.data.id}`, { token: ana })).status, 200);
  assert.equal(await mongoose.connection.db.collection('fs.files').countDocuments({ _id: photoFileId }), 0, 'photo cleaned up');
  assert.equal((await call('GET', `/my-recipes/${saved.data.id}`, { token: ana })).status, 404);
  assert.deepEqual((await call('GET', '/my-recipes', { token: ana })).data.map((r) => r.name), ['My yogurt bowl']);
  // The Log edits exactly what the ledger counts, past days included.
  const thatDay = (await call('GET', '/meals?sazonDate=2026-12-13', { token: ana })).data;
  assert.deepEqual(thatDay.map((m) => m.foodItem.name), ['Greek Yogurt 0%', 'Granola']);
  assert.equal((await call('GET', '/meals?sazonDate=2026-02-31', { token: ana })).status, 400);
});

maybe('legacy photo-less recipe still loads, photoUrl null', async () => {
  const user = await require('../src/models/User').findOne({ email: 'ana@test.local' }).lean();
  const legacy = await require('../src/models/MyRecipe').create({
    userId: user._id, tenantId: user.tenantId || 'default', name: 'Old bowl', mealType: 'breakfast', items: BOWL });
  const got = await call('GET', `/my-recipes/${legacy._id}`, { token: ana });
  // Tenant may differ in fixtures; if owner query misses, surface it plainly.
  assert.equal(got.status, 200, got.text);
  assert.equal(got.data.photoUrl, null);
  assert.equal((await call('GET', `/my-recipes/${legacy._id}/photo`, { token: ana })).status, 404);
});

maybe('logged My Recipe carries its photo into Today; deleted recipe degrades plainly', async () => {
  const DATE = '2026-12-14';
  const saved = await call('POST', '/my-recipes', { token: ana, body: {
    name: 'Photo bowl', mealType: 'breakfast', items: BOWL, photoBase64: PHOTO } });
  assert.equal(saved.status, 201, saved.text);
  const id = saved.data.id;
  const logged = await call('POST', `/my-recipes/${id}/log`, { token: ana, body: { date: DATE, slotId: 'breakfast-1' } });
  assert.equal(logged.status, 201, logged.text);
  let day = (await call('GET', `/sazon/today?date=${DATE}`, { token: ana })).data;
  let slot = day.slots.find((s) => s.id === 'breakfast-1');
  assert.equal(slot.status, 'logged');
  assert.equal(slot.selection.myRecipeId, id);
  assert.equal(slot.selection.myRecipeName, 'Photo bowl');
  assert.match(slot.selection.photoUrl, new RegExp(`^/my-recipes/${id}/photo\\?v=`));
  assert.equal((await call('GET', `/my-recipes/${id}/photo`, { token: ana })).status, 200);
  assert.equal((await call('GET', `/my-recipes/${id}/photo`, { token: bea })).status, 404);
  assert.equal((await call('GET', `/my-recipes/${id}/photo`, { token: coach })).status, 404);
  // Bea's own day never sees it.
  const beaDay = (await call('GET', `/sazon/today?date=${DATE}`, { token: bea })).data;
  assert.ok(!JSON.stringify(beaDay).includes('Photo bowl'));

  // Photo can be replaced in an edit; Today follows the new file.
  const before = slot.selection.photoUrl;
  const edited = await call('PUT', `/my-recipes/${id}`, { token: ana, body: { photoBase64: PHOTO } });
  assert.equal(edited.status, 200, edited.text);
  assert.notEqual(edited.data.photoUrl, before);
  day = (await call('GET', `/sazon/today?date=${DATE}`, { token: ana })).data;
  assert.equal(day.slots.find((s) => s.id === 'breakfast-1').selection.photoUrl, edited.data.photoUrl);

  // Deleted recipe: the logged foods and totals stay, the photo is simply gone.
  assert.equal((await call('DELETE', `/my-recipes/${id}`, { token: ana })).status, 200);
  day = (await call('GET', `/sazon/today?date=${DATE}`, { token: ana })).data;
  slot = day.slots.find((s) => s.id === 'breakfast-1');
  assert.equal(slot.status, 'logged');
  assert.equal(slot.selection.photoUrl, null);
  assert.equal(slot.selection.macros.calories, 308);
});
