/**
 * Spark'd Sazon coach MCP server (official @modelcontextprotocol/sdk).
 *
 * Diana's Claude uses this to (1) run the menus — see them, add/update
 * recipes, put dishes on or take them off, reorder — and (2) read what her
 * clients are doing. Menu writes go through the app's own service layer;
 * client tools are read-only. One server instance is built per authenticated
 * coach (per HTTP request in stateless mode, once for stdio), so a tool can
 * never act for anyone but the token's coach.
 */
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const recipes = require('./recipes');
const insights = require('./insights');
const ingredientsSvc = require('../services/sazon/ingredients');
const coupons = require('../services/couponService');
const { toToolError, errorPayload, ToolError } = require('./errors');
const { audit } = require('./audit');

const GUIDE = `# Spark'd Sazon coach guide

Diana is the coach. Clients enter their own daily macro targets and how many
breakfasts / lunches / dinners / snacks they eat, then pick recipes from
three tabs: **Breakfasts**, **Lunch / Dinners** (lunch + dinner recipes
together), **Snacks**. The app scales the chosen recipe to that meal's share
of the client's day and redistributes the rest across the meals left. Food
logged off-menu deducts from the same day.

## Menus
- A recipe is ON the menu when published; drafts are invisible to clients.
- get_menu shows each tab in exact client order, drafts separated.
- Removing a dish = unpublish_recipe / update_menu. It never deletes the
  recipe and never changes days clients already planned. There is no delete.
- reorder_menu sets client order for a tab. The best-fit badge clients see
  is computed per client from scaling fit, independent of menu order.
- Bulk changes: update_menu previews by default (dryRun=true) — show Diana
  the preview, then apply with dryRun=false only when she agrees.

## Recipes
- Categories: breakfast, lunch, dinner, snack. A Lunch & Dinner dish sets
  eligibleCategories ["lunch","dinner"] and can fill either slot, scaled to it.
- Ingredients have a canonical catalog (aisle, raw/cooked, default role,
  per-ingredient conversions, retail packages, purchase form): check
  search_ingredients / validate_ingredient_completeness before publishing.
  No known package = grams-only groceries, flagged — never invent a pack.
  Alcohol ingredients are always fixed.
- Ingredients must be real foods from search_foods (foodId), an amount in
  that food's servingUnit, and a tag: protein / carb / fat (the ingredient
  the scaler may move to hit that macro) or fixed (never moves — salsa,
  spices, a tortilla). Tag the main protein, main carb and main fat so
  scaling can hit all three macros.
- Macros are always computed by the server from the food database. Never
  send totals; the schemas reject them.
- Scalable ingredients move 0.25x-3x Diana's base amount.
- Workflow: search_foods -> validate_recipe -> create_recipe_draft (or
  import_recipes for a batch, draft-first, idempotent by externalId) ->
  Diana reviews / adds photos in the coach control panel -> publish.
- Photos cannot be uploaded here; the control panel does that.

## Clients (read-only)
- Summaries first (get_user_overview, list_clients), then one client
  (get_client_summary / get_client_days / get_client_progress).
- Targets are not snapshotted per day: adherence is against CURRENT targets.
- No event log exists: menu views, clicks, swaps and fit-at-pick are not
  tracked, and tools say so instead of estimating.
- Planner/grocery usage is current state only (one planner per client,
  no history). Insights read meals and setup only; optional macro-calculator body stats may be stored on a profile but are never read here.
- clients_needing_attention is plain record checks with evidence, not a
  health judgement. Present it that way.
- Client data is Diana's business data: do not repeat it anywhere else.

## Example flow — "add three dinners"
1. get_menu (lunch_dinners) to see what is already on.
2. search_foods for every ingredient; never invent a foodId.
3. import_recipes with dryRun=true, show Diana macros and warnings.
4. import_recipes for real (drafts), then update_menu preview, then apply
   when she says go. Mention photos still need the control panel.`;

const SCHEMA_DOC = {
  categories: ['breakfast', 'lunch', 'dinner', 'snack'],
  clientTabs: { breakfasts: ['breakfast'], lunch_dinners: ['lunch', 'dinner'], snacks: ['snack'] },
  ingredientTags: {
    protein: 'scaler moves this to hit the protein budget',
    carb: 'scaler moves this to hit the carb budget',
    fat: 'scaler moves this to hit the fat budget',
    fixed: 'never moves',
  },
  recipe: {
    name: 'string, required',
    description: 'string, optional',
    category: 'breakfast | lunch | dinner | snack',
    prepTimeMinutes: 'integer 0-1440, optional',
    cookTimeMinutes: 'integer 0-1440, optional',
    instructions: 'string[], optional',
    ingredients: [{ foodId: 'from search_foods', amount: 'positive, in the food servingUnit', tag: 'protein|carb|fat|fixed' }],
    notAccepted: ['macros/totals (server-computed)', 'status (draft-first, publish separately)', 'photo URLs (control panel upload)'],
  },
  ranges: `Insight ranges are YYYY-MM-DD, max ${insights.MAX_RANGE_DAYS} days; defaults are stated per tool.`,
};

const category = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
const tab = z.enum(['breakfasts', 'lunch_dinners', 'snacks']);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const range = {
  startDate: dateStr.optional().describe('YYYY-MM-DD, inclusive'),
  endDate: dateStr.optional().describe('YYYY-MM-DD, inclusive (default today UTC)'),
};
const externalId = z.string().trim().min(1).max(120)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, 'letters, numbers, . _ : -')
  .describe('Stable ID from Diana\'s source list, e.g. "diana-2026:salmon-bowl". Makes imports idempotent.');

const ingredient = z.strictObject({
  foodId: z.string().min(1).describe('Real foodId from search_foods'),
  amount: z.number().positive().max(10000).describe('Base amount in the food\'s servingUnit'),
  tag: z.enum(['protein', 'carb', 'fat', 'fixed']),
});
const recipeFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  category,
  eligibleCategories: z.array(category).min(1).max(4).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  alcohol: z.boolean().optional(),
  prepTimeMinutes: z.number().int().min(0).max(1440).optional(),
  cookTimeMinutes: z.number().int().min(0).max(1440).optional(),
  instructions: z.array(z.string().max(1000)).max(50).optional(),
  ingredients: z.array(ingredient).min(1).max(50),
};
const recipeSchema = z.strictObject(recipeFields)
  .describe('No macros, status or photo fields — macros are server-computed, recipes start as drafts, photos go through the control panel.');
const patchSchema = z.strictObject({
  name: recipeFields.name.optional(),
  description: recipeFields.description,
  category: category.optional(),
  eligibleCategories: recipeFields.eligibleCategories,
  tags: recipeFields.tags,
  alcohol: recipeFields.alcohol,
  prepTimeMinutes: recipeFields.prepTimeMinutes,
  cookTimeMinutes: recipeFields.cookTimeMinutes,
  instructions: recipeFields.instructions,
  ingredients: recipeFields.ingredients.optional(),
}).describe('Only the fields to change. Status changes use publish/unpublish.');
const targets = z.strictObject({
  calories: z.number().positive(), protein: z.number().positive(),
  carbs: z.number().positive(), fat: z.number().positive(),
});
const mealCounts = z.strictObject({
  breakfast: z.number().int().min(0).max(4), lunch: z.number().int().min(0).max(4),
  dinner: z.number().int().min(0).max(4), snack: z.number().int().min(0).max(4),
});
const id = (what) => z.string().min(1).describe(what);

function createMcpServer(auth, { transport = 'http' } = {}) {
  const server = new McpServer(
    { name: 'sparkd-sazon-coach', version: '1.0.0' },
    {
      instructions:
        'Spark\'d Sazon coach tools for Diana: run the client menus (Breakfasts, Lunch / Dinners, Snacks) '
        + 'and read what her clients are doing. Start menu work with get_menu. Recipes are draft-first: '
        + 'search_foods for real foodIds, validate, create/import drafts, preview bulk menu changes with '
        + 'update_menu dryRun, publish only when Diana agrees. Removing a dish unpublishes it — nothing is '
        + 'deleted. Client tools are read-only summaries first; adherence is against current targets, and '
        + 'views/clicks/swaps are not tracked, so never estimate them. Full guide: resource sazon://coach/guide.',
    }
  );

  const tool = (name, kind, config, fn) => {
    server.registerTool(name, {
      ...config,
      annotations: {
        readOnlyHint: kind === 'read',
        destructiveHint: false,
        idempotentHint: kind === 'read',
        openWorldHint: false,
        ...(config.annotations || {}),
      },
    }, async (args = {}) => {
      const started = Date.now();
      try {
        const result = await fn(args || {});
        audit({ auth, tool: name, kind, ok: true, durationMs: Date.now() - started, args, transport });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      } catch (err) {
        const toolErr = err instanceof ToolError ? err : toToolError(err);
        audit({
          auth, tool: name, kind, ok: false, errorCode: toolErr?.code || 'internal',
          durationMs: Date.now() - started, args, transport,
        });
        if (!toolErr) console.error(`[mcp] ${name} failed:`, err?.message);
        const payload = toolErr
          ? errorPayload(toolErr)
          : { error: { code: 'internal', message: 'Something went wrong on the Sazon server. Nothing was changed by this call; try again or tell Jake.' } };
        return { isError: true, content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
      }
    });
  };

  // ── Menus & recipes ────────────────────────────────────────────────────────
  tool('get_menu', 'read', {
    title: 'Show the menus',
    description: 'The client menus in exact client order: all three tabs (Breakfasts, Lunch / Dinners, Snacks) or one. Published dishes on the menu, drafts separated. Start any menu change here.',
    inputSchema: { tab: tab.optional() },
  }, (a) => recipes.getMenu(a));

  tool('search_foods', 'read', {
    title: 'Search the food database',
    description: 'Find real foods by name/alias/brand. Ingredient foodIds must come from here — never invent one. Macros are per servingSize in servingUnit.',
    inputSchema: { query: z.string().max(200).optional(), limit: z.number().int().min(1).max(50).optional() },
  }, (a) => recipes.searchFoods(a));

  tool('get_food', 'read', {
    title: 'Get one food',
    description: 'One food database record by foodId, with serving unit and macros.',
    inputSchema: { foodId: id('foodId from search_foods') },
  }, (a) => recipes.getFood(a));

  tool('list_recipes', 'read', {
    title: 'List recipes',
    description: 'Recipes filtered by status/category/name, compact rows with server-computed base macros.',
    inputSchema: {
      status: z.enum(['draft', 'published']).optional(), category: category.optional(),
      query: z.string().max(200).optional(), limit: z.number().int().min(1).max(200).optional(),
    },
  }, (a) => recipes.listRecipes(a));

  tool('get_recipe', 'read', {
    title: 'Get one recipe',
    description: 'Full recipe: ingredients with tags, instructions, server-computed macros, menu status.',
    inputSchema: { recipeId: id('Recipe id from get_menu/list_recipes') },
  }, (a) => recipes.getRecipe(a));

  tool('validate_recipe', 'read', {
    title: 'Validate a recipe',
    description: 'Check an unsaved recipe end to end (real foods, category, tags) and preview how it scales for sample targets. Writes nothing.',
    inputSchema: { recipe: recipeSchema, targets: targets.optional(), mealCounts: mealCounts.optional() },
  }, (a) => recipes.validateRecipe(a));

  tool('create_recipe_draft', 'write', {
    title: 'Create a recipe draft',
    description: 'Create ONE draft, invisible to clients. Optional externalId makes it idempotent (a rerun returns the existing recipe unchanged). Publish separately.',
    inputSchema: { recipe: recipeSchema, externalId: externalId.optional() },
  }, (a) => recipes.createRecipeDraft(auth.coachId, a));

  tool('update_recipe', 'write', {
    title: 'Update a recipe',
    description: 'Edit recipe fields/ingredients. Status is untouched; editing a published recipe is live for future picks, planned days keep their snapshot.',
    inputSchema: { recipeId: id('Recipe id'), patch: patchSchema },
  }, (a) => {
    if (!Object.keys(a.patch || {}).length) {
      throw new ToolError('invalid_input', 'patch is empty — give at least one field to change.', { field: 'patch' });
    }
    return recipes.updateRecipe(a);
  });

  tool('preview_recipe_scaling', 'read', {
    title: 'Preview scaling',
    description: 'How a recipe (existing or inline) scales to a meal budget for given daily targets and meal counts, with fit. Defaults: 1800 kcal / 150P / 170C / 58F, 1/1/1/2 meals.',
    inputSchema: {
      recipeId: id('Existing recipe id').optional(), recipe: recipeSchema.optional(),
      targets: targets.optional(), mealCounts: mealCounts.optional(), slotType: category.optional(),
    },
  }, (a) => recipes.previewScaling(a));

  tool('publish_recipe', 'write', {
    title: 'Put a dish on the menu',
    description: 'Publish one recipe after re-validating its foods. Explicit and separate from creating it.',
    inputSchema: { recipeId: id('Recipe id') },
  }, (a) => recipes.publishRecipe(a));

  tool('unpublish_recipe', 'write', {
    title: 'Take a dish off the menu',
    description: 'Remove one recipe from the client menu. Kept as a draft; planned days keep their snapshot; nothing is deleted.',
    inputSchema: { recipeId: id('Recipe id') },
  }, (a) => recipes.unpublishRecipe(a));

  tool('reorder_menu', 'write', {
    title: 'Reorder a menu tab',
    description: 'Set client order for one tab. Listed published recipes go first in the given order; unlisted ones keep their relative order after. Returns the tab as clients now see it.',
    inputSchema: { tab, recipeIds: z.array(id('Published recipe id in this tab')).min(1).max(200) },
  }, (a) => recipes.reorderMenu(a));

  tool('update_menu', 'write', {
    title: 'Bulk menu update (preview first)',
    description: 'Put several dishes on and/or take several off the menu in one change. dryRun defaults to TRUE: show Diana the preview first, then call with dryRun=false when she agrees. If any recipe has a problem, nothing is applied.',
    inputSchema: {
      publishRecipeIds: z.array(id('Recipe id')).max(100).optional(),
      unpublishRecipeIds: z.array(id('Recipe id')).max(100).optional(),
      dryRun: z.boolean().default(true),
    },
  }, (a) => recipes.updateMenu(a));

  tool('import_recipes', 'write', {
    title: 'Import a batch of recipes',
    description: 'Bulk import as DRAFTS, idempotent by externalId, per-item success/error (one bad recipe never blocks the rest, a rerun creates no duplicates and overwrites nothing). dryRun=true validates and writes nothing.',
    inputSchema: {
      recipes: z.array(z.strictObject({ externalId, recipe: recipeSchema })).min(1).max(50),
      dryRun: z.boolean().default(false),
    },
  }, (a) => recipes.importRecipes(auth.coachId, a));


  tool('search_ingredients', 'read', {
    title: 'Search canonical ingredients and packages',
    description: 'Foods with their catalog metadata: aisle, raw/cooked state, default macro role, culinary conversions, retail packages (verified vs typical US), purchase form, and whether groceries would be grams-only.',
    inputSchema: { query: z.string().max(200).optional() },
  }, async (a) => ({ ingredients: await ingredientsSvc.searchIngredients(a.query || '') }));

  tool('validate_ingredient_completeness', 'read', {
    title: 'Check ingredient shopping completeness',
    description: 'For foodIds, what is missing before publishing shops well: no catalog row or no retail package (grams-only). Writes nothing.',
    inputSchema: { foodIds: z.array(id('foodId')).min(1).max(100) },
  }, (a) => ingredientsSvc.validateCompleteness(a.foodIds));

  tool('upsert_ingredient_catalog', 'write', {
    title: 'Create/update ingredient catalog metadata',
    description: 'Coach-only catalog metadata for an EXISTING food: aisle, state, default role, conversions (per ingredient, with confidence), retail packages (label verified packages with sourceUrl; typical US packages must say so), purchase form and cooked yield. Never invent a package — leave packages empty for grams-only.',
    inputSchema: {
      foodId: id('Existing foodId from search_foods'),
      aisle: z.string().max(60).optional(), state: z.string().max(40).optional(),
      defaultRole: z.enum(['protein', 'carb', 'fat', 'fixed']).optional(),
      nutritionSource: z.string().max(200).optional(),
      confidence: z.enum(['high', 'medium', 'low']).optional(),
      note: z.string().max(500).optional(),
      pantryStaple: z.boolean().optional(), groceryExclude: z.boolean().optional(), alcohol: z.boolean().optional(),
      conversions: z.array(z.strictObject({
        unit: z.string(), gramsPerUnit: z.number().positive().nullable().optional(),
        mlPerUnit: z.number().positive().nullable().optional(), edibleNote: z.string().optional(),
        source: z.string().optional(), confidence: z.enum(['high', 'medium', 'low']).optional(),
      })).max(20).optional(),
      packages: z.array(z.strictObject({
        type: z.string(), label: z.string(), brand: z.string().nullable().optional(), form: z.string().nullable().optional(),
        netGrams: z.number().positive().nullable().optional(), netMl: z.number().positive().nullable().optional(),
        unitsPerPackage: z.number().positive().nullable().optional(), unitLabel: z.string().nullable().optional(),
        serving: z.string().nullable().optional(), isDefault: z.boolean().optional(),
        basis: z.enum(['verified', 'typical-us']).optional(), sourceUrl: z.string().nullable().optional(),
        verifiedDate: z.string().nullable().optional(), confidence: z.enum(['high', 'medium', 'low']).optional(),
      })).max(10).optional(),
      purchase: z.strictObject({ foodId: z.string(), cookedYield: z.number().positive(), note: z.string().optional() }).nullable().optional(),
    },
  }, (a) => ingredientsSvc.upsertIngredientCatalog(a));

  // ── Clients, read-only ─────────────────────────────────────────────────────
  tool('get_user_overview', 'read', {
    title: 'Client overview',
    description: 'All clients in a range (default last 7 days): total/new/active/inactive, setup completion, days planned/completed, menu vs off-menu, adherence vs current targets, consistency, planner usage. Demo accounts excluded.',
    inputSchema: { ...range },
  }, (a) => insights.getUserOverview(a));

  tool('list_clients', 'read', {
    title: 'List clients',
    description: 'Searchable, paginated clients (default last 28 days of recent stats): name, email, own referral code, who referred them, required phone and Instagram handle if shared, setup, subscription status/plan, recent adherence.',
    inputSchema: {
      ...range,
      query: z.string().max(200).optional().describe('Name, email, referral code, Instagram handle or phone contains'),
      setupStatus: z.enum(['complete', 'missing']).optional(),
      includeDeactivated: z.boolean().optional(),
      page: z.number().int().min(1).max(1000).optional(),
      pageSize: z.number().int().min(1).max(100).optional(),
    },
  }, (a) => insights.listClients(a));

  tool('get_client_summary', 'read', {
    title: 'One client, summarized',
    description: 'One client (default last 28 days): referral code/attribution, required phone, Instagram if shared, targets/setup, subscription, planner, active/planned/completed days, menu vs off-menu, adherence vs current targets.',
    inputSchema: { clientId: id('Client id from list_clients'), ...range },
  }, (a) => insights.getClientSummary(a));

  tool('get_client_days', 'read', {
    title: 'One client, day by day',
    description: 'Day-by-day ledger (default last 7 days): slots, recipe snapshots, off-menu logs, actual vs current target and remaining. Only days with activity. Swaps are not tracked.',
    inputSchema: { clientId: id('Client id from list_clients'), ...range },
  }, (a) => insights.getClientDays(a));

  tool('get_client_progress', 'read', {
    title: 'One client: adherence progress',
    description: 'Meal-adherence progress in 7-day buckets plus planner usage (default last 28 days). Insights read meals and setup only; optional macro-calculator body stats may be stored on a profile but are never read here.',
    inputSchema: { clientId: id('Client id from list_clients'), ...range },
  }, (a) => insights.getClientProgress(a));

  tool('get_menu_analytics', 'read', {
    title: 'What clients pick',
    description: 'Real picks still on day plans (default last 28 days): by tab/category, most/least picked, unique and repeat clients, off-menu logs by slot. Views/clicks/swaps/fit-at-pick are not tracked and are labeled unavailable.',
    inputSchema: { ...range },
  }, (a) => insights.getMenuAnalytics(a));

  tool('clients_needing_attention', 'read', {
    title: 'Clients needing attention',
    description: 'Transparent record checks with evidence (default last 28 days): no setup, inactive N days, repeated incomplete days, repeated large calorie variance on completed days. No score, no health judgement.',
    inputSchema: {
      ...range,
      inactiveDays: z.number().int().min(1).max(92).optional(),
      minIncompleteDays: z.number().int().min(1).max(92).optional(),
      variancePercent: z.number().min(1).max(200).optional(),
      minVarianceDays: z.number().int().min(1).max(92).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    },
  }, (a) => insights.clientsNeedingAttention(a));

  // ── Coupons (ours, in-app free time — never Stripe promotion codes) ─────
  tool('list_coupons', 'read', {
    title: 'List coupons',
    description: 'Diana\'s in-app coupon codes: free duration, limits, window, active, redemption count. Coupons grant free access with no card and never burn the 7-day Stripe trial.',
    inputSchema: {},
  }, async () => ({ coupons: await coupons.listCoupons() }));

  tool('create_coupon', 'write', {
    title: 'Create a coupon',
    description: 'Create an in-app coupon worth N days/months/years, or a lifetime, free (durationAmount omitted for lifetime). Confirm code, duration and limits with Diana first. maxRedemptions omitted = unlimited; perUserLimit defaults to 1; newUsersOnly = no prior subscription or coupon.',
    inputSchema: {
      code: z.string().trim().min(3).max(40),
      description: z.string().max(500).optional(),
      durationAmount: z.number().int().min(1).max(120).optional(),
      durationUnit: z.enum(['days', 'months', 'years', 'lifetime']),
      maxRedemptions: z.number().int().min(1).nullable().optional(),
      perUserLimit: z.number().int().min(1).max(100).optional(),
      validFrom: z.string().optional().describe('ISO date/time'),
      validUntil: z.string().optional().describe('ISO date/time'),
      newUsersOnly: z.boolean().optional(),
      active: z.boolean().optional(),
    },
  }, (a) => coupons.createCoupon(auth.coachId, a));

  tool('update_coupon', 'write', {
    title: 'Update a coupon',
    description: 'Change a coupon\'s description, duration, limits, window or active flag (code itself is identity and cannot change). Existing grants are never altered.',
    inputSchema: {
      couponId: id('Coupon id from list_coupons'),
      description: z.string().max(500).optional(),
      durationAmount: z.number().int().min(1).max(120).optional(),
      durationUnit: z.enum(['days', 'months', 'years', 'lifetime']).optional(),
      maxRedemptions: z.number().int().min(1).nullable().optional(),
      perUserLimit: z.number().int().min(1).max(100).optional(),
      validFrom: z.string().nullable().optional(),
      validUntil: z.string().nullable().optional(),
      newUsersOnly: z.boolean().optional(),
      active: z.boolean().optional(),
    },
  }, ({ couponId, ...a }) => coupons.updateCoupon(couponId, a));

  tool('deactivate_coupon', 'write', {
    title: 'Deactivate a coupon',
    description: 'Stop new redemptions of a coupon. Free time already granted is never revoked.',
    inputSchema: { couponId: id('Coupon id from list_coupons') },
  }, (a) => coupons.deactivateCoupon(a.couponId));

  tool('list_coupon_redemptions', 'read', {
    title: 'Coupon redemptions',
    description: 'Who redeemed coupons (one coupon, or all): client, code, when, free-until (or lifetime), source.',
    inputSchema: { couponId: id('Coupon id from list_coupons').optional() },
  }, async (a) => ({ redemptions: await coupons.listRedemptions(a.couponId) }));

  // ── Resources & prompts ────────────────────────────────────────────────────
  server.registerResource('coach-guide', 'sazon://coach/guide', {
    title: 'Spark\'d Sazon coach guide',
    description: 'Menus, recipe rules, draft-first workflow, client-data limits.',
    mimeType: 'text/markdown',
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: GUIDE }] }));

  server.registerResource('coach-schema', 'sazon://coach/schema', {
    title: 'Recipe schema and categories',
    description: 'Categories, client tabs, ingredient tags, accepted and rejected fields.',
    mimeType: 'application/json',
  }, async (uri) => ({
    contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(SCHEMA_DOC, null, 2) }],
  }));

  const prompt = (name, config, text) => server.registerPrompt(name, config, async () => ({
    messages: [{ role: 'user', content: { type: 'text', text } }],
  }));

  prompt('update_the_menu', {
    title: 'Update the menu',
    description: 'Routine menu change, preview before applying.',
  }, 'Show me the current Spark\'d Sazon menus with get_menu first. Then make the change I describe: '
    + 'search_foods for every ingredient (never invent a foodId), create or import new dishes as drafts, '
    + 'preview the on/off change with update_menu dryRun=true, show me that preview, and only apply it '
    + 'when I say go. Removing a dish means unpublishing it, never deleting. Remind me which new dishes '
    + 'still need a photo in the control panel.');

  prompt('import_recipe_batch', {
    title: 'Import a batch of recipes',
    description: 'Draft-first batch import with a dry run.',
  }, 'I am going to paste recipes. For each one: pick the category, resolve every ingredient with '
    + 'search_foods, tag the main protein/carb/fat and mark the rest fixed, and give it a stable '
    + 'externalId. Run import_recipes with dryRun=true first and show me server-computed macros, '
    + 'warnings and any ingredient you could not match. After I approve, import for real (drafts only) '
    + 'and do not publish anything until I say so.');

  prompt('weekly_client_check', {
    title: 'Weekly client check',
    description: 'How clients did, who needs a nudge, what they picked.',
  }, 'Give me my weekly Spark\'d Sazon check: get_user_overview for the last 7 days, '
    + 'clients_needing_attention, and get_menu_analytics. Keep it plain: how many clients were active, '
    + 'adherence against current targets, who has gone quiet or never finished setup (with the evidence), '
    + 'and the most/least picked dishes. Do not estimate anything the tools say is not tracked, and do '
    + 'not turn the attention flags into health conclusions.');

  return server;
}

module.exports = { createMcpServer, GUIDE };
