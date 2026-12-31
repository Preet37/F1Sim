import { visorOf, type HelmetDesign } from '../../career/Identity';
import type { DriverFace } from '../../story/people/driver';
import { principalFor } from './Cast';

/**
 * Pictures of people.
 *
 * Faces are rendered ahead of time (`tools/people/portraits.py`) in black
 * clothes. Beside each picture is a second one holding only the light that would
 * fall on the cloth, once for each of a team's two colours, and here that light
 * is given the team's colour and added on. One set of files, every team.
 *
 * A driver is a race suit and a helmet. The helmet comes with a map of where
 * each pixel sits on the shell, so any design the player can make is painted on
 * it here. The drivers on the grid are real people and are never given a face.
 * The player's own driver has one if the player picked it.
 */

/** Where the head is, as shares of the picture: centre x, centre y, half a side. */
const HEAD = { person: [0.5, 0.262, 0.295], arms: [0.5, 0.264, 0.31], raised: [0.5, 0.517, 0.19] } as const;

const LINEAR = new Float32Array(256).map((_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
/** Linear light back to a byte, with a soft top so white cloth keeps its folds. */
const BYTE = new Uint8ClampedArray(2048).map((_, i) => {
  let v = i / 1024;
  if (v > 0.6) v = 0.6 + 0.4 * (1 - Math.exp(-(v - 0.6) / 0.4));
  return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
});
const toByte = (v: number): number => BYTE[Math.min(2047, (v * 1024) | 0)];

type Rgb = [number, number, number];
const rgb = (hex: number): Rgb => [LINEAR[(hex >> 16) & 255], LINEAR[(hex >> 8) & 255], LINEAR[hex & 255]];

function base(): string {
  return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
}

const pixels = new Map<string, Promise<ImageData>>();

function load(file: string): Promise<ImageData> {
  let p = pixels.get(file);
  if (!p) {
    p = new Promise<ImageData>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) { reject(new Error('no canvas')); return; }
        g.drawImage(img, 0, 0);
        resolve(g.getImageData(0, 0, c.width, c.height));
      };
      img.onerror = () => { pixels.delete(file); reject(new Error('missing picture ' + file)); };
      img.src = base() + 'assets/people/' + file + '.webp';
    });
    pixels.set(file, p);
  }
  return p;
}

/** Nobody's team: there is no second picture to dye. */
const OWN_CLOTHES: ReadonlySet<string> = new Set(['mentor', 'manager', 'journalist', 'producer', 'tabloid', 'cub', 'clerk', 'nurse', 'chauffeur', 'simulator', 'sparring']);

const finished = new Map<string, Promise<HTMLCanvasElement>>();
/** Enough for a full grid of drivers and the people around them. */
const KEEP = 48;

function once(key: string, make: () => Promise<HTMLCanvasElement>): Promise<HTMLCanvasElement> {
  let p = finished.get(key);
  if (p) {
    finished.delete(key);
  } else {
    p = make();
    p.catch(() => finished.delete(key));
  }
  finished.set(key, p);
  if (finished.size > KEEP) finished.delete(finished.keys().next().value as string);
  return p;
}

async function paint(file: string, suit: number, accent: number, helmet?: HelmetDesign): Promise<HTMLCanvasElement> {
  const plain = OWN_CLOTHES.has(file);
  const [skin, cloth, shell] = await Promise.all([
    load(file), plain ? null : load(file + '-team'), helmet ? load(file + '-shell') : null,
  ]);
  const { width: w, height: h, data } = skin;
  const out = new ImageData(w, h);
  const o = out.data;
  const a = rgb(suit), b = rgb(accent);
  const lid = helmet && shell ? paintLid(helmet, shell) : null;
  const wide = cloth ? cloth.width : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const alpha = data[i + 3];
      if (alpha === 0) continue;
      let r = LINEAR[data[i]], g = LINEAR[data[i + 1]], bl = LINEAR[data[i + 2]];
      if (cloth) {
        const row = y * wide;
        const l0 = LINEAR[cloth.data[(row + x) * 4]], l1 = LINEAR[cloth.data[(row + x + w) * 4]];
        r += l0 * a[0] + l1 * b[0]; g += l0 * a[1] + l1 * b[1]; bl += l0 * a[2] + l1 * b[2];
        if (lid) {
          const l2 = LINEAR[cloth.data[(row + x + w * 2) * 4]];
          const k = (y * w + x) * 4;
          const visor = lid[k + 3];
          r += l2 * lid[k]; g += l2 * lid[k + 1]; bl += l2 * lid[k + 2];
          if (visor > 0) {
            // Tinted glass colours what it reflects, and a little of what is behind it.
            r = r * (1 - visor) + (r * lid[k] + lid[k] * 0.05) * visor;
            g = g * (1 - visor) + (g * lid[k + 1] + lid[k + 1] * 0.05) * visor;
            bl = bl * (1 - visor) + (bl * lid[k + 2] + lid[k + 2] * 0.05) * visor;
          }
        }
      }
      o[i] = toByte(r); o[i + 1] = toByte(g); o[i + 2] = toByte(bl); o[i + 3] = alpha;
    }
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')?.putImageData(out, 0, 0);
  return c;
}

/** 0 below the edge, 1 above it, soft over `soft`. */
const edge = (d: number, soft: number): number => Math.min(1, Math.max(0, d / soft + 0.5));

/**
 * How much of the pattern's colour, and of its trim, lands at a point on the
 * shell. `t` is the bearing (0 ahead, ±1 behind), `e` the height (0 rim, 1 crown).
 */
export function pattern(family: HelmetDesign['family'], t: number, e: number): [number, number] {
  const side = Math.abs(t);
  /** Distance inside the painted shape, in shell units; the trim runs along its edge. */
  let d = -1;
  switch (family) {
    case 'plain': break;
    case 'centreline': {
      const across = Math.sin(Math.min(side, 1 - side) * Math.PI) * Math.sqrt(Math.max(0, 1 - e ** 3));
      d = 0.17 - across;
      break;
    }
    case 'quarters': d = (t < 0 ? 1 : -1) * (0.5 - Math.abs(side - 0.5)) * 1.1 + (e - 0.55) * 0.55; break;
    case 'chevron': {
      const u = side * 2.1 + Math.abs(e - 0.52) * 1.25 - 0.62;
      d = 0.13 - Math.abs(((u % 0.52) + 0.52) % 0.52 - 0.26);
      if (side < 0.2) d = -1;
      break;
    }
    case 'halo': d = 0.075 - Math.abs(e - 0.80); break;
    case 'blade': d = Math.min(e - (0.10 + side * 0.62), 0.66 + side * 0.10 - e) - 0.02; break;
    case 'starburst': d = Math.cos(t * Math.PI * 9) * 0.10 * (0.35 + (1 - e)) + (e - 0.86) * 0.25; break;
    case 'bands': d = 0.032 - Math.abs(((e + 0.005) % 0.105) - 0.052); if (e > 0.32) d = 0.30 - e; break;
  }
  const inside = edge(d, 0.014);
  const line = family === 'bands' || family === 'starburst' ? 0 : edge(0.018 - Math.abs(d + 0.016), 0.012);
  return [inside, line];
}

/** Colour for every pixel of the shell; the fourth number is how much of it is visor. */
function paintLid(design: HelmetDesign, shell: ImageData): Float32Array {
  const { width: w, height: h, data } = shell;
  const out = new Float32Array(w * h * 4);
  const main = rgb(design.base), stripe = rgb(design.stripe), trim = rgb(design.trim);
  const glass = parseInt(visorOf(design.visor).fill.slice(1), 16);
  const lum = Math.max(...rgb(glass), 0.004);
  const tint = rgb(glass).map((v) => 0.25 + 0.75 * (v / lum)) as Rgb;
  const at = new Float32Array(w * h * 2);
  // The map is stored in bytes, which is a pixel or two of the shell a step.
  // Averaging neighbours takes the steps out, and carries it over the edge.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let n = 0, sx = 0, sy = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const k = ((y + dy) * w + x + dx) * 4;
          if (!data[k] && !data[k + 1]) continue;
          n++; sx += data[k]; sy += data[k + 1];
        }
      }
      if (n) { at[(y * w + x) * 2] = sx / n / 255; at[(y * w + x) * 2 + 1] = sy / n / 255; }
    }
  }
  for (let i = 0; i < w * h; i++) {
    const az = at[i * 2], el = at[i * 2 + 1];
    if (!az && !el) continue;
    const visor = data[i * 4 + 2] / 255;
    const [k, line] = pattern(design.family, az * 2 - 1, el);
    for (let c = 0; c < 3; c++) {
      let v = main[c] + (stripe[c] - main[c]) * k;
      v += (trim[c] - v) * line;
      out[i * 4 + c] = visor > 0.5 ? tint[c] : v;
    }
    out[i * 4 + 3] = visor;
  }
  return out;
}

function show(
  picture: Promise<HTMLCanvasElement>, head: readonly [number, number, number],
  crop: 'figure' | 'face', alt: string | undefined, after?: (g: CanvasRenderingContext2D) => void,
): HTMLElement {
  const c = document.createElement('canvas');
  c.className = 'person-picture ' + crop;
  c.width = crop === 'face' ? 220 : 576;
  c.height = crop === 'face' ? 220 : 648;
  if (alt) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', alt); } else c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'display:block;width:100%;height:100%;object-fit:' + (crop === 'face' ? 'cover' : 'contain')
    + ';object-position:50% 100%';
  picture.then((full) => {
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingQuality = 'high';
    if (crop === 'face') {
      const half = head[2] * full.width;
      g.drawImage(full, head[0] * full.width - half, head[1] * full.height - half, half * 2, half * 2, 0, 0, 220, 220);
    } else {
      g.drawImage(full, 0, 0, c.width, c.height);
    }
    after?.(g);
    c.dataset.ready = '1';
  }, () => { c.dataset.ready = 'missing'; });
  return c;
}

export interface PersonPictureOptions {
  suit?: number;
  accent?: number;
  crop?: 'figure' | 'face';
  alt?: string;
}

/** The file a person is drawn from. `principal:<teamId>` is whoever runs that team. */
export function portraitFile(id: string): string {
  return id.startsWith('principal:') ? principalFor(id.slice(10)).portrait : id;
}

/** Somebody who is not a driver. Fills its parent. */
export function personPicture(id: string, opts: PersonPictureOptions = {}): HTMLElement {
  const file = portraitFile(id);
  const { suit = 0x39424f, accent = 0xdfe3e8 } = opts;
  return show(once(file + suit + ':' + accent, () => paint(file, suit, accent)), HEAD.person, opts.crop ?? 'figure', opts.alt);
}

export interface DriverPictureOptions {
  suit: number;
  accent: number;
  number?: number;
  /** The page turns this picture round, so the number is drawn back to front to come out right. */
  mirrored?: boolean;
  pose?: 'arms' | 'raised' | 'desk';
  crop?: 'figure' | 'face';
  alt?: string;
  /** The face the player chose. Only ever theirs. Left out, or null, it is the helmet. */
  face?: DriverFace | null;
}

/** A driver: race suit, and the helmet they designed. Fills its parent. */
export function driverPicture(helmet: HelmetDesign, opts: DriverPictureOptions): HTMLElement {
  const raised = opts.pose === 'raised';
  const file = raised ? 'driver-raised' : 'driver';
  const key = [file, opts.suit, opts.accent, helmet.family, helmet.base, helmet.stripe, helmet.trim, helmet.visor].join(':');
  const crop = opts.crop ?? 'figure';
  const n = opts.number;
  if (opts.face && !raised) {
    const face = opts.face, [w, h] = crop === 'face' ? [220, 220] : [576, 648];
    const own = ['me', crop, opts.suit, opts.accent, n, face.id, face.hair, face.hairColour].join(':');
    // The number is on the suit already, and it is turned round with everything else if the page mirrors it.
    const still = once(own, () => import('./FaceStudio')
      .then((m) => m.photograph(face, { colour: opts.suit, accent: opts.accent, name: '', number: n ?? 0 }, w, h, crop))
      .catch(() => paint(file, opts.suit, opts.accent, helmet)));
    return show(still, [0.5, 0.5, 0.5], crop, opts.alt);
  }
  return show(once(key, () => paint(file, opts.suit, opts.accent, helmet)), raised ? HEAD.raised : HEAD.arms, crop, opts.alt,
    n && !raised && crop === 'figure' ? (g) => stitch(g, n, opts.suit, opts.mirrored === true) : undefined);
}

/** Their number, on the chest where a race suit carries it. */
function stitch(g: CanvasRenderingContext2D, n: number, on: number, mirrored: boolean): void {
  const [r, gr, b] = rgb(on);
  const { width: w, height: h } = g.canvas;
  g.save();
  g.translate(w * 0.355, h * 0.79);
  g.transform(1, -0.06, 0.02, 1, 0, 0);
  if (mirrored) g.scale(-1, 1);
  g.font = `800 ${Math.round(w * 0.075)}px Archivo, Arial, sans-serif`;
  g.textAlign = 'center';
  g.fillStyle = 0.2126 * r + 0.7152 * gr + 0.0722 * b > 0.28 ? 'rgba(16,19,25,0.86)' : 'rgba(255,255,255,0.9)';
  g.fillText(String(n), 0, 0);
  g.restore();
}
