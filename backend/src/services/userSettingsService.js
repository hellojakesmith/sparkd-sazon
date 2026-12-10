const UserSettings = require('../models/UserSettings');

// Get user settings (returns defaults if not yet created)
const getUserSettings = async (userId, tenantId) => {
  // Atomic first-GET: concurrent loads must not race the unique index.
  return UserSettings.findOneAndUpdate(
    { userId, tenantId },
    { $setOnInsert: { userId, tenantId } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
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
