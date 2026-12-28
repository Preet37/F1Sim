/** How far the body comes up at each axle, metres, and how much of that the wheels hang down again. */
export const FRONT_LIFT_M = 0.120, REAR_LIFT_M = 0.130, DROOP_M = 0.030;
const WHEELBASE_M = 3.6;
/** How long a car goes on moving on its springs after it is let down, seconds. */
export const SETTLE_S = 0.9;

export interface CarOnJacks { lift: number; pitch: number; droop: number }
export const makeOnJacks = (): CarOnJacks => ({ lift: 0, pitch: 0, droop: 0 });

/**
 * The attitude of a car with its two ends this far up, 0 to 1.
 *
 * `pitch` turns the nose down when it is positive, as the car's own mesh does.
 * `downS` is how long ago it was let down: it lands on its new tyres and its
 * springs, goes a little too far and comes back.
 */
export function carOnJacks(front: number, rear: number, downS: number, out: CarOnJacks): CarOnJacks {
  const f = front * FRONT_LIFT_M, r = rear * REAR_LIFT_M;
  out.lift = (f + r) / 2;
  out.pitch = Math.atan2(r - f, WHEELBASE_M);
  out.droop = DROOP_M * Math.min(1, (front + rear) * 0.7);
  if (downS > 0 && downS < SETTLE_S) {
    const s = Math.exp(-6 * downS) * Math.sin(19 * downS) * (1 - downS / SETTLE_S);
    // The springs go down and the wheels do not.
    out.lift -= 0.026 * s; out.droop -= 0.026 * s;
    out.pitch += 0.0035 * s;
  }
  return out;
}
