/**
 * User discovery + social routes
 */

const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const User = require('../models/User');
const CommunityPost = require('../models/CommunityPost');
const Recipe = require('../models/Recipe');
const { protect } = require('../middleware/auth');
const { getStreak } = require('../services/streakService');
const mixpanel = require('../config/mixpanel');

router.use(protect);

function getApiBase(req) {
  if (process.env.PUBLIC_API_BASE_URL) {
    return process.env.PUBLIC_API_BASE_URL.replace(/\/$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

async function getRelationship(viewerId, targetId) {
  const [viewer, target] = await Promise.all([
    User.findById(viewerId).select('following').lean(),
    User.findById(targetId).select('following').lean(),
  ]);

  const isFollowing = (viewer?.following || []).some((id) => String(id) === String(targetId));
  const followsYou = (target?.following || []).some((id) => String(id) === String(viewerId));

  return {
    isFollowing,
    followsYou,
    isFriend: isFollowing && followsYou,
  };
}

async function getSocialCounts(userId) {
  const [followers, user] = await Promise.all([
    User.countDocuments({ following: userId, isActive: true }),
    User.findById(userId).select('following').lean(),
  ]);

  const followingCount = (user?.following || []).length;
  const friendDocs = await User.find({ _id: { $in: user?.following || [] }, following: userId, isActive: true })
    .select('_id')
    .lean();

  return {
    followers,
    following: followingCount,
    friends: friendDocs.length,
  };
}

// ─── Search users by username ─────────────────────────────────────────────────
// GET /api/v1/users/search?q=clever-po&limit=20
router.get('/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim().toLowerCase();
    if (!q) return res.json({ success: true, data: [] });

    const limit = Math.min(30, parseInt(req.query.limit, 10) || 20);

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const users = await User.find({
      username: { $regex: escaped, $options: 'i' },
      _id: { $ne: req.user._id },
      isActive: true,
    })
      .select('username profilePhotoUrl following')
      .limit(limit)
      .lean();

    const myFollowing = await User.findById(req.user._id).select('following').lean();
    const followingSet = new Set((myFollowing?.following || []).map(String));

    const mapped = users.map((u) => ({
      _id: u._id,
      username: u.username,
      profilePhotoUrl: u.profilePhotoUrl,
      isFollowing: followingSet.has(String(u._id)),
      followerCount: 0,
    }))
      // Keep behavior social-app-like: exact/prefix matches appear first.
      .sort((a, b) => {
        const aExact = a.username === q ? 1 : 0;
        const bExact = b.username === q ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;

        const aPrefix = a.username.startsWith(q) ? 1 : 0;
        const bPrefix = b.username.startsWith(q) ? 1 : 0;
        if (aPrefix !== bPrefix) return bPrefix - aPrefix;

        return a.username.localeCompare(b.username);
      });

    if (mapped.length) {
      const ids = mapped.map((u) => new mongoose.Types.ObjectId(String(u._id)));
      const followerCounts = await User.aggregate([
        { $match: { isActive: true, following: { $in: ids } } },
        { $unwind: '$following' },
        { $match: { following: { $in: ids } } },
        { $group: { _id: '$following', count: { $sum: 1 } } },
      ]);

      const countMap = new Map(followerCounts.map((row) => [String(row._id), row.count]));
      mapped.forEach((u) => {
        u.followerCount = countMap.get(String(u._id)) || 0;
      });
    }

    res.json({ success: true, data: mapped });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Follow a user
router.post('/:username/follow', async (req, res) => {
  try {
    const username = req.params.username.toLowerCase().trim();
    const target = await User.findOne({ username, isActive: true });

    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (String(target._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot follow yourself.' });
    }

    await User.updateOne(
      { _id: req.user._id },
      { $addToSet: { following: target._id } }
    );

    mixpanel.track(req.user, 'user_followed', {
      targetUserId: String(target._id),
      targetUsername: target.username,
    });

    const [relationship, counts] = await Promise.all([
      getRelationship(req.user._id, target._id),
      getSocialCounts(target._id),
    ]);

    res.json({ success: true, data: { relationship, counts } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Unfollow a user
router.delete('/:username/follow', async (req, res) => {
  try {
    const username = req.params.username.toLowerCase().trim();
    const target = await User.findOne({ username, isActive: true });

    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });

    await User.updateOne(
      { _id: req.user._id },
      { $pull: { following: target._id } }
    );

    const [relationship, counts] = await Promise.all([
      getRelationship(req.user._id, target._id),
      getSocialCounts(target._id),
    ]);

    res.json({ success: true, data: { relationship, counts } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Get mutual friends for a profile
router.get('/:username/friends', async (req, res) => {
  try {
    const username = req.params.username.toLowerCase().trim();
    const target = await User.findOne({ username, isActive: true }).select('_id following').lean();

    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });

    const limit = Math.min(50, parseInt(req.query.limit, 10) || 20);
    const mutuals = await User.find({
      _id: { $in: target.following || [] },
      following: target._id,
      isActive: true,
    })
      .select('username profilePhotoUrl')
      .limit(limit)
      .lean();

    res.json({ success: true, data: mutuals });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Public profile by username ───────────────────────────────────────────────
// GET /api/v1/users/:username
router.get('/:username', async (req, res) => {
  try {
    const username = req.params.username.toLowerCase().trim();
    const base = getApiBase(req);

    const user = await User.findOne({ username, isActive: true })
      .select('username profilePhotoUrl createdAt following socialLinks')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const postsPage = Math.max(1, parseInt(req.query.postsPage, 10) || 1);
    const postsLimit = Math.min(30, Math.max(1, parseInt(req.query.postsLimit, 10) || 8));
    const recipesPage = Math.max(1, parseInt(req.query.recipesPage, 10) || 1);
    const recipesLimit = Math.min(30, Math.max(1, parseInt(req.query.recipesLimit, 10) || 8));
    const postsSkip = (postsPage - 1) * postsLimit;
    const recipesSkip = (recipesPage - 1) * recipesLimit;
    const recipeSearch = typeof req.query.recipeSearch === 'string' ? req.query.recipeSearch.trim() : '';
    const recipeFilter = typeof req.query.recipeFilter === 'string'
      ? req.query.recipeFilter.trim().toLowerCase()
      : 'all';

    const recipeQuery = { userId: user._id, isPreset: false };
    if (recipeSearch) {
      recipeQuery.name = { $regex: recipeSearch, $options: 'i' };
    }
    if (recipeFilter === 'high-protein') {
      recipeQuery['perServingNutrition.protein'] = { $gte: 30 };
    } else if (recipeFilter === 'recent') {
      const tenDaysAgo = new Date();
      tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);
      recipeQuery.createdAt = { $gte: tenDaysAgo };
    } else if (recipeFilter === 'snacks') {
      recipeQuery.category = 'snack';
    } else if (['breakfast', 'lunch', 'dinner'].includes(recipeFilter)) {
      recipeQuery.category = recipeFilter;
    }

    const [posts, recipes, postsTotal, recipesTotal, streak, social, relationship, friends] = await Promise.all([
      CommunityPost.find({ userId: user._id })
        .sort({ createdAt: -1 })
        .skip(postsSkip)
        .limit(postsLimit)
        .lean(),
      Recipe.find(recipeQuery)
        .select('name category servings ingredients totalNutrition perServingNutrition photoFileIds createdAt')
        .sort({ createdAt: -1 })
        .skip(recipesSkip)
        .limit(recipesLimit)
        .lean(),
      CommunityPost.countDocuments({ userId: user._id }),
      Recipe.countDocuments(recipeQuery),
      getStreak(user._id),
      getSocialCounts(user._id),
      getRelationship(req.user._id, user._id),
      User.find({ _id: { $in: user.following || [] }, following: user._id, isActive: true })
        .select('username profilePhotoUrl')
        .limit(20)
        .lean(),
    ]);

    const mappedPosts = posts.map((p) => {
      const mediaUrls = (Array.isArray(p.mediaFileIds) ? p.mediaFileIds : [])
        .map((_, idx) => `${base}/api/v1/community/posts/${p._id}/media/${idx}`);
      const mediaUrl = p.mediaFileId
        ? `${base}/api/v1/community/posts/${p._id}/media`
        : (mediaUrls[0] || null);

      return {
        ...p,
        mediaUrl,
        mediaUrls,
        thumbnailUrl: p.thumbnailFileId ? `${base}/api/v1/community/posts/${p._id}/thumbnail` : null,
      };
    });

    const mappedRecipes = recipes.map((r) => ({
      ...r,
      photoUrls: (Array.isArray(r.photoFileIds) ? r.photoFileIds : [])
        .map((_, idx) => `${base}/api/v1/recipes/${r._id}/photos/${idx}`),
    }));

    res.json({
      success: true,
      data: {
        user,
        streak,
        social,
        relationship,
        friends,
        posts: mappedPosts,
        recipes: mappedRecipes,
        postsPagination: {
          page: postsPage,
          limit: postsLimit,
          total: postsTotal,
          pages: Math.ceil(postsTotal / postsLimit),
        },
        recipesPagination: {
          page: recipesPage,
          limit: recipesLimit,
          total: recipesTotal,
          pages: Math.ceil(recipesTotal / recipesLimit),
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
