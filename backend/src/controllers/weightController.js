const WeightEntry = require('../models/WeightEntry');

function todayLocalISO() {
  return new Date().toISOString().slice(0, 10);
}

// @desc    Get most recent weight entry (latest reading on file)
// @route   GET /api/v1/weight
// @access  Private
const getLatestWeight = async (req, res, next) => {
  try {
    const entry = await WeightEntry.findOne({
      tenantId: req.tenantId,
      userId: req.user._id,
    }).sort({ date: -1 });
    res.status(200).json({ success: true, data: entry });
  } catch (error) {
    next(error);
  }
};

// @desc    Get range of weight entries (chart / history)
// @route   GET /api/v1/weight/range?start=YYYY-MM-DD&end=YYYY-MM-DD
// @access  Private
const getWeightRange = async (req, res, next) => {
  try {
    const { start, end } = req.query;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '') || !/^\d{4}-\d{2}-\d{2}$/.test(end || '')) {
      return res.status(400).json({ success: false, message: 'start and end must be YYYY-MM-DD' });
    }
    const entries = await WeightEntry.find({
      tenantId: req.tenantId,
      userId: req.user._id,
      date: { $gte: start, $lte: end },
    }).sort({ date: 1 });
    res.status(200).json({ success: true, data: entries });
  } catch (error) {
    next(error);
  }
};

// @desc    Upsert today's (or given date's) weight reading
// @route   POST /api/v1/weight
// @access  Private
const upsertWeight = async (req, res, next) => {
  try {
    const { date, weightKg, source } = req.body;
    if (!source || !['healthkit', 'manual'].includes(source)) {
      return res.status(400).json({ success: false, message: 'source must be "healthkit" or "manual"' });
    }
    if (typeof weightKg !== 'number' || !(weightKg > 0)) {
      return res.status(400).json({ success: false, message: 'weightKg must be a positive number' });
    }
    const targetDate = (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))
      ? date
      : todayLocalISO();

    const entry = await WeightEntry.findOneAndUpdate(
      { tenantId: req.tenantId, userId: req.user._id, date: targetDate },
      {
        tenantId: req.tenantId,
        userId: req.user._id,
        date: targetDate,
        weightKg,
        source,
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

// @desc    Bulk upsert many weight entries in one request — used by the
//          one-time HealthKit history backfill on initial connect.
// @route   POST /api/v1/weight/bulk
// @access  Private
const bulkUpsertWeight = async (req, res, next) => {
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
        if (typeof e.weightKg !== 'number' || !(e.weightKg > 0)) return null;
        return {
          updateOne: {
            filter: { tenantId: req.tenantId, userId: req.user._id, date: e.date },
            update: {
              $set: {
                tenantId: req.tenantId,
                userId: req.user._id,
                date: e.date,
                weightKg: e.weightKg,
                source: e.source,
              },
            },
            upsert: true,
          },
        };
      })
      .filter(Boolean);

    if (ops.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid entries to write' });
    }

    const result = await WeightEntry.bulkWrite(ops, { ordered: false });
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
  getLatestWeight,
  getWeightRange,
  upsertWeight,
  bulkUpsertWeight,
};
