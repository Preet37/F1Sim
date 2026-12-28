/**
 * Where the pedals and the thumb stick are on a touchscreen.
 *
 * One place, read by both halves: the race display draws the pads at these
 * rectangles and `InputController` tests a thumb against the same ones. They used
 * to be a table of fractions here and a set of `vw` and `vh` rules in the style
 * sheet, and on some screens the brake answered beside the pad that was drawn.
 *
 * Everything keeps to the two bottom corners. The player's own car stands in the
 * middle of the picture, and nothing may be in front of it.
 */

/** How a touchscreen steers: by turning the phone like a wheel, or with a thumb on the glass. */
export type TouchSteering = 'turn' | 'stick';

/** CSS pixels from the top left of the picture. */
export interface PadRect { x: number; y: number; w: number; h: number }

/** The parts of the screen a notch or a home bar has, CSS pixels. */
export interface SafeArea { l: number; r: number; t: number; b: number }

export const NO_INSETS: SafeArea = { l: 0, r: 0, t: 0, b: 0 };

export interface TouchPads {
  brake: PadRect;
  throttle: PadRect;
  /** Where the stick rests until a thumb lands. Null when the phone itself is the wheel. */
  stick: PadRect | null;
}

export type TouchRole = 'steer' | 'throttle' | 'brake' | 'none';

const EDGE_PX = 10;
const GAP_PX = 8;
/** How far past its drawn edge a pad still answers, towards the middle of the screen. */
const SLACK_PX = 10;
/** The stick starts wherever the thumb lands in this part of the screen. */
const STEER_ACROSS = 0.44;
const STEER_FROM_TOP = 0.42;

const between = (v: number, lo: number, hi: number): number => Math.round(Math.max(lo, Math.min(hi, v)));

export function touchPads(steering: TouchSteering, w: number, h: number, safe: SafeArea = NO_INSETS): TouchPads {
  const upright = h > w;
  const tall = upright ? between(h * 0.16, 92, 160) : between(h * 0.34, 92, 180);
  const y = h - safe.b - EDGE_PX - tall;
  const right = w - safe.r - EDGE_PX;
  const left = safe.l + EDGE_PX;

  if (steering === 'turn') {
    // Brake under the left thumb, accelerator under the right, like the pedals of a car.
    const wide = upright ? between(w * 0.28, 84, 150) : between(w * 0.14, 84, 150);
    return {
      brake: { x: left, y, w: wide, h: tall },
      throttle: { x: right - wide, y, w: wide, h: tall },
      stick: null,
    };
  }
  // The left thumb has the stick, so both pedals are the right thumb's.
  const go = upright ? between(w * 0.23, 72, 130) : between(w * 0.125, 72, 130);
  const stop = upright ? between(w * 0.19, 62, 110) : between(w * 0.105, 62, 110);
  const round = Math.min(tall, upright ? between(w * 0.3, 84, 150) : between(w * 0.14, 84, 150));
  return {
    brake: { x: right - go - GAP_PX - stop, y, w: stop, h: tall },
    throttle: { x: right - go, y, w: go, h: tall },
    stick: { x: left, y: y + (tall - round) / 2, w: round, h: round },
  };
}

/**
 * What a thumb landing at this point is for.
 *
 * A pad answers everywhere it is drawn, and out to the edge of the screen beside
 * and below it: nobody looks at their thumb, and the edge is what it finds.
 */
export function touchRole(pads: TouchPads, x: number, y: number, w: number, h: number): TouchRole {
  const { brake, throttle } = pads;
  if (y >= brake.y - SLACK_PX) {
    if (pads.stick === null) {
      if (x <= brake.x + brake.w + SLACK_PX) return 'brake';
      if (x >= throttle.x - SLACK_PX) return 'throttle';
    } else if (x >= brake.x - SLACK_PX) {
      return x < throttle.x - GAP_PX / 2 ? 'brake' : 'throttle';
    }
  }
  if (pads.stick !== null && x <= w * STEER_ACROSS && y >= h * STEER_FROM_TOP) return 'steer';
  return 'none';
}
