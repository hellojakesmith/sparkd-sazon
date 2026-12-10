'use strict';
/**
 * Diana's books -> structured menu, pure and testable (no DB).
 *
 * Source: recipes.json, extracted and visually verified page by page from
 * Protein Girl Summer (35) and Strong con Sazón (21). Printed macros are
 * preserved as `statedMacros` and NEVER used for scaling — computed macros
 * come from the catalog food records, and a >15% kcal gap is flagged for
 * Diana rather than smoothed over.
 *
 * Rules:
 *  - Base = ONE book serving (batch recipes divided by servingsMade). A book
 *    serving is base data only; every client selection is scaled server-side.
 *  - Lunch & Dinner dishes keep both eligibilities and can fill either slot.
 *  - Unquantified lines (to taste, spray, ice, garnish), ranges, optional
 *    lines and doses with no defensible conversion (stevia squirts, dashes)
 *    stay in `sourceIngredients`/`unquantifiedIngredients`, excluded from
 *    macro math and groceries — documented, never given a fake nominal dose.
 *  - Alcohol is always `fixed`: the scaler can never pour a client more.
 *  - Protein Pilones is a DRAFT: "makes 2 pilones" with per-serving macros
 *    and no stated serving, so its base cannot be confirmed.
 *  - Tostones Rellenos publishes without its photo (visible Shutterstock
 *    watermark in the book; the file is not in this repo).
 */
const SOURCE = require('./recipes.json');
const { CATALOG, canonicalFor } = require('./catalog');
const { SCALE_MIN, SCALE_MAX } = require('../../services/sazon/config');

const round1 = (v) => Math.round(v * 10) / 10;
const UNIT = {
  teaspoon: 'tsp', teaspoons: 'tsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  slices: 'slice', cloves: 'clove', leaves: 'leaf', wedges: 'wedge',
};
const DRAFTS = {
  'scs-49-protein-pilones': 'Serving size not stated ("makes 2 pilones", macros per serving) — Diana to confirm whether 1 pilone is a serving before publishing.',
};

/** Quantity as written -> amount in the canonical food's unit, or a reason. */
function normalize(ing, cat) {
  const q = ing.quantity;
  let unit = ing.unit ? (UNIT[ing.unit] || ing.unit) : 'each';
  if (ing.ingredientName.toLowerCase() === 'large egg white') unit = 'large egg white';
  if (cat.slug === 'garlic' && unit === 'each') unit = 'clove';
  if (['squirt', 'dashes', 'dash'].includes(unit)) return { reason: `no defensible conversion for "${ing.unit}"` };
  // A weight printed in the line beats a generic piece weight (potatoes).
  const printed = /\((?:about\s*)?(\d+)\s*g\)/i.exec(ing.originalText);
  if (cat.unit === 'g' && unit === 'each' && printed && cat.slug === 'russet-potato') {
    return { amount: Number(printed[1]) * q, conversion: 'book-printed weight' };
  }
  if (unit === cat.unit) return { amount: q };
  if (unit === 'each' && !['g', 'ml'].includes(cat.unit)) return { amount: q };
  if (unit === 'serving' && cat.slug === 'quest-chips') return { amount: q, conversion: '1 serving = 1 bag (book: about 28 g; bag is 32 g)' };
  if (unit === cat.unit || (unit === 'slice' && cat.unit === 'slice')) return { amount: q };
  const conv = cat.conversions.find((c) => c.unit === unit)
    || (unit === 'each' ? cat.conversions.find((c) => c.unit === 'each') : null);
  if (!conv) {
    // Count foods written as their own count word (2 wedges, 1 can, 1 bottle).
    if (!['g', 'ml'].includes(cat.unit)) return { amount: q };
    return { reason: `no ${unit} conversion for ${cat.name}` };
  }
  const per = cat.unit === 'ml' ? conv.mlPerUnit : conv.gramsPerUnit;
  if (!per) return { reason: `no ${unit} conversion into ${cat.unit} for ${cat.name}` };
  return { amount: q * per, conversion: `1 ${unit} = ${per} ${cat.unit} (${conv.confidence} confidence)` };
}

function buildRecipe(src, index) {
  const flags = [...(src.flags || [])];
  const eligible = src.category === 'lunch_dinner' ? ['lunch', 'dinner'] : [src.category];
  const servings = src.servingsMade || 1;
  const structured = new Map();
  const sourceIngredients = [];

  for (const ing of src.ingredients) {
    const base = {
      originalText: ing.originalText, ingredientName: ing.ingredientName,
      quantity: ing.quantity ?? null, unit: ing.unit ?? null,
      prepNote: ing.prepNote || '', optional: Boolean(ing.optional),
      substitution: ing.substitution || null, structured: false, excludedReason: null,
    };
    sourceIngredients.push(base);
    if (ing.quantity == null) { base.excludedReason = 'unquantified or a range in the book'; continue; }
    if (ing.optional) { base.excludedReason = 'optional in the book'; continue; }
    // Mini Baleadas: tortillas are an 8-piece batch, a serving is 3 with
    // per-serving toppings; the 1-cup bean batch duplicates the 75 g topping.
    let divisor = servings;
    if (src.sourceId === 'scs-7-mini-baleadas') {
      if (/^Tortillas/.test(ing.prepNote || '')) divisor = 8 / 3;
      else if (ing.unit === 'cup' && ing.ingredientName === 'black beans') {
        base.excludedReason = 'batch beans; the per-serving 75 g topping line is the structured one';
        continue;
      } else divisor = 1;
    }
    const cat = canonicalFor(ing.ingredientName);
    if (!cat) { base.excludedReason = 'no canonical ingredient / defensible dose (bottled stevia squirts)'; continue; }
    const n = normalize(ing, cat);
    if (!n.amount) { base.excludedReason = n.reason; continue; }
    base.structured = true;
    const tag = src.alcohol ? 'fixed' : cat.defaultRole;
    const key = `${cat.foodId}|${tag}`;
    const amount = n.amount / divisor;
    const prior = structured.get(key);
    if (prior) {
      prior.amount = round1(prior.amount + amount) || prior.amount + amount;
      prior.originalText += ` + ${ing.originalText}`;
      continue;
    }
    structured.set(key, {
      foodId: cat.foodId,
      amount: Math.round(amount * 100) / 100,
      tag,
      originalText: ing.originalText,
      writtenQuantity: ing.quantity, writtenUnit: ing.unit ?? null,
      normalizedAmount: Math.round(amount * 100) / 100, normalizedUnit: cat.unit,
      wholeRecipeAmount: Math.round(n.amount * 100) / 100,
      prepNote: ing.prepNote || '', optional: false,
      substitution: ing.substitution || null,
      conversion: n.conversion || null,
      scaleBounds: tag === 'fixed' ? { min: 1, max: 1 } : { min: SCALE_MIN, max: SCALE_MAX },
      purchaseFoodId: cat.purchase?.foodId || null,
    });
  }
  // Keep tiny spice doses exact (round1 above only merges duplicates).
  const ingredients = [...structured.values()];
  const computed = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const i of ingredients) {
    const cat = CATALOG.find((c) => c.foodId === i.foodId);
    const f = i.amount / cat.servingSize;
    for (const k of Object.keys(computed)) computed[k] += cat[k] * f;
  }
  for (const k of Object.keys(computed)) computed[k] = k === 'calories' ? Math.round(computed[k]) : round1(computed[k]);
  const stated = src.statedMacrosPerServing;
  const variancePercent = stated?.calories
    ? Math.round(((computed.calories - stated.calories) / stated.calories) * 1000) / 10 : null;
  if (variancePercent != null && Math.abs(variancePercent) > 15) {
    flags.push(`Computed ${computed.calories} kcal vs printed ${stated.calories} kcal (${variancePercent > 0 ? '+' : ''}${variancePercent}%) — Diana to review; the app scales from ingredients, not the printed total.`);
  }
  if (src.sourceId === 'scs-7-mini-baleadas') flags.push('Normalized 3/8 of the tortilla batch + per-serving toppings; Diana to confirm.');
  if (src.sourceId === 'scs-9-huevos-rancheros') flags.push('Rice/beans structured as cooked (served on the side); book does not state cooked vs dry — Diana to confirm.');
  if (src.sourceId === 'scs-28-tostones-rellenos') flags.push('Photo withheld: the book photo carries a visible Shutterstock watermark. Needs a licensed/replacement photo.');
  if (src.alcohol) flags.push('Alcohol: published with an alcohol tag; every ingredient is fixed so scaling never increases the pour.');
  if (DRAFTS[src.sourceId]) flags.push(DRAFTS[src.sourceId]);

  return {
    sourceId: src.sourceId,
    name: src.name,
    description: `${src.section} · ${src.book}`,
    category: eligible[0],
    eligibleCategories: eligible,
    status: DRAFTS[src.sourceId] ? 'draft' : 'published',
    prepTimeMinutes: 0, cookTimeMinutes: 0, // not printed in either book
    instructions: src.instructions,
    ingredients, sourceIngredients,
    unquantifiedIngredients: [...new Set(sourceIngredients.filter((i) => !i.structured).map((i) => i.originalText))],
    servingsMade: src.servingsMade ?? null,
    servingDefinition: src.servingDefinition || null,
    statedMacros: stated, computedMacros: computed, variancePercent,
    source: { book: src.book, page: src.sourcePage, section: src.section, notes: src.notes || null },
    tags: [...new Set([...(src.tags || []), ...(src.alcohol ? ['alcohol'] : [])])],
    alcohol: Boolean(src.alcohol),
    reviewFlags: flags,
    imageFile: src.imageFile || null,
    sortOrder: (index + 1) * 10,
  };
}

const MENU = SOURCE.map(buildRecipe);

function menuReport() {
  const by = (fn) => MENU.reduce((m, r) => ({ ...m, [fn(r)]: (m[fn(r)] || 0) + 1 }), {});
  const used = new Set(MENU.flatMap((r) => r.ingredients.map((i) => i.foodId)));
  const catalogUsed = CATALOG.filter((c) => used.has(c.foodId));
  const shoppable = catalogUsed.filter((c) => !c.groceryExclude);
  const covered = shoppable.filter((c) => c.packages.length || c.purchase);
  return {
    recipes: MENU.length,
    byBook: by((r) => r.source.book),
    byCategory: by((r) => (r.eligibleCategories.length > 1 ? 'lunch_dinner' : r.category)),
    published: MENU.filter((r) => r.status === 'published').length,
    drafts: MENU.filter((r) => r.status === 'draft').map((r) => r.sourceId),
    photos: MENU.filter((r) => r.imageFile).length,
    alcohol: MENU.filter((r) => r.alcohol).map((r) => r.name),
    catalog: CATALOG.length, catalogUsed: catalogUsed.length,
    packageCoveragePercent: Math.round((covered.length / shoppable.length) * 1000) / 10,
    gramsOnly: shoppable.filter((c) => !c.packages.length && !c.purchase).map((c) => c.name),
    varianceOver15: MENU.filter((r) => Math.abs(r.variancePercent) > 15)
      .map((r) => ({ id: r.sourceId, stated: r.statedMacros.calories, computed: r.computedMacros.calories, percent: r.variancePercent })),
  };
}

module.exports = { MENU, menuReport, normalize };
