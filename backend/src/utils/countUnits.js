/**
 * Count foods stay counts. The AI logger was told "all quantities in
 * grams", so 3 whole eggs came back as quantity 3, unit "g" (Jake,
 * 2026-12-11). Prompts now keep counts, and this is the deterministic
 * backstop: a whole egg weighs about 50g, so eggs at <=12 "g" can only
 * be a count that lost its unit. Egg whites and real weighed amounts
 * (150g scrambled eggs) are untouched.
 */
const isEggCount = (name, quantity, unit) => {
  const n = String(name || '').toLowerCase();
  return /\beggs?\b/.test(n) && !/white|beater|substitute|powder/.test(n)
    && String(unit || '').trim().toLowerCase() === 'g'
    && Number(quantity) > 0 && Number(quantity) <= 12;
};

// The verified egg (data/getsparkdFoods.js: 1 whole, 72/6.3/0.6/5).
const EGG = { calories: 72, protein: 6.3, carbs: 0.6, fat: 5, fiber: 0 };

/** AI items ({name, quantity, unit, ...total macros}): fix the unit, and
 *  only repair macros when they cannot be eggs at all (<30 or >130 kcal
 *  per egg) — a plausible total for 3 eggs is kept exactly. */
function normalizeAiItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => {
    if (!isEggCount(item?.name, item?.quantity, item?.unit)) return item;
    const q = Number(item.quantity);
    const perEgg = Number(item.calories) / q;
    const macros = perEgg >= 30 && perEgg <= 130 ? {}
      : Object.fromEntries(Object.entries(EGG).map(([k, v]) => [k, Math.round(v * q * 10) / 10]));
    return { ...item, unit: 'whole', ...macros };
  });
}

/** A stored/staged snapshot: the AI shape has servingSize === the count
 *  (3 of 3 "g"), so a search food measured per 100g never triggers this.
 *  Unit only — the macro ratio, and so the day's totals, do not move. */
function fixSnapshotUnit(foodItem, quantity) {
  if (foodItem && isEggCount(foodItem.name, quantity, foodItem.servingUnit)
      && Number(foodItem.servingSize) <= 12) {
    return { ...foodItem, servingUnit: 'whole' };
  }
  return foodItem;
}

module.exports = { isEggCount, normalizeAiItems, fixSnapshotUnit };
