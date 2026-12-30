import type { Mood } from '../types';
import type { Manner } from '../../audio/mouth';

/** The shapes a face can make. Built by `tools/people/figure.py`. */
export const SHAPES = ['open', 'wide', 'round', 'closed', 'teeth', 'smileL', 'smileR', 'frown', 'press', 'browUpL', 'browUpR', 'browDown', 'browSad', 'blinkL', 'blinkR', 'squint', 'stare'] as const;
export type Shape = (typeof SHAPES)[number];
/** How far each may go. Brows and the corners of a mouth can be pulled past the shape as it was built, which a still needs. Lids go past it to meet. */
export const MOST: Partial<Record<Shape, number>> = { wide: 1.25, browSad: 1.6, browDown: 1.6, frown: 1.3, blinkL: 1.15, blinkR: 1.15 };

/** How a mood sits in a face, a back and a pair of hands. */
export interface Temper {
  face: Partial<Record<Shape, number>>;
  /** How far the lids are down, when nothing else moves them. */
  lids: number;
  /** Bend of the back, and of the head on it: down is more. */
  back: number; head: number; tilt: number; shoulders: number;
  /** Size and number of gestures, and how quick everything is. */
  hands: number; pace: number;
  /** Share of the time the eyes are somewhere else, and whether that is down. */
  away: number; down: number;
  /** How much the head goes with the words. */
  nod: number;
  /** How far the mouth opens on a stressed word. A weak one is a small part of it. */
  mouth: number;
}

const T = (t: Partial<Temper>): Temper => ({ face: {}, lids: 0, back: 0, head: 0, tilt: 0, shoulders: 0, hands: 0.6, pace: 1, away: 0.14, down: 0.4, nod: 0.6, mouth: 0.78, ...t });

export const TEMPERS: Record<Mood, Temper> = {
  plain: T({ face: { smileL: 0.15, smileR: 0.13, browUpL: 0.10, browUpR: 0.10, browSad: 0.16 } }),
  dry: T({ face: { browUpR: 0.34, smileL: 0.20, press: 0.16, squint: 0.08 }, lids: 0.06, tilt: 0.05, hands: 0.3, pace: 0.85, nod: 0.4 }),
  warm: T({ face: { smileL: 0.40, smileR: 0.36, squint: 0.24, browUpL: 0.12, browUpR: 0.12, browSad: 0.12 }, back: 0.03, tilt: 0.07, hands: 0.55, away: 0.08 }),
  amused: T({ face: { smileL: 0.62, smileR: 0.50, squint: 0.24, browUpL: 0.18, browUpR: 0.24 }, back: -0.02, tilt: -0.06, hands: 0.6, pace: 1.05 }),
  laugh: T({ face: { smileL: 0.95, smileR: 0.92, squint: 0.30, open: 0.20, teeth: 0.35, browUpL: 0.25, browUpR: 0.25 }, lids: 0.06, back: -0.05, head: -0.10, hands: 0.9, pace: 1.2, nod: 0.9, mouth: 0.86 }),
  proud: T({ face: { smileL: 0.32, smileR: 0.32, press: 0.20, squint: 0.16, browUpL: 0.10, browUpR: 0.10 }, back: -0.06, head: -0.05, shoulders: 0.05, hands: 0.45, pace: 0.9 }),
  worried: T({ face: { browSad: 1.35, browUpL: 0.32, browUpR: 0.32, frown: 0.62, press: 0.14, stare: 0.20 }, back: 0.05, head: 0.02, tilt: 0.03, shoulders: 0.18, hands: 0.5, away: 0.24, pace: 1.05 }),
  sad: T({ face: { browSad: 0.80, frown: 0.42, press: 0.14 }, lids: 0.18, back: 0.11, head: 0.12, shoulders: -0.10, hands: 0.15, pace: 0.65, away: 0.38, down: 0.9, nod: 0.3, mouth: 0.58 }),
  tired: T({ face: { browUpL: 0.10, browUpR: 0.10, frown: 0.14, browSad: 0.18 }, lids: 0.24, back: 0.09, head: 0.07, shoulders: -0.10, hands: 0.25, pace: 0.7, away: 0.26, down: 0.7, nod: 0.35, mouth: 0.58 }),
  hard: T({ face: { browDown: 1.30, squint: 0.42, press: 0.52, frown: 0.50 }, lids: 0.02, back: 0.04, head: 0.07, hands: 0.45, away: 0.03, nod: 0.35 }),
  quiet: T({ face: { browSad: 0.22, smileL: 0.06 }, lids: 0.08, back: 0.04, head: 0.05, tilt: 0.04, hands: 0.22, pace: 0.7, away: 0.26, down: 0.75, nod: 0.35, mouth: 0.55 }),
  urgent: T({ face: { browUpL: 0.36, browUpR: 0.36, browDown: 0.24, stare: 0.28 }, lids: 0, back: 0.09, head: -0.03, shoulders: 0.12, hands: 1, pace: 1.35, away: 0.05, nod: 0.9, mouth: 0.88 }),
  shout: T({ face: { browDown: 1.20, stare: 0.50, teeth: 0.70, open: 0.40, wide: 0.45, frown: 0.25 }, lids: 0, back: 0.10, head: -0.08, shoulders: 0.16, hands: 1.1, pace: 1.4, away: 0.03, nod: 1, mouth: 1 }),
};

/** Nobody talks with quite the same mouth. The rest are as anybody is. */
export const MANNERS: Readonly<Record<string, Manner>> = {
  owen: { open: 0.95, lips: 1 }, engineer: { open: 0.95, lips: 1 },
  // She was brought up not to show her teeth.
  ruth: { open: 0.78, lips: 0.95 },
  ivan: { open: 0.82, lips: 0.85 },
  rory: { open: 1.16, lips: 1.1 },
  walt: { open: 0.95, lips: 0.85 },
  hanne: { open: 0.88, lips: 1.12 }, producer: { open: 0.95, lips: 1.1 },
  dominic: { open: 1.1, lips: 1.2 },
  tabloid: { open: 1.05, lips: 0.9 }, cub: { open: 0.9, lips: 0.9 },
  clerk: { open: 0.84, lips: 0.95 }, nurse: { open: 1.02, lips: 1.05 },
};
