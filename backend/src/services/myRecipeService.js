const mongoose = require('mongoose');
const MyRecipe = require('../models/MyRecipe');
const Meal = require('../models/Meal');
const mealService = require('./mealService');
const { normalizeFoodSnapshot } = require('../utils/foodSnapshot');
const { fixSnapshotUnit } = require('../utils/countUnits');
const { isRealDateString } = require('../utils/dates');
const { GridFSBucket } = require('mongodb');
const { inspectImage, MAX_BASE64_PHOTO_BYTES } = require('../mcp/photos');

/**
 * My Recipes + the logger's fast paths (Jake 2026-12-10).
 *
 * One owner-scoped service behind /my-recipes:
 *  - a client's own recipes, saved from a meal she built in the logger or
 *    from foods already logged that day (server-side snapshots of HER meals);
 *  - logging a whole staged meal (or a saved recipe) in one call, so the
 *    day reflows once and the confirmation can show the real new day;
 *  - her recent foods, so the thing she eats every morning is one tap.
 *
 * Privacy is structural: every query carries { userId, tenantId }, another
 * client's id is a plain 404, and nothing here touches CoachRecipe — a
 * saved recipe can never appear on Diana's menu.
 *
 * Snapshots are the source of truth. Search foods carry a foodId, but AI
 * estimates and quick adds have no database food at all, and a database
 * food may be corrected later — so items are validated for sanity and the
 * totals are recomputed HERE from the snapshots. Client-sent totals are
 * ignored entirely. No silent scaling anywhere: logging writes the saved
 * amounts times the multiplier the client picked, nothing else.
 */

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const SLOT_RE = /^(breakfast|lunch|dinner|snack)-[1-9]\d*$/;
const MACRO_CAPS = { calories: 5000, protein: 1000, carbs: 1000, fat: 1000, fiber: 1000, sugar: 1000, sodium: 50000 };
const MAX_ITEMS = 30;

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
const bad = (m) => fail(400, m);
const round1 = (n) => Math.round(n * 10) / 10;

function validName(value) {
  const name = String(value || '').trim();
  if (!name) throw bad('Give your recipe a name.');
  if (name.length > 80) throw bad('That name is a little long — 80 characters or fewer.');
  return name;
}

function validMealType(value) {
  if (!MEAL_TYPES.includes(value)) throw bad('mealType must be breakfast, lunch, dinner or snack');
  return value;
}

/** One snapshot + amount, sane or a plain 400 — never dropped, never zeroed. */
function validItem(raw = {}, index) {
  const label = `Item ${index + 1}`;
  const source = raw.foodItem || raw;
  // The snapshot normaliser DROPS unparseable numbers; a calories of "lots"
  // must be a 400 here, never a quietly stored 0.
  for (const key of [...Object.keys(MACRO_CAPS), 'servingSize']) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== ''
        && !Number.isFinite(Number(source[key]))) {
      throw bad(`${label} has an impossible ${key} value.`);
    }
  }
  const foodItem = normalizeFoodSnapshot(source);
  foodItem.name = String(foodItem.name || '').trim();
  if (!foodItem.name) throw bad(`${label} needs a food name.`);
  if (foodItem.name.length > 160) foodItem.name = foodItem.name.slice(0, 160);
  for (const key of ['foodId', 'gsId', 'brand', 'source', 'servingUnit', 'servingNote']) {
    if (foodItem[key] !== undefined) foodItem[key] = String(foodItem[key]).slice(0, 160);
  }
  foodItem.servingUnit = foodItem.servingUnit || 'serving';
  if (!(Number(foodItem.servingSize) > 0) || Number(foodItem.servingSize) > 10000) {
    throw bad(`${label} (${foodItem.name}) needs a serving size greater than zero.`);
  }
  for (const [key, cap] of Object.entries(MACRO_CAPS)) {
    const value = foodItem[key] === undefined ? 0 : Number(foodItem[key]);
    if (!Number.isFinite(value) || value < 0 || value > cap) {
      throw bad(`${label} (${foodItem.name}) has an impossible ${key} value.`);
    }
    foodItem[key] = value;
  }
  const quantity = Number(raw.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
    throw bad(`${label} (${foodItem.name}) needs an amount greater than zero.`);
  }
  if (quantity / foodItem.servingSize > 100) {
    throw bad(`${label} (${foodItem.name}) is over 100 servings — check the amount.`);
  }
  // 3 whole eggs that arrived as 3 "g" are a count (utils/countUnits).
  return { foodItem: fixSnapshotUnit(foodItem, quantity), quantity };
}

function validItems(raw) {
  if (!Array.isArray(raw) || raw.length === 0) throw bad('Add at least one food first.');
  if (raw.length > MAX_ITEMS) throw bad(`A meal can hold up to ${MAX_ITEMS} foods.`);
  return raw.map(validItem);
}

/** Macros of one item at its amount — the same quantity/servingSize math the day ledger uses. */
function itemMacros({ foodItem, quantity }) {
  const factor = foodItem.servingSize > 0 ? quantity / foodItem.servingSize : 0;
  return Object.fromEntries(Object.keys(MACRO_CAPS)
    .map((key) => [key, round1((Number(foodItem[key]) || 0) * factor)]));
}

function totalsOf(items) {
  const totals = Object.fromEntries(Object.keys(MACRO_CAPS).map((key) => [key, 0]));
  for (const item of items) {
    const macros = itemMacros(item);
    for (const key of Object.keys(totals)) totals[key] += macros[key];
  }
  for (const key of Object.keys(totals)) totals[key] = round1(totals[key]);
  return totals;
}

function serialize(recipe) {
  const items = (recipe.items || []).map((item) => ({
    foodItem: item.foodItem?.toObject ? item.foodItem.toObject() : item.foodItem,
    quantity: item.quantity,
    macros: itemMacros(item),
  }));
  return {
    id: String(recipe._id),
    name: recipe.name,
    mealType: recipe.mealType,
    photoUrl: recipe.photoFileId ? `/my-recipes/${recipe._id}/photo?v=${recipe.photoFileId}` : null,
    items,
    totals: totalsOf(items),
    timesLogged: recipe.timesLogged || 0,
    lastLoggedAt: recipe.lastLoggedAt || null,
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
  };
}

function ownerQuery(id, userId, tenantId) {
  if (!mongoose.isValidObjectId(id)) throw fail(404, 'Recipe not found');
  return { _id: id, userId, tenantId };
}

async function ownRecipe(id, userId, tenantId) {
  const recipe = await MyRecipe.findOne(ownerQuery(id, userId, tenantId));
  if (!recipe) throw fail(404, 'Recipe not found');
  return recipe;
}

// ── Required private photo ──────────────────────────────────────────────────

/** A new personal recipe must have a real photo (Jake 2026-12-10). Format
 *  is decided by magic bytes via the MCP photo validator, never the
 *  declared type; the client resizes on the phone before sending. */
function validPhoto(value) {
  if (!value || typeof value !== 'string') throw bad('Add a photo of your recipe first.');
  const payload = value.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) throw bad('That photo did not come through — pick it again.');
  const buf = Buffer.from(payload, 'base64');
  if (!buf.length) throw bad('Add a photo of your recipe first.');
  if (buf.length > MAX_BASE64_PHOTO_BYTES) throw bad('That photo is too large — pick a smaller one.');
  let info;
  try { info = inspectImage(buf); }
  catch (_) { throw bad('That file is not a photo we can use — pick a JPEG, PNG or WebP.'); }
  return { buf, ...info };
}
const bucket = () => new GridFSBucket(mongoose.connection.db);
const deletePhotoQuietly = (id) => (id ? bucket().delete(new mongoose.Types.ObjectId(id)).catch(() => {}) : Promise.resolve());
async function storePhoto(userId, tenantId, photo) {
  return new Promise((resolve, reject) => {
    const stream = bucket().openUploadStream(`my-recipe-${userId}-${Date.now()}.${photo.extension}`, {
      contentType: photo.contentType,
      metadata: { kind: 'my_recipe_photo', userId, tenantId },
    });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(photo.buf);
  });
}

/** Owner-only: another client (or the coach) gets the same 404 as no recipe. */
async function getRecipePhoto(id, userId, tenantId) {
  const recipe = await ownRecipe(id, userId, tenantId);
  if (!recipe.photoFileId) throw fail(404, 'Photo not found');
  return { fileId: recipe.photoFileId, contentType: recipe.photoContentType || 'image/jpeg' };
}

// ── CRUD ────────────────────────────────────────────────────────────────────

async function createRecipe(userId, tenantId, body = {}) {
  const items = validItems(body.items);
  const name = validName(body.name);
  const mealType = validMealType(body.mealType);
  const photo = validPhoto(body.photoBase64); // required, validated before any write
  const photoFileId = await storePhoto(userId, tenantId, photo);
  try {
    const recipe = await MyRecipe.create({
      userId, tenantId, name, mealType, items, totals: totalsOf(items),
      photoFileId, photoContentType: photo.contentType,
    });
    return serialize(recipe);
  } catch (err) { await deletePhotoQuietly(photoFileId); throw err; }
}

/**
 * Save foods already logged (today's breakfast, say) as a recipe. The
 * snapshots come from HER stored meals, not from the request body, and a
 * meal id that is not hers is a 404 — same as one that never existed.
 */
async function createRecipeFromMeals(userId, tenantId, body = {}) {
  const ids = Array.isArray(body.mealIds) ? [...new Set(body.mealIds.map(String))] : [];
  if (!ids.length) throw bad('Pick at least one logged food first.');
  if (ids.length > MAX_ITEMS) throw bad(`A meal can hold up to ${MAX_ITEMS} foods.`);
  if (!ids.every((id) => mongoose.isValidObjectId(id))) throw fail(404, 'Meal not found');
  const meals = await Meal.find({ _id: { $in: ids }, userId, tenantId }).lean();
  if (meals.length !== ids.length) throw fail(404, 'Meal not found');
  const byId = new Map(meals.map((m) => [String(m._id), m]));
  return createRecipe(userId, tenantId, {
    name: body.name,
    mealType: body.mealType || byId.get(ids[0]).type,
    items: ids.map((id) => ({ foodItem: byId.get(id).foodItem, quantity: byId.get(id).quantity })),
    photoBase64: body.photoBase64,
  });
}

async function listRecipes(userId, tenantId) {
  const recipes = await MyRecipe.find({ userId, tenantId })
    .sort({ lastLoggedAt: -1, updatedAt: -1 }).limit(200);
  return recipes.map(serialize);
}

async function getRecipe(id, userId, tenantId) {
  return serialize(await ownRecipe(id, userId, tenantId));
}

async function updateRecipe(id, userId, tenantId, body = {}) {
  const recipe = await ownRecipe(id, userId, tenantId);
  if (body.name !== undefined) recipe.name = validName(body.name);
  if (body.mealType !== undefined) recipe.mealType = validMealType(body.mealType);
  if (body.items !== undefined) {
    recipe.items = validItems(body.items);
    recipe.totals = totalsOf(recipe.items);
  }
  // A replacement photo, validated like the first one; the old file goes
  // only after the new one is stored and saved.
  let oldPhoto = null;
  if (body.photoBase64 !== undefined) {
    const photo = validPhoto(body.photoBase64);
    oldPhoto = recipe.photoFileId;
    recipe.photoFileId = await storePhoto(userId, tenantId, photo);
    recipe.photoContentType = photo.contentType;
  }
  await recipe.save();
  if (oldPhoto) await deletePhotoQuietly(oldPhoto);
  return serialize(recipe);
}

async function deleteRecipe(id, userId, tenantId) {
  const recipe = await MyRecipe.findOneAndDelete(ownerQuery(id, userId, tenantId));
  if (!recipe) throw fail(404, 'Recipe not found');
  await deletePhotoQuietly(recipe.photoFileId);
  return { id: String(recipe._id), deleted: true };
}

// ── Logging ─────────────────────────────────────────────────────────────────

/**
 * Log a whole meal into one slot (or slotless, by meal type — the day
 * ledger maps it, PR #16) and reflow ONCE. Everything is validated before
 * the first write, so a bad item can never leave half a meal logged. The
 * returned day is the server's real ledger after the reflow: the
 * confirmation shows what actually changed, not client arithmetic.
 */
async function logItems(userId, tenantId, body = {}, { myRecipeId = null } = {}) {
  const items = validItems(body.items);
  const date = body.date;
  if (!isRealDateString(date)) throw bad('date must be a real YYYY-MM-DD date');
  const slotId = body.slotId || null;
  if (slotId && !SLOT_RE.test(String(slotId))) throw bad('slotId must look like lunch-1');
  const slotType = slotId ? String(slotId).split('-')[0] : null;
  if (slotType && body.mealType && body.mealType !== slotType) {
    throw bad(`That meal is ${slotType}, not ${body.mealType}.`);
  }
  const type = slotType || validMealType(body.mealType);

  // Lazy, like mealService: the day ledger owns slots and reflow.
  const sazon = require('./sazon/sazonService');
  if (slotId && !(await sazon.slotExistsForDate(userId, tenantId, date, slotId))) {
    throw bad(`Unknown slot ${slotId} for the configured meals`);
  }

  const meals = [];
  for (const item of items) {
    meals.push(await mealService.createMeal(userId, tenantId, {
      type,
      foodItem: item.foodItem,
      quantity: item.quantity,
      timestamp: new Date(),
      sazonDate: date,
      ...(slotId ? { sazonSlotId: slotId } : {}),
      ...(myRecipeId ? { myRecipeId } : {}),
    }));
  }
  await sazon.reflowDay(userId, tenantId, date, slotId).catch(() => {});
  require('./streakService').recordActivity(userId).catch(() => {});
  const day = await sazon.getToday(userId, tenantId, date).catch(() => null);
  return { meals, totals: totalsOf(items), date, slotId, mealType: type, day };
}

/**
 * Log a saved recipe: the saved amounts times the multiplier she picked
 * (½, 1, 1½, 2…), labelled as exactly that. Her macros are never quietly
 * re-portioned to the slot budget — Diana's recipes scale, hers are hers.
 */
async function logRecipe(id, userId, tenantId, body = {}) {
  const recipe = await ownRecipe(id, userId, tenantId);
  const multiplier = body.multiplier === undefined ? 1 : Number(body.multiplier);
  if (!Number.isFinite(multiplier) || multiplier < 0.25 || multiplier > 4) {
    throw bad('Servings must be between ¼ and 4.');
  }
  const result = await logItems(userId, tenantId, {
    date: body.date,
    slotId: body.slotId || null,
    // A named slot decides the type (her breakfast bowl can be lunch);
    // slotless, the recipe's own meal type is the default.
    mealType: body.mealType || (body.slotId ? undefined : recipe.mealType),
    items: recipe.items.map((item) => ({
      foodItem: item.foodItem.toObject ? item.foodItem.toObject() : item.foodItem,
      quantity: Math.round(item.quantity * multiplier * 1000) / 1000,
    })),
  }, { myRecipeId: recipe._id });
  recipe.timesLogged = (recipe.timesLogged || 0) + 1;
  recipe.lastLoggedAt = new Date();
  await recipe.save();
  return { ...result, multiplier, recipe: serialize(recipe) };
}

// ── Recent foods ────────────────────────────────────────────────────────────

/**
 * Her recent foods at the amount she last logged them — the fastest path in
 * the logger. AI estimates and quick adds mint a fresh id every time, so
 * those dedupe by name; database foods dedupe by food id.
 */
async function recentFoods(userId, tenantId, limitInput) {
  const limit = Math.min(24, Math.max(1, Number(limitInput) || 12));
  const meals = await Meal.find({ userId, tenantId }).sort({ timestamp: -1 }).limit(200).lean();
  const byKey = new Map();
  for (const meal of meals) {
    const food = meal.foodItem || {};
    if (!food.name || !(Number(food.servingSize) > 0) || !(Number(meal.quantity) > 0)) continue;
    const id = String(food.foodId || food.gsId || '');
    const key = id && !/^(ai-log|quick-add)-/.test(id)
      ? `id:${id}`
      : `name:${String(food.name).trim().toLowerCase()}|${String(food.brand || '').trim().toLowerCase()}`;
    const seen = byKey.get(key);
    if (seen) { seen.timesLogged += 1; continue; }
    byKey.set(key, {
      foodItem: food,
      quantity: meal.quantity,
      macros: itemMacros({ foodItem: food, quantity: meal.quantity }),
      mealType: meal.type,
      lastLoggedAt: meal.timestamp,
      timesLogged: 1,
    });
  }
  return [...byKey.values()].slice(0, limit);
}

module.exports = {
  createRecipe, createRecipeFromMeals, listRecipes, getRecipe, updateRecipe,
  deleteRecipe, logItems, logRecipe, recentFoods, getRecipePhoto,
  _internals: { validItems, totalsOf, itemMacros },
};
