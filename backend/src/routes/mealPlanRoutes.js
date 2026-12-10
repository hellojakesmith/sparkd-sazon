const express = require('express');
const router = express.Router();
const mealPlanController = require('../controllers/mealPlanController');
const { protect, tenantIsolation } = require('../middleware/auth');

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

router
  .route('/')
  .get(mealPlanController.getMealPlans)
  .post(mealPlanController.createMealPlan);

router
  .route('/:id')
  .get(mealPlanController.getMealPlan)
  .put(mealPlanController.updateMealPlan)
  .delete(mealPlanController.deleteMealPlan);

module.exports = router;
