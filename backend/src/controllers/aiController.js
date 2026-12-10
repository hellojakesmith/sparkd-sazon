const profileService = require('../services/profileService');
const aiService = require('../services/aiService');
const runtypeService = require('../services/runtypeService');
const Meal = require('../models/Meal');
const UserProfile = require('../models/UserProfile');
const { ensureDailySuggestionForTenant } = require('../services/dailyCoachSuggestionService');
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

// @desc    Chat with AI nutrition coach
// @route   POST /api/v1/ai/chat
// @access  Private
const chat = async (req, res, next) => {
  try {
    const { message, history = [] } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message is required' });
    }

    // Fetch user's profile and today's meals in parallel for context
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const [profile, todaysMeals] = await Promise.all([
      profileService.getUserProfile(req.user._id, req.tenantId),
      Meal.find({ userId: req.user._id, tenantId: req.tenantId, timestamp: { $gte: startOfDay, $lte: endOfDay } }),
    ]);

    const todayConsumed = todaysMeals.reduce(
      (acc, meal) => {
        const multiplier = meal.quantity / meal.foodItem.servingSize;
        return {
          calories: acc.calories + meal.foodItem.calories * multiplier,
          protein: acc.protein + meal.foodItem.protein * multiplier,
          carbs: acc.carbs + meal.foodItem.carbs * multiplier,
          fat: acc.fat + meal.foodItem.fat * multiplier,
          fiber: acc.fiber + (meal.foodItem.fiber ?? 0) * multiplier,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );

    const response = await aiService.chat(message, history, { profile, todayConsumed });

    mixpanel.track(req.user, 'ai_chat_used', { historyLength: history.length });

    res.status(200).json({ success: true, data: { response } });
  } catch (error) {
    next(error);
  }
};

// @desc    Use Claude to calculate personalised macro targets (preview, does not save)
// @route   POST /api/v1/ai/calculate-macros
// @access  Private
const calculateMacros = async (req, res, next) => {
  try {
    const { heightCm, weightKg, age, gender, activityLevel, goal, dietaryPreference = 'no_restrictions' } = req.body;

    if (!heightCm || !weightKg || !age || !gender || !activityLevel || !goal) {
      return res.status(400).json({ success: false, message: 'All profile fields are required' });
    }

    const result = process.env.MACROS_USE_RUNTYPE === 'true'
      ? await runtypeService.calculateMacros({
          heightCm: parseFloat(heightCm),
          weightKg: parseFloat(weightKg),
          age: parseInt(age),
          gender,
          activityLevel,
          goal,
          dietaryPreference,
        })
      : aiService.calculateMacros({
          heightCm: parseFloat(heightCm),
          weightKg: parseFloat(weightKg),
          age: parseInt(age),
          gender,
          activityLevel,
          goal,
          dietaryPreference,
        });

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

// @desc    Save macro profile calculated by AI agent
// @route   POST /api/v1/ai/macros
// @access  Private
const saveMacros = async (req, res, next) => {
  try {
    const { height, weight, age, gender, activityLevel, goal, dailyCalories, macros } = req.body;

    const profile = await profileService.saveUserProfile(req.user._id, req.tenantId, {
      height,
      weight,
      age,
      gender,
      activityLevel,
      goal,
      dailyCalories,
      macros: macros ? {
        protein: Number(macros.protein) || 0,
        carbs: Number(macros.carbs) || 0,
        fat: Number(macros.fat) || 0,
        fiber: Number(macros.fiber) || 0,
      } : macros,
    });

    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Use Claude to generate a full AI meal plan
// @route   POST /api/v1/ai/meal-plan
// @access  Private
const generateMealPlan = async (req, res, next) => {
  try {
    const { style = 'balanced', customNote = '', lockedMealTypes = [] } = req.body;

    const validStyles = ['highProtein', 'balanced', 'leanMuscle', 'custom'];
    if (!validStyles.includes(style)) {
      return res.status(400).json({ success: false, message: 'Invalid plan style' });
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const [profile, todaysMeals] = await Promise.all([
      profileService.getUserProfile(req.user._id, req.tenantId),
      Meal.find({ userId: req.user._id, tenantId: req.tenantId, timestamp: { $gte: startOfDay, $lte: endOfDay } }),
    ]);

    if (!profile) {
      return res.status(400).json({
        success: false,
        message: 'Please complete your profile before generating a meal plan',
      });
    }

    const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

    // Sum macros per meal type from today's logged food items
    const typeTotals = {};
    for (const meal of todaysMeals) {
      const multiplier = meal.quantity / meal.foodItem.servingSize;
      const type = meal.type;
      if (!typeTotals[type]) typeTotals[type] = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
      typeTotals[type].calories += meal.foodItem.calories * multiplier;
      typeTotals[type].protein  += meal.foodItem.protein  * multiplier;
      typeTotals[type].carbs    += meal.foodItem.carbs    * multiplier;
      typeTotals[type].fat      += meal.foodItem.fat      * multiplier;
      typeTotals[type].fiber    += (meal.foodItem.fiber ?? 0) * multiplier;
    }
    for (const type of Object.keys(typeTotals)) {
      typeTotals[type] = {
        calories: round1(typeTotals[type].calories),
        protein:  round1(typeTotals[type].protein),
        carbs:    round1(typeTotals[type].carbs),
        fat:      round1(typeTotals[type].fat),
        fiber:    round1(typeTotals[type].fiber),
      };
    }

    // Total consumed across all types
    const todayConsumed = Object.values(typeTotals).reduce(
      (acc, t) => ({ calories: acc.calories + t.calories, protein: acc.protein + t.protein, carbs: acc.carbs + t.carbs, fat: acc.fat + t.fat, fiber: acc.fiber + (t.fiber ?? 0) }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );

    // Count distinct snack sessions (items logged within the same hour = one session)
    const snackMeals = todaysMeals.filter((m) => m.type === 'snack');
    const snackHours = new Set(snackMeals.map((m) => new Date(m.timestamp).getHours()));

    // eatenMealTotals: the actual macro totals for each already-logged section
    const eatenMealTotals = {
      breakfast:      typeTotals.breakfast || null,
      lunch:          typeTotals.lunch     || null,
      dinner:         typeTotals.dinner    || null,
      snack:          typeTotals.snack     || null,
      snackSlotsUsed: Math.min(
        Math.max(0, Number(profile?.mealPreferences?.snacks ?? 1)),
        snackHours.size
      ),
    };

    const plan = process.env.USE_RUNTYPE_GENERATEMEALS === 'true'
      ? await runtypeService.generateMealPlan({
          style,
          customNote,
          userProfile: {
            dietaryPreference: profile.dietaryPreference,
            dailyTargets: {
              calories: profile.dailyCalories,
              protein: profile.macros?.protein,
              carbs: profile.macros?.carbs,
              fat: profile.macros?.fat,
              fiber: profile.macros?.fiber,
            },
            mealPreferences: profile.mealPreferences,
          },
          lockedMealTypes,
          todayConsumed,
        })
      : await aiService.generateMealPlan(profile, { style, customNote, todayConsumed, eatenMealTotals, lockedMealTypes });

    mixpanel.track(req.user, 'meal_plan_generated', { style, hasCustomNote: Boolean(customNote) });

    res.status(200).json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
};

// @desc    Regenerate a single section of an existing meal plan
// @route   POST /api/v1/ai/meal-plan/section
// @access  Private
const regenerateMealSection = async (req, res, next) => {
  try {
    const { section, currentPlan, instructions = '' } = req.body;

    const validSections = ['breakfast', 'lunch', 'dinner', 'snack_0', 'snack_1'];
    if (!section || !validSections.includes(section)) {
      return res.status(400).json({ success: false, message: 'Invalid section' });
    }
    if (!currentPlan) {
      return res.status(400).json({ success: false, message: 'currentPlan is required' });
    }

    const [profile, todayConsumed] = await Promise.all([
      profileService.getUserProfile(req.user._id, req.tenantId),
      getTodayConsumed(req.user._id, req.tenantId),
    ]);

    if (!profile) {
      return res.status(400).json({ success: false, message: 'Profile not found' });
    }

    const meal = await aiService.regenerateMealSection(profile, {
      section,
      currentPlan,
      instructions,
      todayConsumed,
    });

    res.status(200).json({ success: true, data: meal });
  } catch (error) {
    next(error);
  }
};

// @desc    Get global daily coach suggestion (same for all users, rolls over at 8am CST/CDT)
// @route   GET /api/v1/ai/tips
// @access  Private
const getTips = async (req, res, next) => {
  try {
    const dailySuggestion = await ensureDailySuggestionForTenant(req.tenantId);
    res.status(200).json({ success: true, data: { tips: [dailySuggestion.suggestion] } });
  } catch (error) {
    next(error);
  }
};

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

// @desc    Generate 4 personalised protein shake ideas
// @route   POST /api/v1/ai/protein-shakes
// @access  Private
const generateProteinShakes = async (req, res, next) => {
  try {
    let shakes;

    if (process.env.SHAKES_USE_RUNTYPE === 'true') {
      ({ shakes } = await runtypeService.generateProteinShakes(req.user._id.toString()));
    } else {
      const [profile, todayConsumed] = await Promise.all([
        profileService.getUserProfile(req.user._id, req.tenantId),
        getTodayConsumed(req.user._id, req.tenantId),
      ]);

      if (!profile) {
        return res.status(400).json({ success: false, message: 'Profile not found' });
      }

      shakes = await aiService.generateProteinShakes(profile, todayConsumed);
    }

    res.status(200).json({ success: true, data: { shakes } });
  } catch (error) {
    next(error);
  }
};

// @desc    Adjust ingredient quantities to hit macro targets
// @route   POST /api/v1/ai/meal-plan/adjust-macros
// @access  Private
const adjustMacros = async (req, res, next) => {
  try {
    const { loggedMeals = [] } = req.body;
    if (!Array.isArray(loggedMeals) || loggedMeals.length === 0) {
      return res.status(400).json({ success: false, message: 'loggedMeals array is required' });
    }

    const profile = await profileService.getUserProfile(req.user._id, req.tenantId);
    if (!profile) {
      return res.status(400).json({ success: false, message: 'Profile required' });
    }

    const result = process.env.USE_RUNTYPE_MAGICMACROS === 'true'
      ? await runtypeService.adjustMacros({
          loggedMeals,
          dailyTargets: {
            calories: profile.dailyCalories,
            protein: profile.macros?.protein,
            carbs: profile.macros?.carbs,
            fat: profile.macros?.fat,
            fiber: profile.macros?.fiber,
          },
        })
      : await aiService.adjustMacros(profile, { loggedMeals });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

// @desc    Analyze 1-5 kitchen photos and return an ingredient list
// @route   POST /api/v1/ai/kitchen-inventory
// @access  Private
const analyzeKitchenInventory = async (req, res, next) => {
  try {
    const photoFiles = req.files?.photos ?? [];
    const photoBase64List = Array.isArray(req.body?.photoBase64List) ? req.body.photoBase64List : null;

    let images = [];
    if (photoFiles.length > 0) {
      images = photoFiles.map((f) => ({ buffer: f.buffer, contentType: f.mimetype || 'image/jpeg' }));
    } else if (photoBase64List?.length) {
      images = photoBase64List.map((entry) => {
        const match = typeof entry === 'string' ? entry.match(/^data:([^;]+);base64,(.+)$/) : null;
        const contentType = match?.[1] || 'image/jpeg';
        const payload = (match?.[2] || entry || '').replace(/\s/g, '');
        return { buffer: Buffer.from(payload, 'base64'), contentType };
      });
    }

    if (images.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one photo is required' });
    }
    if (images.length > 5) {
      return res.status(400).json({ success: false, message: 'A maximum of 5 photos is allowed' });
    }

    const ingredientList = await aiService.analyzeKitchenInventory(images);

    mixpanel.track(req.user, 'kitchen_inventory_analyzed', { photoCount: images.length });

    res.status(200).json({ success: true, data: { ingredientList } });
  } catch (error) {
    next(error);
  }
};

module.exports = { chat, calculateMacros, saveMacros, generateMealPlan, regenerateMealSection, getTips, logFromDescription, logChat, logPhoto, generateProteinShakes, adjustMacros, analyzeKitchenInventory };
