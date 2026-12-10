/**
 * Attaches hero images to Protein Girl Summer + Strong con Sazón recipes
 * for the given tenantId user, uploading each image into GridFS.
 *
 * Images are matched to recipes by sorting both by page number (from the
 * manifest TSV and the cleaned JSON source.page field) and pairing them
 * positionally per cookbook.
 *
 * Usage: node backend/src/seeds/attachRecipeHeroImages.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const os = require('os');
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const Recipe = require('../models/Recipe');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';

const IMAGE_DIRS = {
  'Protein Girl Summer': '/tmp/recipe_images/protein_girl_summer',
  'Strong con Sazón':    '/tmp/recipe_images/strong_con_sazon',
};

// ---------------------------------------------------------------------------
// Parse the manifest TSV from each image directory
// Returns array of { page, filename } sorted ascending by page
// ---------------------------------------------------------------------------
function parseManifest(dir) {
  const tsv = fs.readFileSync(path.join(dir, 'manifest.tsv'), 'utf8').trim();
  const lines = tsv.split('\n').slice(1); // skip header
  return lines
    .map(line => {
      const cols = line.split('\t');
      return { page: parseInt(cols[0], 10), filename: cols[2] };
    })
    .sort((a, b) => a.page - b.page);
}

// ---------------------------------------------------------------------------
// Upload a single file buffer into GridFS; return the new ObjectId
// ---------------------------------------------------------------------------
async function uploadToGridFS(bucket, { buffer, filename, contentType, metadata }) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType, metadata });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(buffer);
  });
}

// ---------------------------------------------------------------------------
// Delete existing GridFS files for a recipe so we can replace them cleanly
// ---------------------------------------------------------------------------
async function clearExistingPhotos(bucket, recipe) {
  for (const fileId of recipe.photoFileIds || []) {
    try {
      await bucket.delete(fileId);
    } catch (e) {
      // File may already be gone — ignore
    }
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);

  // Load cleaned JSON to get source.page per recipe name
  const rawRecipes = JSON.parse(
    fs.readFileSync(path.join(os.homedir(), 'Downloads/getsparkd_recipes_cleaned.json'), 'utf8')
  );

  const SOURCE_FILE_MAP = {
    'Protein girl summer final.pdf': 'Protein Girl Summer',
    'sweet treats recipe pack.pdf.pdf.pdf': 'Strong con Sazón',
  };

  // Build: cookbookName -> [ { page, name } ] sorted by page
  const recipePageMap = {};
  for (const r of rawRecipes) {
    const cookbookName = SOURCE_FILE_MAP[r.source && r.source.file] || '';
    if (!cookbookName) continue;
    if (!recipePageMap[cookbookName]) recipePageMap[cookbookName] = [];
    recipePageMap[cookbookName].push({ page: r.source.page, name: r.name });
  }
  for (const k of Object.keys(recipePageMap)) {
    recipePageMap[k].sort((a, b) => a.page - b.page);
  }

  let totalUpdated = 0;

  for (const [cookbookName, imageDir] of Object.entries(IMAGE_DIRS)) {
    console.log(`\n── ${cookbookName} ──`);

    const manifestEntries = parseManifest(imageDir); // sorted by page
    const recipePages     = recipePageMap[cookbookName] || [];

    if (manifestEntries.length !== recipePages.length) {
      console.warn(
        `  WARNING: ${manifestEntries.length} images but ${recipePages.length} recipes — pairing by position up to min`
      );
    }

    const pairCount = Math.min(manifestEntries.length, recipePages.length);

    for (let i = 0; i < pairCount; i++) {
      const { filename } = manifestEntries[i];
      const { name: recipeName } = recipePages[i];

      const imagePath = path.join(imageDir, filename);
      if (!fs.existsSync(imagePath)) {
        console.warn(`  SKIP (file missing): ${filename}`);
        continue;
      }

      // Find the recipe in DB
      const recipe = await Recipe.findOne({
        tenantId: TARGET_TENANT_ID,
        name: recipeName,
      });

      if (!recipe) {
        console.warn(`  SKIP (not in DB): "${recipeName}"`);
        continue;
      }

      // Clear old photos
      await clearExistingPhotos(bucket, recipe);

      // Upload new photo
      const buffer = fs.readFileSync(imagePath);
      const ext = path.extname(filename).toLowerCase();
      const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';

      const fileId = await uploadToGridFS(bucket, {
        buffer,
        filename: `recipe_hero_${recipe._id}${ext}`,
        contentType,
        metadata: {
          kind: 'recipe_photo',
          recipeId: recipe._id,
          userId: recipe.userId,
        },
      });

      recipe.photoFileIds    = [fileId];
      recipe.photoContentTypes = [contentType];
      await recipe.save();

      console.log(`  ✓  "${recipeName}"  ←  ${filename}`);
      totalUpdated++;
    }
  }

  console.log(`\nDone. Updated ${totalUpdated} recipes with hero images.`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => {
  console.error('Failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
