const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const { protect, tenantIsolation } = require('../middleware/auth');
const { validate, profileValidation } = require('../middleware/validation');

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

router
  .route('/')
  .get(profileController.getProfile)
  .post(validate(profileValidation), profileController.saveProfile)
  .delete(profileController.deleteProfile);

module.exports = router;
