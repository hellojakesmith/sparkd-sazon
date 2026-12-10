const express = require('express');
const router = express.Router();
const userSettingsController = require('../controllers/userSettingsController');
const { protect, tenantIsolation } = require('../middleware/auth');

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

router
  .route('/')
  .get(userSettingsController.getSettings)
  .put(userSettingsController.updateSettings);

module.exports = router;
