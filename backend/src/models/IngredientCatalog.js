const mongoose = require('mongoose');

/**
 * Canonical ingredient metadata, one row per GetSparkdFood used by the menu.
 * The food record owns nutrition (per servingSize/servingUnit); this owns
 * what a shopper and a scaler need: aisle, raw/cooked state, default macro
 * role, per-ingredient culinary conversions (no universal cup weight),
 * retail packages (default first, verified vs typical-US labelled), and the
 * purchase form when the recipe form is not sold (cooked chicken -> raw,
 * cooked rice -> dry, via cookedYield = recipe grams per purchase gram).
 * No package row = groceries show exact grams/ml and flag it.
 */
const conversion = new mongoose.Schema({
  unit: String, gramsPerUnit: { type: Number, default: null },
  mlPerUnit: { type: Number, default: null }, edibleNote: { type: String, default: '' },
  source: String, confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
}, { _id: false });

const retailPackage = new mongoose.Schema({
  type: String, // loaf | carton | bag | can | bottle | tub | pack | box | jar | each | by-weight | bunch | tube
  label: String, brand: { type: String, default: null }, form: { type: String, default: null },
  netGrams: { type: Number, default: null }, netMl: { type: Number, default: null },
  unitsPerPackage: { type: Number, default: null }, unitLabel: { type: String, default: null },
  serving: { type: String, default: null }, isDefault: { type: Boolean, default: true },
  basis: { type: String, enum: ['verified', 'typical-us'], default: 'typical-us' },
  sourceUrl: { type: String, default: null }, verifiedDate: { type: String, default: null },
  confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
}, { _id: false });

const ingredientCatalogSchema = new mongoose.Schema({
  foodId: { type: String, required: true, unique: true, trim: true }, // GetSparkdFood.gsId
  name: { type: String, required: true, trim: true },
  aisle: { type: String, default: 'Pantry' },
  state: { type: String, default: 'as-purchased' }, // raw | cooked | dry | as-purchased
  defaultRole: { type: String, enum: ['protein', 'carb', 'fat', 'fixed'], default: 'fixed' },
  nutritionSource: String,
  confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
  note: { type: String, default: '' },
  pantryStaple: { type: Boolean, default: false },
  groceryExclude: { type: Boolean, default: false },
  alcohol: { type: Boolean, default: false },
  conversions: [conversion],
  packages: [retailPackage],
  purchase: {
    type: new mongoose.Schema({
      foodId: String, cookedYield: Number, note: { type: String, default: '' },
    }, { _id: false }),
    default: null,
  },
}, { timestamps: true });

module.exports = mongoose.model('IngredientCatalog', ingredientCatalogSchema);
