'use strict';
/** Starting menu auto-seed: fresh DB, no coach -> coach -> 56 recipes,
 *  idempotent, Diana's edits/unpublishes survive, partial seed completes.
 *  Runs with SAZON_TEST_MONGODB_URI (own DB, name + "-starting"). */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-starting`;
  return url.toString();
}
const URI = testUri();
const maybe = URI ? test : test.skip;
let mongoose; let User; let CoachRecipe; let GetSparkdFood; let ensureStartingMenu;

before(async () => {
  if (!URI) return;
  delete process.env.SAZON_AUTO_SEED_MENU;
  delete process.env.COACH_EMAILS;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  User = require('../src/models/User');
  CoachRecipe = require('../src/models/CoachRecipe');
  GetSparkdFood = require('../src/models/GetSparkdFood');
  require('../src/models/IngredientCatalog');
  for (const m of Object.values(mongoose.models)) await m.createIndexes();
  ({ ensureStartingMenu } = require('../scripts/seedMenu'));
});
after(async () => { if (mongoose) await mongoose.connection.close(); });

maybe('no coach is a no-op, first coach seeds the real menu', async () => {
  assert.equal((await ensureStartingMenu()).skipped, 'no_coach');
  assert.equal(await CoachRecipe.countDocuments(), 0);
  await User.create({ tenantId: 't-coach', email: 'coach@starting.example', password: 'test-pass-1', role: 'coach' });
  const out = await ensureStartingMenu();
  assert.equal(out.seeded, true);
  assert.equal(await CoachRecipe.countDocuments(), 56);
  assert.equal(await CoachRecipe.countDocuments({ status: 'published' }), 55);
  assert.equal(await CoachRecipe.countDocuments({ photoFileId: { $ne: null } }), 55);
  assert.ok(await GetSparkdFood.countDocuments() > 200);
});

maybe('edits and unpublishes survive; a partial seed completes', async () => {
  const doc = await CoachRecipe.findOne({ status: 'published' });
  doc.name = 'Diana renamed this'; doc.status = 'draft'; await doc.save();
  assert.equal((await ensureStartingMenu()).seeded, false); // complete: no resurrection
  const again = await CoachRecipe.findById(doc._id);
  assert.equal(again.name, 'Diana renamed this');
  assert.equal(again.status, 'draft');
  // Simulate a timeout mid-seed: missing recipes come back, edits stay.
  const victims = await CoachRecipe.find({ _id: { $ne: doc._id } }).limit(5);
  await CoachRecipe.deleteMany({ _id: { $in: victims.map((v) => v._id) } });
  assert.equal((await ensureStartingMenu()).seeded, true);
  assert.equal(await CoachRecipe.countDocuments(), 56);
  assert.equal((await CoachRecipe.findById(doc._id)).name, 'Diana renamed this');
});
