import * as THREE from 'three';
import type { Clothes } from './clothes';
import { DIGITS } from './fingers';
import { curled, handAxes, type Curl, type HandAxes } from './grasp';
import { clamp, ease, lerp, wrap } from './motion';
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

/** A hand that is on something: the place and the turn of its wrist as the actor sees them, how much of the way there it is, and its fingers. */
export interface Lock { p: V; q: Q; k: number; curl: Curl; shut: number; /** How far it has opened to go round it. */ open: number; /** How far the elbow is out. */ out?: number; /** The place is not the actor's, but as their own left hand sees it. */ own?: boolean }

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
  /** The hands that are on something, the left one first. Worked out when the chest is where it will be, and before the arms are. */
  readonly locks: [Lock | null, Lock | null] = [null, null];
  /** What their arms have to stay out of. */
  clothes: Clothes | null = null;
  /** Where each bone is and how it is turned, in the actor's own space. */
  private readonly p: V[];
  private readonly q: Q[];
  private readonly off: V[];
  private readonly rest: V[];
  private readonly armRest: { hinge: V; a: V; f: V; hand: Q; axes: HandAxes; lengths: [number, number] }[] = [];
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
      const a = dir('arm' + s, 'fore' + s), f = dir('fore' + s, 'hand' + s), axes = handAxes((n) => R(n + s), s === 'R');
      this.armRest.push({ a, f, hinge: f.clone().cross(a).normalize(), hand: basis(axes.f, axes.p, new THREE.Quaternion()).invert(), axes, lengths: [len('arm' + s, 'fore' + s), len('fore' + s, 'hand' + s)] });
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
  /** Where an arm begins, before the shoulder goes with it. */
  shoulder(i: 0 | 1, out: V): V { const s = i === 0 ? 'L' : 'R'; return out.copy(this.off[this.at['arm' + s]]).add(this.off[this.at['clavicle' + s]]).applyQuaternion(this.q[this.at.upper]).add(this.p[this.at.upper]); }
  /** Where a joint is with the head and back straight. */
  standing(name: string): V { return this.rest[this.at[name]]; }

  /** `hold` is asked once the chest is where it will be, and says in `locks` what the hands are on. */
  apply(o: Pose, move: { x: number; z: number; yaw: number }, hold?: () => void): void {
    const B = this.at, h = B.hips;
    this.p[h].copy(this.rest[h]); this.p[h].x += o.hip.x; this.p[h].y += o.hip.y; this.p[h].z += o.hip.z;
    this.bones[h].position.copy(this.p[h]);
    this.put(h, angles(o.hip.pitch, o.hip.yaw, o.hip.roll));
    const b = o.back, br = o.breath;
    this.bend(B.spine, angles(b.pitch * 0.30, b.yaw * 0.25, b.roll * 0.35)); this.bend(B.chest, angles(b.pitch * 0.34 - br * 0.010, b.yaw * 0.35, b.roll * 0.35)); this.bend(B.upper, angles(b.pitch * 0.36 - br * 0.012, b.yaw * 0.40, b.roll * 0.30));
    this.bend(B.neck, angles(o.head.pitch * 0.42 + br * 0.012, o.head.yaw * 0.38, o.head.roll * 0.4)); this.bend(B.head, angles(o.head.pitch * 0.58 + br * 0.010, o.head.yaw * 0.62, o.head.roll * 0.6));
    this.bend(B.jaw, angles(o.jaw, 0, 0));
    this.bend(B.eyeL, angles(-o.eyes[0].pitch, o.eyes[0].yaw, 0)); this.bend(B.eyeR, angles(-o.eyes[1].pitch, o.eyes[1].yaw, 0));
    this.leg(0, o.feet[0], move, o.knees); this.leg(1, o.feet[1], move, o.knees);
    this.clothes?.pose(this.p, this.q); hold?.(); this.outside(0, o.arms[0], o.shrug[0], br); if (this.locks[1]?.own) this.folded(o, br); else this.outside(1, o.arms[1], o.shrug[1], br);
  }

  /** An arm, and then once more a little further out if it went into the clothes. It begins with what the last picture needed: mostly that is right. What the left one did for the right one ends as they let go. */
  private outside(i: 0 | 1, a: Arm, shrug: number, breath: number): void {
    const free = 1 - ease(0.85, 1, this.locks[i]?.k ?? 0), own = i === 0 && this.locks[1]?.own ? this.locks[1].k : 1, by = this.push[i].multiplyScalar(Math.min(0.85, free, own)); this.wide[i] = this.wide[i] < 0.01 ? 0 : this.wide[i] * 0.95; if (by.lengthSq() < 1e-7) by.set(0, 0, 0); this.front[i] = a[2] > 0.10 || (this.locks[i]?.k ?? 0) > 0.5; this.arm(i, a, shrug, breath, by); if (!this.clothes) return;
    for (let turn = 0; turn < 4; turn++) {
      const at = this.sunk(i); if (at === 0 || (free < 0.02 && at !== 1)) return;
      // A hand that is on something stays there, and only the elbow can give way.
      if (at === 1 && free < 1) this.wide[i] = Math.min(this.room, this.wide[i] + 0.35 * (1 - free)); by.addScaledVector(w0, free).clampLength(0, FAR); this.arm(i, a, shrug, breath, by);
    }
  }
  /** Whether an arm is in the clothes: 1 for the forearm, 2 for the hand. The way out goes to `w0`. */
  private sunk(i: 0 | 1): 0 | 1 | 2 {
    const s = i === 0 ? 'L' : 'R', B = this.at, ahead = c0.set(0, 0, 1).applyQuaternion(this.q[B.upper]); let most = 0.0015, where: 0 | 1 | 2 = 0;
    const ask = (at: V, thick: number, share: number, part: 1 | 2): void => { const d = this.clothes!.depth(at, thick, w1) + thick; if (d > most) { most = d; where = part; if (this.front[i]) { const back = w1.dot(ahead); if (back < 0) w1.addScaledVector(ahead, -2 * back); } w0.copy(w1).multiplyScalar(d * share); } };
    const hand = this.p[B['hand' + s]], elbow = this.p[B['fore' + s]], clear = this.clothes!.depth(hand, 0, w1) < -0.21;
    const [near, half, far] = this.clothes!.sleeve; ask(w2.copy(elbow).lerp(hand, 0.25), near, 1.6, 1); ask(w2.copy(elbow).lerp(hand, 0.5), half, 1.6, 1); ask(w2.copy(elbow).lerp(hand, 0.75), far, 1.2, 1); ask(hand, 0.026, 1, 2);
    if (i === 1 && !this.locks[1]) this.crossed((d) => { if (d > most) { most = d; where = 2; w0.copy(w1).multiplyScalar(d); } });
    if (!clear) for (const n of DIGITS) { const tip = this.p[B[n + 'Tip' + s]], end = this.p[B[n + 'End' + s]]; ask(this.p[B[n + s]], 0.013, 1, 2); ask(tip, 0.010, 1, 2); ask(end, 0.009, 1, 2); ask(w2.copy(end).sub(tip).add(end), 0.004, 1, 2); }
    return where;
  }
  /** The right arm in the left one: it goes over it, away from the chest. */
  private crossed(found: (deep: number) => void): void {
    const B = this.at, own = [this.p[B.foreR], this.p[B.handR], this.p[B.middleR], this.p[B.middleEndR]], other = [this.p[B.foreL], this.p[B.handL], this.p[B.middleL], this.p[B.middleEndL]];
    if (own[1].distanceTo(other[1]) > this.armLength) return;
    const ahead = w3.set(0, 0, 1).applyQuaternion(this.q[B.upper]);
    for (let m = 0; m < 3; m++) for (let k = 0; k < 3; k++) {
      const [u, v] = closest(own[m], own[m + 1], other[k], other[k + 1]), need = lerp(THICK[m], THICK[m + 1], u) + lerp(THICK[k], THICK[k + 1], v);
      w1.copy(own[m]).lerp(own[m + 1], u).sub(w2.copy(other[k]).lerp(other[k + 1], v)); const deep = need - w1.length(); if (deep <= 0) continue;
      const front = w1.dot(ahead); w1.addScaledVector(ahead, Math.max(0, 0.03 - front) * 2).normalize(); found(front < 0 ? need - front : deep);
    }
  }
  /** How much further an arm is out than was asked for, and how much further its elbow. */
  private readonly push = [vec(), vec()]; private readonly wide: [number, number] = [0, 0];
  /** The arms are somewhere else from one picture to the next, and what they needed there is not needed here. */
  afresh(): void { for (const i of [0, 1] as const) { this.push[i].set(0, 0, 0); this.wide[i] = 0; } }
  /** The furthest an elbow may go out for that: less between the arms of a chair. */
  room = 2.5;
  /** Arms that are ahead of somebody stay there, and do not come out behind them. */
  private readonly front: [boolean, boolean] = [true, true];

  /** The right hand round the left one. The left one comes as near, and as far off the body, as that needs. */
  private folded(o: Pose, breath: number): void {
    const own = this.locks[1]!, p = w3.copy(own.p), q = qo.copy(own.q), hand = this.at.handL, k = own.k ** 3, left = (): void => this.arm(0, o.arms[0], o.shrug[0], breath, this.push[0]);
    for (let turn = 0; ; turn++) {
      if (this.clothes) for (let n = 0; n < (turn < 4 ? 2 : 5) && this.sunk(0); n++) { this.push[0].add(w0).clampLength(0, FAR); left(); }
      own.p.copy(p).applyQuaternion(this.q[hand]).add(this.p[hand]); own.q.copy(this.q[hand]).multiply(q);
      const at = w0.copy(own.p).sub(this.shoulder(1, w1)), far = at.length() - this.armLength * 0.97;
      if (far > 0 && turn < 4) this.push[0].addScaledVector(at, -far * 1.1 * k / at.length()).clampLength(0, FAR);
      else { this.outside(1, o.arms[1], o.shrug[1], breath); if (turn >= 4 || !this.clothes || this.sunk(1) === 0) return; this.push[0].addScaledVector(w0, k).clampLength(0, FAR); }
      left();
    }
  }

  /** How far each forearm is turned round itself, and each hand bent on it. For a check: a real one goes only so far. */
  readonly wrists = [{ roll: 0, bend: 0 }, { roll: 0, bend: 0 }];
  private arm(i: 0 | 1, a: Arm, shrug: number, breath: number, by: V): void {
    const s = i === 0 ? 'L' : 'R', side = i === 0 ? 1 : -1, r = this.armRest[i], B = this.at, lock = this.locks[i], held = lock?.k ?? 0, L = this.armLength;
    // Where a thing wants the wrist, in the same numbers as any other place for it.
    if (lock && held > 0) {
      const S0 = this.shoulder(i, v1), w = v2.copy(lock.p).sub(S0).applyQuaternion(qa.copy(this.q[B.upper]).invert()).divideScalar(L);
      a = [...a] as Arm; a[0] = lerp(a[0], w.x * side, held); a[1] = lerp(a[1], w.y, held); a[2] = lerp(a[2], w.z, held); if (lock.out !== undefined) a[9] = lerp(a[9], lock.out, held);
    }
    // The shoulder goes a little of the way with the hand.
    const up = shrug * 0.32 + breath * 0.012 + clamp(a[1] + 0.35, 0, 1) * 0.28, ahead = clamp(a[2] - 0.45, 0, 0.7) * 0.32 - clamp(-a[2], 0, 0.5) * 0.4 + clamp(-a[0], 0, 0.7) * 0.22;
    this.bend(B['clavicle' + s], angles(0, -ahead * side, up * side));
    const f = this.q[B.upper], arm = B['arm' + s];
    this.p[arm].copy(this.off[arm]).applyQuaternion(this.q[B['clavicle' + s]]).add(this.p[B['clavicle' + s]]);
    const S = this.p[arm], [l1, l2] = r.lengths;
    const to = v1.set(a[0] * side, a[1], a[2]).multiplyScalar(L).applyQuaternion(f); if (lock && held > 0) to.lerp(v2.copy(lock.p).sub(S), held); to.add(by); let d = to.length(); const line = v2.copy(to).divideScalar(d || 1); d = clamp(d, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.999);
    // An elbow looks behind while the arm hangs, at the floor while it reaches out, and ahead once the hand is over the shoulder.
    const over = ease(-0.05, 0.60, w4.copy(line).applyQuaternion(qa.copy(f).invert()).y);
    const pole = v3.set((0.22 + a[9] + this.wide[i]) * side, lerp(-0.55, -0.35, over), lerp(-0.80, 0.80, over)).applyQuaternion(f); pole.addScaledVector(line, -pole.dot(line)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const A = v4.copy(line).multiplyScalar(cos).addScaledVector(pole, sin).normalize(), hinge = v5.copy(line).cross(pole).normalize();
    const wrist = v6.copy(S).addScaledVector(line, d), F = v7.copy(S).addScaledVector(A, l1).sub(wrist).negate().normalize();
    this.put(arm, carry(r.a, r.hinge, A, hinge, qa));
    const Qf = carry(r.f, r.hinge, F, hinge, qb).clone();
    // The hand, then as much of its roll as a forearm gives.
    const fd = v8.set(a[3] * side, a[4], a[5]).normalize().applyQuaternion(f), k = fd.dot(F);
    if (k < 0.45) fd.addScaledVector(F, (0.45 - k) * 1.25).normalize();
    const palm = v9.set(a[6] * side, a[7], a[8]).normalize().applyQuaternion(f), Qh = basis(fd, palm, qc).multiply(r.hand).clone(); if (lock && held > 0) Qh.slerp(lock.q, held);
    const rel = qd.copy(Qf).invert().multiply(Qh), axis = v10.copy(r.f), along = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z; 
    // They were made with the back of the hand to the hip, so a hanging one is most of half a turn from that. It is counted from there: the other way round would wring the sleeve.
    let roll = 2 * Math.atan2(along, rel.w); roll = wrap(roll - HANGS * side) + HANGS * side;
    this.wrists[i].roll = roll * side - HANGS; this.wrists[i].bend = Math.acos(clamp(w4.copy(r.f).applyQuaternion(Qh).dot(F), -1, 1));
    this.put(B['fore' + s], qe.copy(Qf).multiply(qg.setFromAxisAngle(axis, roll * 0.30)));
    this.put(B['twist' + s], qe.copy(Qf).multiply(qg.setFromAxisAngle(axis, roll * 0.68)));
    this.put(B['hand' + s], Qh);
    curled(a[10], a[11], a[12], bent); if (lock && lock.open > 0) for (let j = 0; j < bent.length; j++) { const c = lock.curl[j], wide = j < 12 ? Math.min(c, 0.04 + c * 0.22) : j === 12 ? c - 0.40 : j === 15 ? c : c * 0.4; bent[j] = lerp(lerp(bent[j], wide, lock.open), c, lock.shut); }
    DIGITS.forEach((n, d) => {
      const g = r.axes, axis = d < 4 ? g.curl : g.thumb; qe.setFromAxisAngle(axis, bent[d * 3]);
      this.bend(B[n + s], d < 4 ? qe.multiply(g.spread[d]) : qe.premultiply(qg.setFromAxisAngle(g.round, bent[15])));
      this.bend(B[n + 'Tip' + s], qe.setFromAxisAngle(axis, bent[d * 3 + 1])); this.bend(B[n + 'End' + s], qe.setFromAxisAngle(axis, bent[d * 3 + 2]));
    });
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

const bent: Curl = curled(0, 0, 0);
/** Half as thick as an arm is at the elbow, the wrist, the knuckles and the finger tips. */
const THICK = [0.046, 0.030, 0.024, 0.014] as const;
/** Where two lines come nearest each other, as shares of their length. */
function closest(a: V, b: V, c: V, d: V): [number, number] {
  const u = c1.copy(b).sub(a), v = c2.copy(d).sub(c), w = c3.copy(a).sub(c), uu = u.dot(u), vv = v.dot(v), uv = u.dot(v), uw = u.dot(w), vw = v.dot(w), den = uu * vv - uv * uv;
  const s = den > 1e-9 ? clamp((uv * vw - vv * uw) / den, 0, 1) : 0.5, t = clamp((uv * s + vw) / vv, 0, 1); return [clamp((uv * t - uw) / uu, 0, 1), t];
}
/** How far a forearm is from how it was made when the arm hangs and the thumb is ahead, in radians. */
const HANGS = -2.8;
/** Metres an arm is moved at the most. */
const FAR = 0.24;
const c0 = vec(), c1 = vec(), c2 = vec(), c3 = vec();
const w0 = vec(), w1 = vec(), w2 = vec(), w3 = vec(), w4 = vec(), qo = new THREE.Quaternion();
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
