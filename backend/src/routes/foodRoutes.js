const express = require('express');
const router  = express.Router();
const {
  searchFoodsController,
  getFoodByIdController,
  getFoodByBarcodeController,
} = require('../controllers/foodController');
const { protect } = require('../middleware/auth');
const { requireEntitlement } = require('../middleware/entitlement');

// All food routes require authentication
router.use(protect);
router.use(requireEntitlement); // paywall: client data, same gate as /sazon

/** GET /api/v1/foods/search?q=chicken&pageSize=25&page=1 */
router.get('/search', searchFoodsController);

/** GET /api/v1/foods/barcode/:upc  — must be before /:fdcId */
router.get('/barcode/:upc', getFoodByBarcodeController);

/** GET /api/v1/foods/:fdcId */
router.get('/:fdcId', getFoodByIdController);

module.exports = router;
