import * as THREE from 'three';
import type { BoneRow } from './body';
import type { Figure } from './figure';

/**
 * The files have two bones in a finger and none of its own in the little one,
 * so a hand could not close round anything: its last two joints stayed straight,
 * and the little finger bent where the ring finger does. Here every finger gets
 * its third bone, and the little finger its own, out of the shape of the skin.
 */

type V = THREE.Vector3;
/** From the thumb to the little finger. Each has a bone called this, one called `Tip` after it, and one called `End`. */
export const FINGERS = ['index', 'middle', 'ring', 'little'] as const;
export const DIGITS = [...FINGERS, 'thumb'] as const;

const done = new WeakMap<THREE.BufferGeometry, BoneRow[]>();
const ramp = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The same figure with whole hands. Its clothes, which the hands are part of, are only done once. */
export function jointed(f: Figure): Figure {
  const wear = f.parts.get('wear')!.geometry, rows = f.header.bones as readonly BoneRow[]; let more = done.get(wear);
  if (!more) { if (!f.parts.has('head')) tuck(wear, rows); done.set(wear, more = split(wear, rows)); }
  return { ...f, header: { ...f.header, bones: [...rows, ...more] } };
}

function split(g: THREE.BufferGeometry, rows: readonly BoneRow[]): BoneRow[] {
  const at = Object.fromEntries(rows.map((r, i) => [r[0], i])), R = (n: string): V => new THREE.Vector3(rows[at[n]][2], rows[at[n]][3], rows[at[n]][4]), out: BoneRow[] = [];
  const pos = g.getAttribute('position'), skin = g.getAttribute('skinIndex') as THREE.BufferAttribute, share = g.getAttribute('skinWeight') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (const s of ['L', 'R']) {
    const wrist = R('hand' + s), along = R('middle' + s).sub(wrist), size = along.length(); along.normalize();
    // Along the fingers, and across them to the thumb.
    const across = R('index' + s).sub(R('ring' + s)); across.addScaledVector(along, -across.dot(along)).normalize();
    const x = (p: V): number => p.clone().sub(wrist).dot(along) / size, z = (p: V): number => p.clone().sub(wrist).dot(across) / size;
    const wide = new Map<number, [number, number][]>();
    for (let i = 0; i < pos.count; i++) { const of: [number, number][] = [0, 1, 2, 3].map((k) => [skin.getComponent(i, k), share.getComponent(i, k)]); if (of.some(([b, w]) => w > 0 && rows[b]?.[0].endsWith(s) && /^(thumb|index|middle|ring)/.test(rows[b][0]))) wide.set(i, of); }
    const place = (i: number): V => new THREE.Vector3().fromBufferAttribute(pos, i), weight = (i: number, ...names: string[]): number => wide.get(i)!.reduce((a, [b, w]) => a + (names.some((n) => at[n] === b) ? w : 0), 0);
    const middleOf = (list: number[]): V => { const box = new THREE.Box3(); for (const i of list) box.expandByPoint(place(i)); return box.getCenter(new THREE.Vector3()); };
    /** A bone of `name`, and the skin that goes with it: past `joint`, from what `names` had. */
    const bone = (name: string, parent: string, joint: V): number => { out.push([name + s, at[parent + s], joint.x, joint.y, joint.z]); return (at[name + s] = rows.length + out.length - 1); };
    const give = (i: number, from: number[], to: [number, number][]): void => {
      const all = new Map<number, number>(); for (const [b, w] of wide.get(i)!) if (w > 0 && !from.includes(b)) all.set(b, (all.get(b) ?? 0) + w); for (const [b, w] of to) if (w > 0.004) all.set(b, (all.get(b) ?? 0) + w);
      const four = [...all].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = four.reduce((a, [, w]) => a + w, 0); while (four.length < 4) four.push([0, 0]);
      wide.set(i, four); four.forEach(([b, w], k) => { skin.setComponent(i, k, b); share.setComponent(i, k, w / sum); });
    };

    // The little finger: what the ring finger's bones move on the far side of the gap between the two.
    const ring = at['ring' + s], ringTip = at['ringTip' + s], little = [...wide.keys()].filter((i) => { const p = place(i); return weight(i, 'ring' + s, 'ringTip' + s) > 0.02 && z(p) < -0.277 - 0.34 * (x(p) - 0.893); });
    const root = middleOf(little.filter((i) => Math.abs(x(place(i)) - 0.94) < 0.07)), end = middleOf(little.filter((i) => x(place(i)) > 1.21)), line = end.clone().sub(root).normalize(), last = Math.max(...little.map((i) => place(i).sub(root).dot(line))), first = -0.05 * size, long = last - first;
    const joint = (u: number): V => root.clone().addScaledVector(line, first + u * long), b1 = bone('little', 'hand', joint(0)), b2 = bone('littleTip', 'little', joint(0.46)), b3 = bone('littleEnd', 'littleTip', joint(0.73));
    for (const i of little) { const w = weight(i, 'ring' + s, 'ringTip' + s), u = (place(i).sub(root).dot(line) - first) / long, k2 = ramp(0.38, 0.54, u), k3 = ramp(0.66, 0.80, u); give(i, [ring, ringTip], [[b1, w * (1 - k2)], [b2, w * k2 * (1 - k3)], [b3, w * k3]]); }

    for (const f of ['index', 'middle', 'ring', 'thumb']) {
      const tip = at[f + 'Tip' + s], from = R(f + 'Tip' + s), mine = [...wide.keys()].filter((i) => weight(i, f + 'Tip' + s) > 0.02 && !little.includes(i)), way = middleOf(mine.filter((i) => weight(i, f + 'Tip' + s) > 0.5)).sub(from).normalize(), far = Math.max(...mine.map((i) => place(i).sub(from).dot(way))), half = f === 'thumb' ? 0.52 : 0.50;
      const near = mine.filter((i) => Math.abs(place(i).sub(from).dot(way) / far - half) < 0.2), mid = from.clone().addScaledVector(way, half * far); if (near.length > 5) { const c = middleOf(near); c.addScaledVector(way, half * far - c.clone().sub(from).dot(way)); mid.lerp(c, 0.7); }
      const b = bone(f + 'End', f + 'Tip', mid);
      for (const i of mine) { const w = weight(i, f + 'Tip' + s), k = ramp(half - 0.10, half + 0.10, v.copy(place(i)).sub(from).dot(way) / far); if (k > 0.004) give(i, [tip], [[tip, w * (1 - k)], [b, w * k]]); }
    }
  }
  skin.needsUpdate = share.needsUpdate = true; return out;
}

/** Which corners hang together: for each, the first one of its piece. */
export function pieces(g: THREE.BufferGeometry): (corner: number) => number {
  const pos = g.getAttribute('position'), index = g.index!, first = new Map<string, number>(), up: number[] = [], root = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < pos.count; i++) { const k = `${pos.getX(i).toFixed(5)} ${pos.getY(i).toFixed(5)} ${pos.getZ(i).toFixed(5)}`; if (!first.has(k)) first.set(k, i); up[i] = first.get(k)!; }
  for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) up[root(index.getX(i + k))] = root(index.getX(i));
  return root;
}

/**
 * A sleeve ends inside the glove, and was as wide as the glove there: one came
 * through the other at every turn of the wrist. What is in the glove is made
 * narrow, and goes where the glove goes.
 */
function tuck(g: THREE.BufferGeometry, rows: readonly BoneRow[]): void {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, skin = g.getAttribute('skinIndex') as THREE.BufferAttribute, share = g.getAttribute('skinWeight') as THREE.BufferAttribute, root = pieces(g), v = new THREE.Vector3(), o = new THREE.Vector3();
  for (const s of ['L', 'R']) {
    const R = (n: string): V => { const r = rows.find((q) => q[0] === n + s)!; return new THREE.Vector3(r[2], r[3], r[4]); }, wrist = R('hand'), along = R('middle').sub(wrist).normalize(), tip = rows.findIndex((r) => r[0] === 'middleTip' + s);
    const near: { i: number; x: number; r: number }[] = []; let hand = -1;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(wrist); const x = v.dot(along); if (x < -0.14 || x > 0.2 || v.lengthSq() - x * x > 0.0049) continue; near.push({ i, x, r: Math.sqrt(v.lengthSq() - x * x) }); if (skin.getX(i) === tip) hand = root(i); }
    const glove = near.filter((n) => root(n.i) === hand), edge = Math.min(...glove.map((n) => n.x)), sleeve = near.filter((n) => root(n.i) !== hand && n.x > edge + 0.004 && n.x < 0.06);
    for (const n of sleeve) {
      v.fromBufferAttribute(pos, n.i); let best = Infinity, at = n.i; for (const q of glove) { const d = o.fromBufferAttribute(pos, q.i).distanceToSquared(v); if (d < best) { best = d; at = q.i; } }
      const k = 1 - 0.45 * ramp(edge + 0.004, edge + 0.020, n.x); o.copy(wrist).addScaledVector(along, n.x); v.sub(o).multiplyScalar(k).add(o); pos.setXYZ(n.i, v.x, v.y, v.z);
      for (let k4 = 0; k4 < 4; k4++) { skin.setComponent(n.i, k4, skin.getComponent(at, k4)); share.setComponent(n.i, k4, share.getComponent(at, k4)); }
    }
  }
  pos.needsUpdate = true;
}
