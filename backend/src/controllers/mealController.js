const mealService = require('../services/mealService');
const { recordActivity } = require('../services/streakService');
const CommunityPost = require('../models/CommunityPost');
const Meal = require('../models/Meal');
const User = require('../models/User');
const mixpanel = require('../config/mixpanel');

const STREAK_MILESTONES = new Set([3, 7, 14, 30, 60, 100, 180, 365]);

function userDisplayName(user) {
  if (user.username) {
    return user.username;
  }
  return 'user';
}

function userInitials(user) {
  const seed = String(user.username || '').replace(/[^a-z0-9]/gi, '');
  return seed.slice(0, 2).toUpperCase() || 'U';
}

function buildMealMacros(meal) {
  const servingSize = Number(meal?.foodItem?.servingSize) || 0;
  const quantity = Number(meal?.quantity) || 0;
  const factor = servingSize > 0 ? quantity / servingSize : 0;
  return {
    calories: (Number(meal?.foodItem?.calories) || 0) * factor,
    protein: (Number(meal?.foodItem?.protein) || 0) * factor,
    carbs: (Number(meal?.foodItem?.carbs) || 0) * factor,
    fat: (Number(meal?.foodItem?.fat) || 0) * factor,
  };
}

async function shareMealToCommunity(userId, meal) {
  const user = await User.findById(userId).lean();
  if (!user) return;

  const servingUnit = meal?.foodItem?.servingUnit ? ` ${meal.foodItem.servingUnit}` : '';
  const mealCaption = `Logged ${meal.type}: ${meal.foodItem?.name || 'Meal'} (${meal.quantity}${servingUnit})`;

  await CommunityPost.create({
    userId,
    userName: userDisplayName(user),
    userInitials: userInitials(user),
    userPhotoUrl: user.profilePhotoUrl || null,
    userUsername: user.username || null,
    caption: mealCaption,
    tab: 'Meals',
    mediaType: (meal.photoFileIds?.length ?? 0) > 0 ? 'photo' : null,
    mediaFileId: meal.photoFileIds?.[0] ?? null,
    mediaFileIds: meal.photoFileIds ?? [],
    mediaContentType: meal.photoContentTypes?.[0] ?? null,
    mediaContentTypes: meal.photoContentTypes ?? [],
    mealName: meal.foodItem?.name || meal.type,
    macros: buildMealMacros(meal),
    mealItems: [{
      foodItem: meal.foodItem,
      quantity: meal.quantity,
    }],
  });
}

// @desc    Get all meals for user
// @route   GET /api/v1/meals
// @access  Private
const getMeals = async (req, res, next) => {
  try {
    const { startDate, endDate, type } = req.query;
    let meals;

    if (startDate && endDate) {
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
    const shouldShareToCommunity = req.body?.shareToCommunity === true;
    const { shareToCommunity, ...mealPayload } = req.body || {};
    const meal = await mealService.createMeal(req.user._id, req.tenantId, mealPayload);
    if (shouldShareToCommunity) {
      await shareMealToCommunity(req.user._id, meal);
    }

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
      sharedToCommunity: shouldShareToCommunity,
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
    const meal = await mealService.updateMeal(
      req.params.id,
      req.user._id,
      req.tenantId,
      req.body
    );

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
    await mealService.deleteMeal(req.params.id, req.user._id, req.tenantId);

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
