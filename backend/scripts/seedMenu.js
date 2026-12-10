'use strict';
/**
 * Production menu seed: Diana's real 56 recipes (Protein Girl Summer +
 * Strong con Sazón), the canonical ingredient catalog and book photos.
 * NOT dev mock data; safe to run against a real database.
 *
 *   MENU_COACH_EMAIL=diana@example.com npm run seed:menu
 *   npm run seed:menu -- --refresh   # overwrite seeded fields with repo data
 *
 * Idempotent by externalId (book+page slug, e.g. scs-22-chicken-birria-tacos).
 * Default is insert-only, so Diana's panel/MCP edits survive a rerun;
 * --refresh deliberately re-applies the repo menu. Photos are uploaded to
 * GridFS from backend/assets/menu only when a recipe has none (a coach
 * upload is never overwritten). No source PDFs are in the repo. The coach
 * user must already exist (MENU_COACH_EMAIL, else the first COACH_EMAILS,
 * else the only coach in the DB).
 */
require('../src/config/loadEnv');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { GridFSBucket } = require('mongodb');
const User = require('../src/models/User');
const GetSparkdFood = require('../src/models/GetSparkdFood');
const CoachRecipe = require('../src/models/CoachRecipe');
const IngredientCatalog = require('../src/models/IngredientCatalog');
const { CATALOG } = require('../src/data/menu/catalog');
const { MENU, menuReport } = require('../src/data/menu/menuData');

const REFRESH = process.argv.includes('--refresh');

async function resolveCoach() {
  const email = process.env.MENU_COACH_EMAIL
    || String(process.env.COACH_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean)[0];
  if (email) {
    const coach = await User.findOne({ email: email.toLowerCase() });
    if (!coach) throw new Error(`No user ${email}. Create Diana's account first, then rerun.`);
    if (coach.role !== 'coach') throw new Error(`${email} is not a coach. Run scripts/promoteCoach.js ${email} first.`);
    return coach;
  }
  const coaches = await User.find({ role: 'coach' });
  if (coaches.length !== 1) {
    throw new Error(`Set MENU_COACH_EMAIL: found ${coaches.length} coach users.`);
  }
  return coaches[0];
}

async function seedMenu(coach) {
  let foods = 0; let catalog = 0;
  for (const c of CATALOG) {
    const food = {
      gsId: c.foodId, name: c.name, brand: c.brand, calories: c.calories,
      protein: c.protein, carbs: c.carbs, fat: c.fat, fiber: 0, sugar: 0, sodium: 0,
      servingSize: c.servingSize, servingUnit: c.unit,
      servingNote: c.state !== 'as-purchased' ? c.state : (c.note || ''),
      category: c.aisle, source: 'sazon-menu', isActive: true,
    };
    const r = await GetSparkdFood.updateOne({ gsId: c.foodId },
      REFRESH ? { $set: food } : { $setOnInsert: food }, { upsert: true });
    if (r.upsertedCount || r.modifiedCount) foods += 1;
    const row = {
      foodId: c.foodId, name: c.name, aisle: c.aisle, state: c.state,
      defaultRole: c.defaultRole, nutritionSource: c.nutritionSource,
      confidence: c.confidence, note: c.note, pantryStaple: c.pantryStaple,
      groceryExclude: c.groceryExclude, alcohol: c.alcohol,
      conversions: c.conversions, packages: c.packages, purchase: c.purchase,
    };
    const r2 = await IngredientCatalog.updateOne({ foodId: c.foodId },
      REFRESH ? { $set: row } : { $setOnInsert: row }, { upsert: true });
    if (r2.upsertedCount || r2.modifiedCount) catalog += 1;
  }

  let created = 0; let updated = 0; let photos = 0;
  const bucket = new GridFSBucket(mongoose.connection.db);
  for (const r of MENU) {
    const { sourceId, imageFile, computedMacros, ...fields } = r;
    const docFields = { ...fields, coachId: coach._id, externalId: sourceId };
    let doc = await CoachRecipe.findOne({ coachId: coach._id, externalId: sourceId });
    if (!doc) { doc = await CoachRecipe.create(docFields); created += 1; }
    else if (REFRESH) { Object.assign(doc, docFields); await doc.save(); updated += 1; }
    if (imageFile && !doc.photoFileId) {
      const bytes = fs.readFileSync(path.join(__dirname, '..', 'assets', 'menu', imageFile));
      doc.photoFileId = await new Promise((resolve, reject) => {
        const s = bucket.openUploadStream(`sazon-menu-${imageFile}`, {
          contentType: 'image/webp',
          metadata: { kind: 'sazon_recipe_photo', sourceId },
        });
        s.on('finish', () => resolve(s.id)); s.on('error', reject); s.end(bytes);
      });
      doc.photoContentType = 'image/webp';
      await doc.save(); photos += 1;
    }
  }
  return { foods, catalog, created, updated, photos, report: menuReport() };
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/sparkd-sazon');
  const coach = await resolveCoach();
  const out = await seedMenu(coach);
  console.log(`Menu seed for ${coach.email}: ${out.created} recipes created, ${out.updated} refreshed, ${out.photos} photos uploaded, ${out.foods} foods, ${out.catalog} catalog rows touched.`);
  console.log(JSON.stringify(out.report, null, 2));
  await mongoose.connection.close();
}

if (require.main === module) main().catch((err) => { console.error(err.message); process.exit(1); });
module.exports = { seedMenu };
