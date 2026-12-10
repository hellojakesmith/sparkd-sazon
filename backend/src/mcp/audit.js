/**
 * MCP audit trail: who (coach + token id), which tool, whether it worked,
 * how long, and the target record id when there is one. Deliberately NO
 * arguments, results, emails, health values or token material — the log
 * proves access happened without becoming a second copy of client data.
 */
const mongoose = require('mongoose');

const mcpAuditLogSchema = new mongoose.Schema(
  {
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenId: { type: mongoose.Schema.Types.ObjectId, default: null },
    tool: { type: String, required: true, index: true },
    kind: { type: String, enum: ['read', 'write'], required: true },
    ok: { type: Boolean, required: true },
    errorCode: { type: String, default: null },
    durationMs: { type: Number, default: null },
    targetClientId: { type: mongoose.Schema.Types.ObjectId, default: null },
    targetRecipeId: { type: mongoose.Schema.Types.ObjectId, default: null },
    transport: { type: String, enum: ['http', 'stdio'], default: 'http' },
    createdAt: { type: Date, default: Date.now, expires: 365 * 24 * 60 * 60 },
  },
  { versionKey: false }
);

const McpAuditLog =
  mongoose.models.McpAuditLog || mongoose.model('McpAuditLog', mcpAuditLogSchema);

const objectIdOrNull = (v) =>
  (typeof v === 'string' && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(v) : null);

/** Fire-and-forget: auditing must never break a tool call. */
function audit({ auth, tool, kind, ok, errorCode, durationMs, args = {}, transport }) {
  McpAuditLog.create({
    coachId: auth.coachId,
    tokenId: auth.tokenId || null,
    tool,
    kind,
    ok,
    errorCode: errorCode || null,
    durationMs,
    targetClientId: objectIdOrNull(args.clientId),
    targetRecipeId: objectIdOrNull(args.recipeId),
    transport: transport || 'http',
  }).catch(() => {});
}

module.exports = { McpAuditLog, audit };
