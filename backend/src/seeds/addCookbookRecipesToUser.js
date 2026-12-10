/**
 * Copies all preset cookbook recipes (Protein Girl Summer + Strong con Sazón)
 * to every user with the given tenantId as their own saved recipes.
 *
 * Usage: node backend/src/seeds/addCookbookRecipesToUser.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');
const User = require('../models/User');

const TARGET_TENANT_ID = '67ec8aa1-a008-4757-8cd1-55b59e5f12ca';

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  // Find all users for this tenant
  const users = await User.find({ tenantId: TARGET_TENANT_ID }).select('_id email username');
  if (users.length === 0) {
    console.error(`No users found for tenantId ${TARGET_TENANT_ID}`);
    process.exit(1);
  }
  console.log(`Found ${users.length} user(s):`);
  users.forEach(u => console.log(`  - ${u._id} (${u.username || u.email})`));

  // Fetch all preset cookbook recipes
  const presets = await Recipe.find({
    isPreset: true,
    source: { $in: ['Protein Girl Summer', 'Strong con Sazón'] },
  }).lean();
  console.log(`\nFound ${presets.length} preset recipes to copy`);

  let totalInserted = 0;

  for (const user of users) {
    // Check which ones the user already has (match by name + source to avoid dupes)
    const existing = await Recipe.find({ tenantId: TARGET_TENANT_ID, userId: user._id }).select('name source').lean();
    const existingKeys = new Set(existing.map(r => `${r.source}::${r.name}`));

    const toInsert = presets
      .filter(p => !existingKeys.has(`${p.source}::${p.name}`))
      .map(({ _id, isPreset, createdAt, updatedAt, __v, ...rest }) => ({
        ...rest,
        tenantId: TARGET_TENANT_ID,
        userId: user._id,
        isPreset: false,
      }));

    if (toInsert.length === 0) {
      console.log(`  User ${user._id}: all recipes already exist, skipping`);
      continue;
    }

    const inserted = await Recipe.insertMany(toInsert);
    console.log(`  User ${user._id}: inserted ${inserted.length} recipes (${presets.length - toInsert.length} already existed)`);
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
