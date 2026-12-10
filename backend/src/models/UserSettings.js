const mongoose = require('mongoose');

const userSettingsSchema = new mongoose.Schema(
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
    units: {
      type: String,
      enum: ['metric', 'imperial'],
      default: 'metric',
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
    },
    language: {
      type: String,
      default: 'en',
    },
    notifications: {
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      mealReminders: { type: Boolean, default: false },
    },
    privacy: {
      shareData: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
  }
);

// One settings document per user per tenant
userSettingsSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('UserSettings', userSettingsSchema);
