/**
 * DEV-ONLY seed for Spark'd Sazon. Refuses NODE_ENV=production, and
 * refuses a non-local MONGODB_URI unless ALLOW_DEV_SEED=true is set
 * explicitly (demo accounts must never land in a real database by a
 * stray .env).
 *
 *   npm run seed:sazon-dev
 *
 * Idempotent: foods are inserted only when missing (the ported verified food
 * list plus a few staples it lacks), demo users are found-or-created, and
 * Demo recipes are OPT-IN (--demo-recipes): Diana's real menu is
 * scripts/seedMenu.js, and the two must never mix by accident.
 *
 *   coach   diana@sazon.local  / sazon-demo-coach
 *   client  client@sazon.local / sazon-demo-client  (1800/150/170/58, 1/1/1/2)
 */
require('../src/config/loadEnv');
const crypto = require('crypto');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { GridFSBucket } = require('mongodb');

if (process.env.NODE_ENV === 'production') {
  console.error('seedSazonDev is dev-only and refuses NODE_ENV=production.');
  process.exit(1);
}

const User = require('../src/models/User');
const UserProfile = require('../src/models/UserProfile');
const GetSparkdFood = require('../src/models/GetSparkdFood');
const CoachRecipe = require('../src/models/CoachRecipe');
const { GETSPARKD_FOODS } = require('../src/data/getsparkdFoods');
const { ensureUserHasReferralCode } = require('../src/services/referralService');
const { ensureBuiltInCoupons } = require('../src/services/couponService');
const { seedSampleCoupons } = require('./sampleCoupons');

// Realistic staples the ported list lacks; macros per stated serving.
const EXTRA_FOODS = [
  { gsId: 'sazon-corn-tortilla', name: 'Corn Tortilla', brand: "Spark'd Sazon", calories: 52, protein: 1.4, carbs: 11, fat: 0.7, fiber: 1.5, servingSize: 1, servingUnit: 'piece', servingNote: '6-inch tortilla' },
  { gsId: 'sazon-greek-yogurt-0', name: 'Greek Yogurt 0%', brand: "Spark'd Sazon", calories: 59, protein: 10.3, carbs: 3.6, fat: 0.4, servingSize: 100, servingUnit: 'g' },
  { gsId: 'sazon-cottage-cheese', name: 'Cottage Cheese Low-Fat', brand: "Spark'd Sazon", calories: 72, protein: 12.4, carbs: 2.7, fat: 1, servingSize: 100, servingUnit: 'g' },
  { gsId: 'sazon-whey-protein', name: 'Whey Protein Isolate', brand: "Spark'd Sazon", calories: 110, protein: 25, carbs: 2, fat: 0.5, servingSize: 30, servingUnit: 'g', servingNote: 'one scoop' },
  { gsId: 'sazon-queso-fresco', name: 'Queso Fresco', brand: "Spark'd Sazon", calories: 299, protein: 18, carbs: 3, fat: 24, servingSize: 100, servingUnit: 'g' },
  { gsId: 'sazon-olive-oil', name: 'Olive Oil', brand: "Spark'd Sazon", calories: 119, protein: 0, carbs: 0, fat: 13.5, servingSize: 14, servingUnit: 'g', servingNote: '1 tbsp' },
  { gsId: 'sazon-salsa', name: 'Salsa Roja', brand: "Spark'd Sazon", calories: 36, protein: 1.5, carbs: 7, fat: 0.2, servingSize: 100, servingUnit: 'g' },
  { gsId: 'sazon-bell-pepper', name: 'Bell Pepper', brand: "Spark'd Sazon", calories: 31, protein: 1, carbs: 6, fat: 0.3, servingSize: 100, servingUnit: 'g' },
  { gsId: 'sazon-corn', name: 'Corn', brand: "Spark'd Sazon", calories: 96, protein: 3.4, carbs: 21, fat: 1.5, servingSize: 100, servingUnit: 'g', servingNote: 'cooked' },
  { gsId: 'sazon-plantain', name: 'Plantain', brand: "Spark'd Sazon", calories: 122, protein: 1.3, carbs: 32, fat: 0.4, servingSize: 100, servingUnit: 'g', servingNote: 'ripe, baked' },
];

const ing = (foodId, amount, tag) => ({ foodId, amount, tag });

const RECIPES = [
  {
    name: 'Huevos con Frijoles', category: 'breakfast', status: 'published',
    description: 'Eggs and egg whites over black beans with avocado, salsa and warm corn tortillas.',
    prepTimeMinutes: 5, cookTimeMinutes: 10,
    instructions: ['Warm the beans with a spoon of salsa.', 'Scramble the egg and whites soft.', 'Char tortillas over a flame, plate everything, top with avocado and salsa.'],
    ingredients: [ing('gs-egg-whites', 150, 'protein'), ing('gs-egg-whole', 1, 'fixed'), ing('gs-black-beans', 120, 'carb'), ing('sazon-corn-tortilla', 2, 'carb'), ing('gs-avocado', 50, 'fat'), ing('sazon-salsa', 40, 'fixed')],
  },
  {
    name: 'Avena Proteica con Plátano', category: 'breakfast', status: 'published',
    description: 'Protein oats with banana, peanut butter and blueberries.',
    prepTimeMinutes: 3, cookTimeMinutes: 5,
    instructions: ['Cook oats in water until creamy.', 'Off the heat, whisk in the whey.', 'Top with banana, peanut butter and blueberries.'],
    ingredients: [ing('sazon-whey-protein', 30, 'protein'), ing('gs-oats-40g-dry', 40, 'carb'), ing('gs-banana', 80, 'carb'), ing('gs-peanut-butter', 16, 'fat'), ing('gs-blueberries', 50, 'fixed')],
  },
  {
    name: 'Bowl de Pollo con Arroz y Frijoles', category: 'lunch', status: 'published',
    description: 'Sazón chicken breast over jasmine rice and black beans with avocado and salsa.',
    prepTimeMinutes: 10, cookTimeMinutes: 15,
    instructions: ['Season and sear the chicken; rest, then slice.', 'Warm rice and beans.', 'Bowl it up with avocado, tomato and plenty of salsa.'],
    ingredients: [ing('gs-chicken-breast', 150, 'protein'), ing('gs-jasmine-rice', 150, 'carb'), ing('gs-black-beans', 100, 'carb'), ing('gs-avocado', 50, 'fat'), ing('sazon-salsa', 50, 'fixed'), ing('gs-tomato', 80, 'fixed')],
  },
  {
    name: 'Tacos de Pavo', category: 'lunch', status: 'published',
    description: 'Lean ground turkey tacos with queso fresco, peppers and salsa roja.',
    prepTimeMinutes: 10, cookTimeMinutes: 12,
    instructions: ['Brown turkey with taco sazón and peppers.', 'Warm tortillas.', 'Fill, crumble queso over the top, salsa to finish.'],
    ingredients: [ing('gs-ground-turkey-99', 150, 'protein'), ing('sazon-corn-tortilla', 3, 'carb'), ing('sazon-corn', 60, 'carb'), ing('sazon-queso-fresco', 30, 'fat'), ing('sazon-bell-pepper', 80, 'fixed'), ing('sazon-salsa', 40, 'fixed')],
  },
  {
    name: 'Carne Asada con Arroz', category: 'dinner', status: 'published',
    description: 'Sirloin asada with rice, avocado and green beans.',
    prepTimeMinutes: 10, cookTimeMinutes: 15,
    instructions: ['Marinate steak in lime, garlic and sazón.', 'Sear hot, rest 5 minutes, slice against the grain.', 'Serve over rice with avocado and green beans.'],
    ingredients: [ing('gs-top-sirloin', 160, 'protein'), ing('gs-white-rice', 170, 'carb'), ing('gs-avocado', 40, 'fat'), ing('gs-green-beans', 100, 'fixed'), ing('sazon-salsa', 40, 'fixed')],
  },
  {
    name: 'Salmón con Camote', category: 'dinner', status: 'published',
    description: 'Olive-oil salmon with roasted sweet potato and green beans.',
    prepTimeMinutes: 8, cookTimeMinutes: 20,
    instructions: ['Roast sweet potato wedges until caramelised.', 'Pan-sear salmon skin-side down in olive oil.', 'Plate with green beans and a squeeze of lime.'],
    ingredients: [ing('gs-wild-salmon', 150, 'protein'), ing('gs-sweet-potato', 180, 'carb'), ing('sazon-olive-oil', 10, 'fat'), ing('gs-green-beans', 100, 'fixed')],
  },
  {
    name: 'Yogur con Fruta y Nueces', category: 'snack', status: 'published',
    description: 'Greek yogurt with blueberries and cashews.',
    prepTimeMinutes: 3, cookTimeMinutes: 0,
    instructions: ['Spoon yogurt into a bowl.', 'Top with blueberries and cashews.'],
    ingredients: [ing('sazon-greek-yogurt-0', 170, 'protein'), ing('gs-blueberries', 80, 'carb'), ing('gs-cashews', 15, 'fat')],
  },
  {
    name: 'Licuado de Proteína', category: 'snack', status: 'published',
    description: 'Whey licuado with banana and peanut butter.',
    prepTimeMinutes: 3, cookTimeMinutes: 0,
    instructions: ['Blend everything with ice and water until smooth.'],
    ingredients: [ing('sazon-whey-protein', 30, 'protein'), ing('gs-banana', 100, 'carb'), ing('gs-peanut-butter', 16, 'fat')],
  },
  {
    name: 'Camarones a la Diabla (draft)', category: 'dinner', status: 'draft',
    description: 'Work in progress — clients must never see this.',
    prepTimeMinutes: 10, cookTimeMinutes: 10,
    instructions: ['Sear shrimp in olive oil.', 'Toss in salsa roja and serve over rice.'],
    ingredients: [ing('gs-shrimp', 200, 'protein'), ing('gs-white-rice', 150, 'carb'), ing('sazon-olive-oil', 10, 'fat'), ing('sazon-salsa', 60, 'fixed')],
  },
];

async function ensureUser({ email, password, firstName, role, username, phoneNumber }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      tenantId: crypto.randomUUID(), email, password, firstName, role, username, phoneNumber, isDemoAccount: true,
    });
  } else if (user.role !== role || !user.isDemoAccount || !user.phoneNumber) {
    user.role = role;
    user.isDemoAccount = true; // coach insight tools exclude demo accounts
    user.phoneNumber = user.phoneNumber || phoneNumber; // demo number, phone is required now
    await user.save();
  }
  // Same stable server-generated code a real signup gets (printed below so
  // the referral field can be tried in dev); never re-minted on re-seed.
  await ensureUserHasReferralCode(user);
  return user;
}

function assertLocalOrAllowed(uri) {
  if (String(process.env.ALLOW_DEV_SEED || '').toLowerCase() === 'true') return;
  const hosts = String(uri).replace(/^mongodb(\+srv)?:\/\//, '').split('/')[0]
    .replace(/^[^@]*@/, '').split(',')
    .map((h) => h.replace(/^\[([^\]]+)\].*$/, '$1').split(':')[0].toLowerCase());
  if (!hosts.every((h) => ['localhost', '127.0.0.1', '::1'].includes(h))) {
    console.error(`seedSazonDev refuses non-local MONGODB_URI (host: ${hosts.join(', ')}). `
      + 'Point it at a local Mongo, or set ALLOW_DEV_SEED=true if you really mean it.');
    process.exit(1);
  }
}

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/sparkd-sazon';
  assertLocalOrAllowed(uri);
  await mongoose.connect(uri);

  const foods = [
    ...GETSPARKD_FOODS.map((f) => ({
      gsId: f.id, name: f.name, brand: f.brand, calories: f.calories, protein: f.protein,
      carbs: f.carbs, fat: f.fat, fiber: f.fiber || 0, sugar: f.sugar || 0, sodium: f.sodium || 0,
      servingSize: f.servingSize, servingUnit: f.servingUnit, servingNote: f.servingNote || '',
      aliases: f.aliases || [],
    })),
    ...EXTRA_FOODS,
  ];
  let inserted = 0;
  for (const food of foods) {
    const res = await GetSparkdFood.updateOne({ gsId: food.gsId }, { $setOnInsert: food }, { upsert: true });
    if (res.upsertedCount) inserted += 1;
  }
  console.log(`Foods: ${inserted} inserted, ${foods.length - inserted} already present`);

  const coach = await ensureUser({
    email: 'diana@sazon.local', password: 'sazon-demo-coach', firstName: 'Diana', role: 'coach', username: 'diana-sazon', phoneNumber: '+15125550100',
  });
  const client = await ensureUser({
    email: 'client@sazon.local', password: 'sazon-demo-client', firstName: 'Demo', role: 'client', username: 'demo-client', phoneNumber: '+15125550101',
  });
  await UserProfile.findOneAndUpdate(
    { userId: client._id, tenantId: client.tenantId },
    {
      $set: {
        dailyCalories: 1800,
        macros: { protein: 150, carbs: 170, fat: 58, fiber: 25 },
        mealPreferences: { breakfast: 1, lunch: 1, dinner: 1, snacks: 2 },
      },
      $setOnInsert: { userId: client._id, tenantId: client.tenantId },
    },
    { upsert: true, setDefaultsOnInsert: true }
  );

  // DEV seed photos only (from Jake's Figma reference) so the demo looks alive;
  // real recipes get Diana's own photos through the coach panel. Only recipes
  // with no photo are touched, so a coach upload is never overwritten.
  const SEED_PHOTOS = {
    'Huevos con Frijoles': 'tacos.webp',
    'Bowl de Pollo con Arroz y Frijoles': 'chicken.webp',
    'Salmón con Camote': 'salmon.webp',
    'Yogur con Fruta y Nueces': 'yogurt.webp',
  };
  const demoRecipes = process.argv.includes('--demo-recipes') ? RECIPES : [];
  for (const recipe of demoRecipes) {
    const doc = await CoachRecipe.findOneAndUpdate(
      { coachId: coach._id, name: recipe.name },
      { $set: { ...recipe, coachId: coach._id } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    const file = SEED_PHOTOS[recipe.name];
    if (file && !doc.photoFileId) {
      const bytes = fs.readFileSync(path.join(__dirname, 'seed-photos', file));
      const bucket = new GridFSBucket(mongoose.connection.db);
      doc.photoFileId = await new Promise((resolve, reject) => {
        const s = bucket.openUploadStream(`sazon-seed-${file}`, { contentType: 'image/webp', metadata: { kind: 'sazon_recipe_photo', seed: true } });
        s.on('finish', () => resolve(s.id)); s.on('error', reject); s.end(bytes);
      });
      doc.photoContentType = 'image/webp';
      await doc.save();
    }
  }
  await ensureBuiltInCoupons(); // TITILOVESJAKE, the one real coupon (also ensured at boot)
  const samples = await seedSampleCoupons();
  console.log('Coupons: TITILOVESJAKE = free for life (real). SAMPLE codes below are dev-only:');
  for (const s of samples) console.log(`  ${s.code.padEnd(18)} ${s.description}`);
  console.log('Seeded dev accounts (passwords in this script header):');
  console.log(`  coach   diana@sazon.local   referral code: ${coach.referralCode}`);
  console.log(`  client  client@sazon.local  referral code: ${client.referralCode}  (1800/150/170/58, 1/1/1/2)`);
  console.log(`  ${demoRecipes.length} demo recipes (real menu: npm run seed:menu)`);
  await mongoose.connection.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
