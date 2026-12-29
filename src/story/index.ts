import { scenesOf, type Chapter } from './types';
import { ONE } from './script/one';
import { TWO } from './script/two';
import { THREE } from './script/three';
import { FOUR } from './script/four';
import { FIVE } from './script/five';
import { SIX } from './script/six';
import { SEVEN } from './script/seven';
import { EIGHT } from './script/eight';
import { NINE } from './script/nine';
import { TEN } from './script/ten';
import { ELEVEN } from './script/eleven';
import { TWELVE } from './script/twelve';
import { THIRTEEN } from './script/thirteen';
import { FOURTEEN } from './script/fourteen';
import { FIFTEEN } from './script/fifteen';
import { SIXTEEN } from './script/sixteen';

/** Nineteen Letters. Two seasons of eight chapters, in the order they are played. */
export const STORY_TITLE = 'Nineteen Letters';
export const CHAPTERS: readonly Chapter[] = [
  ONE, TWO, THREE, FOUR, FIVE, SIX, SEVEN, EIGHT,
  NINE, TEN, ELEVEN, TWELVE, THIRTEEN, FOURTEEN, FIFTEEN, SIXTEEN,
];

/** The chapter the second season starts with, counted from nought. */
export const SEASON_TWO = 8;
/** The two parts of the list, and what each is about. */
export const PARTS = [
  { title: 'Part One. Eighth is alive', from: 0 },
  { title: 'Part Two. One pound', from: SEASON_TWO },
] as const;

const later = new Set(CHAPTERS.slice(SEASON_TWO).flatMap((c) => scenesOf(c).map((s) => s.id)));
/** Whether a scene is in the second season, by its name. */
export const inSeasonTwo = (scene: string): boolean => later.has(scene);

/** The player's car in the story, and whose seat it is. */
export const STORY_CAR = { teamId: 'kestrel', seatOf: 'OSH', number: 19 } as const;

/** Points behind eighth place in the teams' championship after the first chapter. */
export const GAP_AT_START = 11;
