/**
 * USDA FoodData Central (FDC) Service
 * API Spec: https://app.swaggerhub.com/apis/fdcnal/food-data_central_api/1.0.1
 * Base URL: https://api.nal.usda.gov/fdc
 */

const FDC_BASE_URL = 'https://api.nal.usda.gov/fdc';

// Nutrient IDs used by the FDC API
const NUTRIENT_IDS = {
  ENERGY: [1008, 208],      // Calories (kcal)
  PROTEIN: [1003, 203],     // Protein (g)
  FAT: [1004, 204],         // Total lipid / Fat (g)
  CARBS: [1005, 205],       // Carbohydrate, by difference (g)
  FIBER: [1079, 291],       // Fiber (g)
  SUGAR: [2000, 269],       // Total sugars (g)
  SODIUM: [1093, 307],      // Sodium (mg)
};

/**
 * Extract a specific nutrient value from FDC foodNutrients array
 */
function extractNutrient(foodNutrients, ids) {
  if (!Array.isArray(foodNutrients)) return 0;
  const match = foodNutrients.find(
    (n) =>
      ids.includes(n.nutrientId) ||
      ids.includes(n.nutrientNumber) ||
      (n.nutrient && ids.includes(n.nutrient.id)) ||
      (n.nutrient && ids.includes(Number(n.nutrient.number)))
  );
  return match ? Math.round((match.value ?? match.amount ?? 0) * 10) / 10 : 0;
}

/**
 * Normalise a raw FDC food item into our app's FoodItem shape
 */
function normalizeFoodItem(fdcFood) {
  const nutrients = fdcFood.foodNutrients || [];

  // Branded foods expose servingSize + servingSizeUnit directly
  // Foundation/SR Legacy foods default to per-100g
  const servingSize = fdcFood.servingSize || 100;
  const servingUnit = fdcFood.servingSizeUnit || 'g';

  return {
    id: String(fdcFood.fdcId),
    fdcId: fdcFood.fdcId,
    name: fdcFood.description || fdcFood.lowercaseDescription || 'Unknown Food',
    brand: fdcFood.brandOwner || fdcFood.brandName || undefined,
    calories: extractNutrient(nutrients, NUTRIENT_IDS.ENERGY),
    protein: extractNutrient(nutrients, NUTRIENT_IDS.PROTEIN),
    carbs: extractNutrient(nutrients, NUTRIENT_IDS.CARBS),
    fat: extractNutrient(nutrients, NUTRIENT_IDS.FAT),
    fiber: extractNutrient(nutrients, NUTRIENT_IDS.FIBER),
    sugar: extractNutrient(nutrients, NUTRIENT_IDS.SUGAR),
    sodium: extractNutrient(nutrients, NUTRIENT_IDS.SODIUM),
    servingSize,
    servingUnit,
    dataType: fdcFood.dataType,
  };
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Reduce duplicate food names so users see one item per food description.
 * If the user's query looks brand-specific, prefer the matching brand item.
 */
function dedupeFoodsByName(foods, query) {
  if (!Array.isArray(foods) || foods.length === 0) return [];

  const normalizedQuery = normalizeSearchText(query);
  const groupedByName = new Map();
  const queryTokens = normalizedQuery.split(' ').filter((token) => token.length >= 3);

  for (const food of foods) {
    const normalizedName = normalizeSearchText(food.name);
    if (!groupedByName.has(normalizedName)) {
      groupedByName.set(normalizedName, []);
    }
    groupedByName.get(normalizedName).push(food);
  }

  return Array.from(groupedByName.values()).map((group) => {
    if (group.length === 1) return group[0];
    if (!normalizedQuery) return group[0];

    const brandMatch = group.find((item) => {
      const normalizedBrand = normalizeSearchText(item.brand);
      if (!normalizedBrand) return false;

      if (normalizedBrand.includes(normalizedQuery)) return true;

      return queryTokens.some((token) => normalizedBrand.includes(token));
    });

    return brandMatch || group[0];
  });
}

/**
 * Search FDC food database
 * POST /v1/foods/search
 */
async function searchFoods(query, { pageSize = 25, pageNumber = 1, dataType } = {}) {
  const apiKey = process.env.USDA_FDC_API_KEY;
  if (!apiKey) throw new Error('USDA_FDC_API_KEY is not configured');

  const body = {
    query,
    pageSize,
    pageNumber,
    // Prefer branded + foundation data; survey data is less useful for logging
    dataType: dataType || ['Branded', 'Foundation', 'SR Legacy'],
    sortBy: 'dataType.keyword',
    sortOrder: 'asc',
  };

  const res = await fetch(`${FDC_BASE_URL}/v1/foods/search?api_key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`FDC search failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  const normalizedFoods = (data.foods || []).map(normalizeFoodItem);
  const dedupedFoods = dedupeFoodsByName(normalizedFoods, query);

  return {
    foods: dedupedFoods,
    totalHits: dedupedFoods.length,
    currentPage: data.currentPage || pageNumber,
    totalPages: data.totalPages || 1,
  };
}

/**
 * Fetch a single food item by FDC ID
 * GET /v1/food/{fdcId}
 */
async function getFoodById(fdcId) {
  const apiKey = process.env.USDA_FDC_API_KEY;
  if (!apiKey) throw new Error('USDA_FDC_API_KEY is not configured');

  const res = await fetch(
    `${FDC_BASE_URL}/v1/food/${fdcId}?format=abridged&api_key=${apiKey}`
  );

  if (!res.ok) {
    if (res.status === 404) throw new Error(`Food with FDC ID ${fdcId} not found`);
    const text = await res.text();
    throw new Error(`FDC lookup failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  return normalizeFoodItem(data);
}

module.exports = { searchFoods, getFoodById, normalizeFoodItem, dedupeFoodsByName };
