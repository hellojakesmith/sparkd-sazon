# Spark'd Sazon real menu

Diana's two books, structured: **56 recipes** (Protein Girl Summer 35, Strong con Sazón 21) — breakfast 15, lunch/dinner 31, snacks 10. **55 published, 1 draft** (Protein Pilones: serving unconfirmed), **55 book photos** (Tostones Rellenos withheld: visible Shutterstock watermark in the book). Five Shreddy Summer Sips publish with an alcohol tag and every ingredient fixed, so scaling never increases a pour.

## Architecture

- `GetSparkdFood` (`menu-*`): canonical food + nutrition basis (USDA-typical generics, label values for checked branded items; total carbs, not net).
- `IngredientCatalog` (177 rows, 171 used by structured recipes): aisle, raw/cooked/dry state, default macro role, per-ingredient culinary conversions (cup/tbsp/slice/egg/tortilla/scoop/can/onion, edible notes, source, confidence — no universal cup weight), retail packages (type, brand/generic, net weight, units per package, serving, default/alternatives, verified source URL + date or clearly typical-US, confidence), pantry staple, and purchase form with cooked yield (cooked chicken 0.75, browned beef 0.72, cooked rice 2.8x dry, pasta 2.2x dry).
- Recipe ingredient: original text, canonical food, quantity/unit as written, normalized amount for one serving, whole-recipe amount, prep, optional/substitution, protein/carb/fat/fixed role with scale bounds, purchase food when different.
- Recipe: servings made, serving definition, printed macros preserved separately, computed macros from ingredients (the only macros scaling uses), book/page/section, image, tags/alcohol, review flags, every source line including unquantified ones.
- Groceries aggregate on the purchase ingredient, convert cooked to raw/dry where a yield is known, show exact need plus packages rounded up, package size and leftover; pantry staples say check the pantry; no known package = exact g/kg/ml/L flagged grams-only.

Package coverage: **97%** of shoppable used ingredients. Grams-only: Salvadoran queso seco, Crema (Hondureña / Salvadoran), Fresh ginger, Lemon zest, Sugar-free salted caramel sauce. Verified 2026-12-10 against manufacturer/retailer listings: Mission 25-calorie tortillas (30 ct), Barilla Protein+ (14.5 oz), Goya discos (14 oz/10), Xtreme Wellness (8), keto buns (8), whole wheat loaf (20 oz, ~22 x 26 g slices), Quest bag, Premier Protein bottle. Everything else is labelled typical-US with confidence; meats shop by the pound, produce by the piece where a piece weight is defensible.

## Decisions Diana should review

- Unquantified/range/optional lines and doses with no defensible conversion (stevia squirts, dashes) stay as written, excluded from macro math and groceries — no nominal dose invented. Cooking spray and to-taste spices are therefore not in macros.
- Mini Baleadas normalized 3/8 of the tortilla batch + per-serving toppings. Huevos Rancheros rice/beans structured as cooked. BBQ sliders structured from the ingredient list (2 keto buns) despite the "4 sliders" badge. Juicy Chicken includes the full sauce list (retained amount unstated). Keto/fiber products use total carbs, so printed carbs can differ.
- Photos look like stock/Canva photography in places; confirm usage rights before launch. Sopa de Albóndigas photo includes a soda can; Protein Pilones photo is low-res; 9 Protein Girl Summer heroes are wide banner crops.
- Prep/cook times are printed in neither book and stay unset.

## Printed vs computed kcal (>15% flagged in-app for Diana)

| Recipe | Printed | Computed | Variance |
|---|---:|---:|---:|
| Biscoff Protein French Toast (pgs-11-biscoff-protein-french-toast) | 330 | 486 | +47.3% |
| Juicy Chicken Breast with "Put That Sh*t On Everything" Sauce (pgs-18-juicy-chicken-breast-with-put-that-sh-t-on-everything-sauce) | 208 | 310 | +49% |
| Honey Garlic Salmon Bite Bowl with Cucumber (pgs-20-honey-garlic-salmon-bite-bowl-with-cucumber) | 495 | 575 | +16.2% |
| Chicken Club Sandwich (pgs-23-chicken-club-sandwich) | 538 | 679 | +26.2% |
| Chicken Burrito Bowl With High Protein Guac (pgs-27-chicken-burrito-bowl-with-high-protein-guac) | 460 | 556 | +20.9% |
| Steak Kabobs (pgs-32-steak-kabobs) | 452 | 329 | -27.2% |
| Cucumber Martini (pgs-39-cucumber-martini) | 100 | 155 | +55% |
| Spicy Margarita (pgs-40-spicy-margarita) | 120 | 155 | +29.2% |
| Mojito (pgs-41-mojito) | 100 | 121 | +21% |
| Ranch Water (pgs-42-ranch-water) | 100 | 146 | +46% |
| Mini Baleadas (scs-7-mini-baleadas) | 358 | 638 | +78.2% |
| Huevos Rancheros (scs-9-huevos-rancheros) | 480 | 561 | +16.9% |
| Platano Relleno con Huevos (scs-13-platano-relleno-con-huevos) | 406 | 488 | +20.2% |
| Huevos con Salchicha (scs-15-huevos-con-salchicha) | 562 | 691 | +23% |
| Chicken Birria Tacos (scs-22-chicken-birria-tacos) | 402 | 537 | +33.6% |
| Chicken Taquitos (scs-24-chicken-taquitos) | 402 | 541 | +34.6% |
| Ground Beef Empanadas (scs-38-ground-beef-empanadas) | 505 | 753 | +49.1% |
| Protein Pilones (scs-49-protein-pilones) | 125 | 436 | +248.8% |

18 of 56 exceed 15% (Pilones is the unconfirmed-serving draft; the four spirit cocktails print ~100 kcal for a 2 oz pour). Suspect copied printed macros (2-Ingredient Pizza p.26, Loaded Chili Fries p.33) are flagged on the recipes; their ingredients are clear, so they publish on computed macros.

## Adding a menu item later

Coach panel food search and MCP `search_ingredients` show catalog, role, conversions and package; `validate_ingredient_completeness` (and MCP recipe validation warnings) name anything grams-only before publishing; `upsert_ingredient_catalog` / `PUT /sazon/coach/ingredients/:foodId` create or update metadata coach-only. Grams-only is publishable and honest.

## Seed

```bash
MENU_COACH_EMAIL=diana@example.com npm run seed:menu          # insert-only, idempotent
npm run seed:menu -- --refresh                                # re-apply repo data
```

Keyed by `externalId` (book+page slug); Diana's edits survive a default rerun; photos upload to GridFS from `backend/assets/menu` only when missing. No source PDFs in the repo. The dev seed's demo recipes are opt-in (`--demo-recipes`) so they never mix with the real menu.
