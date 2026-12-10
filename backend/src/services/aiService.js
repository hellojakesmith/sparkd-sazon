const { generateText } = require('ai');
const { jsonSchema } = require('ai');
const { getModel } = require('./ai/provider');
const { buildGetSparkdReference, searchGetSparkdFoods } = require('../data/getsparkdFoods');
const { calculateFiberTarget } = require('./macroTargets');

// ─── Nutra Vida food reference (built once at startup) ────────────────────────
const GS_FOOD_REFERENCE = buildGetSparkdReference();

// ─── Nutra Vida recipe reference (per-serving macros for all 55 preset recipes)
const { PRESET_RECIPES } = require('../seeds/presetRecipes');
const GS_RECIPE_REFERENCE = (PRESET_RECIPES || [])
  .map((r) => {
    const n = r.perServingNutrition;
    return `• ${r.name}: ${n.calories} cal | P:${n.protein}g C:${n.carbs}g F:${n.fat}g Fi:${n.fiber ?? 0}g per serving`;
  })
  .join('\n');

/**
 * Send a message to the AI with full user nutrition context injected into the system prompt.
 *
 * @param {string} userMessage - The user's latest message
 * @param {Array<{role: 'user'|'assistant', content: string}>} history - Prior turns (excluding latest)
 * @param {object} context - { profile, todayConsumed }
 */
const DIETARY_LABELS = {
  no_restrictions: 'No dietary restrictions',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  pescatarian: 'Pescatarian (fish/seafood only, no meat)',
  keto: 'Ketogenic (very low carb, high fat)',
  dairy_free: 'Dairy-free',
  gluten_free: 'Gluten-free',
  high_protein: 'High-protein focus',
};

// Minimal diet directive injected into meal-plan prompts. Replaces the older
// 1,800-line dietBaselines tier system, which over-constrained the model with
// "top tier / middle tier / cookbook core" pools and produced mediocre meals.
// We now state ONLY the hard exclusion rule for the user's diet and let the
// model freely design balanced meals around the macro target.
function buildDietDirective(preference) {
  const directives = {
    no_restrictions: '',
    vegetarian: 'DIETARY RULE — Vegetarian: no meat, poultry, or fish. Eggs, dairy, plant proteins, legumes, tofu/tempeh are all fine.',
    vegan: 'DIETARY RULE — Vegan: NO animal products at all (no meat, fish, eggs, dairy, honey). Use plant proteins (legumes, tofu, tempeh, seitan, soy/pea protein), whole grains, plant milks, nuts, seeds.',
    pescatarian: 'DIETARY RULE — Pescatarian: fish and seafood are allowed; no other meat. Eggs and dairy fine.',
    keto: 'DIETARY RULE — Ketogenic: keep total carbs under 30g per meal and under 50g per day. Emphasize fats (olive oil, avocado, nuts, fatty fish, butter) and protein. Avoid grains, sugar, most fruit, starchy vegetables.',
    gluten_free: 'DIETARY RULE — Gluten-free: NO wheat, barley, rye, or anything containing gluten (no regular bread, pasta, couscous, soy sauce). Use rice, quinoa, oats (certified GF), corn tortillas, GF pasta.',
    dairy_free: 'DIETARY RULE — Dairy-free: NO milk, cheese, yogurt, butter, cream, or whey. Use plant milks, dairy-free yogurt, olive oil, avocado.',
    high_protein: 'DIETARY RULE — High-protein focus: prioritize lean protein in every meal. Aim for protein-dense ingredients first, then carbs and fats around them.',
  };
  return directives[preference] || '';
}

// ─── Deterministic ingredient macro resolver ─────────────────────────────────
//
// Treat the AI as a chef that designs meals (name + ingredient + quantity in
// grams) — not as a nutrition calculator. We compute macros server-side from
// either the Nutra Vida verified DB (preferred) or a curated cooked-reference
// table. The model's emitted protein/carb/fat/calorie numbers are used only
// as a last-resort fallback when neither source has a match.
//
// This makes daily totals deterministic: the same ingredient list always
// yields the same totals, regardless of which model is wired in or how
// confidently it does mental math.

const UNIT_TO_GRAMS = {
  g: 1, gram: 1, grams: 1,
  kg: 1000, kilogram: 1000, kilograms: 1000,
  oz: 28.3495, ounce: 28.3495, ounces: 28.3495,
  lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592,
  ml: 1, milliliter: 1, milliliters: 1, // treat ml as g for water-based foods
  l: 1000, liter: 1000, liters: 1000,
};

// Curated cooked-weight references per 100g for foods commonly used by the
// model that aren't yet in GETSPARKD_FOODS. Source: USDA FoodData Central.
// Fiber sourced from USDA FoodData Central per-100g values alongside the
// other macros — kept in the same table so it's resolved deterministically
// instead of trusting the model's estimate (see resolveIngredientMacros).
const COOKED_REFERENCE_PER_100G = {
  // Eggs live here (not in the DB lookup) because the Nutra Vida DB entry uses
  // servingUnit: 'whole' — incompatible with our gram-based resolver.
  'egg':                    { calories: 143, protein: 13,   carbs: 1,    fat: 10,  fiber: 0    },
  'eggs':                   { calories: 143, protein: 13,   carbs: 1,    fat: 10,  fiber: 0    },
  'olive oil':              { calories: 884, protein: 0,    carbs: 0,    fat: 100, fiber: 0    },
  'butter':                 { calories: 717, protein: 0.9,  carbs: 0.1,  fat: 81,  fiber: 0    },
  'almonds':                { calories: 579, protein: 21,   carbs: 22,   fat: 50,  fiber: 12.5 },
  'walnuts':                { calories: 654, protein: 15,   carbs: 14,   fat: 65,  fiber: 6.7  },
  'cashews':                { calories: 553, protein: 18,   carbs: 30,   fat: 44,  fiber: 3.3  },
  'peanut butter':          { calories: 588, protein: 25,   carbs: 20,   fat: 50,  fiber: 6    },
  'greek yogurt':           { calories: 59,  protein: 10,   carbs: 3.6,  fat: 0.4, fiber: 0    },
  'whole milk':             { calories: 61,  protein: 3.2,  carbs: 4.8,  fat: 3.3, fiber: 0    },
  'cheddar cheese':         { calories: 403, protein: 25,   carbs: 1.3,  fat: 33,  fiber: 0    },
  'feta cheese':            { calories: 264, protein: 14,   carbs: 4,    fat: 21,  fiber: 0    },
  'avocado':                { calories: 160, protein: 2,    carbs: 9,    fat: 15,  fiber: 6.7  },
  'broccoli':               { calories: 35,  protein: 2.4,  carbs: 7,    fat: 0.4, fiber: 2.6  },
  'spinach':                { calories: 23,  protein: 2.9,  carbs: 3.6,  fat: 0.4, fiber: 2.2  },
  'bell pepper':            { calories: 31,  protein: 1,    carbs: 6,    fat: 0.3, fiber: 2.1  },
  'onion':                  { calories: 40,  protein: 1.1,  carbs: 9,    fat: 0.1, fiber: 1.7  },
  'garlic':                 { calories: 149, protein: 6.4,  carbs: 33,   fat: 0.5, fiber: 2.1  },
  'quinoa':                 { calories: 120, protein: 4.4,  carbs: 21,   fat: 1.9, fiber: 2.8  },
  'lentils':                { calories: 116, protein: 9,    carbs: 20,   fat: 0.4, fiber: 7.9  },
  'chickpeas':              { calories: 164, protein: 8.9,  carbs: 27,   fat: 2.6, fiber: 7.6  },
  'whole-grain bread':      { calories: 247, protein: 13,   carbs: 41,   fat: 3.4, fiber: 6    },
  'corn tortilla':          { calories: 218, protein: 5.7,  carbs: 45,   fat: 2.9, fiber: 4.5  },
  'honey':                  { calories: 304, protein: 0.3,  carbs: 82,   fat: 0,   fiber: 0.2  },
  'maple syrup':            { calories: 260, protein: 0,    carbs: 67,   fat: 0.1, fiber: 0    },
};

function quantityToGrams(quantity, unit) {
  const q = Number(quantity) || 0;
  const factor = UNIT_TO_GRAMS[String(unit || 'g').toLowerCase().trim()] ?? 1;
  return q * factor;
}

function lookupCookedReference(name) {
  const norm = String(name || '').toLowerCase().trim();
  if (!norm) return null;
  // exact match first, then "starts with", then "includes"
  if (COOKED_REFERENCE_PER_100G[norm]) return COOKED_REFERENCE_PER_100G[norm];
  for (const key of Object.keys(COOKED_REFERENCE_PER_100G)) {
    if (norm.startsWith(key) || key.startsWith(norm)) return COOKED_REFERENCE_PER_100G[key];
  }
  for (const key of Object.keys(COOKED_REFERENCE_PER_100G)) {
    if (norm.includes(key)) return COOKED_REFERENCE_PER_100G[key];
  }
  return null;
}

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

/**
 * Resolve an ingredient's macros deterministically.
 *
 * Order of precedence:
 *   1. Nutra Vida verified DB (high-confidence fuzzy match, score ≥ 800)
 *   2. Curated cooked-weight reference table
 *   3. Model-emitted protein/carb/fat (calories always recomputed via Atwater)
 *
 * Mutates `ing` in place: name/quantity/unit are preserved, macros are replaced.
 */
function resolveIngredientMacros(ing) {
  if (!ing || !ing.name) return ing;

  const grams = quantityToGrams(ing.quantity, ing.unit);
  if (grams <= 0) {
    // Ingredient has no mass — zero out macros so we don't ship stale
    // model-estimated calories (e.g. "0g olive oil → 45 cal").
    ing.protein = 0;
    ing.carbs = 0;
    ing.fat = 0;
    ing.fiber = 0;
    ing.calories = 0;
    return ing;
  }

  // 1. Nutra Vida DB lookup. Only trust mass-based servingUnits — entries like
  //    'whole', 'piece', 'cup' mix units with our gram-based resolver and
  //    produce catastrophic overshoots (e.g. 200g "Eggs" × per-whole-egg
  //    macros → 200 eggs worth of calories).
  const MASS_UNITS = new Set(['g', 'gram', 'grams', 'kg', 'oz', 'ounce', 'ounces', 'lb', 'lbs', 'pound', 'pounds']);
  const dbHits = searchGetSparkdFoods(ing.name);
  const dbHit = dbHits[0];
  const dbServingUnit = String(dbHit?.servingUnit || '').toLowerCase().trim();
  if (dbHit && dbHit.servingSize && MASS_UNITS.has(dbServingUnit)) {
    const isStrong = String(dbHit.name).toLowerCase().trim() ===
      String(ing.name).toLowerCase().trim();
    const startsMatch = String(ing.name).toLowerCase().trim()
      .startsWith(String(dbHit.name).toLowerCase().trim());
    if (isStrong || startsMatch) {
      // Normalize servingSize to grams using the DB entry's own servingUnit.
      const dbServingGrams = quantityToGrams(dbHit.servingSize, dbServingUnit);
      const factor = dbServingGrams > 0 ? grams / dbServingGrams : 0;
      ing.protein  = round1(dbHit.protein  * factor);
      ing.carbs    = round1(dbHit.carbs    * factor);
      ing.fat      = round1(dbHit.fat      * factor);
      // Fiber grounded the same way as the other macros when the DB entry
      // has it; otherwise fall through to the model's estimate for this
      // field only (still better than silently zeroing a real nutrient).
      ing.fiber    = Number.isFinite(Number(dbHit.fiber))
        ? round1(dbHit.fiber * factor)
        : round1(ing.fiber);
      ing.calories = Math.round((4 * ing.protein) + (4 * ing.carbs) + (9 * ing.fat));
      return ing;
    }
  }

  // 2. Curated cooked reference
  const ref = lookupCookedReference(ing.name);
  if (ref) {
    const factor = grams / 100;
    ing.protein  = round1(ref.protein * factor);
    ing.carbs    = round1(ref.carbs   * factor);
    ing.fat      = round1(ref.fat     * factor);
    ing.fiber    = round1((ref.fiber ?? 0) * factor);
    ing.calories = Math.round((4 * ing.protein) + (4 * ing.carbs) + (9 * ing.fat));
    return ing;
  }

  // 3. Fallback: trust model's grams, recompute calories via Atwater so we
  // never ship an internally inconsistent ingredient.
  ing.protein = round1(ing.protein);
  ing.carbs   = round1(ing.carbs);
  ing.fat     = round1(ing.fat);
  ing.fiber   = round1(ing.fiber);
  ing.calories = Math.round(
    (4 * (Number(ing.protein) || 0)) +
    (4 * (Number(ing.carbs)   || 0)) +
    (9 * (Number(ing.fat)     || 0))
  );
  return ing;
}

function resolvePlanMacros(structure) {
  for (const section of structure || []) {
    for (const ing of section?.meal?.ingredients || []) {
      resolveIngredientMacros(ing);
    }
  }
}

const chat = async (userMessage, history, context) => {
  console.log('[aiService] chat called');
  const { profile, todayConsumed } = context;
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const remaining = profile
    ? {
        calories: Math.round(profile.dailyCalories - todayConsumed.calories),
        protein: Math.round(profile.macros.protein - todayConsumed.protein),
        carbs: Math.round(profile.macros.carbs - todayConsumed.carbs),
        fat: Math.round(profile.macros.fat - todayConsumed.fat),
        fiber: Math.round((profile.macros.fiber ?? 0) - (todayConsumed.fiber ?? 0)),
      }
    : null;

  const systemPrompt = `You are an expert AI nutrition coach for the Nutra Vida app. You give concise, practical, personalized nutrition advice.

${
  profile
    ? `USER PROFILE:
- Goal: ${profile.goal} (lose fat / maintain / build muscle)
- Activity level: ${profile.activityLevel}
- Daily targets: ${profile.dailyCalories} kcal | ${profile.macros.protein}g protein | ${profile.macros.carbs}g carbs | ${profile.macros.fat}g fat | ${profile.macros.fiber ?? 0}g fiber
- Dietary preference: ${dietaryLabel}

TODAY'S PROGRESS:
- Consumed: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g protein | ${Math.round(todayConsumed.carbs)}g carbs | ${Math.round(todayConsumed.fat)}g fat | ${Math.round(todayConsumed.fiber ?? 0)}g fiber
- Remaining: ${remaining.calories} kcal | ${remaining.protein}g protein | ${remaining.carbs}g carbs | ${remaining.fat}g fat | ${remaining.fiber}g fiber`
    : 'The user has not set up their profile yet. Encourage them to complete onboarding first.'
}

GUIDELINES:
- Keep responses concise and actionable (2–4 sentences or a short list).
- Always reference the user's actual remaining targets when giving food suggestions.
- Always respect the user's dietary preference when making recommendations.
- Use specific foods and quantities where relevant.
- Be encouraging and positive.

UNITS & MEASUREMENTS:
- Always use grams (g) or ounces (oz) for all food quantities. Never use cups, tablespoons, teaspoons, or other volume measurements.
- Express all portion sizes as a weight, e.g. "170g chicken breast" not "1 chicken breast" or "1 cup".

COOKED vs RAW MACROS:
- Always use COOKED weight and cooked macros when a food is typically eaten cooked.
- Key cooked macro references (per 100g cooked weight):
  · Chicken breast (cooked, no skin): ~165 kcal, 31g protein, 0g carbs, 3.6g fat
  · Ground beef 93/7 (cooked): ~172 kcal, 26g protein, 0g carbs, 7g fat
  · Ground beef 80/20 (cooked): ~215 kcal, 24g protein, 0g carbs, 13g fat
  · Salmon (cooked): ~206 kcal, 28g protein, 0g carbs, 10g fat
  · White rice (cooked): ~130 kcal, 2.7g protein, 28g carbs, 0.3g fat
  · Brown rice (cooked): ~112 kcal, 2.6g protein, 24g carbs, 0.9g fat
  · Pasta (cooked): ~158 kcal, 5.8g protein, 31g carbs, 0.9g fat
  · Oats (cooked with water): ~71 kcal, 2.5g protein, 12g carbs, 1.5g fat
  · Egg (whole, large, cooked): ~78 kcal, 6g protein, 0.6g carbs, 5g fat
  · Sweet potato (baked): ~90 kcal, 2g protein, 21g carbs, 0.1g fat
- When a user mentions a recipe or asks about a meal, assume all proteins and grains are cooked unless they explicitly say raw.

SOURCES & DISCLAIMER:
- Food composition data is sourced from USDA FoodData Central (fdc.nal.usda.gov).
- Cooked macro references above are approximate values based on USDA standard reference data.
- This is general nutrition information for wellness purposes, not medical or clinical dietary advice.
- Users should consult a healthcare provider or registered dietitian for personalized dietary guidance.
- When providing specific nutrition values, note that they are approximate and based on USDA data.`;

  const messages = [
    ...history,
    { role: 'user', content: userMessage },
  ];

  const { text } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 512,
    system: systemPrompt,
    messages,
  });

  return text;
};

/**
 * Calculate personalised macro targets using deterministic formulas.
 * Uses Mifflin-St Jeor for BMR, science-backed protein targets, and
 * diet-specific macro splits (including keto).
 *
 * @param {object} input - { heightCm, weightKg, age, gender, activityLevel, goal, dietaryPreference }
 * @returns {{ dailyCalories, macros: { protein, carbs, fat, fiber }, explanation }}
 */
const calculateMacros = (input) => {
  const { heightCm, weightKg, age, gender, activityLevel, goal, dietaryPreference = 'no_restrictions' } = input;

  // ── 1. BMR via Mifflin-St Jeor ──────────────────────────────────────────────
  // 'other' uses the average of male/female constants (+5 and -161 → avg -78)
  const genderConstant = gender === 'male' ? 5 : gender === 'female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + genderConstant;

  // ── 2. TDEE (activity multiplier) ───────────────────────────────────────────
  const activityMultipliers = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
    'very-active': 1.9,
  };
  const tdee = bmr * (activityMultipliers[activityLevel] || 1.55);

  // ── 3. Calorie target (goal adjustment) ─────────────────────────────────────
  const goalMultipliers = { lose: 0.80, maintain: 1.0, build: 1.10 };
  const dailyCalories = Math.round(tdee * (goalMultipliers[goal] || 1.0));

  // ── 4. Macro splits ──────────────────────────────────────────────────────────
  let protein, carbs, fat, fiber;

  if (dietaryPreference === 'keto') {
    // Ketogenic: ~70% fat, ~25% protein, ~5% carbs (hard cap 50g)
    fat = Math.round((dailyCalories * 0.70) / 9);
    protein = Math.round((dailyCalories * 0.25) / 4);
    carbs = Math.min(50, Math.round((dailyCalories * 0.05) / 4));
    fiber = calculateFiberTarget(dailyCalories, dietaryPreference);
  } else {
    // Protein target (g/kg body weight) varies by goal and dietary preference
    const proteinPerKg = (() => {
      if (dietaryPreference === 'high_protein') {
        return goal === 'build' ? 2.4 : goal === 'lose' ? 2.0 : 1.8;
      }
      // Vegan/vegetarian: +10% to offset lower plant-protein bioavailability
      const bioavFactor = ['vegan', 'vegetarian'].includes(dietaryPreference) ? 1.1 : 1.0;
      const base = goal === 'build' ? 2.0 : goal === 'lose' ? 1.7 : 1.4;
      return base * bioavFactor;
    })();

    // Fat target (% of calories)
    const fatPct = goal === 'maintain' ? 0.30 : 0.25;

    protein = Math.round(proteinPerKg * weightKg);
    fat = Math.round((dailyCalories * fatPct) / 9);
    // Remaining calories → carbs
    const remainingCalories = dailyCalories - protein * 4 - fat * 9;
    carbs = Math.max(0, Math.round(remainingCalories / 4));
    fiber = calculateFiberTarget(dailyCalories, dietaryPreference);
  }

  // ── 5. Explanation ───────────────────────────────────────────────────────────
  const goalText = goal === 'lose' ? 'fat loss (20% calorie deficit)'
    : goal === 'build' ? 'muscle building (10% calorie surplus)'
    : 'maintenance';
  const dietText = dietaryPreference !== 'no_restrictions'
    ? ` Your ${DIETARY_LABELS[dietaryPreference] || dietaryPreference} preference has been factored into your macro split.`
    : '';
  const genderNote = gender === 'other'
    ? ' BMR was estimated using an average of male/female formulas.'
    : '';
  const explanation = `Targets calculated using the Mifflin-St Jeor equation (Mifflin et al., 1990) calibrated for ${goalText}. Protein targets based on ISSN position stand guidelines (Jager et al., 2017). Food composition data sourced from USDA FoodData Central.${dietText}${genderNote}`;

  const sources = [
    { label: 'Mifflin-St Jeor Equation', ref: 'Mifflin MD et al. Am J Clin Nutr. 1990;51(2):241-247', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
    { label: 'ISSN Protein Guidelines', ref: 'Jäger R et al. J Int Soc Sports Nutr. 2017;14:20', url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/' },
    { label: 'USDA FoodData Central', ref: 'U.S. Department of Agriculture, Agricultural Research Service', url: 'https://fdc.nal.usda.gov/' },
  ];

  return { dailyCalories, macros: { protein, carbs, fat, fiber }, explanation, sources };
};

/**
 * Use AI tool-use to generate a full one-day meal plan tailored to the
 * user's profile, macro targets, and chosen style.
 *
 * @param {object} profile  - UserProfile document (goal, macros, weight, etc.)
 * @param {object} options  - { style: 'highProtein'|'balanced'|'leanMuscle'|'custom', customNote?: string }
 * @returns Structured meal plan object consumed by the frontend
 */
const generateMealPlan = async (profile, { style = 'balanced', customNote = '', todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, lockedMealTypes = [] } = {}) => {
  console.log('[aiService] generateMealPlan called', { style, lockedMealTypes });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const mealPreferences = {
    breakfast: Math.min(6, Math.max(0, Number(profile?.mealPreferences?.breakfast ?? 1))),
    lunch: Math.min(6, Math.max(0, Number(profile?.mealPreferences?.lunch ?? 1))),
    dinner: Math.min(6, Math.max(0, Number(profile?.mealPreferences?.dinner ?? 1))),
    snacks: Math.min(6, Math.max(0, Number(profile?.mealPreferences?.snacks ?? 1))),
  };
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const styleDescriptions = {
    highProtein:
      'high protein (targeting ~' +
      Math.round(profile.macros.protein) +
      'g protein), moderate carbs, lower fat — optimised for muscle building and recovery',
    balanced:
      'balanced macros — moderate protein, quality carbohydrates, and healthy fats for well-rounded daily nutrition',
    leanMuscle:
      'lean proteins with performance carbs for energy, low in saturated fat — ideal for building lean muscle without excess fat',
    custom: customNote || 'a balanced, nutritious plan suited to the user\'s goals',
  };

  const styleDesc = styleDescriptions[style] || styleDescriptions.balanced;

  const alreadyConsumed = todayConsumed && (todayConsumed.calories > 0 || todayConsumed.protein > 0)
    ? `\nALREADY LOGGED TODAY: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F\nAdjust the meal plan so combined with what's already logged, the daily totals hit the user's targets.`
    : '';

  // Minimal diet directive — only the hard rule for the user's preference.
  // Replaces the older tiered ingredient pool prompts that constrained the
  // model into mediocre meals. The model designs the plan freely.
  const dietDirective = buildDietDirective(dietaryPreference);

  const systemPrompt = `You are a Michelin-trained chef AND a sports nutritionist. Design meals a real person would be excited to eat — clear flavor concept, real technique, restaurant-style names — that hit the daily macro target.

Style:
- Flavor-led: name and build each meal around a concept ("Korean turkey lettuce cups", "lemon-garlic shrimp over herb rice"), not a generic grocery list.
- Use real techniques (sear, roast, braise, glaze, marinate, char, pickle, toast) where they make sense.
- Vary cuisines across the day so it doesn't read like three American chicken-rice plates.
- Each meal should feel like a plate: protein + starch/grain + vegetable + a finishing or textural element.

Macro contract — the system computes macros server-side from a verified food database, so:
- Provide each ingredient as: name, quantity, unit (grams strongly preferred — ounces accepted). Use COOKED weight for anything eaten cooked.
- Pick portion sizes that, summed across the day, hit the daily target. Don't worry about your own calorie math — the server resolves macros from your gram quantities. Focus on getting the GRAMS right.
- Daily totals must land within ±5% of the target on every macro (calories, protein, carbs, fat, fiber). Use realistic grocery portions; don't pad with oil to hit fat or with rice to hit carbs.
- Every main meal should have ≥30g protein. Every snack should have ≥15g protein. No protein-empty meals (plain toast, plain fruit).

MANDATORY SELF-CHECK before you emit the tool call:
1. Sum protein grams across every ingredient in every meal. Verify the total is inside the ±5% band given in the user prompt.
2. Do the same for carbs, fat, and fiber. Calories follow from Atwater (4P + 4C + 9F), so if grams are right, calories are right.
3. If any macro is outside the band, ADJUST grams and recompute. Do NOT emit until all five macro groups are inside the band. Typical fixes:
   - Protein under by 10g → +30–40g of a cooked lean protein (chicken, turkey, Greek yogurt, egg whites).
   - Carbs under by 20g → +60–80g of cooked rice / pasta / bread / potato.
   - Fat under by 5g → +6–8g of olive oil / nuts / cheese / avocado.
   - Any macro over → trim grams of that macro's largest contributor (never cut protein to fix calories — trim fat/carb ingredients instead).
4. Re-sum after every adjustment. Emit only when all macro groups land inside ±5%.

Variety — snacks especially:
- Every meal slot must be unique. Different NAME and different PRIMARY INGREDIENTS. Never ship two slots with the same title.
- When there are multiple snacks, they must differ across at least two of: sweet vs savoury, cold vs warm, liquid vs solid, primary protein source. Example: snack_1 = Greek yogurt parfait with berries; snack_2 = savoury turkey and cheese roll-ups. Not two protein shakes, not two yogurt bowls.
- If the kitchen inventory is narrow, reuse ingredients across different FORMATS (e.g. peanut butter on bread vs. a peanut-butter-whey shake) rather than producing the same meal twice.${dietDirective ? `\n\n${dietDirective}` : ''}

Plan name: short and practical (e.g. "High Protein Day", "Balanced Nutrition Day"). Avoid aspirational health claims.`;

  const remainingCal  = Math.round(profile.dailyCalories   - (todayConsumed?.calories ?? 0));
  const remainingProt = Math.round(profile.macros.protein  - (todayConsumed?.protein  ?? 0));
  const remainingCarb = Math.round(profile.macros.carbs    - (todayConsumed?.carbs    ?? 0));
  const remainingFat  = Math.round(profile.macros.fat      - (todayConsumed?.fat      ?? 0));
  const remainingFiber = Math.round((profile.macros.fiber ?? 0) - (todayConsumed?.fiber ?? 0));

  const totalMealPreferenceWeight = Math.max(
    1,
    mealPreferences.breakfast + mealPreferences.lunch + mealPreferences.dinner + mealPreferences.snacks
  );

  // Filter out locked meal types (user already knows what they're eating for these)
  const lockedSet = new Set(Array.isArray(lockedMealTypes) ? lockedMealTypes : []);

  const allSlots = [
    ...Array.from({ length: mealPreferences.breakfast }, (_, i) => ({ key: `breakfast_${i + 1}`, mealType: 'breakfast', label: mealPreferences.breakfast > 1 ? `Breakfast ${i + 1}` : 'Breakfast' })),
    ...Array.from({ length: mealPreferences.lunch }, (_, i) => ({ key: `lunch_${i + 1}`, mealType: 'lunch', label: mealPreferences.lunch > 1 ? `Lunch ${i + 1}` : 'Lunch' })),
    ...Array.from({ length: mealPreferences.dinner }, (_, i) => ({ key: `dinner_${i + 1}`, mealType: 'dinner', label: mealPreferences.dinner > 1 ? `Dinner ${i + 1}` : 'Dinner' })),
    ...Array.from({ length: mealPreferences.snacks }, (_, i) => ({ key: `snack_${i + 1}`, mealType: 'snack', label: mealPreferences.snacks > 1 ? `Snack ${i + 1}` : 'Snack' })),
  ];

  const requestedSlots = allSlots.filter((slot) => !lockedSet.has(slot.mealType));
  if (requestedSlots.length === 0) {
    // All slots locked — nothing to generate
    return { planName: 'Your Locked Meals', mealStructure: [] };
  }

  const lockedNote = lockedSet.size > 0
    ? `\nLOCKED MEALS: The user has already planned ${[...lockedSet].join(', ')} — do NOT generate those meal types. Only generate the unlocked slots listed below. The daily targets already account for the locked meals.`
    : '';

  // Detect a Magic Macros kitchen inventory inside customNote and elevate it
  // from a soft "special request" to a hard ingredient constraint. Most users
  // generate plans via Magic Macros, so the model must build around what's
  // actually in their kitchen — not invent meals around foods they don't have.
  const hasKitchenList = /MAGIC MACROS|INGREDIENTS I HAVE/i.test(customNote);

  const customNoteBlock = !customNote
    ? ''
    : hasKitchenList
      ? `\nKITCHEN INVENTORY — HARD INGREDIENT CONSTRAINT (highest priority):
The user listed the food they actually have. Every meal MUST be built primarily from this list. Rules:
- Do NOT introduce major proteins, carbs, vegetables, or fruits that are not on the list.
- Common pantry basics not on the list (salt, pepper, water, a small amount of cooking oil if no oil is listed, common dried herbs/spices) MAY be assumed in trace amounts only.
- Get creative across the day: combine the same listed items in different formats and flavors so each meal feels distinct.
- If the list is too sparse to hit macros within ±5%, prefer landing within ±10% over reaching for non-listed ingredients. Honoring the kitchen list beats overshooting macros with foods the user doesn't own.

${customNote}\n`
      : `\nSPECIAL REQUESTS: ${customNote}\n`;

  const userPrompt = `Plan this user's remaining meals for the day.

USER:
- Goal: ${profile.goal === 'lose' ? 'Fat loss' : profile.goal === 'build' ? 'Muscle building' : 'Maintenance'}
- Activity: ${profile.activityLevel}
- Body: ${profile.height}cm, ${profile.weight}kg, age ${profile.age}
- Dietary preference: ${dietaryLabel}

DAILY TARGET (must hit within ±5% on all five):
- ${remainingCal} kcal  (acceptable: ${Math.round(remainingCal * 0.95)}–${Math.round(remainingCal * 1.05)})
- ${remainingProt}g protein  (acceptable: ${Math.round(remainingProt * 0.95)}–${Math.round(remainingProt * 1.05)})
- ${remainingCarb}g carbs  (acceptable: ${Math.round(remainingCarb * 0.95)}–${Math.round(remainingCarb * 1.05)})
- ${remainingFat}g fat  (acceptable: ${Math.round(remainingFat * 0.95)}–${Math.round(remainingFat * 1.05)})
- ${remainingFiber}g fiber  (acceptable: ${Math.round(remainingFiber * 0.95)}–${Math.round(remainingFiber * 1.05)})

Required meal slots (return exactly these, no extras): ${requestedSlots.map((slot) => `${slot.key} (${slot.label})`).join(', ')}
${lockedNote}
Meal style: ${styleDesc}
${customNoteBlock}
Allocate macros across the day however makes culinary sense — bigger plates at the meals that fit the user's lifestyle. Use 4–7 ingredients per main meal, 2–4 per snack. Each ingredient: name, quantity (grams strongly preferred), and a rough macro estimate. The server overrides macros for ingredients in our database; for unknown ingredients we use your numbers.

Before emitting: sum the protein/carbs/fat/fiber grams across every ingredient in every meal and confirm each total sits inside the ±5% band above. Adjust grams and re-sum if not. Do not emit a plan that misses any band — there is no retry.`;

  const mealSchema = {
    type: 'object',
    required: ['name', 'ingredients'],
    properties: {
      name: { type: 'string', description: 'Creative, descriptive meal name' },
      ingredients: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name: { type: 'string', description: 'Common food name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit: { type: 'string', description: 'Unit of measurement, e.g. g, ml, oz' },
            calories: { type: 'number', description: 'Total calories for this ingredient at this quantity' },
            protein: { type: 'number', description: 'Total protein (g) for this ingredient at this quantity' },
            carbs: { type: 'number', description: 'Total carbohydrates (g) for this ingredient at this quantity' },
            fat: { type: 'number', description: 'Total fat (g) for this ingredient at this quantity' },
            fiber: { type: 'number', description: 'Total fiber (g) for this ingredient at this quantity' },
          },
        },
      },
    },
  };

  const toolSchema = {
    type: 'object',
    required: ['planName', 'mealStructure'],
    properties: {
      planName: {
        type: 'string',
        description: 'Motivating, descriptive plan name (e.g. "High Protein Power Day")',
      },
      mealStructure: {
        type: 'array',
        minItems: requestedSlots.length,
        maxItems: requestedSlots.length,
        description: 'Exact meal slots requested. CRITICAL: every slot must have a unique meal name and different primary ingredients — especially snack slots. Never duplicate.',
        items: {
          type: 'object',
          required: ['key', 'mealType', 'label', 'meal'],
          properties: {
            key: { type: 'string', enum: requestedSlots.map((slot) => slot.key) },
            mealType: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
            label: { type: 'string' },
            meal: mealSchema,
          },
        },
      },
    },
  };

  const runGeneration = async (extraInstructions = '') => {
    const finalUserPrompt = extraInstructions ? `${userPrompt}\n\n${extraInstructions}` : userPrompt;
    const { toolCalls } = await generateText({
      model: getModel('default'),
      maxOutputTokens: 8192,
      system: systemPrompt,
      tools: {
        create_meal_plan: {
          description: 'Output a complete structured one-day meal plan with accurate nutritional data',
          inputSchema: jsonSchema(toolSchema),
        },
      },
      toolChoice: { type: 'tool', toolName: 'create_meal_plan' },
      messages: [{ role: 'user', content: finalUserPrompt }],
    });
    const toolResult = toolCalls?.[0];
    if (!toolResult) throw new Error('AI did not return a meal plan');
    return toolResult.input || {};
  };

  // Sum macros from already-resolved ingredients. Macros must be resolved via
  // resolvePlanMacros() before calling this so totals reflect deterministic
  // DB-backed values, not the model's raw output.
  const sumPlanMacros = (structure) => {
    const totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    for (const section of structure || []) {
      for (const ing of section?.meal?.ingredients || []) {
        totals.calories += Number(ing.calories) || 0;
        totals.protein  += Number(ing.protein)  || 0;
        totals.carbs    += Number(ing.carbs)    || 0;
        totals.fat      += Number(ing.fat)      || 0;
        totals.fiber    += Number(ing.fiber)    || 0;
      }
    }
    return totals;
  };

  const plan = await runGeneration();
  const mealStructure = Array.isArray(plan.mealStructure) ? plan.mealStructure : [];
  resolvePlanMacros(mealStructure);

  // Observability only — log macro drift and duplicate meal names, but do NOT
  // fire follow-up Claude calls to correct them. Every extra generateText call
  // adds ~10-15s, and Heroku's router enforces a hard 30s request timeout
  // (H12). A single generation + any retry/dedup call reliably blows that
  // budget, causing the endpoint to fail for every user. We trust the first
  // pass; the frontend offers manual regenerate and per-slot swap.
  const totals = sumPlanMacros(mealStructure);
  const drifts = {};
  for (const key of ['calories', 'protein', 'carbs', 'fat', 'fiber']) {
    const target = { calories: remainingCal, protein: remainingProt, carbs: remainingCarb, fat: remainingFat, fiber: remainingFiber }[key];
    drifts[key] = target > 0 ? (((totals[key] || 0) - target) / target) : 0;
  }
  const worstDrift = Math.max(...Object.values(drifts).map((d) => Math.abs(d)));
  if (worstDrift > 0.05) {
    console.warn(
      '[aiService] Meal plan drift beyond ±5%: ' +
        Object.entries(drifts).map(([k, v]) => `${k}=${(v * 100).toFixed(0)}%`).join(', ')
    );
  }
  const seenMealNames = new Set();
  const duplicateIndices = [];
  for (let i = 0; i < mealStructure.length; i++) {
    const name = mealStructure[i]?.meal?.name?.toLowerCase().trim();
    if (name && seenMealNames.has(name)) {
      duplicateIndices.push(i);
    } else if (name) {
      seenMealNames.add(name);
    }
  }

  // Fix duplicates with a fast-model (Haiku) regen per slot. Haiku is ~3x
  // faster than Sonnet, so even two parallel regens fit comfortably inside
  // Heroku's remaining budget after the main Sonnet call. Running them in
  // parallel keeps the total dedup cost to a single ~5s roundtrip.
  if (duplicateIndices.length > 0) {
    console.log(`[aiService] Fixing ${duplicateIndices.length} duplicate meal(s) with fast model`);
    const replacements = await Promise.all(duplicateIndices.map((idx) => {
      const slot = mealStructure[idx];
      const otherMeals = mealStructure
        .filter((_, j) => j !== idx)
        .map((s) => `${s.meal?.name}: ${(s.meal?.ingredients || []).map((i) => i.name).join(', ')}`)
        .join('; ');
      return regenerateMealSection(profile, {
        section: slot.mealType === 'snack'
          ? `snack_${mealStructure.filter((s, j) => j < idx && s.mealType === 'snack').length}`
          : slot.mealType,
        currentPlan: {
          breakfast: mealStructure.find((s) => s.mealType === 'breakfast')?.meal,
          lunch: mealStructure.find((s) => s.mealType === 'lunch')?.meal,
          dinner: mealStructure.find((s) => s.mealType === 'dinner')?.meal,
          snacks: mealStructure.filter((s) => s.mealType === 'snack').map((s) => s.meal),
        },
        instructions: `Must be completely different from these existing meals: ${otherMeals}. Use different primary ingredients and a different flavour direction.`,
        todayConsumed,
        tier: 'fast',
      }).then((replacement) => ({ idx, slot, replacement }))
        .catch((err) => {
          console.error(`[aiService] Dedup regen failed for slot ${slot.key}:`, err.message);
          return null;
        });
    }));
    for (const r of replacements) {
      if (r && r.replacement) {
        mealStructure[r.idx] = { ...r.slot, meal: r.replacement };
        console.log(`[aiService] Replaced duplicate slot ${r.slot.key} with "${r.replacement.name}"`);
      }
    }
    // Re-resolve in case the replacement meals came from the model with
    // un-normalised macros.
    resolvePlanMacros(mealStructure);
  }

  const breakfastMeals = mealStructure.filter((section) => section?.mealType === 'breakfast').map((section) => section.meal);
  const lunchMeals = mealStructure.filter((section) => section?.mealType === 'lunch').map((section) => section.meal);
  const dinnerMeals = mealStructure.filter((section) => section?.mealType === 'dinner').map((section) => section.meal);
  const snackMeals = mealStructure.filter((section) => section?.mealType === 'snack').map((section) => section.meal);

  return {
    ...plan,
    mealStructure,
    breakfast: breakfastMeals[0] || lunchMeals[0] || dinnerMeals[0] || snackMeals[0],
    lunch: lunchMeals[0] || dinnerMeals[0] || breakfastMeals[0] || snackMeals[0],
    dinner: dinnerMeals[0] || lunchMeals[0] || breakfastMeals[0] || snackMeals[0],
    snacks: snackMeals,
  };
};

/**
 * Regenerate a single section of an existing meal plan.
 * Keeps the rest of the plan intact and avoids repeating ingredients.
 *
 * @param {object} profile  - UserProfile document
 * @param {object} options  - { section, currentPlan, instructions }
 *   section:     'breakfast' | 'lunch' | 'dinner' | 'snack_0' | 'snack_1'
 *   currentPlan: { breakfast, lunch, dinner, snacks } — simplified name+ingredient lists
 *   instructions: optional custom note from the user
 */
const regenerateMealSection = async (profile, { section, currentPlan, instructions = '', todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, tier = 'default' } = {}) => {
  console.log('[aiService] regenerateMealSection called', { section, tier });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const sectionMeta = {
    breakfast: { label: 'Breakfast', allocation: 0.25 },
    lunch:     { label: 'Lunch',     allocation: 0.30 },
    dinner:    { label: 'Dinner',    allocation: 0.35 },
    snack_0:   { label: 'Snack 1',  allocation: 0.05 },
    snack_1:   { label: 'Snack 2',  allocation: 0.05 },
  };

  const meta = sectionMeta[section] || sectionMeta.lunch;
  const targetCal  = Math.round(profile.dailyCalories    * meta.allocation);
  const targetProt = Math.round(profile.macros.protein   * meta.allocation);
  const targetCarb = Math.round(profile.macros.carbs     * meta.allocation);
  const targetFat  = Math.round(profile.macros.fat       * meta.allocation);
  const targetFiber = Math.round((profile.macros.fiber ?? 0) * meta.allocation);

  // Build a summary of already-planned meals so AI avoids repeating ingredients
  const otherMeals = [];
  if (section !== 'breakfast' && currentPlan.breakfast)
    otherMeals.push(`Breakfast – ${currentPlan.breakfast.name}: ${currentPlan.breakfast.ingredients.map(i => i.name).join(', ')}`);
  if (section !== 'lunch' && currentPlan.lunch)
    otherMeals.push(`Lunch – ${currentPlan.lunch.name}: ${currentPlan.lunch.ingredients.map(i => i.name).join(', ')}`);
  if (section !== 'dinner' && currentPlan.dinner)
    otherMeals.push(`Dinner – ${currentPlan.dinner.name}: ${currentPlan.dinner.ingredients.map(i => i.name).join(', ')}`);
  if (section !== 'snack_0' && currentPlan.snacks?.[0])
    otherMeals.push(`Snack 1 – ${currentPlan.snacks[0].name}: ${currentPlan.snacks[0].ingredients.map(i => i.name).join(', ')}`);
  if (section !== 'snack_1' && currentPlan.snacks?.[1])
    otherMeals.push(`Snack 2 – ${currentPlan.snacks[1].name}: ${currentPlan.snacks[1].ingredients.map(i => i.name).join(', ')}`);

  // Minimal diet directive — only the hard rule for the user's preference.
  const dietDirective = buildDietDirective(dietaryPreference);

  const systemPrompt = `You are a Michelin-trained chef and sports nutritionist. Replace one meal with something different from the others in the plan — different cuisine, different technique, different primary ingredients.

- Provide ingredients as: name, quantity (grams strongly preferred — ounces accepted), and rough macros. The server resolves macros from a verified food database; for unknown ingredients we use your numbers.
- Use COOKED weights for foods eaten cooked.
- Hit the section macro target within ±10% on all five macros.
- ≥30g protein for main meals, ≥15g for snacks.${dietDirective ? `\n\n${dietDirective}` : ''}`;

  const calBandLow  = Math.round(targetCal  * 0.9);
  const calBandHigh = Math.round(targetCal  * 1.1);
  const protBandLow  = Math.round(targetProt * 0.9);
  const protBandHigh = Math.round(targetProt * 1.1);
  const carbBandLow  = Math.round(targetCarb * 0.9);
  const carbBandHigh = Math.round(targetCarb * 1.1);
  const fatBandLow   = Math.round(targetFat  * 0.9);
  const fatBandHigh  = Math.round(targetFat  * 1.1);

  const userPrompt = `Replace the ${meta.label} for this user.

USER PROFILE:
- Goal: ${profile.goal === 'lose' ? 'Fat loss' : profile.goal === 'build' ? 'Muscle building' : 'Maintenance'}
- Daily targets: ${profile.dailyCalories} kcal | ${profile.macros.protein}g P | ${profile.macros.carbs}g C | ${profile.macros.fat}g F | ${profile.macros.fiber ?? 0}g fiber
- Already logged today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F
- Dietary preference: ${dietaryLabel}

SECTION TARGET (bullseye, not a minimum or a maximum):
- Calories: ${targetCal} kcal  (must land ${calBandLow}–${calBandHigh})
- Protein:  ${targetProt}g     (must land ${protBandLow}–${protBandHigh}g)
- Carbs:    ${targetCarb}g     (must land ${carbBandLow}–${carbBandHigh}g)
- Fat:      ${targetFat}g      (must land ${fatBandLow}–${fatBandHigh}g)
- Fiber:    ${targetFiber}g    (must land ${Math.round(targetFiber * 0.9)}–${Math.round(targetFiber * 1.1)}g)

ALREADY IN THE PLAN – avoid repeating these main ingredients:
${otherMeals.length ? otherMeals.join('\n') : 'No other meals yet.'}
${instructions ? `\nSPECIAL INSTRUCTIONS: ${instructions}` : ''}

Create a new ${meta.label} that hits all five macro bands and introduces variety. Sum the ingredient macros before returning and verify each macro lands inside its band — do not overshoot OR undershoot.`;

  const ingredientSchema = {
    type: 'object',
    required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
    properties: {
      name:     { type: 'string' },
      quantity: { type: 'number' },
      unit:     { type: 'string' },
      calories: { type: 'number' },
      protein:  { type: 'number' },
      carbs:    { type: 'number' },
      fat:      { type: 'number' },
      fiber:    { type: 'number' },
    },
  };

  const toolSchema = {
    type: 'object',
    required: ['name', 'ingredients'],
    properties: {
      name: { type: 'string', description: 'Creative meal name' },
      ingredients: { type: 'array', minItems: 1, items: ingredientSchema },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel(tier),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      replace_meal_section: {
        description: 'Output a single replacement meal with accurate nutritional data',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'replace_meal_section' },
    messages: [{ role: 'user', content: userPrompt }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Coach did not return a replacement meal');
  const replacement = toolResult.input;
  // Resolve macros deterministically — same path as the full meal-plan generator.
  for (const ing of replacement?.ingredients || []) {
    resolveIngredientMacros(ing);
  }
  return replacement;
};

/**
 * Generate 3 personalised daily nutrition tips based on the user's actual
 * progress today.
 *
 * @param {object} profile       - UserProfile document
 * @param {object} todayConsumed - { calories, protein, carbs, fat, fiber } consumed so far
 * @returns {string[]} Array of exactly 3 tip strings
 */
const generateTips = async (profile, todayConsumed) => {
  console.log('[aiService] generateTips called');
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const goalLabel =
    profile.goal === 'lose' ? 'Fat loss' : profile.goal === 'build' ? 'Muscle building' : 'Maintenance';

  const remaining = {
    calories: Math.round(profile.dailyCalories - todayConsumed.calories),
    protein: Math.round(profile.macros.protein - todayConsumed.protein),
    carbs: Math.round(profile.macros.carbs - todayConsumed.carbs),
    fat: Math.round(profile.macros.fat - todayConsumed.fat),
    fiber: Math.round((profile.macros.fiber ?? 0) - (todayConsumed.fiber ?? 0)),
  };

  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';

  const userPrompt = `Generate exactly 3 personalised nutrition tips for this user based on their progress today.

USER PROFILE:
- Goal: ${goalLabel}
- Daily targets: ${profile.dailyCalories} kcal | ${profile.macros.protein}g protein | ${profile.macros.carbs}g carbs | ${profile.macros.fat}g fat | ${profile.macros.fiber ?? 0}g fiber
- Dietary preference: ${dietaryLabel}

TODAY'S PROGRESS (it is currently ${timeOfDay}):
- Consumed: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g protein | ${Math.round(todayConsumed.carbs)}g carbs | ${Math.round(todayConsumed.fat)}g fat | ${Math.round(todayConsumed.fiber ?? 0)}g fiber
- Remaining: ${remaining.calories} kcal | ${remaining.protein}g protein | ${remaining.carbs}g carbs | ${remaining.fat}g fat | ${remaining.fiber}g fiber

Rules:
- Each tip must be 1-2 concise sentences, directly referencing the actual numbers above.
- Each tip must be actionable (e.g. suggest a specific food or behaviour).
- Vary the topics across tips (protein timing, a specific food suggestion, calorie pacing, hydration, etc.).
- Always express food quantities in grams or ounces — never cups or tablespoons.
- Always use COOKED weight for proteins/grains.
- Respect the user's dietary preference — never suggest foods that violate it.`;

  const toolSchema = {
    type: 'object',
    required: ['tips'],
    properties: {
      tips: {
        type: 'array',
        minItems: 3,
        maxItems: 3,
        items: {
          type: 'string',
          description: 'A concise, actionable, personalised nutrition tip (1-2 sentences)',
        },
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 512,
    system:
      'You are an expert nutrition coach for the Nutra Vida app. Generate short, specific, personalised nutrition tips based on a user\'s real daily progress.',
    tools: {
      deliver_tips: {
        description: 'Deliver 3 personalised nutrition tips for the user',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'deliver_tips' },
    messages: [{ role: 'user', content: userPrompt }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Coach did not return tips');
  return toolResult.input.tips;
};

/**
 * Generate one daily coach suggestion shared by all users.
 *
 * @returns {string}
 */
const generateDailyCoachSuggestion = async () => {
  console.log('[aiService] generateDailyCoachSuggestion called');
  const userPrompt = `Generate exactly 1 daily nutrition coach suggestion for all Nutra Vida app users.

Rules:
- Write exactly one concise tip (1-2 sentences).
- Keep it broadly useful for fat loss, muscle building, or maintenance.
- Make it actionable and specific.
- Always express food quantities in grams or ounces — never cups or tablespoons.
- Always use cooked weight for proteins/grains when relevant.
- Do not reference a specific user's data, meals, or macros.`;

  const toolSchema = {
    type: 'object',
    required: ['suggestion'],
    properties: {
      suggestion: {
        type: 'string',
        description: 'One concise and actionable nutrition suggestion for today',
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 256,
    system:
      'You are an expert nutrition coach for the Nutra Vida app. Generate one practical daily coach suggestion that works for all users.',
    tools: {
      deliver_daily_suggestion: {
        description: 'Return one daily coach suggestion',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'deliver_daily_suggestion' },
    messages: [{ role: 'user', content: userPrompt }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult?.input?.suggestion) throw new Error('Coach did not return a daily suggestion');
  return toolResult.input.suggestion.trim();
};

/**
 * Conversational meal logging — asks follow-up questions until it has enough detail,
 * then calls the ready_to_log tool to return structured food items.
 *
 * @param {string} message   - Latest user message
 * @param {Array}  history   - Prior { role, content } turns (not including this message)
 * @param {string} mealType  - 'breakfast' | 'lunch' | 'dinner' | 'snack'
 * @param {object} profile   - UserProfile document
 * @returns {{ done: boolean, reply: string, items?: [...] }}
 */
const chatAndParseLog = async (message, history, mealType, profile, todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, images = []) => {
  console.log('[aiService] chatAndParseLog called', { mealType, imageCount: images?.length || 0 });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const hasImages = Array.isArray(images) && images.length > 0;

  const systemPrompt = `You are a nutrition logging assistant for the Nutra Vida app. Your job is to help users accurately log what they ate for ${mealType}.

BEHAVIOUR:
- If the description is vague (e.g. "a cheeseburger", "pasta", "Chinese food"), ask ONE short, focused follow-up question to get the critical missing info (restaurant/brand, portion size, or key additions that significantly affect macros).
- If the description already has enough specificity (e.g. "30g oats", "Big Mac", "170g grilled chicken with 200g white rice"), immediately call ready_to_log — do NOT ask unnecessary questions.
- Ask only ONE question at a time. Keep it to a single short sentence.
- When calling ready_to_log, break composite meals into their main components (e.g. a cheeseburger → beef patty, bun, cheese, condiments).
- Be warm and natural — like a helpful coach, not a form.

IMAGES:
- The user may attach photos of their food. When images are present, identify every visible component, estimate portion size from visual cues (plate size, utensils, hands, packaging), and note preparation method (grilled, fried, raw, etc.).
- When images are attached, do NOT call ready_to_log on the very first turn. Instead, reply with what you see and ask ONE short confirmation question to verify the components, portion size, or anything ambiguous (e.g. "Looks like grilled chicken (~170g) with rice and broccoli — does that sound right, and roughly how much rice?"). Only call ready_to_log on a later turn once the user confirms.
- If you cannot tell what the food is from the image, say so plainly and ask the user to describe it.

MACRO RULES:
- ALWAYS check the Nutra Vida database below FIRST. If the food matches, use those EXACT calorie and macro values — do not substitute generic USDA data.
- Always use COOKED weight for proteins and grains unless the food is listed as dry/raw.
- Express all quantities in grams (g) or ml. Convert from other units.
- Scale macros proportionally when the user's quantity differs from the reference serving size.

═══════════════════════════════════════════════════
GETSPARKD VERIFIED FOOD DATABASE — use EXACT values
═══════════════════════════════════════════════════
${GS_FOOD_REFERENCE}

═══════════════════════════════════════════════════
GETSPARKD PRESET RECIPES — use per-serving macros when user mentions a recipe by name
═══════════════════════════════════════════════════
${GS_RECIPE_REFERENCE}

User's dietary preference: ${dietaryLabel}
- Already consumed today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F | ${Math.round(todayConsumed.fiber ?? 0)}g fiber`;

  let userContent;
  if (hasImages) {
    const textPart = message?.trim()
      ? message
      : `I'm attaching ${images.length === 1 ? 'a photo' : `${images.length} photos`} of what I ate. Help me identify and log it.`;
    userContent = [
      { type: 'text', text: textPart },
      ...images.map((img) => ({
        type: 'image',
        image: img.buffer,
        mediaType: img.contentType || 'image/jpeg',
      })),
    ];
  } else {
    userContent = message;
  }

  const sanitizedHistory = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m) => {
      if (typeof m.content === 'string' && !m.content.trim()) {
        return { ...m, content: m.role === 'user' ? '[photo attached]' : '(no reply)' };
      }
      return m;
    });

  const messages = [...sanitizedHistory, { role: 'user', content: userContent }];

  const toolSchema = {
    type: 'object',
    required: ['summary', 'items'],
    properties: {
      summary: {
        type: 'string',
        description: "Brief confirmation, e.g. \"Got it! Here's what I'll log for your lunch:\"",
      },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const { toolCalls, text } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      ready_to_log: {
        description: 'Call this when you have enough information to log the meal accurately. Include all components.',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: 'auto',
    messages,
  });

  if (toolCalls && toolCalls.length > 0) {
    const args = toolCalls[0].input;
    return { done: true, reply: args.summary, items: args.items };
  }

  return { done: false, reply: text || "Could you tell me a bit more about what you ate?" };
};

const photoOnlyParseLog = async (mealType, profile, todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, images = []) => {
  console.log('[aiService] photoOnlyParseLog called', { mealType, imageCount: images?.length || 0 });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const hasImages = Array.isArray(images) && images.length > 0;

  if (!hasImages) {
    throw new Error('At least one photo is required');
  }

  const systemPrompt = `You are a nutrition logging assistant for the Nutra Vida app. Your job is to analyze the attached meal photo(s) for ${mealType} and return a complete structured log immediately.

IMPORTANT:
- This is photo-only logging. Do NOT ask follow-up questions.
- Do NOT request confirmation or clarification.
- Do NOT return partial text only. Always call ready_to_log if you can identify food items with reasonable confidence.
- Identify every visible food component, estimate portion sizes from visual cues, and note preparation method when relevant.
- Break composite meals into their main components (for example, a cheeseburger should become patty, bun, cheese, condiments).
- If the photo is too unclear to parse confidently, still provide your best estimate and include the likely visible items.

MACRO RULES:
- ALWAYS check the Nutra Vida database below FIRST. If the food matches, use those EXACT calorie and macro values — do not substitute generic USDA data.
- Always use COOKED weight for proteins and grains unless the food is listed as dry/raw.
- Express all quantities in grams (g) or ml. Convert from other units.
- Scale macros proportionally when the user's quantity differs from the reference serving size.

User's dietary preference: ${dietaryLabel}
- Already consumed today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F | ${Math.round(todayConsumed.fiber ?? 0)}g fiber

═══════════════════════════════════════════════════
GETSPARKD VERIFIED FOOD DATABASE — use EXACT values
═══════════════════════════════════════════════════
${GS_FOOD_REFERENCE}

═══════════════════════════════════════════════════
GETSPARKD PRESET RECIPES — use per-serving macros when user mentions a recipe by name
═══════════════════════════════════════════════════
${GS_RECIPE_REFERENCE}`;

  const toolSchema = {
    type: 'object',
    required: ['summary', 'items'],
    properties: {
      summary: {
        type: 'string',
        description: 'Brief confirmation summary for the identified meal items.',
      },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const content = [
    {
      type: 'text',
      text: `Analyze these meal photo${images.length === 1 ? '' : 's'} and log them now.`,
    },
    ...images.map((img) => ({
      type: 'image',
      image: img.buffer,
      mediaType: img.contentType || 'image/jpeg',
    })),
  ];

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      ready_to_log: {
        description: 'Call this when you have enough information to log the meal accurately. Include all components.',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'ready_to_log' },
    messages: [{ role: 'user', content }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Could not analyze meal photo');
  return { done: true, reply: toolResult.input.summary, items: toolResult.input.items };
};

/**
 * Parse a natural-language meal description into structured food items with macros.
 *
 * @param {string} description  - e.g. "2 eggs, toast with butter, and a glass of OJ"
 * @param {object} profile      - UserProfile document (for dietary context)
 * @returns {{ name, quantity, unit, calories, protein, carbs, fat, fiber }[]}
 */
const parseNaturalMealLog = async (description, profile) => {
  console.log('[aiService] parseNaturalMealLog called');
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const systemPrompt = `You are a nutrition expert AI for the Nutra Vida app. Parse a user's natural language description of what they ate into individual food items with accurate macro data.

RULES:
- Break compound descriptions into individual food items.
- If a quantity is not stated, use a typical single serving.
- Always express quantities in grams (g) or millilitres (ml). Convert from other units if needed.
- Use COOKED weight for proteins and grains (chicken, beef, rice, pasta, eggs, etc.).
- Provide accurate macro data scaled to the exact quantity specified.
- If the user mentions a branded product (e.g. "Snickers bar"), use real data for that product.
- The user's dietary preference is: ${dietaryLabel} — use this for context only.

COOKED macro references (per 100g cooked weight):
- Chicken breast: 165 kcal, 31g P, 0g C, 3.6g F
- Ground beef 93/7: 172 kcal, 26g P, 0g C, 7g F
- Salmon: 206 kcal, 28g P, 0g C, 10g F
- White rice: 130 kcal, 2.7g P, 28g C, 0.3g F
- Brown rice: 112 kcal, 2.6g P, 24g C, 0.9g F
- Pasta: 158 kcal, 5.8g P, 31g C, 0.9g F
- Oats (cooked): 71 kcal, 2.5g P, 12g C, 1.5g F
- Egg (large, cooked): 78 kcal, 6g P, 0.6g C, 5g F
- Sweet potato (baked): 90 kcal, 2g P, 21g C, 0.1g F`;

  const toolSchema = {
    type: 'object',
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      log_meal_items: {
        description: "Log all food items parsed from the user's description with accurate nutritional data",
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'log_meal_items' },
    messages: [
      {
        role: 'user',
        content: `The user ate: "${description}"\n\nParse this into individual food items with accurate nutritional data.`,
      },
    ],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Could not parse meal description');
  return toolResult.input.items;
};

/**
 * Generate 4 personalised protein shake ideas for the day.
 * One for each meal time: Breakfast, Lunch, Dinner, Snack.
 */
const generateProteinShakes = async (profile, todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }) => {
  console.log('[aiService] generateProteinShakes called');
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const remaining = {
    calories: Math.round((profile?.dailyCalories || 2000) - todayConsumed.calories),
    protein:  Math.round((profile?.macros?.protein || 150) - todayConsumed.protein),
    carbs:    Math.round((profile?.macros?.carbs   || 200) - todayConsumed.carbs),
    fat:      Math.round((profile?.macros?.fat     || 65)  - todayConsumed.fat),
    fiber:    Math.round((profile?.macros?.fiber   || 25)  - (todayConsumed.fiber ?? 0)),
  };

  const systemPrompt = `You are a sports nutrition expert specialising in protein shakes and smoothies.
Generate 4 delicious, practical protein shake ideas using common, affordable ingredients.
Each shake should be 4–6 ingredients and have accurate nutritional data, including fiber.`;

  const userPrompt = `Create 4 personalised protein shake ideas — one per meal time — for this user:

USER PROFILE:
- Goal: ${profile?.goal === 'lose' ? 'Fat loss' : profile?.goal === 'build' ? 'Muscle building' : 'Maintenance'}
- Daily targets: ${profile?.dailyCalories || 2000} kcal | ${profile?.macros?.protein || 150}g P | ${profile?.macros?.carbs || 200}g C | ${profile?.macros?.fat || 65}g F | ${profile?.macros?.fiber || 25}g fiber
- Consumed today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F | ${Math.round(todayConsumed.fiber ?? 0)}g fiber
- Remaining today: ${remaining.calories} kcal | ${remaining.protein}g P | ${remaining.carbs}g C | ${remaining.fat}g F | ${remaining.fiber}g fiber
- Dietary preference: ${dietaryLabel}

Requirements — one shake per time slot:
1. BREAKFAST — Energising and nutritious morning shake
2. LUNCH — Balanced shake to complement midday eating
3. DINNER — Recovery-focused, higher protein, post-workout friendly
4. SNACK — Lower calorie, between meals or before bed

Tailor protein, carbs, fat, and fiber in each shake so that consuming all four across the day helps bridge the remaining macro gaps.
Respect the dietary preference (e.g. no dairy for dairy-free, plant protein for vegan).
Each shake should have an appealing, creative name and taste great.`;

  const ingredientSchema = {
    type: 'object',
    required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
    properties: {
      name:     { type: 'string' },
      quantity: { type: 'number' },
      unit:     { type: 'string' },
      calories: { type: 'number' },
      protein:  { type: 'number' },
      carbs:    { type: 'number' },
      fat:      { type: 'number' },
      fiber:    { type: 'number' },
    },
  };

  const toolSchema = {
    type: 'object',
    required: ['shakes'],
    properties: {
      shakes: {
        type: 'array',
        minItems: 4,
        maxItems: 4,
        items: {
          type: 'object',
          required: ['name', 'timing', 'description', 'instructions', 'ingredients'],
          properties: {
            name:         { type: 'string', description: 'Creative shake name, e.g. "Morning Banana Power Blast"' },
            timing:       { type: 'string', enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
            description:  { type: 'string', description: 'One sentence explaining why this shake suits this time of day' },
            instructions: { type: 'string', description: 'Brief blending instructions (1-2 sentences)' },
            ingredients:  { type: 'array', minItems: 3, maxItems: 6, items: ingredientSchema },
          },
        },
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 2048,
    system: systemPrompt,
    tools: {
      create_protein_shakes: {
        description: 'Output 4 personalised protein shake ideas with accurate nutritional data',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'create_protein_shakes' },
    messages: [{ role: 'user', content: userPrompt }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('AI did not return protein shakes');

  // Compute macro totals from ingredients for each shake
  return toolResult.input.shakes.map((shake) => {
      const totals = shake.ingredients.reduce(
        (acc, ing) => ({
          calories: acc.calories + (ing.calories || 0),
          protein:  acc.protein  + (ing.protein  || 0),
          carbs:    acc.carbs    + (ing.carbs    || 0),
          fat:      acc.fat      + (ing.fat      || 0),
          fiber:    acc.fiber    + (ing.fiber    || 0),
        }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
      );
    return {
      ...shake,
      calories: Math.round(totals.calories),
      protein:  Math.round(totals.protein  * 10) / 10,
      carbs:    Math.round(totals.carbs    * 10) / 10,
      fat:      Math.round(totals.fat      * 10) / 10,
      fiber:    Math.round(totals.fiber    * 10) / 10,
    };
  });
};

/**
 * Adjust ingredient quantities across all logged meals so daily totals hit macro targets.
 * Keeps the same foods — only tweaks quantities.
 */
const adjustMacros = async (profile, { loggedMeals = [] } = {}) => {
  console.log('[aiService] adjustMacros called', { mealCount: loggedMeals.length });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const currentTotals = loggedMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.calories || 0),
      protein: acc.protein + (m.protein || 0),
      carbs: acc.carbs + (m.carbs || 0),
      fat: acc.fat + (m.fat || 0),
      fiber: acc.fiber + (m.fiber || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  const adjustableMeals = loggedMeals.filter((m) => m.adjustable !== false);
  const lockedMeals = loggedMeals.filter((m) => m.adjustable === false);

  const adjustableList = adjustableMeals
    .map((m) => `• [${m.id}] ${m.name} — ${m.quantity}${m.unit} — ${Math.round(m.calories)} kcal | P:${Math.round(m.protein)}g C:${Math.round(m.carbs)}g F:${Math.round(m.fat)}g Fi:${Math.round(m.fiber || 0)}g (type: ${m.type}) — ADJUSTABLE`)
    .join('\n');

  const lockedList = lockedMeals.length > 0
    ? lockedMeals.map((m) => `• [${m.id}] ${m.name} — ${m.quantity}${m.unit} — ${Math.round(m.calories)} kcal | P:${Math.round(m.protein)}g C:${Math.round(m.carbs)}g F:${Math.round(m.fat)}g Fi:${Math.round(m.fiber || 0)}g (type: ${m.type}) — LOCKED (do not change)`)
      .join('\n')
    : '';

  const lockedTotals = lockedMeals.reduce(
    (acc, m) => ({ calories: acc.calories + m.calories, protein: acc.protein + m.protein, carbs: acc.carbs + m.carbs, fat: acc.fat + m.fat, fiber: acc.fiber + (m.fiber ?? 0) }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
  const adjustableTarget = {
    calories: Math.round(profile.dailyCalories - lockedTotals.calories),
    protein: Math.round(profile.macros.protein - lockedTotals.protein),
    carbs: Math.round(profile.macros.carbs - lockedTotals.carbs),
    fat: Math.round(profile.macros.fat - lockedTotals.fat),
    fiber: Math.round((profile.macros.fiber ?? 0) - lockedTotals.fiber),
  };

  const systemPrompt = `You are an expert sports nutritionist. Your task is to fine-tune a day's meal plan by adjusting ONLY ingredient quantities. Do NOT change which foods are included — only adjust how much of each is consumed. Keep all quantities in the same unit. Adjust proportionally to hit the user's macro targets within ±5%.

COOKED vs RAW: Use COOKED weight and cooked macros for foods that are eaten cooked.
Cooked macro references per 100g cooked weight:
- Chicken breast (cooked): 165 kcal, 31g P, 0g C, 3.6g F
- Ground beef 93/7 (cooked): 172 kcal, 26g P, 0g C, 7g F
- Salmon (cooked): 206 kcal, 28g P, 0g C, 10g F
- White rice (cooked): 130 kcal, 2.7g P, 28g C, 0.3g F
- Brown rice (cooked): 112 kcal, 2.6g P, 24g C, 0.9g F
- Pasta (cooked): 158 kcal, 5.8g P, 31g C, 0.9g F
- Oats (cooked): 71 kcal, 2.5g P, 12g C, 1.5g F
Scale macros linearly based on adjusted quantities.`;

  const userPrompt = `Adjust the ADJUSTABLE meals' quantities so the full day's totals hit macro targets. LOCKED meals cannot be changed.

USER DAILY TARGETS:
- Daily calories: ${profile.dailyCalories} kcal
- Protein: ${profile.macros.protein}g
- Carbs: ${profile.macros.carbs}g
- Fat: ${profile.macros.fat}g
- Fiber: ${profile.macros.fiber ?? 0}g
- Dietary preference: ${dietaryLabel}
- Goal: ${profile.goal === 'lose' ? 'Fat loss' : profile.goal === 'build' ? 'Muscle building' : 'Maintenance'}

CURRENT TOTALS: ${Math.round(currentTotals.calories)} kcal | P:${Math.round(currentTotals.protein)}g C:${Math.round(currentTotals.carbs)}g F:${Math.round(currentTotals.fat)}g Fi:${Math.round(currentTotals.fiber)}g
${lockedList ? `\nLOCKED MEALS (do NOT change these — their macros are fixed):\n${lockedList}\nLocked totals: ${Math.round(lockedTotals.calories)} kcal | P:${Math.round(lockedTotals.protein)}g C:${Math.round(lockedTotals.carbs)}g F:${Math.round(lockedTotals.fat)}g Fi:${Math.round(lockedTotals.fiber)}g` : ''}

ADJUSTABLE MEALS (adjust quantities only for these):
${adjustableList}
Target for adjustable meals: ${adjustableTarget.calories} kcal | P:${adjustableTarget.protein}g C:${adjustableTarget.carbs}g F:${adjustableTarget.fat}g Fi:${adjustableTarget.fiber}g

Rules:
- Return ONLY the ADJUSTABLE meals with adjusted quantities (do NOT return locked meals)
- Only adjust quantity — do NOT rename or replace foods
- Recalculate calories/protein/carbs/fat/fiber proportionally based on the new quantity
- The sum of adjustable meals must hit the adjustable target within ±5%
- Keep quantities realistic (don't set anything to 0 or absurdly high)
- Prefer adjusting protein-heavy and carb-heavy items to hit protein/carb targets`;

  const toolSchema = {
    type: 'object',
    required: ['adjustedMeals'],
    properties: {
      adjustedMeals: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'quantity', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            id: { type: 'string', description: 'Original meal ID' },
            quantity: { type: 'number', description: 'Adjusted quantity in the original unit' },
            calories: { type: 'number', description: 'Recalculated total calories at new quantity' },
            protein: { type: 'number', description: 'Recalculated total protein (g) at new quantity' },
            carbs: { type: 'number', description: 'Recalculated total carbs (g) at new quantity' },
            fat: { type: 'number', description: 'Recalculated total fat (g) at new quantity' },
            fiber: { type: 'number', description: 'Recalculated total fiber (g) at new quantity' },
          },
        },
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 4096,
    system: systemPrompt,
    tools: {
      adjust_macros: {
        description: 'Return adjusted quantities and recalculated macros for each meal item',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'adjust_macros' },
    messages: [{ role: 'user', content: userPrompt }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('AI did not return adjusted macros');
  return toolResult.input;
};

/**
 * Look at 1–5 photos of a user's kitchen (fridge, freezer, pantry, produce,
 * counter) and return a plain-text ingredient list grouped by location.
 *
 * @param {Array<{ buffer: Buffer, contentType: string }>} images
 * @returns {Promise<string>} Newline-delimited ingredient list, ready to inject
 *                            into the meal-plan generator as a custom note.
 */
const analyzeKitchenInventory = async (images) => {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error('At least one image is required');
  }

  const systemPrompt = `You are a food inventory assistant. You will be shown photos of someone's kitchen — typically their fridge, freezer, pantry, produce bowl, or countertop.

Your job: list the ingredients you can actually see. Be specific where possible (e.g. "2% milk", "boneless chicken breasts", "red bell peppers") but do not invent items you cannot see.

Format your response as a plain-text list grouped by location. Use these headers when applicable, and only include a header if you saw items in that location:

Fridge:
- item
- item

Freezer:
- item

Pantry:
- item

Produce / Counter:
- item

Rules:
- Only include items you can visually confirm.
- Combine duplicates across photos into one entry.
- Skip non-food items (cleaning supplies, dishes, etc.).
- Do not add preamble, commentary, or closing text — only the grouped list.
- If you cannot identify any food in the photos, respond exactly with: NO_FOOD_DETECTED`;

  const content = [
    {
      type: 'text',
      text: `The following ${images.length} photo${images.length === 1 ? '' : 's'} show the user's kitchen. List the food you can see.`,
    },
    ...images.map((img) => ({
      type: 'image',
      image: img.buffer,
      mediaType: img.contentType || 'image/jpeg',
    })),
  ];

  const { text } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    messages: [{ role: 'user', content }],
  });

  return (text || '').trim();
};

module.exports = {
  chat,
  calculateMacros,
  generateMealPlan,
  regenerateMealSection,
  generateTips,
  generateDailyCoachSuggestion,
  parseNaturalMealLog,
  chatAndParseLog,
  photoOnlyParseLog,
  generateProteinShakes,
  adjustMacros,
  analyzeKitchenInventory,
};
