import type { AnimationClip, Object3D, Vector3 } from 'three';
import type { Act, CastId, Chapter, Flag, Light, Line, Mood, Moment, Prop, SetId, Which } from './types';

/**
 * How the parts of the story mode meet: people, places, voices, races.
 * Each side can be built, and looked at, without the others.
 */

/** Mouth shapes the face can make, 0 to 1. The voice files carry them in time. */
export type Viseme = 'open' | 'wide' | 'round' | 'closed' | 'teeth';
export type Mouth = Partial<Record<Viseme, number>>;

/** A person in a scene: `src/story/people/`. */
export interface Actor {
  readonly id: CastId;
  /** Feet at the origin, facing +Z. */
  readonly object: Object3D;
  /** Where the eyes are, in the world. For the camera, and for others to look at. */
  eyes(out: Vector3): Vector3;
  /** A point the head and the eyes turn to, softly. Null lets them wander. */
  look(at: Vector3 | null): void;
  /** Face and posture, softly. */
  feel(mood: Mood): void;
  /** The mouth now. The player calls this every frame while the voice plays. */
  mouth(shape: Mouth): void;
  /** Talking with the hands: small, different each time. */
  talking(on: boolean): void;
  /** Plays a movement once, and settles where it ends. Resolves in seconds. */
  act(act: Act['act'], prop?: Prop): number;
  /** Hands somebody within reach what they hold, or this. Seconds until it is over. */
  give(to: Actor, prop?: Prop): number;
  /** Shakes the hand of somebody within reach. */
  shake(who: Actor): number;
  /** Works out beforehand how to hold a thing, and how to hand it to somebody; or without a thing, how to shake their hand. */
  practise(prop: Prop | null, who?: Actor): void;
  /** A hand is on its way to a thing that nobody sees yet. */
  readonly fetching: boolean;
  /** Walks to a place, and turns to face a way. `by` are points to go through, the first where they are now. Seconds it will take. */
  walkTo(to: Vector3, facing: number, by?: readonly { x: number; z: number }[]): number;
  /** The same walk, only thought about: where it has got to after so many seconds, and how long it takes. */
  wouldWalk(to: Vector3, facing: number, by?: readonly { x: number; z: number }[]): { seconds: number; at(seconds: number): { x: number; z: number } };
  /** Where they will be so many seconds from now, if they go on as they are. */
  ahead(seconds: number): { x: number; z: number };
  /** Hands down and feet where they are, as for an anthem. */
  still?: boolean;
  /** At a desk, with the hands on the keys. */
  typing?: boolean;
  /** What they sit down on, when they do. */
  seat: Seat;
  /** `offered`: with the writing towards somebody who is about to be given it. */
  hold(prop: Prop | null, offered?: boolean): void;
  /** Looks at what is written on the thing in their hands, and holds it up for that; or lowers it and looks at people again. */
  read(on: boolean): void;
  /** Where the thing in the hand is, in the world. Null with empty hands. */
  thing(out: Vector3, top?: Vector3): Vector3 | null;
  update(dt: number): void;
  dispose(): void;
  readonly clips?: readonly AnimationClip[];
}

/** Something to sit on: how high it is, how far behind their feet, and where the feet go when they are off the floor. */
export interface Seat { high: number; back: number; feet?: { ahead: number; up: number } }

/** Where somebody can stand or sit in a set. */
/** `up`: how high the floor is there, on the steps of a podium. */
export interface Mark { x: number; z: number; facing: number; up?: number; sit?: Seat }

/** A place: `src/story/sets/`. */
export interface StorySet {
  readonly id: SetId;
  readonly object: Object3D;
  readonly marks: Record<'driver' | 'a' | 'b' | 'door', Mark>;
  /** Sets the light, the sky and what is outside. */
  light(light: Light): void;
  update(dt: number): void;
  dispose(): void;
}

/** A line, ready to be heard: `src/audio/`. Null when there is no recording. */
export interface Spoken {
  seconds: number;
  /** Starts it. `radio` puts it through the headset. */
  play(options?: { radio?: boolean }): { stop(): void; at(): number };
  mouthAt(seconds: number): Mouth;
}
export type Speak = (line: Line) => Promise<Spoken | null>;

/** What is kept between chapters. */
export interface StorySave {
  version: 1;
  chapter: number;
  stage: 'before' | 'moment' | 'after' | 'coda' | 'done';
  flags: Flag[];
  /** Points for the team since the story began. */
  points: number;
  /** Behind eighth place in the teams' championship, in points. */
  gap: number;
  /** For each moment: the place at the flag, or null when it did not finish. */
  places: (number | null)[];
}

/** How a moment ended. */
export interface MomentResult { place: number | null; goal: boolean; extra: boolean[]; flags: Flag[]; points: number }

/** Drives one moment in the race engine: `src/story/MomentDirector.ts`. */
export type RunMoment = (moment: Moment, save: StorySave) => Promise<MomentResult>;
/** Plays one scene and says which flags the answers set: `src/story/ScenePlayer.ts`. */
export type PlayScene = (chapter: Chapter, which: Which, save: StorySave, /** Everything is made ready, and nobody moves until this is over. */ hold?: Promise<void>) => Promise<Flag[]>;
