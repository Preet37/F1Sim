import type { Random } from './motion';

/**
 * A letter from somebody who is eleven. One pen stroke after another: the
 * alphabet below is only the letters the words need.
 */

/** Yours, from eleven years ago, and the one that comes for you at the end. */
export type Writer = 'you' | 'next';
const LETTERS: Record<Writer, { words: string[]; ink: string; paint: string }> = {
  you: { words: ['Dear Miss Kestrel,', 'I am eleven. I am very', 'good in the rain, and', 'I am not scared', 'of corners.'], ink: '#22407c', paint: 'rgba(38,105,170,.75)' },
  next: { words: ['Dear Nineteen,', 'I am eleven. I am quite', 'good in the rain. I have', 'written to seven teams', 'so far. Please write', 'back even if it is no.'], ink: '#3a3f4a', paint: 'rgba(214,92,40,.78)' },
};

/** Points across and up. The line is 0, small letters reach 1, tall ones 2. A bar lifts the pen. */
const PEN: Record<string, [width: number, path: string]> = {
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

/** Draws the page: lined paper, folded once each way, and a car in the space at the bottom. */
export function drawLetter(c: HTMLCanvasElement, r: Random, by: Writer = 'you'): void {
  const { words, ink, paint } = LETTERS[by];
  const g = c.getContext('2d')!, W = c.width, H = c.height, u = W / 512, wob = (k: number): number => (r() - 0.5) * k * u;
  g.fillStyle = '#efe9da'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,95,60' : '255,255,255'},${0.02 + r() * 0.04})`; g.fillRect(r() * W, r() * H, (1 + r() * 5) * u, (1 + r() * 2) * u); }
  g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(96,140,190,.42)';
  for (let y = 92 * u; y < H - 20 * u; y += 46 * u) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + wob(1)); g.stroke(); }
  g.strokeStyle = 'rgba(205,90,90,.42)'; g.beginPath(); g.moveTo(58 * u, 0); g.lineTo(58 * u, H); g.stroke();
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink;
  words.forEach((line, row) => {
    let x = (row === 0 ? 72 : 78) * u + wob(8); const base = (92 + 46 * (row === 0 ? 0 : row + 0.98)) * u, size = 15.2 * u;
    let drift = 0;
    for (const ch of line) {
      if (ch === ' ') { x += size * (0.66 + r() * 0.3); continue; }
      const [w, path] = PEN[ch], k = 0.92 + r() * 0.2, slope = 0.06 + (r() - 0.5) * 0.12; drift = drift * 0.7 + wob(3);
      for (const part of path.split('|')) { g.lineWidth = (2.3 + r() * 0.7) * u; trace(g, part.split(' ').map((p) => { const [px, py] = p.split(',').map(Number); return [x + (px + py * slope) * size * k + wob(1), base + drift - py * size * k * (py > 1 ? 0.92 : 1) + wob(1)]; })); }
      x += size * (w * k + 0.22 + r() * 0.08);
    }
  });
  // The car: side on, all its wheels the same, going fast. It has a number.
  g.save(); g.translate(120 * u, H - 128 * u); g.scale(u, u);
  const pen = (colour: string, width: number, ...pts: [number, number][]): void => { g.strokeStyle = colour; g.lineWidth = width; trace(g, pts.map(([x, y]) => [x + (r() - 0.5) * 2, y + (r() - 0.5) * 2])); };
  for (let i = 0; i < 26; i++) pen(paint, 4, [64 + i * 7, 44 + r() * 5 - (i < 14 ? i * 0.6 : 8 - (i - 14) * 1.2)], [60 + i * 7, 66 + r() * 3]);
  pen('#26324a', 3, [30, 66], [90, 68], [200, 68], [286, 66]); pen('#26324a', 3, [50, 44], [92, 40], [128, 24], [150, 26], [168, 42], [232, 52], [290, 60]); pen('#26324a', 3, [34, 14], [34, 40], [44, 66]); pen('#26324a', 4, [18, 14], [34, 13], [56, 14]); pen('#26324a', 4, [262, 70], [284, 72], [306, 70]);
  pen('#26324a', 3, [134, 25], [136, 10], [150, 10], [154, 26]);
  for (const x of [72, 236]) { for (const q of [22, 9]) { g.strokeStyle = '#20242c'; g.lineWidth = q > 10 ? 6 : 3; g.beginPath(); g.ellipse(x + (r() - 0.5) * 2, 72, q, q * (0.95 + r() * 0.1), 0.2, 0, 6.6); g.stroke(); } }
  for (const y of [22, 38, 54]) pen('rgba(38,50,74,.8)', 2.5, [-56 - r() * 14, y], [-10, y + 1]);
  g.strokeStyle = '#fff'; g.lineWidth = 3; trace(g, [[186, 50], [198, 48], [190, 62]]);
  g.restore();
  // Folded in four, a long time ago.
  for (const [x0, y0, x1, y1] of [[0, H / 2, W, H / 2], [W / 2, 0, W / 2, H]]) { const v = x0 === x1, f = v ? g.createLinearGradient(x0 - 7 * u, 0, x0 + 7 * u, 0) : g.createLinearGradient(0, y0 - 7 * u, 0, y0 + 7 * u); f.addColorStop(0, 'rgba(90,70,40,0)'); f.addColorStop(0.45, 'rgba(90,70,40,.20)'); f.addColorStop(0.55, 'rgba(255,255,255,.35)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; if (v) g.fillRect(x0 - 7 * u, 0, 14 * u, H); else g.fillRect(0, y0 - 7 * u, W, 14 * u); void y1; }
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(120,90,40,0)'); v.addColorStop(1, 'rgba(120,90,40,.16)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}
