/**
 * Coach MCP tokens for Diana's Claude. Run where MONGODB_URI points at the
 * right database (backend/.env locally, the deployed environment in prod).
 *
 *   node scripts/coachMcpToken.js create --email diana@example.com --name "Diana Claude" [--expires-days 365]
 *   node scripts/coachMcpToken.js list   --email diana@example.com
 *   node scripts/coachMcpToken.js revoke --id <token id from list>
 *   node scripts/coachMcpToken.js revoke --email diana@example.com --all
 *
 * The plaintext token is printed ONCE at creation. Only its SHA-256 hash is
 * stored, so a lost token means revoke + create a new one, never a lookup.
 */
require('../src/config/loadEnv');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const CoachApiToken = require('../src/mcp/CoachApiToken');
const { createCoachToken } = require('../src/mcp/auth');

function args() {
  const out = { command: process.argv[2] };
  for (let i = 3; i < process.argv.length; i += 1) {
    const a = process.argv[i];
    if (a === '--all') out.all = true;
    else if (a.startsWith('--')) { out[a.slice(2)] = process.argv[i + 1]; i += 1; }
  }
  return out;
}

async function coachByEmail(email) {
  if (!email) throw new Error('--email is required');
  const user = await User.findOne({ email: String(email).trim().toLowerCase() }).lean();
  if (!user) throw new Error(`No user with email ${email}`);
  if (user.role !== 'coach') {
    throw new Error(`${email} has role=${user.role}. MCP tokens are coach-only (promote first: node scripts/promoteCoach.js ${email}).`);
  }
  return user;
}

async function main() {
  const a = args();
  if (!['create', 'list', 'revoke'].includes(a.command)) {
    console.error('Usage: node scripts/coachMcpToken.js <create|list|revoke> --email <coach email> [--name "..."] [--expires-days N] | revoke --id <id>');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/sparkd-sazon');
  try {
    if (a.command === 'create') {
      const coach = await coachByEmail(a.email);
      const days = a['expires-days'] ? Number(a['expires-days']) : null;
      if (days != null && (!Number.isFinite(days) || days <= 0)) throw new Error('--expires-days must be a positive number');
      const { token, record } = await createCoachToken(coach._id, {
        name: a.name || 'Claude',
        expiresAt: days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null,
      });
      console.log(`Token "${record.name}" (${record._id}) for ${coach.email}${record.expiresAt ? `, expires ${record.expiresAt.toISOString()}` : ', no expiry'}.`);
      console.log('Copy it now — it is shown once and only its hash is stored. Give it to Diana over a private channel, never commit it:\n');
      console.log(token);
    } else if (a.command === 'list') {
      const coach = await coachByEmail(a.email);
      const tokens = await CoachApiToken.find({ coachId: coach._id }).sort({ createdAt: -1 }).lean();
      if (!tokens.length) console.log('No MCP tokens for this coach.');
      for (const t of tokens) {
        console.log([
          t._id, `"${t.name}"`, `${t.prefix}…`,
          t.revokedAt ? `REVOKED ${t.revokedAt.toISOString()}` : 'active',
          t.expiresAt ? `expires ${t.expiresAt.toISOString()}` : 'no expiry',
          t.lastUsedAt ? `last used ${t.lastUsedAt.toISOString()}` : 'never used',
        ].join('  '));
      }
    } else if (a.id) {
      const t = await CoachApiToken.findOneAndUpdate(
        { _id: a.id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true }
      ).lean();
      console.log(t ? `Revoked "${t.name}" (${t._id}). It stops working on the next request.` : 'No active token with that id.');
    } else if (a.all) {
      const coach = await coachByEmail(a.email);
      const r = await CoachApiToken.updateMany(
        { coachId: coach._id, revokedAt: null }, { $set: { revokedAt: new Date() } }
      );
      console.log(`Revoked ${r.modifiedCount} active token(s) for ${coach.email}.`);
    } else {
      throw new Error('revoke needs --id <token id> or --email <coach email> --all');
    }
  } finally {
    await mongoose.connection.close();
  }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
