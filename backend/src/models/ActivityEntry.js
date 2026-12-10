const mongoose = require('mongoose');

const activityEntrySchema = new mongoose.Schema(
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
    // Local-calendar date for the activity (YYYY-MM-DD)
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    steps: {
      type: Number,
      min: 0,
      default: null,
    },
    activeCalories: {
      type: Number,
      min: 0,
      default: null,
    },
    // Total exercise duration across all sessions today (minutes)
    workoutMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
    // Number of distinct exercise sessions today
    workoutSessions: {
      type: Number,
      min: 0,
      default: null,
    },
    // Total time asleep the night that ended on this date (minutes)
    sleepMinutes: {
      type: Number,
      min: 0,
      default: null,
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

// One entry per (tenant, user, date) — latest write wins
activityEntrySchema.index({ tenantId: 1, userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('ActivityEntry', activityEntrySchema);
