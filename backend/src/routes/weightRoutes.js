const express = require('express');
const router = express.Router();
const weightController = require('../controllers/weightController');
const { protect, tenantIsolation } = require('../middleware/auth');

router.use(protect);
router.use(tenantIsolation);

router.get('/range', weightController.getWeightRange);
router.post('/bulk', weightController.bulkUpsertWeight);
router
  .route('/')
  .get(weightController.getLatestWeight)
  .post(weightController.upsertWeight);

module.exports = router;
