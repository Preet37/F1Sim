/**
 * The two jobs of the people tool that meshoptimizer does. Called by `cast.py`.
 *
 *   node pack.mjs thin <job.json>   fewer triangles, on the same vertices, so face shapes still fit
 *   node pack.mjs pack <job.json>   <who>.bin: u32 header length, JSON header, meshopt streams
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';

await E.ready; await S.ready;
S.useExperimentalFeatures = true;
const [, , what, file] = process.argv;
const job = JSON.parse(readFileSync(file, 'utf8'));
const raw = readFileSync(job.data); const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
const f32 = ([at, n]) => new Float32Array(buf, at, n);
const u32 = ([at, n]) => new Uint32Array(buf, at, n);

if (what === 'thin') {
  const p = f32(job.position), a = f32(job.attributes), idx = u32(job.index), lock = new Uint8Array(buf, job.lock[0], job.lock[1]);
  const [out, err] = S.simplifyWithAttributes(idx, p, 3, a, job.stride, job.weights, lock, job.target * 3, job.error ?? 1, ['ErrorAbsolute']);
  writeFileSync(job.out, new Uint8Array(out.buffer, out.byteOffset, out.byteLength));
  console.log(`  thin ${job.name}: ${idx.length / 3} -> ${out.length / 3} triangles, off by ${(err * 1000).toFixed(2)} mm`);
} else {
  const streams = []; let at = 0;
  const put = (b) => { const s = [at, b.length]; streams.push(b); at += b.length; return s; };
  const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const vert = (a, stride, n) => put(E.encodeVertexBufferLevel(bytes(a), n, stride, 3));
  const K = 32767 / job.half; const head = { half: job.half, mid: job.mid, ...job.head, parts: [] };
  for (const part of job.parts) {
    if (part.ribbons) {
      const { name, sheets, wide, verts, tris } = part, [line, side, each] = part.ribbons.map(([a, n]) => put(E.encodeVertexBufferLevel(new Uint8Array(buf, a, n * 8), n, 8, 3)));
      head.parts.push({ name, verts, tris, sheets, wide, line, side, each }); continue;
    }
    let idx = u32(part.index); const p = f32(part.position), n = f32(part.normal), uv = f32(part.uv), w = f32(part.weights), j = u32(part.joints);
    const [remap, count] = E.reorderMesh(new Uint32Array(idx), true, false);
    idx = Uint32Array.from(idx, (i) => remap[i]);
    const place = (fill, Type, k) => { const o = new Type(count * k); remap.forEach((to, from) => { if (to !== 0xffffffff) fill(o, to * k, from); }); return o; };
    const q = (x) => Math.max(-32767, Math.min(32767, Math.round(x)));
    // Nobody sees a tenth of a millimetre on a sleeve, and round numbers pack smaller.
    const [pg, ng, ug, wg] = { head: [2, 1, 8, 1], eyes: [1, 1, 8, 1], mouth: [4, 4, 8, 1] }[part.name] ?? [8, 4, 16, 5], to = (x, g) => Math.round(x / g) * g;
    const out = { name: part.name, verts: count, tris: idx.length / 3 };
    out.index = put(E.encodeIndexBuffer(new Uint8Array(new Uint32Array(idx).buffer), idx.length, 4));
    out.position = vert(place((o, t, f) => { for (let c = 0; c < 3; c++) o[t + c] = to(q((p[f * 3 + c] - job.mid[c]) * K), pg); }, Int16Array, 4), 8, count);
    out.normal = vert(place((o, t, f) => { for (let c = 0; c < 3; c++) o[t + c] = Math.max(-127, Math.min(127, to(n[f * 3 + c] * 127, ng))); }, Int8Array, 4), 4, count);
    out.uv = vert(place((o, t, f) => { for (let c = 0; c < 2; c++) o[t + c] = Math.min(65535, to(Math.max(0, Math.min(1, uv[f * 2 + c])) * 65535, ug)); }, Uint16Array, 2), 4, count);
    out.joints = vert(place((o, t, f) => { for (let c = 0; c < 4; c++) o[t + c] = j[f * 4 + c]; }, Uint8Array, 4), 4, count);
    out.weights = vert(place((o, t, f) => {
      let left = 255; for (let c = 3; c > 0; c--) { o[t + c] = to(w[f * 4 + c] * 255, wg); left -= o[t + c]; } o[t] = left;
    }, Uint8Array, 4), 4, count);
    if (part.extra) { const x = f32(part.extra); out.extra = vert(place((o, t, f) => { for (let c = 0; c < 4; c++) o[t + c] = Math.min(255, to(Math.max(0, Math.min(1, x[f * 4 + c])) * 255, 4)); }, Uint8Array, 4), 4, count); }
    if (part.shapes) {
      out.shapes = {};
      for (const [name, range] of Object.entries(part.shapes)) {
        const d = f32(range); out.shapes[name] = vert(place((o, t, f) => { for (let c = 0; c < 3; c++) o[t + c] = to(q(d[f * 3 + c] * K), name === 'seat' ? 8 : 1); }, Int16Array, 4), 8, count);
      }
    }
    head.parts.push(out);
  }
  // Into a file that is there: what was not made again stays as it was.
  if (job.into) {
    const old = readFileSync(job.out), n = old.readUInt32LE(0), was = JSON.parse(old.toString('utf8', 4, 4 + n)), made = new Map(head.parts.map((p) => [p.name, p]));
    const move = (x) => Array.isArray(x) && x.length === 2 && x.every(Number.isInteger) ? put(new Uint8Array(old.subarray(4 + n + x[0], 4 + n + x[0] + x[1]))) : x;
    const same = (p) => Object.fromEntries(Object.entries(p).map(([k, x]) => [k, k === 'shapes' ? Object.fromEntries(Object.entries(x).map(([s, r]) => [s, move(r)])) : k === 'sheets' ? x : move(x)]));
    Object.assign(head, was, { parts: was.parts.map((p) => made.get(p.name) ?? same(p)) });
  }
  let json = Buffer.from(JSON.stringify(head)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const size = Buffer.alloc(4); size.writeUInt32LE(json.length);
  writeFileSync(job.out, Buffer.concat([size, json, ...streams]));
  console.log(`  ${job.out.split('/').pop()}: ${((4 + json.length + at) / 1024).toFixed(0)} KB, ${head.parts.map((x) => `${x.name} ${x.tris}`).join(', ')}`);
}
