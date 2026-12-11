# Portion math

One bounded-least-squares core (`backend/src/services/sazon/engine.js`,
`solvePortions`) portions a single recipe, a whole day, and a grocery plan,
so surfaces cannot drift. Variables are one factor per present
protein/carb/fat tag per recipe, bounded 0.25x-3x Diana's base amounts,
cross-macro contributions included. At most three factors enumerate every
bound state; larger joint problems run a primal active-set method that can
release a bound again. (The pre-2026-12-11 clamp-all-violators pass could
pin a factor at 3x that the true optimum leaves free.)

## Rules

- **Missing tags are one-sided.** Every macro row stays, but a macro no tag
  can supply — and calories when any tag is missing — only penalises
  overshoot. A chicken-only lunch is never inflated chasing carbs it cannot
  contain; fit and caution report the gap.
- **Days solve jointly.** Any select, swap, remove, off-menu log/edit/delete
  (slotted, unassigned, or plain logger with only a timestamp), or setup
  change re-solves every flexible selected recipe at once against the
  selected pool: targets minus logged/unassigned food, split by meal weight
  over recipe + empty slots, empty slots keeping their reserve. No
  eating-order walk, no last snack absorbing the residual, no dependence on
  pick order. A drink's fixed pour and a vanished/broken recipe's snapshot
  are constants the meals compensate around. Setup changes reflow today and
  future plans; past days keep their setup snapshot.
- **Planner portions compensate across kinds.** The pool is kind budgets x
  portions, so a fully covered plan's average day approaches the targets and
  a partial plan is never inflated to cover meals not picked. The catalog
  keeps typical portions. A meal-count change re-derives portion counts
  (14 snacks do not survive dropping to one a day); a targets-only change
  keeps explicit counts.
- **Practical quantities.** Eggs, tortillas, discos, buns and wedges are
  whole; slices, cans, wraps, bags and sausages land on halves; then the
  continuous ingredients are re-solved around the rounded counts. Grams/ml
  round to 5 at >=100, 1 at >=10, 0.1 below. Macros are recomputed from the
  final amounts.
- **Fixed ingredients.** Produce/toppings stay as written and an alcohol
  pour never moves. Fixed liquids scale at portion^0.75 and
  seasonings/sweeteners/sauces at portion^0.5, so a small portion does not
  keep 120 ml of water or 35 g of sweetener.
- **Alcohol is never faked.** Drink calories count and come out of the
  meals, but ethanol carries no protein/carbs/fat, so two drinks usually
  cannot land every macro in tolerance. Cautions and planner warnings say so.

## API fields

- `scaling`: `scaled` (all three tags), `partial` (some macro has no
  ingredient to scale), or `fixed` (served as written, e.g. a drink).
- `budgetKind`: `slot` (this day's real reserve) or `typical` (a normal
  meal of this kind: browsing with no open slot, coach preview, planner).
- `fit`: score blends average and worst macro error; the label is capped by
  the worst macro, named in `fit.worstMacro`. `caution` covers under-shoot
  as well as over-shoot, and never promises a rebalance on the last open
  slot. `isBestFit` is set only by a list (menu, planner catalog by kind),
  exactly one per list/kind and never for a poor fit.
- `unquantified: [{text, countedInMacros: false}]` alongside
  `unquantifiedIngredients`; a quantified book line already weighed in the
  ingredient list is dropped as a duplicate.
- Menu eligibility follows the resolved slot (chosen or next open), and
  `unavailable` recipes are passed through menu, recipe detail, Plan My Day
  and planner (`catalogUnavailable`).
- Day selections snapshot ingredients, instructions, macros, description,
  times, alcohol, scaling, serving definition, unquantified lines, nominal
  budget, fit and caution. Plan My Day items are rebuilt from the final
  applied day.
- Planner returns `averageDailyMacros`, `averageDailyDeltas`, and
  `warnings` (`coverage_under`, `coverage_over`, `alcohol`, `unavailable`,
  `average_off_target`); selected recipes carry `compensated: true`.

## Measured (2026-12-11 audit, same scenarios and tolerance)

Tolerance: calories ±max(75, 5%), protein/carbs ±10 g, fat ±5 g, all at once.

| Scenario | Before | After |
| --- | --- | --- |
| Plan My Day fallback | 97.5% | 100% |
| Guided manual (top-5 fit) | 98.3% | 100% |
| Random manual | 61.4% | 94.5% |
| Alcohol in every snack | 2.4% | 41.3% (ethanol has no macros) |
| Planner 7-day average | 14.2%, median -137 kcal | 98.9%, median -7 kcal |
| Off-menu breakfast (Atwater-fixed) | 56.3% | 86.3% |

Random days that still miss are mostly menus with no ingredient for a macro
at several meals; the cautions name the short macro at pick time.

## Off-menu meals and automatic suggestions

Logging off-menu food (any logger path) immediately re-solves every chosen
recipe jointly: a carb-heavy lunch out drops a chosen dinner's carbs while
preserving its protein as far as the recipe allows. If remaining slots are
empty and the day has any actuals (logged food or a chosen meal), each empty
slot in the day response carries `slot.suggestions` — the top 3 real
published, non-alcohol Diana recipes for that slot, portioned to its actual
remaining reserve and ranked by how well they close the gap:

    slot.suggestions: [{recipeId, name, photoUrl, macros, fit, caution,
                        why, budget, budgetKind: 'slot', scaling}]

Filled slots and a completely blank day carry `suggestions: []` (a blank day
is left alone until Plan My Day). Dishes already on the day are excluded and
no two open slots lead with the same dish. Selecting a suggestion is the
normal select call, which re-solves the whole day jointly.
