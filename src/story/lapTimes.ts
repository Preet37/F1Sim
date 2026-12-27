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
  HAL: [107.17, 102.29, 99.58, 97.07, 96.60],
  OKO: [107.82, 102.87, 99.65, 97.70, 97.07],
  LIN: [107.88, 103.12, 100.00, 97.78, 97.53],
  MBE: [108.07, 103.07, 100.00, 98.23, 97.79],
  FER: [108.77, 103.66, 100.38, 98.17, 97.62],
  TAN: [109.35, 104.17, 100.79, 98.62, 97.98],
  WHI: [108.64, 104.01, 100.87, 98.80, 97.78],
  VAS: [108.94, 104.01, 100.92, 98.77, 97.98],
  DUB: [110.43, 105.34, 102.19, 100.12, 99.04],
  NOV: [110.67, 105.90, 102.23, 100.16, 99.40],
  MAR: [111.03, 106.07, 102.68, 100.61, 99.72],
  LAR: [111.10, 106.26, 102.93, 101.03, 100.43],
  MCA: [111.23, 106.61, 103.20, 101.16, 100.29],
  ALK: [111.35, 106.82, 103.50, 101.58, 100.71],
  SAN: [112.47, 107.82, 104.38, 102.37, 101.54],
  HOF: [112.67, 108.03, 104.54, 102.56, 101.69],
  NAK: [113.70, 109.31, 105.55, 103.38, 102.65],
  MOR: [113.34, 109.43, 106.04, 103.85, 103.05],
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
