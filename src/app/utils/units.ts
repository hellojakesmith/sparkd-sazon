/**
 * Unit conversion utilities.
 *
 * The data model always stores values in metric (cm, kg).
 * These helpers convert for display and user input only.
 */

export type UnitSystem = 'metric' | 'imperial';

// ── Weight ────────────────────────────────────────────────────────────────────

export const kgToLbs  = (kg:  number): number => Math.round(kg  * 2.20462 * 10) / 10;
export const lbsToKg  = (lbs: number): number => Math.round((lbs / 2.20462) * 10) / 10;

// ── Height ────────────────────────────────────────────────────────────────────

export interface FtIn { ft: number; inches: number }

export const cmToFtIn = (cm: number): FtIn => {
  const totalInches = cm / 2.54;
  const ft          = Math.floor(totalInches / 12);
  const inches      = Math.round(totalInches % 12);
  // Handle rounding edge-case where inches rounds up to 12
  if (inches === 12) return { ft: ft + 1, inches: 0 };
  return { ft, inches };
};

export const ftInToCm = (ft: number, inches: number): number =>
  Math.round((ft * 12 + inches) * 2.54);

// ── Display formatters ────────────────────────────────────────────────────────

export const formatWeight = (kg: number, units: UnitSystem): string =>
  units === 'imperial'
    ? `${kgToLbs(kg)} lbs`
    : `${Math.round(kg)} kg`;

export const formatHeight = (cm: number, units: UnitSystem): string => {
  if (units === 'imperial') {
    const { ft, inches } = cmToFtIn(cm);
    return `${ft}'${inches}"`;
  }
  return `${Math.round(cm)} cm`;
};
