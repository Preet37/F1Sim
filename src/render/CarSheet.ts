/**
 * Where everything on the car is on the livery sheet.
 *
 * The bodywork is painted from three views rather than unwrapped: the car seen
 * from its left, seen from its right, and seen from above. Paint applied that
 * way lands where a designer drew it, in metres, with no seam down a flank and
 * no part-by-part scale: 1 metre is the same number of pixels everywhere, so
 * type is never stretched. A stripe that crosses from a flank to the deck is
 * drawn in both views, and meets itself because both are in the car's own frame.
 *
 * All coordinates here are the sculpture's: x forward from midway between the
 * axles, y to the car's left, z up from the road.
 */

/** A rectangle of the sheet, in UV space with v pointing up. */
export interface Rect { u0: number; v0: number; u1: number; v1: number }

export type ViewName = 'sideL' | 'sideR' | 'top' | 'rearWing' | 'wingBack';

/** Sheet widths per metre. */
const S = 1 / 5.7;
const REAR = -2.57;
const NOSE = REAR + 5.7;
const Z_LOW = 0.02;
const Z_HIGH = 1.08;
const TOP_HALF = 1.0;
/** The rear wing is seen edge-on from the side and small from above: twice the scale. */
const WING_S = S * 2;
/** The back of the same wing, which is what whoever is behind reads. As large as the room beside the helmet allows. */
const BACK_S = S * 1.55;
const BACK_LOW = 0.77;
const BACK_HIGH = 0.96;

const sideH = (Z_HIGH - Z_LOW) * S;
const topH = TOP_HALF * 2 * S;

export const VIEW: Record<ViewName, Rect> = {
  sideL: { u0: 0, v0: 1 - sideH, u1: 1, v1: 1 },
  sideR: { u0: 0, v0: 1 - sideH * 2, u1: 1, v1: 1 - sideH },
  top: { u0: 0, v0: 1 - sideH * 2 - topH, u1: 1, v1: 1 - sideH * 2 },
  rearWing: { u0: 0, v0: 0.07, u1: WING_S, v1: 0.07 + 0.5 * WING_S },
  wingBack: { u0: 0.356, v0: 0.07, u1: 0.356 + BACK_S, v1: 0.07 + (BACK_HIGH - BACK_LOW) * BACK_S },
};

/** Not a view of the car: the helmet's own unwrap, longitude by latitude. */
export const HELMET_RECT: Rect = { u0: 0.640, v0: 0.066, u1: 1.0, v1: 0.256 };

/** The flat colours. One cell each; a part that is one colour pins its UVs to a cell's middle. */
export const SWATCH_REGION: Rect = { u0: 0, v0: 0, u1: 1, v1: 0.06 };

/**
 * A baked vertex's place on the sheet.
 *
 * `a, b` are metres: (x, z) for the sides, (x, y) for the top, (across the span,
 * back from the leading edge) for the rear wing, (y, z) for the back of it.
 */
export function viewUV(view: ViewName, a: number, b: number): [number, number] {
  const r = VIEW[view];
  switch (view) {
    // From the left the nose is to the left.
    case 'sideL': return [(NOSE - a) * S, r.v0 + (b - Z_LOW) * S];
    case 'sideR': return [(a - REAR) * S, r.v0 + (b - Z_LOW) * S];
    case 'top': return [(a - REAR) * S, r.v0 + (b + TOP_HALF) * S];
    // Seen from behind and above, so the car's left is the viewer's left.
    case 'rearWing': return [r.u0 + (0.5 - a) * WING_S, r.v1 - b * WING_S];
    case 'wingBack': return [r.u0 + (0.5 - a) * BACK_S, r.v0 + (b - BACK_LOW) * BACK_S];
  }
}

/** Sheet widths per metre in a view. */
export function viewScale(view: ViewName): number {
  return view === 'rearWing' ? WING_S : view === 'wingBack' ? BACK_S : S;
}
