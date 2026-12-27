import { BOOKENDS } from './bookends';
import { DOMINIC } from './dominic';
import { EVERYDAY } from './everyday';
import { GARAGE } from './garage';
import { HANNE } from './hanne';
import { INES } from './ines';
import { JUNIOR } from './junior';
import { KID } from './kid';
import { LADDER } from './ladder';
import { KEPT } from './kept';
import { LOW } from './low';
import { MATE } from './mate';
import { OWNER } from './owner';
import { RIVAL } from './rival';
import { SEASON } from './season';
import { SECOND } from './second';
import { SPRINT } from './sprint';
import type { CareerEvent } from './types';
import { WALT } from './walt';

/** Every conversation in the game. The order only breaks ties. */
export const SCENES: readonly CareerEvent[] = [
  ...LADDER, ...BOOKENDS, ...KEPT, ...INES, ...WALT, ...KID, ...RIVAL, ...MATE,
  ...HANNE, ...DOMINIC, ...GARAGE, ...JUNIOR, ...OWNER, ...SPRINT, ...SECOND, ...LOW, ...SEASON, ...EVERYDAY,
];
