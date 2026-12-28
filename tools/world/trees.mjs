/**
 * Scanned trees -> public/assets/world/trees/: see trees.page.js for what is made.
 *
 *   node tools/world/trees.mjs <downloads> <work> [name...]
 *
 * <downloads>/ph/<asset>/ holds the Poly Haven glTF sets (tools/world/fetch.py).
 * <work> gets raw pictures; pack.py turns them into the files the game reads.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './server.mjs';

const spindle = [0.55, 0.85, 1.0, 1.05, 1.02, 0.95, 0.85, 0.72, 0.56, 0.38, 0.16];
export const TREES = {
  // Broad crowns, the everyday tree of northern Europe and Japan.
  ash: { from: 'jacaranda_tree', solid: 'trunk$', leaf: 'leaves', tall: 15, slim: 0.82, leafTint: [1.08, 1.06, 0.8], clusters: 150, trunk: 320 },
  oak: { from: 'island_tree_01', solid: '^island_tree_01$', leaf: 'leaves', tall: 13, sink: 0.05, slim: 1.02, leafTint: [1.12, 1.16, 0.9], clusters: 120, trunk: 220 },
  // Spruce: the scan is a forest tree, bare below. Its crown is drawn out to the ground.
  spruce: { from: 'fir_tree_01', only: '^NurbsPath001', solid: 'trunk', leaf: 'twig', tall: 20, low: 0.045, crowd: 0.92, droop: 0.16,
    profile: [2.9, 3.35, 3.4, 3.2, 2.95, 2.65, 2.3, 1.9, 1.5, 1.05, 0.55, 0.12], copies: [{ turn: 2.2, wide: 0.94 }], leafTint: [1.05, 1.12, 0.95], clusters: 170, trunk: 80 },
  pine: { from: 'fir_tree_01', only: '^NurbsPath004', solid: 'trunk', leaf: 'twig', tall: 17, leafTint: [1.1, 1.1, 0.9], clusters: 100, trunk: 140 },
  cypress: { from: 'fir_tree_01', only: '^NurbsPath001', solid: 'trunk', leaf: 'twig', tall: 12, low: 0.05, droop: -0.25,
    profile: spindle, copies: [{ turn: 2.2, wide: 0.85 }], leafTint: [0.9, 0.98, 0.85], clusters: 70, trunk: 40 },
  // The Mediterranean and the dry countries.
  umbrella: { from: 'tree_small_02', solid: 'trunk$', leaf: 'leaves', tall: 11, slim: 1.1, leafTint: [1.1, 1.08, 0.86], clusters: 100, trunk: 200 },
  olive: { from: 'island_tree_02', solid: '^island_tree_02$', leaf: 'leaves', tall: 7, sink: 0.03, leafTint: [1.1, 1.12, 1.0], clusters: 100, trunk: 220 },
  palm: { make: 'palm', solid: 'trunk', tall: 11.5, clusters: 90, trunk: 60 },
  // Low planting.
  bush: { from: 'searsia_lucida', only: null, solid: '^$', leaf: 'leaves|lucida', tall: 2.6, clusters: 40, trunk: 0, small: true },
};
const PORT = Number(process.env.PORT ?? 5461);
const FAR = { around: 8, heights: [5, 40], tw: 256, th: 256 };

const [downloads, work, ...names] = process.argv.slice(2);
mkdirSync(work, { recursive: true });
const server = await serve(PORT, downloads);
const browser = await chromium.launch({ args: ['--js-flags=--max-old-space-size=9000'] });
for (const name of names.length ? names : Object.keys(TREES)) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/tools/trees.html`);
  await page.waitForFunction(() => window.ready);
  const t0 = Date.now(), spec = TREES[name];
  const info = await page.evaluate((s) => window.load(s), spec);
  console.log(name, JSON.stringify(info), `${Date.now() - t0} ms`);
  const far = await page.evaluate((f) => window.far(f), FAR);
  const near = await page.evaluate((n) => window.near(n), { clusters: spec.clusters, size: 1024, trunkTris: spec.trunk, bark: spec.bark });
  for (const [k, s] of [['far', far], ['near', near]]) {
    writeFileSync(`${work}/${name}-${k}.rgba`, Buffer.from(s.colour, 'base64'));
    writeFileSync(`${work}/${name}-${k}-n.rgba`, Buffer.from(s.normal, 'base64'));
  }
  writeFileSync(`${work}/${name}.json`, JSON.stringify({
    height: info.height, radius: info.radius, around: FAR.around, heights: FAR.heights, frames: far.frames,
    far: [far.w, far.h], near: [near.w, near.h], trunk: near.trunk, pos: near.pos, nor: near.nor, uv: near.uv, col: near.col, index: near.index,
  }));
  console.log(name, 'near', near.trunk, 'trunk tris,', near.cards, 'cards at', near.scale.toFixed(0), 'px/m', `${Date.now() - t0} ms`);
  await page.close();
}
await browser.close(); server.close();
