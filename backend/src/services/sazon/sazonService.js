/**
 * Spark'd Sazon DB layer over the pure engine: setup (UserProfile), the day
 * ledger (SazonDayPlan snapshots + Meal logger records), coach recipes and
 * menu scaling. Coach recipes are global; day plans and meals are per
 * user/tenant.
 */
const mongoose = require('mongoose');
const UserProfile = require('../../models/UserProfile');
const Meal = require('../../models/Meal');
const GetSparkdFood = require('../../models/GetSparkdFood');
const CoachRecipe = require('../../models/CoachRecipe');
const SazonDayPlan = require('../../models/SazonDayPlan');
const { MEAL_WEIGHTS, SLOT_TYPES, DEFAULT_MEAL_COUNTS, isPaywallEnabled } = require('./config');
const engine = require('./engine');
const ingredientsSvc = require('./ingredients');
const { calculateFiberTarget } = require('../macroTargets');

const TABS = {
  breakfasts: { categories: ['breakfast'], slotTypes: ['breakfast'] },
  lunch_dinners: { categories: ['lunch', 'dinner'], slotTypes: ['lunch', 'dinner'] },
  snacks: { categories: ['snack'], slotTypes: ['snack'] },
};

const eligibleOf = (r) => (r?.eligibleCategories?.length ? r.eligibleCategories : [r?.category].filter(Boolean));
const inCategories = (categories) => ({ $or: [
  { eligibleCategories: { $in: categories } },
  { category: { $in: categories }, $or: [{ eligibleCategories: { $size: 0 } }, { eligibleCategories: { $exists: false } }] },
] });

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function validDate(value) {
  const date = value || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw httpError(400, 'date must be YYYY-MM-DD');
  }
  return String(date);
}

function validateTargets(targets) {
  const out = {};
  for (const key of engine.MACRO_KEYS) {
    const n = Number(targets?.[key]);
    if (!Number.isFinite(n) || n <= 0) throw httpError(400, `targets.${key} must be a positive number`);
    out[key] = n;
  }
  return engine.roundMacros(out);
}

function validateMealCounts(mealCounts) {
  const out = {};
  for (const type of SLOT_TYPES) {
    const n = Number(mealCounts?.[type]);
    if (!Number.isInteger(n) || n < 0 || n > 4) {
      throw httpError(400, `mealCounts.${type} must be an integer 0-4`);
    }
    out[type] = n;
  }
  if (Object.values(out).reduce((a, b) => a + b, 0) < 1) {
    throw httpError(400, 'Configure at least one meal');
  }
  return out;
}

// ── Setup (entered targets, shared with logger/planner via UserProfile) ────

function setupFromProfile(profile) {
  const prefs = profile?.mealPreferences || {};
  const mealCounts = {
    breakfast: prefs.breakfast ?? DEFAULT_MEAL_COUNTS.breakfast,
    lunch: prefs.lunch ?? DEFAULT_MEAL_COUNTS.lunch,
    dinner: prefs.dinner ?? DEFAULT_MEAL_COUNTS.dinner,
    snack: prefs.snacks ?? DEFAULT_MEAL_COUNTS.snack,
  };
  const targets = profile
    ? {
        calories: Number(profile.dailyCalories) || 0,
        protein: Number(profile.macros?.protein) || 0,
        carbs: Number(profile.macros?.carbs) || 0,
        fat: Number(profile.macros?.fat) || 0,
      }
    : null;
  const configured = Boolean(targets && engine.MACRO_KEYS.every((k) => targets[k] > 0));
  return {
    configured,
    targets: configured ? engine.roundMacros(targets) : null,
    mealCounts,
    weights: { ...MEAL_WEIGHTS },
  };
}

async function getSetup(userId, tenantId) {
  return setupFromProfile(await UserProfile.findOne({ userId, tenantId }).lean());
}

async function saveSetup(userId, tenantId, { targets, mealCounts, date } = {}) {
  const cleanTargets = validateTargets(targets);
  const cleanCounts = validateMealCounts(mealCounts);
  const existing = await UserProfile.findOne({ userId, tenantId }).lean();
  const profile = await UserProfile.findOneAndUpdate(
    { userId, tenantId },
    {
      $set: {
        dailyCalories: cleanTargets.calories,
        macros: {
          protein: cleanTargets.protein,
          carbs: cleanTargets.carbs,
          fat: cleanTargets.fat,
          // Fiber is the one derived goal (never entered): keep an existing
          // one, else derive it so fresh clients don't see a 0g fiber target.
          fiber: Number(existing?.macros?.fiber) > 0
            ? Number(existing.macros.fiber)
            : calculateFiberTarget(cleanTargets.calories, existing?.dietaryPreference),
        },
        mealPreferences: {
          breakfast: cleanCounts.breakfast,
          lunch: cleanCounts.lunch,
          dinner: cleanCounts.dinner,
          snacks: cleanCounts.snack,
        },
      },
      $setOnInsert: { userId, tenantId },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  const setup = setupFromProfile(profile);
  // Targets/counts changed: keep filled meals that still exist and reflow
  // that one day (the client's today when supplied). Other days, past
  // included, stay snapshot-fixed.
  if (date) await reflowDay(userId, tenantId, validDate(date), null).catch(() => {});
  return setup;
}

async function requireSetup(userId, tenantId) {
  const setup = await getSetup(userId, tenantId);
  if (!setup.configured) throw httpError(400, 'Sazon setup required: enter daily targets and meal counts first');
  return setup;
}

// ── Day ledger ───────────────────────────────────────────────────────────────

/** Logger math: quantity is in the food's serving unit. */
function mealMacros(meal) {
  const servingSize = Number(meal.foodItem?.servingSize) || 0;
  const factor = servingSize > 0 ? (Number(meal.quantity) || 0) / servingSize : 0;
  return engine.scaleMacros(meal.foodItem || {}, factor);
}

/**
 * Meals counting toward `date`: sazonDate when present, else the timestamp's
 * UTC date (the logger sends sazonDate for slot logging, so the fallback only
 * catches plain logger entries).
 */
async function mealsForDate(userId, tenantId, date) {
  const start = new Date(`${date}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return Meal.find({
    userId,
    tenantId,
    $or: [
      { sazonDate: date },
      { sazonDate: null, timestamp: { $gte: start, $lt: end } },
      { sazonDate: { $exists: false }, timestamp: { $gte: start, $lt: end } },
    ],
  }).sort({ timestamp: 1 }).lean();
}

async function loadDay(userId, tenantId, date, setup) {
  const [plan, meals] = await Promise.all([
    SazonDayPlan.findOne({ userId, tenantId, date }).lean(),
    mealsForDate(userId, tenantId, date),
  ]);
  const selections = {};
  for (const sel of plan?.selections || []) {
    selections[sel.slotId] = {
      recipeId: sel.recipeId ? String(sel.recipeId) : null,
      name: sel.name,
      photoUrl: sel.photoUrl || null,
      macros: sel.macros,
      ingredients: sel.ingredients || [],
      instructions: sel.instructions || [],
    };
  }
  const loggedMeals = meals.map((m) => ({
    slotId: m.sazonSlotId || null,
    mealId: String(m._id),
    name: m.foodItem?.name || 'Logged food',
    macros: mealMacros(m),
  }));
  return { plan, selections, loggedMeals, setup };
}

const dayObject = (date, setup, selections, loggedMeals) => ({
  date,
  ...engine.computeDay({ targets: setup.targets, mealCounts: setup.mealCounts, selections, loggedMeals }),
});

async function getToday(userId, tenantId, dateInput) {
  const date = validDate(dateInput);
  const setup = await requireSetup(userId, tenantId);
  const { selections, loggedMeals } = await loadDay(userId, tenantId, date, setup);
  return dayObject(date, setup, selections, loggedMeals);
}

/**
 * Budget a slot would reserve if it were empty — so swapping a filled slot
 * scales the new recipe to the slot's real share, not to what is left over
 * after the old selection.
 */
function budgetForSlot(setup, selections, loggedMeals, slotId) {
  const rest = { ...selections };
  delete rest[slotId];
  const day = engine.computeDay({
    targets: setup.targets,
    mealCounts: setup.mealCounts,
    selections: rest,
    // Logged food in the slot is real and stays deducted (as unassigned);
    // only the old recipe snapshot leaves the ledger.
    loggedMeals: loggedMeals.map((m) => (m.slotId === slotId ? { ...m, slotId: null } : m)),
  });
  const slot = day.slots.find((s) => s.id === slotId);
  if (!slot) throw httpError(400, `Unknown slot ${slotId} for the configured meals`);
  return { slot, budget: slot.budget, day };
}


/**
 * REFLOW: re-scale already-selected recipes after the day changes.
 * Rule (documented, deterministic):
 *  - Logged food never moves; unassigned food always deducts.
 *  - Recipe selections at/before the changed slot are completed — fixed.
 *    Selections AFTER it are upcoming and re-scaled. afterSlotId=null
 *    (setup/target change) reflows every recipe selection that day.
 *  - Slots are walked in eating order. The pool is targets minus fixed
 *    actuals; each flexible slot (empty, or upcoming recipe) gets its
 *    weight share of the pool left among flexible slots not yet walked.
 *    Empty slots reserve their share; recipes deduct their real scaled
 *    actuals (honest poor fit included), so later slots absorb the gap
 *    and computeDay remaining/empty budgets reconcile exactly.
 *  - A selection whose recipe was deleted/unpublished keeps its snapshot.
 *  - Only the acted-on date is touched; past/other days stay snapshots.
 */
async function reflowDay(userId, tenantId, date, afterSlotId) {
  const setup = await getSetup(userId, tenantId);
  if (!setup.configured) return null;
  const { selections, loggedMeals } = await loadDay(userId, tenantId, date, setup);
  const day = dayObject(date, setup, selections, loggedMeals);
  const afterIndex = afterSlotId ? day.slots.findIndex((s) => s.id === afterSlotId) : -1;
  if (afterSlotId && afterIndex < 0) return day;
  const flexible = day.slots.filter((s, i) =>
    s.status === 'empty' || (s.status === 'recipe' && i > afterIndex));
  const toRescale = flexible.filter((s) => s.status === 'recipe');
  if (!toRescale.length) return day;
  const recipes = await CoachRecipe.find({
    _id: { $in: toRescale.map((s) => s.selection.recipeId).filter((id) => mongoose.isValidObjectId(id)) },
    status: 'published',
  }).lean();
  const recipeMap = new Map(recipes.map((r) => [String(r._id), r]));
  const foodMap = await foodsById(recipes.flatMap((r) => (r.ingredients || []).map((i) => i.foodId)));
  const fixedActuals = engine.addMacros(
    engine.sumMacros(day.slots.filter((s) => !flexible.includes(s) && s.selection).map((s) => s.selection.macros)),
    day.unassigned
  );
  let pool = engine.subMacros(setup.targets, fixedActuals);
  const remainingFlexible = [...flexible];
  const updates = new Map();
  for (const slot of flexible) {
    const budget = engine.distributeBudgets(pool, remainingFlexible).get(slot.id);
    remainingFlexible.shift();
    const recipe = slot.status === 'recipe' ? recipeMap.get(String(slot.selection.recipeId)) : null;
    if (recipe) {
      const scaled = await scaledRecipe(recipe, budget, foodMap);
      updates.set(slot.id, {
        slotId: slot.id, recipeId: recipe._id, name: scaled.name, photoUrl: scaled.photoUrl,
        macros: scaled.macros, ingredients: scaled.ingredients, instructions: scaled.instructions,
      });
      pool = engine.subMacros(pool, scaled.macros);
    } else {
      // Empty reserve, or vanished recipe snapshot kept as-is.
      pool = engine.subMacros(pool, slot.status === 'recipe' ? slot.selection.macros : budget);
    }
  }
  if (updates.size) {
    const plan = await SazonDayPlan.findOne({ userId, tenantId, date });
    if (plan) {
      plan.selections = plan.selections.map((s) => updates.get(s.slotId) || s);
      await plan.save();
    }
  }
  return getToday(userId, tenantId, date);
}

// ── Coach recipes ────────────────────────────────────────────────────────────

const photoUrlFor = (recipe) =>
  recipe?.photoFileId ? `/sazon/recipes/${recipe._id}/photo` : null;

async function foodsById(foodIds) {
  const foods = await GetSparkdFood.find({ gsId: { $in: [...new Set(foodIds)] } }).lean();
  return new Map(foods.map((f) => [f.gsId, f]));
}

/** Base ingredients with macros computed from the food records, never typed. */
function baseIngredients(ingredients, foodMap) {
  return (ingredients || []).map((ing) => {
    const food = foodMap.get(ing.foodId);
    if (!food) throw httpError(400, `Unknown foodId ${ing.foodId}`);
    const amount = Number(ing.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw httpError(400, `Ingredient ${ing.foodId} needs a positive amount`);
    const factor = food.servingSize > 0 ? amount / food.servingSize : 0;
    return {
      foodId: food.gsId,
      name: food.name,
      unit: food.servingUnit,
      baseAmount: amount,
      tag: ['protein', 'carb', 'fat', 'fixed'].includes(ing.tag) ? ing.tag : 'fixed',
      baseMacros: engine.scaleMacros(food, factor),
      servingNote: food.servingNote || '',
      category: food.category || null,
      servingSize: food.servingSize,
    };
  });
}

async function serializeCoachRecipe(recipe) {
  const foodMap = await foodsById((recipe.ingredients || []).map((i) => i.foodId));
  const base = baseIngredients(recipe.ingredients, foodMap);
  return {
    id: String(recipe._id),
    name: recipe.name,
    description: recipe.description || '',
    category: recipe.category,
    status: recipe.status,
    photoUrl: photoUrlFor(recipe),
    prepTimeMinutes: recipe.prepTimeMinutes || 0,
    cookTimeMinutes: recipe.cookTimeMinutes || 0,
    instructions: recipe.instructions || [],
    ingredients: base.map((i) => ({
      foodId: i.foodId,
      name: i.name,
      amount: i.baseAmount,
      unit: i.unit,
      tag: i.tag,
      macros: engine.roundMacros(i.baseMacros),
    })),
    macros: engine.roundMacros(engine.sumMacros(base.map((i) => i.baseMacros))),
    eligibleCategories: eligibleOf(recipe), tags: recipe.tags || [], alcohol: Boolean(recipe.alcohol),
    servingsMade: recipe.servingsMade ?? null, servingDefinition: recipe.servingDefinition || null,
    statedMacros: recipe.statedMacros || null, variancePercent: recipe.variancePercent ?? null,
    source: recipe.source || null, sourceIngredients: recipe.sourceIngredients || [],
    unquantifiedIngredients: recipe.unquantifiedIngredients || [], reviewFlags: recipe.reviewFlags || [],
    externalId: recipe.externalId || null,
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
  };
}

async function scaledRecipe(recipe, budget, foodMap) {
  const map = foodMap || (await foodsById((recipe.ingredients || []).map((i) => i.foodId)));
  const scaled = engine.scaleRecipe(baseIngredients(recipe.ingredients, map), budget);
  return {
    id: recipe._id ? String(recipe._id) : null,
    name: recipe.name,
    description: recipe.description || '',
    category: recipe.category,
    photoUrl: recipe._id ? photoUrlFor(recipe) : null,
    prepTimeMinutes: recipe.prepTimeMinutes || 0,
    cookTimeMinutes: recipe.cookTimeMinutes || 0,
    instructions: recipe.instructions || [],
    budget: scaled.budget,
    macros: scaled.macros,
    fit: scaled.fit,
    isBestFit: scaled.fit.label === 'best',
    eligibleCategories: eligibleOf(recipe), tags: recipe.tags || [], alcohol: Boolean(recipe.alcohol),
    servingDefinition: recipe.servingDefinition || null,
    unquantifiedIngredients: recipe.unquantifiedIngredients || [],
    ingredients: scaled.ingredients,
  };
}

function validateRecipeBody(body = {}, { partial = false } = {}) {
  const out = {};
  if (!partial || body.name !== undefined) {
    if (!String(body.name || '').trim()) throw httpError(400, 'name is required');
    out.name = String(body.name).trim();
  }
  if (!partial || body.category !== undefined) {
    if (!SLOT_TYPES.includes(body.category)) throw httpError(400, 'category must be breakfast, lunch, dinner or snack');
    out.category = body.category;
  }
  if (body.description !== undefined) out.description = String(body.description || '');
  for (const key of ['prepTimeMinutes', 'cookTimeMinutes']) {
    if (body[key] !== undefined) {
      const n = Number(body[key]);
      if (!Number.isFinite(n) || n < 0) throw httpError(400, `${key} must be a non-negative number`);
      out[key] = n;
    }
  }
  if (body.instructions !== undefined) {
    if (!Array.isArray(body.instructions)) throw httpError(400, 'instructions must be an array');
    out.instructions = body.instructions.map((s) => String(s)).filter((s) => s.trim());
  }
  if (!partial || body.ingredients !== undefined) {
    if (!Array.isArray(body.ingredients) || !body.ingredients.length) {
      throw httpError(400, 'At least one ingredient is required');
    }
    out.ingredients = body.ingredients.map((ing) => {
      if (!ing?.foodId) throw httpError(400, 'Each ingredient needs a foodId');
      if (!['protein', 'carb', 'fat', 'fixed'].includes(ing.tag || 'fixed')) {
        throw httpError(400, 'Ingredient tag must be protein, carb, fat or fixed');
      }
      return { foodId: String(ing.foodId), amount: Number(ing.amount), tag: ing.tag || 'fixed' };
    });
  }
  if (body.eligibleCategories !== undefined) {
    if (!Array.isArray(body.eligibleCategories) || !body.eligibleCategories.length
      || body.eligibleCategories.some((c) => !SLOT_TYPES.includes(c))) {
      throw httpError(400, 'eligibleCategories must be a non-empty list of breakfast, lunch, dinner, snack');
    }
    out.eligibleCategories = [...new Set(body.eligibleCategories)];
  }
  if (body.tags !== undefined) out.tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
  if (body.alcohol !== undefined) out.alcohol = Boolean(body.alcohol);
  if (body.status !== undefined) {
    if (!['draft', 'published'].includes(body.status)) throw httpError(400, 'status must be draft or published');
    out.status = body.status;
  }
  return out;
}

async function assertFoodsExist(ingredients) {
  if (!ingredients) return;
  baseIngredients(ingredients, await foodsById(ingredients.map((i) => i.foodId)));
}

function recipeByIdQuery(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Recipe not found');
  return { _id: id };
}

// ── Client menu / selections ─────────────────────────────────────────────────

async function resolveBudget(userId, tenantId, { date, slotId, slotTypes }) {
  const setup = await requireSetup(userId, tenantId);
  const { selections, loggedMeals } = await loadDay(userId, tenantId, date, setup);
  if (slotId) {
    const { budget } = budgetForSlot(setup, selections, loggedMeals, slotId);
    return { setup, slotId, budget };
  }
  const day = dayObject(date, setup, selections, loggedMeals);
  const empty = day.slots.find((s) => s.status === 'empty' && slotTypes.includes(s.type));
  if (empty) return { setup, slotId: empty.id, budget: empty.budget };
  return {
    setup,
    slotId: null,
    budget: engine.representativeBudget(setup.targets, setup.mealCounts, slotTypes[0]),
  };
}

async function getMenu(userId, tenantId, { tab, date: dateInput, slotId }) {
  if (!TABS[tab]) throw httpError(400, 'tab must be breakfasts, lunch_dinners or snacks');
  const date = validDate(dateInput);
  const resolved = await resolveBudget(userId, tenantId, { date, slotId, slotTypes: TABS[tab].slotTypes });
  const recipes = await CoachRecipe.find({ status: 'published', ...inCategories(TABS[tab].categories) })
    .sort({ name: 1 })
    .lean();
  // Diana's menu order (MCP reorder_menu) wins; never-ordered recipes keep
  // the alphabetical tail. The best-fit badge is still computed from fit.
  recipes.sort((a, b) =>
    (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || a.name.localeCompare(b.name));
  const foodMap = await foodsById(recipes.flatMap((r) => (r.ingredients || []).map((i) => i.foodId)));
  const scaled = [];
  for (const recipe of recipes) scaled.push(await scaledRecipe(recipe, resolved.budget, foodMap));
  const best = scaled.reduce((m, r) => (!m || r.fit.score > m.fit.score ? r : m), null);
  scaled.forEach((r) => { r.isBestFit = r === best; });
  return { tab, slotId: resolved.slotId, budget: resolved.budget, recipes: scaled };
}

async function getClientRecipe(userId, tenantId, id, { date: dateInput, slotId }) {
  const recipe = await CoachRecipe.findOne({ ...recipeByIdQuery(id), status: 'published' }).lean();
  if (!recipe) throw httpError(404, 'Recipe not found');
  const date = validDate(dateInput);
  const { budget } = await resolveBudget(userId, tenantId, { date, slotId, slotTypes: eligibleOf(recipe) });
  return scaledRecipe(recipe, budget);
}

async function selectRecipe(userId, tenantId, slotId, { date: dateInput, recipeId } = {}) {
  const date = validDate(dateInput);
  const setup = await requireSetup(userId, tenantId);
  const recipe = await CoachRecipe.findOne({ ...recipeByIdQuery(recipeId), status: 'published' }).lean();
  if (!recipe) throw httpError(404, 'Recipe not found');
  const { selections, loggedMeals } = await loadDay(userId, tenantId, date, setup);
  const { budget } = budgetForSlot(setup, selections, loggedMeals, slotId);
  const scaled = await scaledRecipe(recipe, budget);

  const plan = (await SazonDayPlan.findOne({ userId, tenantId, date }))
    || new SazonDayPlan({ userId, tenantId, date, selections: [] });
  plan.selections = [
    ...plan.selections.filter((s) => s.slotId !== slotId),
    {
      slotId,
      recipeId: recipe._id,
      name: scaled.name,
      photoUrl: scaled.photoUrl,
      macros: scaled.macros,
      ingredients: scaled.ingredients,
      instructions: scaled.instructions,
    },
  ];
  await plan.save();
  // A recipe chosen for a slot replaces its off-menu assignment (the Meal
  // records themselves are kept, just unassigned — see clearSlot).
  await Meal.updateMany(
    { userId, tenantId, sazonDate: date, sazonSlotId: slotId },
    { $set: { sazonSlotId: null } }
  );
  await reflowDay(userId, tenantId, date, slotId);
  return getToday(userId, tenantId, date);
}

/**
 * Clear a slot: the recipe snapshot is removed and any logged meals are
 * UNASSIGNED, never deleted — the food logger's records stay intact and the
 * food keeps deducting as unassigned until the client deletes it in the
 * logger itself.
 */
async function clearSlot(userId, tenantId, slotId, dateInput) {
  const date = validDate(dateInput);
  const setup = await requireSetup(userId, tenantId);
  if (!engine.buildSlots(setup.mealCounts).some((s) => s.id === slotId)) {
    throw httpError(400, `Unknown slot ${slotId} for the configured meals`);
  }
  await SazonDayPlan.updateOne(
    { userId, tenantId, date },
    { $pull: { selections: { slotId } } }
  );
  await Meal.updateMany(
    { userId, tenantId, sazonDate: date, sazonSlotId: slotId },
    { $set: { sazonSlotId: null } }
  );
  await reflowDay(userId, tenantId, date, slotId);
  return getToday(userId, tenantId, date);
}

// ── Coach panel ──────────────────────────────────────────────────────────────

async function searchCoachFoods(q) {
  const query = { isActive: true };
  if (q && String(q).trim()) {
    const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [{ name: new RegExp(escaped, 'i') }, { aliases: new RegExp(escaped, 'i') }, { brand: new RegExp(escaped, 'i') }];
  }
  const foods = await GetSparkdFood.find(query).sort({ name: 1 }).limit(50).lean();
  const cats = await ingredientsSvc.catalogById(foods.map((f) => f.gsId));
  return foods.map((f) => ({
    foodId: f.gsId,
    name: f.name,
    brand: f.brand || '',
    calories: f.calories,
    protein: f.protein,
    carbs: f.carbs,
    fat: f.fat,
    servingSize: f.servingSize,
    servingUnit: f.servingUnit,
    servingNote: f.servingNote || '',
    catalog: ingredientsSvc.completenessOf(cats.get(f.gsId)),
  }));
}

async function listCoachRecipes() {
  const recipes = await CoachRecipe.find({}).sort({ category: 1, name: 1 }).lean();
  const out = [];
  for (const r of recipes) out.push(await serializeCoachRecipe(r));
  return out;
}

async function getCoachRecipe(id) {
  const recipe = await CoachRecipe.findOne(recipeByIdQuery(id)).lean();
  if (!recipe) throw httpError(404, 'Recipe not found');
  return recipe;
}

async function createCoachRecipe(coachId, body) {
  const data = validateRecipeBody(body);
  await assertFoodsExist(data.ingredients);
  const recipe = await CoachRecipe.create({ ...data, coachId });
  return serializeCoachRecipe(recipe.toObject());
}

async function updateCoachRecipe(id, body) {
  const data = validateRecipeBody(body, { partial: true });
  await assertFoodsExist(data.ingredients);
  const recipe = await CoachRecipe.findOneAndUpdate(recipeByIdQuery(id), { $set: data }, { new: true, runValidators: true }).lean();
  if (!recipe) throw httpError(404, 'Recipe not found');
  return serializeCoachRecipe(recipe);
}

async function previewRecipe({ recipeId, recipe, targets, mealCounts, slotType } = {}) {
  if (!SLOT_TYPES.includes(slotType)) throw httpError(400, 'slotType must be breakfast, lunch, dinner or snack');
  const budget = engine.representativeBudget(validateTargets(targets), validateMealCounts(mealCounts), slotType);
  const source = recipeId
    ? await getCoachRecipe(recipeId)
    : { ...validateRecipeBody(recipe || {}), _id: null };
  return { budget, scaled: await scaledRecipe(source, budget) };
}

module.exports = {
  TABS,
  httpError,
  validDate,
  getConfig: () => ({ weights: { ...MEAL_WEIGHTS }, paywallEnabled: isPaywallEnabled() }),
  getSetup,
  saveSetup,
  getToday,
  getMenu,
  getClientRecipe,
  selectRecipe,
  clearSlot,
  reflowDay,
  searchCoachFoods,
  listCoachRecipes,
  getCoachRecipe,
  serializeCoachRecipe,
  createCoachRecipe,
  updateCoachRecipe,
  previewRecipe,
  recipeByIdQuery,
  // Shared with planner.js (same engine, same food records)
  requireSetup, foodsById, baseIngredients, scaledRecipe, photoUrlFor, eligibleOf, inCategories,
};
