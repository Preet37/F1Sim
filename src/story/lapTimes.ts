import { aiLevelOf, type AIDifficultyId } from '../ai/AIVehicleController';

/**
 * The times to beat in the qualifying chapter.
 *
 * Nobody made these up. Every car drove its flying laps in the race engine, at
 * this circuit, on new soft tyres and with the player's fuel, at five levels of
 * the difficulty setting. Doing that while the player waits takes too long, so
 * the results are kept here. `npm run probe:storymoments -- laps` drives them
 * again and prints this table; the probe says when it has gone stale.
 */
/** The evening they were driven on. The player gets the same one: a warm track is worth a second. */
export const LAP_SEED = 31;

export const AI_LEVELS_FOR_TIMES = [0, 25, 50, 75, 100] as const;
export type LapTable = Record<string, [number, number, number, number, number]>;

export const LAPS: LapTable = {
  HAL: [107.08, 102.38, 99.29, 97.18, 96.47],
  OKO: [107.80, 103.06, 99.77, 97.62, 97.01],
  LIN: [108.01, 103.18, 100.12, 98.07, 97.70],
  MBE: [108.34, 103.32, 100.20, 98.30, 97.88],
  FER: [108.98, 103.72, 100.42, 98.56, 97.90],
  TAN: [109.28, 104.24, 100.88, 98.78, 98.13],
  WHI: [108.78, 104.10, 100.99, 98.76, 97.94],
  VAS: [109.19, 104.08, 101.03, 99.29, 98.27],
  DUB: [110.48, 105.43, 102.32, 100.17, 99.18],
  NOV: [110.87, 105.90, 102.58, 100.28, 99.45],
  MAR: [111.14, 106.09, 102.68, 100.71, 99.77],
  LAR: [111.24, 106.38, 102.96, 101.14, 100.49],
  MCA: [111.55, 106.69, 103.27, 101.16, 100.37],
  ALK: [111.43, 106.88, 103.54, 101.65, 100.84],
  SAN: [112.38, 107.90, 104.43, 102.39, 101.63],
  HOF: [112.69, 108.06, 104.66, 102.48, 101.67],
  NAK: [113.73, 109.38, 105.53, 103.38, 102.67],
  MOR: [113.43, 109.43, 106.07, 103.87, 103.27],
};

/** Seconds, for the driver with this code. */
export function lapToBeat(code: string, difficulty: AIDifficultyId): number {
  const t = LAPS[code];
  // Somebody new: at the back, and not in the way.
  if (!t) return lapToBeat('MOR', difficulty) + 0.4;
  const at = (Math.min(100, Math.max(0, aiLevelOf(difficulty))) / 100) * (t.length - 1);
  const i = Math.min(t.length - 2, Math.floor(at));
  return t[i] + (t[i + 1] - t[i]) * (at - i);
}
