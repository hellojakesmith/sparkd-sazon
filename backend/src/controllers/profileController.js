const profileService = require('../services/profileService');

// @desc    Get user profile
// @route   GET /api/v1/profile
// @access  Private
const getProfile = async (req, res, next) => {
  try {
    const profile = await profileService.getUserProfile(req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create or update user profile
// @route   POST /api/v1/profile
// @access  Private
const saveProfile = async (req, res, next) => {
  try {
    const profile = await profileService.saveUserProfile(
      req.user._id,
      req.tenantId,
      req.body
    );

    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete user profile
// @route   DELETE /api/v1/profile
// @access  Private
const deleteProfile = async (req, res, next) => {
  try {
    await profileService.deleteUserProfile(req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      message: 'Profile deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  saveProfile,
  deleteProfile,
};
