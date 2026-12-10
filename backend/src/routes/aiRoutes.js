const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect, tenantIsolation } = require('../middleware/auth');
const { requireEntitlement } = require('../middleware/entitlement');

// Food-logging AI only. AI Coach chat, daily suggestions, meal planner,
// shopping list, shakes, kitchen inventory and macro calculation were
// removed for Spark'd Sazon — Diana writes the menu, clients enter targets.

let photoUpload = (_req, _res, next) => next();
try {
  const multer = require('multer');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 5 } });
  photoUpload = upload.fields([{ name: 'photos', maxCount: 5 }]);
} catch (_) {}

router.use(protect);
router.use(tenantIsolation);
router.use(requireEntitlement); // paywall: client data, same gate as /sazon

// POST /api/v1/ai/log-from-description - Parse natural language meal description into food items
router.post('/log-from-description', aiController.logFromDescription);

// POST /api/v1/ai/log-chat - Conversational meal logging with follow-up questions
router.post('/log-chat', photoUpload, aiController.logChat);

// POST /api/v1/ai/log-photo - One-shot photo-only meal logging
router.post('/log-photo', photoUpload, aiController.logPhoto);

module.exports = router;
