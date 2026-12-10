/**
 * Convert a diet baseline config into a concise AI system prompt block.
 *
 * The output is injected into the meal-plan generation system prompt so the AI
 * uses the user's actual ingredient pools, cooking styles, and meal templates
 * instead of generic suggestions.
 *
 * Supports the tiered hierarchy (topTier → middleTier → bottomTier) as well as
 * the legacy flat pools (housePriority / cookbookCore / expansionPool).
 */

function formatList(arr) {
  if (!arr || arr.length === 0) return 'none';
  return arr.map((s) => s.replace(/_/g, ' ')).join(', ');
}

function buildTierSection(label, description, tier) {
  if (!tier) return '';
  const lines = [`${label} — ${description}`];
  if (tier.proteins && tier.proteins.length) lines.push(`  Proteins: ${formatList(tier.proteins)}`);
  if (tier.carbs && tier.carbs.length) lines.push(`  Carbs: ${formatList(tier.carbs)}`);
  if (tier.vegetables && tier.vegetables.length) lines.push(`  Vegetables: ${formatList(tier.vegetables)}`);
  if (tier.fats && tier.fats.length) lines.push(`  Fats: ${formatList(tier.fats)}`);
  if (tier.condimentsAndExtras && tier.condimentsAndExtras.length) lines.push(`  Extras: ${formatList(tier.condimentsAndExtras)}`);
  return lines.join('\n');
}

function buildMealTemplatePrompt(templates) {
  if (!templates) return '';
  const sections = [];
  for (const [mealType, templateList] of Object.entries(templates)) {
    if (!Array.isArray(templateList) || templateList.length === 0) continue;
    const lines = templateList.map((t) => {
      const parts = [`  - ${t.name.replace(/_/g, ' ')}`];
      if (t.proteinOptions) parts.push(`    proteins: ${formatList(t.proteinOptions)}`);
      if (t.carbOptions) parts.push(`    carbs: ${formatList(t.carbOptions)}`);
      if (t.vegOptions) parts.push(`    vegs: ${formatList(t.vegOptions)}`);
      if (t.fatOptions) parts.push(`    fats: ${formatList(t.fatOptions)}`);
      return parts.join('\n');
    });
    sections.push(`${mealType.toUpperCase()} templates:\n${lines.join('\n')}`);
  }
  return sections.join('\n');
}

/**
 * Build the diet-specific prompt block for injection into the AI system prompt.
 *
 * @param {object} baseline - A diet baseline object from dietBaselines.js
 * @returns {string} Prompt text block
 */
function buildDietPrompt(baseline) {
  if (!baseline) return '';

  const { rules, ingredientHierarchy, dessertsAndSnacks, housePriority, cookbookCore, expansionPool, ingredientStrategy, mealTemplates, treatFoods, treatFoodRules } = baseline;
  const lines = [];

  lines.push('DIET BASELINE & INGREDIENT GUIDANCE:');

  // ── Rules ──
  if (rules) {
    lines.push('');
    lines.push('Protein requirements:');
    if (rules.minimumProteinGramsPerMainMeal) {
      lines.push(`- Every main meal (breakfast, lunch, dinner) must contain at least ${rules.minimumProteinGramsPerMainMeal}g of protein.`);
    }
    if (rules.minimumProteinGramsPerSnack) {
      lines.push(`- Every snack must contain at least ${rules.minimumProteinGramsPerSnack}g of protein.`);
    }
    if (rules.avoidRepeatingPrimaryProteinInConsecutiveMeals) {
      lines.push('- Do NOT use the same primary protein source in consecutive meals (e.g. if lunch has chicken, dinner should use beef, turkey, eggs, or fish instead).');
    }
    if (rules.excludeIngredients && rules.excludeIngredients.length > 0) {
      lines.push(`- NEVER use these ingredients: ${formatList(rules.excludeIngredients)}`);
    }
    if (rules.notes && rules.notes.length > 0) {
      rules.notes.forEach((note) => lines.push(`- ${note}`));
    }
  }

  // ── Ingredient hierarchy (tiered system) ──
  if (ingredientHierarchy) {
    lines.push('');
    lines.push('INGREDIENT HIERARCHY (use top-tier foods by default, middle-tier for variety, bottom-tier sparingly):');
    if (ingredientHierarchy.topTier) {
      lines.push('');
      lines.push(buildTierSection(
        'TOP TIER (bodybuilding staples — use these MOST often)',
        'These should be the default building blocks for every meal.',
        ingredientHierarchy.topTier,
      ));
    }
    if (ingredientHierarchy.middleTier) {
      lines.push('');
      lines.push(buildTierSection(
        'MIDDLE TIER (flexible lifestyle foods — use for variety)',
        'Good options when you need variety or the user requests something different.',
        ingredientHierarchy.middleTier,
      ));
    }
    if (ingredientHierarchy.bottomTier) {
      lines.push('');
      lines.push(buildTierSection(
        'BOTTOM TIER (occasional foods — use sparingly)',
        'Only use these occasionally. Do not let them dominate meal generation.',
        ingredientHierarchy.bottomTier,
      ));
    }
  }

  // ── Desserts & Snacks (tiered) ──
  if (dessertsAndSnacks) {
    lines.push('');
    lines.push('DESSERTS & SWEET SNACKS (macro-friendly dessert layer — bodybuilding households still want satisfying sweets):');
    if (dessertsAndSnacks.topTier && dessertsAndSnacks.topTier.length) {
      lines.push(`- Top tier (best for body comp): ${formatList(dessertsAndSnacks.topTier)}`);
    }
    if (dessertsAndSnacks.middleTier && dessertsAndSnacks.middleTier.length) {
      lines.push(`- Middle tier (controlled macro-friendly indulgence — use for snack slots): ${formatList(dessertsAndSnacks.middleTier)}`);
    }
    if (dessertsAndSnacks.bottomTier && dessertsAndSnacks.bottomTier.length) {
      lines.push(`- Bottom tier (occasional indulgence only): ${formatList(dessertsAndSnacks.bottomTier)}`);
    }
    lines.push('- When generating snack slots, consider dessert-style options like protein ice cream bowls, yogurt dessert bowls, protein mug cakes, or rice cake sweet snacks. These help adherence.');
  }

  // ── House priority (always show if present) ──
  if (housePriority) {
    lines.push('');
    lines.push('HOUSE PANTRY PRIORITY (these are what the user actually has at home — use FIRST):');
    lines.push(`- Proteins: ${formatList(housePriority.proteins)}`);
    lines.push(`- Carbs: ${formatList(housePriority.carbs)}`);
    lines.push(`- Fats: ${formatList(housePriority.fats)}`);
    if (housePriority.vegetables) lines.push(`- Vegetables: ${formatList(housePriority.vegetables)}`);
  }

  // ── Cookbook core (if present and no hierarchy already covers it) ──
  if (cookbookCore) {
    lines.push('');
    lines.push('COOKBOOK-CORE INGREDIENTS (use often for flavor and variety):');
    lines.push(`- Proteins: ${formatList(cookbookCore.proteins)}`);
    lines.push(`- Carbs: ${formatList(cookbookCore.carbs)}`);
    lines.push(`- Vegetables: ${formatList(cookbookCore.vegetables)}`);
    lines.push(`- Fats: ${formatList(cookbookCore.fats)}`);
    if (cookbookCore.saucesSeasonings) lines.push(`- Sauces & seasonings: ${formatList(cookbookCore.saucesSeasonings)}`);
  }

  // ── Expansion pool (if present) ──
  if (expansionPool) {
    lines.push('');
    lines.push('EXPANSION INGREDIENTS (use for additional variety):');
    if (expansionPool.proteins && expansionPool.proteins.length) lines.push(`- Proteins: ${formatList(expansionPool.proteins)}`);
    if (expansionPool.carbs && expansionPool.carbs.length) lines.push(`- Carbs: ${formatList(expansionPool.carbs)}`);
    if (expansionPool.vegetables && expansionPool.vegetables.length) lines.push(`- Vegetables: ${formatList(expansionPool.vegetables)}`);
    if (expansionPool.fruits && expansionPool.fruits.length) lines.push(`- Fruits: ${formatList(expansionPool.fruits)}`);
    if (expansionPool.fats && expansionPool.fats.length) lines.push(`- Fats: ${formatList(expansionPool.fats)}`);
  }

  // ── Cooking style ──
  if (ingredientStrategy) {
    lines.push('');
    lines.push('COOKING STYLE & VARIETY:');
    if (ingredientStrategy.cookingMethodPool) {
      lines.push(`- Cooking methods to rotate through: ${formatList(ingredientStrategy.cookingMethodPool)}`);
    }
    if (ingredientStrategy.flavorProfiles) {
      lines.push(`- Flavor profiles to rotate through: ${formatList(ingredientStrategy.flavorProfiles)}`);
    }
    const rot = ingredientStrategy.rotationStrategy;
    if (rot) {
      const rotItems = [];
      if (rot.rotateProteins) rotItems.push('proteins');
      if (rot.rotateCarbBases) rotItems.push('carb bases');
      if (rot.rotateVegetables) rotItems.push('vegetables');
      if (rot.rotateFlavorProfiles) rotItems.push('flavor profiles');
      if (rot.rotateCookingMethods) rotItems.push('cooking methods');
      if (rotItems.length > 0) {
        lines.push(`- Rotate these across the day's meals: ${rotItems.join(', ')}. No two meals should use the same primary protein, same carb base, or same cooking method.`);
      }
    }
  }

  // ── Meal templates ──
  if (mealTemplates) {
    lines.push('');
    lines.push('MEAL TEMPLATE IDEAS (pick from or be inspired by these — do not copy verbatim every time):');
    lines.push(buildMealTemplatePrompt(mealTemplates));
  }

  // ── Treat foods ──
  if (treatFoodRules && treatFoods) {
    lines.push('');
    lines.push('TREAT FOODS:');
    lines.push(`- Treat foods (${formatList(treatFoods)}) are allowed but limited to ${treatFoodRules.maxPerDay || 1} per day.`);
    if (treatFoodRules.preferHigherProteinAlternativeFirst) {
      lines.push('- Always prefer a higher-protein alternative before using a treat food.');
    }
  }

  return lines.join('\n');
}

module.exports = { buildDietPrompt };
