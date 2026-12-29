import { GAP_AT_START, SEASON_TWO } from './index';
import type { StorySave } from './contracts';

/**
 * The sum on Ruth's kitchen table: Kestrel against Lumen, the team in eighth.
 *
 * Kestrel's points come from how the player drives, and from Ivan while he is
 * racing. The other team is not simulated. It scores what a team down there
 * scores, written here, so the last chapter's target can be explained.
 */

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export const pointsFor = (place: number | null): number =>
  place === null ? 0 : POINTS[place - 1] ?? 0;

/** What the team in eighth scores in each chapter. The first one is before the sum starts. */
export const RIVAL_POINTS = [0, 1, 2, 4, 6, 2, 1, 2] as const;

/** Races Ivan drives for Kestrel. He crashes in the fourth, and one car goes on until the season ends. */
export const IVAN_RACES = 4;

/** Whether a chapter, counted from one, is in the second season, when only a win counts. */
export const secondSeason = (chapter: number): boolean => chapter > SEASON_TWO;

/**
 * Chapter seven is a qualifying lap, and there is a race after it that nobody
 * sees. On average the car ends a little behind where it started.
 */
export const racePlaceFrom = (gridPlace: number): number => Math.min(20, gridPlace + 1);

/** The places the last scene has words for. */
export const NEED_PLACES = [8, 6, 5, 4] as const;
export type NeedPlace = (typeof NEED_PLACES)[number];

/** Behind eighth place after this many chapters, with this many points scored since the first. */
export function gapAfter(chapters: number, points: number): number {
  let rival = 0;
  for (let i = 1; i < Math.min(chapters, SEASON_TWO); i++) rival += RIVAL_POINTS[i];
  return GAP_AT_START + rival - points;
}

/**
 * The place that beats the other team in the last race: the lowest of the four
 * that covers the gap. A season that went badly still leaves fourth, because a
 * last race that cannot be won is not a last race.
 */
export function needPlace(gap: number): NeedPlace {
  const must = gap + RIVAL_POINTS[7] + 1;
  for (const place of NEED_PLACES) if (pointsFor(place) >= must) return place;
  return 4;
}

export const needOf = (save: StorySave): NeedPlace => needPlace(save.gap);

/** What the last race asks for is settled before its chapter begins, so that the scene in front of it knows. */
export function settleNeed(save: StorySave): void {
  save.flags = save.flags.filter((f) => !NEED_PLACES.some((p) => f === 'need-' + p));
  save.flags.push('need-' + needOf(save));
}

/** What is known at the start of a chapter, for the people who talk about it in the scene: who is in eighth, and whether a race was won in the first season. */
export function settleTable(save: StorySave): void {
  save.flags = save.flags.filter((f) => f !== 'eighth-now' && f !== 'won-one');
  // Chapter seven is a lap, and pole is not a win.
  if (save.chapter >= SEASON_TWO && save.places.slice(0, SEASON_TWO).some((p, i) => p === 1 && i !== 6)) save.flags.push('won-one');
  if (save.gap < 0) save.flags.push('eighth-now');
}

export const ORDINALS: Record<NeedPlace, string> = { 4: '4th', 5: '5th', 6: '6th', 8: '8th' };
