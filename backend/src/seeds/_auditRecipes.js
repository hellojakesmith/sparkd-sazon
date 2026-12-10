/**
 * Audit all recipes for a given tenantId with source 'Protein Girl Summer' or 'Strong con Sazón'.
 * Prints detailed info for each recipe.
 *
 * Usage: node backend/src/seeds/_auditRecipes.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';
const TARGET_SOURCES = ['Protein Girl Summer', 'Strong con Sazón'];

function isMissing(val) {
  return val === null || val === undefined || val === 0;
}

function nutritionStatus(nutrition, label) {
  if (!nutrition) {
    return `  ${label}: [object missing entirely]`;
  }
  const fields = ['calories', 'protein', 'carbs', 'fat'];
  const missing = fields.filter(f => isMissing(nutrition[f]));
  const present = fields.filter(f => !isMissing(nutrition[f]));
  const presentStr = present.map(f => `${f}=${nutrition[f]}`).join(', ');
  const missingStr = missing.length > 0 ? `  MISSING: [${missing.join(', ')}]` : '  All present';
  return `  ${label}:\n    Present: ${presentStr || 'none'}\n    ${missingStr}`;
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
  console.log(`Sources: ${TARGET_SOURCES.join(', ')}\n`);
  console.log('='.repeat(80));

  // Group by source for summary at end
  const summary = {};
  TARGET_SOURCES.forEach(s => { summary[s] = { total: 0, missingPerServing: 0, missingTotal: 0, noInstructions: 0, noIngredients: 0 }; });

  recipes.forEach((recipe, idx) => {
    const src = recipe.source || '(no source)';
    const psn = recipe.perServingNutrition;
    const tn = recipe.totalNutrition;
    const numInstructions = Array.isArray(recipe.cookingInstructions) ? recipe.cookingInstructions.length : 0;
    const numIngredients = Array.isArray(recipe.ingredients) ? recipe.ingredients.length : 0;

    // Determine missing fields
    const nutrFields = ['calories', 'protein', 'carbs', 'fat'];
    const psnMissing = nutrFields.filter(f => isMissing(psn ? psn[f] : null));
    const tnMissing = nutrFields.filter(f => isMissing(tn ? tn[f] : null));

    console.log(`\n[${idx + 1}] ${recipe.name}`);
    console.log(`  Source: ${src}`);
    console.log(`  Category: ${recipe.category || '(none)'}`);
    console.log(`  Servings: ${recipe.servings}`);
    console.log(`  Ingredients: ${numIngredients}`);
    console.log(`  Cooking Instructions: ${numInstructions}`);

    // perServingNutrition
    if (!psn) {
      console.log('  perServingNutrition: [OBJECT MISSING]');
    } else {
      const psnVals = nutrFields.map(f => `${f}=${psn[f] ?? 'null'}`).join(', ');
      console.log(`  perServingNutrition: ${psnVals}`);
      if (psnMissing.length > 0) {
        console.log(`    *** MISSING/ZERO: ${psnMissing.join(', ')}`);
      }
    }

    // totalNutrition
    if (!tn) {
      console.log('  totalNutrition: [OBJECT MISSING]');
    } else {
      const tnVals = nutrFields.map(f => `${f}=${tn[f] ?? 'null'}`).join(', ');
      console.log(`  totalNutrition: ${tnVals}`);
      if (tnMissing.length > 0) {
        console.log(`    *** MISSING/ZERO: ${tnMissing.join(', ')}`);
      }
    }

    // Accumulate summary
    if (summary[src]) {
      summary[src].total++;
      if (psnMissing.length > 0) summary[src].missingPerServing++;
      if (tnMissing.length > 0) summary[src].missingTotal++;
      if (numInstructions === 0) summary[src].noInstructions++;
      if (numIngredients === 0) summary[src].noIngredients++;
    }
  });

  console.log('\n' + '='.repeat(80));
  console.log('\nSUMMARY BY SOURCE');
  console.log('='.repeat(80));
  for (const [src, stats] of Object.entries(summary)) {
    console.log(`\n${src}:`);
    console.log(`  Total recipes:                      ${stats.total}`);
    console.log(`  Missing perServingNutrition fields: ${stats.missingPerServing}`);
    console.log(`  Missing totalNutrition fields:      ${stats.missingTotal}`);
    console.log(`  No cooking instructions:            ${stats.noInstructions}`);
    console.log(`  No ingredients:                     ${stats.noIngredients}`);
  }

  await mongoose.disconnect();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
