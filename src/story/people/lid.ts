import * as THREE from 'three';
import { visorOf, type HelmetDesign } from '../../career/Identity';
import { pattern } from '../../ui/people/Portrait';

/**
 * The helmet. Across the picture is the bearing, straight ahead in the middle;
 * up it is the height, and the bottom sixteenth is the lining. The shape of the
 * opening is the one `helmet()` in `tools/people/outfits.py` cuts.
 */

const W = 1024, H = 512, LINING = 0.06;
const step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** What the driver of the story wears until somebody says otherwise. */
export const PLAIN_LID: HelmetDesign = { family: 'blade', base: 0x0e3b5c, stripe: 0x8fd6ff, trim: 0xf2f3f5, visor: 'dark' };

/** The number on the back of it, and nothing else that needs reading. */
function numbered(g: CanvasRenderingContext2D, design: HelmetDesign, number: string): void {
  g.fillStyle = '#' + design.trim.toString(16).padStart(6, '0'); g.font = '800 88px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [0, W]) { g.save(); g.translate(x, H * (1 - (LINING + (1 - LINING) * 0.40))); g.scale(0.8, 1); g.fillText(number, 0, 0); g.restore(); }
}

export function paintLid(design: HelmetDesign, number = ''): { map: THREE.Texture; rough: THREE.Texture } {
  if (typeof document === 'undefined') return { map: new THREE.Texture(), rough: new THREE.Texture() };
  const sheet = (): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')!]; };
  const [a, ga] = sheet(), [b, gb] = sheet(), colour = ga.createImageData(W, H), rough = gb.createImageData(W, H);
  const base = rgb(design.base), stripe = rgb(design.stripe), trim = rgb(design.trim), glass = rgb(parseInt(visorOf(design.visor).fill.slice(1), 16));
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = (px + 0.5) / W, v = 1 - (py + 0.5) / H, k = (py * W + px) * 4, t = u * 2 - 1, wide = Math.abs(t) * Math.PI, el = Math.max(0, (v - LINING) / (1 - LINING)), y = -0.140 + 0.268 * Math.sin(Math.PI / 2 * el);
    const top = 0.046 - 0.012 * step(0.5, 1.3, wide), low = -0.040 + 0.012 * step(0.4, 1.3, wide);
    /** Metres inside the opening, less than nothing outside it. */
    const inside = Math.min(top - y, y - low, (1.30 - wide) * 0.13), visor = step(-0.0008, 0.0008, inside), seal = step(-0.0052, -0.0040, inside) * (1 - visor), ring = step(-0.0085, -0.0073, inside) * (1 - seal) * (1 - visor);
    const [on, line] = pattern(design.family, t, el), lining = v < LINING ? 1 : 0, vent = step(0.0052, 0.0040, Math.abs(y + 0.092)) * step(0.62, 0.56, wide) * step(0.05, 0.07, wide);
    const strip = visor * step(0.0135, 0.0125, top - y);
    for (let c = 0; c < 3; c++) {
      let x = base[c] + (stripe[c] - base[c]) * on; x += (trim[c] - x) * Math.max(line, ring); x += (glass[c] - x) * visor; x += (base[c] * 0.55 - x) * strip * 0.9; x += (12 - x) * Math.max(seal, vent, lining); colour.data[k + c] = x;
    }
    colour.data[k + 3] = rough.data[k + 3] = 255;
    rough.data[k + 1] = 255 * Math.max(visor * 0.05 + (1 - visor) * 0.26, Math.max(seal, vent) * 0.7, lining * 0.95); rough.data[k + 2] = 0;
  }
  ga.putImageData(colour, 0, 0); gb.putImageData(rough, 0, 0); if (number) numbered(ga, design, number);
  const picture = (c: HTMLCanvasElement, space: string): THREE.Texture => { const t = new THREE.CanvasTexture(c); t.colorSpace = space as THREE.ColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  return { map: picture(a, THREE.SRGBColorSpace), rough: picture(b, THREE.NoColorSpace) };
}

export function lidMaterial(design: HelmetDesign, number?: number | string): THREE.Material {
  const { map, rough } = paintLid(design, String(number ?? '')), m = new THREE.MeshPhysicalMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5 });
  m.addEventListener('dispose', () => { map.dispose(); rough.dispose(); }); return m;
}
