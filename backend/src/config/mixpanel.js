// Mixpanel server-side tracking. No-ops when MIXPANEL_TOKEN is unset, so local
// dev and test runs don't ship events. All helpers swallow errors internally —
// analytics must never break a request.
const Mixpanel = require('mixpanel');
const Sentry = require('./sentry');

const client = process.env.MIXPANEL_TOKEN
  ? Mixpanel.init(process.env.MIXPANEL_TOKEN)
  : null;

function userProfile(user) {
  if (!user) return {};
  return {
    $email:      user.email,
    $first_name: user.firstName,
    $last_name:  user.lastName,
    $created:    user.createdAt,
    username:    user.username,
    tenantId:    user.tenantId,
  };
}

// Upsert the user's profile in Mixpanel's "people" store so the Users view
// has something meaningful to display.
function identify(user) {
  if (!client || !user?._id) return;
  try {
    client.people.set(String(user._id), userProfile(user));
  } catch (err) {
    Sentry.captureException?.(err);
  }
}

// Generic event tracker. `user` must have at least `_id`. Extra properties are
// merged in. Silently no-ops when Mixpanel isn't configured.
function track(user, event, properties = {}) {
  if (!client || !user?._id) return;
  try {
    client.track(event, {
      distinct_id: String(user._id),
      email: user.email,
      username: user.username,
      ...properties,
    });
  } catch (err) {
    Sentry.captureException?.(err);
  }
}

function trackRegistered(user, source = 'email') {
  identify(user);
  track(user, 'user_registered', { source });
}

function trackLoggedIn(user, source = 'email') {
  identify(user);
  track(user, 'user_logged_in', { source });
}

function trackDailyActive(user) {
  track(user, 'user_daily_active');
}

module.exports = {
  identify,
  track,
  trackRegistered,
  trackLoggedIn,
  trackDailyActive,
};
