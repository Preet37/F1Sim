import type { Arm } from './body';

/** Places for a hand. See `Arm` for the numbers; across is always away from the body. */

const A = (at: [number, number, number], fingers: [number, number, number], palm: [number, number, number], out: number, index: number, rest: number, thumb: number): Arm => [...at, ...fingers, ...palm, out, index, rest, thumb];

/** Ways to stand with nothing to say. */
export const IDLE = {
  hang: A([0.12, -0.965, 0.07], [-0.05, -1, 0.16], [-1, 0, -0.22], 0.10, 0.30, 0.42, 0.35),
  clasp: A([-0.235, -0.80, 0.34], [-0.70, -0.62, 0.34], [-0.15, -0.35, -1], 0.75, 0.42, 0.50, 0.30),
  claspOver: A([-0.225, -0.785, 0.415], [-0.80, -0.55, 0.12], [-0.10, -0.35, -1], 0.75, 0.40, 0.46, 0.30),
  hip: A([0.04, -0.665, 0.10], [-0.55, -0.45, 0.72], [-0.85, 0.1, -0.50], 1.6, 0.30, 0.36, 0.10),
  belt: A([-0.10, -0.715, 0.24], [-0.50, -0.80, 0.30], [-0.62, 0.05, -0.80], 1.25, 0.34, 0.42, 0.08),
  behind: A([-0.20, -0.80, -0.36], [-0.80, -0.55, -0.10], [0, 0.1, -1], 0.5, 0.45, 0.5, 0.3),
  under: A([-0.36, -0.40, 0.50], [-1, 0.10, -0.12], [-0.05, -0.55, -0.85], 0.75, 0.25, 0.28, 0.25),
  over: A([-0.35, -0.36, 0.585], [-1, 0.16, -0.25], [0.0, -0.25, -1], 0.75, 0.30, 0.34, 0.25),
  /** Sitting: on the thighs, and loosely together. */
  lap: A([-0.02, -0.63, 0.62], [-0.25, -0.30, 0.95], [0, -1, -0.25], 0.55, 0.28, 0.34, 0.25),
  knot: A([-0.26, -0.62, 0.72], [-0.75, -0.25, 0.55], [-0.5, -0.2, -0.8], 0.8, 0.45, 0.55, 0.35),
} satisfies Record<string, Arm>;

/** What hands do while somebody speaks. */
export const TALK: Record<string, { arm: Arm; both?: boolean; size?: number; beat: [number, number, number] }> = {
  offer: { arm: A([0.06, -0.56, 0.58], [0.10, 0.06, 1], [-0.42, 0.90, 0], 0.35, 0.16, 0.26, 0.12), beat: [0.05, -0.10, 0.06] },
  open: { arm: A([0.24, -0.55, 0.52], [0.42, 0.10, 0.90], [-0.30, 0.92, 0.18], 0.45, 0.12, 0.20, 0.05), both: true, beat: [0.10, -0.05, 0.05] },
  blade: { arm: A([-0.06, -0.52, 0.62], [-0.12, 0.16, 1], [-1, 0.06, 0], 0.35, 0.10, 0.16, 0.12), beat: [0, -0.13, 0.05] },
  calm: { arm: A([0.08, -0.56, 0.58], [-0.04, 0.05, 1], [-0.10, -1, 0.1], 0.6, 0.12, 0.18, 0.10), beat: [0.02, -0.09, 0] },
  pinch: { arm: A([-0.05, -0.40, 0.58], [-0.25, 0.55, 0.80], [-0.75, -0.40, 0.45], 0.4, 0.62, 0.30, 0.75), beat: [0, -0.10, 0.07] },
  self: { arm: A([-0.33, -0.36, 0.36], [-0.93, 0.28, 0.10], [0, 0.02, -1], 0.6, 0.18, 0.22, 0.15), beat: [0.02, -0.03, 0.03], size: 1 },
  aside: { arm: A([0.42, -0.50, 0.46], [0.66, 0.05, 0.74], [-0.10, 0.62, 0.75], 0.4, 0.14, 0.24, 0.10), beat: [0.12, 0.02, 0.02] },
  one: { arm: A([0.04, -0.34, 0.50], [-0.05, 0.92, 0.38], [-0.30, -0.20, 0.92], 0.35, 0.03, 0.95, 0.85), beat: [0, -0.10, 0.06] },
  cup: { arm: A([-0.10, -0.52, 0.56], [-0.35, 0.18, 0.90], [-0.86, 0.45, 0.1], 0.45, 0.30, 0.36, 0.25), both: true, beat: [0.03, -0.09, 0.05] },
  roll: { arm: A([-0.10, -0.46, 0.50], [-0.60, 0.20, 0.75], [-0.30, 0.55, -0.70], 0.5, 0.25, 0.34, 0.20), beat: [0.06, 0.05, 0.09] },
};
export type Gesture = keyof typeof TALK;

/** Both arms, left then right. */
export type Stand = 'hang' | 'clasp' | 'hip' | 'hipLeft' | 'belt' | 'behind' | 'fold' | 'lap' | 'knot';
export const STANDS: Record<Stand, [Arm, Arm]> = {
  hang: [IDLE.hang, IDLE.hang], clasp: [IDLE.claspOver, IDLE.clasp], hip: [IDLE.hang, IDLE.hip], hipLeft: [IDLE.hip, IDLE.hang], belt: [IDLE.belt, IDLE.hang], behind: [IDLE.behind, IDLE.behind], fold: [IDLE.under, IDLE.over], lap: [IDLE.lap, IDLE.lap], knot: [IDLE.knot, IDLE.knot],
};

/** Which of them suit whom, and how each likes to stand. `loose` puts the weight well over one leg, and looks round now and then. */
export const HABITS: Record<string, { stand: Stand[]; talk: Gesture[]; lively: number; loose?: boolean }> = {
  owen: { stand: ['hang', 'hip', 'fold'], talk: ['offer', 'blade', 'pinch', 'aside', 'calm', 'cup'], lively: 0.8 },
  ruth: { stand: ['clasp', 'clasp', 'hang'], talk: ['calm', 'pinch', 'one', 'offer', 'blade'], lively: 0.5 },
  ivan: { stand: ['fold', 'hang'], talk: ['blade', 'offer', 'one', 'calm', 'self'], lively: 0.7 },
  rory: { stand: ['hang', 'hip', 'hang'], talk: ['open', 'aside', 'offer', 'self', 'roll', 'cup'], lively: 1.1 },
  walt: { stand: ['behind', 'clasp', 'hang'], talk: ['offer', 'cup', 'self', 'calm', 'roll'], lively: 0.6 },
  hanne: { stand: ['clasp', 'hang'], talk: ['pinch', 'blade', 'roll', 'cup', 'one'], lively: 0.9 },
  dominic: { stand: ['clasp', 'hang', 'clasp'], talk: ['open', 'offer', 'calm', 'cup', 'aside'], lively: 0.8 },
  engineer: { stand: ['hang', 'hip', 'fold'], talk: ['offer', 'blade', 'pinch', 'aside', 'calm', 'cup'], lively: 0.8 },
  mechanic: { stand: ['hang', 'fold', 'hang'], talk: ['calm', 'offer', 'one'], lively: 0.4 },
  designer: { stand: ['hang', 'hip', 'clasp'], talk: ['roll', 'cup', 'pinch', 'open', 'aside'], lively: 1.2 },
  standin: { stand: ['clasp', 'hang', 'clasp'], talk: ['self', 'calm', 'offer', 'open'], lively: 0.9 },
  backer: { stand: ['clasp', 'hang'], talk: ['one', 'blade', 'offer', 'calm'], lively: 0.6 },
  producer: { stand: ['hang', 'hip', 'clasp'], talk: ['cup', 'open', 'offer', 'roll', 'self', 'pinch'], lively: 0.9 },
  tabloid: { stand: ['hang', 'hip'], talk: ['blade', 'one', 'open', 'aside'], lively: 1.0 },
  cub: { stand: ['clasp', 'hang', 'clasp'], talk: ['self', 'pinch', 'offer', 'cup'], lively: 1.1 },
  you: { stand: ['hip', 'belt', 'hipLeft'], talk: ['offer', 'calm'], lively: 0.4, loose: true },
};

/** Movements that are asked for. */
export const DO = {
  reach: A([-0.06, -0.34, 0.86], [-0.05, 0.10, 1], [-0.55, 0.78, 0], 0.3, 0.32, 0.36, 0.35),
  shake: A([-0.14, -0.50, 0.80], [-0.10, 0.02, 1], [-1, 0.08, 0], 0.3, 0.26, 0.34, 0.05),
  point: A([-0.05, -0.10, 0.94], [0, 0.04, 1], [-0.55, -0.82, 0], 0.4, 0.0, 1.0, 0.85),
  show: A([-0.20, -0.20, 0.66], [-0.05, 1, 0.12], [0, -0.12, 1], 0.4, 0.45, 0.50, 0.55),
  /** Over the head, in both hands. */
  lift: A([-0.12, 0.72, 0.34], [-0.10, 0.95, 0.25], [-0.96, 0.05, -0.10], 0.75, 0.40, 0.46, 0.35),
  liftWide: A([-0.02, 0.72, 0.36], [-0.14, 0.95, 0.25], [-0.96, 0.05, -0.10], 0.80, 0.34, 0.40, 0.30),
  wave: A([0.26, 0.68, 0.34], [0.05, 1, 0.08], [0, -0.05, 1], 0.55, 0.06, 0.10, 0.08),
  spray: A([-0.16, -0.24, 0.62], [-0.35, 0.45, 0.80], [-0.85, 0.40, 0.10], 0.6, 0.62, 0.66, 0.45),
} satisfies Record<string, Arm>;

export interface Hold { arm: Arm; other?: Arm; show?: Arm; showOther?: Arm }
const sheet = A([-0.10, -0.56, 0.54], [-0.30, 0.62, 0.72], [-0.10, 0.75, -0.66], 0.35, 0.42, 0.48, 0.55);
const under = A([-0.055, -0.50, 0.60], [-0.30, 0.05, 0.95], [-0.62, 0.80, 0.0], 0.55, 0.22, 0.26, 0.02);
const pinch = A([-0.165, -0.56, 0.54], [-0.30, 0.62, 0.72], [-0.10, 0.75, -0.66], 0.35, 0.42, 0.48, 0.55);
export const HOLDS: Record<string, Hold> = {
  letter: { arm: sheet, other: pinch, show: DO.show },
  post: { arm: sheet, other: pinch, show: DO.show },
  card: { arm: A([0.02, -0.60, 0.52], [-0.20, 0.30, 0.95], [-0.50, 0.85, 0], 0.3, 0.50, 0.58, 0.65), show: DO.show },
  phone: { arm: A([-0.02, -0.50, 0.50], [-0.30, 0.55, 0.78], [-0.15, 0.75, -0.62], 0.3, 0.34, 0.42, 0.30), show: DO.show },
  pen: { arm: A([0.02, -0.62, 0.50], [-0.30, 0.10, 0.95], [-0.80, -0.55, 0], 0.4, 0.62, 0.70, 0.70) },
  mug: { arm: A([-0.02, -0.52, 0.52], [-0.45, 0.10, 0.90], [-1, 0.05, -0.2], 0.35, 0.68, 0.72, 0.45), show: A([-0.06, -0.36, 0.64], [-0.35, 0.10, 0.95], [-1, 0.05, 0], 0.35, 0.68, 0.72, 0.45) },
  tin: { arm: under, other: under, show: A([-0.055, -0.34, 0.74], [-0.25, 0.10, 0.95], [-0.62, 0.80, 0], 0.5, 0.22, 0.26, 0.02) },
  box: { arm: A([0.02, -0.52, 0.62], [-0.10, -0.05, 1], [-0.95, 0.30, 0], 0.55, 0.20, 0.24, 0.10), other: A([0.02, -0.52, 0.62], [-0.10, -0.05, 1], [-0.95, 0.30, 0], 0.55, 0.20, 0.24, 0.10) },
  cup: { arm: A([-0.02, -0.50, 0.64], [-0.32, 0.10, 0.92], [-0.88, 0.45, 0], 0.55, 0.34, 0.40, 0.25), other: A([-0.02, -0.44, 0.64], [-0.32, 0.12, 0.92], [-0.90, 0.35, 0], 0.55, 0.34, 0.40, 0.25) },
  bottle: { arm: A([-0.17, -0.48, 0.56], [-0.40, 0.30, 0.85], [-0.85, 0.40, 0], 0.5, 0.62, 0.66, 0.45), other: A([-0.17, -0.44, 0.56], [-0.40, 0.30, 0.85], [-0.85, 0.40, 0], 0.5, 0.62, 0.66, 0.45) },
  trophy: { arm: A([-0.13, -0.50, 0.60], [-0.40, 0.10, 0.90], [-0.85, 0.50, 0], 0.5, 0.42, 0.48, 0.30), other: A([-0.13, -0.42, 0.60], [-0.40, 0.15, 0.90], [-0.90, 0.30, 0], 0.5, 0.42, 0.48, 0.30) },
};
