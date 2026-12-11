const express = require('express');
const router = express.Router();
const { protect, tenantIsolation } = require('../middleware/auth');
const { requireEntitlement } = require('../middleware/entitlement');
const svc = require('../services/myRecipeService');

/**
 * My Recipes + the logger's fast paths (base /api/v1/my-recipes).
 * Private to the client who saved them: same auth + tenant + entitlement
 * gate as /meals and /sazon, every query owner-scoped in the service, and
 * no route here can reach Diana's menu.
 */

const handle = (fn) => async (req, res, next) => {
  try {
    const { status = 200, data } = await fn(req);
    res.status(status).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

router.use(protect);
router.use(tenantIsolation);
router.use(requireEntitlement); // paywall: client data, same gate as /meals

router.get('/', handle(async (req) => ({ data: await svc.listRecipes(req.user._id, req.tenantId) })));
router.post('/', handle(async (req) => ({
  status: 201, data: await svc.createRecipe(req.user._id, req.tenantId, req.body || {}),
})));

// Named paths before /:id, or Express reads them as recipe ids.
router.get('/recent-foods', handle(async (req) => ({
  data: await svc.recentFoods(req.user._id, req.tenantId, req.query.limit),
})));
router.post('/from-meals', handle(async (req) => ({
  status: 201, data: await svc.createRecipeFromMeals(req.user._id, req.tenantId, req.body || {}),
})));
// A whole staged meal in one call: validated up front, reflowed once, and
// the real new day comes back for the confirmation.
router.post('/log-items', handle(async (req) => ({
  status: 201, data: await svc.logItems(req.user._id, req.tenantId, req.body || {}),
})));

router.get('/:id', handle(async (req) => ({
  data: await svc.getRecipe(req.params.id, req.user._id, req.tenantId),
})));
router.put('/:id', handle(async (req) => ({
  data: await svc.updateRecipe(req.params.id, req.user._id, req.tenantId, req.body || {}),
})));
router.delete('/:id', handle(async (req) => ({
  data: await svc.deleteRecipe(req.params.id, req.user._id, req.tenantId),
})));
router.post('/:id/log', handle(async (req) => ({
  status: 201, data: await svc.logRecipe(req.params.id, req.user._id, req.tenantId, req.body || {}),
})));

module.exports = router;
