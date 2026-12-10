const userSettingsService = require('../services/userSettingsService');

// @desc    Get user settings
// @route   GET /api/v1/settings
// @access  Private
const getSettings = async (req, res, next) => {
  try {
    const settings = await userSettingsService.getUserSettings(req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user settings
// @route   PUT /api/v1/settings
// @access  Private
const updateSettings = async (req, res, next) => {
  try {
    const settings = await userSettingsService.updateUserSettings(
      req.user._id,
      req.tenantId,
      req.body
    );

    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
