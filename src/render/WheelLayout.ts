/**
 * Where everything on the steering wheel is.
 *
 * Millimetres, as the driver sees it: x to the right, y up, z towards the driver, the
 * middle of the wheel at the origin and the front of the plate at z = 0. The shapes
 * (`SteeringWheel`), the printing (`WheelPrint`) and the live screen (`WheelScreen`) all
 * read these numbers, so a button and the word on it cannot come apart.
 */

export interface WheelButton {
  x: number; y: number;
  /** Radius of the cap. */
  r: number;
  cap: string; ink: string;
  /** On the cap. */
  word: string;
  /** Beside it, on the plate, and where. */
  note?: [text: string, x: number, y: number, turn?: number];
}

export interface WheelKnob {
  x: number; y: number;
  /** Radius of the numbered dial, and of the knob that stands in it. */
  dial: number; r: number;
  /** Where the pointer is, degrees clockwise from the top. */
  set: number;
  name: [text: string, x: number, y: number, turn: number];
  /** What is round the dial, clockwise from the bottom left, and what colour each sector is. */
  marks: string[];
  sectors: string[];
  ink: string[];
}

const WHITE = '#e9ecef', BLACK = '#111214', RED = '#d8281f', YELLOW = '#f0c419', BLUE = '#1f6fd6';
const GREEN = '#1f9d55', ORANGE = '#ee6c1a', PURPLE = '#7a3fc4', TEAL = '#17a3a0';

export const BUTTONS: readonly WheelButton[] = [
  { x: -92, y: 63.5, r: 7, cap: YELLOW, ink: BLACK, word: 'N' },
  { x: 92, y: 63.5, r: 7, cap: RED, ink: WHITE, word: 'PIT' },
  { x: -71.5, y: 64, r: 5.4, cap: BLACK, ink: WHITE, word: 'BOX' },
  { x: 71.5, y: 64, r: 5.4, cap: BLACK, ink: WHITE, word: 'R', note: ['RADIO', 71.5, 53.6] },
  { x: -71.5, y: 42, r: 6, cap: BLUE, ink: WHITE, word: 'X·Z', note: ['AERO', -71.5, 31.6] },
  { x: 71.5, y: 42, r: 6, cap: ORANGE, ink: BLACK, word: 'OT', note: ['PUSH', 71.5, 31.6] },
  { x: -71.5, y: 20, r: 5.6, cap: WHITE, ink: BLACK, word: '−1' },
  { x: 71.5, y: 20, r: 5.6, cap: WHITE, ink: BLACK, word: '+1' },
  { x: -62, y: -13, r: 5.6, cap: BLACK, ink: WHITE, word: 'OK', note: ['ACK', -73.6, -13] },
  { x: 62, y: -13, r: 5.6, cap: GREEN, ink: WHITE, word: 'ERS', note: ['MARK', 74.6, -13] },
  { x: -19, y: -70, r: 5.2, cap: TEAL, ink: BLACK, word: 'D', note: ['DRINK', -31.6, -73.5] },
  { x: 0, y: -71.5, r: 5.2, cap: RED, ink: WHITE, word: 'OIL' },
  { x: 19, y: -70, r: 5.2, cap: PURPLE, ink: WHITE, word: 'BP', note: ['BITE', 31, -73.5] },
];

const twelve = Array.from({ length: 12 }, (_, i) => String(i + 1));
export const KNOBS: readonly WheelKnob[] = [
  { x: 0, y: -33, dial: 18, r: 9.6, set: -28, name: ['MODE', 0, -54.6, 0],
    marks: ['SLOW', 'PIT', 'COOL', 'SAVE', 'RACE', 'PUSH', 'QUAL', 'START', 'WET', 'TEST'],
    sectors: [BLUE, BLUE, WHITE, GREEN, GREEN, YELLOW, RED, RED, BLACK, BLACK],
    ink: [WHITE, WHITE, BLACK, WHITE, WHITE, BLACK, WHITE, WHITE, WHITE, WHITE] },
  { x: -37.5, y: -26.5, dial: 14.6, r: 8.8, set: 38, name: ['DIFF', -55, -29.5, 62],
    marks: twelve, sectors: [RED], ink: [WHITE] },
  { x: 37.5, y: -26.5, dial: 14.6, r: 8.8, set: -52, name: ['ERS', 55, -29.5, -62],
    marks: twelve, sectors: [YELLOW], ink: [BLACK] },
  { x: -52, y: -59.5, dial: 14.6, r: 8.8, set: -18, name: ['BMIG', -70.5, -61, 62],
    marks: twelve, sectors: [BLACK, BLACK, BLACK, BLACK, BLACK, BLACK, BLACK, YELLOW, YELLOW, RED, RED, BLACK],
    ink: [WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, BLACK, BLACK, WHITE, WHITE, WHITE] },
  { x: 52, y: -59.5, dial: 14.6, r: 8.8, set: 22, name: ['TYRE', 70.5, -61, -62],
    marks: ['WET', 'INT', 'HARD', 'MED', 'SOFT', 'DRY'],
    sectors: [BLACK], ink: [WHITE] },
];

/** Knurled rollers a thumb turns: at the inner edge of each opening, and on the shoulders. */
export const ROLLERS = [
  { x: -89.5, y: 14, r: 7.2, len: 12, name: ['ENTRY', -72.5, 5.5] },
  { x: 89.5, y: 14, r: 7.2, len: 12, name: ['EXIT', 72.5, 5.5] },
  { x: -121, y: 77, r: 7.6, len: 17, name: ['BBAL', -100, 76.4] },
  { x: 121, y: 77, r: 7.6, len: 17, name: ['SOC', 100, 76.4] },
] as const;

/** The display: its frame, the glass in it, the row of lights above and the flag lights beside. */
export const DISPLAY = { x: 61, bottom: -1, top: 75, glassX: 47.5, glassBottom: 5, glassTop: 58.5 } as const;
export const SHIFT_LIGHTS = Array.from({ length: 15 }, (_, i) => ({ x: (i - 7) * 6.2, y: 66.8, r: 2.1 }));
export const FLAG_LIGHTS = [-1, 1].flatMap((s) => [48, 38, 28].map((y) => ({ x: s * 54.6, y, r: 2.3 })));

/** The bolts that hold the plate on. */
export const BOLTS: readonly [number, number][] = [
  [-52, 79], [52, 79], [-82, 53], [82, 53], [-80, -3], [80, -3], [-84, -72], [84, -72], [-17, -14.5], [17, -14.5],
];

/** A point on the grip's spine: x, y, and half its width across the wheel and fore and aft. */
export const GRIP: readonly [x: number, y: number, across: number, deep: number][] = [
  [106, 73, 8, 8.5],
  [116, 57, 13, 14.5],
  [122.5, 33, 16, 18.5],
  [124, 6, 16.4, 19],
  [122.5, -22, 16.4, 18.8],
  [116.5, -48, 15, 17],
  [104, -69, 11, 12.5],
  [92, -78, 7.5, 7],
];
/** The grips sit about the middle of the plate and not on its face. */
export const GRIP_Z = -4;

/** Where a shift paddle hinges, for the driver's right one. */
export const PADDLE_HINGE = { x: 34, y: 14, z: -36 } as const;
