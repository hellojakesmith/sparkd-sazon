const mongoose = require('mongoose');

/**
 * Tracks each user's consecutive-day activity streak.
 * A "day" is earned by logging at least one meal or creating one community post.
 * Dates are stored as UTC midnight strings (YYYY-MM-DD) so timezone drift
 * in server-side logic doesn't accidentally break streaks.
 */
const streakSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    currentStreak:  { type: Number, default: 0, min: 0 },
    longestStreak:  { type: Number, default: 0, min: 0 },
    lastActivityDate: { type: String, default: null }, // 'YYYY-MM-DD' UTC
  },
  { timestamps: true }
);

module.exports = mongoose.model('Streak', streakSchema);
