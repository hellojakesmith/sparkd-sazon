/**
 * Manually attaches hero images to the 5 recipes whose DB names
 * differ from the cleaned JSON names (so they were skipped in the main run).
 *
 * Usage: node backend/src/seeds/attachRemainingHeroImages.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const Recipe = require('../models/Recipe');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';
const PGS = '/tmp/recipe_images/protein_girl_summer';

// DB name → image file path
const MANUAL_MAPPINGS = [
  { name: 'Honey Garlic Salmon Bite Bowl',           image: `${PGS}/bite_bowl_with_cucumber.jpeg` },
  { name: 'Juicy Chicken Breast',                    image: `${PGS}/on_everything_sauce.jpeg`     },
  { name: 'One-Pan Chicken Fried Rice',              image: `${PGS}/fried_rice.jpeg`              },
  { name: 'Chicken Burrito Bowl with High-Protein Guac', image: `${PGS}/protein_guac.jpeg`        },
  { name: 'Zucchini Noodle Bolognese',               image: `${PGS}/pasta_bake.jpeg`              },
];

async function uploadToGridFS(bucket, { buffer, filename, contentType, metadata }) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType, metadata });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(buffer);
  });
}

async function clearExistingPhotos(bucket, recipe) {
  for (const fileId of recipe.photoFileIds || []) {
    try { await bucket.delete(fileId); } catch (_) {}
  }
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const bucket = new GridFSBucket(mongoose.connection.db);
  let updated = 0;

  for (const { name, image } of MANUAL_MAPPINGS) {
    const recipe = await Recipe.findOne({ tenantId: TARGET_TENANT_ID, name });
    if (!recipe) {
      console.warn(`  SKIP (not in DB): "${name}"`);
      continue;
    }
    if (!fs.existsSync(image)) {
      console.warn(`  SKIP (file missing): ${image}`);
      continue;
    }

    await clearExistingPhotos(bucket, recipe);

    const ext = image.endsWith('.png') ? '.png' : '.jpeg';
    const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
    const buffer = fs.readFileSync(image);

    const fileId = await uploadToGridFS(bucket, {
      buffer,
      filename: `recipe_hero_${recipe._id}${ext}`,
      contentType,
      metadata: { kind: 'recipe_photo', recipeId: recipe._id, userId: recipe.userId },
    });

    recipe.photoFileIds      = [fileId];
    recipe.photoContentTypes = [contentType];
    await recipe.save();

    console.log(`  ✓  "${name}"  ←  ${require('path').basename(image)}`);
    updated++;
  }

  console.log(`\nDone. Updated ${updated} more recipes.`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => {
  console.error('Failed:', err.message);
  process.exit(1);
});
