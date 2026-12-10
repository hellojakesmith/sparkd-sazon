const profileService = require('../services/profileService');
const aiService = require('../services/aiService');
const Meal = require('../models/Meal');
const mixpanel = require('../config/mixpanel');

// ── Shared: fetch today's meals and compute consumed totals ──────────────────
async function getTodayConsumed(userId, tenantId) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const todaysMeals = await Meal.find({
    userId,
    tenantId,
    timestamp: { $gte: startOfDay, $lte: endOfDay },
  });

    return todaysMeals.reduce(
      (acc, meal) => {
        const multiplier = meal.quantity / meal.foodItem.servingSize;
        return {
          calories: acc.calories + meal.foodItem.calories * multiplier,
          protein:  acc.protein  + meal.foodItem.protein  * multiplier,
          carbs:    acc.carbs    + meal.foodItem.carbs     * multiplier,
          fat:      acc.fat      + meal.foodItem.fat       * multiplier,
          fiber:    acc.fiber    + (meal.foodItem.fiber ?? 0) * multiplier,
        };
      },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
}

// @desc    Conversational meal logging — asks follow-ups until ready to log
// @route   POST /api/v1/ai/log-chat
// @access  Private
const logChat = async (req, res, next) => {
  try {
    const { message = '', mealType = 'snack' } = req.body;
    let { history = [] } = req.body;

    // FormData uploads send history as a JSON string
    if (typeof history === 'string') {
      try {
        history = JSON.parse(history);
      } catch {
        history = [];
      }
    }
    if (!Array.isArray(history)) history = [];

    const photoFiles = req.files?.photos ?? [];
    const images = photoFiles.map((f) => ({ buffer: f.buffer, contentType: f.mimetype || 'image/jpeg' }));

    if (images.length > 5) {
      return res.status(400).json({ success: false, message: 'A maximum of 5 photos is allowed' });
    }

    if (!message.trim() && images.length === 0) {
      return res.status(400).json({ success: false, message: 'Message or at least one photo is required' });
    }

    const validTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    if (!validTypes.includes(mealType)) {
      return res.status(400).json({ success: false, message: 'Invalid meal type' });
    }

    const [profile, todayConsumed] = await Promise.all([
      profileService.getUserProfile(req.user._id, req.tenantId),
      getTodayConsumed(req.user._id, req.tenantId),
    ]);

    const result = await aiService.chatAndParseLog(message, history, mealType, profile, todayConsumed, images);

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

// @desc    One-shot photo-only meal logging — no follow-up questions
// @route   POST /api/v1/ai/log-photo
// @access  Private
const logPhoto = async (req, res, next) => {
  try {
    const { mealType = 'snack' } = req.body;
    const photoFiles = req.files?.photos ?? [];
    const images = photoFiles.map((f) => ({ buffer: f.buffer, contentType: f.mimetype || 'image/jpeg' }));

    if (images.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one photo is required' });
    }
    if (images.length > 5) {
      return res.status(400).json({ success: false, message: 'A maximum of 5 photos is allowed' });
    }

    const validTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    if (!validTypes.includes(mealType)) {
      return res.status(400).json({ success: false, message: 'Invalid meal type' });
    }

    const [profile, todayConsumed] = await Promise.all([
      profileService.getUserProfile(req.user._id, req.tenantId),
      getTodayConsumed(req.user._id, req.tenantId),
    ]);

    const result = await aiService.photoOnlyParseLog(mealType, profile, todayConsumed, images);

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

// @desc    Parse a natural language meal description into structured food items
// @route   POST /api/v1/ai/log-from-description
// @access  Private
const logFromDescription = async (req, res, next) => {
  try {
    const { description, mealType = 'snack' } = req.body;

    if (!description?.trim()) {
      return res.status(400).json({ success: false, message: 'Description is required' });
    }

    const validTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    if (!validTypes.includes(mealType)) {
      return res.status(400).json({ success: false, message: 'Invalid meal type' });
    }

    const profile = await profileService.getUserProfile(req.user._id, req.tenantId);
    const items = await aiService.parseNaturalMealLog(description, profile);

    res.status(200).json({ success: true, data: { items } });
  } catch (error) {
    next(error);
  }
};

module.exports = { logFromDescription, logChat, logPhoto };
