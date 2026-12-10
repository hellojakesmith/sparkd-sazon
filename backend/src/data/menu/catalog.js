'use strict';
/**
 * Canonical ingredient catalog for Diana's two books (56 recipes only — not a
 * general food database). One entry = one canonical ingredient, linked to a
 * GetSparkdFood record (`menu-<slug>`) whose macros are per `servingSize`
 * in `unit`, plus the metadata the food record cannot hold:
 *   conversions  culinary unit -> grams/ml (per ingredient; no universal
 *                cup/tbsp weights are invented — a unit only appears when
 *                this ingredient has a defensible value)
 *   packages     retail packages, default first. `verified` packages were
 *                checked against a manufacturer/retailer listing on
 *                2026-12-10 (sourceUrl); `typical` is a clearly-labelled
 *                typical US package; no package = groceries show exact
 *                grams/ml and flag it, never a guessed pack.
 *   purchase     when the recipe form is not the store form (cooked chicken
 *                -> raw chicken breast): { foodId, cookedYield } where
 *                cookedYield = recipe grams per purchase gram (chicken 0.75,
 *                cooked rice 2.8 g per dry gram). Groceries aggregate on
 *                the purchase ingredient.
 *   pantry       check-the-pantry staple (spices, oils, sauces, leaveners).
 *   groceryExclude  water and reserved broth: real recipe lines, never shopped.
 *
 * Nutrition: USDA-typical values for generics, label values for the branded
 * items checked 2026-12-10. Total carbohydrate (not net) everywhere, which
 * is why keto/fiber products can differ from the books' printed carbs.
 * Confidence is honest: high = label/USDA staple, medium = typical product,
 * low = obscure item Diana should confirm.
 */
const V = '2026-12-10';
const pkg = (type, label, o = {}) => ({
  type, label, brand: o.brand || null, form: o.form || null,
  netGrams: o.g || null, netMl: o.ml || null,
  unitsPerPackage: o.units || null, unitLabel: o.unit || null,
  serving: o.serving || null, isDefault: o.isDefault !== false,
  basis: o.url ? 'verified' : 'typical-us', sourceUrl: o.url || null,
  verifiedDate: o.url ? V : null, confidence: o.conf || (o.url ? 'high' : 'medium'),
});
const conv = (o) => Object.entries(o).map(([unit, v]) => (
  typeof v === 'number'
    ? { unit, gramsPerUnit: v, mlPerUnit: null, edibleNote: '', source: 'USDA-typical unit weight', confidence: 'medium' }
    : { unit, gramsPerUnit: v.g || null, mlPerUnit: v.ml || null, edibleNote: v.note || '', source: v.source || 'USDA-typical unit weight', confidence: v.conf || 'medium' }
));
// Typical US packages reused across staples (labelled typical, not verified).
const SPICE = [pkg('jar', 'spice jar (~60 g)', { g: 60, conf: 'low' })];
const BOTTLE = (ml) => [pkg('bottle', `bottle (${ml} ml)`, { ml })];
const LB = [pkg('by-weight', '1 lb (454 g)', { g: 454, conf: 'high' })];
const CAN = (g, label) => [pkg('can', label || `can (${g} g)`, { g })];
const BAG = (g) => [pkg('bag', `bag (${g} g)`, { g })];
const TUB = (g) => [pkg('tub', `tub (${g} g)`, { g })];
const EACH = (g, label) => [pkg('each', label, { g })]; // sold loose; g = edible grams per piece

// [slug, name, kcal, protein, carbs, fat, options]  macros per 100 g unless unit/servingSize say otherwise
const ROWS = [
  // ── Proteins ──────────────────────────────────────────────────────────────
  ['egg', 'Large egg', 72, 6.3, 0.4, 5, { unit: 'egg', size: 1, a: 'Protein & dairy', role: 'protein', state: 'raw', c: { egg: 50, each: 50 }, p: [pkg('carton', 'carton of 12 eggs', { units: 12, unit: 'eggs', conf: 'high' }), pkg('carton', 'carton of 18 eggs', { units: 18, unit: 'eggs', isDefault: false, conf: 'high' })] }],
  ['egg-whites', 'Egg whites', 52, 11, 0.7, 0.2, { a: 'Protein & dairy', role: 'protein', state: 'raw', c: { 'large egg white': 33 }, p: [pkg('carton', 'carton (454 g / 16 oz)', { g: 454 })] }],
  ['chicken-breast', 'Chicken breast (raw)', 120, 22.5, 0, 2.6, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['cooked-chicken-breast', 'Chicken breast (cooked)', 165, 31, 0, 3.6, { a: 'Protein & dairy', role: 'protein', state: 'cooked', purchase: { foodId: 'menu-chicken-breast', cookedYield: 0.75, note: 'cooked breast is ~75% of raw weight' } }],
  ['ground-beef-93', 'Ground beef 93/7 (raw)', 152, 21.4, 0, 7, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['cooked-ground-beef-93', 'Ground beef 93/7 (cooked)', 195, 26.5, 0, 9.5, { a: 'Protein & dairy', role: 'protein', state: 'cooked', purchase: { foodId: 'menu-ground-beef-93', cookedYield: 0.72, note: 'browned lean beef is ~72% of raw weight' } }],
  ['ground-beef-96', 'Ground beef 96/4 (raw)', 137, 22, 0, 4.5, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['ground-turkey-93', 'Ground turkey 93/7 (raw)', 170, 19, 0, 10, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['sirloin', 'Sirloin steak (raw)', 140, 22, 0, 5.5, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['pork-chop', 'Pork chop (raw)', 143, 21, 0, 6, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['salmon', 'Salmon fillet (raw)', 208, 20, 0, 13, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: LB }],
  ['shrimp', 'Shrimp, peeled (raw)', 85, 20, 0.2, 0.5, { a: 'Protein & dairy', role: 'protein', state: 'raw', p: BAG(454) }],
  ['turkey-breast-deli', 'Turkey breast, sliced', 106, 21, 2, 1.5, { a: 'Protein & dairy', role: 'protein', p: [pkg('pack', 'pack (227 g / 8 oz)', { g: 227 })] }],
  ['turkey-bacon', 'Turkey bacon', 35, 3, 0, 2.5, { unit: 'slice', size: 1, a: 'Protein & dairy', role: 'fat', c: { slice: 15 }, p: [pkg('pack', 'pack of ~10 slices (340 g)', { units: 10, unit: 'slices', g: 340, conf: 'low' })] }],
  ['turkey-pepperoni', 'Turkey pepperoni', 230, 22, 3, 14, { a: 'Protein & dairy', role: 'fat', p: [pkg('pack', 'pack (142 g / 5 oz)', { g: 142 })] }],
  ['turkey-sausage', 'Sweet Italian turkey sausage', 160, 14, 3, 10, { unit: 'sausage', size: 1, a: 'Protein & dairy', role: 'protein', brand: 'Jennie-O', c: { sausage: { g: 85, note: 'book states 85 g', source: 'book', conf: 'high' } }, p: [pkg('pack', 'pack of 5 sausages', { units: 5, unit: 'sausages', conf: 'low' })] }],
  ['albacore-tuna', 'Albacore tuna (canned)', 140, 30, 0, 1.5, { unit: 'can', size: 1, a: 'Pantry', role: 'protein', conf: 'medium', c: { can: { g: 113, note: '5 oz can, drained; book does not state can size', conf: 'low' } }, p: [pkg('can', '5 oz can', { units: 1, unit: 'cans', g: 142 })] }],
  ['nonfat-greek-yogurt', 'Nonfat Greek yogurt', 59, 10.3, 3.6, 0.4, { a: 'Protein & dairy', role: 'protein', p: TUB(907) }],
  ['vanilla-greek-yogurt', 'Nonfat vanilla Greek yogurt', 73, 9, 8, 0.2, { a: 'Protein & dairy', role: 'protein', p: TUB(907) }],
  ['cottage-cheese', 'Low-fat cottage cheese', 72, 12.4, 2.7, 1, { a: 'Protein & dairy', role: 'protein', p: TUB(454) }],
  ['feta', 'Feta cheese', 264, 14, 4, 21, { a: 'Protein & dairy', role: 'fat', p: TUB(170) }],
  ['low-fat-cheddar', 'Low-fat cheddar cheese', 200, 24, 2, 9, { a: 'Protein & dairy', role: 'fat', p: BAG(198) }],
  ['fat-free-cheddar', 'Fat-free cheddar cheese', 130, 28, 3, 0, { a: 'Protein & dairy', role: 'protein', p: BAG(198) }],
  ['low-fat-mozzarella', 'Low-fat mozzarella cheese', 210, 24, 3, 10, { a: 'Protein & dairy', role: 'fat', p: BAG(198) }],
  ['cotija', 'Cotija cheese', 366, 20, 4, 30, { a: 'Protein & dairy', role: 'fat', p: [pkg('pack', 'pack (283 g / 10 oz)', { g: 283, conf: 'low' })] }],
  ['queso-seco', 'Salvadoran queso seco', 320, 22, 2, 25, { a: 'Protein & dairy', role: 'fat', conf: 'low' }], // grams-only: no standard US package
  ['crema', 'Crema (Hondureña / Salvadoran)', 200, 2.5, 4, 19, { a: 'Protein & dairy', role: 'fat', conf: 'low' }], // grams-only
  ['parmesan', 'Parmesan cheese', 431, 38, 4, 29, { a: 'Protein & dairy', role: 'fat', pantry: true, p: TUB(142) }],
  ['american-cheese', 'Reduced-fat American cheese', 50, 3, 2, 3, { unit: 'slice', size: 1, a: 'Protein & dairy', role: 'fat', c: { slice: 19 }, p: [pkg('pack', 'pack of 16 slices', { units: 16, unit: 'slices' })] }],
  ['laughing-cow', 'Light Laughing Cow wedge', 25, 2, 1, 1.5, { unit: 'wedge', size: 1, a: 'Protein & dairy', role: 'fat', brand: 'The Laughing Cow', c: { wedge: 19 }, p: [pkg('pack', 'round of 8 wedges', { units: 8, unit: 'wedges', conf: 'high' })] }],
  ['vanilla-protein-powder', 'Vanilla protein powder', 390, 80, 7, 3, { a: 'Pantry', role: 'protein', pantry: true, c: { scoop: { g: 32, note: 'typical scoop; tubs vary', conf: 'low' } }, p: TUB(900) }],
  ['chocolate-protein-powder', 'Chocolate protein powder', 390, 78, 8, 4, { a: 'Pantry', role: 'protein', pantry: true, c: { scoop: 32 }, p: TUB(900) }],
  ['cereal-milk-protein-powder', 'Ghost Cereal Milk protein powder', 385, 70, 14, 5, { a: 'Pantry', role: 'protein', pantry: true, brand: 'Ghost', conf: 'medium', c: { scoop: { g: 36, note: 'book does not state scoop weight', conf: 'low' } }, p: TUB(900) }],
  ['premier-protein-caramel', 'Premier Protein caramel shake', 160, 30, 2, 3, { unit: 'bottle', size: 1, a: 'Pantry', role: 'protein', brand: 'Premier Protein', c: { bottle: { ml: 340, note: '11.5 fl oz carton', source: 'manufacturer listing', conf: 'high' } }, p: [pkg('bottle', '11.5 fl oz bottle', { units: 1, unit: 'bottles', ml: 340, brand: 'Premier Protein', url: 'https://www.premierprotein.com/products/caramel-protein-shake' })] }],
  ['core-power-vanilla', 'Core Power Elite vanilla shake (42 g protein)', 230, 42, 9, 3.5, { unit: 'bottle', size: 1, a: 'Protein & dairy', role: 'protein', brand: 'Core Power', c: { bottle: { ml: 414, note: '14 fl oz bottle', source: 'retailer listing', conf: 'high' } }, p: [pkg('bottle', '14 fl oz bottle', { units: 1, unit: 'bottles', ml: 414, brand: 'Core Power' })] }],
  ['quest-chips', 'Quest protein chips', 140, 19, 5, 5, { unit: 'bag', size: 1, a: 'Pantry', role: 'protein', brand: 'Quest', c: { bag: { g: 32, note: '1.1 oz bag; book says about 28 g', source: 'label', conf: 'high' } }, p: [pkg('bag', '1.1 oz (32 g) bag', { units: 1, unit: 'bags', g: 32, brand: 'Quest', url: 'https://digitalcontent.target.com/vault/1780876800/CLOUD_c0bff406-2c53-4d36-a52a-c9fa112e2d51.pdf' })] }],
  ['pb2', 'PB2 powdered peanut butter', 400, 50, 30, 12, { a: 'Pantry', role: 'protein', pantry: true, brand: 'PB2', p: TUB(454) }],

  // ── Carbs: grains, breads, tortillas ──────────────────────────────────────
  ['whole-wheat-bread', 'Whole wheat bread', 60, 3, 13, 0.5, { unit: 'slice', size: 1, a: 'Bakery', role: 'carb', c: { slice: { g: 26, source: 'retailer label (20 oz loaf, 26 g slice)', conf: 'high' } }, p: [pkg('loaf', '20 oz loaf (~22 slices)', { units: 22, unit: 'slices', g: 567, serving: '1 slice (26 g)', url: 'https://www.shoprite.com/sm/delivery/rsid/289/product/natures-own-100-whole-wheat-bread-20-oz-id-00072250037129', conf: 'medium' })] }],
  ['keto-bun', 'Keto bun', 50, 6, 21, 1.5, { unit: 'bun', size: 1, a: 'Bakery', role: 'carb', note: 'total carbs incl. ~18 g fiber; book names no brand', c: { bun: { g: 50, source: 'manufacturer label, typical keto bun', conf: 'medium' } }, p: [pkg('pack', 'pack of 8 buns (14 oz)', { units: 8, unit: 'buns', g: 397, url: 'https://auntmillies.com/products/live-carb-smart-hamburger-buns/pdf', conf: 'medium' })] }],
  ['corn-tortilla', 'Corn tortilla', 50, 1, 10.5, 0.5, { unit: 'tortilla', size: 1, a: 'Bakery', role: 'carb', brand: 'Mission', c: { tortilla: { g: 24, note: '2 tortillas = 47 g', source: 'label', conf: 'high' } }, p: [pkg('pack', 'pack of 30 corn tortillas', { units: 30, unit: 'tortillas', brand: 'Mission', conf: 'medium' })] }],
  ['corn-tortilla-25', 'Mission 25-calorie yellow corn tortilla', 23, 0.5, 4.8, 0.3, { unit: 'tortilla', size: 1, a: 'Bakery', role: 'carb', brand: 'Mission', c: { tortilla: { g: 11, note: '4 tortillas = 43 g, 90 kcal', source: 'label', conf: 'high' } }, p: [pkg('pack', '30-count pack (11.25 oz)', { units: 30, unit: 'tortillas', g: 319, brand: 'Mission', url: 'https://business.safeway.com/shop/product-details.970002514.html' })] }],
  ['whole-wheat-tortilla', 'Large whole wheat tortilla', 210, 6, 35, 5, { unit: 'tortilla', size: 1, a: 'Bakery', role: 'carb', conf: 'low', c: { tortilla: { g: 70, note: 'large 10-inch; book gives no weight', conf: 'low' } }, p: [pkg('pack', 'pack of 8 large tortillas', { units: 8, unit: 'tortillas', conf: 'low' })] }],
  ['xtreme-wellness-wrap', 'Xtreme Wellness wrap', 60, 4, 16, 1.5, { unit: 'wrap', size: 1, a: 'Bakery', role: 'carb', brand: 'Olé', note: 'total carbs incl. 12 g fiber', c: { wrap: { g: 45, source: 'retailer label', conf: 'high' } }, p: [pkg('pack', 'pack of 8 wraps', { units: 8, unit: 'wraps', brand: 'Olé', url: 'https://delivery.publix.com/landing?product_id=77565&retailer_id=57&postal_code=34744&region_id=893794089' })] }],
  ['empanada-discos', 'Goya empanada discos (baking)', 120, 2, 18, 4.5, { unit: 'disco', size: 1, a: 'Frozen', role: 'carb', brand: 'Goya', conf: 'medium', c: { disco: { g: 40, note: '14 oz / 10 discs', source: 'retailer listing', conf: 'medium' } }, p: [pkg('pack', '14 oz pack of 10 discos', { units: 10, unit: 'discos', g: 397, brand: 'Goya', url: 'https://blog.amigofoods.com/empanada-discs/', conf: 'medium' })] }],
  ['barilla-protein-pasta-dry', 'Barilla Protein+ pasta (dry)', 339, 18, 68, 1.8, { a: 'Pantry', role: 'carb', state: 'dry', brand: 'Barilla', p: [pkg('box', '14.5 oz box', { g: 411, serving: '56 g dry', brand: 'Barilla', url: 'https://hannaford.com/product/barilla-protein-plant-based-penne-pasta-14.5-oz-box/137834' })] }],
  ['barilla-protein-pasta-cooked', 'Barilla Protein+ pasta (cooked)', 154, 8, 31, 0.8, { a: 'Pantry', role: 'carb', state: 'cooked', brand: 'Barilla', purchase: { foodId: 'menu-barilla-protein-pasta-dry', cookedYield: 2.2, note: 'pasta cooks to ~2.2x dry weight' } }],
  ['jasmine-rice-dry', 'Jasmine rice (dry)', 365, 7, 80, 0.6, { a: 'Pantry', role: 'carb', state: 'dry', pantry: true, c: { cup: 185 }, p: BAG(907) }],
  ['white-rice-dry', 'White rice (dry)', 365, 7, 80, 0.6, { a: 'Pantry', role: 'carb', state: 'dry', pantry: true, c: { cup: 185 }, p: BAG(907) }],
  ['cooked-jasmine-rice', 'Jasmine rice (cooked)', 130, 2.7, 28, 0.3, { a: 'Pantry', role: 'carb', state: 'cooked', c: { cup: 158 }, purchase: { foodId: 'menu-jasmine-rice-dry', cookedYield: 2.8, note: 'rice cooks to ~2.8x dry weight' } }],
  ['cooked-white-rice', 'White rice (cooked)', 130, 2.7, 28, 0.3, { a: 'Pantry', role: 'carb', state: 'cooked', c: { cup: 158 }, purchase: { foodId: 'menu-white-rice-dry', cookedYield: 2.8, note: 'rice cooks to ~2.8x dry weight' } }],
  ['black-beans', 'Black beans (canned/cooked, drained)', 132, 8.9, 24, 0.5, { a: 'Pantry', role: 'carb', state: 'cooked', c: { cup: 172 }, p: [pkg('can', '15 oz can (~260 g drained)', { g: 260, conf: 'medium' })] }],
  ['quick-oats', 'Quick oats', 379, 13, 67, 6.5, { a: 'Pantry', role: 'carb', state: 'dry', pantry: true, c: { cup: 80 }, p: TUB(1190) }],
  ['oat-flour', 'Oat flour', 404, 14.7, 66, 9.1, { a: 'Pantry', role: 'carb', pantry: true, c: { cup: 92 }, p: BAG(454) }],
  ['all-purpose-flour', 'All-purpose flour', 364, 10, 76, 1, { a: 'Pantry', role: 'carb', pantry: true, c: { cup: 120, tbsp: 8 }, p: BAG(2268) }],
  ['bread-flour', 'Bread flour', 361, 12, 73, 1.7, { a: 'Pantry', role: 'carb', pantry: true, c: { cup: 120 }, p: BAG(2268) }],
  ['almond-flour', 'Almond flour', 590, 21, 20, 53, { a: 'Pantry', role: 'fat', pantry: true, c: { cup: 96 }, p: BAG(454) }],
  ['coconut-flour', 'Coconut flour', 460, 18, 60, 14, { a: 'Pantry', role: 'carb', pantry: true, p: BAG(454) }],
  ['cornstarch', 'Cornstarch', 381, 0.3, 91, 0.1, { a: 'Pantry', role: 'fixed', pantry: true, c: { tbsp: 8 }, p: [pkg('box', 'box (454 g)', { g: 454 })] }],
  ['granola', 'Granola', 450, 10, 64, 18, { a: 'Pantry', role: 'carb', pantry: true, conf: 'low', p: BAG(340) }],
  ['unsweetened-cocoa', 'Unsweetened cocoa powder', 228, 20, 58, 14, { a: 'Pantry', role: 'fixed', pantry: true, c: { tbsp: 5 }, p: TUB(226) }],
  ['russet-potato', 'Russet potato', 79, 2.1, 18, 0.1, { a: 'Produce', role: 'carb', c: { each: { g: 175, note: 'medium; books state 150-200 g per recipe', conf: 'medium' } }, p: EACH(175, 'medium potato (~175 g)') }],
  ['sweet-potato', 'Sweet potato', 86, 1.6, 20, 0.1, { a: 'Produce', role: 'carb', c: { each: 130 }, p: EACH(130, 'medium sweet potato (~130 g)') }],
  ['frozen-yuca', 'Frozen yuca', 160, 1.4, 38, 0.3, { a: 'Frozen', role: 'carb', brand: 'Goya', p: BAG(680) }],
  ['ripe-plantain', 'Ripe plantain', 122, 1.3, 32, 0.4, { a: 'Produce', role: 'carb', c: { each: { g: 150, note: 'books state 150 g', source: 'book', conf: 'high' } }, p: EACH(150, 'plantain (~150 g)') }],
  ['green-plantain', 'Green plantain', 122, 1.3, 32, 0.4, { a: 'Produce', role: 'carb', c: { each: { g: 180, note: 'book gives no weight', conf: 'low' } }, p: EACH(180, 'green plantain (~180 g)') }],
  ['banana', 'Banana', 89, 1.1, 23, 0.3, { a: 'Produce', role: 'carb', c: { each: { g: 118, note: 'medium, peeled' } }, p: EACH(118, 'medium banana') }],
  ['corn', 'Corn', 96, 3.4, 21, 1.5, { a: 'Frozen', role: 'carb', p: BAG(454) }],

  // ── Produce ───────────────────────────────────────────────────────────────
  ['avocado', 'Avocado', 160, 2, 9, 15, { a: 'Produce', role: 'fat', c: { each: { g: 136, note: 'Hass, edible flesh' } }, p: EACH(136, 'Hass avocado') }],
  ['onion', 'Onion', 40, 1.1, 9, 0.1, { a: 'Produce', role: 'fixed', c: { each: { g: 150, note: 'medium onion, edible' }, cup: 160 }, p: EACH(150, 'medium onion (~150 g)') }],
  ['red-onion', 'Red onion', 40, 1.1, 9, 0.1, { a: 'Produce', role: 'fixed', c: { each: 150, cup: 160 }, p: EACH(150, 'medium red onion (~150 g)') }],
  ['white-onion', 'White onion', 40, 1.1, 9, 0.1, { a: 'Produce', role: 'fixed', c: { each: 150, cup: 160 }, p: EACH(150, 'medium white onion (~150 g)') }],
  ['green-onion', 'Green onion', 32, 1.8, 7, 0.2, { a: 'Produce', role: 'fixed', c: { tbsp: 6 }, p: [pkg('bunch', 'bunch (~60 g)', { g: 60, conf: 'low' })] }],
  ['garlic', 'Garlic', 149, 6.4, 33, 0.5, { a: 'Produce', role: 'fixed', pantry: true, c: { clove: 3, tbsp: { g: 9, note: 'minced' } }, p: EACH(40, 'head of garlic (~40 g)') }],
  ['roma-tomato', 'Roma tomato', 18, 0.9, 4, 0.2, { a: 'Produce', role: 'fixed', c: { each: 62, slice: 10 }, p: EACH(62, 'Roma tomato (~62 g)') }],
  ['tomato', 'Tomato', 18, 0.9, 4, 0.2, { a: 'Produce', role: 'fixed', c: { each: 123, slice: 20 }, p: EACH(123, 'medium tomato (~123 g)') }],
  ['tomatillo', 'Tomatillo', 32, 1, 6, 1, { a: 'Produce', role: 'fixed', c: { each: 34 }, p: EACH(34, 'tomatillo (~34 g)') }],
  ['bell-pepper', 'Bell pepper', 31, 1, 6, 0.3, { a: 'Produce', role: 'fixed', c: { each: { g: 164, note: 'large' } }, p: EACH(164, 'large bell pepper') }],
  ['red-bell-pepper', 'Red bell pepper', 31, 1, 6, 0.3, { a: 'Produce', role: 'fixed', c: { each: 119 }, p: EACH(119, 'red bell pepper') }],
  ['green-bell-pepper', 'Green bell pepper', 20, 0.9, 3, 0.2, { a: 'Produce', role: 'fixed', c: { each: 119 }, p: EACH(119, 'green bell pepper') }],
  ['yellow-bell-pepper', 'Yellow bell pepper', 27, 1, 6, 0.2, { a: 'Produce', role: 'fixed', c: { each: 119 }, p: EACH(119, 'yellow bell pepper') }],
  ['mini-pepper', 'Mini sweet pepper', 31, 1, 6, 0.3, { a: 'Produce', role: 'fixed', c: { each: 30 }, p: BAG(454) }],
  ['jalapeno', 'Jalapeño', 29, 0.9, 6.5, 0.4, { a: 'Produce', role: 'fixed', c: { each: 14, slice: 3 }, p: EACH(14, 'jalapeño') }],
  ['cabbage', 'Green cabbage', 25, 1.3, 6, 0.1, { a: 'Produce', role: 'fixed', c: { leaf: { g: 45, note: 'large leaf', conf: 'low' }, cup: 70 }, p: EACH(900, 'head of cabbage (~900 g)') }],
  ['red-cabbage', 'Red cabbage', 31, 1.4, 7, 0.2, { a: 'Produce', role: 'fixed', c: { cup: 70 }, p: EACH(840, 'head of red cabbage (~840 g)') }],
  ['cabbage-mix', 'Shredded cabbage mix', 25, 1.3, 6, 0.1, { a: 'Produce', role: 'fixed', p: BAG(397) }],
  ['romaine', 'Romaine lettuce', 17, 1.2, 3.3, 0.3, { a: 'Produce', role: 'fixed', p: [pkg('pack', 'pack of 3 hearts (~510 g)', { g: 510, conf: 'low' })] }],
  ['cucumber', 'Cucumber', 15, 0.7, 3.6, 0.1, { a: 'Produce', role: 'fixed', c: { each: 200, slice: 7 }, p: EACH(200, 'cucumber (~200 g)') }],
  ['carrot', 'Carrot', 41, 0.9, 10, 0.2, { a: 'Produce', role: 'fixed', p: BAG(454) }],
  ['zucchini', 'Zucchini', 17, 1.2, 3.1, 0.3, { a: 'Produce', role: 'fixed', c: { each: 196 }, p: EACH(196, 'zucchini (~196 g)') }],
  ['yellow-squash', 'Yellow squash', 16, 1.2, 3.4, 0.2, { a: 'Produce', role: 'fixed', p: EACH(196, 'yellow squash') }],
  ['cauliflower', 'Cauliflower', 25, 1.9, 5, 0.3, { a: 'Produce', role: 'fixed', p: EACH(575, 'head of cauliflower') }],
  ['asparagus', 'Asparagus', 20, 2.2, 4, 0.1, { a: 'Produce', role: 'fixed', p: [pkg('bunch', 'bunch (454 g)', { g: 454 })] }],
  ['green-beans', 'Green beans', 31, 1.8, 7, 0.1, { a: 'Produce', role: 'fixed', p: BAG(340) }],
  ['cilantro', 'Cilantro', 23, 2.1, 3.7, 0.5, { a: 'Produce', role: 'fixed', c: { tbsp: 1, bunch: 25 }, p: [pkg('bunch', 'bunch (~25 g leaves)', { g: 25, conf: 'low' })] }],
  ['parsley', 'Fresh parsley', 36, 3, 6, 0.8, { a: 'Produce', role: 'fixed', c: { tbsp: 4 }, p: [pkg('bunch', 'bunch (~30 g)', { g: 30, conf: 'low' })] }],
  ['ginger', 'Fresh ginger', 80, 1.8, 18, 0.8, { a: 'Produce', role: 'fixed', c: { 'inch piece': { g: 11, conf: 'low' } } }], // grams-only: sold loose by weight, no piece standard used
  ['lime', 'Lime', 30, 0.7, 10, 0.2, { unit: 'lime', size: 1, a: 'Produce', role: 'fixed', c: { lime: { g: 67, note: 'whole fruit; one book line says about 30 g juiced' } }, p: [pkg('each', 'lime', { units: 1, unit: 'limes' })] }],
  ['lime-juice', 'Fresh lime juice', 25, 0.4, 8, 0.1, { unit: 'ml', a: 'Produce', role: 'fixed', c: { tbsp: { ml: 15 }, oz: { ml: 30 } }, purchaseNote: 'about 30 ml per lime', p: [pkg('each', 'lime (~30 ml juice)', { ml: 30, conf: 'medium' })] }],
  ['lemon-juice', 'Lemon juice', 22, 0.4, 7, 0.2, { a: 'Produce', role: 'fixed', p: EACH(45, 'lemon (~45 g juice)') }],
  ['lemon-zest', 'Lemon zest', 47, 1.5, 16, 0.3, { a: 'Produce', role: 'fixed', conf: 'low' }],
  ['blueberries', 'Blueberries', 57, 0.7, 14, 0.3, { a: 'Produce', role: 'carb', p: [pkg('pack', 'pint (340 g)', { g: 340 })] }],
  ['strawberries', 'Strawberries', 32, 0.7, 7.7, 0.3, { a: 'Produce', role: 'carb', p: [pkg('pack', '1 lb pack (454 g)', { g: 454 })] }],
  ['frozen-mango', 'Frozen mango', 60, 0.8, 15, 0.4, { a: 'Frozen', role: 'carb', p: BAG(454) }],
  ['frozen-pineapple', 'Frozen pineapple', 50, 0.5, 13, 0.1, { a: 'Frozen', role: 'carb', p: BAG(454) }],

  // ── Fats, sauces, pantry ──────────────────────────────────────────────────
  ['olive-oil', 'Olive oil', 884, 0, 0, 100, { a: 'Pantry', role: 'fat', pantry: true, c: { tbsp: 13.5, tsp: 4.5 }, p: [pkg('bottle', 'bottle (500 ml)', { g: 460 })] }],
  ['sesame-oil', 'Sesame oil', 884, 0, 0, 100, { unit: 'ml', a: 'Pantry', role: 'fat', pantry: true, p: BOTTLE(150) }],
  ['light-butter-spread', 'Light butter spread', 350, 0, 0, 39, { a: 'Protein & dairy', role: 'fat', pantry: true, p: TUB(425) }],
  ['light-mayo', 'Light mayo', 230, 0.5, 9, 20, { a: 'Pantry', role: 'fat', pantry: true, p: [pkg('jar', 'jar (850 g)', { g: 850 })] }],
  ['peanut-butter', 'Peanut butter', 588, 25, 20, 50, { a: 'Pantry', role: 'fat', pantry: true, c: { tbsp: 16 }, p: [pkg('jar', 'jar (454 g)', { g: 454 })] }],
  ['biscoff', 'Biscoff spread', 580, 4, 57, 38, { a: 'Pantry', role: 'fat', pantry: true, brand: 'Lotus', p: [pkg('jar', 'jar (400 g)', { g: 400 })] }],
  ['pesto', 'Jarred pesto', 450, 5, 6, 44, { a: 'Pantry', role: 'fat', pantry: true, p: [pkg('jar', 'jar (190 g)', { g: 190 })] }],
  ['walnuts', 'Walnuts', 654, 15, 14, 65, { a: 'Pantry', role: 'fat', pantry: true, p: BAG(227) }],
  ['sesame-seeds', 'Sesame seeds', 573, 18, 23, 50, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: 3 }, p: SPICE }],
  ['coconut-shreds', 'Unsweetened coconut shreds', 660, 7, 24, 65, { a: 'Pantry', role: 'fat', pantry: true, p: BAG(226) }],
  ['coconut-cream', 'Coconut cream', 230, 2.3, 6, 24, { unit: 'ml', a: 'Pantry', role: 'fat', pantry: true, p: [pkg('can', 'can (400 ml)', { ml: 400 })] }],
  ['honey', 'Honey', 304, 0.3, 82, 0, { a: 'Pantry', role: 'carb', pantry: true, c: { tbsp: 21 }, p: [pkg('bottle', 'bottle (340 g)', { g: 340 })] }],
  ['agave', 'Agave syrup', 310, 0, 76, 0, { a: 'Pantry', role: 'carb', pantry: true, p: [pkg('bottle', 'bottle (333 g)', { g: 333 })] }],
  ['monkfruit', 'Monk fruit sweetener', 0, 0, 0, 0, { a: 'Pantry', role: 'fixed', pantry: true, note: 'labelled 0 kcal; erythritol blends vary', p: BAG(454) }],
  ['zero-cal-sweetener', 'Zero-calorie sweetener', 0, 0, 0, 0, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { g: 0.5, conf: 'low' } }, p: [pkg('box', 'box', { g: 100, conf: 'low' })] }],
  ['sugar-free-syrup', 'Sugar-free syrup', 17, 0, 4, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, conf: 'low', p: BOTTLE(355) }],
  ['sugar-free-chocolate-syrup', 'Sugar-free chocolate syrup', 30, 1, 10, 0, { a: 'Pantry', role: 'fixed', pantry: true, conf: 'low', p: [pkg('bottle', 'bottle (520 g)', { g: 520, conf: 'low' })] }],
  ['sugar-free-caramel-sauce', 'Sugar-free salted caramel sauce', 30, 0, 8, 0, { a: 'Pantry', role: 'fixed', pantry: true, brand: "Jordan's Skinny Mixes", conf: 'low' }],
  ['zero-sugar-whipped-topping', 'Zero sugar whipped topping', 150, 1, 12, 10, { a: 'Frozen', role: 'fat', conf: 'low', p: TUB(227) }],
  ['ketchup', 'Ketchup', 101, 1, 27, 0.1, { a: 'Pantry', role: 'fixed', pantry: true, p: [pkg('bottle', 'bottle (567 g)', { g: 567 })] }],
  ['yellow-mustard', 'Yellow mustard', 60, 4, 4, 3, { a: 'Pantry', role: 'fixed', pantry: true, p: [pkg('bottle', 'bottle (397 g)', { g: 397 })] }],
  ['low-sugar-bbq-sauce', 'Low-sugar BBQ sauce', 45, 0.5, 10, 0, { a: 'Pantry', role: 'fixed', pantry: true, conf: 'low', p: [pkg('bottle', 'bottle (510 g)', { g: 510 })] }],
  ['teriyaki-sauce', 'Teriyaki sauce', 89, 6, 16, 0, { a: 'Pantry', role: 'fixed', pantry: true, p: [pkg('bottle', 'bottle (425 g)', { g: 425 })] }],
  ['soy-sauce', 'Low-sodium soy sauce', 53, 8, 5, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tbsp: { ml: 15 }, tsp: { ml: 5 } }, p: BOTTLE(444) }],
  ['coconut-aminos', 'Coconut aminos', 66, 0, 16, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 }, tbsp: { ml: 15 } }, p: BOTTLE(237) }],
  ['salsa', 'Salsa', 29, 1.5, 7, 0.2, { a: 'Pantry', role: 'fixed', pantry: true, p: [pkg('jar', 'jar (454 g)', { g: 454 })] }],
  ['salsa-con-queso', 'Salsa con queso', 160, 3, 8, 13, { a: 'Pantry', role: 'fat', pantry: true, p: [pkg('jar', 'jar (425 g)', { g: 425 })] }],
  ['nacho-cheese-sauce', 'Nacho cheese sauce', 160, 3, 8, 13, { a: 'Pantry', role: 'fat', pantry: true, conf: 'low', p: CAN(425) }],
  ['chipotle-in-adobo', 'Chipotle in adobo (canned)', 70, 2, 12, 2, { a: 'Pantry', role: 'fixed', pantry: true, p: CAN(198, 'small can (198 g)') }],
  ['crushed-tomatoes', 'Crushed tomatoes (canned)', 32, 1.6, 7, 0.2, { a: 'Pantry', role: 'fixed', pantry: true, p: CAN(411, '14.5 oz can') }],
  ['tomato-sauce', 'Tomato sauce', 24, 1.2, 5.3, 0.3, { a: 'Pantry', role: 'fixed', pantry: true, p: CAN(227, '8 oz can') }],
  ['tomato-paste', 'Tomato paste', 82, 4.3, 19, 0.5, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: 5, tbsp: 16 }, p: CAN(170, '6 oz can') }],
  ['tomato-juice', 'Tomato juice', 17, 0.8, 3.9, 0.1, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { cup: { ml: 240 } }, p: [pkg('bottle', 'bottle (1.36 L)', { ml: 1360 })] }],
  ['ginger-paste', 'Ginger paste', 60, 1.5, 12, 0.5, { a: 'Produce', role: 'fixed', pantry: true, conf: 'low', p: [pkg('tube', 'tube (115 g)', { g: 115, conf: 'low' })] }],
  ['apple-cider-vinegar', 'Apple cider vinegar', 21, 0, 0.9, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 }, tbsp: { ml: 15 } }, p: BOTTLE(473) }],
  ['rice-vinegar', 'Rice vinegar', 18, 0, 0.6, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 }, tbsp: { ml: 15 } }, p: BOTTLE(355) }],
  ['worcestershire', 'Worcestershire sauce', 78, 0, 20, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 } }, p: BOTTLE(296) }],
  ['hot-sauce', 'Hot sauce', 11, 0.5, 2, 0.3, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, p: BOTTLE(148) }],
  ['sriracha', 'Sriracha', 93, 1.9, 19, 0.9, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 } }, p: BOTTLE(482) }],
  ['vanilla-extract', 'Vanilla extract', 288, 0.1, 13, 0.1, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: { ml: 5 }, g: { ml: 1.1, note: 'books also weigh it in grams', conf: 'low' } }, p: BOTTLE(118) }],
  ['coconut-extract', 'Coconut extract', 200, 0, 5, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', pantry: true, conf: 'low', c: { tsp: { ml: 5 } }, p: BOTTLE(59) }],
  ['baking-powder', 'Baking powder', 53, 0, 28, 0, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: 4.6 }, p: TUB(250) }],
  ['baking-soda', 'Baking soda', 0, 0, 0, 0, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: 4.8 }, p: [pkg('box', 'box (454 g)', { g: 454 })] }],
  ['salt', 'Salt', 0, 0, 0, 0, { a: 'Pantry', role: 'fixed', pantry: true, c: { tsp: 6 }, p: TUB(737) }],
  ['cinnamon-stick', 'Cinnamon stick', 0, 0, 0, 0, { unit: 'stick', size: 1, a: 'Pantry', role: 'fixed', pantry: true, note: 'infused, not eaten', p: [pkg('jar', 'jar of ~10 sticks', { units: 10, unit: 'sticks', conf: 'low' })] }],
  ['water', 'Water', 0, 0, 0, 0, { unit: 'ml', a: 'Pantry', role: 'fixed', groceryExclude: true, c: { cup: { ml: 240 }, tbsp: { ml: 15 }, tsp: { ml: 5 } } }],
  ['reserved-chicken-broth', 'Reserved chicken broth', 5, 0.6, 0.4, 0.1, { unit: 'ml', a: 'Pantry', role: 'fixed', groceryExclude: true, note: 'from cooking the chicken in the same recipe', c: { cup: { ml: 240 } } }],
  ['unsweetened-almond-milk', 'Unsweetened almond milk', 13, 0.4, 0.3, 1.1, { unit: 'ml', a: 'Protein & dairy', role: 'fixed', p: [pkg('carton', 'half gallon (1.89 L)', { ml: 1890 })] }],
  ['unsweetened-coconut-milk', 'Unsweetened coconut milk', 19, 0, 0.8, 1.9, { unit: 'ml', a: 'Protein & dairy', role: 'fixed', brand: 'Silk', p: [pkg('carton', 'half gallon (1.89 L)', { ml: 1890 })] }],
  ['fairlife-2-milk', 'Fairlife 2% milk', 50, 5.4, 2.5, 2, { unit: 'ml', a: 'Protein & dairy', role: 'protein', brand: 'Fairlife', p: [pkg('bottle', '52 fl oz bottle (1.54 L)', { ml: 1540 })] }],
  ['tropicana-light-orange-juice', 'Tropicana Light orange juice', 21, 0.3, 4.6, 0, { unit: 'ml', a: 'Protein & dairy', role: 'carb', brand: 'Tropicana', conf: 'medium', p: [pkg('bottle', '52 fl oz bottle (1.54 L)', { ml: 1540 })] }],

  // ── Alcohol (always fixed in recipes: the scaler must never pour more) ────
  ['light-mexican-beer', 'Light Mexican beer', 90, 0.7, 3, 0, { unit: 'bottle', size: 1, a: 'Alcohol', role: 'fixed', alcohol: true, conf: 'medium', c: { bottle: { ml: 355, note: '12 oz assumed; book does not state bottle size', conf: 'low' } }, p: [pkg('bottle', '12 oz bottle', { units: 1, unit: 'bottles', ml: 355 })] }],
  ['vodka', 'Vodka (80 proof)', 231, 0, 0, 0, { unit: 'ml', a: 'Alcohol', role: 'fixed', alcohol: true, pantry: true, c: { oz: { ml: 30 } }, p: BOTTLE(750) }],
  ['tequila-blanco', 'Tequila blanco', 231, 0, 0, 0, { unit: 'ml', a: 'Alcohol', role: 'fixed', alcohol: true, pantry: true, c: { oz: { ml: 30 } }, p: BOTTLE(750) }],
  ['tequila-reposado', 'Tequila reposado', 231, 0, 0, 0, { unit: 'ml', a: 'Alcohol', role: 'fixed', alcohol: true, pantry: true, c: { oz: { ml: 30 } }, p: BOTTLE(750) }],
  ['white-rum', 'White rum', 231, 0, 0, 0, { unit: 'ml', a: 'Alcohol', role: 'fixed', alcohol: true, pantry: true, c: { oz: { ml: 30 } }, p: BOTTLE(750) }],
];

// Dry seasonings: real per-ingredient teaspoon weights (USDA), pantry staples,
// nominal macros at these doses. [slug, name, kcal/100g, p, c, f, g per tsp]
const SPICES = [
  ['garlic-powder', 'Garlic powder', 331, 17, 73, 0.7, 3.1],
  ['onion-powder', 'Onion powder', 341, 10, 79, 1, 2.4],
  ['paprika', 'Paprika', 282, 14, 54, 13, 2.3],
  ['smoked-paprika', 'Smoked paprika', 282, 14, 54, 13, 2.3],
  ['chili-powder', 'Chili powder', 282, 13, 50, 14, 2.7],
  ['cumin', 'Cumin', 375, 18, 44, 22, 2.1],
  ['cinnamon', 'Ground cinnamon', 247, 4, 81, 1.2, 2.6],
  ['black-pepper', 'Black pepper', 251, 10, 64, 3.3, 2.3],
  ['oregano', 'Dried oregano', 265, 9, 69, 4.3, 1],
  ['cayenne', 'Cayenne pepper', 318, 12, 57, 17, 1.8],
  ['tajin', 'Tajín', 200, 2, 40, 2, 3],
  ['adobo', 'Adobo seasoning', 150, 3, 30, 2, 4],
  ['sazon-seasoning', 'Sazón seasoning', 150, 3, 30, 2, 2.5],
  ['ranch-fiesta', 'Hidden Valley Ranch Fiesta seasoning', 250, 5, 50, 2, 3],
  ['taco-seasoning', 'Taco Bell seasoning', 250, 5, 50, 3, 3],
  ['mrs-dash-bagel', 'Mrs. Dash Everything But the Salt bagel seasoning', 300, 10, 40, 10, 3],
  ['mrs-dash-garlic-herbs', 'Mrs. Dash salt-free garlic & herbs', 250, 8, 55, 3, 2],
];
for (const [slug, name, k, p, c, f, tsp] of SPICES) {
  ROWS.push([slug, name, k, p, c, f, {
    a: 'Pantry', role: 'fixed', pantry: true, c: { tsp, ...(slug === 'sazon-seasoning' ? { packet: { g: 5, note: 'Goya packet ~5 g', conf: 'medium' } } : {}) },
    p: slug === 'sazon-seasoning' ? [pkg('box', 'box of 8 packets (40 g)', { g: 40 })] : SPICE,
  }]);
}

const CATALOG = ROWS.map(([slug, name, calories, protein, carbs, fat, o = {}]) => ({
  slug,
  foodId: `menu-${slug}`,
  name,
  brand: o.brand || "Spark'd Sazon menu",
  calories, protein, carbs, fat,
  servingSize: o.size || 100,
  unit: o.unit || 'g',
  aisle: o.a || 'Pantry',
  defaultRole: o.role || 'fixed',
  state: o.state || 'as-purchased',
  nutritionSource: o.brand ? 'manufacturer/retailer label or typical branded product' : 'USDA-typical',
  confidence: o.conf || 'high',
  note: o.note || o.purchaseNote || '',
  pantryStaple: Boolean(o.pantry),
  groceryExclude: Boolean(o.groceryExclude),
  alcohol: Boolean(o.alcohol),
  conversions: conv(o.c || {}),
  packages: o.p || [],
  purchase: o.purchase || null,
}));

// Book ingredient name (lowercase) -> catalog slug. Brands/descriptors that
// change the food keep their own canonical; prep words do not.
const ALIASES = {
  '2% milk': 'fairlife-2-milk', '25-calorie yellow corn tortillas': 'corn-tortilla-25',
  '93/7 lean ground beef': 'ground-beef-93', '96/4 ground beef': 'ground-beef-96',
  'adobo seasoning': 'adobo', 'agave syrup': 'agave', 'albacore tuna': 'albacore-tuna',
  'biscoff spread': 'biscoff', 'cabbage mix': 'cabbage-mix', cabbage: 'cabbage',
  'caramel protein shake': 'premier-protein-caramel', carrot: 'carrot',
  'cayenne pepper': 'cayenne', 'cereal milk protein powder': 'cereal-milk-protein-powder',
  'chipotle in adobo': 'chipotle-in-adobo', 'cinnamon sticks': 'cinnamon-stick',
  'large cinnamon stick': 'cinnamon-stick', coconut: 'coconut-shreds',
  'cooked 93/7 lean ground beef': 'cooked-ground-beef-93',
  'cooked barilla protein plus pasta': 'barilla-protein-pasta-cooked',
  'uncooked barilla protein plus pasta': 'barilla-protein-pasta-dry',
  'cooked black beans': 'black-beans', 'black beans': 'black-beans',
  'corn tortilla': 'corn-tortilla', 'corn tortillas': 'corn-tortilla',
  'mission street corn tortilla': 'corn-tortilla',
  'cotija cheese': 'cotija', 'crema hondureña': 'crema', 'salvadoran crema': 'crema',
  'dried oregano': 'oregano', oregano: 'oregano', egg: 'egg', 'whole eggs': 'egg',
  'large egg': 'egg', 'hard-boiled egg': 'egg', 'egg whites': 'egg-whites',
  'liquid egg whites': 'egg-whites', 'large egg white': 'egg-whites',
  'empanada discos': 'empanada-discos', 'fat-free cheddar cheese': 'fat-free-cheddar',
  'fat-free greek yogurt': 'nonfat-greek-yogurt', 'greek yogurt': 'nonfat-greek-yogurt',
  'nonfat greek yogurt': 'nonfat-greek-yogurt', 'nonfat plain greek yogurt': 'nonfat-greek-yogurt',
  'nonfat vanilla greek yogurt': 'vanilla-greek-yogurt', 'feta cheese': 'feta',
  'fresh ginger': 'ginger', 'fresh lime juice': 'lime-juice', 'fresh parsley': 'parsley',
  'green cabbage': 'cabbage', 'shredded green cabbage': 'cabbage',
  'green pepper': 'green-bell-pepper', 'ground cinnamon': 'cinnamon',
  'jasmine rice': 'jasmine-rice-dry', 'white rice': 'cooked-white-rice',
  'keto bun': 'keto-bun', 'lakanto brown monkfruit sweetener': 'monkfruit',
  'monk fruit sweetener': 'monkfruit', lettuce: 'romaine', 'romaine lettuce': 'romaine',
  'shredded romaine lettuce': 'romaine', 'light cheddar cheese': 'low-fat-cheddar',
  'low-fat cheddar cheese': 'low-fat-cheddar', 'light laughing cow cheese': 'laughing-cow',
  'low-fat cottage cheese': 'cottage-cheese', 'low-fat mozzarella cheese': 'low-fat-mozzarella',
  'reduced-fat mozzarella cheese': 'low-fat-mozzarella', 'low-sodium soy sauce': 'soy-sauce',
  'medium ripe plantain': 'ripe-plantain', 'ripe plantain': 'ripe-plantain',
  'sweet plantain': 'ripe-plantain', 'minced garlic': 'garlic',
  'mini red pepper': 'mini-pepper', 'mini yellow pepper': 'mini-pepper',
  'mrs. dash everything but the salt bagel seasoning': 'mrs-dash-bagel',
  'mrs. dash salt-free garlic & herbs seasoning': 'mrs-dash-garlic-herbs',
  mustard: 'yellow-mustard', 'parmesan cheese': 'parmesan', pb2: 'pb2',
  'quest chips': 'quest-chips', 'ranch fiesta dip mix': 'ranch-fiesta',
  'ranch fiesta seasoning': 'ranch-fiesta', 'raw 93/7 lean ground turkey': 'ground-turkey-93',
  'raw honey': 'honey', 'raw pork chop': 'pork-chop',
  'reduced-fat american cheese': 'american-cheese', 'salvadoran queso seco': 'queso-seco',
  'sazon seasoning': 'sazon-seasoning', 'sazón seasoning': 'sazon-seasoning',
  'sirloin steak': 'sirloin', 'skinless salmon fillet': 'salmon', splenda: 'zero-cal-sweetener',
  sweetener: 'zero-cal-sweetener',
  'sugar free salted caramel sauce': 'sugar-free-caramel-sauce',
  'sweet italian turkey sausage': 'turkey-sausage', 'sweet teriyaki sauce': 'teriyaki-sauce',
  'taco bell seasoning': 'taco-seasoning', 'tajín': 'tajin',
  'tropicana light orange juice': 'tropicana-light-orange-juice',
  'turkey breast': 'turkey-breast-deli', 'unsweetened cocoa powder': 'unsweetened-cocoa',
  'unsweetened coconut shreds': 'coconut-shreds', 'vanilla protein shake': 'core-power-vanilla',
  'worcestershire sauce': 'worcestershire', 'xtreme wellness wrap': 'xtreme-wellness-wrap',
  'yellow onion': 'onion', 'zero sugar whipped topping': 'zero-sugar-whipped-topping',
  'jalapeño': 'jalapeno', 'roma tomato': 'roma-tomato',
};
const bySlug = new Map(CATALOG.map((c) => [c.slug, c]));
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function canonicalFor(bookName) {
  const key = String(bookName).trim().toLowerCase();
  return bySlug.get(ALIASES[key]) || bySlug.get(slugify(key)) || null;
}

module.exports = { CATALOG, ALIASES, canonicalFor, bySlug };
