const mongoose = require('mongoose');
const { PLANNER_DAYS, DEFAULT_PLANNER_DAYS } = require('../services/sazon/config');

/** One grocery planner per client. Never touches Today/day plans. */
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tenantId: { type: String, required: true },
  // 1, 3 or 7 days only. Legacy 30-day rows are migrated on read (planner.js)
  // before anything saves them, so this enum never rejects an old plan.
  days: { type: Number, enum: [...PLANNER_DAYS], default: DEFAULT_PLANNER_DAYS },
  // As many menu recipes as the client wants; times = portions in the plan.
  selections: [{ _id: false, recipeId: mongoose.Schema.Types.ObjectId, times: { type: Number, min: 0, default: 1 } }],
  recent: [{ _id: false, recipeId: mongoose.Schema.Types.ObjectId, at: Date }],
  checked: [{ type: String }],
  setupFingerprint: { type: String, default: '' },
}, { timestamps: true });
schema.index({ userId: 1, tenantId: 1 }, { unique: true });
module.exports = mongoose.model('SazonPlanner', schema);
