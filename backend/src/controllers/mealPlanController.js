const mealPlanService = require('../services/mealPlanService');

// @desc    Get all meal plans for user
// @route   GET /api/v1/meal-plans
// @access  Private
const getMealPlans = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    let mealPlans;

    if (startDate && endDate) {
      mealPlans = await mealPlanService.getMealPlansByDateRange(
        req.user._id,
        req.tenantId,
        new Date(startDate),
        new Date(endDate)
      );
    } else {
      mealPlans = await mealPlanService.getMealPlans(req.user._id, req.tenantId);
    }

    res.status(200).json({
      success: true,
      count: mealPlans.length,
      data: mealPlans,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single meal plan
// @route   GET /api/v1/meal-plans/:id
// @access  Private
const getMealPlan = async (req, res, next) => {
  try {
    const mealPlan = await mealPlanService.getMealPlanById(
      req.params.id,
      req.user._id,
      req.tenantId
    );

    res.status(200).json({
      success: true,
      data: mealPlan,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create meal plan
// @route   POST /api/v1/meal-plans
// @access  Private
const createMealPlan = async (req, res, next) => {
  try {
    const mealPlan = await mealPlanService.createMealPlan(
      req.user._id,
      req.tenantId,
      req.body
    );

    res.status(201).json({
      success: true,
      data: mealPlan,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update meal plan
// @route   PUT /api/v1/meal-plans/:id
// @access  Private
const updateMealPlan = async (req, res, next) => {
  try {
    const mealPlan = await mealPlanService.updateMealPlan(
      req.params.id,
      req.user._id,
      req.tenantId,
      req.body
    );

    res.status(200).json({
      success: true,
      data: mealPlan,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete meal plan
// @route   DELETE /api/v1/meal-plans/:id
// @access  Private
const deleteMealPlan = async (req, res, next) => {
  try {
    await mealPlanService.deleteMealPlan(req.params.id, req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      message: 'Meal plan deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMealPlans,
  getMealPlan,
  createMealPlan,
  updateMealPlan,
  deleteMealPlan,
};
