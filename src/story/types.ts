/**
 * The story mode: scenes you watch and answer, and moments you drive.
 *
 * Everything the story says is data in `script/`. The scene player, the race
 * director and the voice tool all read it from there, so a line is written once.
 */

import type { Papers } from './people/papers';

/** Everybody who speaks. `you` is the player's driver, whose voice is chosen in Settings. */
export type CastId = 'you' | 'owen' | 'ruth' | 'ivan' | 'rory' | 'walt' | 'hanne' | 'dominic';

/** Where a scene is played. */
export type SetId = 'garage' | 'office' | 'paddock' | 'medical' | 'shed' | 'podium' | 'conference' | 'van' | 'stop' | 'carpark';
export type Light = 'day' | 'grey' | 'dusk' | 'night';

/** How a line is said, and what the face and the hands do with it. */
export type Mood =
  | 'plain' | 'dry' | 'warm' | 'amused' | 'laugh' | 'proud' | 'worried' | 'sad' | 'tired' | 'hard' | 'quiet' | 'urgent' | 'shout';

/**
 * What the camera shows. The player's driver has no face in this game, so a
 * scene is mostly seen from where the driver stands: people talk to you.
 *
 *   wide   the whole place                two     two people, from the side
 *   medium the speaker's face and hands
 *   close  the speaker's face             over    past your helmet, at the speaker
 *   you    your helmet, listening         insert  a thing: the letter, a card, a tin
 *   react  somebody who is not speaking (`on`)
 */
export type Shot = 'wide' | 'two' | 'medium' | 'close' | 'over' | 'you' | 'insert' | 'react';
/** `post` is a letter as well: the one that comes for you at the end. */
export type Prop = 'trace' | 'letter' | 'post' | 'card' | 'tin' | 'mug' | 'phone' | 'trophy' | 'cup' | 'bottle' | 'box' | 'pen' | 'camera' | 'key'
  /** Jet's: her book shut, the same book open at page one, a fan's hat, his letter in front of its envelope. */
  | 'book' | 'page' | 'hat' | 'lady'
  /** What she steers with. Hers alone, and only in the van. */
  | 'wheel';

/**
 * Something remembered: an answer, or how a race went.
 *
 * Five kinds are never written in the script. The race director sets
 * `passed-<CODE>` while the player is ahead of a car it started behind,
 * `lost-<CODE>` while a car that started behind the player is not behind any
 * more, the goal's flags before the `flag` cue is read, and `need-<place>` for
 * the place the last race asks for. `eighth-now` is set while the team is
 * ahead of Lumen at the start of a chapter.
 */
export type Flag = string;

/** Said, shown or offered only when this is so. Every part has to be true. */
export interface Only {
  /** Flags that are set. */
  has?: Flag | Flag[];
  /** Flags that are not. */
  not?: Flag | Flag[];
}

type Gesture = 'point' | 'lookaway' | 'wave' | 'steer' | 'reset' | 'pat';

export interface Line {
  who: CastId;
  /** What comes before it, in a brisk scene. Shown smaller, so that the question stands out. */
  lead?: string;
  text: string;
  /** Over the loudspeakers, from somebody who is not in the picture. This is what they are called. */
  off?: string;
  /** What the player once said, in writing, when a question is about it. */
  quote?: string;
  aloud?: Aloud;
  mood?: Mood;
  /** Starts with the words. A silent movement between lines uses an Act. */
  gesture?: Gesture;
  shot?: Shot;
  /** Who `react` looks at, or who is spoken to when it is not the driver. */
  on?: CastId;
  prop?: Prop;
  /** Two short presses on a radio switch. */
  radioClicks?: true;
  /** How the listener takes the news, even before the camera cuts to them. */
  reaction?: Mood;
  /** Seconds of silence before it. */
  wait?: number;
  /** Whoever says it is looking at the car, where there is one. */
  car?: true;
  only?: Only;
  /** In the van: what it does from here on, where the camera is when that is not one of the shots, and who gets in or out. Always behind a cut. */
  van?: { does?: VanCue; from?: VanAngle; seats?: Partial<Record<string, VanSeat>>; /** What somebody has in their hands from here on, or nothing. */ hands?: Partial<Record<string, Prop | null>>;
    /** How somebody looks who is not the one talking, and who is having an argument that cannot be heard. */ feels?: Partial<Record<string, Mood>>; argues?: string;
    /** The heron is by the road; the hat lies in the back window. */ heron?: true; shelf?: true; /** Nothing is said: this many seconds of looking. */ hold?: number };
}

/** What the van does. */
export type VanCue = 'park' | 'drive' | 'hurry' | 'stop' | 'slow' | 'away' | 'doors';
export type VanSeat = 'wheel' | 'front' | 'back' | 'beside' | 'kerb' | 'door' | 'step';
/** From outside while it drives; through the windscreen; down the middle from behind; from the pavement; out of her window; after it, as it goes; from in front on the pavement; and in at the back window. */
export type VanAngle = 'road' | 'glass' | 'aisle' | 'kerb' | 'window' | 'left' | 'nose' | 'behind' | 'doors';

/** Somebody comes in, goes, moves, or does a thing. Nothing is said. */
export interface Act {
  act: 'enter' | 'leave' | 'sit' | 'stand' | 'crouch' | 'turn' | 'give' | 'take' | 'handshake' | 'show' | 'lift' | 'spray' | Gesture;
  who: CastId;
  prop?: Prop;
  shot?: Shot;
  secs?: number;
  only?: Only;
}

/** How the player's answer was written, before any names went in, and in what tone. The voice goes by this. */
export interface Aloud { written: string; tone?: string }

export interface Answer {
  /** What the driver says, aloud, when it is picked. It is also the button. */
  say: string;
  /** What it is likely to do, under the button. Only the career says. */
  hint?: string;
  aloud?: Aloud;
  sets?: Flag[];
  /** What is said and done about it. */
  then: (Line | Act)[];
}

export interface Question { ask: Answer[]; only?: Only }

export type Beat = Line | Act | Question;

export interface Scene {
  id: string;
  set: SetId;
  light: Light;
  /** Shown for a moment at the start: where, and when. */
  caption: string;
  /** Who is there when it opens. The driver always is. */
  there: CastId[];
  /** Who is still wearing a radio headset. */
  intercom?: CastId;
  /** Defaults to a wide view while the caption is up. */
  openingShot?: Shot;
  /** Already in hand in the opening shot. */
  carrying?: { who: CastId; prop: Prop };
  /** Names and numbers that are not said out loud, on the screen until you answer. */
  slips?: { label: string; value: string }[];
  /**
   * Questions one after another, as at the rail in the paddock. The answers are
   * there with the question, what was picked is not said again at length, and
   * Skip leaves for good.
   */
  brisk?: true;
  /** What is written on the things in it, where the story mode has not said. */
  papers?: Papers;
  beats: Beat[];
}

/** What starts a line on the radio during a race. */
export type Cue =
  | { at: 'grid' | 'lights' | 'firstCorner' | 'firstPass' | 'halfway' | 'lastLap' | 'flag' | 'contact' | 'lockup' | 'offTrack' | 'box' | 'stopped' | 'released' | 'rain' | 'pointsLost' | 'wall' }
  /** This many seconds after the moment begins. */
  | { at: 'seconds'; n: number }
  /** When this many laps are left, a share of the way round. */
  | { at: 'lapsLeft'; n: number; share?: number }
  | { at: 'passed' | 'passedBy' | 'within'; car: string; gapS?: number }
  | { at: 'script'; id: string };

export interface RadioCue { cue: Cue; lines: Line[]; once?: true; only?: Only }

export type Goal =
  | { kind: 'finish'; label: string }
  | { kind: 'place'; place: number; label: string }
  /** The place that keeps the team alive, worked out from the season so far. */
  | { kind: 'need'; label: string }
  | { kind: 'ahead'; car: string; label: string }
  | { kind: 'behind'; car: string; label: string }
  /** Hit no other car; with `walls`, no wall either. On a flying lap: a lap that counts, first time. */
  | { kind: 'clean'; label: string; walls?: true }
  | { kind: 'boxBefore'; car: string; label: string }
  | { kind: 'gridPlace'; place: number; label: string }
  /** The team wins the race: the player, or the other car. */
  | { kind: 'team'; car: string; label: string };

export interface Moment {
  id: string;
  circuit: string;
  title: string;
  /** One sentence on the loading screen: what is going on. */
  brief: string;
  /** From the lights, already racing, or one lap against the clock. */
  start: 'grid' | 'rolling' | 'lap';
  /** What the timing tower says: this lap, of this many. */
  lap: number; of: number;
  place: number;
  /** Cars around the player when it is rolling: gaps in seconds, minus is ahead. `slicksUntilLap`: it stays out in the rain until then. */
  near?: { car: string; gapS: number; tyre?: 'soft' | 'medium' | 'hard'; ageLaps?: number; level?: number; slicksUntilLap?: number }[];
  /** Everybody else drives this much above (or below) the chosen difficulty, on its 0 to 100 scale. `level` is for one car. */
  rivals?: number;
  tyre?: { compound: 'soft' | 'medium' | 'hard'; ageLaps: number };
  light?: Light;
  /** Seconds until it rains, when it does. */
  rainInS?: number;
  /** The car is hurt: a share of its power. */
  power?: number;
  /** Somebody goes off: after this many seconds, but only once it is wet if it is going to rain. */
  crash?: { car: string; afterS: number };
  goal: Goal;
  extra: Goal[];
  radio: RadioCue[];
  /** Flags for how it went, first match wins in each group. `out`: the car did not get home by itself. `carPlace`: that car, in this place or better. */
  after: { flag: Flag; when: 'goal' | 'missed' | 'out' | 'extra0' | 'extra1' | 'behindCar' | 'aheadOfCar' | 'carOut' | 'carPlace'; car?: string; place?: number }[];
}

export interface Chapter {
  id: string;
  title: string;
  before: Scene;
  moment: Moment;
  after: Scene;
  /** One more scene, somewhere else, when the chapter ends a story. */
  coda?: Scene;
}

/** The scenes a chapter can have. */
export type Which = 'before' | 'after' | 'coda';

export const scenesOf = (c: Chapter): Scene[] => [c.before, c.after, ...(c.coda ? [c.coda] : [])];
