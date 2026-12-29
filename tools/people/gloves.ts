import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { figureOf } from '../../src/story/people';
import { jointed, pieces } from '../../src/story/people/fingers';
import { handsOf } from '../../src/story/people/grasp';

/**
 * Paints the driver's gloves on `you-wear.webp` and its mask. `cast.py` took the
 * palms for the backs, and left smears of the second colour between the fingers.
 * Run it again whenever `cast.py` has made `you`:
 *
 *   npx tsx tools/people/gloves.ts
 */

const OUT = join(process.cwd(), 'public/assets/story/people/'), dir = mkdtempSync(join(tmpdir(), 'gloves-'));
const python = (code: string, ...args: string[]): string => execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\n' + code, ...args], { encoding: 'utf8' });
const read = (file: string): { w: number; h: number; px: Uint8Array } => { const raw = join(dir, 'raw'), [w, h] = python('i = Image.open(sys.argv[1]).convert("RGB"); open(sys.argv[2], "wb").write(i.tobytes()); print(*i.size)', OUT + file, raw).split(' ').map(Number); return { w, h, px: new Uint8Array(readFileSync(raw)) }; };
const write = (file: string, { w, h, px }: { w: number; h: number; px: Uint8Array }, quality: number): void => { const raw = join(dir, 'raw'); writeFileSync(raw, px); python('Image.frombytes("RGB", (int(sys.argv[3]), int(sys.argv[4])), open(sys.argv[2], "rb").read()).save(sys.argv[1], quality=int(sys.argv[5]), method=6)', OUT + file, raw, String(w), String(h), String(quality)); };

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const stored = (x: number): number => Math.round(255 * Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));

const figure = jointed(await figureOf('you')), g = figure.parts.get('wear')!.geometry, rows = figure.header.bones, top = figure.header.team!.top, uv = g.getAttribute('uv'), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), index = g.index!, [left, right] = handsOf(g, rows);
const page = read('you-wear.webp'), mask = read('you-wear-m.webp'), size = page.w, scale = mask.w / size, done = new Float32Array(size * size), root = pieces(g), v = new THREE.Vector3(), n = new THREE.Vector3();

/** What a place on the glove looks like: how light, and how much of the team's two colours. Lengths are in hands, from the wrist to the knuckles. */
function look(x: number, z: number, back: number, finger: number): [light: number, first: number, second: number] {
  // A panel on the back of the hand, with a line round it; the rest is suede, a little lighter where it grips.
  const edge = Math.min(x - 0.16, 0.84 - x, 0.27 - Math.abs(z + 0.06)) * 100, on = smooth(0.10, 0.25, back) * (1 - smooth(0.7, 0.9, finger)), panel = smooth(-0.6, 0.6, edge) * on, line = smooth(-2.8, -2.0, edge) * (1 - smooth(-0.6, 0.4, edge)) * on, seam = Math.exp(-((back / 0.10) ** 2)) * smooth(0.5, 0.9, finger);
  const suede = 0.020 + 0.012 * smooth(-0.35, -0.8, back) * smooth(0.55, 0.8, x) + 0.020 * seam;
  return [suede * (1 - panel - line) + top * (0.62 * panel + 0.66 * line), panel, line];
}

for (const [h, s, flip] of [[left, 'L', -1], [right, 'R', 1]] as const) {
  const r = rows.find((q) => q[0] === 'hand' + s)!, wrist = new THREE.Vector3(r[2] * flip, r[3], r[4]), across = h.curl;
  const digits = new Set(rows.flatMap((q, i) => /^(thumb|index|middle|ring|little)/.test(q[0]) && q[0].endsWith(s) ? [i] : [])), hand = rows.findIndex((q) => q[0] === 'hand' + s), skin = g.getAttribute('skinIndex'), share = g.getAttribute('skinWeight'), tip = rows.findIndex((q) => q[0] === 'middleEnd' + s); let glove = -1; for (let i = 0; i < pos.count; i++) if (skin.getX(i) === tip) { glove = root(i); break; }
  const of = (i: number): number[] => { let f = 0, own = 0; for (let k = 0; k < 4; k++) { const b = skin.getComponent(i, k), w = share.getComponent(i, k); if (digits.has(b)) f += w; if (b === hand || digits.has(b)) own += w; } v.fromBufferAttribute(pos, i).setX(pos.getX(i) * flip).sub(wrist); n.fromBufferAttribute(nor, i).setX(nor.getX(i) * flip); return [uv.getX(i) * size, uv.getY(i) * size, v.dot(h.f) / h.size, v.dot(across) / h.size, -n.dot(h.p), f, own]; };
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => of(index.getX(t + k))); if (a[6] + b[6] + c[6] < 1.5 || Math.min(a[2], b[2], c[2]) < -0.7) continue;
    // The sleeve that is tucked in moves with the hand as well, and is not painted as one.
    if (root(index.getX(t)) !== glove || Math.max(a[2], b[2], c[2]) < 0.02) continue;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-6) continue;
    // Two texels over the edge, so that nothing of the old paint shines in.
    const M = 2.5; for (let y = Math.floor(Math.min(a[1], b[1], c[1]) - M); y <= Math.max(a[1], b[1], c[1]) + M; y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0]) - M); x <= Math.max(a[0], b[0], c[0]) + M; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue; let p = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area, q = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area; const inside = p >= -1e-4 && q >= -1e-4 && p + q <= 1.0001;
      if (!inside) { const P = Math.min(1, Math.max(0, p)), Q = Math.min(1 - P, Math.max(0, q)), dx = a[0] + (b[0] - a[0]) * P + (c[0] - a[0]) * Q - x - 0.5, dy = a[1] + (b[1] - a[1]) * P + (c[1] - a[1]) * Q - y - 0.5; if (dx * dx + dy * dy > M * M) continue; p = P; q = Q; }
      const i = y * size + x, sure = inside ? 1 : 0.5; if (done[i] >= sure) continue; const at = (k: number): number => a[k] + (b[k] - a[k]) * p + (c[k] - a[k]) * q; if (at(2) < 0.03) continue; done[i] = sure;
      const [light, first, second] = look(at(2), at(3), at(4), at(5)); page.px.fill(stored(light), i * 3, i * 3 + 3);
      const j = Math.floor(y * scale) * mask.w + Math.floor(x * scale), half = mask.w * mask.w; mask.px.fill(Math.round(first * 255), j * 3, j * 3 + 3); mask.px.fill(Math.round(second * 255), (j + half) * 3, (j + half) * 3 + 3);
    }
  }
}
write('you-wear.webp', page, 90); write('you-wear-m.webp', mask, 92); rmSync(dir, { recursive: true }); console.log(`${done.reduce((a, x) => a + (x > 0 ? 1 : 0), 0)} texels painted`);
