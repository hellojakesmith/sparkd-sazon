'use strict';
/**
 * Canonical ingredient / conversion / package layer (IngredientCatalog),
 * shared by the planner groceries, the coach panel and Diana's MCP.
 * A food with no catalog row is still usable — groceries fall back to exact
 * amounts and completeness reports it as grams-only, never a guessed pack.
 */
const IngredientCatalog = require('../../models/IngredientCatalog');
const GetSparkdFood = require('../../models/GetSparkdFood');

const round1 = (v) => Math.round(v * 10) / 10;

async function catalogById(foodIds) {
  const rows = await IngredientCatalog.find({ foodId: { $in: [...new Set(foodIds)] } }).lean();
  return new Map(rows.map((r) => [r.foodId, r]));
}

/** Catalog rows for foods AND their purchase forms (cooked -> raw/dry). */
async function catalogWithPurchases(foodIds) {
  const map = await catalogById(foodIds);
  const purchaseIds = [...map.values()].map((c) => c.purchase?.foodId).filter((id) => id && !map.has(id));
  for (const [k, v] of await catalogById(purchaseIds)) map.set(k, v);
  return map;
}

const completenessOf = (cat) => ({
  hasCatalog: Boolean(cat),
  aisle: cat?.aisle || null,
  defaultRole: cat?.defaultRole || null,
  conversions: cat?.conversions || [],
  packages: cat?.packages || [],
  purchase: cat?.purchase || null,
  pantryStaple: Boolean(cat?.pantryStaple),
  gramsOnly: !cat || (!cat.packages?.length && !cat.purchase && !cat.groceryExclude),
});

async function searchIngredients(q = '') {
  const needle = String(q).trim().toLowerCase();
  const [cats, foods] = await Promise.all([
    IngredientCatalog.find({}).lean(),
    GetSparkdFood.find({ isActive: true }).lean(),
  ]);
  const catMap = new Map(cats.map((c) => [c.foodId, c]));
  return foods
    .filter((f) => !needle || f.name.toLowerCase().includes(needle)
      || (f.aliases || []).some((a) => a.toLowerCase().includes(needle))
      || String(f.brand || '').toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 50)
    .map((f) => ({
      foodId: f.gsId, name: f.name, brand: f.brand || '',
      calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat,
      servingSize: f.servingSize, servingUnit: f.servingUnit, servingNote: f.servingNote || '',
      ...completenessOf(catMap.get(f.gsId)),
    }));
}

/** Coach-only create/update of catalog metadata for an existing food. */
async function upsertIngredientCatalog(body = {}) {
  const food = await GetSparkdFood.findOne({ gsId: body.foodId }).lean();
  if (!food) { const e = new Error(`Unknown foodId ${body.foodId} — create/search the food first`); e.statusCode = 400; throw e; }
  const allowed = ['aisle', 'state', 'defaultRole', 'nutritionSource', 'confidence', 'note',
    'pantryStaple', 'groceryExclude', 'alcohol', 'conversions', 'packages', 'purchase'];
  const set = { name: food.name };
  for (const k of allowed) if (body[k] !== undefined) set[k] = body[k];
  const row = await IngredientCatalog.findOneAndUpdate(
    { foodId: body.foodId }, { $set: set, $setOnInsert: { foodId: body.foodId } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  return { foodId: row.foodId, name: row.name, ...completenessOf(row), state: row.state, note: row.note };
}

/** What is missing before a recipe's ingredients shop well. */
async function validateCompleteness(foodIds = []) {
  const ids = [...new Set(foodIds)];
  const cats = await catalogWithPurchases(ids);
  // Purchase foods too: groceries aggregate on the store form, so its unit
  // is the one a package has to fit.
  const foods = await GetSparkdFood.find({ gsId: { $in: [...new Set([...ids, ...cats.keys()])] } }).lean();
  const foodMap = new Map(foods.map((f) => [f.gsId, f]));
  const rows = ids.map((id) => {
    const cat = cats.get(id);
    const purchaseCat = cat?.purchase ? cats.get(cat.purchase.foodId) : null;
    const issues = [];
    if (!foodMap.has(id)) issues.push('unknown food');
    if (!cat) issues.push('no canonical catalog row (grams-only groceries)');
    else if (!cat.groceryExclude) {
      // A package row is not enough: grocery math reads netGrams for g,
      // netMl for ml, unitsPerPackage for a count (packageFor), so a pack
      // of 4 on a gram food shops as grams-only and must say so.
      const shopCat = purchaseCat || cat;
      const shopUnit = foodMap.get(cat.purchase?.foodId || id)?.servingUnit;
      if (!shopCat.packages?.length) issues.push('no retail package (grams-only groceries)');
      else if (shopUnit && !packageFor(1, shopUnit, shopCat)) {
        issues.push(`retail package has no usable size for a food measured in ${shopUnit} (grams-only groceries)`);
      }
    }
    return { foodId: id, name: foodMap.get(id)?.name || null, ...completenessOf(cat), issues };
  });
  return {
    complete: rows.every((r) => !r.issues.length),
    gramsOnly: rows.filter((r) => r.issues.length).map((r) => r.foodId),
    ingredients: rows,
    note: 'Grams-only is publishable and honest: groceries show the exact amount and flag that no standard package is known.',
  };
}

/**
 * Need -> buy for one grocery line. Packages always round UP; the exact need
 * and the leftover stay visible. Returns null when no package is known.
 */
function packageFor(amount, unit, cat) {
  const p = (cat?.packages || []).find((x) => x.isDefault) || cat?.packages?.[0];
  if (!p || !(amount > 0)) return null;
  const capacity = unit === 'g' ? p.netGrams
    : unit === 'ml' ? p.netMl
      : p.unitsPerPackage;
  if (!capacity) return null;
  const packages = Math.ceil(amount / capacity - 1e-9);
  return {
    packages,
    packageType: p.type, packageLabel: p.label, brand: p.brand || null,
    packageSize: capacity, packageUnit: unit,
    unitsPerPackage: p.unitsPerPackage || null, unitLabel: p.unitLabel || null,
    basis: p.basis, confidence: p.confidence, sourceUrl: p.sourceUrl || null,
    totalAmount: round1(packages * capacity),
    leftover: round1(packages * capacity - amount),
    display: p.type === 'each' || p.type === 'by-weight'
      ? `${packages} × ${p.label}` : `${packages} × ${p.label}`,
  };
}

module.exports = {
  catalogById, catalogWithPurchases, completenessOf,
  searchIngredients, upsertIngredientCatalog, validateCompleteness, packageFor,
};
