import { clamp, clamp01 } from '../core/MathUtils';
import type { VehiclePhysics } from './VehiclePhysics';

/**
 * Two cars touching.
 *
 * Each car is three discs strung along its centreline. Radius is the car's
 * half-width, and the offsets span its length, so together they approximate the
 * real 5.6m x 2.0m footprint. Using the half-width as the radius is what makes
 * side-by-side racing possible without phantom contact.
 */
export const DISC_RADIUS_M = 1.0;
export const DISC_OFFSETS_M = [1.85, 0, -1.85] as const;
/** Centre-to-centre distance beyond which no discs can possibly overlap. */
export const BROAD_PHASE_M = 2 * (1.85 + DISC_RADIUS_M);

/**
 * Share of the closing speed one step of contact takes out. Under 1 because the
 * bodywork gives, so a hit is spread over a few steps.
 */
const CONTACT_BITE = 0.84;
/** Rubber and carbon sliding along each other. */
const CONTACT_FRICTION = 0.3;
/**
 * Share of the turning effect that reaches the car. The corner that is hit
 * folds, and takes some of the lever arm with it.
 */
const CONTACT_YAW_SHARE = 0.6;
/** Closing speed, m/s, that counts as the hardest hit there is. */
const FULL_SEVERITY_MS = 12;

/** What a touch did, for damage and the stewards. */
export interface CarContactHit {
  /** 0..1. Zero when the cars were already moving apart. */
  severity: number;
  /** Unit direction from the first car towards the second. */
  nx: number;
  nz: number;
}

export function makeCarContactHit(): CarContactHit {
  return { severity: 0, nx: 0, nz: 0 };
}

/**
 * Separates two overlapping cars and exchanges momentum where they touched.
 *
 * The blow lands at a point, so a car hit behind its middle is turned as well
 * as pushed, whichever way it is facing on the map. A `fixed` car is a wreck:
 * it does not move, and the other takes the whole of it.
 *
 * Returns false when they are not touching.
 */
export function resolveCarContact(
  a: VehiclePhysics, b: VehiclePhysics, aFixed: boolean, bFixed: boolean, out: CarContactHit,
): boolean {
  const cdx = b.position.x - a.position.x;
  const cdz = b.position.y - a.position.y;
  if (cdx * cdx + cdz * cdz > BROAD_PHASE_M * BROAD_PHASE_M) return false;

  const aSin = Math.sin(a.heading), aCos = Math.cos(a.heading);
  const bSin = Math.sin(b.heading), bCos = Math.cos(b.heading);
  const minDist = DISC_RADIUS_M * 2;
  let best = Infinity;
  let dx = 0, dz = 0;
  // The middle of the touch, along each car, weighted by how deep each pair of
  // discs is. Two cars leaning on each other wheel to wheel touch all the way
  // down, and that turns neither of them.
  let along = 0, bAlong = 0, weight = 0;
  for (const oa of DISC_OFFSETS_M) {
    for (const ob of DISC_OFFSETS_M) {
      const ex = cdx + bSin * ob - aSin * oa;
      const ez = cdz + bCos * ob - aCos * oa;
      const d = Math.sqrt(ex * ex + ez * ez);
      if (d < best) { best = d; dx = ex; dz = ez; }
      const depth = minDist - d;
      if (depth > 0) { along += oa * depth; bAlong += ob * depth; weight += depth; }
    }
  }
  const dist = best;
  if (weight <= 0 || dist < 1e-6) return false;
  along /= weight;
  bAlong /= weight;

  const nx = dx / dist, nz = dz / dist;
  out.nx = nx; out.nz = nz; out.severity = 0;

  // Where they touched, from each car's middle: along the car to the disc, then
  // out to its edge.
  const arx = aSin * along + nx * DISC_RADIUS_M, arz = aCos * along + nz * DISC_RADIUS_M;
  const brx = bSin * bAlong - nx * DISC_RADIUS_M, brz = bCos * bAlong - nz * DISC_RADIUS_M;

  const overlap = minDist - dist;
  const aShare = aFixed ? 0 : bFixed ? 1 : 0.5;
  const bShare = bFixed ? 0 : aFixed ? 1 : 0.5;
  a.position.x -= nx * overlap * aShare;
  a.position.y -= nz * overlap * aShare;
  b.position.x += nx * overlap * bShare;
  b.position.y += nz * overlap * bShare;

  // How the two points of contact are moving against each other. Heading grows
  // towards +x, so a turning car's nose moves along (cos, -sin).
  const rvx = (b.velocity.x + b.yawRate * brz) - (a.velocity.x + a.yawRate * arz);
  const rvz = (b.velocity.y - b.yawRate * brx) - (a.velocity.y - a.yawRate * arx);
  const closing = -(rvx * nx + rvz * nz);
  if (closing <= 0) return true;

  const aInv = aFixed ? 0 : 1 / a.totalMassKg;
  const bInv = bFixed ? 0 : 1 / b.totalMassKg;
  const aYawInv = aFixed ? 0 : CONTACT_YAW_SHARE / a.yawInertiaKgM2;
  const bYawInv = bFixed ? 0 : CONTACT_YAW_SHARE / b.yawInertiaKgM2;

  const aArmN = nx * arz - nz * arx, bArmN = nx * brz - nz * brx;
  const jn = CONTACT_BITE * closing
    / (aInv + bInv + aArmN * aArmN * aYawInv + bArmN * bArmN * bYawInv);

  // Sideways rub, capped by how hard they are pressed together.
  const tx = -nz, tz = nx;
  const slide = rvx * tx + rvz * tz;
  const aArmT = tx * arz - tz * arx, bArmT = tx * brz - tz * brx;
  const jt = clamp(
    -slide / (aInv + bInv + aArmT * aArmT * aYawInv + bArmT * bArmT * bYawInv),
    -CONTACT_FRICTION * jn, CONTACT_FRICTION * jn,
  );

  const jx = nx * jn + tx * jt, jz = nz * jn + tz * jt;
  a.velocity.x -= jx * aInv;
  a.velocity.y -= jz * aInv;
  a.yawRate -= (jx * arz - jz * arx) * aYawInv;
  b.velocity.x += jx * bInv;
  b.velocity.y += jz * bInv;
  b.yawRate += (jx * brz - jz * brx) * bYawInv;
  // The gearbox, the driver and the next step all read the car's own frame.
  a.syncLocalVelocity();
  b.syncLocalVelocity();

  out.severity = clamp01(closing / FULL_SEVERITY_MS);
  return true;
}
