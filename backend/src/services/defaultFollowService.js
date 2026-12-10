const User = require('../models/User');

const DEFAULT_FOLLOW_TENANT_IDS = [
  '6b2b4a7a-4651-46c9-9ccc-fd9f31e132a8',
  '67ec8aa1-a008-4757-8cd1-55b59e5f12ca',
];

async function getDefaultFollowUserIds() {
  const defaultUsers = await User.find({
    tenantId: { $in: DEFAULT_FOLLOW_TENANT_IDS },
    isActive: true,
  })
    .select('_id')
    .lean();

  return defaultUsers.map((user) => String(user._id));
}

async function ensureUserFollowsDefaultCreators(userId) {
  const userIdStr = String(userId);
  const defaultUserIds = await getDefaultFollowUserIds();
  const followIds = defaultUserIds.filter((id) => id !== userIdStr);

  if (!followIds.length) {
    return {
      followedCount: 0,
      availableDefaultUsers: defaultUserIds.length,
    };
  }

  await User.updateOne(
    { _id: userId, isActive: true },
    { $addToSet: { following: { $each: followIds } } }
  );

  return {
    followedCount: followIds.length,
    availableDefaultUsers: defaultUserIds.length,
  };
}

async function backfillAllUsersToFollowDefaultCreators() {
  const defaultUserIds = await getDefaultFollowUserIds();

  if (!defaultUserIds.length) {
    return {
      processedUsers: 0,
      updatedUsers: 0,
      availableDefaultUsers: 0,
    };
  }

  const users = await User.find({ isActive: true }).select('_id').lean();

  let updatedUsers = 0;

  for (const user of users) {
    const followIds = defaultUserIds.filter((id) => id !== String(user._id));
    if (!followIds.length) {
      continue;
    }

    const result = await User.updateOne(
      { _id: user._id },
      { $addToSet: { following: { $each: followIds } } }
    );

    if (result.modifiedCount > 0) {
      updatedUsers += 1;
    }
  }

  return {
    processedUsers: users.length,
    updatedUsers,
    availableDefaultUsers: defaultUserIds.length,
  };
}

module.exports = {
  DEFAULT_FOLLOW_TENANT_IDS,
  ensureUserFollowsDefaultCreators,
  backfillAllUsersToFollowDefaultCreators,
};
