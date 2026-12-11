'use strict';
/**
 * Diana's real menu: pure catalog/menu checks always run; the seeded
 * integration (own DB, name + "-menu") runs with SAZON_TEST_MONGODB_URI.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { MENU, menuReport } = require('../src/data/menu/menuData');
const { CATALOG, bySlug } = require('../src/data/menu/catalog');
const { packageFor } = require('../src/services/sazon/ingredients');

const byId = (id) => MENU.find((r) => r.sourceId.startsWith(id));
const cat = (slug) => ({ ...bySlug.get(slug) });

test('menu counts, photos, drafts, alcohol, variance flags', () => {
  const r = menuReport();
  assert.equal(r.recipes, 56);
  assert.deepEqual(r.byBook, { 'Protein Girl Summer': 35, 'Strong con Sazón': 21 });
  assert.deepEqual(r.byCategory, { breakfast: 15, lunch_dinner: 31, snack: 10 });
  assert.equal(r.published, 55);
  assert.deepEqual(r.drafts, ['scs-49-protein-pilones']); // serving unconfirmed
  assert.equal(r.photos, 55); // watermarked Tostones photo withheld
  assert.equal(byId('scs-28').imageFile, null);
  for (const m of MENU.filter((x) => x.imageFile)) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'menu', m.imageFile)), m.imageFile);
  }
  assert.equal(r.alcohol.length, 5);
  for (const m of MENU.filter((x) => x.alcohol)) {
    assert.ok(m.tags.includes('alcohol'));
    assert.ok(m.ingredients.every((i) => i.tag === 'fixed'), `${m.name}: scaler must never pour more`);
  }
  // Suspect copied book macros preserved + flagged, ingredients still structured.
  assert.ok(byId('pgs-26').reviewFlags.some((f) => /SUSPECT/.test(f)));
  assert.ok(byId('pgs-33').reviewFlags.some((f) => /SUSPECT/.test(f)));
  assert.ok(byId('pgs-22').reviewFlags.some((f) => /CONFLICT|4 SLIDERS/i.test(f)));
  for (const m of MENU.filter((x) => Math.abs(x.variancePercent) > 15)) {
    assert.ok(m.reviewFlags.some((f) => /Computed .* vs printed/.test(f)), m.sourceId);
  }
  assert.ok(r.packageCoveragePercent > 90, JSON.stringify(r));
  assert.ok(CATALOG.length > 150);
});

test('serving bases: batches divided, multi-piece definitions kept', () => {
  const pan = byId('scs-45'); // 4 buns, 1 serving = 2 buns
  assert.match(pan.servingDefinition, /2 buns/);
  assert.equal(pan.ingredients.find((i) => i.foodId === 'menu-egg-whites').amount, 60);
  const arroz = byId('scs-43');
  assert.equal(arroz.ingredients.find((i) => i.foodId === 'menu-jasmine-rice-dry').amount, 30);
  assert.match(byId('scs-24').servingDefinition, /4 taquitos/);
  assert.equal(byId('scs-24').ingredients.find((i) => i.foodId === 'menu-corn-tortilla').amount, 4);
  const baleadas = byId('scs-7');
  assert.equal(baleadas.ingredients.find((i) => i.foodId === 'menu-quick-oats').amount, 60); // 3/8 of 160 g
  assert.equal(baleadas.ingredients.find((i) => i.foodId === 'menu-black-beans').amount, 75);
  // Unquantified lines are kept as written, never given a fake dose.
  assert.ok(byId('pgs-38').unquantifiedIngredients.some((x) => /dashes/.test(x)));
  assert.ok(MENU.every((m) => m.ingredients.every((i) => i.amount > 0)));
  assert.deepEqual(byId('scs-22').eligibleCategories, ['lunch', 'dinner']);
});

test('package math: slices to loaves, eggs to cartons, tortillas to packs', () => {
  const bread = packageFor(45, 'slice', cat('whole-wheat-bread'));
  assert.equal(bread.packages, 3); assert.equal(bread.unitsPerPackage, 22);
  assert.equal(bread.leftover, 21); assert.match(bread.packageLabel, /loaf/);
  const eggs = packageFor(25, 'egg', cat('egg'));
  assert.equal(eggs.packages, 3); assert.match(eggs.packageLabel, /12 eggs/);
  const tort = packageFor(61, 'tortilla', cat('corn-tortilla-25'));
  assert.equal(tort.packages, 3); assert.equal(tort.basis, 'verified');
  assert.equal(packageFor(200, 'g', cat('queso-seco')), null); // grams-only, no invented pack
  assert.equal(bySlug.get('cooked-chicken-breast').purchase.cookedYield, 0.75);
  assert.equal(bySlug.get('garlic-powder').pantryStaple, true);
});

// ── Seeded integration ───────────────────────────────────────────────────────
function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-menu`;
  return url.toString();
}
const URI = testUri();
let mongoose; let coach; let ana; let bea; let sazon; let planner; let CoachRecipe;
const maybe = URI ? test : test.skip;

before(async () => {
  if (!URI) return;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  const User = require('../src/models/User');
  const UserProfile = require('../src/models/UserProfile');
  CoachRecipe = require('../src/models/CoachRecipe');
  sazon = require('../src/services/sazon/sazonService');
  planner = require('../src/services/sazon/planner');
  const mk = async (email, role, targets, counts) => {
    const u = await User.create({ tenantId: `t-${email}`, email, password: 'test-pass-1', role });
    if (targets) await UserProfile.create({
      userId: u._id, tenantId: u.tenantId, dailyCalories: targets.calories,
      macros: { protein: targets.protein, carbs: targets.carbs, fat: targets.fat },
      mealPreferences: { breakfast: counts[0], lunch: counts[1], dinner: counts[2], snacks: counts[3] },
    });
    return u;
  };
  coach = await mk('coach@menu.example', 'coach');
  ana = await mk('ana@menu.example', 'client', { calories: 1600, protein: 140, carbs: 140, fat: 50 }, [1, 1, 1, 2]);
  bea = await mk('bea@menu.example', 'client', { calories: 2600, protein: 200, carbs: 300, fat: 80 }, [1, 1, 1, 1]);
  const { seedMenu } = require('../scripts/seedMenu');
  const first = await seedMenu(coach);
  assert.equal(first.created, 56); assert.equal(first.photos, 55);
  const again = await seedMenu(coach);
  assert.equal(again.created, 0); assert.equal(again.photos, 0); // idempotent
});
after(async () => { if (mongoose) await mongoose.connection.close(); });

const recipe = async (prefix) => CoachRecipe.findOne({ externalId: new RegExp(`^${prefix}`) }).lean();

maybe('lunch/dinner dishes show in the tab and fill a dinner slot scaled', async () => {
  const menu = await sazon.getMenu(ana._id, ana.tenantId, { tab: 'lunch_dinners', date: '2026-12-10', slotId: 'dinner-1' });
  assert.equal(menu.recipes.length, 31);
  const birria = menu.recipes.find((r) => /Birria/.test(r.name));
  assert.deepEqual(birria.eligibleCategories, ['lunch', 'dinner']);
  const day = await sazon.selectRecipe(ana._id, ana.tenantId, 'dinner-1',
    { date: '2026-12-10', recipeId: birria.id });
  assert.equal(day.slots.find((s) => s.id === 'dinner-1').selection.name, birria.name);
  const snacks = await sazon.getMenu(ana._id, ana.tenantId, { tab: 'snacks', date: '2026-12-10' });
  assert.equal(snacks.recipes.filter((r) => r.alcohol).length, 5);
  assert.ok(!snacks.recipes.some((r) => /Pilones/.test(r.name))); // draft invisible
});

maybe('real groceries: packages, yields, pantry, grams-only, shared onion', async () => {
  const picks = [];
  for (const [prefix, times] of [['pgs-11', 30], ['scs-22', 30], ['pgs-23', 10],
    ['scs-7', 10], ['scs-24', 30], ['pgs-33', 30], ['scs-26', 30]]) {
    picks.push({ recipeId: String((await recipe(prefix))._id), times });
  }
  // Explicit portion counts (stepper counts may exceed occasions) so the
  // package rounding is exercised at real multi-loaf / multi-pack sizes.
  const plan = await planner.savePlanner(ana._id, ana.tenantId, { days: 7, selections: picks });
  const line = (id) => plan.groceries.find((g) => g.foodId === id);
  const bread = line('menu-whole-wheat-bread');
  assert.ok(bread.buy.packages >= 2 && /loaf/.test(bread.buy.packageLabel), JSON.stringify(bread));
  assert.equal(bread.buy.packages, Math.ceil(bread.need.amount / 22));
  assert.ok(line('menu-egg').buy.packageLabel.includes('12 eggs'));
  assert.ok(line('menu-corn-tortilla').buy.packages >= 3);
  // Cooked chicken in the club sandwich shops as raw, through the 0.75 yield.
  assert.ok(!line('menu-cooked-chicken-breast'));
  const chicken = line('menu-chicken-breast');
  assert.ok(chicken && chicken.contributors.length >= 3 && chicken.buy);
  // Groceries shop the JOINTLY compensated selected portion, not the
  // catalog's typical portion, so the yield is checked against that.
  const club = plan.selections.map((x) => x.recipe).find((r) => /Club/.test(r.name));
  const cookedPer = club.ingredients.find((i) => i.foodId === 'menu-cooked-chicken-breast').amount;
  const clubLine = chicken.contributors.find((c) => /Club/.test(c.name));
  assert.ok(Math.abs(clubLine.amountPerPortion - cookedPer / 0.75) < 0.2, `${clubLine.amountPerPortion} vs ${cookedPer}`);
  assert.equal(line('menu-garlic-powder')?.checkPantry ?? line('menu-salt').checkPantry, true);
  assert.equal(line('menu-queso-seco').gramsOnly, true);
  assert.equal(line('menu-queso-seco').buy, null);
  const onion = plan.groceries.filter((g) => /onion/i.test(g.name) && g.contributors.length > 1);
  assert.ok(onion.length && onion.every((g) => g.buy), JSON.stringify(onion));
  assert.ok(!plan.groceries.some((g) => g.foodId === 'menu-water'));
  assert.ok(plan.groceries.every((g) => g.contributors.every((c) => 'photoUrl' in c)));
});

maybe('same real recipe, two clients: Today and Planner portions differ', async () => {
  const id = String((await recipe('scs-22'))._id);
  const [ma, mb] = await Promise.all([
    sazon.getMenu(ana._id, ana.tenantId, { tab: 'lunch_dinners', date: '2026-12-11', slotId: 'lunch-1' }),
    sazon.getMenu(bea._id, bea.tenantId, { tab: 'lunch_dinners', date: '2026-12-11', slotId: 'lunch-1' }),
  ]);
  const a = ma.recipes.find((r) => r.id === id); const b = mb.recipes.find((r) => r.id === id);
  assert.notEqual(a.macros.calories, b.macros.calories);
  assert.notEqual(
    a.ingredients.find((i) => i.foodId === 'menu-chicken-breast').amount,
    b.ingredients.find((i) => i.foodId === 'menu-chicken-breast').amount);
  const [pa, pb] = await Promise.all([
    planner.savePlanner(ana._id, ana.tenantId, { days: 7, selections: [{ recipeId: id, times: 7 }] }),
    planner.savePlanner(bea._id, bea.tenantId, { days: 7, selections: [{ recipeId: id, times: 7 }] }),
  ]);
  assert.notEqual(
    pa.groceries.find((g) => g.foodId === 'menu-chicken-breast').need.amount,
    pb.groceries.find((g) => g.foodId === 'menu-chicken-breast').need.amount);
});

maybe('ingredient completeness + coach catalog update', async () => {
  const svc = require('../src/services/sazon/ingredients');
  const v = await svc.validateCompleteness(['menu-egg', 'menu-queso-seco', 'menu-cooked-chicken-breast']);
  assert.deepEqual(v.gramsOnly, ['menu-queso-seco']);
  const found = await svc.searchIngredients('tortilla');
  assert.ok(found.some((i) => i.foodId === 'menu-corn-tortilla-25' && i.packages.length));
  const updated = await svc.upsertIngredientCatalog({
    foodId: 'menu-queso-seco', note: 'test update',
  });
  assert.equal(updated.gramsOnly, true);
});
