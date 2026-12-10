/**
 * FULL DETAILED AUDIT of all recipes for a given tenantId with source
 * 'Protein Girl Summer' or 'Strong con Sazón'.
 *
 * For EVERY recipe, prints ALL fields that are missing/null/empty/zero:
 *   - perServingNutrition: calories, protein, carbs, fat (null OR 0 for non-cocktail)
 *   - totalNutrition: calories, protein, carbs, fat (null OR 0 for non-cocktail)
 *   - description (null or empty string)
 *   - cookingInstructions (empty array or missing)
 *   - tags (empty array)
 *   - servings (null/0)
 *   - ingredients: for each ingredient, flag if foodItem.calories/protein/carbs/fat are null
 *   - category (flag if looks wrong, e.g. 'lunch' instead of 'lunch_dinner')
 *
 * Usage: node backend/src/seeds/_fullAudit.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';
const TARGET_SOURCES = ['Protein Girl Summer', 'Strong con Sazón'];

// Valid canonical category values
const VALID_CATEGORIES = ['breakfast', 'lunch_dinner', 'cocktails', 'desserts'];

// Known suspicious/wrong category values that should be flagged
const SUSPICIOUS_CATEGORY_MAP = {
  lunch: 'lunch_dinner',
  dinner: 'lunch_dinner',
  'lunch/dinner': 'lunch_dinner',
  snack: '(not a valid category)',
  snacks: '(not a valid category)',
  drink: 'cocktails',
  drinks: 'cocktails',
  dessert: 'desserts',
};

function isNullOrUndefined(val) {
  return val === null || val === undefined;
}

function isMissingOrZero(val) {
  return val === null || val === undefined || val === 0;
}

function checkNutritionObject(obj, label, isCocktail) {
  const issues = [];
  const fields = ['calories', 'protein', 'carbs', 'fat'];

  if (!obj) {
    issues.push(`${label}: OBJECT IS MISSING ENTIRELY`);
    return issues;
  }

  for (const f of fields) {
    const val = obj[f];
    if (isNullOrUndefined(val)) {
      issues.push(`${label}.${f}: null/undefined`);
    } else if (!isCocktail && val === 0) {
      issues.push(`${label}.${f}: 0 (suspicious for non-cocktail)`);
    }
  }
  return issues;
}

function auditRecipe(recipe) {
  const issues = [];
  const isCocktail = (recipe.category || '').toLowerCase() === 'cocktails';

  // --- servings ---
  if (isNullOrUndefined(recipe.servings) || recipe.servings === 0) {
    issues.push(`servings: ${recipe.servings ?? 'null/undefined'} (missing/zero)`);
  }

  // --- category ---
  const cat = recipe.category;
  if (isNullOrUndefined(cat) || cat === '') {
    issues.push(`category: missing/empty`);
  } else if (!VALID_CATEGORIES.includes(cat)) {
    const suggestion = SUSPICIOUS_CATEGORY_MAP[cat.toLowerCase()];
    if (suggestion) {
      issues.push(`category: '${cat}' is WRONG — should be '${suggestion}'`);
    } else {
      issues.push(`category: '${cat}' is NOT a recognised value (expected one of: ${VALID_CATEGORIES.join(', ')})`);
    }
  }

  // --- description ---
  if (isNullOrUndefined(recipe.description) || recipe.description.trim() === '') {
    issues.push(`description: missing/empty`);
  }

  // --- tags ---
  if (!Array.isArray(recipe.tags) || recipe.tags.length === 0) {
    issues.push(`tags: empty array or missing`);
  }

  // --- cookingInstructions ---
  if (!Array.isArray(recipe.cookingInstructions) || recipe.cookingInstructions.length === 0) {
    issues.push(`cookingInstructions: empty array or missing`);
  } else {
    // Also flag any blank instruction strings
    recipe.cookingInstructions.forEach((step, i) => {
      if (!step || step.trim() === '') {
        issues.push(`cookingInstructions[${i}]: blank string`);
      }
    });
  }

  // --- perServingNutrition ---
  const psnIssues = checkNutritionObject(recipe.perServingNutrition, 'perServingNutrition', isCocktail);
  issues.push(...psnIssues);

  // --- totalNutrition ---
  const tnIssues = checkNutritionObject(recipe.totalNutrition, 'totalNutrition', isCocktail);
  issues.push(...tnIssues);

  // --- ingredients ---
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    issues.push(`ingredients: empty array or missing`);
  } else {
    const nutrFields = ['calories', 'protein', 'carbs', 'fat'];
    recipe.ingredients.forEach((ing, i) => {
      const fi = ing.foodItem;
      const ingName = fi ? (fi.name || `ingredient[${i}]`) : `ingredient[${i}]`;

      if (!fi) {
        issues.push(`ingredients[${i}]: foodItem object missing entirely`);
        return;
      }

      if (isNullOrUndefined(ing.quantity) || ing.quantity === 0) {
        issues.push(`ingredients[${i}] "${ingName}": quantity is ${ing.quantity ?? 'null/undefined'}`);
      }

      for (const f of nutrFields) {
        if (isNullOrUndefined(fi[f])) {
          issues.push(`ingredients[${i}] "${ingName}": foodItem.${f} is null/undefined`);
        }
      }

      if (isNullOrUndefined(fi.servingSize) || fi.servingSize === 0) {
        issues.push(`ingredients[${i}] "${ingName}": foodItem.servingSize is ${fi.servingSize ?? 'null/undefined'}`);
      }
      if (!fi.servingUnit || fi.servingUnit.trim() === '') {
        issues.push(`ingredients[${i}] "${ingName}": foodItem.servingUnit is missing/empty`);
      }
    });
  }

  return issues;
}

async function main() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected.\n');

  const recipes = await Recipe.find({
    tenantId: TARGET_TENANT_ID,
    source: { $in: TARGET_SOURCES },
  }).lean();

  console.log(`Found ${recipes.length} recipes for tenant ${TARGET_TENANT_ID}`);
  console.log(`Sources filtered: ${TARGET_SOURCES.join(', ')}\n`);
  console.log('='.repeat(90));

  // Track summary stats
  const summary = {};
  TARGET_SOURCES.forEach(s => {
    summary[s] = {
      total: 0,
      withIssues: 0,
      cleanRecipes: [],
      issueBreakdown: {},
    };
  });

  // Sort recipes by source then name for readability
  recipes.sort((a, b) => {
    if (a.source < b.source) return -1;
    if (a.source > b.source) return 1;
    return (a.name || '').localeCompare(b.name || '');
  });

  let currentSource = null;

  recipes.forEach((recipe, idx) => {
    const src = recipe.source || '(no source)';
    const issues = auditRecipe(recipe);
    const isCocktail = (recipe.category || '').toLowerCase() === 'cocktails';

    // Print source header when source changes
    if (src !== currentSource) {
      if (currentSource !== null) console.log('');
      console.log('\n' + '█'.repeat(90));
      console.log(`  SOURCE: ${src}`);
      console.log('█'.repeat(90));
      currentSource = src;
    }

    const numInstructions = Array.isArray(recipe.cookingInstructions) ? recipe.cookingInstructions.length : 0;
    const numIngredients = Array.isArray(recipe.ingredients) ? recipe.ingredients.length : 0;
    const numTags = Array.isArray(recipe.tags) ? recipe.tags.length : 0;

    const psnObj = recipe.perServingNutrition;
    const tnObj = recipe.totalNutrition;
    const nutrFields = ['calories', 'protein', 'carbs', 'fat'];

    const psnStr = psnObj
      ? nutrFields.map(f => `${f}=${psnObj[f] ?? 'null'}`).join(', ')
      : 'MISSING';
    const tnStr = tnObj
      ? nutrFields.map(f => `${f}=${tnObj[f] ?? 'null'}`).join(', ')
      : 'MISSING';

    console.log(`\n  [${idx + 1}] ${recipe.name}`);
    console.log(`       _id:                  ${recipe._id}`);
    console.log(`       source:               ${src}`);
    console.log(`       category:             ${recipe.category || '(none)'}`);
    console.log(`       servings:             ${recipe.servings ?? 'null'}`);
    console.log(`       isCocktail:           ${isCocktail}`);
    console.log(`       description:          ${recipe.description ? `"${recipe.description.slice(0, 80)}${recipe.description.length > 80 ? '…' : ''}"` : '(empty/null)'}`);
    console.log(`       tags (${String(numTags).padStart(2)}):          ${numTags > 0 ? recipe.tags.join(', ') : '(none)'}`);
    console.log(`       ingredients (${String(numIngredients).padStart(2)}):    ${numIngredients > 0 ? recipe.ingredients.map(i => i.foodItem?.name || '?').join(', ') : '(none)'}`);
    console.log(`       cookingInstructions:  ${numInstructions} step(s)`);
    console.log(`       perServingNutrition:  ${psnStr}`);
    console.log(`       totalNutrition:       ${tnStr}`);

    if (issues.length === 0) {
      console.log(`       STATUS: ✓ NO ISSUES FOUND`);
    } else {
      console.log(`       STATUS: *** ${issues.length} ISSUE(S) FOUND ***`);
      issues.forEach(issue => {
        console.log(`         !! ${issue}`);
      });
    }

    // Accumulate summary
    if (summary[src]) {
      summary[src].total++;
      if (issues.length > 0) {
        summary[src].withIssues++;
        issues.forEach(issue => {
          // Bucket by issue prefix (field name)
          const key = issue.split(':')[0].trim();
          summary[src].issueBreakdown[key] = (summary[src].issueBreakdown[key] || 0) + 1;
        });
      } else {
        summary[src].cleanRecipes.push(recipe.name);
      }
    }
  });

  // ---- SUMMARY ----
  console.log('\n\n' + '='.repeat(90));
  console.log('SUMMARY BY SOURCE');
  console.log('='.repeat(90));

  let grandTotal = 0;
  let grandWithIssues = 0;

  for (const [src, stats] of Object.entries(summary)) {
    grandTotal += stats.total;
    grandWithIssues += stats.withIssues;
    const pct = stats.total > 0 ? ((stats.withIssues / stats.total) * 100).toFixed(1) : '0.0';

    console.log(`\n  ${src}`);
    console.log(`    Total recipes:     ${stats.total}`);
    console.log(`    With issues:       ${stats.withIssues} (${pct}%)`);
    console.log(`    Clean:             ${stats.total - stats.withIssues}`);

    if (Object.keys(stats.issueBreakdown).length > 0) {
      console.log(`    Issue breakdown (recipes affected per field):`);
      const sorted = Object.entries(stats.issueBreakdown).sort((a, b) => b[1] - a[1]);
      sorted.forEach(([field, count]) => {
        console.log(`      ${String(count).padStart(3)}x  ${field}`);
      });
    }

    if (stats.cleanRecipes.length > 0) {
      console.log(`    Clean recipes:`);
      stats.cleanRecipes.forEach(n => console.log(`      - ${n}`));
    }
  }

  console.log('\n' + '-'.repeat(90));
  const grandPct = grandTotal > 0 ? ((grandWithIssues / grandTotal) * 100).toFixed(1) : '0.0';
  console.log(`  GRAND TOTAL:  ${grandTotal} recipes,  ${grandWithIssues} with issues (${grandPct}%),  ${grandTotal - grandWithIssues} clean`);
  console.log('='.repeat(90));

  await mongoose.disconnect();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
