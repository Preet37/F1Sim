import * as THREE from 'three';
import { BOLTS, BUTTONS, DISPLAY, FLAG_LIGHTS, GRIP, KNOBS, ROLLERS } from './WheelLayout';

/**
 * The surface of the steering wheel: carbon, rubber, and everything printed on them.
 *
 * One sheet for the whole wheel, so the whole wheel is one draw. Three pictures of the
 * same size: what colour it is, how rough and how metallic, and its relief. The front is
 * laid out in millimetres, seen as the driver sees it.
 */

/** The sheet, as fractions of its side. */
const FRONT = { x: 0, y: 0, w: 0.968, h: 0.594 };
/** What of the wheel the front of the sheet covers, millimetres. */
const FRONT_MM = { x: -150, y: 92, w: 300, h: 184 };
const GRIP_RECT = { x: 0, y: 0.602, w: 0.5, h: 0.2 };
const WEAVE_RECT = { x: 0, y: 0.81, w: 0.293, h: 0.186 };
const WEAVE_MM = { w: 121, h: 77 };
const SWATCH = { x: 0.51, y: 0.61, size: 0.03, across: 15 };

/** Plain materials for sides and backs: [colour, roughness, metalness]. */
const SWATCHES = {
  edge: ['#141518', 0.62, 0], frame: ['#0b0c0e', 0.46, 0], collar: ['#1a1b1f', 0.42, 0.55],
  knob: ['#0d0e10', 0.55, 0], metal: ['#8d9299', 0.34, 1], dark: ['#2a2c31', 0.4, 0.9],
  black: ['#111214', 0.4, 0], white: ['#d9dcdf', 0.4, 0], red: ['#c2241c', 0.4, 0], yellow: ['#d6ae16', 0.4, 0],
  blue: ['#1b61bd', 0.4, 0], green: ['#1b8a4a', 0.4, 0], orange: ['#d65f16', 0.4, 0], purple: ['#6a37ab', 0.4, 0],
  teal: ['#148f8c', 0.4, 0], trim: ['#ffffff', 0.45, 0], rubber: ['#0c0d0f', 0.78, 0], lining: ['#17181b', 0.85, 0],
} as const;
export type WheelSwatchName = keyof typeof SWATCHES;
const NAMES = Object.keys(SWATCHES) as WheelSwatchName[];

export function frontUV(x: number, y: number): [number, number] {
  return [FRONT.x + (x - FRONT_MM.x) / FRONT_MM.w * FRONT.w, 1 - (FRONT.y + (FRONT_MM.y - y) / FRONT_MM.h * FRONT.h)];
}
/** `along` the grip and `round` it, 0..1. */
export function gripUV(along: number, round: number): [number, number] {
  return [GRIP_RECT.x + 0.004 + along * (GRIP_RECT.w - 0.008), 1 - (GRIP_RECT.y + round * GRIP_RECT.h)];
}
/** Bare carbon, from millimetres. */
export function weaveUV(x: number, y: number): [number, number] {
  const f = (v: number): number => Math.abs(((v % 2) + 2) % 2 - 1);
  return [WEAVE_RECT.x + 0.004 + f(x / WEAVE_MM.w) * (WEAVE_RECT.w - 0.008), 1 - (WEAVE_RECT.y + 0.004 + f(y / WEAVE_MM.h) * (WEAVE_RECT.h - 0.008))];
}
export function swatch(name: WheelSwatchName): [number, number] {
  const i = NAMES.indexOf(name);
  return [SWATCH.x + (i % SWATCH.across + 0.5) * SWATCH.size, 1 - (SWATCH.y + (Math.floor(i / SWATCH.across) + 0.5) * SWATCH.size)];
}
/** The swatch nearest a cap's colour, for its sides. */
export function swatchFor(colour: string): WheelSwatchName {
  const c = new THREE.Color(colour), o = new THREE.Color();
  let best: WheelSwatchName = 'black', least = Infinity;
  for (const n of ['black', 'white', 'red', 'yellow', 'blue', 'green', 'orange', 'purple', 'teal'] as const) {
    o.set(SWATCHES[n][0]);
    const d = (o.r - c.r) ** 2 + (o.g - c.g) ** 2 + (o.b - c.b) ** 2;
    if (d < least) { least = d; best = n; }
  }
  return best;
}

const FACE = '"Titillium Web", "Archivo", "Helvetica Neue", Arial, sans-serif';
/** Roughness and metalness, as the material reads them. */
const orm = (rough: number, metal: number): string => `rgb(255,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
const grey = (h: number): string => { const v = Math.round(h * 255); return `rgb(${v},${v},${v})`; };

type Ctx = CanvasRenderingContext2D;
function sheet(side: number): Ctx {
  const c = document.createElement('canvas');
  c.width = c.height = side;
  return c.getContext('2d', { willReadFrequently: false })!;
}

/** A 2/2 twill, four tows by four: each lies over two and under two, one along each time. */
function twill(tow: number, warp: (g: number) => string, weft: (g: number) => string): HTMLCanvasElement {
  const n = Math.max(2, Math.round(tow)), c = document.createElement('canvas');
  c.width = c.height = n * 4;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const over = ((i + j) % 4) < 2;
    // Rounded across the tow, so the light finds the top of each.
    for (let k = 0; k < n; k++) {
      const g = Math.sin((k + 0.5) / n * Math.PI);
      x.fillStyle = over ? warp(g) : weft(g);
      if (over) x.fillRect(i * n + k, j * n, 1, n); else x.fillRect(i * n, j * n + k, n, 1);
    }
  }
  return c;
}
const mix = (a: number[], b: number[], t: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

export interface WheelSheet { map: THREE.Texture; orm: THREE.Texture; relief: THREE.Texture | null }

/** Paints the sheet. `side` is its size in pixels; `trim` the team's colour, for the piping. */
export function printWheel(side: number, trim: number, relief: boolean): WheelSheet {
  const C = sheet(side), M = sheet(side / 2), H = relief ? sheet(side / 2) : null;
  const all: [Ctx, number][] = H ? [[C, side], [M, side / 2], [H, side / 2]] : [[C, side], [M, side / 2]];
  const accent = '#' + new THREE.Color(trim).getHexString();

  C.fillStyle = '#0c0d0f'; C.fillRect(0, 0, side, side);
  M.fillStyle = orm(0.6, 0); M.fillRect(0, 0, side, side);
  if (H) { H.fillStyle = grey(0.5); H.fillRect(0, 0, side, side); }

  // ---- carbon, under the front and on its own
  const mm = side * FRONT.w / FRONT_MM.w;
  const tow = 1.6 * mm;
  const fills = [
    twill(tow, (g) => mix([15, 16, 18], [44, 46, 51], g), (g) => mix([10, 11, 12], [27, 28, 31], g)),
    twill(tow / 2, (g) => mix([255, 120, 0], [255, 86, 0], g), (g) => mix([255, 136, 0], [255, 104, 0], g)),
    twill(tow / 2, (g) => grey(0.48 + 0.03 * g), (g) => grey(0.465 + 0.03 * g)),
  ];
  all.forEach(([x, s], i) => {
    x.save();
    x.fillStyle = x.createPattern(fills[i], 'repeat')!;
    x.fillRect(FRONT.x * s, FRONT.y * s, FRONT.w * s, FRONT.h * s);
    x.fillRect(WEAVE_RECT.x * s, WEAVE_RECT.y * s, WEAVE_RECT.w * s, WEAVE_RECT.h * s);
    x.restore();
  });

  // ---- swatches
  NAMES.forEach((n, i) => {
    const [colour, rough, metal] = SWATCHES[n];
    const at = [SWATCH.x + (i % SWATCH.across) * SWATCH.size, SWATCH.y + Math.floor(i / SWATCH.across) * SWATCH.size];
    C.fillStyle = n === 'trim' ? accent : colour;
    C.fillRect(at[0] * side, at[1] * side, SWATCH.size * side, SWATCH.size * side);
    M.fillStyle = orm(rough, metal);
    M.fillRect(at[0] * side / 2, at[1] * side / 2, SWATCH.size * side / 2, SWATCH.size * side / 2);
  });

  // ---- the front, in millimetres from here on
  for (const [x, s] of all) {
    x.save();
    x.beginPath(); x.rect(FRONT.x * s, FRONT.y * s, FRONT.w * s, FRONT.h * s); x.clip();
    const k = s * FRONT.w / FRONT_MM.w;
    x.setTransform(k, 0, 0, k, FRONT.x * s - FRONT_MM.x * k, FRONT.y * s + FRONT_MM.y * k);
  }
  // Text runs the right way up in a frame whose y goes down, so y is negated by hand.
  const disc = (x: Ctx, cx: number, cy: number, r: number, fill: string): void => { x.fillStyle = fill; x.beginPath(); x.arc(cx, -cy, r, 0, Math.PI * 2); x.fill(); };
  const both = (paint: (x: Ctx, layer: 0 | 1 | 2) => void): void => all.forEach(([x], i) => paint(x, i as 0 | 1 | 2));
  const word = (t: string, cx: number, cy: number, size: number, ink: string, turn = 0, weight = 700, widest = Infinity): void => {
    C.save();
    C.translate(cx, -cy); C.rotate(turn * Math.PI / 180);
    C.font = `${weight} ${size}px ${FACE}`; C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillStyle = ink;
    const w = C.measureText(t).width;
    if (w > widest) C.scale(widest / w, 1);
    C.fillText(t, 0, size * 0.06);
    C.restore();
  };
  /** The dark where something stands on the plate. */
  const contact = (draw: (x: Ctx) => void, blur: number, dark: number): void => {
    C.save();
    C.shadowColor = `rgba(0,0,0,${dark})`; C.shadowBlur = blur * mm; C.shadowOffsetY = 0.5 * mm;
    C.fillStyle = '#08090a'; draw(C); C.fill(); C.fill();
    C.restore();
  };
  const box = (x: Ctx, l: number, b: number, w: number, h: number, r: number): void => { x.beginPath(); x.roundRect(l, -b - h, w, h, r); };

  // The edge of the display's frame, and everything else that stands proud.
  contact((x) => box(x, -DISPLAY.x, DISPLAY.bottom, DISPLAY.x * 2, DISPLAY.top - DISPLAY.bottom, 6), 6, 1);
  for (const b of BUTTONS) contact((x) => { x.beginPath(); x.arc(b.x, -b.y, b.r + 2, 0, 7); }, 3.2, 1);
  for (const k of KNOBS) contact((x) => { x.beginPath(); x.arc(k.x, -k.y, k.dial, 0, 7); }, 3, 1);

  // The frame itself: satin black, a hair lighter at its lip.
  both((x, l) => {
    box(x, -DISPLAY.x, DISPLAY.bottom, DISPLAY.x * 2, DISPLAY.top - DISPLAY.bottom, 6);
    x.fillStyle = l === 0 ? '#0d0e10' : l === 1 ? orm(0.42, 0) : grey(0.5); x.fill();
  });
  // Sockets for the lights.
  for (const f of FLAG_LIGHTS) disc(C, f.x, f.y, f.r + 0.9, '#040405');

  // Names, white out of black, the way a label printer does them.
  const plate = (t: string, cx: number, cy: number, turn: number, size = 3.5): void => {
    C.font = `700 ${size}px ${FACE}`;
    const w = C.measureText(t).width + 2.4;
    both((x, l) => {
      x.save(); x.translate(cx, -cy); x.rotate(turn * Math.PI / 180);
      x.beginPath(); x.roundRect(-w / 2, -size * 0.62, w, size * 1.24, 0.7);
      x.fillStyle = l === 0 ? '#e4e6e8' : l === 1 ? orm(0.55, 0) : grey(0.52); x.fill();
      x.restore();
    });
    word(t, cx, cy, size, '#0b0c0d', turn);
  };
  for (const r of ROLLERS) plate(r.name[0], r.name[1], r.name[2], 0, 3.3);

  // ---- dials
  for (const k of KNOBS) {
    const n = k.marks.length, inner = k.r + 0.6;
    disc(C, k.x, k.y, k.dial, '#08090a');
    disc(M, k.x, k.y, k.dial, orm(0.5, 0));
    const from = -150, step = 300 / (n - 1);
    k.marks.forEach((t, i) => {
      const a = from + i * step, colour = k.sectors[i % k.sectors.length];
      if (n > 6) {
        C.fillStyle = colour;
        C.beginPath();
        const s0 = (a - step * 0.485 - 90) * Math.PI / 180, s1 = (a + step * 0.485 - 90) * Math.PI / 180;
        C.arc(k.x, -k.y, k.dial - 0.7, s0, s1); C.arc(k.x, -k.y, inner, s1, s0, true); C.closePath(); C.fill();
      }
      const q = (inner + k.dial - 0.7) / 2, x = k.x + Math.sin(a * Math.PI / 180) * q, y = k.y + Math.cos(a * Math.PI / 180) * q;
      const long = t.length > 2;
      word(t, x, y, long ? 2.5 : 3.5, k.ink[i % k.ink.length], long ? (Math.abs(a) > 96 ? a + 180 : a) : 0, 700, long ? 7 : 9);
    });
    C.strokeStyle = 'rgba(235,238,240,0.75)'; C.lineWidth = 0.35;
    C.beginPath(); C.arc(k.x, -k.y, k.dial - 0.35, 0, 7); C.stroke();
    // The knob on top of it, and the line that says where it is set.
    disc(C, k.x, k.y, k.r + 0.2, '#0b0c0e'); disc(M, k.x, k.y, k.r + 0.2, orm(0.5, 0));
    C.save();
    C.translate(k.x, -k.y); C.rotate(k.set * Math.PI / 180);
    C.fillStyle = '#eef0f2';
    C.beginPath(); C.moveTo(-1.0, -k.r - 0.4); C.lineTo(1.0, -k.r - 0.4); C.lineTo(1.9, k.r * 0.5); C.lineTo(-1.9, k.r * 0.5); C.closePath(); C.fill();
    C.restore();
    plate(k.name[0], k.name[1], k.name[2], k.name[3], 3.5);
  }

  // ---- buttons
  for (const b of BUTTONS) {
    both((x, l) => disc(x, b.x, b.y, b.r + 2.2, l === 0 ? '#16171a' : l === 1 ? orm(0.42, 0.5) : grey(0.5)));
    disc(C, b.x, b.y, b.r + 0.35, '#050506');
    disc(C, b.x, b.y, b.r, b.cap);
    disc(M, b.x, b.y, b.r + 0.35, orm(0.34, 0));
    // Lit from inside, a little brighter in the middle.
    const g = C.createRadialGradient(b.x, -b.y, 0, b.x, -b.y, b.r);
    g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
    disc(C, b.x, b.y, b.r, g as unknown as string);
    const size = b.word.length > 2 ? b.r * 0.86 : b.word.length > 1 ? b.r * 1.1 : b.r * 1.5;
    word(b.word, b.x, b.y, size, b.ink, 0, 700, b.r * 1.66);
    if (b.note) word(b.note[0], b.note[1], b.note[2], 3.2, '#dfe2e5', b.note[3] ?? 0);
  }

  // ---- bolts
  for (const [x, y] of BOLTS) {
    disc(C, x, y, 2.3, '#26282c'); disc(M, x, y, 2.3, orm(0.38, 0.9));
    disc(C, x, y, 1.1, '#050506');
    if (H) { disc(H, x, y, 1.2, grey(0.3)); }
  }
  all.forEach(([x]) => x.restore());

  // ---- the grip: along it left to right, round it top to bottom
  for (const [x, s] of all) {
    x.save();
    x.beginPath(); x.rect(GRIP_RECT.x * s, GRIP_RECT.y * s, GRIP_RECT.w * s, GRIP_RECT.h * s); x.clip();
    x.translate(GRIP_RECT.x * s, GRIP_RECT.y * s);
  }
  {
    const w = GRIP_RECT.w * side, h = GRIP_RECT.h * side;
    C.fillStyle = '#101113'; C.fillRect(0, 0, w, h);
    M.fillStyle = orm(0.72, 0); M.fillRect(0, 0, w / 2, h / 2);
    if (H) {
      // Fine moulded grain where the palm goes.
      H.fillStyle = grey(0.5); H.fillRect(0, 0, w / 2, h / 2);
      const p = Math.max(3, side / 340);
      for (let i = 0, row = 0; i < h / 2; i += p * 0.87, row++) for (let j = 0; j < w / 2; j += p) {
        H.fillStyle = grey(0.38);
        H.beginPath(); H.arc(j + (row % 2) * p / 2, i, p * 0.26, 0, 7); H.fill();
      }
    }
    // The seam up the inside, piped in the team's colour, with a row of stitches each side.
    const seam = (v: number, colour: string): void => {
      C.fillStyle = '#050506'; C.fillRect(0, v * h - side * 0.0022, w, side * 0.0044);
      C.fillStyle = colour; C.fillRect(0, v * h - side * 0.0012, w, side * 0.0024);
      if (H) { H.fillStyle = grey(0.24); H.fillRect(0, v * h / 2 - side * 0.0012, w / 2, side * 0.0024); }
      C.fillStyle = '#2c2e33';
      for (let j = 0; j < w; j += side * 0.0052) for (const o of [-1, 1]) C.fillRect(j, v * h + o * side * 0.0046 - side * 0.0005, side * 0.0032, side * 0.0010);
    };
    seam(SEAM, accent);
  }
  all.forEach(([x]) => x.restore());

  const tex = (x: Ctx, colour: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(x.canvas);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(C, true), orm: tex(M, false), relief: H ? tex(slopes(H), false) : null };
}

/** Where round the grip the seam runs, 0..1: up its inside, facing the plate. */
export const SEAM = 0.5;
export const GRIP_COUNT = GRIP.length;

/** Turns heights into a normal map, in place. */
function slopes(h: Ctx): Ctx {
  const n = h.canvas.width, src = h.getImageData(0, 0, n, n), from = new Uint8Array(n * n), d = src.data;
  for (let i = 0; i < n * n; i++) from[i] = d[i * 4];
  for (let y = 0; y < n; y++) {
    const up = (y ? y - 1 : 0) * n, down = (y < n - 1 ? y + 1 : y) * n, row = y * n;
    for (let x = 0; x < n; x++) {
      const dx = (from[row + (x ? x - 1 : 0)] - from[row + (x < n - 1 ? x + 1 : x)]) * 0.020;
      const dy = (from[down + x] - from[up + x]) * 0.020;
      const k = 127 / Math.sqrt(dx * dx + dy * dy + 1), o = (row + x) * 4;
      d[o] = 128 + dx * k; d[o + 1] = 128 + dy * k; d[o + 2] = 128 + k;
    }
  }
  h.putImageData(src, 0, 0);
  return h;
}
