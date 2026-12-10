/**
 * Coach MCP authentication: one revocable bearer token per coach, checked
 * against the DB on every request (HTTP) or at startup (stdio). No client
 * JWTs, no shared env secret, no unauthenticated mode — if there is no valid
 * coach token, the MCP server is not reachable at all.
 */
const crypto = require('crypto');
const CoachApiToken = require('./CoachApiToken');
const User = require('../models/User');

const TOKEN_PREFIX = 'sazon_mcp_';
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

/** Create a token for a coach user. Returns the plaintext exactly once. */
async function createCoachToken(coachId, { name, expiresAt = null } = {}) {
  const coach = await User.findById(coachId).select('_id role isActive').lean();
  if (!coach) throw new Error('User not found');
  if (coach.role !== 'coach') throw new Error('MCP tokens can only be issued to a user with role=coach');
  if (!coach.isActive) throw new Error('User account is deactivated');
  const token = TOKEN_PREFIX + crypto.randomBytes(32).toString('base64url');
  const record = await CoachApiToken.create({
    coachId: coach._id,
    name: String(name || 'Claude').trim() || 'Claude',
    tokenHash: hashToken(token),
    prefix: token.slice(0, TOKEN_PREFIX.length + 6),
    expiresAt,
  });
  return { token, record };
}

/**
 * Verify a plaintext token. Returns { coachId, tokenId, tokenName } or null.
 * The coach role is re-read from the user record every time — a token issued
 * to someone who has since been demoted or deactivated stops working.
 */
async function verifyCoachToken(token) {
  if (!token || typeof token !== 'string' || !token.startsWith(TOKEN_PREFIX)) return null;
  const record = await CoachApiToken.findOne({ tokenHash: hashToken(token) }).lean();
  if (!record || record.revokedAt) return null;
  if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) return null;
  const coach = await User.findById(record.coachId).select('_id role isActive').lean();
  if (!coach || coach.role !== 'coach' || !coach.isActive) return null;
  if (!record.lastUsedAt || Date.now() - record.lastUsedAt.getTime() > 60_000) {
    // Best-effort bookkeeping; never blocks or fails a request.
    CoachApiToken.updateOne({ _id: record._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { coachId: coach._id, tokenId: record._id, tokenName: record.name };
}

/** Express middleware for the HTTP transport. Bearer header only. */
async function requireCoachToken(req, res, next) {
  try {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null;
    const auth = token ? await verifyCoachToken(token) : null;
    if (!auth) {
      res.set('WWW-Authenticate', 'Bearer realm="sparkd-sazon-mcp"');
      return res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Unauthorized: a valid Spark\'d Sazon coach MCP token is required (Authorization: Bearer <token>).' },
        id: null,
      });
    }
    req.mcpAuth = auth;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { TOKEN_PREFIX, hashToken, createCoachToken, verifyCoachToken, requireCoachToken };
