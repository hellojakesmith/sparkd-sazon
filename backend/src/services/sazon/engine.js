/**
 * Spark'd Sazon macro engine — pure, no DB, no env.
 *
 * Rules it enforces:
 *  - Empty slots RESERVE a share of what remains (by meal weight). The next
 *    meal never gets all the remaining macros.
 *  - Anything eaten — a scaled coach recipe or off-menu logged food —
 *    deducts from the same daily ledger, and the slots still empty
 *    re-split what is left. That is the whole redistribution mechanism.
 *  - Recipe scaling: fixed ingredients stay put; protein/carb/fat-tagged
 *    ingredients are solved together (cross-macro contributions included,
 *    e.g. chicken's fat counts against the fat budget) within sane bounds.
 *    A recipe that cannot hit a budget says so via fit — never faked.
 *  - Rounding: calories whole, grams to 0.1. Empty-slot budgets are split
 *    with largest-remainder so they sum to remaining exactly (a macro
 *    already over target floors its budgets at 0 instead of going negative).
 *  - No activity calories exist in this product: nothing here ever
 *    adds burned calories back to a budget.
 */

const { MEAL_WEIGHTS, SLOT_TYPES, SCALE_MIN, SCALE_MAX } = require('./config');

const MACRO_KEYS = ['calories', 'protein', 'carbs', 'fat'];
const TAGS = ['protein', 'carb', 'fat'];
const LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round1 = (v) => Math.round(num(v) * 10) / 10;
const zeroMacros = () => ({ calories: 0, protein: 0, carbs: 0, fat: 0 });
const roundMacros = (m = {}) => ({
  calories: Math.round(num(m.calories)),
  protein: round1(m.protein),
  carbs: round1(m.carbs),
  fat: round1(m.fat),
});
const addMacros = (a, b) => {
  const out = {};
  for (const k of MACRO_KEYS) out[k] = num(a?.[k]) + num(b?.[k]);
  return out;
};
const subMacros = (a, b) => {
  const out = {};
  for (const k of MACRO_KEYS) out[k] = num(a?.[k]) - num(b?.[k]);
  return out;
};
const scaleMacros = (m, f) => {
  const out = {};
  for (const k of MACRO_KEYS) out[k] = num(m?.[k]) * f;
  return out;
};
const sumMacros = (list) => list.reduce(addMacros, zeroMacros());

/** Slots for a configured day, in eating order. Index is 1-based. */
function buildSlots(mealCounts = {}, weights = MEAL_WEIGHTS) {
  const slots = [];
  for (const type of SLOT_TYPES) {
    const count = Math.max(0, Math.trunc(num(mealCounts[type])));
    for (let i = 1; i <= count; i += 1) {
      slots.push({
        id: `${type}-${i}`,
        type,
        index: i,
        label: count > 1 ? `${LABELS[type]} ${i}` : LABELS[type],
        weight: num(weights[type]),
      });
    }
  }
  return slots;
}

/**
 * Split `remaining` across `slots` by weight. Largest-remainder per macro
 * (calories in 1 kcal units, grams in 0.1 g units) so the parts sum to the
 * whole exactly. Returns a Map slotId -> Macros.
 */
function distributeBudgets(remaining, slots) {
  const budgets = new Map(slots.map((s) => [s.id, zeroMacros()]));
  const totalWeight = slots.reduce((sum, s) => sum + s.weight, 0);
  if (!slots.length || totalWeight <= 0) return budgets;

  for (const key of MACRO_KEYS) {
    const unit = key === 'calories' ? 1 : 0.1;
    const totalUnits = Math.max(0, Math.round(num(remaining[key]) / unit));
    const exact = slots.map((s) => (totalUnits * s.weight) / totalWeight);
    const units = exact.map(Math.floor);
    let leftover = totalUnits - units.reduce((a, b) => a + b, 0);
    const byRemainder = slots
      .map((_, i) => i)
      .sort((a, b) => (exact[b] - units[b]) - (exact[a] - units[a]) || a - b);
    for (const i of byRemainder) {
      if (leftover <= 0) break;
      units[i] += 1;
      leftover -= 1;
    }
    slots.forEach((s, i) => { budgets.get(s.id)[key] = round1(units[i] * unit); });
  }
  return budgets;
}

/** One slot's share of a fresh day — menu budget when no empty slot matches. */
function representativeBudget(targets, mealCounts, type, weights = MEAL_WEIGHTS) {
  const slots = buildSlots(mealCounts, weights);
  const match = slots.find((s) => s.type === type);
  if (match) return distributeBudgets(targets, slots).get(match.id);
  const synthetic = { id: `${type}-representative`, type, index: 1, label: LABELS[type], weight: num(weights[type]) };
  return distributeBudgets(targets, [...slots, synthetic]).get(synthetic.id);
}

/**
 * The day ledger.
 *
 * @param selections  Map/object slotId -> snapshotted recipe selection
 *                    ({kind:'recipe', recipeId, name, photoUrl, macros, ingredients, instructions})
 * @param loggedMeals [{slotId|null, mealId, name, macros}] real logger records
 *
 * Choices, deliberately: logged food beats a recipe selection in the same
 * slot (what was actually eaten wins); recipe selections for slots that no
 * longer exist after a count change are ignored (not deducted), while logged
 * meals for a vanished slot become unassigned — real food always deducts.
 */
function computeDay({ targets, mealCounts, selections = {}, loggedMeals = [], weights = MEAL_WEIGHTS }) {
  const slots = buildSlots(mealCounts, weights);
  const slotIds = new Set(slots.map((s) => s.id));
  const getSelection = (id) => (selections instanceof Map ? selections.get(id) : selections[id]);

  const loggedBySlot = new Map();
  const unassignedMeals = [];
  for (const meal of loggedMeals) {
    if (meal.slotId && slotIds.has(meal.slotId)) {
      if (!loggedBySlot.has(meal.slotId)) loggedBySlot.set(meal.slotId, []);
      loggedBySlot.get(meal.slotId).push(meal);
    } else {
      unassignedMeals.push(meal);
    }
  }

  const filled = new Map();
  for (const slot of slots) {
    const meals = loggedBySlot.get(slot.id);
    if (meals?.length) {
      filled.set(slot.id, {
        status: 'logged',
        selection: {
          kind: 'logged',
          name: meals.length === 1 ? meals[0].name : `${meals[0].name} + ${meals.length - 1} more`,
          photoUrl: null,
          macros: roundMacros(sumMacros(meals.map((m) => m.macros))),
          mealIds: meals.map((m) => m.mealId),
          items: meals.map((m) => ({ mealId: m.mealId, name: m.name, macros: roundMacros(m.macros) })),
        },
      });
    } else if (getSelection(slot.id)) {
      const sel = getSelection(slot.id);
      filled.set(slot.id, {
        status: 'recipe',
        selection: { ...sel, kind: 'recipe', macros: roundMacros(sel.macros) },
      });
    }
  }

  const unassigned = roundMacros(sumMacros(unassignedMeals.map((m) => m.macros)));
  const consumed = roundMacros(addMacros(
    sumMacros([...filled.values()].map((f) => f.selection.macros)),
    unassigned
  ));
  const cleanTargets = roundMacros(targets);
  const remaining = roundMacros(subMacros(cleanTargets, consumed));
  const budgets = distributeBudgets(remaining, slots.filter((s) => !filled.has(s.id)));

  return {
    targets: cleanTargets,
    consumed,
    remaining,
    unassigned,
    // Real food is never invisible: Today/My Day render these by name.
    unassignedMeals: unassignedMeals.map((m) => ({
      mealId: m.mealId, name: m.name, type: m.type || null, macros: roundMacros(m.macros),
    })),
    slots: slots.map((slot) => ({
      ...slot,
      status: filled.get(slot.id)?.status || 'empty',
      budget: filled.has(slot.id) ? null : budgets.get(slot.id),
      selection: filled.get(slot.id)?.selection || null,
    })),
  };
}

// ── Recipe scaling ───────────────────────────────────────────────────────────

/** Gaussian elimination for the tiny (<=3x3) normal equations. */
function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-12) continue;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c += 1) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 1 : row[n] / row[i]));
}

/**
 * Bounded weighted least squares over one factor per present tag.
 * Ingredients sharing a tag keep Diana's proportions to each other.
 * A missing tag simply has no variable — the rest get as close as they can
 * and fit reports the gap honestly.
 */
function solveTagFactors(fixedMacros, tagMacros, budget) {
  const tags = TAGS.filter((t) => tagMacros[t]);
  if (!tags.length) return {};
  // Relative error per macro, protein weighted most; calories included at
  // half weight because food records are not exact Atwater.
  // Only macros a present tag can actually supply are solved for — a recipe
  // with no fat ingredient must not overshoot protein chasing unreachable
  // fat/calories; fit reports that gap instead.
  const rows = [
    { key: 'protein', tag: 'protein', w: 1.5, floor: 5 },
    { key: 'carbs', tag: 'carb', w: 1, floor: 5 },
    { key: 'fat', tag: 'fat', w: 1, floor: 3 },
    ...(tags.length === TAGS.length ? [{ key: 'calories', w: 0.5, floor: 50 }] : []),
  ]
    .filter((r) => !r.tag || tags.includes(r.tag))
    .map((r) => ({ ...r, scale: Math.max(num(budget[r.key]), r.floor) }));
  const RIDGE = 0.0005; // tie-break toward Diana's base amounts only

  const factors = {};
  let free = [...tags];
  for (let pass = 0; pass <= tags.length; pass += 1) {
    if (!free.length) break;
    const clampedMacros = sumMacros(
      tags.filter((t) => !free.includes(t)).map((t) => scaleMacros(tagMacros[t], factors[t]))
    );
    const need = subMacros(subMacros(budget, fixedMacros), clampedMacros);
    const A = free.map((t1) => free.map((t2) =>
      rows.reduce((s, r) => s + (r.w * num(tagMacros[t1][r.key]) * num(tagMacros[t2][r.key])) / r.scale ** 2, 0)
      + (t1 === t2 ? RIDGE : 0)));
    const b = free.map((t) =>
      rows.reduce((s, r) => s + (r.w * num(tagMacros[t][r.key]) * num(need[r.key])) / r.scale ** 2, 0) + RIDGE);
    const solved = solveLinear(A, b);
    free.forEach((t, i) => { factors[t] = solved[i]; });
    const violators = free.filter((t) => factors[t] < SCALE_MIN || factors[t] > SCALE_MAX);
    if (!violators.length) break;
    for (const t of violators) factors[t] = Math.min(SCALE_MAX, Math.max(SCALE_MIN, factors[t]));
    free = free.filter((t) => !violators.includes(t));
  }
  return factors;
}

/** Honest fit: actual vs budget. Score 100 = exact; labels are absolute. */
function fitFor(macros, budget) {
  const deltas = roundMacros(subMacros(macros, budget));
  const floors = { calories: 50, protein: 5, carbs: 5, fat: 3 };
  const err = MACRO_KEYS.reduce(
    (s, k) => s + Math.abs(num(macros[k]) - num(budget[k])) / Math.max(num(budget[k]), floors[k]),
    0
  ) / MACRO_KEYS.length;
  const score = Math.round(Math.min(100, Math.max(0, 100 - err * 100)));
  const label = score >= 90 ? 'best' : score >= 80 ? 'good' : score >= 65 ? 'fair' : 'poor';
  return { score, label, deltas };
}

/**
 * Scale a recipe's ingredients to a slot budget.
 * Ingredient in:  {foodId, name, unit, baseAmount, tag, baseMacros, servingNote}
 * Ingredient out: {foodId, name, amount, unit, baseAmount, tag, macros, servingNote}
 * Macros are recomputed from the rounded amount the client will actually use.
 */
function scaleRecipe(ingredients = [], budget) {
  const cleanBudget = roundMacros(budget);
  const fixed = ingredients.filter((i) => !TAGS.includes(i.tag));
  const tagMacros = {};
  for (const tag of TAGS) {
    const group = ingredients.filter((i) => i.tag === tag);
    if (group.length) tagMacros[tag] = sumMacros(group.map((i) => i.baseMacros));
  }
  const factors = solveTagFactors(sumMacros(fixed.map((i) => i.baseMacros)), tagMacros, cleanBudget);

  const scaled = ingredients.map((ing) => {
    const factor = TAGS.includes(ing.tag) ? (factors[ing.tag] ?? 1) : 1;
    const baseAmount = num(ing.baseAmount);
    const amount = baseAmount > 0 ? Math.max(0.1, round1(baseAmount * factor)) : 0;
    return {
      foodId: ing.foodId,
      name: ing.name,
      amount,
      unit: ing.unit,
      baseAmount,
      tag: TAGS.includes(ing.tag) ? ing.tag : 'fixed',
      macros: roundMacros(scaleMacros(ing.baseMacros, baseAmount > 0 ? amount / baseAmount : 0)),
      servingNote: ing.servingNote || '',
    };
  });
  const macros = roundMacros(sumMacros(scaled.map((i) => i.macros)));
  return { budget: cleanBudget, macros, fit: fitFor(macros, cleanBudget), ingredients: scaled };
}

module.exports = {
  MACRO_KEYS,
  zeroMacros,
  roundMacros,
  addMacros,
  subMacros,
  scaleMacros,
  sumMacros,
  buildSlots,
  distributeBudgets,
  representativeBudget,
  computeDay,
  scaleRecipe,
  fitFor,
};
