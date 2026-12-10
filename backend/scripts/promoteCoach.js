/**
 * Promote an existing user to coach:  node scripts/promoteCoach.js diana@example.com
 * (COACH_EMAILS in .env is the other route — applied on register/login.)
 */
require('../src/config/loadEnv');
const mongoose = require('mongoose');
const User = require('../src/models/User');

async function main() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.error('Usage: node scripts/promoteCoach.js <email>'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/sparkd-sazon');
  const user = await User.findOneAndUpdate({ email }, { $set: { role: 'coach' } }, { new: true });
  if (!user) { console.error(`No user with email ${email}`); process.exit(1); }
  console.log(`${email} is now role=coach`);
  await mongoose.connection.close();
}
main().catch((err) => { console.error(err); process.exit(1); });
