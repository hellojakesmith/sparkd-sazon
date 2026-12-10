/**
 * Marketing consent capture (TCPA prior express written consent for texts,
 * 47 CFR 64.1200(f)(9)). The text checkbox is the ONLY marketing checkbox:
 * optional and unchecked by default (email/Instagram marketing is
 * disclosed in the Privacy Policy, with a Settings email opt-out); consent is never a condition of registration or
 * purchase. This is CAPTURE ONLY — no SMS provider, no sending. Before any
 * marketing text is sent, an SMS provider with A2P 10DLC registration and
 * STOP/HELP handling must be in place, and only opted-in numbers may be
 * texted.
 *
 * The texts below are EXACTLY what the registration/Settings checkboxes show
 * (src/app/lib/contact.ts mirrors them); the stored record keeps the text
 * and version the user agreed to, the number, timestamp, source and the
 * request IP/user agent.
 */
const { badRequest } = require('./contactFields');

const CONSENT_VERSION = '2026-12-10-v1';
const MARKETING_TEXTS_CONSENT =
  "Text me offers and updates from Spark'd Sazon / Diana at the number above, including by automated text. Consent is not a condition of purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.";

function checkBoolean(value, label) {
  if (value !== undefined && typeof value !== 'boolean') {
    throw badRequest(`${label} must be true or false.`);
  }
}

const meta = (m = {}) => ({
  ip: typeof m.ip === 'string' ? m.ip.slice(0, 100) : null,
  userAgent: typeof m.userAgent === 'string' ? m.userAgent.slice(0, 500) : null,
});

/** Fresh consent object for a new account. Unchecked = not opted in. */
function initialMarketingConsent({ texts, phoneNumber, source = 'registration', requestMeta } = {}) {
  checkBoolean(texts, 'Marketing text consent');
  const now = new Date();
  return {
    texts: texts ? {
      optedIn: true, phoneNumber, consentText: MARKETING_TEXTS_CONSENT,
      consentVersion: CONSENT_VERSION, source, optedInAt: now, optedOutAt: null,
      ...meta(requestMeta),
    } : { optedIn: false, phoneNumber: null },
    emailOptedOut: false,
  };
}

/**
 * Apply a Settings contact edit to a user doc's marketingConsent.
 * - A phone change never carries SMS consent to the new number: consent is
 *   reset unless texts===true is sent explicitly in the same request
 *   (the user re-checked the box for the new number).
 * - texts true = opt in with a fresh record; false = timestamped
 *   opt-out; absent = untouched (apart from the phone-change reset).
 */
function applyMarketingConsent(user, { texts, emailOptedOut, effectivePhone, phoneChanged, source = 'settings', requestMeta } = {}) {
  checkBoolean(texts, 'Marketing text consent');
  checkBoolean(emailOptedOut, 'Marketing email opt-out');
  if (!user.marketingConsent) user.marketingConsent = {};
  const mc = user.marketingConsent;
  const now = new Date();

  if (phoneChanged && texts !== true && mc.texts?.optedIn) {
    mc.texts = { ...mc.texts.toObject?.() ?? mc.texts, optedIn: false, phoneNumber: null, optedOutAt: now, source };
  }
  if (texts === true) {
    if (!effectivePhone) throw badRequest('Add a phone number before opting in to marketing texts.');
    mc.texts = {
      optedIn: true, phoneNumber: effectivePhone, consentText: MARKETING_TEXTS_CONSENT,
      consentVersion: CONSENT_VERSION, source, optedInAt: now, optedOutAt: null,
      ...meta(requestMeta),
    };
  } else if (texts === false && mc.texts?.optedIn) {
    mc.texts.optedIn = false;
    mc.texts.optedOutAt = now;
    mc.texts.source = source;
  }
  if (emailOptedOut !== undefined) mc.emailOptedOut = emailOptedOut;
}

const marketingConsentView = (user) => ({
  texts: {
    optedIn: !!user?.marketingConsent?.texts?.optedIn,
    phoneNumber: user?.marketingConsent?.texts?.phoneNumber ?? null,
    optedInAt: user?.marketingConsent?.texts?.optedInAt ?? null,
    optedOutAt: user?.marketingConsent?.texts?.optedOutAt ?? null,
  },
  emailOptedOut: !!user?.marketingConsent?.emailOptedOut,
});

module.exports = {
  CONSENT_VERSION, MARKETING_TEXTS_CONSENT,
  initialMarketingConsent, applyMarketingConsent, marketingConsentView,
};
