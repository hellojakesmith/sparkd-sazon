require('dotenv').config();
const mongoose = require('mongoose');
const {
  DEFAULT_FOLLOW_TENANT_IDS,
  backfillAllUsersToFollowDefaultCreators,
} = require('../src/services/defaultFollowService');

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');
  console.log('Default follow tenant IDs:', DEFAULT_FOLLOW_TENANT_IDS.join(', '));

  const result = await backfillAllUsersToFollowDefaultCreators();

  console.log(`Default users found: ${result.availableDefaultUsers}`);
  console.log(`Processed users: ${result.processedUsers}`);
  console.log(`Users updated: ${result.updatedUsers}`);

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Backfill failed:', err);
  try {
    await mongoose.disconnect();
  } catch (_) {
    // ignore disconnect errors during failure
  }
  process.exit(1);
});
