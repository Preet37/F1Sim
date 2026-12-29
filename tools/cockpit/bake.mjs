/**
 * film/build/driver.* -> src/render/car/driver.bin: the driver's right arm at three levels of detail,
 * one for each quality tier. Layout: u32 header length, JSON header, then meshopt streams. A vertex is
 * 24 bytes: position (3 x i16, a sixty-fourth of a millimetre), normal (2 x i16, octahedral), nothing,
 * place on the sheet (2 x u16), four bones and their shares (u8).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';

await E.ready; await S.ready;
S.useExperimentalFeatures = true;
const root = new URL('../../', import.meta.url);
const rig = JSON.parse(readFileSync(new URL('film/build/driver.json', root)));
const file = readFileSync(new URL('film/build/driver.bin', root));
const raw = new Float32Array(file.buffer, file.byteOffset, file.byteLength / 4), N = 8 + rig.bones.length;
/** How far the surface may move, metres: a glove is looked at from 60cm. */
const LEVELS = { high: 0.00022, medium: 0.0006, low: 0.0014 };
const SCALE = 32000, ids = new Map(), pos = [], att = [], from = [], idx = [];

for (let i = 0; i < raw.length / N; i += 3) {
  const t = [0, 1, 2].map((c) => {
    const o = (i + c) * N, k = [...raw.subarray(o, o + 3)].map((v) => Math.round(v * 5e4)) + '|' + [...raw.subarray(o + 6, o + 8)].map((v) => Math.round(v * 4096));
    let id = ids.get(k);
    if (id === undefined) { ids.set(k, id = from.length); from.push(o); pos.push(...raw.subarray(o, o + 3)); att.push(...raw.subarray(o + 3, o + 8)); }
    return id;
  });
  if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) idx.push(...t);
}
const P = new Float32Array(pos), A = new Float32Array(att), I = new Uint32Array(idx);
const streams = [], levels = {}; let at = 0;
const put = (b) => { const s = { at, bytes: b.length }; streams.push(b); at += b.length; return s; };
for (const [name, error] of Object.entries(LEVELS)) {
  const [out, err] = S.simplifyWithAttributes(I, P, 3, A, 5, [0.0022, 0.0022, 0.0022, 0.12, 0.12], null, 3, error, ['ErrorAbsolute', 'Prune']);
  const index = new Uint32Array(out), [remap, unique] = E.reorderMesh(index, true, true), v = new DataView(new ArrayBuffer(unique * 24));
  for (let i = 0; i < remap.length; i++) {
    const w = remap[i] * 24; if (remap[i] === 0xffffffff) continue;
    const o = from[i];
    for (let j = 0; j < 3; j++) v.setInt16(w + j * 2, Math.round(raw[o + j] * SCALE), true);
    let [x, y, z] = raw.subarray(o + 3, o + 6); const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s;
    if (z < 0) { const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = q; }
    v.setInt16(w + 6, Math.round(x * 32767), true); v.setInt16(w + 8, Math.round(y * 32767), true);
    for (let j = 0; j < 2; j++) v.setUint16(w + 12 + j * 2, Math.round(Math.min(1, Math.max(0, raw[o + 6 + j])) * 65535), true);
    const best = [...raw.subarray(o + 8, o + N)].map((q, k) => [q, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = best.reduce((a, b) => a + b[0], 0);
    let left = 255;
    best.forEach(([q, k], j) => { v.setUint8(w + 16 + j, q > 0 ? k : 0); if (j) { const b = Math.round(q / sum * 255); v.setUint8(w + 20 + j, b); left -= b; } });
    v.setUint8(w + 20, left);
  }
  levels[name] = { vertices: unique, indices: index.length, v: put(E.encodeVertexBuffer(new Uint8Array(v.buffer), unique, 24)), i: put(E.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4)) };
  console.log(name, index.length / 3, 'triangles', unique, 'vertices', (err * 1000).toFixed(2) + 'mm');
}
// The same arm for the outside of the car, as plain corners: position, normal, and glove 0, sleeve 1 or leg 2.
{
  const [out] = S.simplifyWithAttributes(I, P, 3, A, 5, [0.004, 0.004, 0.004, 0, 0], null, 3, 0.0016, ['ErrorAbsolute', 'Prune']), far = new Float32Array(out.length * 7);
  const part = (o) => { const i = o / N; return i < rig.counts[0] * 1 ? 0 : i < rig.counts[0] + rig.counts[1] ? 1 : 2; };
  for (let i = 0; i < out.length; i += 3) for (let c = 0; c < 3; c++) { const o = from[out[i + c]]; far.set(raw.subarray(o, o + 6), (i + c) * 7); far[(i + c) * 7 + 6] = part(from[out[i]]); }
  writeFileSync(new URL('film/build/driver_far.bin', root), new Uint8Array(far.buffer));
  console.log('from outside', out.length / 3, 'triangles an arm');
}
let json = JSON.stringify({ scale: SCALE, rig, levels }); while ((json.length + 4) % 4) json += ' ';
const bin = Buffer.concat([Buffer.from(new Uint32Array([json.length]).buffer), Buffer.from(json), ...streams]);
writeFileSync(new URL('src/render/car/driver.bin', root), bin);
console.log('driver.bin', (bin.length / 1024).toFixed(0), 'KB,', (gzipSync(bin).length / 1024).toFixed(0), 'KB gzipped');
