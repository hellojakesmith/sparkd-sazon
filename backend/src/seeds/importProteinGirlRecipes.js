/**
 * Imports all Protein Girl Summer + Strong con Sazón recipes
 * from getsparkd_recipes_cleaned.json into every user with the given tenantId.
 *
 * Usage: node backend/src/seeds/importProteinGirlRecipes.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');
const User = require('../models/User');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';

const SOURCE_MAP = {
  'Protein girl summer final.pdf': 'Protein Girl Summer',
  'sweet treats recipe pack.pdf.pdf.pdf': 'Strong con Sazón',
};

const CATEGORY_MAP = {
  drink: 'cocktails',
  dessert: 'desserts',
  breakfast: 'breakfast',
  lunch_dinner: 'lunch_dinner',
};

// Load and transform recipes from the cleaned JSON file
const RAW_RECIPES = JSON.parse(
  fs.readFileSync(
    path.join(require('os').homedir(), 'Downloads/getsparkd_recipes_cleaned.json'),
    'utf8'
  )
);

function transformRecipe(r) {
  const sourceFile = (r.source && r.source.file) ? r.source.file : (typeof r.source === 'string' ? r.source : '');
  const sourceName = SOURCE_MAP[sourceFile] || sourceFile;
  const category = CATEGORY_MAP[r.category] || r.category;

  const ingredients = (r.ingredients || [])
    .filter(ing => !ing.isSectionHeader)
    .map(({ rawText, isSectionHeader, ...ing }) => ing);

  return {
    name: r.name,
    servings: r.servings,
    description: r.description,
    category,
    source: sourceName,
    cookingInstructions: r.cookingInstructions || [],
    tags: r.tags || [],
    ingredients,
    totalNutrition: r.totalNutrition || {},
    perServingNutrition: r.perServingNutrition || {},
  };
}

const RECIPES = RAW_RECIPES.map(transformRecipe);

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');
  console.log(`Loaded ${RECIPES.length} recipes from cleaned JSON`);

  const users = await User.find({ tenantId: TARGET_TENANT_ID }).select('_id email username');
  if (users.length === 0) {
    console.error(`No users found for tenantId ${TARGET_TENANT_ID}`);
    process.exit(1);
  }
  console.log(`Found ${users.length} user(s):`);
  users.forEach(u => console.log(`  - ${u._id} (${u.username || u.email})`));

  let totalInserted = 0;

  for (const user of users) {
    const existing = await Recipe.find({ tenantId: TARGET_TENANT_ID, userId: user._id })
      .select('name')
      .lean();
    const existingNames = new Set(existing.map(r => r.name));

    const toInsert = RECIPES
      .filter(r => !existingNames.has(r.name))
      .map(r => ({
        ...r,
        tenantId: TARGET_TENANT_ID,
        userId: user._id,
        isPreset: false,
      }));

    if (toInsert.length === 0) {
      console.log(`  User ${user._id}: all ${RECIPES.length} recipes already exist, skipping`);
      continue;
    }

    const inserted = await Recipe.insertMany(toInsert, { ordered: false });
    console.log(
      `  User ${user._id}: inserted ${inserted.length} recipes` +
      (RECIPES.length - toInsert.length > 0 ? ` (${RECIPES.length - toInsert.length} already existed)` : '')
    );
    totalInserted += inserted.length;
  }

  console.log(`\nDone. Total inserted: ${totalInserted}`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => {
  console.error('Failed:', err.message);
  process.exit(1);
});
