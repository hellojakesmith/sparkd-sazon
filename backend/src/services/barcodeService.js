/**
 * Barcode Lookup Service
 * ──────────────────────
 * Resolves a UPC/EAN barcode to a normalised FoodItem using multiple sources:
 *   1. Open Food Facts product API  (free, best coverage for packaged goods)
 *   2. Open Food Facts search API   (fallback — searches by barcode as text)
 *   3. USDA FDC barcode search      (fallback via existing fdcService)
 *   4. UPC ItemDB                   (free, good branded product coverage)
 */

const OFF_BASE     = 'https://world.openfoodfacts.org/api/v0/product';
const OFF_SEARCH   = 'https://world.openfoodfacts.org/cgi/search.pl';
const UPC_ITEMDB   = 'https://api.upcitemdb.com/prod/trial/lookup';
const TIMEOUT      = 8_000;
const USER_AGENT   = 'Spark\'d Sazon/1.0 (nutrition tracking app)';

function getBarcodeCandidates(barcode) {
  const clean = String(barcode || '').replace(/\D/g, '');
  const candidates = [];
  const push = (value) => {
    if (!value || candidates.includes(value)) return;
    candidates.push(value);
  };

  push(clean);

  // Some scanners report UPC-A as EAN-13 with a leading 0.
  if (clean.length === 13 && clean.startsWith('0')) {
    push(clean.slice(1));
  }

  // Some APIs only index UPC-A products as EAN-13.
  if (clean.length === 12) {
    push(`0${clean}`);
  }

  return candidates;
}


/**
 * Fetch product from Open Food Facts product endpoint.
 * Returns null if not found or data is unusable.
 */
async function lookupOpenFoodFacts(barcode) {
  try {
    const url = `${OFF_BASE}/${barcode}.json`;
    console.log(`[barcode] OFF product lookup: ${url}`);

    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT),
    });

    if (!res.ok) {
      console.log(`[barcode] OFF product ${barcode}: HTTP ${res.status}`);
      return null;
    }

    const data = await res.json();
    if (data.status !== 1 || !data.product) {
      console.log(`[barcode] OFF product ${barcode}: status=${data.status}, product=${!!data.product}`);
      return null;
    }

    const p = data.product;
    const n = p.nutriments || {};

    // Prefer per-serving values when the product has a defined serving size
    const hasServing = p.serving_quantity && n['energy-kcal_serving'] != null;
    const sfx        = hasServing ? '_serving' : '_100g';

    const calories = parseFloat(n[`energy-kcal${sfx}`] ?? n[`energy-kcal_100g`] ?? 0);
    const protein  = parseFloat(n[`proteins${sfx}`]     ?? n['proteins_100g']    ?? 0);
    const carbs    = parseFloat(n[`carbohydrates${sfx}`] ?? n['carbohydrates_100g'] ?? 0);
    const fat      = parseFloat(n[`fat${sfx}`]           ?? n['fat_100g']         ?? 0);
    const fiber    = parseFloat(n[`fiber${sfx}`]         ?? n['fiber_100g']       ?? 0);
    const sugars   = parseFloat(n[`sugars${sfx}`]        ?? n['sugars_100g']      ?? 0);
    // Open Food Facts stores sodium as g; convert to mg
    const sodium   = parseFloat(n[`sodium${sfx}`]        ?? n['sodium_100g']      ?? 0) * 1000;

    const name = (p.product_name || p.abbreviated_product_name || '').trim();
    if (!name) {
      console.log(`[barcode] OFF product ${barcode}: no product name`);
      return null;
    }

    // Product found with full nutrition data
    if (calories > 0) {
      console.log(`[barcode] OFF product ${barcode}: FOUND "${name}" (${Math.round(calories)} kcal)`);
      return {
        id:          `off-${barcode}`,
        fdcId:       null,
        name,
        brand:       (p.brands        || '').split(',')[0].trim(),
        calories:    Math.round(calories),
        protein:     Math.round(protein  * 10) / 10,
        carbs:       Math.round(carbs    * 10) / 10,
        fat:         Math.round(fat      * 10) / 10,
        fiber:       Math.round(fiber    * 10) / 10,
        sugar:       Math.round(sugars   * 10) / 10,
        sodium:      Math.round(sodium),
        servingSize: hasServing ? parseFloat(p.serving_quantity) : 100,
        servingUnit: hasServing ? (p.serving_quantity_unit || 'g') : 'g',
        servingNote: p.serving_size || '',
        source:      'open_food_facts',
        dataType:    'Barcode',
        barcode,
      };
    }

    // Product found but no nutrition data — return name so user can search or manually enter
    console.log(`[barcode] OFF product ${barcode}: FOUND "${name}" (no nutrition data — name only)`);
    return {
      id:          `off-${barcode}`,
      fdcId:       null,
      name,
      brand:       (p.brands || '').split(',')[0].trim(),
      calories:    0,
      protein:     0,
      carbs:       0,
      fat:         0,
      fiber:       0,
      sugar:       0,
      sodium:      0,
      servingSize: 100,
      servingUnit: 'g',
      servingNote: '',
      source:      'open_food_facts',
      dataType:    'Barcode',
      barcode,
      _nameOnly:   true,
    };
  } catch (err) {
    console.log(`[barcode] OFF product ${barcode}: error — ${err.message}`);
    return null;
  }
}


/**
 * Fallback: search Open Food Facts by barcode using their search endpoint.
 * This catches products that exist in OFF but aren't indexed by the product endpoint.
 */
async function searchOpenFoodFacts(barcode) {
  try {
    const url = `${OFF_SEARCH}?code=${barcode}&search_simple=1&action=process&json=1&page_size=1`;
    console.log(`[barcode] OFF search lookup: ${barcode}`);

    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT),
    });

    if (!res.ok) {
      console.log(`[barcode] OFF search ${barcode}: HTTP ${res.status}`);
      return null;
    }

    const data = await res.json();
    const products = data.products || [];
    if (!products.length) {
      console.log(`[barcode] OFF search ${barcode}: no results`);
      return null;
    }

    const p = products[0];
    const n = p.nutriments || {};

    const hasServing = p.serving_quantity && n['energy-kcal_serving'] != null;
    const sfx        = hasServing ? '_serving' : '_100g';

    const calories = parseFloat(n[`energy-kcal${sfx}`] ?? n[`energy-kcal_100g`] ?? 0);
    const protein  = parseFloat(n[`proteins${sfx}`]     ?? n['proteins_100g']    ?? 0);
    const carbs    = parseFloat(n[`carbohydrates${sfx}`] ?? n['carbohydrates_100g'] ?? 0);
    const fat      = parseFloat(n[`fat${sfx}`]           ?? n['fat_100g']         ?? 0);
    const fiber    = parseFloat(n[`fiber${sfx}`]         ?? n['fiber_100g']       ?? 0);
    const sugars   = parseFloat(n[`sugars${sfx}`]        ?? n['sugars_100g']      ?? 0);
    const sodium   = parseFloat(n[`sodium${sfx}`]        ?? n['sodium_100g']      ?? 0) * 1000;

    const name = (p.product_name || p.abbreviated_product_name || '').trim();
    if (!name) {
      console.log(`[barcode] OFF search ${barcode}: no product name`);
      return null;
    }

    if (calories > 0) {
      console.log(`[barcode] OFF search ${barcode}: FOUND "${name}" (${Math.round(calories)} kcal)`);
      return {
        id:          `off-${barcode}`,
        fdcId:       null,
        name,
        brand:       (p.brands || '').split(',')[0].trim(),
        calories:    Math.round(calories),
        protein:     Math.round(protein  * 10) / 10,
        carbs:       Math.round(carbs    * 10) / 10,
        fat:         Math.round(fat      * 10) / 10,
        fiber:       Math.round(fiber    * 10) / 10,
        sugar:       Math.round(sugars   * 10) / 10,
        sodium:      Math.round(sodium),
        servingSize: hasServing ? parseFloat(p.serving_quantity) : 100,
        servingUnit: hasServing ? (p.serving_quantity_unit || 'g') : 'g',
        servingNote: p.serving_size || '',
        source:      'open_food_facts',
        dataType:    'Barcode',
        barcode,
      };
    }

    // Product found but no nutrition data
    console.log(`[barcode] OFF search ${barcode}: FOUND "${name}" (no nutrition data — name only)`);
    return {
      id:          `off-${barcode}`,
      fdcId:       null,
      name,
      brand:       (p.brands || '').split(',')[0].trim(),
      calories:    0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0,
      servingSize: 100,
      servingUnit: 'g',
      servingNote: '',
      source:      'open_food_facts',
      dataType:    'Barcode',
      barcode,
      _nameOnly:   true,
    };
  } catch (err) {
    console.log(`[barcode] OFF search ${barcode}: error — ${err.message}`);
    return null;
  }
}


/**
 * Fallback: search USDA FDC by barcode (uses the existing env key).
 * Returns null if not found.
 */
async function lookupUSDA(barcode) {
  const apiKey = process.env.FDC_API_KEY || process.env.USDA_API_KEY;
  if (!apiKey) {
    console.log(`[barcode] USDA: skipped (no FDC_API_KEY or USDA_API_KEY configured)`);
    return null;
  }

  try {
    const url = `https://api.nal.usda.gov/fdc/v1/foods/search?query=${barcode}&api_key=${apiKey}&pageSize=1`;
    console.log(`[barcode] USDA lookup: ${barcode}`);

    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) {
      console.log(`[barcode] USDA ${barcode}: HTTP ${res.status}`);
      return null;
    }

    const data  = await res.json();
    const foods = data.foods || [];
    if (!foods.length) {
      console.log(`[barcode] USDA ${barcode}: no results`);
      return null;
    }

    const f = foods[0];
    // USDA FDC returns all nutrient values per 100g
    const getNutrientPer100g = (id) => (f.foodNutrients || []).find((n) => n.nutrientId === id)?.value ?? 0;

    const name = f.description || 'Unknown';
    const servingSize = f.servingSize || 100;
    const scale = servingSize / 100;

    console.log(`[barcode] USDA ${barcode}: FOUND "${name}" (${Math.round(getNutrientPer100g(1008) * scale)} kcal per ${servingSize}${f.servingSizeUnit || 'g'})`);

    return {
      id:          String(f.fdcId),
      fdcId:       f.fdcId,
      name,
      brand:       f.brandOwner || f.brandName || '',
      calories:    Math.round(getNutrientPer100g(1008) * scale),
      protein:     Math.round(getNutrientPer100g(1003) * scale * 10) / 10,
      carbs:       Math.round(getNutrientPer100g(1005) * scale * 10) / 10,
      fat:         Math.round(getNutrientPer100g(1004) * scale * 10) / 10,
      fiber:       Math.round(getNutrientPer100g(1079) * scale * 10) / 10,
      sugar:       Math.round(getNutrientPer100g(2000) * scale * 10) / 10,
      sodium:      Math.round(getNutrientPer100g(1093) * scale),
      servingSize,
      servingUnit: f.servingSizeUnit || 'g',
      servingNote: f.householdServingFullText || '',
      source:      'usda',
      dataType:    'Barcode',
      barcode,
    };
  } catch (err) {
    console.log(`[barcode] USDA ${barcode}: error — ${err.message}`);
    return null;
  }
}


/**
 * Fallback: UPC ItemDB (free trial tier, no key required).
 * Good coverage for US branded products like candy bars, snacks, beverages.
 */
async function lookupUPCItemDB(barcode) {
  try {
    const url = `${UPC_ITEMDB}?upc=${barcode}`;
    console.log(`[barcode] UPC ItemDB lookup: ${barcode}`);

    const res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(TIMEOUT),
    });

    if (!res.ok) {
      console.log(`[barcode] UPC ItemDB ${barcode}: HTTP ${res.status}`);
      return null;
    }

    const data = await res.json();
    if (data.code !== 'OK' || !data.items || !data.items.length) {
      console.log(`[barcode] UPC ItemDB ${barcode}: code=${data.code}, items=${data.items?.length || 0}`);
      return null;
    }

    const item = data.items[0];
    const name = (item.title || '').trim();
    const brand = (item.brand || '').trim();

    if (!name) {
      console.log(`[barcode] UPC ItemDB ${barcode}: no product name`);
      return null;
    }

    // UPC ItemDB doesn't always provide nutrition data, but it confirms the product exists
    // and provides the name/brand which is very valuable for the user
    const nutrition = item.nutrition || {};
    const calories = parseFloat(nutrition.calories || 0);

    // If we have nutrition data, return a complete food item
    if (calories > 0) {
      console.log(`[barcode] UPC ItemDB ${barcode}: FOUND "${name}" with nutrition (${Math.round(calories)} kcal)`);
      return {
        id:          `upcdb-${barcode}`,
        fdcId:       null,
        name:        brand ? `${name} (${brand})` : name,
        brand,
        calories:    Math.round(calories),
        protein:     Math.round(parseFloat(nutrition.protein || 0) * 10) / 10,
        carbs:       Math.round(parseFloat(nutrition.carbohydrate || nutrition.total_carbohydrate || 0) * 10) / 10,
        fat:         Math.round(parseFloat(nutrition.total_fat || nutrition.fat || 0) * 10) / 10,
        fiber:       Math.round(parseFloat(nutrition.dietary_fiber || nutrition.fiber || 0) * 10) / 10,
        sugar:       Math.round(parseFloat(nutrition.sugars || nutrition.sugar || 0) * 10) / 10,
        sodium:      Math.round(parseFloat(nutrition.sodium || 0)),
        servingSize: parseFloat(nutrition.serving_size || 100),
        servingUnit: 'g',
        servingNote: nutrition.serving_size ? `${nutrition.serving_size}` : '',
        source:      'upc_itemdb',
        dataType:    'Barcode',
        barcode,
      };
    }

    // Even without nutrition, return the product name so the user at least knows what it is
    // and can search for it by name
    console.log(`[barcode] UPC ItemDB ${barcode}: FOUND "${name}" (no nutrition data — name only)`);
    return {
      id:          `upcdb-${barcode}`,
      fdcId:       null,
      name:        brand ? `${name} (${brand})` : name,
      brand,
      calories:    0,
      protein:     0,
      carbs:       0,
      fat:         0,
      fiber:       0,
      sugar:       0,
      sodium:      0,
      servingSize: 100,
      servingUnit: 'g',
      servingNote: '',
      source:      'upc_itemdb',
      dataType:    'Barcode',
      barcode,
      _nameOnly:   true, // flag so controller can handle differently if needed
    };
  } catch (err) {
    console.log(`[barcode] UPC ItemDB ${barcode}: error — ${err.message}`);
    return null;
  }
}


/**
 * Search USDA FDC by product name (not barcode) to find nutrition data.
 * Used as a last resort when we know the product name but have no macros.
 */
async function searchUSDAByName(productName) {
  const apiKey = process.env.FDC_API_KEY || process.env.USDA_API_KEY;
  if (!apiKey) return null;

  try {
    const query = encodeURIComponent(productName);
    const url = `https://api.nal.usda.gov/fdc/v1/foods/search?query=${query}&api_key=${apiKey}&pageSize=1&dataType=Branded`;
    console.log(`[barcode] USDA name search: "${productName}"`);

    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) return null;

    const data = await res.json();
    const foods = data.foods || [];
    if (!foods.length) {
      console.log(`[barcode] USDA name search "${productName}": no results`);
      return null;
    }

    const f = foods[0];
    // USDA FDC returns all nutrient values per 100g
    const getNutrientPer100g = (id) => (f.foodNutrients || []).find((n) => n.nutrientId === id)?.value ?? 0;
    const calsPer100g = getNutrientPer100g(1008);

    if (calsPer100g === 0) {
      console.log(`[barcode] USDA name search "${productName}": found but 0 calories`);
      return null;
    }

    // Scale from per-100g to per-serving
    const servingSize = f.servingSize || 100;
    const scale = servingSize / 100;

    const calories = Math.round(calsPer100g * scale);
    console.log(`[barcode] USDA name search "${productName}": FOUND "${f.description}" (${calories} kcal per ${servingSize}${f.servingSizeUnit || 'g'} serving, ${Math.round(calsPer100g)} kcal/100g)`);

    return {
      calories,
      protein:     Math.round(getNutrientPer100g(1003) * scale * 10) / 10,
      carbs:       Math.round(getNutrientPer100g(1005) * scale * 10) / 10,
      fat:         Math.round(getNutrientPer100g(1004) * scale * 10) / 10,
      fiber:       Math.round(getNutrientPer100g(1079) * scale * 10) / 10,
      sugar:       Math.round(getNutrientPer100g(2000) * scale * 10) / 10,
      sodium:      Math.round(getNutrientPer100g(1093) * scale),
      servingSize,
      servingUnit: f.servingSizeUnit || 'g',
      servingNote: f.householdServingFullText || '',
    };
  } catch (err) {
    console.log(`[barcode] USDA name search "${productName}": error — ${err.message}`);
    return null;
  }
}


/**
 * Main entry point.
 * Strategy: always prefer results WITH nutrition data.
 *   Round 1 — barcode lookup on all sources (parallel, fast)
 *   Round 2 — if only name found, enrich with USDA name search
 *   Round 3 — return name-only as last resort
 * Throws if no source has the product at all.
 */
async function lookupBarcode(barcode) {
  const candidates = getBarcodeCandidates(barcode);
  console.log(`[barcode] Looking up barcode: ${barcode} (candidates: ${candidates.join(', ')})`);

  let bestNameOnly = null; // track best name-only result across all candidates

  for (const candidate of candidates) {
    // Try all four sources in two parallel rounds
    const [offResult, usdaResult] = await Promise.allSettled([
      lookupOpenFoodFacts(candidate),
      lookupUSDA(candidate),
    ]);

    // Pick the first result that has actual nutrition data (calories > 0)
    const round1Results = [
      offResult.status  === 'fulfilled' ? offResult.value  : null,
      usdaResult.status === 'fulfilled' ? usdaResult.value : null,
    ].filter(Boolean);

    const withNutrition = round1Results.find((r) => !r._nameOnly && r.calories > 0);
    if (withNutrition) {
      console.log(`[barcode] SUCCESS via ${withNutrition.source}: "${withNutrition.name}" (${withNutrition.calories} kcal)`);
      return withNutrition;
    }

    // Save any name-only result for later enrichment
    const nameOnly = round1Results.find((r) => r._nameOnly || r.calories === 0);
    if (nameOnly && !bestNameOnly) bestNameOnly = nameOnly;

    // Round 2: Try OFF search + UPC ItemDB
    const [offSearchResult, upcResult] = await Promise.allSettled([
      searchOpenFoodFacts(candidate),
      lookupUPCItemDB(candidate),
    ]);

    const round2Results = [
      offSearchResult.status === 'fulfilled' ? offSearchResult.value : null,
      upcResult.status       === 'fulfilled' ? upcResult.value      : null,
    ].filter(Boolean);

    const withNutrition2 = round2Results.find((r) => !r._nameOnly && r.calories > 0);
    if (withNutrition2) {
      console.log(`[barcode] SUCCESS via ${withNutrition2.source}: "${withNutrition2.name}" (${withNutrition2.calories} kcal)`);
      return withNutrition2;
    }

    const nameOnly2 = round2Results.find((r) => r._nameOnly || r.calories === 0);
    if (nameOnly2 && !bestNameOnly) bestNameOnly = nameOnly2;
  }

  // Round 3: We have a product name but no nutrition — try USDA name search to get macros
  if (bestNameOnly && bestNameOnly.name) {
    console.log(`[barcode] All sources returned name only. Trying USDA name search for "${bestNameOnly.name}"...`);
    const nutritionData = await searchUSDAByName(bestNameOnly.name);
    if (nutritionData) {
      console.log(`[barcode] SUCCESS: enriched "${bestNameOnly.name}" with USDA nutrition data (${nutritionData.calories} kcal)`);
      return {
        ...bestNameOnly,
        calories:    nutritionData.calories,
        protein:     nutritionData.protein,
        carbs:       nutritionData.carbs,
        fat:         nutritionData.fat,
        fiber:       nutritionData.fiber,
        sugar:       nutritionData.sugar,
        sodium:      nutritionData.sodium,
        servingSize: nutritionData.servingSize,
        servingUnit: nutritionData.servingUnit,
        _nameOnly:   false,
      };
    }

    // Still no nutrition — return name-only so user at least sees the product
    console.log(`[barcode] Returning name-only result for "${bestNameOnly.name}" (no nutrition available anywhere)`);
    return bestNameOnly;
  }

  console.log(`[barcode] FAILED: No product found for barcode ${barcode}`);
  throw new Error(`No product found for barcode ${barcode}`);
}

module.exports = { lookupBarcode, getBarcodeCandidates };
