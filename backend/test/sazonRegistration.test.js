/**
 * Registration / referral / contact tests. The normalizer unit tests always
 * run; the API integration needs a real (local) Mongo and is skipped unless
 * SAZON_TEST_MONGODB_URI points at a throwaway database, e.g.
 *   SAZON_TEST_MONGODB_URI=mongodb://127.0.0.1:27099/sazon-test npm test
 * Uses its OWN database (name + "-registration") because the other suites
 * drop theirs and node --test runs files in parallel. Dropped at the start —
 * never point this at real data.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeInstagramHandle, normalizePhoneNumber,
} = require('../src/utils/contactFields');
const { normalizeReferralCode, generateReferralCode } = require('../src/services/referralService');
const { calculateFiberTarget } = require('../src/services/macroTargets');

test('instagram normalization: bare lowercase handle, strict shape', () => {
  assert.equal(normalizeInstagramHandle(undefined), null);
  assert.equal(normalizeInstagramHandle('  '), null);
  assert.equal(normalizeInstagramHandle('@Ana.Sazon_1'), 'ana.sazon_1');
  assert.equal(normalizeInstagramHandle('AnaSazon'), 'anasazon');
  assert.equal(normalizeInstagramHandle('https://www.instagram.com/Ana.Sazon/?hl=en'), 'ana.sazon');
  assert.equal(normalizeInstagramHandle('instagram.com/ana'), 'ana');
  for (const bad of ['.ana', 'ana.', 'a..b', 'ana maria', 'a'.repeat(31), '@', 'https://example.com/ana', 'ana!']) {
    assert.throws(() => normalizeInstagramHandle(bad), /Instagram handle/, bad);
  }
  assert.throws(() => normalizeInstagramHandle(42), /Instagram handle/);
});

test('phone normalization: E.164 when confident, 400 when ambiguous', () => {
  assert.equal(normalizePhoneNumber(''), null);
  assert.equal(normalizePhoneNumber('(512) 555-0147'), '+15125550147');
  assert.equal(normalizePhoneNumber('512.555.0147'), '+15125550147');
  assert.equal(normalizePhoneNumber('1-512-555-0147'), '+15125550147');
  assert.equal(normalizePhoneNumber('+1 (512) 555-0147'), '+15125550147');
  assert.equal(normalizePhoneNumber('+52 55 1234 5678'), '+525512345678');
  assert.equal(normalizePhoneNumber('0052 55 1234 5678'), '+525512345678');
  for (const bad of [
    '555-0147',            // no area code
    '512555014',           // 9 digits
    '525512345678',        // bare international: which country?
    '+1 512 555',          // truncated US
    '112-555-0147',        // NANP area code cannot start 1
    '512-155-0147',        // NANP exchange cannot start 1
    '512-555-0147 x9',     // extension
    'call me', '+012345678', '+1234567890123456',
  ]) {
    assert.throws(() => normalizePhoneNumber(bad), /Phone number/, bad);
  }
});

test('referral code entry is forgiving; generated codes are unambiguous', () => {
  assert.equal(normalizeReferralCode(''), null);
  assert.equal(normalizeReferralCode(null), null);
  assert.equal(normalizeReferralCode(' k7m2-qx9p '), 'K7M2QX9P');
  assert.equal(normalizeReferralCode('K7M2 QX9P'), 'K7M2QX9P');
  assert.throws(() => normalizeReferralCode('---'), /Referral code/);
  assert.throws(() => normalizeReferralCode('K7M2!'), /Referral code/);
  for (let i = 0; i < 200; i += 1) {
    assert.match(generateReferralCode(), /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  }
});

test('fiber target is one formula (no diet preference anywhere)', () => {
  assert.equal(calculateFiberTarget(1800), 25);
  assert.equal(calculateFiberTarget(2500), 35);
  assert.equal(calculateFiberTarget(1000), 20); // floor
});

// ── Integration ──────────────────────────────────────────────────────────────

function testUri() {
  const base = process.env.SAZON_TEST_MONGODB_URI;
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '') || '/sazon-test'}-registration`;
  return url.toString();
}
const URI = testUri();
let server; let base; let mongoose; let User;
let ana; let bea; // { user, accessToken }

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text };
}

const register = (body) => call('POST', '/auth/register', {
  body: { password: 'test-pass-1', phoneNumber: '512-555-0147', ...body },
});

before(async () => {
  if (!URI) return;
  process.env.JWT_SECRET = 'sazon-registration-test-secret';
  delete process.env.PAYWALL_ENABLED;
  mongoose = require('mongoose');
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  User = require('../src/models/User');
  await User.createIndexes(); // the unique referralCode index is under test

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', require('../src/routes/authRoutes'));
  app.use('/api/v1/profile', require('../src/routes/profileRoutes'));
  app.use(require('../src/middleware/errorHandler'));
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (mongoose) await mongoose.connection.close();
});

const maybe = URI ? test : test.skip;

maybe('register with required phone + blank optional fields: own code, no diet', async () => {
  const res = await register({
    email: 'ana@test.local', firstName: 'Ana', lastName: 'Ruiz',
    referralCode: '  ', instagramHandle: '', phoneNumber: '(512) 555-0101',
    dietaryPreference: 'keto', // an old client sending it changes nothing
  });
  assert.equal(res.status, 201, res.text);
  ana = res.json.data;
  assert.match(ana.user.referralCode, /^[A-Z0-9]{8}$/);
  assert.deepEqual(ana.user.socialLinks, { instagram: null, tiktok: null, facebook: null });
  assert.equal(ana.user.phoneNumber, '+15125550101');
  // Unchecked boxes: account created, no marketing consent anywhere.
  assert.equal(ana.user.marketingConsent.texts.optedIn, false);
  assert.equal(ana.user.marketingConsent.emailOptedOut, false);
  assert.ok(!('dietaryPreference' in ana.user));
  assert.ok(!('referredBy' in ana.user));
  const stored = await User.findById(ana.user._id).lean();
  assert.ok(!('dietaryPreference' in stored));
  assert.equal(stored.referredBy, null);
});

maybe('valid referral (lowercase + hyphen) with Instagram and phone', async () => {
  const entered = `${ana.user.referralCode.slice(0, 4).toLowerCase()}-${ana.user.referralCode.slice(4).toLowerCase()}`;
  const res = await register({
    email: 'bea@test.local', firstName: 'Bea',
    referralCode: ` ${entered} `,
    instagramHandle: '@Bea.Cocina',
    phoneNumber: '(512) 555-0147',
  });
  assert.equal(res.status, 201, res.text);
  bea = res.json.data;
  assert.equal(bea.user.socialLinks.instagram, 'bea.cocina');
  assert.equal(bea.user.phoneNumber, '+15125550147');
  assert.notEqual(bea.user.referralCode, ana.user.referralCode);
  assert.ok(!('referredBy' in bea.user), 'client JSON never names the referrer');
  const stored = await User.findById(bea.user._id).lean();
  assert.equal(String(stored.referredBy), String(ana.user._id));
});

maybe('unknown referral code / bad handle / bad phone: 400 and NO account', async () => {
  const bad = await register({ email: 'ghost@test.local', referralCode: 'ZZZZ9999' });
  assert.equal(bad.status, 400, bad.text);
  assert.match(bad.json.message, /Referral code not recognized/);
  for (const [email, extra, pattern] of [
    ['badig@test.local', { instagramHandle: 'a..b' }, /Instagram handle/],
    ['badphone@test.local', { phoneNumber: '555-0147' }, /Phone number/],
    ['badcode@test.local', { referralCode: '!!!' }, /Referral code/],
  ]) {
    const res = await register({ email, ...extra });
    assert.equal(res.status, 400, res.text);
    assert.match(res.json.message, pattern);
  }
  for (const email of ['ghost@test.local', 'badig@test.local', 'badphone@test.local', 'badcode@test.local']) {
    assert.equal(await User.findOne({ email }).lean(), null, email);
  }
});

maybe('phone is required: missing / blank / null = 400 and NO account', async () => {
  for (const [email, extra] of [
    ['nophone@test.local', {}],
    ['blankphone@test.local', { phoneNumber: '   ' }],
    ['nullphone@test.local', { phoneNumber: null }],
  ]) {
    // Direct call, not the helper (the helper supplies a valid phone).
    const res = await call('POST', '/auth/register', {
      body: { email, password: 'test-pass-1', ...extra },
    });
    assert.equal(res.status, 400, res.text);
    assert.match(res.json.message, /Phone number is required/);
    assert.equal(await User.findOne({ email }).lean(), null, email);
  }
});

maybe('codes are unique (index enforced) and stable across logins', async () => {
  const codes = new Set([ana.user.referralCode, bea.user.referralCode]);
  for (const n of [1, 2, 3]) {
    const res = await register({ email: `client${n}@test.local` });
    assert.equal(res.status, 201, res.text);
    codes.add(res.json.data.user.referralCode);
  }
  assert.equal(codes.size, 5);
  await assert.rejects(
    User.create({
      tenantId: 't-dupe', email: 'dupe@test.local', password: 'test-pass-1',
      referralCode: ana.user.referralCode,
    }),
    (err) => err.code === 11000
  );
  const login = await call('POST', '/auth/login', { body: { email: 'ana@test.local', password: 'test-pass-1' } });
  assert.equal(login.json.data.user.referralCode, ana.user.referralCode);
  const refreshed = await call('POST', '/auth/refresh', { body: { refreshToken: ana.refreshToken } });
  assert.equal(refreshed.json.data.user.referralCode, ana.user.referralCode);
  assert.ok(!('dietaryPreference' in refreshed.json.data.user));
});

maybe('PUT /auth/contact edits, preserves absent keys, phone cannot be blanked', async () => {
  assert.equal((await call('PUT', '/auth/contact', { body: { phoneNumber: '5125550147' } })).status, 401);

  let res = await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { instagramHandle: 'https://instagram.com/Bea.Nueva/' },
  });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json.data.socialLinks, { instagram: 'bea.nueva', tiktok: null, facebook: null });
  assert.equal(res.json.data.phoneNumber, '+15125550147'); // absent key untouched

  res = await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { phoneNumber: '+52 55 1234 5678' },
  });
  assert.equal(res.json.data.phoneNumber, '+525512345678');
  assert.equal(res.json.data.socialLinks.instagram, 'bea.nueva');

  // One bad field rejects the whole edit — the good field is not saved either.
  res = await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { instagramHandle: 'bea.otra', phoneNumber: '123' },
  });
  assert.equal(res.status, 400);
  assert.equal((await call('GET', '/auth/me', { token: bea.accessToken })).json.data.socialLinks.instagram, 'bea.nueva');

  // Phone is required: blank/null is rejected and nothing is saved.
  for (const phoneNumber of ['', '   ', null]) {
    res = await call('PUT', '/auth/contact', {
      token: bea.accessToken, body: { instagramHandle: '', phoneNumber },
    });
    assert.equal(res.status, 400, res.text);
    assert.match(res.json.message, /Phone number is required/);
  }
  assert.equal((await call('GET', '/auth/me', { token: bea.accessToken })).json.data.socialLinks.instagram, 'bea.nueva');

  // Instagram alone still clears; absent phone is preserved.
  res = await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { instagramHandle: '' },
  });
  assert.deepEqual(res.json.data.socialLinks, { instagram: null, tiktok: null, facebook: null });
  assert.equal(res.json.data.phoneNumber, '+525512345678');
  // Put them back for the coach-insights test.
  await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { instagramHandle: '@bea.cocina', phoneNumber: '512-555-0147' },
  });
});

maybe('PUT /auth/social-links: Instagram canonical, tiktok/facebook preserved', async () => {
  let res = await call('PUT', '/auth/social-links', {
    token: bea.accessToken,
    body: { instagram: '@Bea.Cocina', tiktok: '@bea.tt', facebook: 'bea.fb' },
  });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json.data.socialLinks, { instagram: 'bea.cocina', tiktok: '@bea.tt', facebook: 'bea.fb' });

  res = await call('PUT', '/auth/social-links', { token: bea.accessToken, body: { instagram: 'bea.dos' } });
  assert.deepEqual(res.json.data.socialLinks, { instagram: 'bea.dos', tiktok: '@bea.tt', facebook: 'bea.fb' });
  assert.equal((await call('PUT', '/auth/social-links', {
    token: bea.accessToken, body: { instagram: '.bad' },
  })).status, 400);
  await call('PUT', '/auth/social-links', { token: bea.accessToken, body: { instagram: 'bea.cocina' } });
});

maybe('client isolation: /auth/me is only ever yourself, no other-client route', async () => {
  const me = await call('GET', '/auth/me', { token: bea.accessToken });
  assert.equal(me.json.data._id, bea.user._id);
  assert.ok(!JSON.stringify(me.json).includes('ana@test.local'));
  assert.ok(!('referredBy' in me.json.data));
  // Naming another user in the body still edits only the caller.
  await call('PUT', '/auth/contact', {
    token: bea.accessToken, body: { userId: ana.user._id, _id: ana.user._id, phoneNumber: '512-555-0147' },
  });
  assert.equal((await User.findById(ana.user._id).lean()).phoneNumber, '+15125550101');
  for (const path of ['/auth/users', `/auth/users/${ana.user._id}`, `/auth/${ana.user._id}`, '/auth/contact', '/auth/clients']) {
    assert.equal((await call('GET', path, { token: bea.accessToken })).status, 404, path);
  }
});

maybe('legacy user + profile: code backfilled once, dietaryPreference never returned', async () => {
  const bcrypt = require('bcryptjs');
  const legacyId = new mongoose.Types.ObjectId();
  await mongoose.connection.collection('users').insertOne({
    _id: legacyId, tenantId: 't-legacy', email: 'legacy@test.local',
    password: await bcrypt.hash('test-pass-1', 10), firstName: 'Luz',
    isActive: true, role: 'client', username: 'legacy-luz', isDemoAccount: false,
    dietaryPreference: 'keto', refreshTokens: [], createdAt: new Date(), updatedAt: new Date(),
  });
  await mongoose.connection.collection('userprofiles').insertOne({
    tenantId: 't-legacy', userId: legacyId, dietaryPreference: 'keto',
    dailyCalories: 1800, macros: { protein: 150, carbs: 170, fat: 58, fiber: 0 },
    mealPreferences: { breakfast: 1, lunch: 1, dinner: 1, snacks: 2 },
    createdAt: new Date(), updatedAt: new Date(),
  });

  const login = await call('POST', '/auth/login', { body: { email: 'legacy@test.local', password: 'test-pass-1' } });
  assert.equal(login.status, 200, login.text);
  const { user, accessToken } = login.json.data;
  assert.match(user.referralCode, /^[A-Z0-9]{8}$/);
  assert.deepEqual(user.socialLinks, { instagram: null, tiktok: null, facebook: null });
  assert.equal(user.phoneNumber, null);
  assert.ok(!('dietaryPreference' in user));

  const again = await call('GET', '/auth/me', { token: accessToken });
  assert.equal(again.json.data.referralCode, user.referralCode, 'backfilled code is stable');

  const profile = await call('GET', '/profile', { token: accessToken });
  assert.ok(!('dietaryPreference' in profile.json.data), profile.text);
  assert.equal(profile.json.data.macros.fiber, 25, 'single fiber formula, no keto variant');

  const saved = await call('POST', '/profile', {
    token: accessToken, body: { dietaryPreference: 'vegan', goal: 'lose' },
  });
  assert.equal(saved.status, 200, saved.text);
  assert.ok(!('dietaryPreference' in saved.json.data));

  // Contact edit works on a doc that never had socialLinks.
  const contact = await call('PUT', '/auth/contact', {
    token: accessToken, body: { instagramHandle: '@Luz.Legacy' },
  });
  assert.equal(contact.json.data.socialLinks.instagram, 'luz.legacy');
});

maybe('marketing consent: record, phone change resets texts, Settings opt in/out', async () => {
  const res = await register({
    email: 'cara@test.local', firstName: 'Cara', phoneNumber: '(512) 555-0123',
    marketingTextsConsent: true,
  });
  assert.equal(res.status, 201, res.text);
  const cara = res.json.data;
  let stored = await User.findById(cara.user._id).lean();
  assert.equal(stored.marketingConsent.texts.optedIn, true);
  assert.equal(stored.marketingConsent.texts.phoneNumber, '+15125550123');
  assert.match(stored.marketingConsent.texts.consentText, /automated text.*not a condition of purchase.*STOP/s);
  assert.ok(stored.marketingConsent.texts.consentVersion);
  assert.equal(stored.marketingConsent.texts.source, 'registration');
  assert.ok(stored.marketingConsent.texts.optedInAt);
  assert.ok(stored.marketingConsent.texts.ip);
  assert.equal(stored.marketingConsent.emailOptedOut, false);

  // Phone change without re-checking: SMS consent does NOT carry over.
  let edit = await call('PUT', '/auth/contact', {
    token: cara.accessToken, body: { phoneNumber: '512-555-0124' },
  });
  assert.equal(edit.json.data.marketingConsent.texts.optedIn, false);
  assert.equal(edit.json.data.marketingConsent.texts.phoneNumber, null);
  assert.ok(edit.json.data.marketingConsent.texts.optedOutAt);
  assert.equal(edit.json.data.marketingConsent.emailOptedOut, false);

  // Explicit re-consent in Settings binds to the new number; opt-out sticks.
  edit = await call('PUT', '/auth/contact', {
    token: cara.accessToken, body: { marketingTextsConsent: true },
  });
  assert.equal(edit.json.data.marketingConsent.texts.phoneNumber, '+15125550124');
  edit = await call('PUT', '/auth/contact', {
    token: cara.accessToken, body: { marketingTextsConsent: false, marketingEmailOptedOut: true },
  });
  assert.equal(edit.json.data.marketingConsent.texts.optedIn, false);
  assert.ok(edit.json.data.marketingConsent.texts.optedOutAt);
  assert.equal(edit.json.data.marketingConsent.emailOptedOut, true);
  // Opt back in for the coach-insights check.
  await call('PUT', '/auth/contact', {
    token: cara.accessToken, body: { marketingTextsConsent: true },
  });
  stored = await User.findById(cara.user._id).lean();
  assert.equal(stored.marketingConsent.texts.source, 'settings');
});

maybe('coach MCP insights carry referral + contact (and no diet preference)', async () => {
  const insights = require('../src/mcp/insights');
  const list = await insights.listClients({});
  const row = list.clients.find((c) => c.email === 'bea@test.local');
  assert.equal(row.referralCode, bea.user.referralCode);
  assert.equal(row.instagram, 'bea.cocina');
  assert.equal(row.phoneNumber, '+15125550147');
  assert.deepEqual(row.referredBy, {
    id: String(ana.user._id), name: 'Ana Ruiz', email: 'ana@test.local',
    role: 'client', referralCode: ana.user.referralCode,
  });
  assert.equal(list.clients.find((c) => c.email === 'ana@test.local').referredBy, null);
  assert.equal(list.clients.find((c) => c.email === 'ana@test.local').marketingTextsOptedIn, false);
  const caraRow = list.clients.find((c) => c.email === 'cara@test.local');
  assert.equal(caraRow.marketingTextsOptedIn, true);
  assert.equal(caraRow.marketingTextsPhone, '+15125550124');
  assert.equal(caraRow.marketingEmailOptedOut, true);
  // Searchable by the new fields too.
  assert.equal((await insights.listClients({ query: bea.user.referralCode })).clients.length, 1);
  assert.equal((await insights.listClients({ query: 'bea.cocina' })).clients.length, 1);

  const summary = await insights.getClientSummary({ clientId: String(bea.user._id) });
  assert.equal(summary.client.referredBy.email, 'ana@test.local');
  assert.equal(summary.client.instagram, 'bea.cocina');
  assert.ok(!('dietaryPreference' in summary));
  assert.ok(!JSON.stringify(summary).includes('dietaryPreference'));
});
