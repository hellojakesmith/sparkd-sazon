const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const { protect } = require('../middleware/auth');

// Multer is an optional dependency — load it gracefully so the routes still
// work even if the package hasn't been installed on this dyno yet.
// When multer IS available, binary multipart uploads are used (no base64
// overhead). When it isn't, the route falls back to base64 JSON.
let upload = null;
try {
  const multer = require('multer');
  upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 },
  });
} catch (_) { /* multer not yet installed — base64 fallback active */ }

// Middleware that parses multipart/form-data if multer is available,
// otherwise passes straight through to the base64 JSON handler below.
const mediaUpload = upload
  ? upload.fields([{ name: 'media', maxCount: 10 }, { name: 'thumbnail', maxCount: 1 }])
  : (_req, _res, next) => next();

const CommunityPost = require('../models/CommunityPost');
const { recordActivity } = require('../services/streakService');
const mixpanel = require('../config/mixpanel');
const PostLike      = require('../models/PostLike');
const PostSave      = require('../models/PostSave');
const PostComment   = require('../models/PostComment');
const CommentLike   = require('../models/CommentLike');
const CommunityPoll = require('../models/CommunityPoll');
const PollVote      = require('../models/PollVote');
const Recipe        = require('../models/Recipe');
const User          = require('../models/User');

// Resolve current denormalised display fields for a list of userIds.
// Returns a Map<userIdString, {userName, userInitials, userPhotoUrl, userUsername}>.
async function resolveCurrentUserDisplay(userIds, base) {
  if (!userIds || userIds.length === 0) return new Map();
  const uniqueIds = Array.from(new Set(userIds.map((id) => String(id))));
  const users = await User.find({ _id: { $in: uniqueIds } })
    .select('username profilePhotoFileId profilePhotoUrl')
    .lean();
  const out = new Map();
  for (const u of users) {
    const username = u.username || null;
    const initials = String(username || '').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || 'U';
    // Prefer the stored profilePhotoUrl — it already has a ?v=<timestamp> cache-buster
    // set when the avatar was uploaded, so it changes when the photo changes.
    let photoUrl = u.profilePhotoUrl || null;
    if (!photoUrl && u.profilePhotoFileId) {
      photoUrl = `${base}/api/v1/auth/avatar/${u._id}?v=${u.profilePhotoFileId}`;
    }
    out.set(String(u._id), {
      userName: username || 'user',
      userInitials: initials,
      userPhotoUrl: photoUrl,
      userUsername: username,
    });
  }
  return out;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getApiBase(req) {
  if (process.env.PUBLIC_API_BASE_URL) {
    return process.env.PUBLIC_API_BASE_URL.replace(/\/$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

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

async function downloadFromGridFS(fileId) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);
  const normalizedFileId = fileId instanceof mongoose.Types.ObjectId
    ? fileId
    : new mongoose.Types.ObjectId(fileId);
  return new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(normalizedFileId);
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

async function deleteFromGridFS(fileId) {
  try {
    const db = mongoose.connection.db;
    const bucket = new GridFSBucket(db);
    await bucket.delete(new mongoose.Types.ObjectId(fileId));
  } catch (_) { /* non-fatal */ }
}

function base64ToBuffer(data) {
  const match = data.match(/^data:([^;]+);base64,(.+)$/);
  const contentType = match?.[1] || 'application/octet-stream';
  const payload = (match?.[2] || data).replace(/\s/g, '');
  return { buffer: Buffer.from(payload, 'base64'), contentType };
}

function streamGridFsFile({ res, fileId, contentType, notFoundMessage = 'Media not found.' }) {
  const db = mongoose.connection.db;
  const bucket = new GridFSBucket(db);
  const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(fileId));

  res.set('Content-Type', contentType || 'image/jpeg');
  res.set('Cache-Control', 'public, max-age=86400');

  stream.on('error', (err) => {
    // Missing GridFS files can happen when post metadata and files become out-of-sync.
    // Respond with 404 instead of letting the stream error crash the process.
    if (res.headersSent) {
      return res.end();
    }

    if (err?.code === 'ENOENT') {
      return res.status(404).json({ success: false, message: notFoundMessage });
    }

    return res.status(500).json({ success: false, message: 'Failed to stream media.' });
  });

  stream.pipe(res);
}

function normalizeMediaContentTypes(fileIds = [], contentTypes = [], fallbackType = 'application/octet-stream') {
  if (!Array.isArray(fileIds) || fileIds.length === 0) return [];
  const safeContentTypes = Array.isArray(contentTypes) ? contentTypes : [];
  return fileIds.map((_, idx) => safeContentTypes[idx] || fallbackType);
}

function normalizeRecipePhotoPayload(recipe) {
  const fileIds = Array.isArray(recipe?.photoFileIds) ? [...recipe.photoFileIds] : [];
  const contentTypes = Array.isArray(recipe?.photoContentTypes) ? [...recipe.photoContentTypes] : [];

  // Backwards-compat for legacy single-photo fields still present in older recipe docs.
  if (recipe?.photoFileId) {
    fileIds.push(recipe.photoFileId);
    contentTypes.push(recipe.photoContentType || 'image/jpeg');
  }

  return {
    fileIds,
    contentTypes: normalizeMediaContentTypes(fileIds, contentTypes, 'image/jpeg'),
  };
}

async function gridFsFileExists(fileId) {
  try {
    const db = mongoose.connection.db;
    const filesCollection = db.collection('fs.files');
    const normalizedFileId = fileId instanceof mongoose.Types.ObjectId
      ? fileId
      : new mongoose.Types.ObjectId(fileId);

    const file = await filesCollection.findOne(
      { _id: normalizedFileId },
      { projection: { _id: 1 } }
    );

    return Boolean(file);
  } catch (_) {
    return false;
  }
}

async function resolvePrimaryMediaFile(post) {
  const mediaCandidates = [
    post?.mediaFileId,
    ...(Array.isArray(post?.mediaFileIds) ? post.mediaFileIds : []),
  ].filter(Boolean);

  const seen = new Set();
  for (const fileId of mediaCandidates) {
    const key = String(fileId);
    if (seen.has(key)) continue;
    seen.add(key);

    const exists = await gridFsFileExists(fileId);
    if (exists) {
      return fileId;
    }
  }

  return null;
}

function buildPostMediaUrls(base, postId, mediaFileIds = []) {
  if (!Array.isArray(mediaFileIds) || mediaFileIds.length === 0) return [];
  return mediaFileIds.map((_, idx) => `${base}/api/v1/community/posts/${postId}/media/${idx}`);
}

function userDisplayName(user) {
  if (user.username) {
    return user.username;
  }
  return 'user';
}

function userInitials(user) {
  const seed = String(user.username || '').replace(/[^a-z0-9]/gi, '');
  return seed.slice(0, 2).toUpperCase() || 'U';
}

function sumMealNutrition(mealItems = []) {
  return mealItems.reduce((totals, item) => {
    const foodItem = item?.foodItem || {};
    const servingSize = Number(foodItem.servingSize) || 0;
    const quantity = Number(item?.quantity) || 0;
    const factor = servingSize > 0 ? quantity / servingSize : 0;

    return {
      calories: totals.calories + (Number(foodItem.calories) || 0) * factor,
      protein: totals.protein + (Number(foodItem.protein) || 0) * factor,
      carbs: totals.carbs + (Number(foodItem.carbs) || 0) * factor,
      fat: totals.fat + (Number(foodItem.fat) || 0) * factor,
      fiber: totals.fiber + (Number(foodItem.fiber) || 0) * factor,
    };
  }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
}

// ─── Annotate posts with viewer-specific flags ────────────────────────────────

async function annotatePosts(posts, viewerUserId, req) {
  if (!posts.length) return [];
  const postIds = posts.map(p => p._id);
  const base     = getApiBase(req);
  const [likes, saves, currentUsers] = await Promise.all([
    PostLike.find({ postId: { $in: postIds }, userId: viewerUserId }).lean(),
    PostSave.find({ postId: { $in: postIds }, userId: viewerUserId }).lean(),
    resolveCurrentUserDisplay(posts.map(p => p.userId), base),
  ]);
  const likedSet = new Set(likes.map(l => l.postId.toString()));
  const savedSet = new Set(saves.map(s => s.postId.toString()));

  return posts.map(p => {
    const mediaUrls = buildPostMediaUrls(base, p._id, p.mediaFileIds);
    const hasIndexedMedia = Array.isArray(p.mediaFileIds) && p.mediaFileIds.length > 0;
    const hasPrimaryMediaFile = Boolean(p.mediaFileId) || hasIndexedMedia;
    const primaryMediaUrl = hasIndexedMedia
      ? `${base}/api/v1/community/posts/${p._id}/media/0`
      : (hasPrimaryMediaFile ? `${base}/api/v1/community/posts/${p._id}/media` : null);
    const current = currentUsers.get(String(p.userId));

    return {
    ...p,
    ...(current ?? {}),
    isLiked:      likedSet.has(p._id.toString()),
    isSaved:      savedSet.has(p._id.toString()),
    isOwn:        p.userId.toString() === viewerUserId.toString(),
    mediaUrl:     primaryMediaUrl,
    mediaUrls,
    thumbnailUrl: p.thumbnailFileId ? `${base}/api/v1/community/posts/${p._id}/thumbnail` : null,
    };
  });
}

// ─── POST ROUTES ─────────────────────────────────────────────────────────────

// GET /api/v1/community/posts?tab=Posts&page=1&limit=20
router.get('/posts', protect, async (req, res) => {
  try {
    const tab   = ['Posts', 'Meals'].includes(req.query.tab) ? req.query.tab : 'Posts';
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const posts = await CommunityPost.find({ tab })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const annotated = await annotatePosts(posts, req.user._id, req);
    const total     = await CommunityPost.countDocuments({ tab });

    res.json({
      success: true,
      data: {
        posts: annotated,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/posts
// Accepts EITHER:
//   • multipart/form-data with optional `media` + `thumbnail` file fields (recommended for binary uploads)
//   • application/json with optional `mediaBase64` + `thumbnailBase64` fields (legacy / text-only)
router.post('/posts', protect, mediaUpload, async (req, res) => {
  try {
    // Support both multipart form fields and JSON body fields
    const caption       = req.body.caption;
    const tab           = req.body.tab;
    const mediaType     = req.body.mediaType;
    const mediaDuration = req.body.mediaDuration;
    const mealName      = req.body.mealName;
    const servingsRaw   = req.body.servings;
    const servings      = servingsRaw !== undefined && servingsRaw !== null && servingsRaw !== ''
      ? Number(servingsRaw)
      : null;
    // macros may arrive as a JSON string when sent via FormData
    let macros = req.body.macros ?? null;
    if (typeof macros === 'string') {
      try { macros = JSON.parse(macros); } catch { macros = null; }
    }
    let mealItems = req.body.mealItems ?? [];
    if (typeof mealItems === 'string') {
      try { mealItems = JSON.parse(mealItems); } catch { mealItems = []; }
    }
    if (!Array.isArray(mealItems)) mealItems = [];

    const mediaFileUploads = req.files?.media ?? [];     // from multipart
    const thumbFileUpload = req.files?.thumbnail?.[0];  // from multipart
    const mediaBase64     = req.body.mediaBase64;        // legacy JSON path
    const mediaBase64List = Array.isArray(req.body.mediaBase64List)
      ? req.body.mediaBase64List
      : null;
    const thumbnailBase64 = req.body.thumbnailBase64;   // legacy JSON path
    const recipeId        = req.body.recipeId ?? null;

    const hasMedia = mediaFileUploads.length > 0 || mediaBase64 || (mediaBase64List?.length ?? 0) > 0;
    if (!caption?.trim() && !hasMedia) {
      return res.status(400).json({ success: false, message: 'A caption or media is required.' });
    }
    if (tab && !['Posts', 'Meals'].includes(tab)) {
      return res.status(400).json({ success: false, message: 'Invalid tab.' });
    }

    let mediaFileId          = null;
    let mediaFileIds         = [];
    let mediaSource          = null;
    let mediaContentType     = null;
    let mediaContentTypes    = [];
    let thumbnailFileId      = null;
    let thumbnailContentType = null;

    // ── Main media file ────────────────────────────────────────────────────────
    if (mediaFileUploads.length > 0) {
      if (mediaType === 'video' && mediaFileUploads.length > 1) {
        return res.status(400).json({ success: false, message: 'Video posts can only include one media file.' });
      }

      const uploaded = await Promise.all(mediaFileUploads.map(async (file, idx) => {
        const ext      = (file.originalname || '').split('.').pop() || 'bin';
        const filename = `community-${req.user._id}-${Date.now()}-${idx}.${ext}`;
        const fileId = await uploadToGridFS({
          buffer: file.buffer,
          filename,
          contentType: file.mimetype,
          metadata: { kind: 'community_media', userId: req.user._id, index: idx },
        });
        return { fileId, contentType: file.mimetype };
      }));

      mediaFileIds      = uploaded.map(u => u.fileId);
      mediaSource       = 'upload';
      mediaContentTypes = uploaded.map(u => u.contentType);
      mediaFileId       = mediaFileIds[0] ?? null;
      mediaContentType  = mediaContentTypes[0] ?? null;
    } else if (mediaBase64List?.length) {
      const uploaded = await Promise.all(mediaBase64List.map(async (item, idx) => {
        const { buffer, contentType } = base64ToBuffer(item);
        const ext      = contentType.split('/')[1] || 'bin';
        const filename = `community-${req.user._id}-${Date.now()}-${idx}.${ext}`;
        const fileId = await uploadToGridFS({
          buffer,
          filename,
          contentType,
          metadata: { kind: 'community_media', userId: req.user._id, index: idx },
        });
        return { fileId, contentType };
      }));
      mediaFileIds      = uploaded.map(u => u.fileId);
      mediaSource       = 'upload';
      mediaContentTypes = uploaded.map(u => u.contentType);
      mediaFileId       = mediaFileIds[0] ?? null;
      mediaContentType  = mediaContentTypes[0] ?? null;
    } else if (mediaBase64) {
      // Legacy base64 path (kept for backwards compat / text posts that sneak base64 in)
      const { buffer, contentType } = base64ToBuffer(mediaBase64);
      const ext      = contentType.split('/')[1] || 'bin';
      const filename = `community-${req.user._id}-${Date.now()}.${ext}`;
      mediaFileId      = await uploadToGridFS({ buffer, filename, contentType, metadata: { kind: 'community_media', userId: req.user._id } });
      mediaContentType = contentType;
      mediaFileIds     = [mediaFileId];
      mediaSource      = 'upload';
      mediaContentTypes = [contentType];
    }

    // ── Thumbnail ─────────────────────────────────────────────────────────────
    if (thumbFileUpload) {
      const thumbFilename = `thumb-${req.user._id}-${Date.now()}.jpg`;
      thumbnailFileId      = await uploadToGridFS({ buffer: thumbFileUpload.buffer, filename: thumbFilename, contentType: thumbFileUpload.mimetype || 'image/jpeg', metadata: { kind: 'video_thumbnail', userId: req.user._id } });
      thumbnailContentType = thumbFileUpload.mimetype || 'image/jpeg';
    } else if (thumbnailBase64) {
      const { buffer: thumbBuf, contentType: thumbCT } = base64ToBuffer(thumbnailBase64);
      const thumbFilename = `thumb-${req.user._id}-${Date.now()}.jpg`;
      thumbnailFileId      = await uploadToGridFS({ buffer: thumbBuf, filename: thumbFilename, contentType: thumbCT || 'image/jpeg', metadata: { kind: 'video_thumbnail', userId: req.user._id } });
      thumbnailContentType = thumbCT || 'image/jpeg';
    }

    // ── Carry over recipe photos + ingredients if no media/items were uploaded ──
    let derivedMediaType = mediaType || null;
    if (recipeId) {
      const sourceRecipe = await Recipe.findOne({ _id: recipeId, userId: req.user._id }).lean();
      if (sourceRecipe) {
        if (!hasMedia) {
          let sourcePhotoPayload = normalizeRecipePhotoPayload(sourceRecipe);

          // Some older recipes were created from community posts before photo carry-over existed.
          // Fallback to the original post media to keep recipe re-share behavior consistent.
          if (
            sourcePhotoPayload.fileIds.length === 0 &&
            sourceRecipe.sourceCommunityPostId
          ) {
            const sourcePost = await CommunityPost.findById(sourceRecipe.sourceCommunityPostId)
              .select('mediaFileId mediaFileIds mediaContentType mediaContentTypes')
              .lean();
            if (sourcePost) {
              const postFileIds = (Array.isArray(sourcePost.mediaFileIds) && sourcePost.mediaFileIds.length > 0)
                ? sourcePost.mediaFileIds
                : (sourcePost.mediaFileId ? [sourcePost.mediaFileId] : []);
              const postContentTypes = (Array.isArray(sourcePost.mediaContentTypes) && sourcePost.mediaContentTypes.length > 0)
                ? sourcePost.mediaContentTypes
                : (sourcePost.mediaContentType ? [sourcePost.mediaContentType] : []);

              sourcePhotoPayload = {
                fileIds: postFileIds,
                contentTypes: normalizeMediaContentTypes(postFileIds, postContentTypes, 'image/jpeg'),
              };
            }
          }

          const sourceContentTypes = sourcePhotoPayload.contentTypes;

          if (sourcePhotoPayload.fileIds.length > 0) {
            // Re-upload each recipe photo as a new community media file so the
            // community media endpoint serves its own copy (avoids cross-pipeline issues)
            const reuploaded = [];
            for (let idx = 0; idx < sourcePhotoPayload.fileIds.length; idx += 1) {
              try {
                const srcFileId   = sourcePhotoPayload.fileIds[idx];
                const ct          = sourceContentTypes[idx] || 'image/jpeg';
                const buffer      = await downloadFromGridFS(srcFileId);
                const ext         = ct.split('/')[1] || 'jpg';
                const filename    = `community-${req.user._id}-${Date.now()}-${idx}.${ext}`;
                const newFileId   = await uploadToGridFS({
                  buffer,
                  filename,
                  contentType: ct,
                  metadata: { kind: 'community_media', userId: req.user._id, index: idx },
                });
                reuploaded.push({ fileId: newFileId, contentType: ct });
              } catch (_) { /* skip photos that can't be copied */ }
            }
            if (reuploaded.length > 0) {
              mediaFileIds      = reuploaded.map(u => u.fileId);
              mediaContentTypes = reuploaded.map(u => u.contentType);
              mediaFileId       = mediaFileIds[0];
              mediaContentType  = mediaContentTypes[0];
              mediaSource       = null; // these are now owned community files
              derivedMediaType  = 'photo';
            }
          }
        }
        if (mealItems.length === 0 && Array.isArray(sourceRecipe.ingredients) && sourceRecipe.ingredients.length > 0) {
          mealItems = sourceRecipe.ingredients;
        }
      }
    }

    // Fire-and-forget streak — never blocks the post response
    recordActivity(req.user._id).catch(() => {});

    const post = await CommunityPost.create({
      userId:               req.user._id,
      userName:             userDisplayName(req.user),
      userInitials:         userInitials(req.user),
      userPhotoUrl:         req.user.profilePhotoUrl || null,
      userUsername:         req.user.username || null,
      caption:              caption?.trim() || '',
      tab:                  tab || 'Posts',
      mediaType:            derivedMediaType,
      mediaFileId,
      mediaFileIds,
      mediaSource,
      mediaContentType,
      mediaContentTypes,
      mediaDuration:        mediaDuration || null,
      thumbnailFileId,
      thumbnailContentType,
      mealName:             mealName || null,
      servings:             Number.isFinite(servings) && servings > 0 ? servings : null,
      macros:               macros || null,
      mealItems:            mealItems,
    });

    mixpanel.track(req.user, 'post_created', {
      postId: String(post._id),
      tab: post.tab,
      mediaType: post.mediaType,
      mediaCount: Array.isArray(post.mediaFileIds) ? post.mediaFileIds.length : 0,
      hasRecipe: Boolean(recipeId),
    });

    const base = getApiBase(req);
    const postJson = post.toJSON();
    const mediaUrls = buildPostMediaUrls(base, postJson._id, postJson.mediaFileIds);
    res.status(201).json({
      success: true,
      data: {
        ...postJson,
        isLiked:      false,
        isSaved:      false,
        isOwn:        true,
        mediaUrl:     (postJson.mediaFileIds?.length)
          ? `${base}/api/v1/community/posts/${postJson._id}/media/0`
          : (postJson.mediaFileId ? `${base}/api/v1/community/posts/${postJson._id}/media` : null),
        mediaUrls,
        thumbnailUrl: postJson.thumbnailFileId ? `${base}/api/v1/community/posts/${postJson._id}/thumbnail` : null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/v1/community/posts/:id — edit caption, tab, meal metadata, and/or photos (owner only)
router.patch('/posts/:id', protect, mediaUpload, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });
    if (post.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not your post.' });
    }

    const { caption, tab } = req.body;
    if (caption !== undefined) post.caption = caption.trim();
    if (tab && ['Posts', 'Meals'].includes(tab)) post.tab = tab;

    // ── Meal metadata ──────────────────────────────────────────────────────────
    if (req.body.mealName !== undefined) post.mealName = req.body.mealName || null;

    if (req.body.servings !== undefined) {
      const sv = req.body.servings === null || req.body.servings === '' ? null : Number(req.body.servings);
      post.servings = Number.isFinite(sv) && sv > 0 ? sv : null;
    }

    if (req.body.macros !== undefined) {
      let macros = req.body.macros;
      if (typeof macros === 'string') { try { macros = JSON.parse(macros); } catch { macros = null; } }
      post.macros = macros || null;
    }

    if (req.body.mealItems !== undefined) {
      let mealItems = req.body.mealItems;
      if (typeof mealItems === 'string') { try { mealItems = JSON.parse(mealItems); } catch { mealItems = []; } }
      if (!Array.isArray(mealItems)) mealItems = [];
      post.mealItems = mealItems;
    }

    // ── Photo replacement ──────────────────────────────────────────────────────
    const mediaFileUploads = req.files?.media ?? [];
    const mediaBase64List  = Array.isArray(req.body.mediaBase64List) ? req.body.mediaBase64List : null;
    const mediaBase64      = req.body.mediaBase64 ?? null;

    const hasNewMedia = mediaFileUploads.length > 0 || (mediaBase64List?.length ?? 0) > 0 || mediaBase64;
    if (hasNewMedia) {
      // Delete old media files from GridFS
      const oldIds = new Set([
        ...(post.mediaFileId ? [String(post.mediaFileId)] : []),
        ...(Array.isArray(post.mediaFileIds) ? post.mediaFileIds.map(String) : []),
      ]);
      await Promise.all(Array.from(oldIds).map(id => deleteFromGridFS(id)));

      let uploaded = [];
      if (mediaFileUploads.length > 0) {
        uploaded = await Promise.all(mediaFileUploads.map(async (file, idx) => {
          const ext = (file.originalname || '').split('.').pop() || 'jpg';
          const filename = `community-${req.user._id}-${Date.now()}-${idx}.${ext}`;
          const fileId = await uploadToGridFS({ buffer: file.buffer, filename, contentType: file.mimetype, metadata: { kind: 'community_media', userId: req.user._id, index: idx } });
          return { fileId, contentType: file.mimetype };
        }));
      } else if (mediaBase64List?.length) {
        uploaded = await Promise.all(mediaBase64List.map(async (item, idx) => {
          const { buffer, contentType } = base64ToBuffer(item);
          const ext = contentType.split('/')[1] || 'jpg';
          const filename = `community-${req.user._id}-${Date.now()}-${idx}.${ext}`;
          const fileId = await uploadToGridFS({ buffer, filename, contentType, metadata: { kind: 'community_media', userId: req.user._id, index: idx } });
          return { fileId, contentType };
        }));
      } else if (mediaBase64) {
        const { buffer, contentType } = base64ToBuffer(mediaBase64);
        const ext = contentType.split('/')[1] || 'jpg';
        const filename = `community-${req.user._id}-${Date.now()}.${ext}`;
        const fileId = await uploadToGridFS({ buffer, filename, contentType, metadata: { kind: 'community_media', userId: req.user._id } });
        uploaded = [{ fileId, contentType }];
      }

      post.mediaFileIds      = uploaded.map(u => u.fileId);
      post.mediaFileId       = uploaded[0]?.fileId ?? null;
      post.mediaContentTypes = uploaded.map(u => u.contentType);
      post.mediaContentType  = uploaded[0]?.contentType ?? null;
      post.mediaType         = 'photo';
      post.mediaSource       = null;
    }

    await post.save();

    const base2     = getApiBase(req);
    const postJson2 = post.toJSON();
    const mediaUrls = buildPostMediaUrls(base2, postJson2._id, postJson2.mediaFileIds);
    res.json({
      success: true,
      data: {
        ...postJson2,
        mediaUrl: (postJson2.mediaFileIds?.length)
          ? `${base2}/api/v1/community/posts/${postJson2._id}/media/0`
          : (postJson2.mediaFileId ? `${base2}/api/v1/community/posts/${postJson2._id}/media` : null),
        mediaUrls,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/v1/community/posts/:id (owner only)
router.delete('/posts/:id', protect, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });
    if (post.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not your post.' });
    }

    if (post.mediaSource !== 'recipe_reuse') {
      const allMediaIds = new Set([
        ...(post.mediaFileId ? [String(post.mediaFileId)] : []),
        ...(Array.isArray(post.mediaFileIds) ? post.mediaFileIds.map((id) => String(id)) : []),
      ]);
      if (allMediaIds.size > 0) {
        await Promise.all(Array.from(allMediaIds).map((id) => deleteFromGridFS(id)));
      }
    }
    if (post.thumbnailFileId) await deleteFromGridFS(post.thumbnailFileId);

    // Clean up related documents
    await Promise.all([
      PostLike.deleteMany({ postId: post._id }),
      PostSave.deleteMany({ postId: post._id }),
      PostComment.deleteMany({ postId: post._id }),
    ]);

    await post.deleteOne();
    res.json({ success: true, data: null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/community/posts/:id/media — stream post media from GridFS (public read)
router.get('/posts/:id/media', async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id).lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Media not found.' });
    }

    const effectiveMediaFileId = await resolvePrimaryMediaFile(post);
    if (!effectiveMediaFileId) {
      return res.status(404).json({ success: false, message: 'Media not found.' });
    }

    const idx = Array.isArray(post.mediaFileIds)
      ? post.mediaFileIds.findIndex((id) => String(id) === String(effectiveMediaFileId))
      : -1;
    const indexedContentType = idx >= 0 && Array.isArray(post.mediaContentTypes)
      ? post.mediaContentTypes[idx]
      : null;

    streamGridFsFile({
      res,
      fileId: effectiveMediaFileId,
      contentType: indexedContentType || post.mediaContentType || post.mediaContentTypes?.[0] || (post.mediaType === 'photo' ? 'image/jpeg' : null),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/community/posts/:id/media/:index — stream indexed media for multi-photo posts
router.get('/posts/:id/media/:index', async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id).lean();
    const idx = Number(req.params.index);
    if (!post || !Array.isArray(post.mediaFileIds) || Number.isNaN(idx) || idx < 0 || idx >= post.mediaFileIds.length) {
      return res.status(404).json({ success: false, message: 'Media not found.' });
    }

    const fileId = post.mediaFileIds[idx];
    const contentType = Array.isArray(post.mediaContentTypes) ? post.mediaContentTypes[idx] : null;

    streamGridFsFile({
      res,
      fileId,
      contentType: contentType || post.mediaContentType || (post.mediaType === 'photo' ? 'image/jpeg' : null),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/community/posts/:id/thumbnail — serve video thumbnail from GridFS (public read)
router.get('/posts/:id/thumbnail', async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id).lean();
    if (!post || !post.thumbnailFileId) {
      return res.status(404).json({ success: false, message: 'Thumbnail not found.' });
    }

    streamGridFsFile({
      res,
      fileId: post.thumbnailFileId,
      contentType: post.thumbnailContentType || 'image/jpeg',
      notFoundMessage: 'Thumbnail not found.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/posts/:id/save-as-recipe — any authenticated user saves a meal post as a recipe
router.post('/posts/:id/save-as-recipe', protect, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id).lean();
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });
    if (post.tab !== 'Meals') {
      return res.status(400).json({ success: false, message: 'Only meal posts can be saved as recipes.' });
    }

    const mealItems = Array.isArray(post.mealItems) ? post.mealItems : [];
    const servings = 1;

    // Build ingredients from mealItems
    const ingredients = mealItems.map(item => ({
      foodItem: {
        id: item.foodItem?.id ?? null,
        name: item.foodItem?.name ?? 'Unknown',
        calories: item.foodItem?.calories ?? 0,
        protein: item.foodItem?.protein ?? 0,
        carbs: item.foodItem?.carbs ?? 0,
        fat: item.foodItem?.fat ?? 0,
        fiber: item.foodItem?.fiber ?? 0,
        servingSize: item.foodItem?.servingSize ?? 1,
        servingUnit: item.foodItem?.servingUnit ?? 'g',
      },
      quantity: item.quantity ?? 1,
    }));

    // Compute nutrition totals from mealItems (or fall back to post macros)
    let totalNutrition = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    if (mealItems.length > 0) {
      totalNutrition = mealItems.reduce((acc, item) => {
        const fi = item.foodItem ?? {};
        const ss = Number(fi.servingSize) || 1;
        const qty = Number(item.quantity) || 1;
        const factor = qty / ss;
        return {
          calories: acc.calories + (Number(fi.calories) || 0) * factor,
          protein:  acc.protein  + (Number(fi.protein)  || 0) * factor,
          carbs:    acc.carbs    + (Number(fi.carbs)    || 0) * factor,
          fat:      acc.fat      + (Number(fi.fat)      || 0) * factor,
          fiber:    acc.fiber    + (Number(fi.fiber)    || 0) * factor,
        };
      }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
    } else if (post.macros) {
      totalNutrition = { fiber: 0, ...post.macros };
    }

    const perServingNutrition = {
      calories: totalNutrition.calories / servings,
      protein:  totalNutrition.protein  / servings,
      carbs:    totalNutrition.carbs    / servings,
      fat:      totalNutrition.fat      / servings,
      fiber:    totalNutrition.fiber    / servings,
    };

    const recipeName = req.body.name || post.mealName || 'Community Recipe';

    // Carry over photos from the community post
    const photoFileIds = (post.mediaFileIds?.length)
      ? post.mediaFileIds
      : (post.mediaFileId ? [post.mediaFileId] : []);
    const photoContentTypes = (post.mediaContentTypes?.length)
      ? post.mediaContentTypes
      : (post.mediaContentType ? [post.mediaContentType] : []);

    const recipe = await Recipe.create({
      tenantId: req.user.tenantId,
      userId: req.user._id,
      name: recipeName,
      servings,
      ingredients,
      totalNutrition,
      perServingNutrition,
      sourceCommunityPostId: post._id,
      description: post.caption ? post.caption.slice(0, 500) : undefined,
      photoFileIds,
      photoContentTypes,
    });

    res.status(201).json({ success: true, data: recipe });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── LIKE ROUTES ─────────────────────────────────────────────────────────────

// GET /api/v1/community/posts/:id/likes — list users who liked (paginated)
router.get('/posts/:id/likes', protect, async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 30);
    const skip  = (page - 1) * limit;

    const [likes, total] = await Promise.all([
      PostLike.find({ postId: req.params.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'username profilePhotoUrl')
        .lean(),
      PostLike.countDocuments({ postId: req.params.id }),
    ]);

    const base  = getApiBase(req);
    const users = likes.map(l => {
      const u = l.userId;
      if (!u) return null;
      const username = u.username || null;
      const initials = String(username || '').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || 'U';
      return {
        userId:      u._id,
        userName:    username || 'user',
        userInitials: initials,
        userUsername: username,
        userPhotoUrl: u.profilePhotoUrl
          ? `${base}/api/v1/auth/avatar/${u._id}`
          : null,
        likedAt: l.createdAt,
      };
    }).filter(Boolean);

    res.json({ success: true, data: { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/posts/:id/like  — toggle like
router.post('/posts/:id/like', protect, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });

    const existing = await PostLike.findOne({ postId: post._id, userId: req.user._id });
    if (existing) {
      await existing.deleteOne();
      post.likeCount = Math.max(0, post.likeCount - 1);
      await post.save();
      return res.json({ success: true, data: { liked: false, likeCount: post.likeCount } });
    }

    await PostLike.create({ postId: post._id, userId: req.user._id });
    post.likeCount += 1;
    await post.save();
    mixpanel.track(req.user, 'post_liked', { postId: String(post._id), authorId: String(post.userId) });
    res.json({ success: true, data: { liked: true, likeCount: post.likeCount } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── SAVE ROUTES ─────────────────────────────────────────────────────────────

// POST /api/v1/community/posts/:id/save  — toggle save
router.post('/posts/:id/save', protect, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });

    const existing = await PostSave.findOne({ postId: post._id, userId: req.user._id });
    if (existing) {
      await existing.deleteOne();
      post.saveCount = Math.max(0, post.saveCount - 1);
      await post.save();
      return res.json({ success: true, data: { saved: false } });
    }

    await PostSave.create({ postId: post._id, userId: req.user._id });
    post.saveCount += 1;
    await post.save();

    let recipeId = null;
    if (post.tab === 'Meals' && Array.isArray(post.mealItems) && post.mealItems.length > 0) {
      const existingRecipe = await Recipe.findOne({
        userId: req.user._id,
        tenantId: req.tenantId,
        sourceCommunityPostId: post._id,
      }).lean();

      if (existingRecipe) {
        recipeId = existingRecipe._id;
      } else {
        const totalNutrition = sumMealNutrition(post.mealItems);
        const createdRecipe = await Recipe.create({
          userId: req.user._id,
          tenantId: req.tenantId,
          sourceCommunityPostId: post._id,
          name: post.mealName || 'Saved community meal',
          servings: 1,
          ingredients: post.mealItems,
          totalNutrition,
          perServingNutrition: totalNutrition,
        });
        recipeId = createdRecipe._id;
      }
    }

    res.json({ success: true, data: { saved: true, recipeId } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── COMMENT ROUTES ───────────────────────────────────────────────────────────

// GET /api/v1/community/posts/:id/comments?page=1&limit=30
router.get('/posts/:id/comments', protect, async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 30);
    const skip  = (page - 1) * limit;

    const [comments, total] = await Promise.all([
      PostComment.find({ postId: req.params.id })
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PostComment.countDocuments({ postId: req.params.id }),
    ]);

    // Annotate with viewer likes + voice URLs + current user display
    const commentIds = comments.map(c => c._id);
    const base       = getApiBase(req);
    const [myLikes, currentUsers] = await Promise.all([
      CommentLike.find({ commentId: { $in: commentIds }, userId: req.user._id }).lean(),
      resolveCurrentUserDisplay(comments.map(c => c.userId), base),
    ]);
    const likedSet   = new Set(myLikes.map(l => l.commentId.toString()));

    const annotated = comments.map(c => ({
      ...c,
      ...(currentUsers.get(String(c.userId)) ?? {}),
      isLiked:   likedSet.has(c._id.toString()),
      voiceUrl:  c.voiceFileId ? `${base}/api/v1/community/comments/${c._id}/voice` : null,
    }));

    res.json({ success: true, data: { comments: annotated, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/posts/:id/comments
router.post('/posts/:id/comments', protect, async (req, res) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });

    const { type, text, voiceBase64, voiceDuration } = req.body;

    if (!['text', 'voice'].includes(type)) {
      return res.status(400).json({ success: false, message: 'type must be "text" or "voice".' });
    }
    if (type === 'text' && !text?.trim()) {
      return res.status(400).json({ success: false, message: 'text is required for text comments.' });
    }
    if (type === 'voice' && !voiceBase64) {
      return res.status(400).json({ success: false, message: 'voiceBase64 is required for voice comments.' });
    }

    let voiceFileId      = null;
    let voiceContentType = null;

    if (type === 'voice' && voiceBase64) {
      const { buffer, contentType } = base64ToBuffer(voiceBase64);
      const filename = `voice-${req.user._id}-${Date.now()}.webm`;
      voiceFileId      = await uploadToGridFS({ buffer, filename, contentType: contentType || 'audio/webm', metadata: { kind: 'voice_comment', userId: req.user._id } });
      voiceContentType = contentType || 'audio/webm';
    }

    const comment = await PostComment.create({
      postId:           post._id,
      userId:           req.user._id,
      userName:         userDisplayName(req.user),
      userInitials:     userInitials(req.user),
      userPhotoUrl:     req.user.profilePhotoUrl || null,
      userUsername:     req.user.username || null,
      type,
      text:             type === 'text' ? text.trim() : null,
      voiceFileId,
      voiceContentType,
      voiceDuration:    voiceDuration || null,
    });

    post.commentCount += 1;
    await post.save();

    mixpanel.track(req.user, 'post_commented', {
      postId: String(post._id),
      authorId: String(post.userId),
      commentType: type,
    });

    const base = getApiBase(req);
    res.status(201).json({
      success: true,
      data: {
        ...comment.toJSON(),
        isLiked:  false,
        voiceUrl: voiceFileId ? `${base}/api/v1/community/comments/${comment._id}/voice` : null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/v1/community/comments/:id (owner only)
router.delete('/comments/:id', protect, async (req, res) => {
  try {
    const comment = await PostComment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found.' });
    if (comment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not your comment.' });
    }

    if (comment.voiceFileId) await deleteFromGridFS(comment.voiceFileId);
    await CommentLike.deleteMany({ commentId: comment._id });

    const post = await CommunityPost.findById(comment.postId);
    if (post) { post.commentCount = Math.max(0, post.commentCount - 1); await post.save(); }

    await comment.deleteOne();
    res.json({ success: true, data: null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/community/comments/:id/voice — stream voice note from GridFS (public read)
router.get('/comments/:id/voice', async (req, res) => {
  try {
    const comment = await PostComment.findById(req.params.id).lean();
    if (!comment || !comment.voiceFileId) {
      return res.status(404).json({ success: false, message: 'Voice note not found.' });
    }

    streamGridFsFile({
      res,
      fileId: comment.voiceFileId,
      contentType: comment.voiceContentType || 'audio/webm',
      notFoundMessage: 'Voice note not found.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/comments/:id/like — toggle comment like
router.post('/comments/:id/like', protect, async (req, res) => {
  try {
    const comment = await PostComment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found.' });

    const existing = await CommentLike.findOne({ commentId: comment._id, userId: req.user._id });
    if (existing) {
      await existing.deleteOne();
      comment.likeCount = Math.max(0, comment.likeCount - 1);
      await comment.save();
      return res.json({ success: true, data: { liked: false, likeCount: comment.likeCount } });
    }

    await CommentLike.create({ commentId: comment._id, userId: req.user._id });
    comment.likeCount += 1;
    await comment.save();
    res.json({ success: true, data: { liked: true, likeCount: comment.likeCount } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── POLL ROUTES ──────────────────────────────────────────────────────────────

// GET /api/v1/community/polls?page=1&limit=20
router.get('/polls', protect, async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const [polls, total] = await Promise.all([
      CommunityPoll.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      CommunityPoll.countDocuments(),
    ]);

    // Annotate with viewer's vote + current user display
    const pollIds  = polls.map(p => p._id);
    const base     = getApiBase(req);
    const [myVotes, currentUsers] = await Promise.all([
      PollVote.find({ pollId: { $in: pollIds }, userId: req.user._id }).lean(),
      resolveCurrentUserDisplay(polls.map(p => p.userId), base),
    ]);
    const voteMap  = {};
    myVotes.forEach(v => { voteMap[v.pollId.toString()] = v.optionId.toString(); });

    const annotated = polls.map(p => ({
      ...p,
      ...(currentUsers.get(String(p.userId)) ?? {}),
      isOwn:         p.userId.toString() === req.user._id.toString(),
      votedOptionId: voteMap[p._id.toString()] || null,
      isOpen:        p.endsAt > new Date(),
    }));

    res.json({ success: true, data: { polls: annotated, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/polls
router.post('/polls', protect, async (req, res) => {
  try {
    const { question, options, duration } = req.body; // duration: '1d' | '3d' | '7d'

    if (!question?.trim()) return res.status(400).json({ success: false, message: 'question is required.' });
    if (!Array.isArray(options) || options.length < 2 || options.length > 6) {
      return res.status(400).json({ success: false, message: 'Polls must have 2–6 options.' });
    }

    const days   = duration === '3d' ? 3 : duration === '7d' ? 7 : 1;
    const endsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const poll = await CommunityPoll.create({
      userId:       req.user._id,
      userName:     userDisplayName(req.user),
      userInitials: userInitials(req.user),
      userPhotoUrl: req.user.profilePhotoUrl || null,
      userUsername: req.user.username || null,
      question:     question.trim(),
      options:      options.map(label => ({ label: String(label).trim(), voteCount: 0 })),
      endsAt,
    });

    res.status(201).json({
      success: true,
      data: { ...poll.toJSON(), isOwn: true, votedOptionId: null, isOpen: true },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/community/polls/:id/vote
router.post('/polls/:id/vote', protect, async (req, res) => {
  try {
    const poll = await CommunityPoll.findById(req.params.id);
    if (!poll) return res.status(404).json({ success: false, message: 'Poll not found.' });
    if (poll.endsAt < new Date()) return res.status(400).json({ success: false, message: 'Poll has ended.' });

    const { optionId } = req.body;
    const option = poll.options.id(optionId);
    if (!option) return res.status(400).json({ success: false, message: 'Invalid option.' });

    // One vote per user — idempotent upsert
    const existing = await PollVote.findOne({ pollId: poll._id, userId: req.user._id });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Already voted.' });
    }

    await PollVote.create({ pollId: poll._id, userId: req.user._id, optionId: option._id });
    option.voteCount += 1;
    poll.totalVotes  += 1;
    await poll.save();

    res.json({
      success: true,
      data: { poll: { ...poll.toJSON(), isOpen: poll.endsAt > new Date(), votedOptionId: option._id.toString(), isOwn: poll.userId.toString() === req.user._id.toString() } },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/v1/community/polls/:id (owner only)
router.delete('/polls/:id', protect, async (req, res) => {
  try {
    const poll = await CommunityPoll.findById(req.params.id);
    if (!poll) return res.status(404).json({ success: false, message: 'Poll not found.' });
    if (poll.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not your poll.' });
    }

    await PollVote.deleteMany({ pollId: poll._id });
    await poll.deleteOne();
    res.json({ success: true, data: null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
