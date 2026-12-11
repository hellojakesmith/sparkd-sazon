'use strict';
/**
 * Built-in book photos, served as static CDN files from the frontend
 * (public/menu-photos/<externalId>.webp) instead of through the Express
 * function + GridFS on every card. They are already card-sized WebP
 * (<=800px wide, ~56 KB median). Tostones Rellenos is deliberately absent:
 * its book photo carries a visible watermark. A coach upload always
 * overrides the static file (see photoUrlFor in sazonService).
 * Keep in sync with recipes.json imageFile — sazonPhotos.test.js checks it.
 */
const STATIC_MENU_PHOTOS = new Set([
  'pgs-6-lemon-blueberry-crepes',
  'pgs-7-meat-lovers-omelette-with-feta-tomato',
  'pgs-8-turkey-and-egg-pesto-flatbread',
  'pgs-9-breakfast-zucchini-chocolate-cake',
  'pgs-10-turkey-hash-breakfast-bowl',
  'pgs-11-biscoff-protein-french-toast',
  'pgs-12-cottage-cheese-pancakes',
  'pgs-13-banana-bread-baked-oats',
  'pgs-14-tropical-coconut-smoothie-bowl',
  'pgs-15-feta-and-veggie-egg-bites',
  'pgs-17-egg-salad-chips-dip',
  'pgs-18-juicy-chicken-breast-with-put-that-sh-t-on-everything-sauce',
  'pgs-19-chicken-lettuce-wraps',
  'pgs-20-honey-garlic-salmon-bite-bowl-with-cucumber',
  'pgs-21-no-oil-chilaquiles',
  'pgs-22-bbq-chicken-sliders-with-cabbage-slaw',
  'pgs-23-chicken-club-sandwich',
  'pgs-24-beef-crunchwrap',
  'pgs-25-one-pan-chicken-fried-rice',
  'pgs-26-chicken-turkey-pepperoni-2-ingredient-pizza',
  'pgs-27-chicken-burrito-bowl-with-high-protein-guac',
  'pgs-28-tuna-salad-stuffed-peppers',
  'pgs-29-egg-roll-in-a-bowl',
  'pgs-30-orange-chicken',
  'pgs-31-elote-loco-chicken-pasta',
  'pgs-32-steak-kabobs',
  'pgs-33-loaded-chili-fries',
  'pgs-34-bolognese-pasta-bake',
  'pgs-35-shrimp-tacos-with-avocado-crema',
  'pgs-36-stuffed-cabbage-rolls-with-ground-beef',
  'pgs-38-michelada',
  'pgs-39-cucumber-martini',
  'pgs-40-spicy-margarita',
  'pgs-41-mojito',
  'pgs-42-ranch-water',
  'scs-7-mini-baleadas',
  'scs-9-huevos-rancheros',
  'scs-11-desayuno-tipico',
  'scs-13-platano-relleno-con-huevos',
  'scs-15-huevos-con-salchicha',
  'scs-18-ground-beef-tajadas',
  'scs-20-sopa-de-albondigas',
  'scs-22-chicken-birria-tacos',
  'scs-24-chicken-taquitos',
  'scs-26-enchiladas-catrachas',
  'scs-30-gordita-with-homemade-whole-grain-tortillas',
  'scs-32-beefy-bean-tostadas',
  'scs-34-yuca-y-chuleta-frita',
  'scs-36-crispy-smashed-tacos',
  'scs-38-ground-beef-empanadas',
  'scs-41-protein-tres-leches-cake',
  'scs-43-arroz-con-leche',
  'scs-45-pan-dulce',
  'scs-47-air-fried-churros',
  'scs-49-protein-pilones',
]);

module.exports = { STATIC_MENU_PHOTOS };
