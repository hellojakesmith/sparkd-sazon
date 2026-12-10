const Meal = require('../models/Meal');
const UserProfile = require('../models/UserProfile');

const toNumberOrZero = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

// Get the start of the week (Monday) for a given date
const getWeekStart = (date) => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // adjust so Monday is start
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Build daily nutrition totals for a date range via aggregation
const getDailyTotals = async (userId, tenantId, startDate, endDate) => {
  return Meal.aggregate([
    {
      $match: {
        userId,
        tenantId,
        timestamp: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$timestamp' },
        },
        calories: { $sum: { $multiply: ['$foodItem.calories', '$quantity'] } },
        protein: { $sum: { $multiply: ['$foodItem.protein', '$quantity'] } },
        carbs: { $sum: { $multiply: ['$foodItem.carbs', '$quantity'] } },
        fat: { $sum: { $multiply: ['$foodItem.fat', '$quantity'] } },
        fiber: { $sum: { $multiply: [{ $ifNull: ['$foodItem.fiber', 0] }, '$quantity'] } },
        mealCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);
};

// Weekly summary: 7-day window ending today (or a provided anchor date)
const getWeeklySummary = async (userId, tenantId, anchorDate = new Date()) => {
  const weekStart = getWeekStart(anchorDate);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  const [dailyTotals, profile] = await Promise.all([
    getDailyTotals(userId, tenantId, weekStart, weekEnd),
    UserProfile.findOne({ userId, tenantId }),
  ]);

  const targets = profile
    ? {
      calories: toNumberOrZero(profile.dailyCalories),
      protein: toNumberOrZero(profile.macros?.protein),
      carbs: toNumberOrZero(profile.macros?.carbs),
      fat: toNumberOrZero(profile.macros?.fat),
      fiber: toNumberOrZero(profile.macros?.fiber),
    }
    : null;

  // Aggregate week totals
  const weekTotals = dailyTotals.reduce(
    (acc, day) => {
      acc.calories += day.calories;
      acc.protein += day.protein;
      acc.carbs += day.carbs;
      acc.fat += day.fat;
      acc.fiber += day.fiber ?? 0;
      acc.mealCount += day.mealCount;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, mealCount: 0 }
  );

  const daysLogged = dailyTotals.length;

  // Adherence: percentage of days where calories were within 10% of target
  let adherence = null;
  if (targets) {
    const lowerBound = targets.calories * 0.9;
    const upperBound = targets.calories * 1.1;
    const daysOnTarget = dailyTotals.filter(
      (d) => d.calories >= lowerBound && d.calories <= upperBound
    ).length;
    adherence = {
      daysLogged,
      daysOnTarget,
      rate: daysLogged > 0 ? Math.round((daysOnTarget / daysLogged) * 100) : 0,
    };
  }

  // Per-macro adherence averages
  let macroAdherence = null;
  if (targets && daysLogged > 0) {
    const avg = {
      calories: weekTotals.calories / daysLogged,
      protein: weekTotals.protein / daysLogged,
      carbs: weekTotals.carbs / daysLogged,
      fat: weekTotals.fat / daysLogged,
      fiber: weekTotals.fiber / daysLogged,
    };
    macroAdherence = {
      calories: Math.round((avg.calories / targets.calories) * 100),
      protein: Math.round((avg.protein / targets.protein) * 100),
      carbs: Math.round((avg.carbs / targets.carbs) * 100),
      fat: Math.round((avg.fat / targets.fat) * 100),
      fiber: targets.fiber ? Math.round((avg.fiber / targets.fiber) * 100) : 0,
    };
  }

  return {
    period: {
      start: weekStart,
      end: weekEnd,
    },
    targets,
    weekTotals,
    dailyBreakdown: dailyTotals,
    daysLogged,
    adherence,
    macroAdherence,
  };
};

// Multi-week history: returns N weeks of summaries (default 4)
const getWeeklyHistory = async (userId, tenantId, weeks = 4) => {
  const summaries = [];
  const today = new Date();

  for (let i = 0; i < weeks; i++) {
    const anchor = new Date(today);
    anchor.setDate(anchor.getDate() - i * 7);
    const summary = await getWeeklySummary(userId, tenantId, anchor);
    summaries.push(summary);
  }

  return summaries;
};

module.exports = {
  getWeeklySummary,
  getWeeklyHistory,
};
