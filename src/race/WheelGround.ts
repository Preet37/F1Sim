import type { TrackProjection, TrackSpline } from '../track/TrackSpline';
import { Vec2 } from '../core/MathUtils';
import type { SurfaceMap } from './SurfaceMap';

/**
 * Where the ground is under each of a car's four wheels.
 *
 * A car is drawn as a flat plate laid on the plane of the road. Real ground is
 * not flat: it dips and crests, kerbs stand up and verges lie lower. Without
 * suspension travel the wheels sink into all of it or hang over it. This says
 * how far each wheel has to move, and how far the body is pushed by it.
 */

/** Hub distance from the middle of the car, axle position and half a tyre, metres. */
const FRONT = { hub: 0.8, z: 1.8, half: 0.1625 };
const REAR = { hub: 0.78, z: -1.8, half: 0.2125 };
/** Points looked at across a tyre. A kerb's crown is narrower than the tread. */
const ACROSS = 6;
/** The underside: metres to the left, over the plate, and ahead. */
const FLOOR: readonly (readonly [number, number, number])[] = [
  [0, 0.03, 1.5], [0.4, 0.03, 1.5], [0.6, 0.03, 1.5], [0.8, 0.03, 1], [0, 0.03, 0], [0.4, 0.03, 0],
  [0.4, 0.03, -1], [0, 0.03, -1.5], [0.4, 0.015, -1.5], [0.62, 0.006, -1.5], [0.5, 0.03, -2],
];
/** No suspension moves further than this either way, metres. */
const TRAVEL_MAX_M = 0.12;

export interface WheelGround {
  /** How far up each wheel sits from where the plate would put it, metres: `WHEEL_FL`..`WHEEL_RR`. */
  readonly travelM: Float64Array;
  /** What kerbs and verges alone do to the body, before its springs smooth it. */
  heaveM: number;
  /** Radians, in the signs of the car's own drawn rotation: + pitch is nose down, + roll lifts the left. */
  rollRad: number;
  pitchRad: number;
}

export function newWheelGround(): WheelGround {
  return { travelM: new Float64Array(4), heaveM: 0, rollRad: 0, pitchRad: 0 };
}

/** The plate the car is drawn on: its origin's height and its drawn angles, order YXZ. */
export interface CarPlate { y: number; pitch: number; roll: number }

const at = new Vec2();
const found: TrackProjection = { index: 0, s: 0, lateral: 0, width: 0, heading: 0 };
const rise = new Float64Array(4);

/**
 * @param roadY height of the road's own plane at a point on the lap. The drawn
 *              one for drawing; it is passed in so that this file needs no renderer.
 */
export function wheelGround(
  track: TrackSpline, map: SurfaceMap, roadY: (s: number, lateral: number) => number,
  s: number, lateral: number, heading: number, plate: CarPlate, out: WheelGround,
): WheelGround {
  track.toWorld(s, lateral, at);
  const x0 = at.x, z0 = at.y;
  const sh = Math.sin(heading), ch = Math.cos(heading);
  const sp = Math.sin(plate.pitch), cp = Math.cos(plate.pitch);
  const sr = Math.sin(plate.roll), cr = Math.cos(plate.roll);
  // Where a metre to the car's left, and a metre ahead, really are once it is tilted.
  const leftX = cr * ch + sr * sp * sh, leftY = sr * cp, leftZ = -cr * sh + sr * sp * ch;
  const aheadX = cp * sh, aheadY = -sp, aheadZ = cp * ch;
  // A wheel moves along the car's own up, which leans with it.
  const upright = 1 / Math.max(cr * cp, 0.5);
  let hint = track.indexAt(s);

  for (let w = 0; w < 4; w++) {
    const axle = w < 2 ? FRONT : REAR;
    const side = w % 2 === 0 ? 1 : -1;
    let need = -Infinity, bump = -Infinity;
    for (let k = 0; k <= ACROSS; k++) {
      const lx = side * axle.hub + axle.half * (k / ACROSS * 2 - 1);
      const dx = leftX * lx + aheadX * axle.z;
      const dy = leftY * lx + aheadY * axle.z;
      const dz = leftZ * lx + aheadZ * axle.z;
      hint = track.project(x0 + dx, z0 + dz, hint, found);
      // The road is drawn where `toWorld` puts it, which in a bend is a few
      // centimetres off the projection. On banking that is a centimetre of height.
      track.toWorld(found.s, found.lateral, at);
      const ex = x0 + dx - at.x, ez = z0 + dz - at.y;
      const fs = Math.sin(found.heading), fc = Math.cos(found.heading);
      const ps = found.s + ex * fs + ez * fc;
      const pl = found.lateral + ex * fc - ez * fs;
      const up = map.riseAt(ps, pl);
      const ground = roadY(ps, pl) + up;
      need = Math.max(need, ground - (plate.y + dy));
      bump = Math.max(bump, up);
    }
    out.travelM[w] = Math.max(-TRAVEL_MAX_M, Math.min(TRAVEL_MAX_M, need * upright));
    rise[w] = bump;
  }

  out.heaveM = (rise[0] + rise[1] + rise[2] + rise[3]) / 4;
  out.rollRad = (rise[0] + rise[2] - rise[1] - rise[3]) / (2 * (FRONT.hub + REAR.hub));
  out.pitchRad = (rise[2] + rise[3] - rise[0] - rise[1]) / (2 * (FRONT.z - REAR.z));

  // Astride a kerb the floor rides on its crown.
  if (Math.abs(lateral) + FRONT.hub > track.widthAt(s) * 0.5) {
    const turned = heading - track.headingAt(s);
    const c = Math.cos(turned), n = Math.sin(turned);
    let lift = 0;
    for (const [x, y, z] of FLOOR) {
      for (let side = 1; side >= (x === 0 ? 1 : -1); side -= 2) {
        const up = map.riseAt(s + z * c - side * x * n, lateral + side * x * c + z * n);
        lift = Math.max(lift, up - y - out.heaveM - side * x * out.rollRad + z * out.pitchRad);
      }
    }
    out.heaveM += lift;
  }
  return out;
}
