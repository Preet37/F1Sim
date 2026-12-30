import type { Random } from './motion';

/**
 * A letter from somebody who is eleven. One pen stroke after another: the
 * alphabet below is only the letters the words need.
 */

/** What is on a page: the lines as they are read out in the scene, the ink, and the drawing underneath. */
export interface Page {
  /** The first line is who it is to. */
  words: string[];
  /** Under the drawing, at the very end. */
  foot?: string[];
  ink: string; paint: string;
  sketch?: 'car' | 'twenty' | 'tyre' | 'tyres';
  /** Written by somebody who has done it all their life: small, sloping and steady. */
  grown?: boolean;
  /** The colour of the paper, when it is not a page out of an exercise book. */
  paper?: string;
}
/** Yours, from eleven years ago. */
export const YOURS: Page = { words: ['Dear Miss Kestrel,', 'I am eleven. I am very', 'good in the rain, and', 'I am not scared', 'of corners.'], ink: '#22407c', paint: 'rgba(38,105,170,.75)', sketch: 'car' };

/** Points across and up. The line is 0, small letters reach 1, tall ones 2. A bar lifts the pen. */
const PEN: Record<string, [width: number, path: string]> = {
  A: [1.3, '.05,0 .3,1 .62,2|.62,2 .85,1.1 1.15,0|.25,.75 .6,.78 .98,.74'], B: [1.15, '.1,0 .12,1 .1,2|.1,2 .75,1.95 .8,1.3 .3,1.08 .12,1.05|.12,1.05 .85,1.05 1,.3 .6,.02 .1,0'], C: [1.2, '1.05,1.6 .7,2.02 .15,1.6 .1,.5 .6,-.05 1.08,.4'], E: [1.05, '.12,0 .1,1 .12,2|.12,2 .5,2 .92,1.98|.12,1.05 .45,1.05 .78,1.04|.12,0 .5,.02 .95,0'], F: [1, '.12,0 .1,1 .12,2|.12,2 .5,2 .92,1.98|.12,1.05 .45,1.05 .78,1.04'], G: [1.25, '1.05,1.6 .7,2.02 .15,1.6 .1,.5 .6,-.05 1.05,.25 1.08,.85|.7,.88 .9,.87 1.1,.86'], H: [1.25, '.12,0 .1,1 .12,2|1.08,0 1.06,1 1.08,2|.12,1.02 .6,1.04 1.06,1'], L: [.95, '.12,2 .1,1 .12,0|.12,0 .5,.02 .85,0'], O: [1.3, '.65,2 .15,1.8 .1,.6 .6,0 1.12,.4 1.15,1.5 .7,2 .55,1.98'], R: [1.2, '.1,0 .12,1 .1,2|.1,1.98 .8,1.95 .95,1.45 .6,1.02 .12,1|.45,1 .75,.5 1.08,0'], S: [1.05, '.92,1.7 .5,2.05 .15,1.65 .5,1.1 .92,.6 .55,-.05 .1,.35'], T: [1.1, '.55,2 .54,1 .56,0|.05,2 .55,2 1.05,1.97'], U: [1.2, '.12,2 .1,.6 .55,-.05 1.02,.5 1.05,2'], W: [1.6, '.08,2 .22,1 .4,0|.4,0 .6,.8 .78,1.5|.78,1.5 .95,.7 1.12,0|1.12,0 1.3,1 1.48,2'], Y: [1.1, '.08,2 .3,1.5 .55,1|1.02,2 .75,1.4 .5,.6 .45,0'],
  j: [.5, '.3,1 .3,0 .2,-.8 -.05,-.75|.3,1.45 .34,1.5'], p: [.95, '.1,1 .1,0 .12,-.95|.12,.75 .4,1.02 .78,.75 .75,.25 .4,0 .12,.2'], x: [.85, '.08,1 .4,.5 .72,0|.7,1 .4,.5 .06,0'], z: [.85, '.1,1 .4,1 .7,1|.7,1 .4,.5 .08,0|.08,0 .4,0 .74,.02'], '?': [.85, '.1,1.55 .35,2.05 .75,1.7 .5,1.15 .38,.95 .38,.6|.38,.05 .42,.1'], "'": [.3, '.15,2 .15,1.85 .1,1.65'], '-': [.7, '.1,.55 .3,.56 .55,.55'],
  D: [1.3, '.1,0 .1,1 .1,2|.1,2 .7,1.9 1.1,1.4 1.1,.6 .7,.1 .1,0'], M: [1.6, '.1,0 .15,1 .2,2|.2,2 .5,1.2 .8,.6|.8,.6 1.1,1.3 1.35,2|1.35,2 1.4,1 1.45,0'], K: [1.2, '.1,0 .1,1 .1,2|1,1.95 .5,1.4 .12,.95|.3,1.1 .7,.5 1.1,0'], N: [1.4, '.15,0 .15,1 .18,2|.18,2 .6,1 1.15,.02|1.15,.02 1.17,1 1.2,2'], P: [1.15, '.1,0 .12,1 .1,2|.1,1.98 .8,1.95 .95,1.45 .6,1 .12,1'], I: [.7, '.35,0 .35,1 .35,2|.05,2 .35,2 .65,1.97|.05,0 .35,.02 .65,0'],
  b: [.95, '.12,2 .1,1 .12,0|.12,.6 .4,1 .75,.75 .75,.25 .4,0 .12,.2'], k: [.85, '.12,2 .1,1 .12,0|.65,1 .35,.7 .14,.5|.3,.6 .5,.3 .72,0'], q: [1, '.8,.85 .5,1 .15,.75 .1,.3 .4,.05 .7,.25 .8,.7|.82,1 .8,0 .82,-.9 1,-.7'], u: [.95, '.1,1 .1,.3 .4,0 .7,.3 .75,1|.75,1 .76,.4 .85,0'], w: [1.25, '.05,1 .2,.4 .35,0|.35,0 .5,.5 .6,.85|.6,.85 .7,.4 .85,0|.85,0 1,.5 1.15,1'],
  a: [1, '.8,.85 .5,1 .15,.75 .1,.3 .4,0 .7,.2 .8,.6|.8,1 .78,.4 .9,.02'], c: [.9, '.8,.8 .5,1 .15,.75 .1,.3 .4,0 .8,.2'], d: [1, '.8,.8 .5,1 .15,.75 .1,.3 .4,0 .7,.2 .8,.6|.82,2 .8,1 .85,0'], e: [.95, '.1,.5 .5,.52 .8,.65 .6,1 .3,.95 .1,.5 .2,.1 .5,0 .85,.2'],
  f: [.75, '.8,1.8 .55,2 .35,1.7 .33,.8 .32,0|.05,1 .35,1.02 .7,1'], g: [1, '.8,.85 .5,1 .15,.75 .1,.3 .4,.05 .7,.25 .8,.7|.82,1 .8,0 .75,-.7 .4,-.95 .1,-.7'], h: [.95, '.1,2 .1,1 .1,0|.12,.6 .4,1 .7,.85 .75,.4 .78,0'], i: [.45, '.2,1 .2,.5 .22,0|.2,1.45 .24,1.5'], l: [.45, '.2,2 .2,1 .25,0'],
  m: [1.4, '.1,1 .1,.5 .1,0|.12,.6 .35,1 .6,.8 .62,0|.64,.6 .9,1 1.15,.8 1.2,0'], n: [.95, '.1,1 .1,.5 .1,0|.12,.6 .4,1 .7,.85 .75,.4 .78,0'], o: [.95, '.45,1 .12,.75 .1,.3 .4,0 .75,.25 .8,.7 .5,1 .4,.98'], r: [.75, '.1,1 .1,.5 .12,0|.12,.55 .3,.9 .65,.95'], s: [.85, '.7,.85 .4,1 .15,.8 .4,.52 .7,.3 .45,0 .1,.12'],
  t: [.7, '.35,1.7 .33,.8 .38,.1 .65,.05|.05,1.1 .35,1.1 .65,1.12'], v: [.85, '.05,1 .25,.5 .4,0|.4,0 .55,.5 .78,1'], y: [.85, '.08,1 .25,.5 .42,.1|.8,1 .55,.2 .3,-.6 .1,-.9'], '.': [.4, '.15,.02 .2,.06'], ',': [.4, '.2,.08 .2,-.1 .08,-.3'],
};

function trace(g: CanvasRenderingContext2D, pts: [number, number][]): void {
  g.beginPath(); g.moveTo(...pts[0]);
  if (pts.length === 2) g.lineTo(...pts[1]);
  for (let i = 1; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; const last = i === pts.length - 2; g.quadraticCurveTo(a[0], a[1], last ? b[0] : (a[0] + b[0]) / 2, last ? b[1] : (a[1] + b[1]) / 2); }
  g.stroke();
}

/** Whether every letter of it can be written. For a check. */
export const writable = (words: readonly string[]): boolean => words.every((l) => [...l].every((c) => c === ' ' || c in PEN));

/** What is read out, on lines as wide as the page is for this size of hand. */
export function wrapped(text: string, most: number): string[] {
  const out: string[] = ['']; for (const w of text.split(' ')) { const last = out[out.length - 1]; if (last && last.length + 1 + w.length > most) out.push(w); else out[out.length - 1] = last ? last + ' ' + w : w; } return out;
}

/** Draws the page: lined paper, folded once each way, and what else there was to show in the space at the bottom. */
export function drawLetter(c: HTMLCanvasElement, r: Random, page: Page): void {
  const { words, ink, paint, grown } = page, small = words.some((l) => l.length > 23);
  const g = c.getContext('2d')!, W = c.width, H = c.height, u = W / 512, wob = (k: number): number => (r() - 0.5) * k * u * (grown ? 0.4 : 1), step = small ? 37 : 46;
  plainPaper(g, r, W, H); if (page.paper) { g.globalCompositeOperation = 'multiply'; g.fillStyle = page.paper; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(96,140,190,.42)';
  for (let y = 92 * u; y < H - 20 * u; y += step * u) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + wob(1)); g.stroke(); }
  if (!grown) { g.strokeStyle = 'rgba(205,90,90,.42)'; g.beginPath(); g.moveTo(58 * u, 0); g.lineTo(58 * u, H); g.stroke(); }
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink;
  const write = (line: string, x: number, base: number, size: number): void => {
    let drift = 0;
    for (const ch of line) {
      if (ch === ' ') { x += size * (0.66 + r() * 0.3); continue; }
      const [w, path] = PEN[ch] ?? PEN['-'], k = 0.92 + r() * 0.2, slope = (grown ? 0.24 : 0.06) + (r() - 0.5) * (grown ? 0.04 : 0.12); drift = drift * 0.7 + wob(3);
      for (const part of path.split('|')) { g.lineWidth = (2.3 + r() * 0.7) * u * (small ? 0.9 : 1); trace(g, part.split(' ').map((p) => { const [px, py] = p.split(',').map(Number); return [x + (px + py * slope) * size * k + wob(1), base + drift - py * size * k * (py > 1 ? 0.92 : 1) + wob(1)]; })); }
      x += size * (w * k + 0.22 + r() * 0.08);
    }
  }, size = (small ? 12.4 : 15.2) * u;
  words.forEach((line, row) => write(line, (row === 0 ? 72 : 78) * u + wob(8), (92 + step * (row === 0 ? 0 : row + (small ? 0 : 0.98))) * u, size));
  (page.foot ?? []).forEach((line, i, all) => write(line, 74 * u + wob(6), H - (26 + 40 * (all.length - 1 - i)) * u, size));
  if (!page.sketch) { folded(g, W, H); return; }
  g.save(); g.translate(120 * u, H - (128 + (page.foot ? 40 * page.foot.length : 0)) * u); g.scale(u, u);
  const pen = (colour: string, width: number, ...pts: [number, number][]): void => { g.strokeStyle = colour; g.lineWidth = width; trace(g, pts.map(([x, y]) => [x + (r() - 0.5) * 2, y + (r() - 0.5) * 2])); };
  const ring = (x: number, y: number, q: number, width: number): void => { g.strokeStyle = '#20242c'; g.lineWidth = width; g.beginPath(); g.ellipse(x + (r() - 0.5) * 2, y, q, q * (0.95 + r() * 0.1), 0.2, 0, 6.6); g.stroke(); };
  if (page.sketch === 'car') {
    // Side on, all its wheels the same, going fast. It has a number.
    for (let i = 0; i < 26; i++) pen(paint, 4, [64 + i * 7, 44 + r() * 5 - (i < 14 ? i * 0.6 : 8 - (i - 14) * 1.2)], [60 + i * 7, 66 + r() * 3]);
    pen('#26324a', 3, [30, 66], [90, 68], [200, 68], [286, 66]); pen('#26324a', 3, [50, 44], [92, 40], [128, 24], [150, 26], [168, 42], [232, 52], [290, 60]); pen('#26324a', 3, [34, 14], [34, 40], [44, 66]); pen('#26324a', 4, [18, 14], [34, 13], [56, 14]); pen('#26324a', 4, [262, 70], [284, 72], [306, 70]);
    pen('#26324a', 3, [134, 25], [136, 10], [150, 10], [154, 26]);
    for (const x of [72, 236]) { ring(x, 72, 22, 6); ring(x, 72, 9, 3); }
    for (const y of [22, 38, 54]) pen('rgba(38,50,74,.8)', 2.5, [-56 - r() * 14, y], [-10, y + 1]);
    g.strokeStyle = '#fff'; g.lineWidth = 3; trace(g, [[186, 50], [198, 48], [190, 62]]);
  } else if (page.sketch === 'twenty') {
    // A number for the front of a kart.
    pen(paint, 5, [92, 2], [150, 0], [214, 3]); pen(paint, 5, [214, 3], [216, 40], [212, 84]); pen(paint, 5, [212, 84], [150, 88], [94, 85]); pen(paint, 5, [94, 85], [90, 44], [92, 2]);
    for (let i = 0; i < 2; i++) { pen(ink, 6, [106, 28], [122, 10], [142, 22], [130, 44], [106, 68]); pen(ink, 6, [106, 70], [124, 68], [144, 70]); pen(ink, 6, [180, 12], [160, 22], [158, 56], [178, 72], [198, 52], [196, 22], [178, 12]); }
  } else {
    const n = page.sketch === 'tyres' ? 4 : 1;
    for (let i = 0; i < n; i++) { const x = n === 1 ? 130 : 20 + i * 74; ring(x, 46, 32, 9); ring(x, 46, 27, 4); ring(x, 46, 12, 3); for (let k = 0; k < 5; k++) pen(paint, 2.5, [x + Math.cos(k * 1.26) * 17, 46 + Math.sin(k * 1.26) * 17], [x + Math.cos(k * 1.26) * 23, 46 + Math.sin(k * 1.26) * 23]); }
    pen('rgba(38,50,74,.7)', 2.5, [-20, 82], [120, 84], [290, 81]);
  }
  g.restore();
  folded(g, W, H);
}

function plainPaper(g: CanvasRenderingContext2D, r: Random, W: number, H: number): void {
  const u = W / 512; g.fillStyle = '#efe9da'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,95,60' : '255,255,255'},${0.02 + r() * 0.04})`; g.fillRect(r() * W, r() * H, (1 + r() * 5) * u, (1 + r() * 2) * u); }
}

/** Folded in four, to go in an envelope. */
function folded(g: CanvasRenderingContext2D, W: number, H: number): void {
  const u = W / 512;
  for (const across of [true, false]) { const at = (across ? H : W) / 2, f = across ? g.createLinearGradient(0, at - 7 * u, 0, at + 7 * u) : g.createLinearGradient(at - 7 * u, 0, at + 7 * u, 0); f.addColorStop(0, 'rgba(90,70,40,0)'); f.addColorStop(0.45, 'rgba(90,70,40,.20)'); f.addColorStop(0.55, 'rgba(255,255,255,.35)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; if (across) g.fillRect(0, at - 7 * u, W, 14 * u); else g.fillRect(at - 7 * u, 0, 14 * u, H); }
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(120,90,40,0)'); v.addColorStop(1, 'rgba(120,90,40,.16)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}

/** The other side of it: nothing, but the writing that comes through when there is light behind. */
export function drawBack(c: HTMLCanvasElement, r: Random, front: CanvasImageSource): void {
  const g = c.getContext('2d')!, W = c.width, H = c.height; plainPaper(g, r, W, H);
  g.save(); g.globalAlpha = 0.10; g.translate(W, 0); g.scale(-1, 1); g.drawImage(front, 0, 0, W, H); g.restore(); folded(g, W, H);
}
