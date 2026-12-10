const express = require('express');
const router = express.Router();
const activityController = require('../controllers/activityController');
const { protect, tenantIsolation } = require('../middleware/auth');

router.use(protect);
router.use(tenantIsolation);

router.get('/range', activityController.getActivityRange);
router.post('/bulk', activityController.bulkUpsertActivity);
router
  .route('/')
  .get(activityController.getActivity)
  .post(activityController.upsertActivity);

module.exports = router;
