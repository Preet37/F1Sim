/**
 * film/build/car_parts.* -> src/render/car/car.bin: the same car at four levels of detail.
 *
 * Every level is thinned from the full sculpture, not from the level above, to a
 * stated error in metres: how far the surface may move before anyone should see it
 * at the distance that level is drawn from. Positions are 16-bit over 6.4m, which
 * is a tenth of a millimetre. Layout: u32 header length, JSON header, then meshopt streams.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';

await E.ready; await S.ready;
S.useExperimentalFeatures = true;
const root = new URL('../../', import.meta.url);
const pieces = JSON.parse(readFileSync(new URL('film/build/car_parts.json', root)));
const file = readFileSync(new URL('film/build/car_parts.bin', root));
const raw = new Float32Array(file.buffer, file.byteOffset, file.byteLength / 4);

/** error: metres. grain: how much a bent normal counts, metres per unit. only: pieces dropped below this level. */
const LEVELS = [
  { name: 'l0', error: 0.0006, grain: 0.012 },
  { name: 'l1', error: 0.0036, grain: 0.016 },
  { name: 'l2', error: 0.0110, grain: 0.026 },
  { name: 'l3', error: 0.0500, grain: 0.040 },
];
/** Pieces nobody can make out from as far away as the level is used. */
const DROP = {
  l2: new Set(['Antenna', 'Glass', 'gloves', 'steering wheel', 'Plank']),
  l3: new Set(['Antenna', 'Glass', 'gloves', 'steering wheel', 'Plank', 'Fences', 'MirrorArm', 'Headrest', 'NutF', 'NutR', 'BandF', 'BandR', 'drum', 'swan neck']),
};
// The fittings are millimetres across: past the first level they are a few pixels, then none.
const FINE = ['fasteners core', 'fasteners sidepodL', 'fasteners sidepodR', 'cover bolts F', 'cover bolts R', 'wheel buttons', 'wheel dials',
  'shift lights', 'wheel screen', 'paddles', 'harness', 'harness buckle', 'legs', 'collar straps', 'visor pivots', 'flap adjusters', 'exhaust bore', 'wastegates'];
const FITTINGS = [...FINE, 'endplate gills', 'floor stays', 'cover ribs F', 'cover ribs R', 'inlet vanes L', 'inlet vanes R', 'airbox splitter',
  'scoop mouth', 'neck collar', 'visor seal', 'visor strip', 'floor fins', 'brake winglets R', 'brake scoop F', 'mirror stays'];
DROP.l1 = new Set(FINE);
for (const n of FITTINGS) DROP.l2.add(n);
for (const n of [...FITTINGS, 'nose cameras', 'exhaust']) DROP.l3.add(n);
/** Soft or half hidden: these may move three times as far on the nearest level. */
const LOOSE = new Set(['steering wheel', 'neck collar', 'shoulders', 'harness', 'harness buckle', 'legs', 'arms', 'Headrest']);
const SCALE = 32767 / 3.2;

function weld(level) {
  const ids = new Map(); const pos = []; const nrm = []; const uv = []; const piece = []; const idx = [];
  for (let k = 0; k < pieces.length; k++) {
    if (DROP[level]?.has(pieces[k].name)) continue;
    const { start, count } = pieces[k];
    for (let i = start * 8; i < (start + count) * 8; i += 24) {
      const t = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const o = i + c * 8;
        const key = `${k}|${Math.round(raw[o] * 2e4)},${Math.round(raw[o + 1] * 2e4)},${Math.round(raw[o + 2] * 2e4)}|${Math.round(raw[o + 3] * 24)},${Math.round(raw[o + 4] * 24)},${Math.round(raw[o + 5] * 24)}|${Math.round(raw[o + 6] * 5e3)},${Math.round(raw[o + 7] * 5e3)}`;
        let id = ids.get(key);
        if (id === undefined) {
          id = piece.length; ids.set(key, id); piece.push(k);
          for (let j = 0; j < 3; j++) { pos.push(Math.round(raw[o + j] * 2e4) / 2e4); nrm.push(raw[o + 3 + j]); }
          uv.push(raw[o + 6], raw[o + 7]);
        }
        t[c] = id;
      }
      if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) idx.push(...t);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv, piece, idx: new Uint32Array(idx) };
}

const cache = {};
const streams = []; const header = { scale: SCALE, pieces: pieces.map((p) => [p.name, p.tag]), levels: {} };
let at = 0;
const put = (b) => { const s = { at, bytes: b.length }; streams.push(b); at += b.length; return s; };
for (const L of LEVELS) {
  const m = cache[L.name] ?? weld(L.name);
  const thin = (tri, error) => S.simplifyWithAttributes(new Uint32Array(tri), m.pos, 3, m.nrm, 3, [L.grain, L.grain, L.grain].map((g) => g / 3),
    null, 3, error, ['ErrorAbsolute', 'Prune']);
  const firm = [], loose = [];
  for (let i = 0; i < m.idx.length; i += 3) (LOOSE.has(pieces[m.piece[m.idx[i]]].name) ? loose : firm).push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  const [near, err] = thin(firm, L.error), [soft] = thin(loose, Math.max(L.error, 0.0018)), idx = [...near, ...soft];
  const byBucket = {};
  for (let i = 0; i < idx.length; i += 3) (byBucket[pieces[m.piece[idx[i]]].bucket] ??= []).push(idx[i], idx[i + 1], idx[i + 2]);
  const out = {}; const names = {};
  for (let i = 0; i < idx.length; i += 3) { const n = pieces[m.piece[idx[i]]].name; names[n] = (names[n] ?? 0) + 1; }
  let tris = 0;
  for (const [bucket, tri] of Object.entries(byBucket)) {
    const index = new Uint32Array(tri);
    const [remap, unique] = E.reorderMesh(index, true, true);
    const v = new Int16Array(unique * 8);
    for (let i = 0; i < remap.length; i++) {
      const o = remap[i]; if (o === 0xffffffff) continue;
      const w = o * 8;
      for (let j = 0; j < 3; j++) v[w + j] = Math.max(-32767, Math.min(32767, Math.round(m.pos[i * 3 + j] * SCALE)));
      v[w + 3] = m.piece[i];
      for (let j = 0; j < 2; j++) v[w + 4 + j] = Math.round(m.uv[i * 2 + j] * SCALE);
      // Octahedral normal, a byte each.
      let [x, y, z] = m.nrm.subarray(i * 3, i * 3 + 3); const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s;
      if (z < 0) { const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = q; }
      v[w + 6] = Math.round(x * 2047); v[w + 7] = Math.round(y * 2047);
    }
    out[bucket] = {
      vertices: unique, indices: index.length,
      v: put(E.encodeVertexBuffer(new Uint8Array(v.buffer), unique, 16)),
      i: put(E.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4)),
    };
    tris += index.length / 3;
  }
  header.levels[L.name] = out;
  console.log(L.name, 'triangles', tris, 'error', (err * 1000).toFixed(2) + 'mm', Object.entries(out).map(([k, b]) => `${k} ${b.indices / 3}`).join(', '));
  if (process.argv.includes('--parts')) console.log('  ', Object.entries(names).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
}
let json = JSON.stringify(header); while ((json.length + 4) % 4) json += ' ';
const bin = Buffer.concat([Buffer.from(new Uint32Array([json.length]).buffer), Buffer.from(json), ...streams]);
mkdirSync(new URL('src/render/car/', root), { recursive: true });
writeFileSync(new URL('src/render/car/car.bin', root), bin);
console.log('car.bin', (bin.length / 1024).toFixed(0), 'KB,', (gzipSync(bin).length / 1024).toFixed(0), 'KB gzipped');
