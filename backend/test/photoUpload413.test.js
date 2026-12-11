'use strict';
/**
 * The 413 Jake hit on 2026-12-11 (Log > Describe it > Choose a photo):
 * Vercel rejects request bodies past ~4.5 MB before Express — measured live,
 * 4 MiB multipart reached Express (401 JSON), 4.4 MiB got a text/plain 413
 * FUNCTION_PAYLOAD_TOO_LARGE. Photos are now shrunk on the phone
 * (src/app/services/photoUpload.ts). Canvas does not exist in Node, so the
 * ladder is tested here with an injected encoder and the real AI route is
 * tested at the byte sizes the helper guarantees; the canvas encode itself
 * was proven in headless Chromium against a >4.5 MB phone-sized PNG and
 * Jake's exact screenshot (PR description carries the byte sizes).
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const helper = () => import(path.join(__dirname, '..', '..', 'src', 'app', 'services', 'photoUpload.ts'));

test('budgets stay comfortably under the measured Vercel ceiling', async () => {
  const m = await helper();
  assert.equal(m.photoBudgetPerFile(5), 700_000);
  assert.equal(m.photoBudgetPerFile(1), 1_000_000);
  // 4 MiB passed live, 4.4 MiB was rejected: the worst case we can send
  // (5 photos at full budget) must clear the passing size with room spare.
  assert.ok(5 * m.photoBudgetPerFile(5) <= m.PHOTO_REQUEST_BUDGET_BYTES);
  assert.ok(m.PHOTO_REQUEST_BUDGET_BYTES < 4 * 1024 * 1024);
  assert.deepEqual(m.fitDimensions(1170, 2532, 1600), { width: 739, height: 1600 }); // Jake's screenshot
  assert.deepEqual(m.fitDimensions(800, 600, 1600), { width: 800, height: 600 }); // never upscale
});

test('ladder: quality first, then dimensions, until the bytes fit', async () => {
  const m = await helper();
  // A noisy encoder: bytes scale with pixels x quality, far over budget at
  // full size, so the ladder has to walk quality AND dimensions down.
  const attempts = [];
  const blob = await m.encodeWithinBudget({ width: 4032, height: 3024 },
    { maxDimension: 1600, maxBytes: 700_000 },
    async (w, h, q) => { attempts.push([w, h, q]); return new Blob([new Uint8Array(Math.round(w * h * q * 1.2))]); });
  assert.ok(blob && blob.size <= 700_000, `fitted at ${blob && blob.size}`);
  assert.deepEqual(attempts[0], [1600, 1200, 0.85]);
  assert.ok(attempts.some(([w]) => w < 1600), 'dimensions came down too');

  // An ordinary meal photo fits on the first, best-quality try.
  let tries = 0;
  const easy = await m.encodeWithinBudget({ width: 1170, height: 2532 },
    { maxDimension: 1600, maxBytes: 700_000 },
    async () => { tries += 1; return new Blob([new Uint8Array(300_000)]); });
  assert.equal(easy.size, 300_000);
  assert.equal(tries, 1);

  // Nothing fits -> null, and the caller refuses plainly instead of uploading.
  assert.equal(await m.encodeWithinBudget({ width: 4032, height: 3024 },
    { maxDimension: 1600, maxBytes: 1000 },
    async () => new Blob([new Uint8Array(500_000)])), null);
});

// ── The real AI route (multer + controller + errorHandler), AI mocked ──────
let server; let base; let seen;
before(async () => {
  const stub = (rel, exports) => {
    const p = require.resolve(path.join(__dirname, '..', 'src', rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
  };
  stub('middleware/auth', {
    protect: (req, _res, next) => { req.user = { _id: 'u1' }; req.tenantId = 't1'; next(); },
    tenantIsolation: (_req, _res, next) => next(),
  });
  stub('middleware/entitlement', { requireEntitlement: (_req, _res, next) => next() });
  stub('models/Meal', { find: async () => [] });
  stub('config/mixpanel', {});
  stub('services/aiService', {
    photoOnlyParseLog: async (_mealType, _consumed, images) => {
      seen = images.map((i) => ({ bytes: i.buffer.length, contentType: i.contentType }));
      return { done: true, reply: 'ok', items: [] };
    },
  });
  const express = require('express');
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/v1/ai', require('../src/routes/aiRoutes'));
  app.use(require('../src/middleware/errorHandler'));
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api/v1/ai`;
});
after(async () => { if (server) await new Promise((r) => server.close(r)); });

test('route accepts the worst case the helper can send: 5 x 700 KB JPEGs', async () => {
  const form = new FormData();
  form.append('mealType', 'lunch');
  for (let i = 0; i < 5; i += 1) {
    form.append('photos', new Blob([new Uint8Array(700_000)], { type: 'image/jpeg' }), `photo-${i}.jpg`);
  }
  const res = await fetch(`${base}/log-photo`, { method: 'POST', body: form });
  assert.equal(res.status, 200, await res.text().catch(() => ''));
  assert.equal(seen.length, 5);
  assert.ok(seen.every((s) => s.bytes === 700_000 && s.contentType === 'image/jpeg'));
});

test('oversized upload that does reach Express 413s with a plain message', async () => {
  const form = new FormData();
  form.append('mealType', 'lunch');
  form.append('photos', new Blob([new Uint8Array(21_500_000)], { type: 'image/jpeg' }), 'huge.jpg');
  const res = await fetch(`${base}/log-photo`, { method: 'POST', body: form });
  assert.equal(res.status, 413);
  assert.equal((await res.json()).message, 'That photo was too large to upload — choose a smaller one.');
});
