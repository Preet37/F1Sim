import * as THREE from 'three';
import type { BoneRow } from './body';
import { DIGITS } from './fingers';
import { mirrored, type Solid } from './solids';

/**
 * How a hand closes on a thing.
 *
 * Nobody's hand is the same size, and a glove is thicker than a hand, so a hold
 * is not a list of angles. It says where on the thing the hand goes and which
 * way it is turned. Here the hand is laid against the thing, and then each finger
 * shuts, joint after joint, until the skin of it touches. It is worked out on a
 * right hand; a left one is a right one in a mirror.
 */

type V = THREE.Vector3; type Q = THREE.Quaternion;
type Three = readonly [number, number, number];

/** Three joints for each finger from the first to the little one, three for the thumb, and how far the thumb has come round to face them. */
export type Curl = number[];
export const JOINTS = 16;

/** Which way a hand is made, standing with the arms down. */
export interface HandAxes { /** Along the fingers. */ f: V; /** Out of the palm. */ p: V; /** Fingers shut round this. */ curl: V; spread: Q[]; thumb: V; /** The thumb comes round this. */ round: V; size: number }

export function handAxes(joint: (name: string) => V, right: boolean): HandAxes {
  const dir = (a: string, b: string): V => joint(b).clone().sub(joint(a)).normalize(), f = dir('hand', 'middle'), across = joint('index').clone().sub(joint('ring')).normalize(), p = across.clone().cross(f).normalize(); if (!right) p.negate();
  const curl = f.clone().cross(p).normalize(), side = curl.clone().multiplyScalar(right ? 1 : -1), flat = (d: V): V => d.clone().addScaledVector(p, -d.dot(p)).normalize(), mid = flat(dir('middle', 'middleTip'));
  // The data's hand is spread; a hand at rest is not.
  const spread = DIGITS.slice(0, 4).map((n) => new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(flat(dir(n, n + 'Tip')), mid), n === 'little' ? 0.6 : 0.7));
  return { f, p, curl, spread, thumb: dir('thumb', 'thumbTip').cross(f.clone().add(p).normalize()).normalize(), round: side.clone().cross(p).normalize(), size: joint('hand').distanceTo(joint('middle')) };
}

/** What an open hand does when nothing is asked of it: how closed the first finger, the others and the thumb are. */
export function curled(index: number, rest: number, thumb: number, out: Curl = []): Curl {
  for (let d = 0; d < 4; d++) { const c = d === 0 ? index : d === 1 ? rest : d === 2 ? rest * 1.08 + 0.04 : rest * 1.14 + 0.07; out[d * 3] = c * 1.22; out[d * 3 + 1] = c * 1.42; out[d * 3 + 2] = c * 0.78; }
  out[12] = thumb * 0.7; out[13] = thumb * 0.55; out[14] = thumb * 0.45; out[15] = 0; return out;
}

/** The skin of a right hand, from the wrist, and what moves each point of it. */
export interface HandShape extends HandAxes { at: Float32Array; normal: Float32Array; bone: Uint8Array; share: Float32Array; main: Uint8Array; joints: V[]; /** The end of the sleeve, which another hand has to go round as well: places and ways out. */ cuff: { p: number[]; n: number[] } }

const shapes = new WeakMap<THREE.BufferGeometry, [HandShape, HandShape]>();
/** Both hands of whoever wears this: the left one first, and in the mirror. */
export function handsOf(wear: THREE.BufferGeometry, rows: readonly BoneRow[]): [HandShape, HandShape] {
  let both = shapes.get(wear); if (both) return both;
  const pos = wear.getAttribute('position'), nor = wear.getAttribute('normal'), skin = wear.getAttribute('skinIndex'), weight = wear.getAttribute('skinWeight');
  both = ['L', 'R'].map((s) => {
    const flip = s === 'L' ? -1 : 1, joint = (n: string): V => { const r = rows.find((q) => q[0] === n + s)!; return new THREE.Vector3(r[2] * flip, r[3], r[4]); }, wrist = joint('hand');
    const names = ['hand', ...DIGITS.flatMap((d) => [d, d + 'Tip', d + 'End'])], local = new Map(names.map((n, i) => [rows.findIndex((r) => r[0] === n + s), i]));
    const at: number[] = [], normal: number[] = [], bone: number[] = [], share: number[] = [], main: number[] = [], cuff = { p: [] as number[], n: [] as number[] }, down = joint('middle').sub(wrist).normalize();
    for (let i = 0; i < pos.count; i++) {
      const by = new Float32Array(JOINTS); let mine = 0;
      for (let k = 0; k < 4; k++) { const w = weight.getComponent(i, k), b = local.get(skin.getComponent(i, k)); if (b !== undefined) mine += w; by[b ?? 0] += w; }
      if (mine < 0.5) { const p = new THREE.Vector3(pos.getX(i) * flip, pos.getY(i), pos.getZ(i)).sub(wrist), x = p.dot(down); if (x > -0.06 && p.lengthSq() - x * x < 0.0036 && rows[skin.getX(i)][0].endsWith(s)) { cuff.p.push(p.x, p.y, p.z); cuff.n.push(nor.getX(i) * flip, nor.getY(i), nor.getZ(i)); } continue; }
      const four = [...by].map((w, b) => [b, w]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = four.reduce((a, x) => a + x[1], 0);
      at.push(pos.getX(i) * flip - wrist.x, pos.getY(i) - wrist.y, pos.getZ(i) - wrist.z); normal.push(nor.getX(i) * flip, nor.getY(i), nor.getZ(i)); for (const [b, w] of four) { bone.push(b); share.push(w / sum); } main.push(four[0][0]);
    }
    return { ...handAxes(joint, true), at: Float32Array.from(at), normal: Float32Array.from(normal), bone: Uint8Array.from(bone), share: Float32Array.from(share), main: Uint8Array.from(main), joints: names.map((n) => joint(n).sub(wrist)), cuff };
  }) as [HandShape, HandShape];
  shapes.set(wear, both); return both;
}

// ---------------------------------------------------------------------------

/** Where the bones of a hand are, from its wrist. */
class Pose {
  readonly p = Array.from({ length: JOINTS }, () => new THREE.Vector3()); readonly q = Array.from({ length: JOINTS }, () => new THREE.Quaternion());
  constructor(readonly h: HandShape) {}
  digit(d: number, a: Curl): void {
    const { h, p, q } = this, b = d * 3 + 1;
    if (d < 4) q[b].setFromAxisAngle(h.curl, a[d * 3]).multiply(h.spread[d]); else q[b].setFromAxisAngle(h.round, a[15]).multiply(tq.setFromAxisAngle(h.thumb, a[12]));
    p[b].copy(h.joints[b]);
    for (let j = 1; j < 3; j++) { q[b + j].copy(q[b + j - 1]).multiply(tq.setFromAxisAngle(d < 4 ? h.curl : h.thumb, a[d * 3 + j])); p[b + j].copy(h.joints[b + j]).sub(h.joints[b + j - 1]).applyQuaternion(q[b + j - 1]).add(p[b + j - 1]); }
  }
  /** A point of the skin, from the wrist. */
  skin(i: number, out: V, from = this.h.at, turn = false): V {
    const { h, p, q } = this; out.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = h.share[i * 4 + k]; if (w < 1e-3) continue; const b = h.bone[i * 4 + k]; tv.fromArray(from, i * 3); if (b > 0) { if (!turn) tv.sub(h.joints[b]); tv.applyQuaternion(q[b]); if (!turn) tv.add(p[b]); } out.addScaledVector(tv, w); }
    return out;
  }
}
const tv = new THREE.Vector3(), tw = new THREE.Vector3(), tq = new THREE.Quaternion(), m4 = new THREE.Matrix4();

/** A hand on a thing: its wrist and its turn as the thing sees them, and its fingers. */
export interface Grip { p: V; q: Q; curl: Curl }

/** Where a hand goes on a thing, as if it were a right hand; a left one takes the same place in the mirror. */
export interface Hold {
  /** The point of the thing that the hand is laid against, and which way the fingers and the palm are turned. */
  at: Three; fingers: Three; palm: Three;
  /** What lies there: how far along the hand, from the wrist (0) to the knuckles (1) and beyond; and across it, to the thumb. */
  along?: number; across?: number;
  /** Laid on with the pads of the fingers, bent like this, and not with the palm. */
  pads?: readonly [number, number, number];
  /** Fingers that do not take part, and how closed they are. */
  idle?: Partial<Record<(typeof DIGITS)[number], number>>;
  /** What the thumb may not go into, when it is not the same as for the fingers: paper has two sides. */
  thumbIn?: Solid; /** Where the end of the thumb would like to be. */ thumbAt?: Three;
  /** How far the fingers may shut, when it is less than a fist. */ most?: number;
  /** The hand is here already, and only its fingers are left to do. */ there?: { p: V; q: Q };
}

/** Skin and thing just meet: less than this between them, in metres. */
const TOUCH = 0.0004;

export function grasp(h: HandShape, solid: Solid, o: Hold): Grip {
  const q = o.there?.q.clone() ?? new THREE.Quaternion().setFromRotationMatrix(square(o.fingers, o.palm)).multiply(new THREE.Quaternion().setFromRotationMatrix(square(h.f.toArray() as unknown as Three, h.p.toArray() as unknown as Three)).invert());
  const pose = new Pose(h), curl = curled(0.02, 0.02, 0.1), palm = new THREE.Vector3(...o.palm).normalize(), n = h.main.length, thumbIn = o.thumbIn ?? solid, pads = o.pads; curl[15] = 0.2;
  if (pads) for (let d = 0; d < 4; d++) for (let j = 0; j < 3; j++) curl[d * 3 + j] = pads[j];
  for (const [name, c] of Object.entries(o.idle ?? {})) { const d = DIGITS.indexOf(name as (typeof DIGITS)[number]); const at = curled(c!, c!, c!); for (let j = 0; j < 3; j++) curl[d * 3 + j] = at[d * 3 + j]; }
  for (let d = 0; d < 5; d++) pose.digit(d, curl);
  const of = (b: (bone: number) => boolean): number[] => { const l: number[] = []; for (let i = 0; i < n; i++) if (b(h.main[i])) l.push(i); return l; };
  const p = new THREE.Vector3(), near = (list: number[], s: Solid): [number, number] => { let d = Infinity, who = 0; for (const i of list) { pose.skin(i, tw).applyQuaternion(q).add(p); const e = s(tw.x, tw.y, tw.z); if (e < d) { d = e; who = i; } } return [d, who]; };

  // The hand comes down on it from the side the palm looks away from.
  const idle = (d: number): boolean => o.idle?.[DIGITS[d]] !== undefined;
const beyond = (b: number): V => pose.p[b].clone().addScaledVector(tw.copy(pose.p[b]).sub(pose.p[b - 1]), 0.5);
  const anchor = pads ? beyond(3).add(beyond(6)).multiplyScalar(0.5) : h.f.clone().multiplyScalar((o.along ?? 0.72) * h.size).addScaledVector(h.curl, (o.across ?? -0.04) * h.size);
  p.set(...o.at).sub(anchor.applyQuaternion(q)).addScaledVector(palm, -0.13);
  const lands = pads ? of((b) => b > 0 && b < 13 && !idle(Math.floor((b - 1) / 3))) : of((b) => b === 0 || b === 1 || b === 4 || b === 7 || b === 10);
  if (o.there) p.copy(o.there.p); else for (let i = 0; i < 60; i++) { const [d] = near(lands, solid); if (d < TOUCH) break; p.addScaledVector(palm, Math.min(d - TOUCH * 0.5, 0.02)); if (i > 40 && d > 0.05) break; }

  /** Shuts one digit from where it is. What touches first holds the joints before it; those after it go on. */
  const parts = (d: number): number[][] => [0, 1, 2].map((j) => of((b) => b === d * 3 + 1 + j)), own = h.size * 0.13;
  const shut = (d: number, s: Solid, rate: Three, limit: Three, a: Curl): number => {
    const mine = parts(d), all = mine.flat(); let free = 0, gap = Infinity;
    // Not through its own palm either.
    const self: Solid = d === 4 ? s : (x, y, z) => { tv.set(x, y, z).sub(p).applyQuaternion(tq.copy(q).invert()); const l = tv.dot(h.f) / h.size; return Math.min(s(x, y, z), l < 0.98 && l > 0.1 ? tv.dot(h.p) - own : 1); };
    pose.digit(d, a);
    // In it already: open first.
    for (let i = 0; i < 24 && near(all, s)[0] < -TOUCH; i++) { a[d * 3] -= 0.03; if (d < 4) a[d * 3 + 1] = Math.max(0, a[d * 3 + 1] - 0.02); pose.digit(d, a); }
    for (let i = 0; i < 90 && free < 3; i++) {
      const [e, who] = near(mine.slice(free).flat(), self); gap = e;
      if (e < TOUCH) { free = Math.max(free, (h.main[who] - 1) % 3) + 1; continue; }
      const step = Math.min(0.16, Math.max(0.004, e / (h.size * 0.75))) / (rate[0] + rate[1] + rate[2]) * 2; let moved_ = false;
      for (let j = free; j < 3; j++) { const was = a[d * 3 + j], to = Math.min(limit[j], was + step * rate[j]); if (to > was + 1e-5) moved_ = true; a[d * 3 + j] = to; }
      if (!moved_) break; pose.digit(d, a);
    }
    return gap;
  };
  const most = o.most ?? 1, limit: Three = [1.45 * most, 1.75 * most, 1.15 * most];
  // Paper is where both its sides are.
  const thing: Solid = o.thumbIn ? (x, y, z) => Math.max(solid(x, y, z), thumbIn(x, y, z)) : solid, on = [false, false, false, false];
  for (let d = 0; d < 4; d++) if (!idle(d)) { shut(d, solid, pads ? [1, 0.25, 0.15] : [1, 1.05, 0.7], limit, curl); on[d] = near(parts(d).flat(), thing)[0] < 0.004; }
  // One that went past the edge and found nothing does as the one beside it.
  for (let d = 0; d < 4; d++) if (!idle(d) && !on[d]) {
    const by = [1, 2, 3].flatMap((k) => [d - k, d + k]).find((k) => on[k]); if (by === undefined) continue;
    const was = curl.slice(d * 3, d * 3 + 3); for (let j = 0; j < 3; j++) curl[d * 3 + j] = curl[by * 3 + j] + 0.07 * (d - by); pose.digit(d, curl);
    if (near(parts(d).flat(), solid)[0] < -TOUCH) { was.forEach((x, j) => { curl[d * 3 + j] = x; }); pose.digit(d, curl); }
  }

  // The thumb can come at it from many sides. The best is the one whose end lies on the thing, across from the fingers.
  if (!idle(4)) {
    const end = of((b) => b === 15), tips = [2, 5].map((b) => pose.p[b + 1].clone()), goal = o.thumbAt ? new THREE.Vector3(...o.thumbAt) : null; let best = Infinity, kept = curl.slice(12, 16);
    const fingers = [1, 2, 3, 4, 5, 6].map((b) => [pose.p[b].clone(), b % 3 === 0 ? pose.p[b].clone().add(tv.copy(pose.p[b]).sub(pose.p[b - 1]).multiplyScalar(0.9)) : pose.p[b + 1].clone()] as const), seg = new THREE.Line3();
    for (const round of [-0.35, -0.1, 0.15, 0.4, 0.65, 0.9, 1.15, 1.4]) for (const base of [-0.35, -0.1, 0.15, 0.4]) {
      const a = curl.slice(); a[12] = base; a[13] = 0.02; a[14] = 0.02; a[15] = round;
      shut(4, thumbIn, [0.7, 0.8, 0.8], [0.75, 0.85, 0.95], a);
      const [gap] = near(end, thing), deep = -near(parts(4).flat(), thumbIn)[0], tip = pose.skin(end[0], new THREE.Vector3()); tip.set(0, 0, 0); for (const i of end) tip.add(pose.skin(i, tw)); tip.multiplyScalar(1 / end.length);
      // Clear of the fingers, bent as thumbs like to be, and near where it was wanted.
      let clear = 1; for (const [x, y] of fingers) { seg.set(x, y); for (const at of [tip, pose.p[15], tw.copy(tip).lerp(pose.p[15], 0.5).clone()]) clear = Math.min(clear, seg.closestPointToPoint(at, true, tv).distanceTo(at)); }
      const cost = Math.max(0, deep - TOUCH) * 300 + Math.max(0, gap) * 60 + Math.max(0, h.size * 0.165 - clear) * 90 + Math.abs(round - 0.35) * 0.12 + Math.abs(a[12] - 0.15) * 0.10 + (a[13] + a[14]) * 0.05 + (goal ? tw.copy(tip).applyQuaternion(q).add(p).distanceTo(goal) * 12 : Math.min(...tips.map((t) => t.distanceTo(tip))) * 2.5);
      if (cost < best) { best = cost; kept = a.slice(12, 16); }
    }
    kept.forEach((x, j) => { curl[12 + j] = x; }); pose.digit(4, curl);
  }
  return { p, q, curl };
}

/** The same for a left hand. */
export function graspLeft(h: HandShape, solid: Solid, o: Hold): Grip {
  const g = grasp(h, mirrored(solid), o.thumbIn ? { ...o, thumbIn: mirrored(o.thumbIn) } : o); g.p.x *= -1; g.q.set(g.q.x, -g.q.y, -g.q.z, g.q.w); return g;
}

/** Square axes: along the fingers, out of the palm, and across. */
function square(f: Three, p: Three): THREE.Matrix4 {
  const a = new THREE.Vector3(...f).normalize(), c = a.clone().cross(tv.set(...p)).normalize(); return m4.clone().makeBasis(a, c.clone().cross(a), c);
}

/** The skin of a hand with its fingers like this, and the end of its sleeve, for another hand to close on: places and ways out, from the wrist. */
export function skinned(h: HandShape, curl: Curl): { p: Float32Array; n: Float32Array } {
  const pose = new Pose(h), n = h.main.length, p = new Float32Array(n * 3), w = new Float32Array(n * 3), v = new THREE.Vector3(); for (let d = 0; d < 5; d++) pose.digit(d, curl);
  for (let i = 0; i < n; i++) { pose.skin(i, v).toArray(p, i * 3); pose.skin(i, v, h.normal, true).normalize().toArray(w, i * 3); } return { p: Float32Array.from([...p, ...h.cuff.p]), n: Float32Array.from([...w, ...h.cuff.n]) };
}
