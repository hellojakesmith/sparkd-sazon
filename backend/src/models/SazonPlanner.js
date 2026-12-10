const mongoose = require('mongoose');

/** One grocery planner per client. Never touches Today/day plans. */
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tenantId: { type: String, required: true },
  days: { type: Number, enum: [1, 7, 30], default: 7 },
  // As many menu recipes as the client wants; times = portions in the plan.
  selections: [{ _id: false, recipeId: mongoose.Schema.Types.ObjectId, times: { type: Number, min: 0, default: 1 } }],
  recent: [{ _id: false, recipeId: mongoose.Schema.Types.ObjectId, at: Date }],
  checked: [{ type: String }],
  setupFingerprint: { type: String, default: '' },
}, { timestamps: true });
schema.index({ userId: 1, tenantId: 1 }, { unique: true });
module.exports = mongoose.model('SazonPlanner', schema);
