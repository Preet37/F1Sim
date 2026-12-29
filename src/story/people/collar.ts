import * as THREE from 'three';

/**
 * The collar of what the player's driver has on under an open suit. In the file
 * it ends in a ragged edge that goes in and out of every neck it is put round.
 * This is another one in its place, for the neck that is there: a band with an
 * even height all the way round, and an edge that is rolled over.
 */

const TURN = 72, FAT = 0.0026, AIR = 0.0022;
const made = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Everything that hangs together, by the lowest vertex of each. */
function pieces(g: THREE.BufferGeometry): Map<number, number[]> {
  const p = g.getAttribute('position'), index = g.index!, first = new Map<string, number>(), up = Array.from({ length: p.count }, (_, i) => { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; if (!first.has(k)) first.set(k, i); return first.get(k)!; });
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < index.count; t += 3) for (const k of [1, 2]) up[root(index.getX(t + k))] = root(index.getX(t));
  const all = new Map<number, number[]>(); for (let i = 0; i < p.count; i++) { const r = root(i); (all.get(r) ?? all.set(r, []).get(r)!).push(i); } return all;
}
/** Goes round once and is even: each place is a little of all those beside it. `least` is what it may not go under. */
function even(x: number[], wide: number, least?: readonly number[]): number[] {
  let y = x; const w = Array.from({ length: wide * 2 + 1 }, (_, k) => 1 + Math.cos(Math.PI * (k - wide) / (wide + 1))), sum = w.reduce((a, b) => a + b);
  for (let turn = 0; turn < 6; turn++) { y = y.map((_, i) => w.reduce((s, q, k) => s + q * y[(i + k - wide + TURN) % TURN], 0) / sum); if (!least) break; const short = y.map((v, i) => Math.max(0, least[i] - v)); if (Math.max(...short) < 2e-4) break; y = y.map((v, i) => v + short[i] * 1.2); }
  return y;
}
/** Where there is nothing at an angle, what is next to it. */
const filled = (x: number[]): number[] => x.map((v, i) => { for (let k = 0; !Number.isFinite(v) && k < TURN; k++) { const a = x[(i + k) % TURN], b = x[(i - k + TURN) % TURN]; v = Number.isFinite(a) ? a : b; } return v; });

/** `wear` with a new collar, for whoever has this `skin`. */
export function rolled(wear: THREE.BufferGeometry, skin: THREE.BufferGeometry, neck: number): THREE.BufferGeometry {
  const had = made.get(skin); if (had) return had;
  const p = wear.getAttribute('position'), box = (l: number[]): THREE.Box3 => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) b.expandByPoint(v.fromBufferAttribute(p, i)); return b; };
  // Two bands go round the neck, and this is the inner one.
  const bands = [...pieces(wear).values()].map((l) => ({ l, b: box(l) })).filter(({ l, b }) => l.length > 60 && b.min.y > neck - 0.05 && b.min.x < -0.05 && b.max.x > 0.05).sort((a, b) => a.b.max.x - b.b.max.x);
  if (bands.length < 2) return wear;
  const { l: old, b } = bands[0], own = new Set(old), cz = (b.min.z + b.max.z) / 2, at = (x: number, z: number): number => Math.round((Math.atan2(x, z - cz) / (2 * Math.PI) + 1) * TURN) % TURN, none = (x: number): number[] => new Array<number>(TURN).fill(x);
  const top = none(-Infinity), low = none(Infinity), foot = none(NaN), like = none(0);
  for (const i of old) { const n = at(p.getX(i), p.getZ(i)), y = p.getY(i); if (y > top[n]) { top[n] = y; like[n] = i; } if (y < low[n]) { low[n] = y; foot[n] = Math.hypot(p.getX(i), p.getZ(i) - cz); } }
  const seen = top.map(Number.isFinite), high = even(filled(top), 9).map((y) => y - 0.0015), base = even(filled(low), 7).map((y) => y - 0.003), out = even(filled(foot), 6), whose = filled(like.map((i, n) => seen[n] ? i : NaN));
  // As far out as the skin is anywhere near the edge, and the same a little lower down.
  const s = skin.getAttribute('position'), reach = (from: number, to: number): number[] => { const r = none(NaN); for (let i = 0; i < s.count; i++) { const x = s.getX(i), z = s.getZ(i) - cz, y = s.getY(i), d = Math.hypot(x, z), n = at(x, s.getZ(i)); if (d > 0.095 || y < high[n] + from || y > high[n] + to) continue; for (const k of [n, (n + 1) % TURN, (n + TURN - 1) % TURN]) if (!(r[k] > d)) r[k] = d; } return filled(r).map((v) => v + AIR); };
  const near = reach(-0.012, 0.007), rim = even(near, 4, near), under = reach(-0.026, -0.008), wall = even(rim.map((r, n) => Math.max(r + FAT * 2, under[n] + 0.002)), 4);

  // From the foot up the outside, over the edge and down again between it and the neck.
  const rows: ((n: number) => [number, number])[] = [(n) => [out[n] - 0.001, base[n]], (n) => [Math.max(out[n] + 0.0012, wall[n] * 0.5 + out[n] * 0.5), base[n] + 0.0035], (n) => [wall[n] * 0.8 + out[n] * 0.2, base[n] * 0.45 + high[n] * 0.55 - FAT], ...[0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((u) => (n: number): [number, number] => [rim[n] + FAT * (1 + Math.cos(u * Math.PI)), high[n] - FAT + FAT * 1.1 * Math.sin(u * Math.PI)]), (n) => [rim[n] - AIR * 0.6, high[n] - 0.010]];
  const count = rows.length * (TURN + 1), g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), tris: number[] = [];
  rows.forEach((row, j) => { for (let n = 0; n <= TURN; n++) { const m = n % TURN, a = m / TURN * 2 * Math.PI, [r, y] = row(m); pos.set([Math.sin(a) * r, y, cz + Math.cos(a) * r], (j * (TURN + 1) + n) * 3); if (j > 0 && n < TURN) { const c = j * (TURN + 1) + n, d = c - TURN - 1; tris.push(d, d + 1, c + 1, d, c + 1, c); } } });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(tris); g.computeVertexNormals();
  const q = g.getAttribute('normal'); for (let j = 0; j < rows.length; j++) { const a = j * (TURN + 1), v = new THREE.Vector3(q.getX(a) + q.getX(a + TURN), q.getY(a) + q.getY(a + TURN), q.getZ(a) + q.getZ(a + TURN)).normalize(); for (const i of [a, a + TURN]) q.setXYZ(i, v.x, v.y, v.z); }

  // Which bones carry it, evenly too, or the edge has a step in it when the head turns.
  const bone = wear.getAttribute('skinIndex'), share = wear.getAttribute('skinWeight'), bones = [...new Set(whose.flatMap((i) => [0, 1, 2, 3].map((c) => bone.getComponent(i, c))))], held = bones.map((b2) => even(whose.map((i) => [0, 1, 2, 3].reduce((w, c) => w + (bone.getComponent(i, c) === b2 ? share.getComponent(i, c) : 0), 0)), 8));
  // In bytes that are 255 together: one too few is 6 mm at this height.
  const carried = whose.map((_, n) => { const l = bones.map((b2, k) => [b2, held[k][n]]).sort((x, y) => y[1] - x[1]).slice(0, 4); while (l.length < 4) l.push([l[0][0], 0]); const all = l.reduce((w, x) => w + x[1], 0); const bytes = l.map((x) => Math.round(x[1] / all * 255)); bytes[0] += 255 - bytes.reduce((a, b2) => a + b2, 0); return l.map(([b2], c) => [b2, bytes[c] / 255]); });

  // What it is made of and what it hangs on, it has from the one that was there.
  const whole = new THREE.BufferGeometry(), plain = whose[0], step = 0.0004;
  for (const [name, a] of Object.entries(wear.attributes) as [string, THREE.BufferAttribute][]) {
    const k = a.itemSize, to = new (a.array.constructor as new (n: number) => THREE.TypedArray)((a.count + count) * k), n2 = new THREE.BufferAttribute(to, k, a.normalized); to.set(a.array);
    for (let i = 0; i < count; i++) {
      const j = a.count + i, n = i % (TURN + 1);
      if (name === 'position') n2.setXYZ(j, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); else if (name === 'normal') n2.setXYZ(j, q.getX(i), q.getY(i), q.getZ(i));
      else if (name === 'uv') n2.setXY(j, a.getX(plain) + n % 9 * step, a.getY(plain) + Math.floor(i / (TURN + 1)) * step);
      else if (name === 'skinIndex' || name === 'skinWeight') for (let c = 0; c < 4; c++) n2.setComponent(j, c, carried[n % TURN][c][name === 'skinIndex' ? 0 : 1]);
      else for (let c = 0; c < k; c++) to[j * k + c] = a.array[whose[n % TURN] * k + c];
    }
    whole.setAttribute(name, n2);
  }
  const index: number[] = []; for (let t = 0; t < wear.index!.count; t += 3) { const i = wear.index!.getX(t); if (!own.has(i)) index.push(i, wear.index!.getX(t + 1), wear.index!.getX(t + 2)); } for (const i of tris) index.push(p.count + i); whole.setIndex(index);
  made.set(skin, whole); return whole;
}
