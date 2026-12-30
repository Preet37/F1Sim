import { BOOKENDS } from './bookends';
import { CLICKS } from './clicks';
import { DOMINIC } from './dominic';
import { EVERYDAY } from './everyday';
import { FILM, FILM_AFTER, FILM_LAST } from './film';
import { GARAGE } from './garage';
import { HANNE } from './hanne';
import { INES } from './ines';
import { JET } from './jet';
import { JUNIOR } from './junior';
import { KID } from './kid';
import { LADDER } from './ladder';
import { KEPT } from './kept';
import { LETTERS } from './letters';
import { LOW } from './low';
import { MATE } from './mate';
import { NIGHT } from './night';
import { ORIGIN_BACK, ORIGIN_DAYS, ORIGIN_DOUBTS, ORIGIN_YEAR } from './origins';
import { OWNER } from './owner';
import { RIVAL } from './rival';
import { SEASON } from './season';
import { SECOND } from './second';
import { SPRINT } from './sprint';
import type { CareerEvent } from './types';
import { TALKBACK } from './talkback';
import { WALT } from './walt';

/** Every conversation in the game. The order only breaks ties. */
export const SCENES: readonly CareerEvent[] = [
  ...FILM_LAST, ...ORIGIN_DAYS, ...LADDER, ...ORIGIN_DOUBTS, ...FILM, ...ORIGIN_YEAR, ...BOOKENDS, ...KEPT, ...INES, ...WALT, ...KID, ...RIVAL, ...MATE,
  ...HANNE, ...DOMINIC, ...GARAGE, ...JUNIOR, ...OWNER, ...SPRINT, ...SECOND, ...LOW, ...SEASON, ...ORIGIN_BACK, ...FILM_AFTER, ...TALKBACK, ...EVERYDAY, ...JET, ...NIGHT, ...CLICKS, ...LETTERS,
];
