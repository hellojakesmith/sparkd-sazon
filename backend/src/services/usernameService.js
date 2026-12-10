const { generateUniqueUsername } = require('../utils/usernameGenerator');

/**
 * Ensure a user has a username/handle.
 * Retries on duplicate key collisions to satisfy the unique index.
 *
 * @param {import('mongoose').Document & { username?: string, save: Function }} user
 * @returns {Promise<any>} same user document (possibly updated)
 */
async function ensureUserHasUsername(user) {
  if (!user || user.username) {
    return user;
  }

  let lastError = null;
  for (let i = 0; i < 5; i += 1) {
    try {
      user.username = await generateUniqueUsername();
      await user.save();
      return user;
    } catch (err) {
      // Retry only on duplicate username collisions
      if (err?.code === 11000 && err?.keyPattern?.username) {
        lastError = err;
        continue;
      }
      throw err;
    }
  }

  throw lastError || new Error('Unable to generate a unique username');
}

module.exports = {
  ensureUserHasUsername,
};
