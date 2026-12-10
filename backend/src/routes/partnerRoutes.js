const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Meal = require('../models/Meal');
const profileService = require('../services/profileService');

const validateInternalKey = (req, res, next) => {
  const key = req.header('x-internal-api-key');
  if (!key || key !== process.env.INTERNAL_API_KEY) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  next();
};

// @route   GET /api/v1/partner/user-context
// @desc    Return profile + today's consumed/remaining macros for a given userId
// @access  Internal (x-internal-api-key)
router.get('/user-context', validateInternalKey, async (req, res, next) => {
  try {
    const userId = req.header('x-user-id');
    if (!userId) {
      return res.status(400).json({ success: false, message: 'x-user-id header is required' });
    }

    const user = await User.findById(userId).select('tenantId');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const profile = await profileService.getUserProfile(userId, user.tenantId);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const todaysMeals = await Meal.find({
      userId,
      tenantId: user.tenantId,
      timestamp: { $gte: startOfDay, $lte: endOfDay },
    });

    const consumed = todaysMeals.reduce(
      (acc, meal) => {
        const multiplier = meal.quantity / meal.foodItem.servingSize;
        return {
          calories: acc.calories + meal.foodItem.calories * multiplier,
          protein:  acc.protein  + meal.foodItem.protein  * multiplier,
          carbs:    acc.carbs    + meal.foodItem.carbs    * multiplier,
          fat:      acc.fat      + meal.foodItem.fat      * multiplier,
          fiber:    acc.fiber    + (meal.foodItem.fiber ?? 0) * multiplier,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );

    const targets = profile && profile.macros
      ? { calories: profile.dailyCalories || 0, ...profile.macros }
      : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

    const remaining = {
      calories: Math.max(0, targets.calories - consumed.calories),
      protein:  Math.max(0, targets.protein  - consumed.protein),
      carbs:    Math.max(0, targets.carbs    - consumed.carbs),
      fat:      Math.max(0, targets.fat      - consumed.fat),
      fiber:    Math.max(0, (targets.fiber ?? 0) - consumed.fiber),
    };

    res.status(200).json({
      success: true,
      data: {
        profile,
        today: { consumed, remaining },
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
