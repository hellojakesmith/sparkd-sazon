const mongoose = require('mongoose');

const userEnrollmentSchema = new mongoose.Schema({
  user_id:            { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  stripe_product_id:  { type: String, required: true },
  start_date:         { type: Date, required: true },
  completed_day_indices: { type: [Number], default: [] },
  is_active:          { type: Boolean, default: true },
  paused_at:          { type: Date },
}, { timestamps: true });

userEnrollmentSchema.index({ user_id: 1, stripe_product_id: 1 }, { unique: true });

module.exports = mongoose.model('UserEnrollment', userEnrollmentSchema);
