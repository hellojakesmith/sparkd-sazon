/**
 * Run once to seed preset recipes into MongoDB.
 * Usage: node backend/src/seeds/seedPresetRecipes.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');
const PRESET_RECIPES = require('./presetRecipes');

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    // Remove old presets to avoid duplicates
    const deleted = await Recipe.deleteMany({ isPreset: true });
    console.log(`Removed ${deleted.deletedCount} old preset recipes`);

    // Insert all preset recipes (no tenantId / userId required)
    const docs = PRESET_RECIPES.map((r) => ({ ...r, isPreset: true }));
    const inserted = await Recipe.insertMany(docs);
    console.log(`Inserted ${inserted.length} preset recipes`);

    mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seed();
