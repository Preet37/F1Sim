import * as THREE from 'three';
import type { Prop } from '../types';
import type { Body, Lock } from './body';
import { grasp, graspLeft, skinned, type Curl, type Grip, type HandShape, type Hold } from './grasp';
import { clamp, ease, Follow } from './motion';
import { turnedRound, type Carry, type PropModel } from './props';
import { skinOf, type Solid } from './solids';

/**
 * What somebody's hands are on.
 *
 * The thing goes first and the hands follow it: it is somewhere in front of the
 * chest, or lies on a desk, or hangs in the air between two people for as long
 * as both have hold of it, and each hand that is on it stays on its place there.
 * So nothing jumps when it changes hands, and no hand is beside it.
 */

type V = THREE.Vector3; type Q = THREE.Quaternion;
export interface Spot { p: V; q: Q }
const spot = (): Spot => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });

export interface Held { kind: Prop; model: PropModel; /** Taken from somebody who faced this one: it is the other way round. */ turned: boolean }

/** A hand on its way to something, or on it, or on its way back. */
interface Reach { grip: Grip; /** Where the thing is now, as the actor sees it. */ on: () => Spot; /** 0 at rest, 1 when the fingers are shut. */ r: number; want: 0 | 1; /** Seconds it takes. */ slow: number; out?: number; /** Their own left hand. */ own?: boolean; /** What they hold, or are about to. */ thing?: boolean }

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const upright = (turn: readonly [number, number, number], out: Q): Q => out.setFromEuler(eu.set(turn[0], turn[1], turn[2], 'YXZ'));
const eu = new THREE.Euler(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();

/** What two people do with a thing between them, or with only their hands. The place is fixed, in the world, before either of them reaches for it. */
export interface Meeting {
  at: Spot;
  /** Whoever has the thing now. The other one takes it over from here. */
  thing: { held: Held; from: Holding } | null;
}

/** How long two people have hold of it together, and what comes before and after. In seconds from when the arms begin to move. */
export const GIVE = { out: 0.80, reach: 0.40, on: 1.20, over: 1.40, off: 1.60, home: 1.75, long: 2.75 } as const;
export const SHAKE = { met: 0.62, shut: 0.80, off: 1.75, long: 2.45 } as const;

const grips = new WeakMap<HandShape, Map<string, Grip>>();
function gripOf(h: HandShape, left: boolean, key: string, solid: () => Solid, hold: Hold): Grip {
  let all = grips.get(h); if (!all) grips.set(h, all = new Map()); let g = all.get(key + left);
  if (!g) all.set(key + left, g = (left ? graspLeft : grasp)(h, solid(), hold)); return g;
}

export class Holding {
  held: Held | null = null;
  private readonly reach: [Reach | null, Reach | null] = [null, null];
  /** Where it is carried, and where it is on its way from: a place in the world that it leaves by and by. */
  private readonly way = Array.from({ length: 7 }, () => new Follow()); private fresh = true;
  /** What the right hand does next. */
  private after: { r: Reach; in: number } | null = null;
  private pin: { at: Spot; k: number } | null = null;
  private readonly now = spot(); private readonly chest = spot(); private readonly world = spot();

  constructor(private readonly body: Body, private readonly hands: readonly [HandShape, HandShape], private readonly object: THREE.Object3D) {}

  private get size(): number { return this.body.armLength / 0.5; }

  /** Whether a hand is on something, or was a moment ago. */
  busy(i: 0 | 1): boolean { return !!this.reach[i] && !this.reach[i]!.own; }
  /** Which hands are shut on the thing. For a check. */
  on(): [boolean, boolean] { const all = (i: 0 | 1): boolean => !!this.held && !!this.reach[i]?.thing && this.reach[i]!.r >= 1; return [all(0), all(1)]; }

  /** It is in their hands from now on, as if it always had been. */
  have(kind: Prop, model: PropModel): void {
    this.drop(); this.held = { kind, model, turned: false }; this.object.add(model.object); this.fresh = true;
    for (const i of [0, 1] as const) this.grab(i, 0, 1);
  }
  /** It is gone, and so is every reason to have a hand up. */
  drop(): void { this.held?.model.object.removeFromParent(); this.held = null; this.pin = null; this.after = null; this.reach[0] = this.reach[1] = null; }

  /** One hand goes to its place on the thing. */
  private grab(i: 0 | 1, slow: number, r = 0): void {
    const { model, turned, kind } = this.held!, hold = model.holds[i]; if (!hold) return;
    this.reach[i] = { grip: this.gripOn(i, kind, model, turned)!, on: () => this.now, r, want: 1, slow, out: model.carry.out, thing: true };
  }
  private gripOn(i: 0 | 1, kind: Prop, model: PropModel, turned: boolean): Grip | null {
    if (!model.holds[i]) return null; const round = turned ? turnedRound(model) : model;
    return gripOf(this.hands[i], i === 0, kind + (turned ? ' round' : ''), () => round.solid, round.holds[i]!);
  }
  /** Worked out before it is needed, so that nobody waits for it in the middle of a scene. */
  readyToShake(other: Holding): void { shakeGrip(this.hands[1], other.hands[1]); }
  ready(kind: Prop, model: PropModel, turned = false): void { for (const i of [0, 1] as const) this.gripOn(i, kind, model, turned); }

  // -------------------------------------------------------------------------

  /** Takes it out of a drawer, where nobody sees it before the hand is on it, or out of a pocket: then the hand is there already, and has it. */
  fetch(kind: Prop, model: PropModel, drawer: boolean): void { this.drop(); this.held = { kind, model, turned: false }; model.object.visible = !drawer; this.object.add(model.object); this.fresh = true; this.grab(1, 0.7, drawer ? 0 : 1); }

  /** The thing goes out to where the two meet. */
  offers(m: Meeting): void { this.pin = { at: m.at, k: 0 }; }
  /** The other one's hands go to their side of it. For what is held in both hands, both of them. */
  reaches(m: Meeting): void {
    const { kind, model, turned } = m.thing!.held, both = !!model.holds[0] && !model.holds[0].pads, round = this.roundOf(model), at = (): Spot => { const s = this.seen(m.at, this.world); s.q.multiply(q0.copy(round)); return s; };
    for (const i of [0, 1] as const) { if (i === 0 && !both) continue; this.reach[i] = { grip: this.gripOn(i, kind, model, !turned)!, on: at, r: 0, want: 1, slow: GIVE.on - GIVE.reach, out: model.offer.out, thing: true }; }
  }
  private roundOf(m: PropModel): Q { return new THREE.Quaternion().setFromAxisAngle(m.twin === 'y' ? Y : Z, Math.PI); }
  /** From now on it is theirs. Not a hand moves. */
  takesOver(m: Meeting): void {
    const { held, from } = m.thing!, round = this.roundOf(held.model); from.parts(m); if (this.held) { this.held.model.object.removeFromParent(); }
    this.held = { ...held, turned: !held.turned }; this.object.add(held.model.object); const p = m.at.p.clone(), q = m.at.q.clone().multiply(round); this.pin = { at: { p, q }, k: 1 }; this.fresh = true;
    for (const i of [0, 1] as const) { const r = this.reach[i]; if (r) r.on = () => this.now; }
  }
  /** Whoever gave it still has a hand there, and no thing. */
  private parts(m: Meeting): void { const at = this.held?.turned ? this.roundOf(this.held.model) : null; for (const r of this.reach) if (r) { const s = spot(); r.on = () => { this.seen(m.at, s); if (at) s.q.multiply(at); return s; }; } this.held = null; this.pin = null; }
  /** A page is held out in one hand: the other one takes it by the other corner. */
  spares(): void { if (this.held?.model.holds[0]?.pads && this.reach[0]?.want) this.leaves(0, 0.35); }
  /** Hands open and go. */
  lets(slow = 0.6): void { for (const i of [0, 1] as const) this.leaves(i, slow); }
  leaves(i: 0 | 1, slow: number): void { const r = this.reach[i]; if (r) { r.want = 0; r.slow = slow; } }
  /** A hand that is not on it yet, or was needed for something else, comes to it as well. */
  joins(): void { for (const i of [0, 1] as const) if (this.held?.model.holds[i] && !this.reach[i]) this.grab(i, 0.6); }
  /** One hand in the other, with nothing else to do. */
  folds(on: boolean): void {
    const r = this.reach[1]; if (r?.own) { if (r.want !== (on ? 1 : 0)) { r.want = on ? 1 : 0; r.slow = on ? 0.9 : 0.35; } return; }
    if (on && !r && !this.reach[0] && !this.held) this.reach[1] = { grip: ownGrip(this.hands), on: () => this.origin, r: 0, want: 1, slow: 0.9, own: true };
  }
  private readonly origin = spot();
  get folded(): boolean { return !!this.reach[1]?.own; }
  /** The right hand is wanted for something else. */
  frees(): void { this.leaves(1, 0.4); }

  /** Two right hands. `at` looks away from the first of the two; the second one finds it turned round. */
  shakes(at: () => Spot, other: Holding, second: boolean, wait: number): void {
    const round = new THREE.Quaternion().setFromAxisAngle(Y, second ? Math.PI : 0);
    const r: Reach = { grip: shakeGrip(this.hands[1], other.hands[1]), on: () => { const s = this.seen(at(), this.world); s.q.multiply(round); return s; }, r: 0, want: 1, slow: SHAKE.shut, out: 0.30 };
    if (wait > 0) this.after = { r, in: wait }; else this.reach[1] = r;
  }

  /** A place in the world, as the actor sees it. */
  private seen(s: Spot, out: Spot): Spot { const o = this.object; out.p.copy(s.p).sub(o.position); q0.setFromAxisAngle(Y, -o.rotation.y); out.p.applyQuaternion(q0); out.q.copy(q0).multiply(s.q); return out; }
  /** Where the thing would be if they held it out that far, in the world. */
  shoulders(out: V): V { const B = this.body; return this.object.localToWorld(out.copy(B.standing('armL')).add(B.standing('armR')).multiplyScalar(0.5)); }

  // -------------------------------------------------------------------------

  /** Asked every picture, when the chest is where it will be and the arms are not. `where` is how the thing is carried now. */
  step(dt: number, where: Carry, stir: number, rate: number): void {
    const B = this.body, c = this.chest; c.q.copy(B.turn('upper')); c.p.copy(B.standing('armL')).add(B.standing('armR')).multiplyScalar(0.5).sub(B.standing('upper')).applyQuaternion(c.q).add(B.place('upper', v0));
    if (this.held) {
      const w = this.way, to = [...where.at, ...where.turn, where.out]; to.forEach((x, j) => { if (this.fresh) w[j].set(x); else w[j].step(x, rate, dt); }); this.fresh = false;
      const n = this.now; n.p.set(w[0].x, w[1].x, w[2].x).multiplyScalar(this.size).applyQuaternion(c.q).add(c.p); n.p.y += stir; n.q.copy(c.q).multiply(upright([w[3].x, w[4].x, w[5].x], q0));
      if (this.pin && this.pin.k > 0) { const s = this.seen(this.pin.at, this.world), k = this.pin.k; n.p.lerp(s.p, k); n.q.slerp(s.q, k); }
      // Never out of reach of a hand that is on it, however somebody sits or leans.
      if (!this.pin) for (const i of [0, 1] as const) {
        const r = this.reach[i]; if (!r || r.own || r.r < 0.40) continue;
        v1.copy(r.grip.p).applyQuaternion(n.q).add(n.p).sub(B.shoulder(i, v0)); const far = v1.length() - B.armLength * 0.97; if (far > 0) n.p.addScaledVector(v1, -far * ease(0.40, 0.62, r.r) / v1.length());
      }
      const o = this.held.model.object; o.position.copy(n.p); o.quaternion.copy(n.q); if (this.held.turned) o.quaternion.multiply(this.roundOf(this.held.model));
    }
    if (this.after && (this.after.in -= dt) <= 0) { this.reach[1] = this.after.r; this.after = null; }
    for (const i of [0, 1] as const) {
      const r = this.reach[i]; if (!r) { const o = i === 0 && this.reach[1]?.own ? this.reach[1] : null, k = o ? ease(0.1, 0.6, o.r) : 0; B.locks[i] = o ? { p: ORIGIN, q: STILL, k: 0, curl: LOOSE, open: k, shut: k } : null; continue; }
      if (r.slow <= 0) r.r = r.want; else r.r = clamp(r.r + (r.want ? 1 : -1) * dt / r.slow, 0, 1);
      if (r.r >= 1 && this.held) this.held.model.object.visible = true;
      if (r.r <= 0 && !r.want) { this.reach[i] = null; B.locks[i] = null; continue; }
      const s = r.on(), g = r.grip, near = ease(0.45, 0.80, r.r), lock = (B.locks[i] ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), k: 0, curl: g.curl, shut: 0, open: 0 }) as Lock;
      lock.q.copy(s.q).multiply(g.q); lock.p.copy(g.p).applyQuaternion(s.q).add(s.p);
      // It comes from behind the fingers, and from a little off the thing, and goes the same way.
      if (near < 1) { const h = this.hands[i], back = (1 - near) * h.size; v1.copy(h.f).multiplyScalar(-0.55 * back).addScaledVector(h.p, -0.50 * back); if (i === 0) v1.x *= -1; lock.p.add(v1.applyQuaternion(lock.q)); }
      lock.k = ease(0, 0.62, r.r); lock.curl = g.curl; lock.open = ease(0.1, 0.5, r.r); lock.shut = ease(0.72, 1, r.r); lock.out = r.out; lock.own = r.own;
    }
  }
  /** How far it has gone to the place it is pinned to. */
  pinned(k: number): void { if (this.pin) { this.pin.k = k; if (k <= 0) this.pin = null; } }
  get pinnedAt(): number { return this.pin?.k ?? 0; }
}

const ORIGIN = new THREE.Vector3(), STILL = new THREE.Quaternion();
/** A left hand that lies in the right one. */
const LOOSE: Curl = [0.22, 0.26, 0.14, 0.26, 0.30, 0.16, 0.30, 0.34, 0.18, 0.34, 0.38, 0.20, 0.20, 0.25, 0.20, 0.95];
const own = new WeakMap<HandShape, Grip>();
/** The right hand round the back of the left one, from the thumb across to the little finger. */
function ownGrip([left, right]: readonly [HandShape, HandShape]): Grip {
  const had = own.get(right); if (had) return had;
  const { p, n } = skinned(left, LOOSE), flip = (v: V): V => v.clone().setX(-v.x), f = flip(left.f), palm = flip(left.p), little = flip(left.curl).negate(); for (let i = 0; i < p.length; i += 3) { p[i] *= -1; n[i] *= -1; }
  const g = grasp(right, skinOf(p, n), { at: f.clone().multiplyScalar(left.size * 1.02).toArray(), fingers: little.addScaledVector(f, -0.18).toArray(), palm: palm.toArray(), along: 0.78, most: 0.8 }); own.set(right, g); return g;
}

/** Where the palms meet, for a hand whose fingers go away from its owner. The other one is the same, turned round. */
const PALMS: Hold = { at: [0, 0, 0], fingers: [0, -0.45, 1], palm: [1, 0, 0], along: 0.70, across: 0.10 };
const FLAT: Curl = [0.16, 0.12, 0.08, 0.18, 0.12, 0.08, 0.20, 0.14, 0.08, 0.22, 0.14, 0.08, -0.10, 0.05, 0.05, 0.10];
const shaken = new WeakMap<HandShape, WeakMap<HandShape, Grip>>();
/** Two right hands laid palm to palm until the skin meets, and then shut on each other. */
function shakeGrip(mine: HandShape, theirs: HandShape): Grip {
  const had = shaken.get(mine)?.get(theirs); if (had) return had;
  const v = new THREE.Vector3(), round = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI), hands = [mine, theirs], laid = hands.map((h) => grasp(h, (x) => -x, { ...PALMS, idle: { index: 0.1, middle: 0.1, ring: 0.1, little: 0.1, thumb: 0.05 } }));
  /** The other one's skin, where the one on this side finds it. */
  const facing = (i: number, curl = FLAT): Solid => {
    const { p, n } = skinned(hands[i], curl), g = laid[i], q = round.clone().multiply(g.q), at = g.p.clone().applyQuaternion(round);
    for (let k = 0; k < p.length; k += 3) { v.fromArray(p, k).applyQuaternion(q).add(at).toArray(p, k); v.fromArray(n, k).applyQuaternion(q).toArray(n, k); } return skinOf(p, n);
  };
  // Two hollow palms go closer than two boards.
  const skin = skinned(mine, FLAT).p.subarray(0, mine.at.length);
  for (let i = 0; i < 8; i++) { const other = facing(1), g = laid[0]; let gap = Infinity; for (let k = 0; k < skin.length; k += 3) { v.fromArray(skin, k).applyQuaternion(g.q).add(g.p); gap = Math.min(gap, other(v.x, v.y, v.z)); } if (Math.abs(gap) < 4e-4) break; for (const l of laid) l.p.x += gap * 0.45; }
  // One of them shuts first, and the other one finds its fingers there.
  const close = (i: number, curl: Curl): Grip => grasp(hands[i], facing(1 - i, curl), { ...PALMS, there: laid[i], most: 0.9, thumbAt: [0.012, 0.055, 0.035] }), one = close(1, FLAT), shut = [close(0, one.curl), one];
  hands.forEach((h, i) => { let all = shaken.get(h); if (!all) shaken.set(h, all = new WeakMap()); all.set(hands[1 - i], shut[i]); }); return shut[0];
}
