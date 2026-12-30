import { clamp } from '../core/MathUtils';
import { PIT_GARAGE_PARK_INSET_M } from '../track/PitGeometry';

/**
 * The way a car goes between its garage and the pit lane.
 *
 * Drawn on the floor in front of one garage: x runs along the lane the way the
 * traffic goes, from the middle of the car's own box, and y from the garage
 * doors inwards, so the lane is at minus y. The points are the rear axle's,
 * because that is the end of a car that goes where the path goes.
 */
export interface FloorPath {
  /** Rear axle, heading (0 along the lane, minus a quarter turn nose out) and bend, every `STEP_M`. */
  x: number[]; y: number[]; th: number[]; k: number[];
  lengthM: number;
}

export interface FloorPose { x: number; y: number; th: number; k: number }

/** Middle of the car to the rear axle, and half the size of the body with the wheels on. */
export const REAR_ARM_M = 1.62;
const HALF_LONG_M = 2.85, HALF_WIDE_M = 1.0;

const STEP_M = 0.2;
/** Nose out. */
export const NOSE_OUT = -Math.PI / 2;

/** What the front wheels can do, and what four men at a nose on a trolley can. */
const DRIVEN = { bend: 0.125, ramp: 4.5 }, PUSHED = { bend: 0.155, ramp: 3 };

/** Forwards out of the garage and round by `turn`, with the straight before it that ends at `endY`. */
function outOfGarage(how: { bend: number; ramp: number }, turn: number, endY: number): FloorPath {
  const turnM = turn / how.bend + how.ramp;
  const build = (straightM: number): FloorPath => {
    const p: FloorPath = { x: [], y: [], th: [], k: [], lengthM: straightM + turnM };
    const n = Math.ceil(p.lengthM / STEP_M);
    let x = 0, y = PIT_GARAGE_PARK_INSET_M + REAR_ARM_M, th = NOSE_OUT;
    const bendAt = (d: number): number =>
      how.bend * clamp(Math.min((d - straightM) / how.ramp, (p.lengthM - d) / how.ramp), 0, 1);
    for (let i = 0; i <= n; i++) {
      p.x.push(x); p.y.push(y); p.th.push(th); p.k.push(bendAt(i * STEP_M));
      const mid = bendAt((i + 0.5) * STEP_M) * STEP_M;
      x += Math.cos(th + mid / 2) * STEP_M;
      y += Math.sin(th + mid / 2) * STEP_M;
      th += mid;
    }
    return p;
  };
  const bare = build(0);
  return build(Math.max(poseOn(bare, bare.lengthM).y - endY, 0));
}

/** Out of the garage and into the fast lane, `laneY` from the doors. */
export const driveOut = (laneY: number): FloorPath => outOfGarage(DRIVEN, Math.PI / 2, laneY);

/** From the garage to where the car stood when the crew took hold of it. Pushed back along it. */
export const pushedFrom = (noseOut: number, endY: number): FloorPath =>
  outOfGarage(PUSHED, Math.PI / 2 - noseOut, endY);

/** A smooth line for a car rolling in, from where it is to where it stops. */
export function rollIn(from: FloorPose, to: FloorPose): FloorPath {
  const reach = Math.hypot(to.x - from.x, to.y - from.y);
  const p: FloorPath = { x: [], y: [], th: [], k: [], lengthM: 0 };
  const curve = (a: number, b: number, va: number, vb: number, t: number): [number, number, number] => {
    const d = b - a, t2 = t * t, t3 = t2 * t;
    // Fifth order: where it is, which way it goes and no bend at either end.
    const c3 = 10 * d - 6 * va - 4 * vb, c4 = -15 * d + 8 * va + 7 * vb, c5 = 6 * d - 3 * va - 3 * vb;
    return [a + va * t + t3 * (c3 + t * (c4 + t * c5)),
      va + t2 * (3 * c3 + t * (4 * c4 + t * 5 * c5)),
      t * (6 * c3 + t * (12 * c4 + t * 20 * c5))];
  };
  const at = (t: number): FloorPose => {
    const [x, dx, ddx] = curve(from.x, to.x, reach * Math.cos(from.th), reach * Math.cos(to.th), t);
    const [y, dy, ddy] = curve(from.y, to.y, reach * Math.sin(from.th), reach * Math.sin(to.th), t);
    const v = Math.hypot(dx, dy);
    return { x, y, th: Math.atan2(dy, dx), k: (dx * ddy - dy * ddx) / (v * v * v) };
  };
  // Even steps along it, from many small ones.
  const N = Math.max(40, Math.ceil(reach / 0.05));
  let last = at(0), due = 0, gone = 0;
  const push = (q: FloorPose): void => { p.x.push(q.x); p.y.push(q.y); p.th.push(q.th); p.k.push(q.k); };
  for (let i = 0; i <= N; i++) {
    const q = at(i / N), d = Math.hypot(q.x - last.x, q.y - last.y);
    while (i > 0 && gone + d >= due) {
      push(at((i - 1 + (due - gone) / Math.max(d, 1e-9)) / N));
      due += STEP_M;
    }
    if (i === 0) { push(q); due = STEP_M; }
    gone += d;
    last = q;
  }
  push(last);
  p.lengthM = gone;
  return p;
}

export function poseOn(p: FloorPath, distM: number): FloorPose {
  const last = p.x.length - 1;
  const f = clamp(distM, 0, p.lengthM) / STEP_M, i = Math.min(Math.floor(f), last - 1), t = Math.min(f - i, 1);
  const mix = (a: number[]): number => a[i] + (a[i + 1] - a[i]) * t;
  return { x: mix(p.x), y: mix(p.y), th: mix(p.th), k: mix(p.k) };
}

/** Free floor between two cars given as rear axle poses, metres. Below nought they overlap. */
export function clearanceM(a: FloorPose, b: FloorPose): number {
  // Two boxes: the widest gap on any of their four faces.
  let gap = -Infinity;
  const ax = a.x + REAR_ARM_M * Math.cos(a.th), ay = a.y + REAR_ARM_M * Math.sin(a.th);
  const bx = b.x + REAR_ARM_M * Math.cos(b.th), by = b.y + REAR_ARM_M * Math.sin(b.th);
  const turn = a.th - b.th, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  for (const th of [a.th, b.th]) {
    const cos = Math.cos(th), sin = Math.sin(th), dx = bx - ax, dy = by - ay;
    gap = Math.max(gap, Math.abs(dx * cos + dy * sin) - HALF_LONG_M - (HALF_LONG_M * c + HALF_WIDE_M * s),
      Math.abs(dy * cos - dx * sin) - HALF_WIDE_M - (HALF_LONG_M * s + HALF_WIDE_M * c));
  }
  return gap;
}

/** The least of it anywhere along a path, against a car that stands still. */
export function pathClearanceM(p: FloorPath, other: FloorPose): number {
  let least = Infinity;
  for (let i = 0; i < p.x.length; i++) {
    least = Math.min(least, clearanceM({ x: p.x[i], y: p.y[i], th: p.th[i], k: 0 }, other));
  }
  return least;
}
