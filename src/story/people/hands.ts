import type { Arm } from './body';
import type { Gait, Stance } from './steps';

/** Places for a hand. See `Arm` for the numbers; across is always away from the body. */

const A = (at: [number, number, number], fingers: [number, number, number], palm: [number, number, number], out: number, index: number, rest: number, thumb: number): Arm => [...at, ...fingers, ...palm, out, index, rest, thumb];

/** Ways to stand with nothing to say. */
export const IDLE = {
  hang: A([0.085, -0.975, 0.06], [-0.03, -1, 0.15], [-0.93, 0, -0.36], 0.0, 0.30, 0.42, 0.50),
  clasp: A([-0.235, -0.80, 0.34], [-0.70, -0.62, 0.34], [-0.15, -0.35, -1], 0.75, 0.42, 0.50, 0.30),
  claspOver: A([-0.20, -0.74, 0.34], [-0.78, -0.50, 0.30], [-0.20, -0.40, -0.90], 0.75, 0.40, 0.46, 0.30),
  hip: A([0.04, -0.665, 0.10], [-0.55, -0.45, 0.72], [-0.85, 0.1, -0.50], 1.6, 0.30, 0.36, 0.10),
  belt: A([-0.10, -0.715, 0.24], [-0.50, -0.80, 0.30], [-0.62, 0.05, -0.80], 1.25, 0.34, 0.42, 0.08),
  behind: A([-0.16, -0.84, -0.36], [-0.80, -0.55, -0.10], [0, 0.1, -1], 2.6, 0.40, 0.46, 0.3),
  /** The other one, over it. */
  behindOver: A([-0.12, -0.68, -0.36], [-0.95, -0.25, -0.10], [0, 0.1, -1], 2.6, 0.30, 0.36, 0.3),
  under: A([-0.50, -0.46, 0.34], [-1, 0.12, -0.20], [-0.05, -0.30, -0.95], 3.0, 0.20, 0.22, 0.25),
  over: A([-0.42, -0.36, 0.46], [-0.90, 0.10, -0.42], [-0.35, -0.30, -0.90], 2.0, 0.34, 0.38, 0.25),
  /** Sitting: on the thighs, and loosely together. */
  lap: A([-0.02, -0.63, 0.62], [-0.25, -0.30, 0.95], [0, -1, -0.25], 0.55, 0.28, 0.34, 0.25),
  /** On the keys of a laptop, on a desk. */
  keys: A([-0.15, -0.265, 0.60], [-0.20, -0.22, 1], [-0.10, -1, -0.10], 0.50, 0.24, 0.30, 0.16),
  knot: A([-0.22, -0.62, 0.58], [-0.75, -0.25, 0.55], [-0.5, -0.2, -0.8], 0.8, 0.45, 0.55, 0.35),
} satisfies Record<string, Arm>;

/** What hands do while somebody speaks. */
export const TALK: Record<string, { arm: Arm; both?: boolean; size?: number; beat: [number, number, number] }> = {
  offer: { arm: A([0.06, -0.56, 0.58], [0.10, 0.06, 1], [-0.80, 0.60, 0], 0.35, 0.16, 0.26, 0.12), beat: [0.05, -0.10, 0.06] },
  open: { arm: A([0.24, -0.55, 0.52], [0.42, 0.10, 0.90], [-0.74, 0.66, 0.20], 0.45, 0.12, 0.20, 0.05), both: true, beat: [0.10, -0.05, 0.05] },
  blade: { arm: A([-0.06, -0.52, 0.62], [-0.12, 0.16, 1], [-1, 0.06, 0], 0.35, 0.10, 0.16, 0.12), beat: [0, -0.13, 0.05] },
  calm: { arm: A([0.08, -0.56, 0.58], [-0.04, 0.05, 1], [-0.10, -1, 0.1], 0.6, 0.12, 0.18, 0.10), beat: [0.02, -0.09, 0] },
  pinch: { arm: A([-0.05, -0.40, 0.58], [-0.25, 0.55, 0.80], [-0.75, -0.40, 0.45], 0.4, 0.62, 0.30, 0.75), beat: [0, -0.10, 0.07] },
  self: { arm: A([-0.33, -0.36, 0.36], [-0.93, 0.28, 0.10], [0, 0.02, -1], 0.6, 0.18, 0.22, 0.15), beat: [0.02, -0.03, 0.03], size: 1 },
  aside: { arm: A([0.42, -0.50, 0.46], [0.66, 0.05, 0.74], [-0.50, 0.50, 0.55], 0.4, 0.14, 0.24, 0.10), beat: [0.12, 0.02, 0.02] },
  one: { arm: A([0.04, -0.34, 0.50], [-0.05, 0.92, 0.38], [-0.30, -0.20, 0.92], 0.35, 0.03, 0.95, 0.85), beat: [0, -0.10, 0.06] },
  cup: { arm: A([-0.10, -0.52, 0.56], [-0.35, 0.18, 0.90], [-0.86, 0.45, 0.1], 0.45, 0.30, 0.36, 0.25), both: true, beat: [0.03, -0.09, 0.05] },
  roll: { arm: A([-0.10, -0.46, 0.50], [-0.60, 0.20, 0.75], [-0.30, 0.55, -0.70], 0.5, 0.25, 0.34, 0.20), beat: [0.06, 0.05, 0.09] },
};
export type Gesture = keyof typeof TALK;

/** Both arms, left then right. */
export type Stand = 'hang' | 'clasp' | 'hip' | 'hipLeft' | 'belt' | 'behind' | 'fold' | 'lap' | 'knot' | 'keys';
export const STANDS: Record<Stand, [Arm, Arm]> = {
  hang: [IDLE.hang, IDLE.hang], clasp: [IDLE.claspOver, IDLE.clasp], hip: [IDLE.hang, IDLE.hip], hipLeft: [IDLE.hip, IDLE.hang], belt: [IDLE.belt, IDLE.hang], behind: [IDLE.behind, IDLE.behindOver], fold: [IDLE.under, IDLE.over], lap: [IDLE.lap, IDLE.lap], knot: [IDLE.knot, IDLE.knot], keys: [IDLE.keys, IDLE.keys],
};

const walks = (speed: number, step: number, swing: number, roll: number, stoop: number, bounce: number, wide: number, toe: number): Gait => ({ speed, step, swing, roll, stoop, bounce, wide, toe });
/** Nobody walks like anybody else. Owen: long and loose, with his mind elsewhere. Ruth: small straight steps, hands that hardly move. Ivan: slow, wide, all shoulders. Rory: long steps with a spring in them. Walt: short ones, bent, with his toes out. Dominic: as if there were a mirror. */
const GAITS: Record<string, Gait> = {
  owen: walks(1.24, 1.03, 0.85, 0.9, 0.05, 1, 1, 0.12), ruth: walks(1.15, 0.96, 0.50, 0.75, 0, 0.7, 0.70, 0.06), ivan: walks(1.16, 1.0, 0.95, 1.5, 0.02, 0.9, 1.5, 0.22), rory: walks(1.36, 1.10, 1.25, 1.25, -0.01, 1.4, 0.9, 0.10),
  clerk: walks(1.08, 0.86, 0.45, 0.8, 0.07, 0.9, 0.80, 0.08), nurse: walks(1.32, 0.92, 0.95, 1.2, 0.02, 1.1, 1.05, 0.14),
  walt: walks(0.98, 0.84, 0.60, 1.2, 0.10, 1.1, 1.35, 0.26), dominic: walks(1.26, 1.0, 0.85, 0.7, -0.02, 0.8, 0.9, 0.16), hanne: walks(1.30, 0.94, 0.80, 1.1, 0.03, 1, 0.65, 0.05), you: walks(1.25, 1.0, 1.0, 1.2, 0.02, 1, 1.15, 0.12),
};
export const gaitOf = (id: string): Gait => GAITS[id] ?? walks(1.26, 0.98, 0.9, 1, 0.02, 1, 1, 0.13);
/** And how their feet are when they stand: hardly ever side by side. */
const FEET: Record<string, Stance> = {
  owen: { wide: 0.105, toe: [0.10, 0.30], ahead: [-0.02, 0.045] }, ruth: { wide: 0.072, toe: [0.08, 0.20], ahead: [0.03, -0.02] }, ivan: { wide: 0.140, toe: [0.24, 0.28], ahead: [0.01, -0.02] }, rory: { wide: 0.115, toe: [0.36, 0.08], ahead: [0.055, -0.03] },
  walt: { wide: 0.110, toe: [0.30, 0.24], ahead: [-0.02, 0.03] }, dominic: { wide: 0.090, toe: [0.14, 0.26], ahead: [0.04, -0.03] }, hanne: { wide: 0.075, toe: [0.06, 0.30], ahead: [-0.03, 0.04] }, you: { wide: 0.125, toe: [0.16, 0.30], ahead: [-0.02, 0.05] },
};
export const feetOf = (id: string): Stance => FEET[id] ?? { wide: 0.10, toe: [0.12, 0.26], ahead: [-0.02, 0.035] };

/** Which of them suit whom, and how each likes to stand. `loose` puts the weight well over one leg, and looks round now and then. */
export const HABITS: Record<string, { stand: Stand[]; talk: Gesture[]; lively: number; loose?: boolean }> = {
  owen: { stand: ['hang', 'hip', 'fold'], talk: ['offer', 'blade', 'pinch', 'aside', 'calm', 'cup'], lively: 0.8 },
  ruth: { stand: ['clasp', 'clasp', 'hang'], talk: ['calm', 'pinch', 'one', 'blade'], lively: 0.5 },
  ivan: { stand: ['fold', 'hang'], talk: ['blade', 'offer', 'one', 'calm', 'self'], lively: 0.7 },
  rory: { stand: ['hang', 'hip', 'hang'], talk: ['open', 'aside', 'offer', 'self', 'roll', 'cup'], lively: 1.1 },
  walt: { stand: ['clasp', 'hang', 'clasp'], talk: ['offer', 'cup', 'self', 'calm', 'roll'], lively: 0.6 },
  hanne: { stand: ['clasp', 'hang'], talk: ['pinch', 'blade', 'roll', 'cup', 'one'], lively: 0.9 },
  dominic: { stand: ['clasp', 'hang', 'clasp'], talk: ['open', 'offer', 'calm', 'cup', 'aside'], lively: 0.8 },
  engineer: { stand: ['hang', 'hip', 'fold'], talk: ['offer', 'blade', 'pinch', 'aside', 'calm', 'cup'], lively: 0.8 },
  mechanic: { stand: ['hang', 'fold', 'hang'], talk: ['calm', 'offer', 'one'], lively: 0.4 },
  simulator: { stand: ['hipLeft', 'hang', 'clasp'], talk: ['pinch', 'roll', 'one', 'cup', 'offer', 'self'], lively: 1.1 },
  designer: { stand: ['hang', 'hip', 'clasp'], talk: ['roll', 'cup', 'pinch', 'open', 'aside'], lively: 1.2 },
  standin: { stand: ['clasp', 'hang', 'clasp'], talk: ['self', 'calm', 'offer', 'open'], lively: 0.9 },
  backer: { stand: ['clasp', 'hang'], talk: ['one', 'blade', 'offer', 'calm'], lively: 0.6 },
  // Not with the hands together: these arms are too short to go round this stomach.
  producer: { stand: ['hang', 'hip', 'hang'], talk: ['cup', 'open', 'offer', 'roll', 'self', 'pinch'], lively: 0.9 },
  tabloid: { stand: ['hang', 'hip'], talk: ['blade', 'one', 'open', 'aside'], lively: 1.0 },
  cub: { stand: ['clasp', 'hang', 'clasp'], talk: ['self', 'pinch', 'offer', 'cup'], lively: 1.1 },
  // He keeps his hands to himself until he forgets to. She has work to do with hers.
  clerk: { stand: ['clasp', 'clasp', 'hang'], talk: ['self', 'pinch', 'cup', 'calm'], lively: 0.7 },
  nurse: { stand: ['clasp', 'hip', 'clasp'], talk: ['calm', 'offer', 'one', 'cup'], lively: 0.8 },
  sparring: { stand: ['hipLeft', 'hang', 'belt'], talk: ['blade', 'self', 'pinch', 'aside', 'roll'], lively: 1.05 },
  you: { stand: ['hip', 'belt', 'hipLeft'], talk: ['offer', 'calm'], lively: 0.4, loose: true },
};

/** Movements that are asked for. */
export const DO = {
  wheel: A([-0.06, -0.20, 0.67], [0, 0.12, 1], [-1, 0, 0], 0.45, 0.78, 0.85, 0.82),
  button: A([0.38, -0.32, 0.72], [0.33, -0.27, 1], [-0.35, -0.92, -0.12], 0.45, 0, 0.92, 0.80),
  reach: A([-0.06, -0.34, 0.86], [-0.05, 0.10, 1], [-0.80, 0.58, 0], 0.3, 0.32, 0.36, 0.35),
  shake: A([-0.14, -0.50, 0.80], [-0.10, 0.02, 1], [-1, 0.08, 0], 0.3, 0.26, 0.34, 0.05),
  point: A([-0.05, -0.10, 0.94], [0, 0.04, 1], [-0.55, -0.82, 0], 0.4, 0.0, 1.0, 0.85),
  /** Clear of a tin or a box that the other hand has. */
  beside: A([0.30, -0.62, 0.40], [0.10, -0.15, 1], [-1, -0.10, 0], 0.4, 0.20, 0.26, 0.15),
  /** Over the head. */
  lift: A([-0.12, 0.72, 0.34], [-0.10, 0.95, 0.25], [-0.96, 0.05, -0.10], 0.75, 0.40, 0.46, 0.35),
  wave: A([0.26, 0.68, 0.34], [0.05, 1, 0.08], [0, -0.05, 1], 0.55, 0.06, 0.10, 0.08),
} satisfies Record<string, Arm>;

/** A cup over the head: past the face, not through it, and where it ends up. From between the shoulders, like every place a thing is carried. */
export const LIFT = { over: [0, 0.02, 0.62], up: [0, 0.56, 0.23], tip: -0.10, out: 0.30 } as const;
/** The champagne: from the belt, over the heads of the other two. */
export const SPRAY = { at: [0.03, -0.25, 0.305], turn: [0.52, 0, 0.24], out: 0.60 } as const;
