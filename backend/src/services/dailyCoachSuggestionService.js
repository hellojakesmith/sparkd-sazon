const aiService = require('./aiService');
const DailyCoachSuggestion = require('../models/DailyCoachSuggestion');
const User = require('../models/User');

const COACH_TZ = 'America/Chicago';
const DAILY_SUGGESTION_ROLLOVER_HOUR = 8;

function getChicagoNowParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: COACH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });

  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
  };
}

function getSuggestionDayKey(date = new Date()) {
  const { year, month, day, hour } = getChicagoNowParts(date);
  const base = new Date(Date.UTC(year, month - 1, day));

  if (hour < DAILY_SUGGESTION_ROLLOVER_HOUR) {
    base.setUTCDate(base.getUTCDate() - 1);
  }

  return base.toISOString().slice(0, 10);
}

async function ensureDailySuggestionForTenant(tenantId, date = new Date()) {
  const suggestionDayKey = getSuggestionDayKey(date);

  let dailySuggestion = await DailyCoachSuggestion.findOne({
    tenantId,
    suggestionDayKey,
  }).lean();

  if (dailySuggestion) {
    return dailySuggestion;
  }

  const suggestion = await aiService.generateDailyCoachSuggestion();

  try {
    dailySuggestion = await DailyCoachSuggestion.findOneAndUpdate(
      { tenantId, suggestionDayKey },
      {
        $setOnInsert: {
          tenantId,
          suggestionDayKey,
          suggestion,
          generatedAt: new Date(),
        },
      },
      { upsert: true, new: true, lean: true }
    );
  } catch (error) {
    if (error?.code === 11000) {
      dailySuggestion = await DailyCoachSuggestion.findOne({ tenantId, suggestionDayKey }).lean();
    } else {
      throw error;
    }
  }

  return dailySuggestion;
}

async function preGenerateDailySuggestions(date = new Date()) {
  const tenantIds = await User.distinct('tenantId', { isActive: true });
  if (!tenantIds.length) {
    return;
  }

  await Promise.allSettled(
    tenantIds.map(async (tenantId) => {
      try {
        await ensureDailySuggestionForTenant(tenantId, date);
      } catch (error) {
        console.error(`[daily-coach-suggestion] Failed for tenant ${tenantId}:`, error.message);
      }
    })
  );
}

function startDailyCoachSuggestionScheduler() {
  preGenerateDailySuggestions().catch((error) => {
    console.error('[daily-coach-suggestion] Initial warm-up failed:', error.message);
  });

  setInterval(() => {
    const { hour } = getChicagoNowParts(new Date());
    if (hour === DAILY_SUGGESTION_ROLLOVER_HOUR) {
      preGenerateDailySuggestions().catch((error) => {
        console.error('[daily-coach-suggestion] Scheduled warm-up failed:', error.message);
      });
    }
  }, 60 * 1000);
}

module.exports = {
  COACH_TZ,
  DAILY_SUGGESTION_ROLLOVER_HOUR,
  getSuggestionDayKey,
  ensureDailySuggestionForTenant,
  preGenerateDailySuggestions,
  startDailyCoachSuggestionScheduler,
};
