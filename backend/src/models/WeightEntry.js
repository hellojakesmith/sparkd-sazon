const mongoose = require('mongoose');

const weightEntrySchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Local-calendar date for the reading (YYYY-MM-DD)
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    weightKg: {
      type: Number,
      required: true,
      min: 0,
    },
    source: {
      type: String,
      enum: ['healthkit', 'manual'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// One reading per (tenant, user, date). Multiple updates in a day = upsert (latest wins).
// This keeps history at day granularity which is what the analytics views need.
weightEntrySchema.index({ tenantId: 1, userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('WeightEntry', weightEntrySchema);
