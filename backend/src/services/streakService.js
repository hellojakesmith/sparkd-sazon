const Streak = require('../models/Streak');

/**
 * Returns today's date as a UTC 'YYYY-MM-DD' string.
 * Uses UTC so the server timezone never causes off-by-one day issues.
 */
function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Record activity for a user and update their streak.
 * Safe to call multiple times on the same day — only the first call per day
 * advances the streak.
 *
 * @param {string|ObjectId} userId
 * @returns {Promise<{currentStreak: number, longestStreak: number, isNewDay: boolean}>}
 */
async function recordActivity(userId) {
  const today = todayUTC();

  // Atomic first activity: concurrent meal logs must not race the unique
  // userId index. A just-inserted doc already says today/1/1, but the
  // caller still needs isNewDay, so note whether it existed.
  const existed = await Streak.exists({ userId });
  let doc = await Streak.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, currentStreak: 1, longestStreak: 1, lastActivityDate: today } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  if (!existed) return { currentStreak: 1, longestStreak: 1, isNewDay: true };

  // Already logged today — nothing to change
  if (doc.lastActivityDate === today) {
    return { currentStreak: doc.currentStreak, longestStreak: doc.longestStreak, isNewDay: false };
  }

  // Calculate yesterday's UTC date string
  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  if (doc.lastActivityDate === yesterdayStr) {
    // Consecutive day — extend the streak
    doc.currentStreak += 1;
  } else {
    // Gap of 2+ days — reset
    doc.currentStreak = 1;
  }

  doc.longestStreak = Math.max(doc.longestStreak, doc.currentStreak);
  doc.lastActivityDate = today;
  await doc.save();

  return { currentStreak: doc.currentStreak, longestStreak: doc.longestStreak, isNewDay: true };
}

/**
 * Get the current streak for a user (read-only).
 * Returns zeros if no streak record exists yet.
 *
 * @param {string|ObjectId} userId
 * @returns {Promise<{currentStreak: number, longestStreak: number, lastActivityDate: string|null}>}
 */
async function getStreak(userId) {
  const doc = await Streak.findOne({ userId }).lean();
  if (!doc) return { currentStreak: 0, longestStreak: 0, lastActivityDate: null };

  // If the last activity was more than 1 day ago, the streak is broken
  // (we don't mutate here — recordActivity handles the reset on next login)
  const today = todayUTC();
  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  const isActive =
    doc.lastActivityDate === today || doc.lastActivityDate === yesterdayStr;

  return {
    currentStreak: isActive ? doc.currentStreak : 0,
    longestStreak: doc.longestStreak,
    lastActivityDate: doc.lastActivityDate,
  };
}

module.exports = { recordActivity, getStreak };
