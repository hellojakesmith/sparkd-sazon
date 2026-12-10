/**
 * Daily calories derived from macro grams.
 *
 * Atwater factors: 4 kcal/g protein, 4 kcal/g carbs, 9 kcal/g fat.
 * This is the single source of truth — any UI that lets the user edit
 * macros must display calories from this function, never a separate input.
 */
export function caloriesFromMacros(protein: number, carbs: number, fat: number): number {
  const p = Math.max(0, Number(protein) || 0);
  const c = Math.max(0, Number(carbs) || 0);
  const f = Math.max(0, Number(fat) || 0);
  return Math.round(p * 4 + c * 4 + f * 9);
}
