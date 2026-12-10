const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect, tenantIsolation } = require('../middleware/auth');

// Optional multer for multipart photo uploads (kitchen-inventory + meal logging)
let kitchenPhotoUpload = (_req, _res, next) => next();
let logChatPhotoUpload = (_req, _res, next) => next();
let logPhotoUpload = (_req, _res, next) => next();
try {
  const multer = require('multer');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 5 } });
  kitchenPhotoUpload = upload.fields([{ name: 'photos', maxCount: 5 }]);
  logChatPhotoUpload = upload.fields([{ name: 'photos', maxCount: 5 }]);
  logPhotoUpload = upload.fields([{ name: 'photos', maxCount: 5 }]);
} catch (_) {}

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

// POST /api/v1/ai/chat - Chat with AI nutrition coach
router.post('/chat', aiController.chat);

// POST /api/v1/ai/calculate-macros - Claude macro calculation preview
router.post('/calculate-macros', aiController.calculateMacros);

// POST /api/v1/ai/macros - Save macro profile calculated by AI agent
router.post('/macros', aiController.saveMacros);

// POST /api/v1/ai/meal-plan - Generate a full AI meal plan
router.post('/meal-plan', aiController.generateMealPlan);

// POST /api/v1/ai/meal-plan/section - Regenerate one section of an existing plan
router.post('/meal-plan/section', aiController.regenerateMealSection);

// POST /api/v1/ai/meal-plan/adjust-macros - Adjust quantities to hit macro targets
router.post('/meal-plan/adjust-macros', aiController.adjustMacros);

// GET /api/v1/ai/tips - Personalised daily tips based on today's progress
router.get('/tips', aiController.getTips);

// POST /api/v1/ai/protein-shakes - Generate 4 personalised protein shake ideas
router.post('/protein-shakes', aiController.generateProteinShakes);

// POST /api/v1/ai/log-from-description - Parse natural language meal description into food items
router.post('/log-from-description', aiController.logFromDescription);

// POST /api/v1/ai/log-chat - Conversational meal logging with follow-up questions
router.post('/log-chat', logChatPhotoUpload, aiController.logChat);

// POST /api/v1/ai/log-photo - One-shot photo-only meal logging
router.post('/log-photo', logPhotoUpload, aiController.logPhoto);

// POST /api/v1/ai/kitchen-inventory - Analyze 1-5 kitchen photos → ingredient list
router.post('/kitchen-inventory', kitchenPhotoUpload, aiController.analyzeKitchenInventory);

module.exports = router;
