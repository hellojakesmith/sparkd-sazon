/**
 * Coach menu + recipe operations for the MCP server.
 *
 * Thin adapter over services/sazon/sazonService — the same validation,
 * food resolution, server-computed macros and scaling engine the coach
 * panel and client app use. Nothing here re-implements recipe math, and no
 * input accepts hand-typed macros, status or photo URLs (the zod schemas in
 * server.js are strict, and the service would drop those fields anyway).
 *
 * Menu model: a recipe is ON the menu when status='published'. Removing it
 * (unpublish) never deletes the recipe and never rewrites day-plan
 * snapshots clients already chose. There is deliberately no delete tool.
 */
const CoachRecipe = require('../models/CoachRecipe');
const GetSparkdFood = require('../models/GetSparkdFood');
const sazon = require('../services/sazon/sazonService');
const ingredientsSvc = require('../services/sazon/ingredients');
const { SCALE_MIN, SCALE_MAX } = require('../services/sazon/config');
const { ToolError, notFound, invalid, toToolError, errorPayload } = require('./errors');

const TABS = {
  breakfasts: { label: 'Breakfasts', categories: ['breakfast'] },
  lunch_dinners: { label: 'Lunch / Dinners', categories: ['lunch', 'dinner'] },
  snacks: { label: 'Snacks', categories: ['snack'] },
};
const tabForCategory = (c) =>
  Object.entries(TABS).find(([, t]) => t.categories.includes(c))?.[0] || null;

// Same order the client menu serves (sazonService.getMenu): Diana's
// sortOrder first, never-ordered recipes alphabetical after.
const menuOrder = (a, b) =>
  (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || a.name.localeCompare(b.name);

/** Serialized recipe + MCP-only fields the app serializer does not carry. */
async function present(raw) {
  const out = await sazon.serializeCoachRecipe(raw);
  return {
    ...out,
    externalId: raw.externalId || null,
    sortOrder: raw.sortOrder ?? null,
    tab: tabForCategory(raw.category),
    onMenu: raw.status === 'published',
    hasPhoto: Boolean(raw.photoFileId),
  };
}

/** Compact menu row: what Diana needs to talk about the menu, not the recipe. */
async function menuRow(raw, position) {
  try {
    const full = await present(raw);
    return {
      position: position ?? null,
      id: full.id,
      externalId: full.externalId,
      name: full.name,
      category: full.category,
      status: full.status,
      sortOrder: full.sortOrder,
      hasPhoto: full.hasPhoto,
      baseMacros: full.macros,
      ingredientCount: full.ingredients.length,
      updatedAt: full.updatedAt,
    };
  } catch (err) {
    // One broken recipe (e.g. its food was removed) must not hide the menu.
    return {
      position: position ?? null,
      id: String(raw._id),
      externalId: raw.externalId || null,
      name: raw.name,
      category: raw.category,
      status: raw.status,
      sortOrder: raw.sortOrder ?? null,
      hasPhoto: Boolean(raw.photoFileId),
      error: `Cannot compute macros: ${err.message}`,
    };
  }
}

async function getMenu({ tab } = {}) {
  const keys = tab ? [tab] : Object.keys(TABS);
  const tabs = {};
  for (const key of keys) {
    const recipes = await CoachRecipe.find(sazon.inCategories(TABS[key].categories)).lean();
    const published = recipes.filter((r) => r.status === 'published').sort(menuOrder);
    const drafts = recipes.filter((r) => r.status !== 'published')
      .sort((a, b) => a.name.localeCompare(b.name));
    tabs[key] = {
      label: TABS[key].label,
      categories: TABS[key].categories,
      onMenu: await Promise.all(published.map((r, i) => menuRow(r, i + 1))),
      draftsOffMenu: await Promise.all(drafts.map((r) => menuRow(r, null))),
    };
  }
  return {
    tabs,
    note: 'onMenu is exactly what clients see, in client order. Base macros are Diana\'s unscaled recipe; each client\'s portions are scaled to their own meal budget. Drafts are invisible to clients.',
  };
}

async function searchFoods({ query, limit = 25 } = {}) {
  const foods = await sazon.searchCoachFoods(query || '');
  return { foods: foods.slice(0, limit), count: Math.min(foods.length, limit), truncated: foods.length > limit };
}

async function getFood({ foodId }) {
  const f = await GetSparkdFood.findOne({ gsId: foodId }).lean();
  if (!f) throw notFound('Food', foodId);
  return {
    foodId: f.gsId, name: f.name, brand: f.brand || '', aliases: f.aliases || [],
    calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat,
    fiber: f.fiber || 0, servingSize: f.servingSize, servingUnit: f.servingUnit,
    servingNote: f.servingNote || '', isActive: f.isActive !== false,
    note: 'Macros are per servingSize in servingUnit. Recipe ingredient amounts use this unit.',
  };
}

/**
 * Ingredient check with errors that name the ingredient, before the service
 * re-checks everything itself. Also stricter than the panel in one way:
 * inactive foods cannot enter a recipe through MCP.
 */
async function assertIngredients(ingredients) {
  const foods = await GetSparkdFood.find({ gsId: { $in: ingredients.map((i) => i.foodId) } }).lean();
  const byId = new Map(foods.map((f) => [f.gsId, f]));
  ingredients.forEach((ing, index) => {
    const food = byId.get(ing.foodId);
    if (!food) {
      throw invalid(
        `ingredients[${index}].foodId "${ing.foodId}" is not in the food database. Use search_foods and pick a real foodId — do not invent one.`,
        { field: `ingredients[${index}].foodId`, foodId: ing.foodId }
      );
    }
    if (food.isActive === false) {
      throw invalid(
        `ingredients[${index}] "${food.name}" (${ing.foodId}) is inactive in the food database and cannot be used.`,
        { field: `ingredients[${index}].foodId`, foodId: ing.foodId }
      );
    }
  });
  return byId;
}

function recipeWarnings(recipe) {
  const warnings = [];
  const tags = new Set(recipe.ingredients.map((i) => i.tag));
  for (const tag of ['protein', 'carb', 'fat']) {
    if (!tags.has(tag)) {
      warnings.push(`No ${tag}-tagged ingredient: scaling cannot adjust ${tag === 'carb' ? 'carbs' : tag} independently for a client's budget.`);
    }
  }
  const seen = new Set();
  for (const ing of recipe.ingredients) {
    if (seen.has(ing.foodId)) warnings.push(`Food ${ing.foodId} appears more than once — usually one combined amount is clearer.`);
    seen.add(ing.foodId);
  }
  if (!recipe.instructions?.length) warnings.push('No instructions yet.');
  return warnings;
}

const EXAMPLE_TARGETS = { calories: 1800, protein: 150, carbs: 170, fat: 58 };
const EXAMPLE_COUNTS = { breakfast: 1, lunch: 1, dinner: 1, snack: 2 };

/**
 * Full validation without writing: service body validation + food resolution
 * + a real scaling preview, plus server-computed base macros.
 */
async function validateRecipe({ recipe, targets, mealCounts }) {
  await assertIngredients(recipe.ingredients);
  let preview;
  try {
    preview = await sazon.previewRecipe({
      recipe,
      targets: targets || EXAMPLE_TARGETS,
      mealCounts: mealCounts || EXAMPLE_COUNTS,
      slotType: recipe.category,
    });
  } catch (err) {
    throw toToolError(err) || err;
  }
  // Base macros via the app serializer on the (already validated) input.
  const base = await sazon.serializeCoachRecipe({ ...recipe, status: 'draft', ingredients: recipe.ingredients });
  const { id, photoUrl, createdAt, updatedAt, status, ...clean } = base;
  return {
    valid: true,
    recipe: clean,
    baseMacros: base.macros,
    warnings: [...recipeWarnings(recipe),
      ...(await ingredientsSvc.validateCompleteness(recipe.ingredients.map((i) => i.foodId)))
        .ingredients.flatMap((i) => i.issues.map((x) => `${i.name || i.foodId}: ${x}`))],
    scalingPreview: {
      forTargets: targets || EXAMPLE_TARGETS,
      forMealCounts: mealCounts || EXAMPLE_COUNTS,
      slotType: recipe.category,
      budget: preview.budget,
      scaledMacros: preview.scaled.macros,
      fit: preview.scaled.fit,
      scaledIngredients: preview.scaled.ingredients,
    },
    bounds: `Scalable ingredients move between ${SCALE_MIN}x and ${SCALE_MAX}x Diana's base amount; fixed ingredients never move.`,
  };
}

async function rawById(id) {
  let raw;
  try {
    raw = await sazon.getCoachRecipe(id);
  } catch (err) {
    throw toToolError(err) || err;
  }
  return raw;
}

async function getRecipe({ recipeId }) {
  return present(await rawById(recipeId));
}

async function listRecipes({ status, category, query, limit = 100 } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (query) filter.name = new RegExp(String(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const total = await CoachRecipe.countDocuments(filter);
  const recipes = (await CoachRecipe.find(filter).lean()).sort(menuOrder).slice(0, limit);
  return {
    recipes: await Promise.all(recipes.map((r) => menuRow(r, null))),
    total,
    truncated: total > recipes.length,
  };
}

/**
 * Create a draft (never published). With an externalId this is idempotent:
 * a rerun returns the existing recipe unchanged instead of duplicating or
 * overwriting it — use update_recipe to change content on purpose.
 */
async function createRecipeDraft(coachId, { recipe, externalId }) {
  if (externalId) {
    const existing = await CoachRecipe.findOne({ coachId, externalId }).lean();
    if (existing) return { created: false, existing: true, recipe: await present(existing) };
  }
  await assertIngredients(recipe.ingredients);
  let created;
  try {
    created = await sazon.createCoachRecipe(coachId, { ...recipe, status: 'draft' });
  } catch (err) {
    throw toToolError(err) || err;
  }
  if (externalId) {
    try {
      await CoachRecipe.updateOne({ _id: created.id }, { $set: { externalId } });
    } catch (err) {
      if (err.code === 11000) {
        // Lost an import race: drop the copy we just made, keep the winner.
        await CoachRecipe.deleteOne({ _id: created.id });
        const existing = await CoachRecipe.findOne({ coachId, externalId }).lean();
        return { created: false, existing: true, recipe: await present(existing) };
      }
      throw err;
    }
  }
  return {
    created: true,
    recipe: await present(await CoachRecipe.findById(created.id).lean()),
    warnings: recipeWarnings(recipe),
    note: 'Draft — clients cannot see it. Add a photo in the coach control panel if wanted, then publish_recipe.',
  };
}

async function updateRecipe({ recipeId, patch }) {
  const before = await rawById(recipeId);
  if (patch.ingredients) await assertIngredients(patch.ingredients);
  try {
    await sazon.updateCoachRecipe(recipeId, patch); // status/externalId are not in the schema
  } catch (err) {
    throw toToolError(err) || err;
  }
  const after = await CoachRecipe.findById(recipeId).lean();
  return {
    recipe: await present(after),
    warnings: recipeWarnings(after),
    note: before.status === 'published'
      ? 'This recipe is ON the menu, so the edit is live for clients choosing it from now on. Days clients already planned keep their snapshot.'
      : 'Draft updated; clients still cannot see it.',
  };
}

async function previewScaling({ recipeId, recipe, targets, mealCounts, slotType }) {
  if (!recipeId && !recipe) throw invalid('Give either recipeId (an existing recipe) or recipe (inline, unsaved).', { field: 'recipeId' });
  if (recipeId && recipe) throw invalid('Give recipeId or recipe, not both.', { field: 'recipe' });
  if (recipe) await assertIngredients(recipe.ingredients);
  const category = recipe ? recipe.category : (await rawById(recipeId)).category;
  try {
    const out = await sazon.previewRecipe({
      recipeId, recipe,
      targets: targets || EXAMPLE_TARGETS,
      mealCounts: mealCounts || EXAMPLE_COUNTS,
      slotType: slotType || category,
    });
    return {
      forTargets: targets || EXAMPLE_TARGETS,
      forMealCounts: mealCounts || EXAMPLE_COUNTS,
      slotType: slotType || category,
      ...out,
      note: 'Representative slot budget for those targets. A real client\'s budget also depends on what else they ate that day.',
    };
  } catch (err) {
    throw toToolError(err) || err;
  }
}

async function setPublished(raw, published) {
  if (published) {
    // Re-validate at the gate: foods may have been removed/deactivated
    // since the draft was written.
    await assertIngredients(raw.ingredients);
    try {
      await sazon.previewRecipe({
        recipeId: String(raw._id), targets: EXAMPLE_TARGETS,
        mealCounts: EXAMPLE_COUNTS, slotType: raw.category,
      });
    } catch (err) {
      throw toToolError(err) || err;
    }
  }
  await CoachRecipe.updateOne({ _id: raw._id }, { $set: { status: published ? 'published' : 'draft' } });
  return CoachRecipe.findById(raw._id).lean();
}

async function publishRecipe({ recipeId }) {
  const raw = await rawById(recipeId);
  const after = await setPublished(raw, true);
  return {
    recipe: await present(after),
    wasAlreadyOnMenu: raw.status === 'published',
    note: `On the ${TABS[tabForCategory(after.category)].label} menu now${after.photoFileId ? '' : ' (no photo yet — upload one in the coach control panel)'}.`,
  };
}

async function unpublishRecipe({ recipeId }) {
  const raw = await rawById(recipeId);
  const after = await setPublished(raw, false);
  return {
    recipe: await present(after),
    wasOnMenu: raw.status === 'published',
    note: 'Off the menu. The recipe is kept as a draft and days clients already planned keep their snapshot — nothing was deleted.',
  };
}

/**
 * Reorder one client tab. Listed recipes go first in the given order; any
 * published recipe in the tab that was not listed keeps its relative order
 * after them. Drafts cannot be ordered (publish first).
 */
async function reorderMenu({ tab, recipeIds }) {
  if (new Set(recipeIds).size !== recipeIds.length) {
    throw invalid('recipeIds contains a duplicate.', { field: 'recipeIds' });
  }
  const published = (await CoachRecipe.find({
    status: 'published', ...sazon.inCategories(TABS[tab].categories),
  }).lean()).sort(menuOrder);
  const byId = new Map(published.map((r) => [String(r._id), r]));
  for (const [index, id] of recipeIds.entries()) {
    if (!byId.has(String(id))) {
      const raw = await CoachRecipe.findById(id).lean().catch(() => null);
      throw invalid(
        raw
          ? `recipeIds[${index}] "${raw.name}" is ${raw.status === 'published' ? `in the ${TABS[tabForCategory(raw.category)].label} tab` : 'a draft'}, not on the ${TABS[tab].label} menu.`
          : `recipeIds[${index}] ${id} is not a recipe.`,
        { field: `recipeIds[${index}]`, recipeId: String(id) }
      );
    }
  }
  const listed = recipeIds.map((id) => byId.get(String(id)));
  const rest = published.filter((r) => !recipeIds.map(String).includes(String(r._id)));
  const ordered = [...listed, ...rest];
  await CoachRecipe.bulkWrite(ordered.map((r, i) => ({
    updateOne: { filter: { _id: r._id }, update: { $set: { sortOrder: (i + 1) * 10 } } },
  })));
  return getMenu({ tab });
}

/**
 * Bulk menu change with a preview. dryRun (the default) reports exactly
 * what would go on/off the menu and any problem, writing nothing.
 */
async function updateMenu({ publishRecipeIds = [], unpublishRecipeIds = [], dryRun = true }) {
  if (!publishRecipeIds.length && !unpublishRecipeIds.length) {
    throw invalid('Give at least one of publishRecipeIds or unpublishRecipeIds.', { field: 'publishRecipeIds' });
  }
  const overlap = publishRecipeIds.filter((id) => unpublishRecipeIds.map(String).includes(String(id)));
  if (overlap.length) throw invalid(`Recipe ${overlap[0]} is in both lists.`, { field: 'unpublishRecipeIds' });

  const plan = [];
  for (const [ids, action] of [[publishRecipeIds, 'publish'], [unpublishRecipeIds, 'unpublish']]) {
    for (const id of ids) {
      try {
        const raw = await rawById(id);
        if (action === 'publish') await assertIngredients(raw.ingredients);
        plan.push({
          action, recipeId: String(raw._id), name: raw.name, category: raw.category,
          tab: tabForCategory(raw.category),
          change: (action === 'publish') === (raw.status === 'published') ? 'no change (already there)' : action === 'publish' ? 'goes on the menu' : 'comes off the menu (kept as draft)',
          raw,
        });
      } catch (err) {
        const toolErr = toToolError(err);
        if (!toolErr) throw err;
        plan.push({ action, recipeId: String(id), ...errorPayload(toolErr) });
      }
    }
  }
  const errors = plan.filter((p) => p.error);
  const view = plan.map(({ raw, ...p }) => p);
  if (dryRun) {
    return { dryRun: true, applied: false, changes: view, errorCount: errors.length,
      note: 'Nothing was written. Call again with dryRun=false to apply.' };
  }
  if (errors.length) {
    return { dryRun: false, applied: false, changes: view, errorCount: errors.length,
      note: 'Nothing was applied because at least one recipe has a problem — fix it and rerun, so the menu never half-changes.' };
  }
  for (const p of plan) await setPublished(p.raw, p.action === 'publish');
  return { dryRun: false, applied: true, changes: view, errorCount: 0, menu: (await getMenu({})).tabs };
}

/**
 * Bulk import, draft-first and idempotent by externalId. Per-item results:
 * one bad recipe never blocks the rest, and a rerun creates no duplicates.
 * dryRun validates everything and writes nothing.
 */
async function importRecipes(coachId, { recipes, dryRun = false }) {
  const results = [];
  for (const [index, item] of recipes.entries()) {
    try {
      if (dryRun) {
        const existing = await CoachRecipe.findOne({ coachId, externalId: item.externalId }).lean();
        if (existing) {
          results.push({ index, externalId: item.externalId, status: 'existing', recipeId: String(existing._id), name: existing.name });
        } else {
          const v = await validateRecipe({ recipe: item.recipe });
          results.push({ index, externalId: item.externalId, status: 'would_create_draft', name: item.recipe.name, baseMacros: v.baseMacros, warnings: v.warnings });
        }
      } else {
        const out = await createRecipeDraft(coachId, item);
        results.push({
          index, externalId: item.externalId,
          status: out.created ? 'created_draft' : 'existing',
          recipeId: out.recipe.id, name: out.recipe.name,
          recipeStatus: out.recipe.status, baseMacros: out.recipe.macros,
          ...(out.warnings ? { warnings: out.warnings } : {}),
        });
      }
    } catch (err) {
      const toolErr = toToolError(err);
      if (!toolErr) throw err;
      results.push({ index, externalId: item.externalId, status: 'error', ...errorPayload(toolErr) });
    }
  }
  const count = (s) => results.filter((r) => r.status === s).length;
  return {
    dryRun,
    summary: {
      total: results.length,
      createdDrafts: count('created_draft'),
      wouldCreateDrafts: count('would_create_draft'),
      existing: count('existing'),
      errors: count('error'),
    },
    results,
    note: dryRun
      ? 'Nothing was written.'
      : 'Everything imported is a DRAFT, invisible to clients. Review, then publish with update_menu (preview first) or publish_recipe.',
  };
}

module.exports = {
  TABS, tabForCategory, menuOrder, EXAMPLE_TARGETS, EXAMPLE_COUNTS,
  getMenu, searchFoods, getFood, validateRecipe, getRecipe, listRecipes,
  createRecipeDraft, updateRecipe, previewScaling, publishRecipe,
  unpublishRecipe, reorderMenu, updateMenu, importRecipes,
};
