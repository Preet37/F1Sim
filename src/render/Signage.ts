import * as THREE from 'three';

/**
 * Trackside signage: advertising hoardings, the start/finish gantry, and distance
 * markers.
 *
 * This is the highest-value-per-triangle addition to the whole renderer. A real
 * circuit is lined, continuously, with brightly-coloured boards, and they do two
 * things at once: they tell you instantly that you are looking at a racing
 * circuit rather than a grey road, and they are the strongest speed cue in the
 * scene, because they stream past at a rate the eye can measure. An empty barrier
 * gives the eye nothing to clock progress against.
 *
 * All the artwork is generated into a canvas at runtime. Nothing is downloaded and
 * no third-party marks are used: the board designs are original, in the visual
 * language of racing signage (flat saturated colour fields, heavy condensed type),
 * with invented brand names.
 */

/**
 * Invented sponsor names, styled the way racing signage actually looks.
 *
 * The colours are deliberately a stop or two off full saturation. Trackside
 * boards are printed vinyl seen at a distance under sky light, and pure primary
 * fills — which is what the first version used — clear the bloom threshold on a
 * bright day and turn the whole barrier into a glowing rainbow strip. Muted,
 * they read as printed board, which is what they are.
 */
const BRANDS: { text: string; bg: string; fg: string; accent?: string }[] = [
  { text: 'VELOCITÀ', bg: '#a01527', fg: '#f2ecec' },
  { text: 'AXION FUELS', bg: '#122740', fg: '#d9b44a' },
  { text: 'KRONOS', bg: '#d5d7da', fg: '#141719' },
  { text: 'HYPERDRIVE', bg: '#14757a', fg: '#0a2226' },
  { text: 'NORDVEK', bg: '#20386f', fg: '#e6ecf5' },
  { text: 'TITAN TYRES', bg: '#16181c', fg: '#c9a92c' },
  { text: 'AERONOVA', bg: '#b85416', fg: '#1c1409' },
  { text: 'SPECTRA', bg: '#552b70', fg: '#d3bce0' },
  { text: 'MERIDIAN BANK', bg: '#14522f', fg: '#d3e8dc' },
  { text: 'PULSE ENERGY', bg: '#c9a92c', fg: '#1c1806' },
  { text: 'CARBIDE', bg: '#2b3038', fg: '#8db4d4' },
  { text: 'ORBITAL', bg: '#8f1826', fg: '#e6d2d5' },
];

/** Brands in the picture, one under the other. */
export const HOARDING_BRANDS = BRANDS.length;

/** One board, metres. Its picture has the same shape, so that no letter is pulled wide. */
export const BOARD_HEIGHT_M = 1.05;
export const BOARD_WIDTH_M = 6.3;

/**
 * How much barrier one brand has before the next, metres.
 *
 * It was two boards of 2.8 metres, twelve colours in turn: a strip of confetti
 * with names too small to read. Barrier is sold by the straight, and one name
 * marching past at an even pace is also the best measure of speed there is.
 */
export const BRAND_RUN_M = 57;

/** What is left off a brand's band at its top and foot, of its height, so that far off no neighbour shows. */
export const HOARDING_INSET = 0.02;

/** Every brand's board, one band each. It repeats along the barrier. */
export function makeHoardingTexture(quality: 'low' | 'high' = 'high'): THREE.Texture {
  const w = quality === 'high' ? 1024 : 512, h = w / 6;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = Math.round(h * BRANDS.length);
  const ctx = canvas.getContext('2d')!;
  BRANDS.forEach((brand, i) => {
    const y = i * h;
    ctx.fillStyle = brand.bg;
    ctx.fillRect(0, y, w, h);
    // One accent and one name, as large as the board takes. That is all a board has on it.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, w, h);
    ctx.clip();
    ctx.fillStyle = brand.fg;
    ctx.beginPath();
    for (const [x, wide] of [[0.012, 0.022], [0.043, 0.009]]) {
      ctx.moveTo(w * (x + 0.024), y); ctx.lineTo(w * (x + wide + 0.024), y);
      ctx.lineTo(w * (x + wide), y + h); ctx.lineTo(w * x, y + h);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = Math.round(h * 0.8);
    const font = (): void => { ctx.font = `900 ${size}px "Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif`; };
    for (font(); ctx.measureText(brand.text).width > w * 0.84 && size > h * 0.3; font()) size -= 2;
    ctx.fillStyle = brand.fg;
    ctx.fillText(brand.text, w * 0.535, y + h * 0.54);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  // Seen almost edge-on down every straight, where anything less boils.
  tex.anisotropy = 16;
  return tex;
}

/** Texture for the start/finish gantry fascia. */
export function makeGantryTexture(circuitName: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1017';
  ctx.fillRect(0, 0, 1024, 128);

  // Chequered bands at each end, as most start gantries carry.
  const sq = 16;
  for (let bx of [0, 1024 - sq * 6]) {
    for (let y = 0; y < 128; y += sq) {
      for (let x = 0; x < sq * 6; x += sq) {
        const on = ((x / sq) + (y / sq)) % 2 === 0;
        ctx.fillStyle = on ? '#f2f2f2' : '#15181e';
        ctx.fillRect(bx + x, y, sq, sq);
      }
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 76px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(circuitName.toUpperCase(), 512, 62, 790);

  ctx.fillStyle = '#35d0e0';
  ctx.fillRect(sq * 6, 118, 1024 - sq * 12, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/** A braking board, metres each way, and how far over the ground its lower edge is: above a car. */
export const MARKER_M = 1.5;
export const MARKER_FOOT_M = 2.45;

/** Distance-marker boards for the approach to a corner: 150, 100 and 50, one under the other. */
export function makeMarkerTexture(): THREE.Texture {
  const w = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = w * 3;
  const ctx = canvas.getContext('2d')!;
  ['150', '100', '50'].forEach((label, i) => {
    const y = i * w;
    ctx.fillStyle = '#e9eaec';
    ctx.fillRect(0, y, w, w);
    // One bar for each fifty metres left, for whoever cannot read the number yet.
    ctx.fillStyle = '#c8102e';
    const bars = 3 - i, wide = 0.22, gap = 0.06, from = 0.5 - (bars * wide + (bars - 1) * gap) / 2;
    for (let k = 0; k < bars; k++) ctx.fillRect(w * (from + k * (wide + gap)), y + w * 0.77, w * wide, w * 0.13);
    ctx.fillStyle = '#101216';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = w * 0.66;
    const font = (): void => { ctx.font = `900 ${size}px "Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif`; };
    for (font(); ctx.measureText(label).width > w * 0.9; font()) size -= 2;
    ctx.fillText(label, w / 2, y + w * 0.42);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}
