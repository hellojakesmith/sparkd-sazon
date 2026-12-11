const mongoose = require('mongoose');

/**
 * One-time nonce behind a signed MCP recipe-photo upload URL
 * (src/mcp/photos.js). The URL itself carries an HMAC-signed payload
 * (coach + recipe + nonce + expiry); this record is what makes it
 * single-use — redemption atomically stamps usedAt, so a copied or
 * logged URL cannot be replayed, and two racing uploads cannot both win.
 *
 * Only the SHA-256 of the nonce is stored, never the nonce or the URL.
 * Rows self-delete a day after expiry (kept briefly so a late curl gets
 * "expired / already used" instead of a bare "invalid").
 */
const photoUploadTokenSchema = new mongoose.Schema(
  {
    nonceHash: { type: String, required: true, unique: true },
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CoachRecipe', required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 24 * 60 * 60 },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.PhotoUploadToken || mongoose.model('PhotoUploadToken', photoUploadTokenSchema);
