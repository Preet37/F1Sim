import type { Chapter } from './types';
import { ONE } from './script/one';
import { TWO } from './script/two';
import { THREE } from './script/three';
import { FOUR } from './script/four';
import { FIVE } from './script/five';
import { SIX } from './script/six';
import { SEVEN } from './script/seven';
import { EIGHT } from './script/eight';

/** Nineteen Letters. Eight chapters, in the order they are played. */
export const STORY_TITLE = 'Nineteen Letters';
export const CHAPTERS: readonly Chapter[] = [ONE, TWO, THREE, FOUR, FIVE, SIX, SEVEN, EIGHT];

/** The player's car in the story, and whose seat it is. */
export const STORY_CAR = { teamId: 'kestrel', seatOf: 'OSH', number: 19 } as const;

/** Points behind eighth place in the teams' championship after the first chapter. */
export const GAP_AT_START = 11;
