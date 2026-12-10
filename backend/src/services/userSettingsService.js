const UserSettings = require('../models/UserSettings');

// Get user settings (returns defaults if not yet created)
const getUserSettings = async (userId, tenantId) => {
  let settings = await UserSettings.findOne({ userId, tenantId });

  if (!settings) {
    settings = await UserSettings.create({ userId, tenantId });
  }

  return settings;
};

// Update user settings (upsert)
const updateUserSettings = async (userId, tenantId, settingsData) => {
  const settings = await UserSettings.findOneAndUpdate(
    { userId, tenantId },
    { ...settingsData, userId, tenantId },
    { new: true, upsert: true, runValidators: true }
  );

  return settings;
};

module.exports = {
  getUserSettings,
  updateUserSettings,
};
