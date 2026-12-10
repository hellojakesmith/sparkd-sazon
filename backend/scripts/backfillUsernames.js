require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const { ensureUserHasUsername } = require('../src/services/usernameService');

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const users = await User.find({
    $or: [{ username: { $exists: false } }, { username: null }, { username: '' }],
  });

  console.log(`Found ${users.length} users without usernames`);

  let updated = 0;
  for (const user of users) {
    await ensureUserHasUsername(user);
    updated += 1;
  }

  console.log(`Backfill complete. Updated ${updated} users.`);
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
