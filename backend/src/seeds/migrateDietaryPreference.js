/**
 * One-time migration: backfill dietaryPreference = 'no_restrictions' for all
 * existing UserProfile documents that don't already have the field set.
 *
 * Usage:
 *   node backend/src/seeds/migrateDietaryPreference.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const UserProfile = require('../models/UserProfile');

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

if (!MONGO_URI) {
  console.error('Error: MONGO_URI environment variable is not set.');
  process.exit(1);
}

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const result = await UserProfile.updateMany(
    { dietaryPreference: { $exists: false } },
    { $set: { dietaryPreference: 'no_restrictions' } }
  );

  console.log(`Migration complete. Modified ${result.modifiedCount} document(s).`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
