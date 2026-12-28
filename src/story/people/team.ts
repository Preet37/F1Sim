import * as THREE from 'three';

/**
 * Team clothes. The picture holds the cloth's shading and a second one, in two
 * halves, how much of each place is the team's first colour and how much its
 * second. Names, badges and numbers are written on here, in the game's type.
 */

export interface TeamLook {
  colour: number; accent: number;
  /** As it is written on a shirt. */
  name: string;
  /** On a race suit. */
  number?: number | string;
  /** The sign in the badge. The ring, unless a team has one of its own. */
  mark?: 'ring' | 'chevron';
}

export const KESTREL: TeamLook = { colour: 0x0e3b5c, accent: 0x8fd6ff, name: 'KESTREL', number: 19 };
export const ALBION: TeamLook = { colour: 0xec5406, accent: 0x3c96ff, name: 'ALBION', number: 7, mark: 'chevron' };

interface Print { what: 'name' | 'badge' | 'number'; wide: number; high: number; m: [xu: number, xv: number, yu: number, yv: number, u: number, v: number]; /** In the first colour, on cloth that is not. */ ink?: 'colour' }
export interface TeamCloth { top: number; prints: Print[] }

const LINEAR = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const BYTE = new Uint8ClampedArray(4097).map((_, i) => { const v = i / 4096; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) + 0.5; });
const linear = (c: number): [number, number, number] => [LINEAR[(c >> 16) & 255], LINEAR[(c >> 8) & 255], LINEAR[c & 255]];
const lum = (c: readonly number[]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** Dyed cloth is a little darker and greyer than the same colour on a screen, dark colours most. */
const dyed = (c: number): [number, number, number] => { const a = linear(c), y = lum(a), k = 0.60 + 0.24 * Math.min(1, y / 0.35); return a.map((x) => (x + (y - x) * 0.06) * k) as [number, number, number]; };
const css = (c: readonly number[]): string => `rgb(${c.map((x) => BYTE[Math.round(Math.min(1, x) * 4096)]).join(' ')})`;

/** One line of type, `high` from foot to top, no wider than `wide`. The page is in tenths of a millimetre. */
function write(g: CanvasRenderingContext2D, text: string, wide: number, high: number, ink: string): void {
  const h = high * 1e4, em = h / 0.686; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `800 ${em}px Archivo, sans-serif`;
  if ('fontStretch' in g) (g as { fontStretch: string }).fontStretch = 'expanded';
  const w = g.measureText(text).width, k = Math.min(1, (wide * 1e4) / w); g.save(); g.scale(k, Math.max(k, 0.8)); g.fillText(text, 0, h / 2); g.restore();
}

function badge(g: CanvasRenderingContext2D, look: TeamLook, wide: number): void {
  const k = (wide * 1e4) / 24, a = linear(look.colour); g.save(); g.scale(k, k); g.lineCap = g.lineJoin = 'round';
  g.fillStyle = css(a.map((x) => x * 0.95 + 0.004)); g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.strokeStyle = 'rgb(235 240 245 / 0.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 11.3, 0, 7); g.stroke();
  g.strokeStyle = css(linear(look.accent)); g.lineWidth = 3.2; g.beginPath(); if (look.mark === 'chevron') { g.moveTo(-3, -5.5); g.lineTo(3.5, 0); g.lineTo(-3, 5.5); } else g.arc(0, 0, 6.4, 0, 7); g.stroke(); g.restore();
}

const kept = new Map<string, THREE.Texture>();

/** The clothes of one figure in one team's colours. Kept: the same shirt is not dyed twice. */
export async function teamCloth(key: string, map: THREE.Texture, mask: THREE.Texture, cloth: TeamCloth, look: TeamLook): Promise<THREE.Texture> {
  if (typeof document === 'undefined' || !map.image) return map;
  const id = [key, look.colour, look.accent, look.name, look.number, look.mark].join(' '), had = kept.get(id);
  if (had) return had;
  await Promise.race([document.fonts?.load('800 40px Archivo', look.name), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
  const image = map.image as HTMLImageElement, size = image.width, half = mask.image as HTMLImageElement, read = (img: HTMLImageElement, h: number): [HTMLCanvasElement, CanvasRenderingContext2D, ImageData] => { const c = document.createElement('canvas'); c.width = size; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, size, h); return [c, g, g.getImageData(0, 0, size, h)]; };
  const [canvas, g, page] = read(image, size), shares = read(half, size * 2)[2].data, d = page.data, n = size * size * 4, first = dyed(look.colour).map((x) => x / cloth.top), second = dyed(look.accent).map((x) => x / cloth.top);
  for (let i = 0; i < n; i += 4) {
    const a = shares[i] / 255, b = shares[i + n] / 255; if (a + b < 0.02) continue;
    const own = Math.max(0, 1 - a - b); for (let c = 0; c < 3; c++) d[i + c] = BYTE[Math.min(4096, (LINEAR[d[i + c]] * (own + a * first[c] + b * second[c]) * 4096 + 0.5) | 0)];
  }
  g.putImageData(page, 0, 0); const ink = lum(dyed(look.colour)) > 0.42 ? '#15181d' : '#dcdcd9';
  for (const p of cloth.prints) {
    const [xu, xv, yu, yv, u, v] = p.m.map((x) => x * size), text = p.what === 'number' ? String(look.number ?? '') : look.name; if (p.what !== 'badge' && !text) continue;
    g.save(); g.setTransform(xu * 1e-4, xv * 1e-4, -yu * 1e-4, -yv * 1e-4, u, v); if (p.what === 'badge') badge(g, look, p.wide); else { g.globalAlpha = 0.94; write(g, text, p.wide * (p.what === 'name' ? 1.04 : 1), p.high, p.ink ? css(dyed(look.colour)) : ink); } g.restore();
  }
  const t = new THREE.CanvasTexture(canvas); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; kept.set(id, t); return t;
}
