const ActivityEntry = require('../models/ActivityEntry');

function todayLocalISO() {
  const d = new Date();
  // Backend stores YYYY-MM-DD as the local-calendar day. Clients should send
  // their own date string when their timezone matters; this is a fallback.
  return d.toISOString().slice(0, 10);
}

// @desc    Get a single day's activity entry
// @route   GET /api/v1/activity?date=YYYY-MM-DD
// @access  Private
const getActivity = async (req, res, next) => {
  try {
    const date = (req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date))
      ? req.query.date
      : todayLocalISO();
    const entry = await ActivityEntry.findOne({
      tenantId: req.tenantId,
      userId: req.user._id,
      date,
    });
    res.status(200).json({ success: true, data: entry });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a range of activity entries (for charts / history)
// @route   GET /api/v1/activity/range?start=YYYY-MM-DD&end=YYYY-MM-DD
// @access  Private
const getActivityRange = async (req, res, next) => {
  try {
    const { start, end } = req.query;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '') || !/^\d{4}-\d{2}-\d{2}$/.test(end || '')) {
      return res.status(400).json({ success: false, message: 'start and end must be YYYY-MM-DD' });
    }
    const entries = await ActivityEntry.find({
      tenantId: req.tenantId,
      userId: req.user._id,
      date: { $gte: start, $lte: end },
    }).sort({ date: 1 });
    res.status(200).json({ success: true, data: entries });
  } catch (error) {
    next(error);
  }
};

// @desc    Upsert today's (or given date's) activity entry
// @route   POST /api/v1/activity
// @access  Private
const upsertActivity = async (req, res, next) => {
  try {
    const { date, steps, activeCalories, workoutMinutes, workoutSessions, sleepMinutes, source } = req.body;
    if (!source || !['healthkit', 'manual'].includes(source)) {
      return res.status(400).json({ success: false, message: 'source must be "healthkit" or "manual"' });
    }
    const hasAny = [steps, activeCalories, workoutMinutes, workoutSessions, sleepMinutes]
      .some((v) => v != null);
    if (!hasAny) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one of steps, activeCalories, workoutMinutes, workoutSessions, or sleepMinutes',
      });
    }
    const targetDate = (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))
      ? date
      : todayLocalISO();

    const update = { source };
    if (typeof steps === 'number' && steps >= 0) update.steps = steps;
    if (typeof activeCalories === 'number' && activeCalories >= 0) update.activeCalories = activeCalories;
    if (typeof workoutMinutes === 'number' && workoutMinutes >= 0) update.workoutMinutes = workoutMinutes;
    if (typeof workoutSessions === 'number' && workoutSessions >= 0) update.workoutSessions = workoutSessions;
    if (typeof sleepMinutes === 'number' && sleepMinutes >= 0) update.sleepMinutes = sleepMinutes;

    const entry = await ActivityEntry.findOneAndUpdate(
      { tenantId: req.tenantId, userId: req.user._id, date: targetDate },
      {
        ...update,
        tenantId: req.tenantId,
        userId: req.user._id,
        date: targetDate,
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );
    res.status(200).json({ success: true, data: entry });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk upsert many activity entries in one request — used by the
//          one-time HealthKit history backfill on initial connect.
// @route   POST /api/v1/activity/bulk
// @access  Private
const bulkUpsertActivity = async (req, res, next) => {
  try {
    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, message: 'entries must be a non-empty array' });
    }
    if (entries.length > 500) {
      return res.status(400).json({ success: false, message: 'entries must be 500 or fewer per request' });
    }

    const ops = entries
      .map((e) => {
        if (!e || typeof e !== 'object') return null;
        if (!e.source || !['healthkit', 'manual'].includes(e.source)) return null;
        if (!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return null;
        const hasAny = [e.steps, e.activeCalories, e.workoutMinutes, e.workoutSessions, e.sleepMinutes]
          .some((v) => v != null);
        if (!hasAny) return null;

        const update = { source: e.source };
        if (typeof e.steps === 'number' && e.steps >= 0) update.steps = e.steps;
        if (typeof e.activeCalories === 'number' && e.activeCalories >= 0) update.activeCalories = e.activeCalories;
        if (typeof e.workoutMinutes === 'number' && e.workoutMinutes >= 0) update.workoutMinutes = e.workoutMinutes;
        if (typeof e.workoutSessions === 'number' && e.workoutSessions >= 0) update.workoutSessions = e.workoutSessions;
        if (typeof e.sleepMinutes === 'number' && e.sleepMinutes >= 0) update.sleepMinutes = e.sleepMinutes;

        return {
          updateOne: {
            filter: { tenantId: req.tenantId, userId: req.user._id, date: e.date },
            update: {
              $set: { ...update, tenantId: req.tenantId, userId: req.user._id, date: e.date },
            },
            upsert: true,
          },
        };
      })
      .filter(Boolean);

    if (ops.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid entries to write' });
    }

    const result = await ActivityEntry.bulkWrite(ops, { ordered: false });
    res.status(200).json({
      success: true,
      data: {
        accepted: ops.length,
        upserted: result.upsertedCount ?? 0,
        modified: result.modifiedCount ?? 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getActivity,
  getActivityRange,
  upsertActivity,
  bulkUpsertActivity,
};
