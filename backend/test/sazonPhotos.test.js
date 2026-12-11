'use strict';
/** Static book photos: every seeded image is a real CDN file in
 *  public/menu-photos, coach uploads override, Tostones stays photoless. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SOURCE = require('../src/data/menu/recipes.json');
const { STATIC_MENU_PHOTOS } = require('../src/data/menu/staticPhotos');
const { photoUrlFor } = require('../src/services/sazon/sazonService');

const PUBLIC = path.join(__dirname, '..', '..', 'public', 'menu-photos');

test('static photo set matches the books and every file is a small WebP', () => {
  const withPhoto = SOURCE.filter((r) => r.imageFile);
  assert.equal(SOURCE.length, 56);
  assert.equal(withPhoto.length, 55); // incl. Pilones draft; Tostones withheld
  assert.deepEqual([...STATIC_MENU_PHOTOS].sort(), withPhoto.map((r) => r.sourceId).sort());
  for (const r of withPhoto) {
    const file = path.join(PUBLIC, `${r.sourceId}.webp`);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', r.sourceId);
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', r.sourceId);
    assert.ok(bytes.length > 3000 && bytes.length < 250000, `${r.sourceId} ${bytes.length} bytes`);
  }
  assert.equal(fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.webp')).length, 55);
});

test('photoUrlFor: static book photo, coach upload wins, no photo is null', () => {
  const book = { _id: 'r1', externalId: 'pgs-19-chicken-lettuce-wraps', photoFileId: 'f1', photoIsCoachUpload: false };
  assert.equal(photoUrlFor(book), '/menu-photos/pgs-19-chicken-lettuce-wraps.webp');
  // Existing prod rows map by externalId alone, even before/without GridFS.
  assert.equal(photoUrlFor({ _id: 'r1', externalId: book.externalId, photoFileId: null }),
    '/menu-photos/pgs-19-chicken-lettuce-wraps.webp');
  assert.equal(photoUrlFor({ ...book, photoIsCoachUpload: true }), '/sazon/recipes/r1/photo?v=f1');
  assert.equal(photoUrlFor({ _id: 'r2', externalId: 'scs-28-tostones-rellenos', photoFileId: null }), null);
  assert.equal(photoUrlFor({ _id: 'r3', externalId: null, photoFileId: 'f3', photoIsCoachUpload: true }),
    '/sazon/recipes/r3/photo?v=f3');
  assert.equal(photoUrlFor(null), null);
});

test('old bundle path /api/v1/menu-photos/*.webp?token= redirects to CDN, no DB', async () => {
  const app = require('../src/server');
  const srv = app.listen(0);
  try {
    const base = `http://127.0.0.1:${srv.address().port}`;
    const r = await fetch(`${base}/api/v1/menu-photos/pgs-19-chicken-lettuce-wraps.webp?token=stale`, { redirect: 'manual' });
    assert.equal(r.status, 308);
    assert.equal(r.headers.get('location'), '/menu-photos/pgs-19-chicken-lettuce-wraps.webp');
    assert.equal((await fetch(`${base}/api/v1/menu-photos/..%2fsecret.webp`, { redirect: 'manual' })).status, 404);
  } finally { srv.close(); }
});
