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
  HAL: [106.49, 101.30, 97.84, 95.62, 95.01],
  MBE: [107.88, 102.01, 98.17, 96.30, 95.70],
  LIN: [108.52, 102.19, 98.28, 96.54, 96.08],
  OKO: [107.87, 102.08, 98.63, 96.41, 95.83],
  VAS: [109.75, 102.58, 99.10, 96.92, 96.29],
  WHI: [108.43, 102.78, 99.17, 97.08, 96.38],
  FER: [109.14, 103.00, 99.49, 97.07, 96.42],
  TAN: [109.73, 103.66, 99.71, 97.38, 96.78],
  DUB: [110.44, 104.45, 100.80, 98.55, 97.62],
  MAR: [111.69, 105.05, 101.04, 98.75, 97.88],
  LAR: [111.43, 105.22, 101.11, 98.87, 98.20],
  NOV: [111.18, 105.06, 101.17, 99.11, 98.36],
  MCA: [111.92, 105.57, 101.82, 99.58, 98.80],
  ALK: [111.41, 105.65, 101.85, 99.60, 98.72],
  SAN: [112.24, 106.65, 102.89, 100.63, 99.79],
  HOF: [112.72, 107.22, 103.09, 100.80, 100.01],
  MOR: [113.21, 108.11, 104.50, 102.17, 101.75],
  NAK: [113.67, 108.37, 104.61, 102.33, 101.60],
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
