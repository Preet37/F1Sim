import { loopDelta } from '../core/MathUtils';
import { DISC_OFFSETS_M, DISC_RADIUS_M } from '../physics/CarContact';
import type { TrackSpline } from '../track/TrackSpline';
import type { CarEntry } from './CarEntry';

/**
 * What is close to one car: how many metres to each neighbour, whether it is in somebody's
 * slipstream, and whether there is room to go by the car in front.
 *
 * The metres are between the same shapes that `resolveCarContact` bangs together, so nought
 * on the screen is the moment the cars touch, and not before.
 */

/** Further than this is not near. */
export const NEAR_M = 22;
/** Half the width a car needs, and the air a driver wants beside it. */
const CAR_WIDTH_M = 2;
const ROOM_M = 0.9;
/** How far up the road the way past is looked for. */
const GAP_AHEAD_M = 45;
/** Cars this close along the road are one wall, and not two you could weave between. */
const ABREAST_M = 9;

export interface NearCar {
  car: CarEntry;
  /** Metres of air between the two. */
  gapM: number;
  /** Where it is from here: metres forward, and to the driver's right. */
  ahead: number;
  right: number;
  /** Which way it points, against this car. */
  turn: number;
  /** The nearest part of it: the way to look, 0 ahead and a quarter turn to the right. */
  bearing: number;
}

export interface Way {
  /** How wide the widest way past the cars in front is, metres. */
  widthM: number;
  /** Which way to steer for it: -1 left, 0 straight on, 1 right. */
  side: -1 | 0 | 1;
  fits: boolean;
}

export interface Nearby {
  cars: NearCar[];
  /** Drag saved by the car in front, 0..1. */
  tow: number;
  /** Null with nobody to go past. */
  way: Way | null;
}

export function nearby(me: CarEntry, cars: readonly CarEntry[], track: TrackSpline): Nearby {
  const out: NearCar[] = [];
  const p = me.physics;
  const x = p.position.x, z = p.position.y;
  const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
  const front: { left: number; right: number; at: number }[] = [];
  for (const other of cars) {
    if (other === me || other.cleared || other.eliminated || other.inPitLane !== me.inPitLane) continue;
    const q = other.physics;
    const dx = q.position.x - x, dz = q.position.y - z;
    const far = dx * dx + dz * dz;
    if (far > 60 * 60) continue;
    const along = loopDelta(me.s, other.s, track.length);
    if (along > 3 && along < GAP_AHEAD_M && !other.offTrackNow) {
      front.push({ left: other.lateral + CAR_WIDTH_M / 2, right: other.lateral - CAR_WIDTH_M / 2, at: along });
    }
    if (far > (NEAR_M + 6) * (NEAR_M + 6)) continue;
    const oSin = Math.sin(q.heading), oCos = Math.cos(q.heading);
    let best = Infinity, bx = 0, bz = 0;
    for (const a of DISC_OFFSETS_M) {
      for (const b of DISC_OFFSETS_M) {
        const ex = dx + oSin * b - sin * a, ez = dz + oCos * b - cos * a;
        const d = Math.hypot(ex, ez);
        // To the nearest part of the other, seen from the middle of this one.
        if (d < best) { best = d; bx = dx + oSin * b; bz = dz + oCos * b; }
      }
    }
    const gapM = Math.max(0, best - 2 * DISC_RADIUS_M);
    if (gapM > NEAR_M) continue;
    // The driver looks along +z with x to the LEFT: the map is seen from above.
    out.push({
      car: other, gapM, ahead: dx * sin + dz * cos, right: -(dx * cos - dz * sin),
      turn: p.heading - q.heading, bearing: Math.atan2(-(bx * cos - bz * sin), bx * sin + bz * cos),
    });
  }
  out.sort((a, b) => a.gapM - b.gapM);
  return { cars: out, tow: 1 - p.slipstreamDragMult, way: wayPast(me, front, track) };
}

/** The widest way between the cars in front and the edges of the road. */
export function wayPast(
  me: { s: number; lateral: number }, front: { left: number; right: number; at: number }[],
  track: { halfWidthAt(s: number): number },
): Way | null {
  if (front.length === 0) return null;
  front.sort((a, b) => a.at - b.at);
  const wall = front.filter((c) => c.at - front[0].at < ABREAST_M).sort((a, b) => b.left - a.left);
  const edge = track.halfWidthAt(me.s + front[0].at);
  let from = edge, widthM = -1, mid = 0;
  for (const c of [...wall, { left: -edge, right: -edge }]) {
    const w = from - c.left;
    if (w > widthM) { widthM = w; mid = (from + c.left) / 2; }
    from = Math.min(from, c.right);
  }
  widthM = Math.max(0, widthM);
  const move = mid - me.lateral;
  return { widthM, side: Math.abs(move) < 1 ? 0 : move > 0 ? -1 : 1, fits: widthM >= CAR_WIDTH_M + ROOM_M };
}
