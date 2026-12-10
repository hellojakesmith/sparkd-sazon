const mongoose = require('mongoose');

const dailyCoachSuggestionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: true,
      index: true,
    },
    suggestionDayKey: {
      type: String,
      required: true,
    },
    suggestion: {
      type: String,
      required: true,
      trim: true,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

dailyCoachSuggestionSchema.index({ tenantId: 1, suggestionDayKey: 1 }, { unique: true });

module.exports = mongoose.model('DailyCoachSuggestion', dailyCoachSuggestionSchema);
