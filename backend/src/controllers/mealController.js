const mealService = require('../services/mealService');
const { recordActivity } = require('../services/streakService');
const Meal = require('../models/Meal');
const mixpanel = require('../config/mixpanel');
const sazon = require('../services/sazon/sazonService');

// Off-menu food changes the Sazon day: every flexible selected recipe
// re-solves jointly around it (sazonService.reflowDay). A plain logger
// entry with no sazonDate still counts toward its timestamp's UTC date
// (mealsForDate), so that date reflows too; the 'unassigned' sentinel is
// no anchor at all, never a reason to skip. Never blocks/fails the logger
// itself. Several meals (an edit that moved date/slot) reflow each
// distinct day once.
async function reflowForMeal(req, ...meals) {
  const seen = new Set();
  for (const meal of meals) {
    const stamp = meal?.timestamp ? new Date(meal.timestamp) : null;
    const date = meal?.sazonDate
      || (stamp && !Number.isNaN(stamp.getTime()) ? stamp.toISOString().slice(0, 10) : null);
    if (!date || seen.has(date)) continue;
    seen.add(date);
    const slotId = meal.sazonSlotId && meal.sazonSlotId !== 'unassigned' ? meal.sazonSlotId : null;
    await sazon.reflowDay(req.user._id, req.tenantId, date, slotId).catch(() => {});
  }
}

const STREAK_MILESTONES = new Set([3, 7, 14, 30, 60, 100, 180, 365]);

// @desc    Get all meals for user
// @route   GET /api/v1/meals
// @access  Private
const getMeals = async (req, res, next) => {
  try {
    const { startDate, endDate, type, sazonDate } = req.query;
    let meals;

    if (sazonDate) {
      meals = await mealService.getMealsForSazonDate(req.user._id, req.tenantId, sazonDate);
    } else if (startDate && endDate) {
      meals = await mealService.getMealsByDateRange(
        req.user._id,
        req.tenantId,
        new Date(startDate),
        new Date(endDate)
      );
    } else {
      const filters = type ? { type } : {};
      meals = await mealService.getUserMeals(req.user._id, req.tenantId, filters);
    }

    res.status(200).json({
      success: true,
      count: meals.length,
      data: meals,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create meal
// @route   POST /api/v1/meals
// @access  Private
const createMeal = async (req, res, next) => {
  try {
    const mealPayload = req.body || {};
    const meal = await mealService.createMeal(req.user._id, req.tenantId, mealPayload);
    await reflowForMeal(req, meal);
    // Fire-and-forget streak update — never blocks the meal response.
    // Also fires a streak_milestone event the first time the user crosses a
    // notable threshold (7d, 30d, etc.).
    recordActivity(req.user._id)
      .then((result) => {
        if (result?.isNewDay && STREAK_MILESTONES.has(result.currentStreak)) {
          mixpanel.track(req.user, 'streak_milestone', { streakDays: result.currentStreak });
        }
      })
      .catch(() => {});

    mixpanel.track(req.user, 'meal_logged', {
      mealType: meal.type,
      foodName: meal.foodItem?.name,
    });

    // Check if this is the user's first-ever logged meal. One cheap extra
    // count; fire-and-forget so a slow DB doesn't delay the response.
    Meal.countDocuments({ userId: req.user._id })
      .then((total) => {
        if (total === 1) {
          const ageMs = req.user.createdAt ? Date.now() - new Date(req.user.createdAt).getTime() : null;
          mixpanel.track(req.user, 'first_meal_logged', {
            minutesSinceRegistration: ageMs != null ? Math.round(ageMs / 60000) : null,
          });
        }
      })
      .catch(() => {});

    res.status(201).json({
      success: true,
      data: meal,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update meal
// @route   PUT /api/v1/meals/:id
// @access  Private
const updateMeal = async (req, res, next) => {
  try {
    const before = await Meal.findOne({ _id: req.params.id, userId: req.user._id, tenantId: req.tenantId }).lean().catch(() => null);
    const meal = await mealService.updateMeal(
      req.params.id,
      req.user._id,
      req.tenantId,
      req.body
    );
    await reflowForMeal(req, before, meal);

    res.status(200).json({
      success: true,
      data: meal,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete meal
// @route   DELETE /api/v1/meals/:id
// @access  Private
const deleteMeal = async (req, res, next) => {
  try {
    const before = await Meal.findOne({ _id: req.params.id, userId: req.user._id, tenantId: req.tenantId }).lean().catch(() => null);
    await mealService.deleteMeal(req.params.id, req.user._id, req.tenantId);
    await reflowForMeal(req, before);

    res.status(200).json({
      success: true,
      message: 'Meal deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMeals,
  createMeal,
  updateMeal,
  deleteMeal,
};
