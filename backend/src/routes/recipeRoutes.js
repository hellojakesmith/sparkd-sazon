const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const recipeController = require('../controllers/recipeController');
const { protect, tenantIsolation } = require('../middleware/auth');
const Recipe = require('../models/Recipe');

// Optional multer for multipart uploads
let upload = null;
try {
  const multer = require('multer');
  upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
} catch (_) {}

const photoUpload = upload
  ? upload.fields([{ name: 'photos', maxCount: 10 }])
  : (_req, _res, next) => next();

// ─── GridFS helpers ───────────────────────────────────────────────────────────

async function uploadToGridFS({ buffer, filename, contentType, metadata }) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType, metadata });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(buffer);
  });
}

async function deleteFromGridFS(fileId) {
  try {
    const db = mongoose.connection.db;
    const bucket = new GridFSBucket(db);
    await bucket.delete(new mongoose.Types.ObjectId(fileId));
  } catch (_) {}
}

function base64ToBuffer(data) {
  const match = data.match(/^data:([^;]+);base64,(.+)$/);
  const contentType = match?.[1] || 'application/octet-stream';
  const payload = (match?.[2] || data).replace(/\s/g, '');
  return { buffer: Buffer.from(payload, 'base64'), contentType };
}

async function downloadGridFsToBuffer(fileId) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);
  const normalizedFileId = fileId instanceof mongoose.Types.ObjectId
    ? fileId
    : new mongoose.Types.ObjectId(fileId);

  return new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(normalizedFileId);
    const chunks = [];

    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

// All routes are protected and tenant-isolated
router.use(protect);
router.use(tenantIsolation);

// Preset cookbook recipes (must be before /:id to avoid param capture)
router.get('/preset', recipeController.getPresetRecipes);

router
  .route('/')
  .get(recipeController.getRecipes)
  .post(recipeController.createRecipe);

router
  .route('/:id')
  .get(recipeController.getRecipe)
  .put(recipeController.updateRecipe)
  .delete(recipeController.deleteRecipe);

// POST /api/v1/recipes/:id/save
// Save another user's recipe into the current user's recipe list while creating
// brand-new photo files owned by the newly created recipe.
router.post('/:id/save', async (req, res) => {
  try {
    const sourceRecipe = await Recipe.findById(req.params.id).lean();
    if (!sourceRecipe) {
      return res.status(404).json({ success: false, message: 'Recipe not found.' });
    }

    const ingredients = Array.isArray(sourceRecipe.ingredients) ? sourceRecipe.ingredients : [];
    const totalNutrition = sourceRecipe.totalNutrition ?? { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    const servings = Math.max(Number(sourceRecipe.servings) || 1, 1);
    const perServingNutrition = sourceRecipe.perServingNutrition ?? {
      calories: totalNutrition.calories / servings,
      protein: totalNutrition.protein / servings,
      carbs: totalNutrition.carbs / servings,
      fat: totalNutrition.fat / servings,
      fiber: totalNutrition.fiber / servings,
    };

    const recipe = await Recipe.create({
      tenantId: req.tenantId,
      userId: req.user._id,
      name: req.body?.name || sourceRecipe.name || 'Saved Recipe',
      servings,
      ingredients,
      totalNutrition,
      perServingNutrition,
      description: sourceRecipe.description,
      tags: Array.isArray(sourceRecipe.tags) ? sourceRecipe.tags : [],
      photoFileIds: [],
      photoContentTypes: [],
    });

    const sourcePhotoFileIds = Array.isArray(sourceRecipe.photoFileIds) ? sourceRecipe.photoFileIds : [];
    const sourcePhotoContentTypes = Array.isArray(sourceRecipe.photoContentTypes) ? sourceRecipe.photoContentTypes : [];

    const copiedUploads = [];
    for (let idx = 0; idx < sourcePhotoFileIds.length; idx += 1) {
      const sourceFileId = sourcePhotoFileIds[idx];
      const sourceContentType = sourcePhotoContentTypes[idx] || 'image/jpeg';
      try {
        const buffer = await downloadGridFsToBuffer(sourceFileId);
        const ext = sourceContentType.split('/')[1] || 'jpg';
        const filename = `recipe-${recipe._id}-${Date.now()}-${idx}.${ext}`;
        const fileId = await uploadToGridFS({
          buffer,
          filename,
          contentType: sourceContentType,
          metadata: { kind: 'recipe_photo', recipeId: recipe._id, userId: req.user._id, sourceRecipeId: sourceRecipe._id },
        });
        copiedUploads.push({ fileId, contentType: sourceContentType });
      } catch (_) {
        // Skip missing/stale source media and allow fallback URL copying below.
      }
    }

    const fallbackPhotoUrls = Array.isArray(req.body?.fallbackPhotoUrls)
      ? req.body.fallbackPhotoUrls.filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url))
      : [];

    if (copiedUploads.length === 0 && fallbackPhotoUrls.length > 0) {
      for (let idx = 0; idx < fallbackPhotoUrls.length; idx += 1) {
        const url = fallbackPhotoUrls[idx];
        try {
          const response = await fetch(url);
          if (!response.ok) continue;
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const contentType = response.headers.get('content-type') || 'image/jpeg';
          const ext = contentType.split('/')[1] || 'jpg';
          const filename = `recipe-${recipe._id}-${Date.now()}-fallback-${idx}.${ext}`;
          const fileId = await uploadToGridFS({
            buffer,
            filename,
            contentType,
            metadata: { kind: 'recipe_photo', recipeId: recipe._id, userId: req.user._id, sourceRecipeId: sourceRecipe._id, source: 'fallback_url' },
          });
          copiedUploads.push({ fileId, contentType });
        } catch (_) {
          // Ignore fallback copy failure per-photo; recipe save itself should still work.
        }
      }
    }

    if (copiedUploads.length > 0) {
      recipe.photoFileIds = copiedUploads.map((u) => u.fileId);
      recipe.photoContentTypes = copiedUploads.map((u) => u.contentType);
      await recipe.save();
    }

    return res.status(201).json({ success: true, data: recipe });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/recipes/:id/photos — upload one or more photos to a recipe
// Accepts multipart (field: photos) OR JSON with photoBase64List array
router.post('/:id/photos', photoUpload, async (req, res) => {
  try {
    const recipe = await Recipe.findOne({ _id: req.params.id, userId: req.user._id, tenantId: req.tenantId });
    if (!recipe) return res.status(404).json({ success: false, message: 'Recipe not found.' });

    const photoFiles = req.files?.photos ?? [];
    const photoBase64List = Array.isArray(req.body.photoBase64List) ? req.body.photoBase64List : null;

    if (photoFiles.length === 0 && !photoBase64List?.length) {
      return res.status(400).json({ success: false, message: 'No photos provided.' });
    }

    let uploads = [];
    if (photoFiles.length > 0) {
      uploads = await Promise.all(photoFiles.map(async (file, idx) => {
        const ext = (file.originalname || '').split('.').pop() || 'jpg';
        const filename = `recipe-${recipe._id}-${Date.now()}-${idx}.${ext}`;
        const fileId = await uploadToGridFS({
          buffer: file.buffer, filename, contentType: file.mimetype,
          metadata: { kind: 'recipe_photo', recipeId: recipe._id, userId: req.user._id },
        });
        return { fileId, contentType: file.mimetype };
      }));
    } else {
      uploads = await Promise.all(photoBase64List.map(async (item, idx) => {
        const { buffer, contentType } = base64ToBuffer(item);
        const ext = contentType.split('/')[1] || 'jpg';
        const filename = `recipe-${recipe._id}-${Date.now()}-${idx}.${ext}`;
        const fileId = await uploadToGridFS({
          buffer, filename, contentType,
          metadata: { kind: 'recipe_photo', recipeId: recipe._id, userId: req.user._id },
        });
        return { fileId, contentType };
      }));
    }

    recipe.photoFileIds.push(...uploads.map(u => u.fileId));
    recipe.photoContentTypes.push(...uploads.map(u => u.contentType));
    await recipe.save();

    res.json({ success: true, data: recipe });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/v1/recipes/:id/photos/:index — remove a photo by index
router.delete('/:id/photos/:index', async (req, res) => {
  try {
    const recipe = await Recipe.findOne({ _id: req.params.id, userId: req.user._id, tenantId: req.tenantId });
    if (!recipe) return res.status(404).json({ success: false, message: 'Recipe not found.' });

    const idx = Number(req.params.index);
    if (Number.isNaN(idx) || idx < 0 || idx >= recipe.photoFileIds.length) {
      return res.status(404).json({ success: false, message: 'Photo not found.' });
    }

    const fileId = recipe.photoFileIds[idx];
    await deleteFromGridFS(fileId);
    recipe.photoFileIds.splice(idx, 1);
    recipe.photoContentTypes.splice(idx, 1);
    await recipe.save();

    res.json({ success: true, data: recipe });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/recipes/:id/photos/:index — serve a recipe photo from GridFS
// Ownership is intentionally not enforced here: recipes appear on public profiles,
// so any authenticated user must be able to load the photo.
router.get('/:id/photos/:index', async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.id).lean();
    const idx = Number(req.params.index);
    if (!recipe || !Array.isArray(recipe.photoFileIds) || Number.isNaN(idx) || idx < 0 || idx >= recipe.photoFileIds.length) {
      return res.status(404).json({ success: false, message: 'Photo not found.' });
    }

    const db = mongoose.connection.db;
    const bucket = new GridFSBucket(db);
    const contentType = recipe.photoContentTypes?.[idx] || 'image/jpeg';
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'public, max-age=86400');
    const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(recipe.photoFileIds[idx]));
    // GridFS emits 'error' when a referenced file is missing. Without a listener,
    // the unhandled error crashes the whole dyno via uncaughtException.
    stream.on('error', (err) => {
      if (res.headersSent) return res.end();
      res.status(err?.code === 'ENOENT' ? 404 : 500).json({ success: false, message: 'Photo not found.' });
    });
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
