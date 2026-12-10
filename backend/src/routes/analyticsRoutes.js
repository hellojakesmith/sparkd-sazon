const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { protect, tenantIsolation } = require('../middleware/auth');

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

router.get('/weekly', analyticsController.getWeeklySummary);
router.get('/history', analyticsController.getWeeklyHistory);

module.exports = router;
