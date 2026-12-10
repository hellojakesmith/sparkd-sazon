const mongoose = require('mongoose');

/**
 * A revocable API token for the coach MCP server (Diana's Claude).
 *
 * Only the SHA-256 hash is stored — the plaintext token is shown once by
 * scripts/coachMcpToken.js at creation and can never be read back. A token
 * is tied to one coach user; auth.js re-checks that the user still exists,
 * is active and still has role 'coach' on EVERY request, so demoting or
 * deactivating the user kills the token even without an explicit revoke.
 * Client JWTs are not accepted here, and these tokens are not accepted by
 * the app API — the two credential systems never mix.
 */
const coachApiTokenSchema = new mongoose.Schema(
  {
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true }, // e.g. "Diana Claude"
    tokenHash: { type: String, required: true, unique: true, select: false },
    // First characters of the plaintext, for identifying a token in `list`
    // output. Far too short to reconstruct anything (the secret is 32 random
    // bytes after the fixed prefix).
    prefix: { type: String, required: true },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CoachApiToken || mongoose.model('CoachApiToken', coachApiTokenSchema);
