const mongoose = require('mongoose');

const programDaySchema = new mongoose.Schema({
  stripe_product_id: { type: String, required: true, index: true },
  day_index:    { type: Number, required: true },   // 1-based absolute day within program
  week_number:  { type: Number, required: true },
  day_of_week:  { type: Number, required: true },   // 1=Mon...7=Sun
  label:        { type: String, required: true },   // e.g. "Upper Push A"
  rest_day:     { type: Boolean, default: false },
  exercise_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Workout' }],
  estimated_minutes: { type: Number, default: 30 },
}, { timestamps: true });

programDaySchema.index({ stripe_product_id: 1, day_index: 1 }, { unique: true });

module.exports = mongoose.model('ProgramDay', programDaySchema);
