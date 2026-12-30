import * as THREE from 'three';

/**
 * Hands as they are drawn, and what is in them.
 *
 * A hand is every point of its skin, put where the bones have it. A thing is
 * its own triangles. So what is measured is what is seen, and not what the code
 * that closes the hand believes.
 */

type V = THREE.Vector3;
export type Digit = 'palm' | 'thumb' | 'index' | 'middle' | 'ring';
export const DIGITS: readonly Digit[] = ['palm', 'thumb', 'index', 'middle', 'ring'];
const digitOf = (bone: string): Digit => bone.startsWith('thumb') ? 'thumb' : bone.startsWith('index') ? 'index' : bone.startsWith('middle') ? 'middle' : /^(ring|little)/.test(bone) ? 'ring' : 'palm';

interface Skin { mesh: THREE.SkinnedMesh; at: Float32Array; bone: Uint8Array; share: Float32Array; main: string[]; tris: ArrayLike<number>; normal: Float32Array }
/** Some of a skin: points, the way out at each, and its triangles. */
export interface Piece { p: Float32Array; n: Float32Array; tris: number[] }
export interface Points { n: number; p: Float32Array; digit: Digit[]; /** Into `p`, in threes. */ tris: number[] }

/** One person's skin and clothes, for asking where any of it is now. */
export class Shell {
  private readonly skins: Skin[] = [];
  private readonly hands: { skin: Skin; pick: number[]; tris: number[]; digit: Digit[] }[];
  constructor(readonly object: THREE.Object3D) {
    object.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh; if (!mesh.isSkinnedMesh || !['wear', 'head', 'lid'].includes(mesh.name)) return;
      const g = mesh.geometry, p = g.getAttribute('position'), j = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), nn = g.getAttribute('normal'), n = p.count, bone = new Uint8Array(n * 4), share = new Float32Array(n * 4), main: string[] = [], normal = new Float32Array(n * 3), names = mesh.skeleton.bones.map((b) => b.name);
      for (let i = 0; i < n; i++) {
        let best = -1, sum = 0; const by = new Map<string, number>();
        for (let k = 0; k < 4; k++) { bone[i * 4 + k] = j.getComponent(i, k); share[i * 4 + k] = w.getComponent(i, k); sum += share[i * 4 + k]; const d = names[bone[i * 4 + k]]; by.set(d, (by.get(d) ?? 0) + share[i * 4 + k]); }
        for (let k = 0; k < 4; k++) share[i * 4 + k] /= sum || 1;
        let who = ''; for (const [d, s] of by) if (s > best) { best = s; who = d; }
        main.push(who); normal.set([nn.getX(i), nn.getY(i), nn.getZ(i)], i * 3);
      }
      this.skins.push({ mesh, at: Float32Array.from({ length: n * 3 }, (_, i) => p.array[i]), bone, share, main, tris: g.index!.array, normal });
    });
    const wear = this.skins.find((s) => s.mesh.name === 'wear')!;
    this.hands = ['L', 'R'].map((side) => {
      const is = new RegExp(`^(hand|thumb|index|middle|ring|little).*${side}$`), pick: number[] = [], new_ = new Map<number, number>();
      wear.main.forEach((b, i) => { if (is.test(b)) { new_.set(i, pick.length); pick.push(i); } });
      const tris: number[] = []; for (let t = 0; t < wear.tris.length; t += 3) { const abc = [0, 1, 2].map((k) => new_.get(wear.tris[t + k])); if (abc.every((x) => x !== undefined)) tris.push(...abc as number[]); }
      return { skin: wear, pick, tris, digit: pick.map((i) => digitOf(wear.main[i])) };
    });
  }

  private readonly mats: THREE.Matrix4[] = [];
  private pose(s: Skin): THREE.Matrix4[] { const k = s.mesh.skeleton; for (let i = 0; i < k.bones.length; i++) (this.mats[i] ??= new THREE.Matrix4()).multiplyMatrices(k.bones[i].matrixWorld, k.boneInverses[i]); return this.mats; }
  private put(s: Skin, m: THREE.Matrix4[], i: number, src: Float32Array, w: number, out: Float32Array, o: number): void {
    const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; let X = 0, Y = 0, Z = 0;
    for (let k = 0; k < 4; k++) { const a = s.share[i * 4 + k]; if (a === 0) continue; const e = m[s.bone[i * 4 + k]].elements; X += a * (e[0] * x + e[4] * y + e[8] * z + e[12] * w); Y += a * (e[1] * x + e[5] * y + e[9] * z + e[13] * w); Z += a * (e[2] * x + e[6] * y + e[10] * z + e[14] * w); }
    out[o] = X; out[o + 1] = Y; out[o + 2] = Z;
  }

  /** A hand in the world: 0 is the left. */
  hand(i: 0 | 1): Points {
    const h = this.hands[i], m = this.pose(h.skin), p = new Float32Array(h.pick.length * 3);
    h.pick.forEach((v, k) => this.put(h.skin, m, v, h.skin.at, 1, p, k * 3));
    return { n: h.pick.length, p, digit: h.digit, tris: h.tris };
  }

  /** Points and the way out of the surface there, of whatever hangs on bones with names like this. */
  part(like: RegExp, of: readonly string[] = ['wear', 'head', 'lid']): Piece {
    const p: number[] = [], n: number[] = [], tris: number[] = [], a = new Float32Array(3), b = new Float32Array(3);
    for (const s of this.skins) {
      if (!of.includes(s.mesh.name)) continue; const m = this.pose(s), new_ = new Int32Array(s.main.length).fill(-1);
      s.main.forEach((name, i) => { if (!like.test(name)) return; this.put(s, m, i, s.at, 1, a, 0); this.put(s, m, i, s.normal, 0, b, 0); new_[i] = p.length / 3; p.push(...a); n.push(...b); });
      for (let t = 0; t < s.tris.length; t += 3) { const x = new_[s.tris[t]], y = new_[s.tris[t + 1]], z = new_[s.tris[t + 2]]; if (x >= 0 && y >= 0 && z >= 0) tris.push(x, y, z); }
    }
    return { p: Float32Array.from(p), n: Float32Array.from(n), tris };
  }
}

/** What of a helmet is to be seen: all but the end of the lining, which is inside the hood on purpose. */
export function outerLid(s: Shell): Float32Array {
  const p = s.part(/^(neck|head|jaw)$/, ['lid']).p, out: number[] = [], v = new THREE.Vector3(); let head: THREE.Object3D | undefined; s.object.traverse((o) => { if (o.name === 'head' && (o as THREE.Bone).isBone) head = o; }); if (!head) return p;
  const inv = head.matrixWorld.clone().invert(); for (let i = 0; i < p.length; i += 3) { v.fromArray(p, i).applyMatrix4(inv); if ((v.x / 0.066) ** 2 + ((v.z - 0.017) / 0.082) ** 2 > 1) out.push(p[i], p[i + 1], p[i + 2]); } return Float32Array.from(out);
}

// ---------------------------------------------------------------------------

/** How far a point is inside, or outside when it is less than nothing, and that is all anybody needs to know of a solid. */
type Solid = (p: V) => number;

/** Turned on a wheel: what is hollow counts as full, for no hand goes in there. */
function wheel(points: readonly THREE.Vector2[], toLocal: THREE.Matrix4, size: number): Solid {
  const q = new THREE.Vector3();
  return (p) => {
    q.copy(p).applyMatrix4(toLocal); const r = Math.hypot(q.x, q.z), y = q.y; let near = Infinity, out = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l > 0 ? Math.min(1, Math.max(0, ((r - a.x) * dx + (y - a.y) * dy) / l)) : 0;
      near = Math.min(near, Math.hypot(r - a.x - dx * t, y - a.y - dy * t));
      if ((a.y <= y) !== (b.y <= y)) out = Math.max(out, a.x + dx * (y - a.y) / dy);
    }
    return (r < out ? near : -near) * size;
  };
}

const ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), tn = new THREE.Vector3(), tri = new THREE.Triangle();
/** Any closed shape, by how much of it there is to see all round. */
function closed(g: THREE.BufferGeometry, m: THREE.Matrix4): Solid {
  const at = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : at.count, t: number[] = [], box = new THREE.Box3();
  for (let i = 0; i < n; i++) { ta.fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(m); t.push(ta.x, ta.y, ta.z); box.expandByPoint(ta); }
  const near = new THREE.Vector3();
  return (p) => {
    const far = box.distanceToPoint(p); if (far > 0.05) return -far;
    let turns = 0, d = Infinity;
    for (let i = 0; i < t.length; i += 9) {
      tri.a.fromArray(t, i); tri.b.fromArray(t, i + 3); tri.c.fromArray(t, i + 6); d = Math.min(d, tri.closestPointToPoint(p, near).distanceToSquared(p));
      ta.copy(tri.a).sub(p); tb.copy(tri.b).sub(p); tc.copy(tri.c).sub(p); const a = ta.length(), b = tb.length(), c = tc.length();
      turns += 2 * Math.atan2(ta.dot(tn.copy(tb).cross(tc)), a * b * c + ta.dot(tb) * c + tb.dot(tc) * a + tc.dot(ta) * b);
    }
    return Math.abs(turns) > 2 * Math.PI ? Math.sqrt(d) : -Math.sqrt(d);
  };
}

export interface Touch { /** Metres inside it, at the worst place. */ deep: number; where: Digit; /** From each part of the hand to the nearest of the thing. */ gap: Record<Digit, number> }

/** A thing in somebody's hands. Paper has no inside: a finger is in it when it is on both sides. */
export class Thing {
  private readonly solids: Solid[] = []; private readonly paper: number[] | null; readonly points: V[] = [];
  constructor(readonly object: THREE.Object3D, readonly kind: string) {
    object.updateWorldMatrix(true, true); const inv = object.matrixWorld.clone().invert(), flat = ['letter', 'post', 'card', 'trace', 'lady', 'hat'].includes(kind), paper: number[] = [];
    object.traverse((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const g = mesh.geometry, m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld), type = g.type, at = g.getAttribute('position');
      for (let i = 0; i < at.count; i += Math.max(1, Math.floor(at.count / 160))) this.points.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m));
      if (flat) { if (paper.length > 0) return; const ix = g.index!; for (let i = 0; i < ix.count; i++) paper.push(...ta.fromBufferAttribute(at, ix.getX(i)).applyMatrix4(m).toArray()); return; }
      if (type === 'PlaneGeometry' || type === 'CircleGeometry' || type === 'CylinderGeometry') return;
      if (type === 'LatheGeometry') { const pts = (g as THREE.LatheGeometry).parameters.points as THREE.Vector2[]; if (pts[0].x === 0 || pts[pts.length - 1].x === 0) this.solids.push(wheel(pts, m.clone().invert(), m.getMaxScaleOnAxis())); return; }
      this.solids.push(closed(g, m));
    });
    this.paper = flat ? paper : null;
  }

  /** How deep a point of the world is in it. */
  depth(world: V): number { const p = this.object.worldToLocal(world.clone()); let d = -Infinity; for (const s of this.solids) d = Math.max(d, s(p)); return d; }

  private readonly kept = new Map<string, Touch>();
  touch(hand: Points, slot: string): Touch {
    const inv = this.object.matrixWorld.clone().invert(), local = new Float32Array(hand.n * 3), v = new THREE.Vector3();
    for (let i = 0; i < hand.n; i++) { v.fromArray(hand.p, i * 3).applyMatrix4(inv); local.set([v.x, v.y, v.z], i * 3); }
    // The same hold again is not measured again.
    let key = slot; for (let i = 0; i < hand.n; i += 37) for (let k = 0; k < 3; k++) key += ',' + Math.round(local[i * 3 + k] * 4000);
    const had = this.kept.get(key); if (had) return had;
    const touch: Touch = { deep: 0, where: 'palm', gap: { palm: 9, thumb: 9, index: 9, middle: 9, ring: 9 } };
    if (this.paper) this.sheet(hand, local, touch);
    else for (let i = 0; i < hand.n; i++) { v.fromArray(local, i * 3); let d = -Infinity; for (const s of this.solids) d = Math.max(d, s(v)); const part = hand.digit[i]; if (d > touch.deep) { touch.deep = d; touch.where = part; } touch.gap[part] = Math.min(touch.gap[part], Math.max(0, -d)); }
    this.kept.set(key, touch); return touch;
  }

  private sheet(hand: Points, local: Float32Array, out: Touch): void {
    const t = this.paper!, v = new THREE.Vector3(), q = new THREE.Vector3(), near = new THREE.Vector3(), side = new Float32Array(hand.n);
    const one = Object.fromEntries(DIGITS.map((d) => [d, { up: 0, down: 0, cut: false }])) as Record<Digit, { up: number; down: number; cut: boolean }>, over = new Uint8Array(hand.n);
    const box = new THREE.Box3(); for (let k = 0; k < t.length; k += 3) box.expandByPoint(v.fromArray(t, k));
    for (let i = 0; i < hand.n; i++) {
      v.fromArray(local, i * 3); let d = Infinity, s = 0; const far = box.distanceToPoint(v); if (far > 0.05) { out.gap[hand.digit[i]] = Math.min(out.gap[hand.digit[i]], far); continue; }
      for (let k = 0; k < t.length; k += 9) { tri.a.fromArray(t, k); tri.b.fromArray(t, k + 3); tri.c.fromArray(t, k + 6); tri.closestPointToPoint(v, near); const l = near.distanceToSquared(v); if (l < d) { d = l; q.copy(near); tri.getNormal(tn); s = tn.dot(ta.copy(v).sub(near)); } }
      d = Math.sqrt(d); side[i] = s; const part = hand.digit[i]; out.gap[part] = Math.min(out.gap[part], d);
      // Straight over it, and not past its edge.
      if (d < 0.05 && Math.abs(s) > d * 0.98) { over[i] = 1; const o = one[part]; if (s > 0) o.up = Math.max(o.up, s); else o.down = Math.max(o.down, -s); }
    }
    for (let k = 0; k < hand.tris.length; k += 3) for (let e = 0; e < 3; e++) { const a = hand.tris[k + e], b = hand.tris[k + (e + 1) % 3]; if (over[a] && over[b] && side[a] * side[b] < 0) one[hand.digit[a]].cut = true; }
    for (const d of DIGITS) { const o = one[d], deep = o.cut ? Math.min(o.up, o.down) : 0; if (deep > out.deep) { out.deep = deep; out.where = d; } }
  }
}

// ---------------------------------------------------------------------------

/** How deep points are in a body. Each is asked of the nearest point of its surface. */
export class Inside {
  private readonly cells = new Map<number, number[]>(); private static readonly SIZE = 0.05; private readonly of: number[][] = []; private readonly low = [9, 9, 9]; private readonly high = [-9, -9, -9];
  constructor(private readonly skin: Piece) {
    const { p, tris } = skin; for (let i = 0; i < p.length; i++) { this.low[i % 3] = Math.min(this.low[i % 3], p[i]); this.high[i % 3] = Math.max(this.high[i % 3], p[i]); } for (let i = 0; i < p.length; i += 3) { const k = Inside.key(p[i], p[i + 1], p[i + 2]), had = this.cells.get(k); if (had) had.push(i); else this.cells.set(k, [i]); }
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) (this.of[tris[t + k]] ??= []).push(t);
  }
  private static key(x: number, y: number, z: number): number { const s = Inside.SIZE; return (Math.floor(x / s) + 512) * 1048576 + (Math.floor(y / s) + 512) * 1024 + Math.floor(z / s) + 512; }
  depth(x: number, y: number, z: number): number {
    const s = Inside.SIZE, { p, n } = this.skin; let best = 4 * s * s, at = -1, wide = 1;
    // The eight boxes round it, and all of those further out only when there is nothing in them.
    for (; wide <= 2 && at < 0; wide++) this.near(x, y, z, wide, (i, d) => { if (d < best) { best = d; at = i; } });
    if (at < 0) return -2 * s; const rough = (p[at] - x) * n[at] + (p[at + 1] - y) * n[at + 1] + (p[at + 2] - z) * n[at + 2]; if (rough < 0.002) return rough;
    // It may be in it. The nearest point of the skin says for certain, for at the hem of a jacket the nearest corner does not.
    const reach = (Math.sqrt(best) + 0.02) ** 2, seen = new Set<number>(), here = new THREE.Vector3(x, y, z), to = new THREE.Vector3(), side = new THREE.Vector3(), share = new THREE.Vector3(); let close = Infinity, deep = rough;
    this.near(x, y, z, 1, (i, d) => {
      if (d > reach) return;
      for (const t of this.of[i / 3] ?? []) {
        if (seen.has(t)) continue; seen.add(t); const [a, b, c] = [0, 1, 2].map((k) => this.skin.tris[t + k] * 3);
        tri.a.fromArray(p, a); tri.b.fromArray(p, b); tri.c.fromArray(p, c); tri.closestPointToPoint(here, to); const l = to.distanceToSquared(here); if (l >= close) continue; close = l;
        if (!tri.getBarycoord(to, share)) continue; side.set(0, 0, 0); for (const [v, w] of [[a, share.x], [b, share.y], [c, share.z]]) { side.x += n[v] * w; side.y += n[v + 1] * w; side.z += n[v + 2] * w; }
        deep = to.sub(here).dot(side.normalize());
      }
    });
    // Beside an edge, where the cloth ends, is not under it.
    if (deep > 0 && deep < Math.sqrt(close) * 0.7) return 0;
    // The lining of an armhole faces inwards, and is the nearest there is to an elbow that is well clear of the coat. Whatever is under cloth has cloth further out, or in front of it or behind it.
    return deep > 0.01 && !this.covered(here) ? 0 : deep;
  }
  private near(x: number, y: number, z: number, wide: number, seen: (i: number, d: number) => void): void { const s = Inside.SIZE, { p } = this.skin; for (let a = -wide; a <= wide; a++) for (let b = -wide; b <= wide; b++) for (let c = -wide; c <= wide; c++) for (const i of this.cells.get(Inside.key(x + a * s, y + b * s, z + c * s)) ?? []) seen(i, (p[i] - x) ** 2 + (p[i + 1] - y) ** 2 + (p[i + 2] - z) ** 2); }
  /** Whether there is any of the skin between a point and the open, going out from the middle: straight, to both sides, and slanting up and down. */
  private covered(p: THREE.Vector3): boolean {
    const { p: q, tris } = this.skin; if (!this.middle) { const m = this.middle = new THREE.Vector3(); for (let i = 0; i < q.length; i += 3) { m.x += q[i]; m.z += q[i + 2]; } m.multiplyScalar(3 / q.length); }
    const out = new THREE.Vector3(p.x - this.middle.x, 0, p.z - this.middle.z).normalize(), hit = new THREE.Vector3(), rays = [0, -0.8, 0.8].flatMap((up) => [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((a) => new THREE.Ray(p, out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a).setY(up).normalize())));
    for (let t = 0; t < tris.length; t += 3) { tri.a.fromArray(q, tris[t] * 3); tri.b.fromArray(q, tris[t + 1] * 3); tri.c.fromArray(q, tris[t + 2] * 3); for (const r of rays) if (r.intersectTriangle(tri.a, tri.b, tri.c, false, hit)) return true; }
    return false;
  }
  private middle: THREE.Vector3 | null = null;
  worst(points: Float32Array): number { const { low, high } = this; let w = 0; for (let i = 0; i < points.length; i += 3) if (points[i] > low[0] && points[i] < high[0] && points[i + 1] > low[1] && points[i + 1] < high[1] && points[i + 2] > low[2] && points[i + 2] < high[2]) w = Math.max(w, this.depth(points[i], points[i + 1], points[i + 2])); return w; }
}

/** Two hands in each other: how deep, and what is left between them. */
export function clasped(a: Points, b: Points): { deep: number; gap: number } {
  let deep = 0, gap = 9;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const box = new THREE.Box3(), v = new THREE.Vector3(), near = new THREE.Vector3(); for (let i = 0; i < q.n; i++) box.expandByPoint(v.fromArray(q.p, i * 3));
    for (let i = 0; i < p.n; i++) {
      v.fromArray(p.p, i * 3); const far = box.distanceToPoint(v); if (far > 0.03) { gap = Math.min(gap, far); continue; }
      let turns = 0, d = Infinity;
      for (let k = 0; k < q.tris.length; k += 3) {
        tri.a.fromArray(q.p, q.tris[k] * 3); tri.b.fromArray(q.p, q.tris[k + 1] * 3); tri.c.fromArray(q.p, q.tris[k + 2] * 3); d = Math.min(d, tri.closestPointToPoint(v, near).distanceToSquared(v));
        ta.copy(tri.a).sub(v); tb.copy(tri.b).sub(v); tc.copy(tri.c).sub(v); const x = ta.length(), y = tb.length(), z = tc.length(); turns += 2 * Math.atan2(ta.dot(tn.copy(tb).cross(tc)), x * y * z + ta.dot(tb) * z + tb.dot(tc) * x + tc.dot(ta) * y);
      }
      d = Math.sqrt(d); if (Math.abs(turns) > 2 * Math.PI) { deep = Math.max(deep, d); gap = 0; } else gap = Math.min(gap, d);
    }
  }
  return { deep, gap };
}
