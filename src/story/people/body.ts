import * as THREE from 'three';
import { clamp, lerp, wrap } from './motion';
import type { FootPose } from './steps';

/**
 * The bones, and how to put a body somewhere: hips and back by angle, hands
 * and feet by place. Every bone starts square to the world, so a bone's
 * rotation is simply how far it has turned from standing with the arms down.
 */

export type BoneRow = [name: string, parent: number, x: number, y: number, z: number];
type V = THREE.Vector3; type Q = THREE.Quaternion;
const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z);

/**
 * An arm: where the wrist is from the shoulder, in arm lengths, across (away
 * from the body), up and ahead; which way the fingers go; which way the palm
 * looks; how far the elbow is out; and how closed the hand is.
 */
export type Arm = [
  x: number, y: number, z: number, fx: number, fy: number, fz: number, px: number, py: number, pz: number,
  out: number, index: number, rest: number, thumb: number,
];

export interface Pose {
  /** Hips from where they stand, in metres; and their turn. */
  hip: { x: number; y: number; z: number; pitch: number; yaw: number; roll: number };
  /** Bend of the whole back, shared out along it. Forward, to the left, sideways. */
  back: { pitch: number; yaw: number; roll: number };
  /** The top of it on its own: breathing, shoulders. */
  breath: number;
  shrug: [number, number];
  head: { pitch: number; yaw: number; roll: number };
  arms: [Arm, Arm];
  feet: [FootPose, FootPose];
  /** How far apart the knees go, for sitting and crouching. */
  knees: number;
  jaw: number;
  eyes: [{ yaw: number; pitch: number }, { yaw: number; pitch: number }];
}

const FINGERS = ['index', 'middle', 'ring'] as const;
const X = vec(1), Y = vec(0, 1);

export class Body {
  readonly bones: THREE.Bone[];
  readonly at: Record<string, number> = {};
  readonly skeleton: THREE.Skeleton;
  readonly armLength: number;
  readonly legLength: number;
  readonly ankle: number;
  /** How far behind and ahead of the ankle the foot meets the floor. */
  readonly heel = 0.052;
  readonly ball: number;
  readonly hipHeight: number;
  /** How a thing in the right hand is turned: along the fingers, out of the palm, to the thumb. */
  readonly grip = new THREE.Quaternion();
  /** Where each bone is and how it is turned, in the actor's own space. */
  private readonly p: V[];
  private readonly q: Q[];
  private readonly off: V[];
  private readonly rest: V[];
  private readonly armRest: { hinge: V; a: V; f: V; hand: Q; fingers: { axis: V; spread: Q }[]; thumb: V; lengths: [number, number] }[] = [];
  private readonly legRest: { a: V; f: V; lengths: [number, number] }[] = [];

  constructor(rows: readonly BoneRow[]) {
    this.bones = rows.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.rest = rows.map((r) => vec(r[2], r[3], r[4]));
    this.off = rows.map((r, i) => r[1] < 0 ? this.rest[i].clone() : this.rest[i].clone().sub(this.rest[r[1]]));
    rows.forEach((r, i) => { this.at[r[0]] = i; this.bones[i].position.copy(this.off[i]); if (r[1] >= 0) this.bones[r[1]].add(this.bones[i]); });
    this.parent = rows.map((r) => r[1]);
    this.p = this.rest.map((v) => v.clone()); this.q = rows.map(() => new THREE.Quaternion());
    this.skeleton = new THREE.Skeleton(this.bones, rows.map((_, i) => new THREE.Matrix4().makeTranslation(-this.rest[i].x, -this.rest[i].y, -this.rest[i].z)));
    const R = (n: string): V => this.rest[this.at[n]], len = (a: string, b: string): number => R(a).distanceTo(R(b)), dir = (a: string, b: string): V => R(b).clone().sub(R(a)).normalize();
    this.armLength = len('armL', 'foreL') + len('foreL', 'handL'); this.legLength = len('thighL', 'shinL') + len('shinL', 'footL');
    this.ankle = R('footL').y; this.hipHeight = R('hips').y; this.ball = R('toeL').z - R('footL').z;
    for (const s of ['L', 'R']) {
      const a = dir('arm' + s, 'fore' + s), f = dir('fore' + s, 'hand' + s), side = s === 'L' ? 1 : -1;
      const fingers = dir('hand' + s, 'middle' + s), across = R('index' + s).clone().sub(R('ring' + s)).normalize();
      const palm = across.cross(fingers).normalize(); if (side > 0) palm.negate();
      if (s === 'R') basis(fingers, palm, this.grip);
      const curl = fingers.clone().cross(palm).normalize(), mid = dir('middle' + s, 'middleTip' + s);
      this.armRest.push({
        a, f, hinge: f.clone().cross(a).normalize(), hand: basis(fingers, palm, new THREE.Quaternion()).invert(), lengths: [len('arm' + s, 'fore' + s), len('fore' + s, 'hand' + s)],
        // The data's hand is spread; a hand at rest is not.
        fingers: FINGERS.map((n) => { const d = dir(n + s, n + 'Tip' + s), flat = d.clone().addScaledVector(palm, -d.dot(palm)).normalize(), m = mid.clone().addScaledVector(palm, -mid.dot(palm)).normalize(); return { axis: curl, spread: new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(flat, m), 0.7) }; }),
        thumb: dir('thumb' + s, 'thumbTip' + s).cross(fingers.clone().add(palm).normalize()).normalize(),
      });
      this.legRest.push({ a: dir('thigh' + s, 'shin' + s), f: dir('shin' + s, 'foot' + s), lengths: [len('thigh' + s, 'shin' + s), len('shin' + s, 'foot' + s)] });
    }
  }

  private readonly parent: number[];

  /** Turns a bone, in the actor's space, and carries its joint along. */
  private put(i: number, q: Q): void {
    const k = this.parent[i];
    this.q[i].copy(q);
    if (k >= 0) { this.p[i].copy(this.off[i]).applyQuaternion(this.q[k]).add(this.p[k]); this.bones[i].quaternion.copy(this.q[k]).invert().multiply(q); } else this.bones[i].quaternion.copy(q);
  }
  /** Turns a bone from where its parent has it. */
  private bend(i: number, local: Q): void { this.put(i, tq.copy(this.q[this.parent[i]]).multiply(local)); }

  place(name: string, out: V): V { return out.copy(this.p[this.at[name]]); }
  turn(name: string): Q { return this.q[this.at[name]]; }
  /** Where a joint is with the head and back straight. */
  standing(name: string): V { return this.rest[this.at[name]]; }

  apply(o: Pose, move: { x: number; z: number; yaw: number }): void {
    const B = this.at, h = B.hips;
    this.p[h].copy(this.rest[h]); this.p[h].x += o.hip.x; this.p[h].y += o.hip.y; this.p[h].z += o.hip.z;
    this.bones[h].position.copy(this.p[h]);
    this.put(h, angles(o.hip.pitch, o.hip.yaw, o.hip.roll));
    const b = o.back, br = o.breath;
    this.bend(B.spine, angles(b.pitch * 0.30, b.yaw * 0.25, b.roll * 0.35)); this.bend(B.chest, angles(b.pitch * 0.34 - br * 0.010, b.yaw * 0.35, b.roll * 0.35)); this.bend(B.upper, angles(b.pitch * 0.36 - br * 0.012, b.yaw * 0.40, b.roll * 0.30));
    this.bend(B.neck, angles(o.head.pitch * 0.42 + br * 0.012, o.head.yaw * 0.38, o.head.roll * 0.4)); this.bend(B.head, angles(o.head.pitch * 0.58 + br * 0.010, o.head.yaw * 0.62, o.head.roll * 0.6));
    this.bend(B.jaw, angles(o.jaw, 0, 0));
    this.bend(B.eyeL, angles(-o.eyes[0].pitch, o.eyes[0].yaw, 0)); this.bend(B.eyeR, angles(-o.eyes[1].pitch, o.eyes[1].yaw, 0));
    this.arm(0, o.arms[0], o.shrug[0], br); this.arm(1, o.arms[1], o.shrug[1], br);
    this.leg(0, o.feet[0], move, o.knees); this.leg(1, o.feet[1], move, o.knees);
  }

  private arm(i: 0 | 1, a: Arm, shrug: number, breath: number): void {
    const s = i === 0 ? 'L' : 'R', side = i === 0 ? 1 : -1, r = this.armRest[i], B = this.at;
    // The shoulder goes a little of the way with the hand.
    const up = shrug * 0.32 + breath * 0.012 + clamp(a[1] + 0.35, 0, 1) * 0.28, ahead = clamp(a[2] - 0.45, 0, 0.7) * 0.32 - clamp(-a[2], 0, 0.5) * 0.4 + clamp(-a[0], 0, 0.7) * 0.22;
    this.bend(B['clavicle' + s], angles(0, -ahead * side, up * side));
    const f = this.q[B.upper], arm = B['arm' + s];
    this.p[arm].copy(this.off[arm]).applyQuaternion(this.q[B['clavicle' + s]]).add(this.p[B['clavicle' + s]]);
    const S = this.p[arm], L = this.armLength, [l1, l2] = r.lengths;
    const to = v1.set(a[0] * side, a[1], a[2]).multiplyScalar(L).applyQuaternion(f); let d = to.length(); const line = v2.copy(to).divideScalar(d || 1); d = clamp(d, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.999);
    const pole = v3.set((0.22 + a[9]) * side, -0.55, -0.80).applyQuaternion(f); pole.addScaledVector(line, -pole.dot(line)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const A = v4.copy(line).multiplyScalar(cos).addScaledVector(pole, sin).normalize(), hinge = v5.copy(line).cross(pole).normalize();
    const wrist = v6.copy(S).addScaledVector(line, d), F = v7.copy(S).addScaledVector(A, l1).sub(wrist).negate().normalize();
    this.put(arm, carry(r.a, r.hinge, A, hinge, qa));
    const Qf = carry(r.f, r.hinge, F, hinge, qb).clone();
    // The hand, then as much of its roll as a forearm gives.
    const fd = v8.set(a[3] * side, a[4], a[5]).normalize().applyQuaternion(f), k = fd.dot(F);
    if (k < 0.45) fd.addScaledVector(F, (0.45 - k) * 1.25).normalize();
    const palm = v9.set(a[6] * side, a[7], a[8]).normalize().applyQuaternion(f), Qh = basis(fd, palm, qc).multiply(r.hand).clone();
    const rel = qd.copy(Qf).invert().multiply(Qh), axis = v10.copy(r.f), along = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z; let roll = 2 * Math.atan2(along, rel.w); if (roll > Math.PI) roll -= 2 * Math.PI; if (roll < -Math.PI) roll += 2 * Math.PI;
    this.put(B['fore' + s], qe.copy(Qf).multiply(qg.setFromAxisAngle(axis, roll * 0.30)));
    this.put(B['twist' + s], qe.copy(Qf).multiply(qg.setFromAxisAngle(axis, roll * 0.68)));
    this.put(B['hand' + s], Qh);
    FINGERS.forEach((n, j) => {
      const c = j === 0 ? a[10] : a[11] * (j === 2 ? 1.08 : 1) + (j === 2 ? 0.04 : 0), g = r.fingers[j];
      this.bend(B[n + s], qe.setFromAxisAngle(g.axis, c * 1.30).multiply(g.spread)); this.bend(B[n + 'Tip' + s], qe.setFromAxisAngle(g.axis, c * 1.75));
    });
    this.bend(B['thumb' + s], qe.setFromAxisAngle(r.thumb, a[12] * 0.7)); this.bend(B['thumbTip' + s], qe.setFromAxisAngle(r.thumb, a[12] * 0.8));
  }

  private leg(i: 0 | 1, foot: FootPose, move: { x: number; z: number; yaw: number }, knees: number): void {
    const s = i === 0 ? 'L' : 'R', side = i === 0 ? 1 : -1, r = this.legRest[i], B = this.at, th = B['thigh' + s];
    this.p[th].copy(this.off[th]).applyQuaternion(this.q[B.hips]).add(this.p[B.hips]);
    const S = this.p[th], [l1, l2] = r.lengths, yaw = wrap(foot.yaw - move.yaw), c = Math.cos(move.yaw), sn = Math.sin(move.yaw), dx = foot.x - move.x, dz = foot.z - move.z;
    const T = v1.set(dx * c - dz * sn, this.ankle + foot.lift, dx * sn + dz * c), line = v2.copy(T).sub(S); let d = line.length(); line.divideScalar(d); d = clamp(d, 0.2, (l1 + l2) * 0.9995);
    const kneeYaw = yaw * 0.6 + knees * side; const pole = v3.set(Math.sin(kneeYaw), 0, Math.cos(kneeYaw)); pole.addScaledVector(line, -pole.dot(line)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos), A = v4.copy(line).multiplyScalar(cos).addScaledVector(pole, sin).normalize(), hinge = v5.copy(line).cross(pole).normalize();
    const F = v6.copy(S).addScaledVector(line, d).sub(v7.copy(S).addScaledVector(A, l1)).normalize(), h0 = v8.set(-1, 0, 0);
    this.put(th, carry(r.a, h0, A, hinge, qa)); this.put(B['shin' + s], carry(r.f, h0, F, hinge, qb));
    this.put(B['foot' + s], angles(-foot.tip, yaw, 0)); this.bend(B['toe' + s], angles(foot.tip < 0 ? foot.tip * 0.9 : 0, 0, 0));
  }

  /** How high the hips may be with both feet where they are. */
  reach(feet: readonly FootPose[], move: { x: number; z: number; yaw: number }, hip: { x: number; z: number; yaw: number; roll: number }): number {
    let most = Infinity;
    for (const i of [0, 1]) {
      const o = this.off[this.at[i ? 'thighR' : 'thighL']], c = Math.cos(move.yaw), s = Math.sin(move.yaw), dx = feet[i].x - move.x, dz = feet[i].z - move.z, fx = dx * c - dz * s, fz = dx * s + dz * c;
      const hx = hip.x + this.rest[this.at.hips].x + o.x * Math.cos(hip.yaw) + o.z * Math.sin(hip.yaw), hz = hip.z + this.rest[this.at.hips].z + o.z * Math.cos(hip.yaw) - o.x * Math.sin(hip.yaw), l = this.legLength * 0.997;
      const flat = Math.min(l * l * 0.8, (fx - hx) ** 2 + (fz - hz) ** 2);
      most = Math.min(most, this.ankle + feet[i].lift + Math.sqrt(l * l - flat) - (o.y + o.x * Math.sin(hip.roll)));
    }
    return most;
  }
}

const v1 = vec(), v2 = vec(), v3 = vec(), v4 = vec(), v5 = vec(), v6 = vec(), v7 = vec(), v8 = vec(), v9 = vec(), v10 = vec();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qd = new THREE.Quaternion(), qe = new THREE.Quaternion(), qg = new THREE.Quaternion(), tq = new THREE.Quaternion(), ta = new THREE.Quaternion(), tb = new THREE.Quaternion();
const e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4(), b1 = vec(), b2 = vec(), b3 = vec();
const angles = (x: number, y: number, z: number): Q => ta.setFromEuler(e.set(x, y, z));

/** Square axes with `a` kept and `b` as near as it can be. */
function basis(a: V, b: V, out: Q): Q {
  b1.copy(a).normalize(); b3.copy(b1).cross(b2.copy(b)).normalize(); if (b3.lengthSq() < 0.5) b3.copy(Math.abs(b1.y) < 0.9 ? Y : X).cross(b1).normalize(); b2.copy(b3).cross(b1);
  return out.setFromRotationMatrix(m.makeBasis(b1, b2, b3));
}
/** The turn that takes one pair of directions to another. */
function carry(a0: V, b0: V, a1: V, b1_: V, out: Q): Q { basis(a0, b0, tb).invert(); return basis(a1, b1_, out).multiply(tb); }

export const mixArm = (a: Arm, b: Arm, k: number): Arm => a.map((x, i) => lerp(x, b[i], k)) as Arm;
