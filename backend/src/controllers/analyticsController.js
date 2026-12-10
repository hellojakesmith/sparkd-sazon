const analyticsService = require('../services/analyticsService');

// @desc    Get weekly nutrition summary and adherence
// @route   GET /api/v1/analytics/weekly
// @access  Private
const getWeeklySummary = async (req, res, next) => {
  try {
    const anchorDate = req.query.date ? new Date(req.query.date) : new Date();
    const summary = await analyticsService.getWeeklySummary(
      req.user._id,
      req.tenantId,
      anchorDate
    );

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get multiple weeks of summaries
// @route   GET /api/v1/analytics/history
// @access  Private
const getWeeklyHistory = async (req, res, next) => {
  try {
    const weeks = req.query.weeks ? parseInt(req.query.weeks, 10) : 4;
    const history = await analyticsService.getWeeklyHistory(
      req.user._id,
      req.tenantId,
      weeks
    );

    res.status(200).json({
      success: true,
      count: history.length,
      data: history,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWeeklySummary,
  getWeeklyHistory,
};
