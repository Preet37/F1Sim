import * as THREE from 'three';
import type { Actor, Mouth, Seat } from '../contracts';
import type { HelmetDesign } from '../../career/Identity';
import type { Act, CastId, Mood, Prop } from '../types';
import { Body, mixArm, type Arm, type Pose } from './body';
import { Face } from './face';
import type { Figure } from './figure';
import { DO, HABITS, HOLDS, STANDS, TALK, type Gesture, type Stand } from './hands';
import { clamp, Drift, ease, Follow, lerp, seeded, toward, wrap, type Random } from './motion';
import type { Shape } from './moods';
import type { TeamLook } from './team';
import type { DriverFace } from './driver';
import type { PropModel } from './props';
import { makeSling } from './sling';
import { beside, chain, feetAfter, footAt, through, turnTrip, walkTrip, type FootPose, type Place, type Trip } from './steps';

export interface PersonOptions {
  /** How high a chair is. */
  seat?: number;
  /** One arm in a sling, from now on. */
  sling?: boolean;
  /** Whose colours team clothes are in, and what they say. Kestrel, or Albion for the one who drives for them. */
  team?: TeamLook;
  /** For the driver: the helmet they designed. */
  helmet?: HelmetDesign;
  /** So that two of the same figure do not move as one. */
  seed?: string;
  /** For the driver: no helmet, but this face. See `driver.ts` for what there is. */
  face?: DriverFace;
}

/** What the outside of a person needs moved every frame. */
export interface Skin {
  object: THREE.Object3D;
  morphs: { influences: number[]; at: Partial<Record<Shape, number>> }[];
  /** What a coat does when its owner sits down. */
  lap: { influences: number[]; at: number }[];
  /** For each eye: how far it has turned, and where its lids are. */
  gaze: THREE.Vector2[]; lids: THREE.Vector2[]; lidsAtRest: readonly THREE.Vector2[]; shut: THREE.Vector2;
  props(p: Prop): PropModel;
  dispose(): void;
}

type V = THREE.Vector3;
const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z);
const SPEED: Partial<Record<Mood, number>> = { tired: 0.95, sad: 0.9, quiet: 1.0, urgent: 1.65, shout: 1.65, laugh: 1.25 };
/** How far the eyes and the head can go. The head is what the neck and the top of the back add up to. */
export const LIMITS = { eyeYaw: 0.60, eyeUp: 0.38, eyeDown: 0.46, headYaw: 1.10, headUp: 0.50, headDown: 0.62 } as const;

const SLUNG: Arm = [-0.36, -0.44, 0.42, -0.98, 0.12, 0.18, -0.1, 0.05, -1, 0.35, 0.25, 0.3, 0.3];

interface Doing { act: Act['act']; from: number; to: number; prop?: Prop; done?: boolean; away?: number }

export class Person implements Actor {
  readonly object: THREE.Object3D;
  readonly body: Body;
  readonly face: Face;
  private readonly r: Random;
  private t = 0;
  private target: V | null = null;
  private wander = vec(0, 1.6, 3); private wanderAt = 0; private roundAt = 7;
  private dart = { yaw: 0, pitch: 0, at: 0, off: false };
  private readonly look2 = { yaw: new Follow(), pitch: new Follow(), roll: new Follow() };
  private readonly eye = { yaw: 0, pitch: 0 };
  private speaking = false;
  /** How much they are talking, which comes and goes, and the nod on a stressed word, which starts at rest. */
  private talk = 0; private readonly knock = new Follow();
  private trip: Trip | null = null; private tripAt = 0;
  private place: Place = { x: 0, z: 0, yaw: 0 };
  private set = { x: 0, z: 0, yaw: 0 };
  private feet: [Place, Place];
  private readonly foot: [FootPose, FootPose] = [{ x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }, { x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }];
  private low: 'stand' | 'sit' | 'crouch' = 'stand'; private readonly sat = new Follow(); private readonly squat = new Follow();
  private doing: Doing | null = null;
  private held: { kind: Prop; model: PropModel; out: number } | null = null;
  private readonly arms: Follow[][]; private readonly armNow: [Arm, Arm];
  private stand: Stand; private standAt = 0;
  private gesture: { kind: Gesture; hands: [boolean, boolean]; until: number } | null = null; private restUntil = 0;
  private readonly push: [V, V] = [vec(), vec()]; private readonly pushV: [V, V] = [vec(), vec()];
  private weight = { x: new Follow(), to: 0.6, at: 0 };
  private nods: { at: number; size: number; n: number }[] = []; private nodAt = 2;
  private readonly drift: Drift[];
  private readonly walkMix = new Follow(); private readonly laugh = new Follow();
  private sling: boolean;
  private readonly pose: Pose;
  seat: Seat;

  constructor(readonly id: CastId, figure: Figure, private readonly skin: Skin, body: Body, options: PersonOptions = {}) {
    this.r = seeded(options.seed ?? id); this.object = skin.object; this.body = body; this.face = new Face(this.r); this.seat = { high: options.seat ?? 0.46, back: 0.30 }; this.sling = options.sling ?? false;
    this.jaw = figure.header.jaw * Math.PI / 180;
    this.drift = Array.from({ length: 10 }, () => new Drift(this.r));
    this.feet = [beside(this.place, 0), beside(this.place, 1)];
    this.stand = this.habit.stand[0]; this.standAt = 5 + this.r() * 8;
    this.armNow = STANDS[this.stand].map((a, i) => [...(this.sling && i === 0 ? SLUNG : a)]) as [Arm, Arm]; this.arms = this.armNow.map((a) => a.map((x) => new Follow(x)));
    this.pose = {
      hip: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }, back: { pitch: 0, yaw: 0, roll: 0 }, breath: 0, shrug: [0, 0], head: { pitch: 0, yaw: 0, roll: 0 },
      arms: this.armNow, feet: this.foot, knees: 0.05, jaw: 0, eyes: [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }],
    };
    this.update(0);
    if (this.sling) body.bones[body.at.upper].add(makeSling(body));
  }
  private readonly jaw: number;
  private get habit(): (typeof HABITS)[string] { return HABITS[this.id] ?? HABITS.owen; }

  eyes(out: V): V {
    this.object.updateWorldMatrix(true, false);
    this.body.place('eyeL', out).add(this.body.place('eyeR', v0)).multiplyScalar(0.5);
    return this.object.localToWorld(out);
  }
  thing(out: V): V | null { return this.held ? this.held.model.object.getWorldPosition(out) : null; }
  look(at: V | null): void { if (!at) { this.target = null; return; } if (!this.target || this.target.distanceTo(at) > 0.35) { this.dart.off = false; this.dart.at = this.t + 0.8; if (this.r() < 0.5) this.face.blink(); } this.target = (this.target ?? vec()).copy(at); }
  feel(mood: Mood): void { this.face.feel(mood); }
  mouth(shape: Mouth): void { this.face.mouth(shape); }
  talking(on: boolean): void { if (on && !this.speaking) this.restUntil = this.t + 0.15 + this.r() * 0.5; if (!on && this.speaking) { this.nodAt = this.t + 1.5 + this.r() * 3; if (this.gesture) this.gesture.until = Math.min(this.gesture.until, this.t + 0.5); } this.speaking = on; }

  hold(prop: Prop | null): void {
    if (this.held && this.held.kind !== prop) { this.held.model.object.removeFromParent(); this.held = null; }
    if (prop && !this.held) { const model = this.skin.props(prop); this.held = { kind: prop, model, out: 0 }; (model.both ? this.object : this.body.bones[this.body.at.handR]).add(model.object); }
  }

  act(act: Act['act'], prop?: Prop): number {
    const t = this.t, go = (seconds: number): number => { this.doing = { act, from: t, to: t + seconds, prop }; this.gesture = null; return seconds; };
    switch (act) {
      case 'sit': this.settle(); this.low = 'sit'; return 1.5;
      case 'crouch': this.settle(); this.low = 'crouch'; return 1.3;
      case 'stand': { const was = this.low; this.low = 'stand'; return was === 'stand' ? 0.2 : 1.4; }
      case 'turn': { const w = this.towardTarget(), by = Math.abs(w) > 0.35 ? w : Math.PI; return this.go(turnTrip(this.place, { ...this.place, yaw: this.place.yaw + by }, this.feet, this.pace())); }
      case 'give': if (prop) this.hold(prop); return go(2.1);
      case 'take': return go(2.0);
      case 'show': if (prop) this.hold(prop); return go(3.2);
      case 'point': return go(2.0);
      case 'handshake': return go(2.4);
      case 'lift': return go(3.4);
      case 'wave': return go(4.2);
      case 'spray': return go(6.5);
      case 'lookaway': { const s = go(2.6); this.doing!.away = (this.r() < 0.5 ? -1 : 1) * (0.55 + 0.25 * this.r()); return s; }
      default: return 0;
    }
  }

  walkTo(to: V, facing: number, by?: readonly { x: number; z: number }[]): number {
    this.settle();
    const trip = this.way(to, facing, by), up = this.rising();
    this.low = 'stand'; this.object.position.y = to.y; this.doing = null; this.gesture = null;
    return this.go(trip, up);
  }
  wouldWalk(to: V, facing: number, by?: readonly { x: number; z: number }[]): { seconds: number; at(t: number): Place } {
    const trip = this.way(to, facing, by), up = this.rising();
    return { seconds: trip.seconds + up, at: (t) => trip.body(clamp(t - up, 0, trip.seconds)) };
  }
  ahead(seconds: number): Place { return this.trip ? this.trip.body(clamp(this.t - this.tripAt + seconds, 0, this.trip.seconds)) : this.place; }
  /** Seconds before somebody who sits has got up. */
  private rising(): number { return this.low === 'stand' ? 0 : 1.0; }

  /** The whole of a walk, and nothing done about it yet. */
  private way(to: V, facing: number, by?: readonly { x: number; z: number }[]): Trip {
    const from = this.place, goal: Place = { x: to.x, z: to.z, yaw: facing }, speed = (SPEED[this.face.feeling] ?? 1.28) * (this.id === 'walt' ? 0.76 : this.id === 'ruth' ? 0.92 : 1), tall = this.body.hipHeight / 0.92;
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.45) return turnTrip(from, goal, this.feet, this.pace());
    const track = through(by && by.length > 1 ? [from, ...by.slice(1, -1), goal] : [from, goal]), out = track.at(0).yaw, in_ = track.at(track.long).yaw, first = wrap(out - from.yaw), last = wrap(facing - in_);
    const before = Math.abs(first) > 0.9, after = Math.abs(last) > 0.9;
    const a: Place = before ? { ...from, yaw: from.yaw + first } : from, b: Place = after ? { ...goal, yaw: in_ } : goal;
    const walk = (feet: [Place, Place]): Trip => walkTrip(a, b, feet, speed, tall, track);
    let trip = before ? chain(turnTrip(from, a, this.feet, this.pace() * 1.15), walk) : walk(this.feet);
    if (after) trip = chain(trip, (feet) => turnTrip(b, goal, feet, this.pace()));
    return trip;
  }

  private pace(): number { return clamp(this.face.temper.pace, 0.75, 1.4); }
  private go(trip: Trip, wait = 0): number { this.trip = trip; this.tripAt = this.t + wait; return trip.seconds + wait; }
  /** Ends a walk that is under way where it is. */
  private settle(): void { if (!this.trip) return; const at = this.t - this.tripAt; if (at >= 0) { this.place = this.trip.body(at); this.feet = [beside(this.place, 0), beside(this.place, 1)]; } this.trip = null; }
  private towardTarget(): number { if (!this.target) return 0; this.local(this.target, v0); return Math.atan2(v0.x, v0.z); }
  private local(world: V, out: V): V { this.object.updateWorldMatrix(true, false); return this.object.worldToLocal(out.copy(world)); }

  update(dt: number): void {
    dt = clamp(dt, 0, 0.1);
    const t = (this.t += dt), P = this.pose, B = this.body, T = this.face.temper, D = this.drift, o = this.object;
    // Put somewhere else from outside: the feet go too.
    if (Math.abs(o.position.x - this.set.x) + Math.abs(o.position.z - this.set.z) > 1e-4 || Math.abs(wrap(o.rotation.y - this.set.yaw)) > 1e-4) { this.place = { x: o.position.x, z: o.position.z, yaw: o.rotation.y }; this.feet = [beside(this.place, 0), beside(this.place, 1)]; this.trip = null; }
    let walking = 0;
    if (this.trip && t >= this.tripAt) {
      const u = t - this.tripAt; const was = this.place; this.place = this.trip.body(u);
      for (const i of [0, 1] as const) footAt(this.trip, i, u, B.heel, B.ball, B.ankle, this.foot[i]);
      walking = dt > 0 ? clamp(Math.hypot(this.place.x - was.x, this.place.z - was.z) / dt / 0.9, 0, 1) : 0;
      if (u >= this.trip.seconds) { this.feet = feetAfter(this.trip); this.trip = null; }
    }
    if (!this.trip || t < this.tripAt) for (const i of [0, 1] as const) Object.assign(this.foot[i], this.feet[i], { lift: 0, tip: 0, down: true });
    o.position.x = this.place.x; o.position.z = this.place.z; o.rotation.set(0, this.place.yaw, 0); this.set = { x: o.position.x, z: o.position.z, yaw: o.rotation.y };
    const w = this.walkMix.step(walking, 7, dt), still = 1 - w;

    const sat = this.sat.step(this.low === 'sit' ? 1 : 0, 4.2, dt), squat = this.squat.step(this.low === 'crouch' ? 1 : 0, 4.6, dt), low = Math.max(sat, squat);
    const c = Math.cos(this.place.yaw), s = Math.sin(this.place.yaw), ahead = (f: FootPose): number => (f.x - this.place.x) * s + (f.z - this.place.z) * c, stride = clamp((ahead(this.foot[0]) - ahead(this.foot[1])) / 0.62, -1.2, 1.2) * w;

    // Standing: the weight goes from one leg to the other, never on a beat.
    if (t > this.weight.at) { this.weight.at = t + 3.5 + this.r() * 8; const side = Math.sign(this.weight.to) || 1; this.weight.to = this.r() < 0.72 ? -side * (0.45 + 0.55 * this.r()) : side * 0.2 * this.r(); }
    const lean = this.weight.x.step(this.weight.to, 1.9 * this.pace(), dt) * still * (1 - low), breath = Math.sin(t * (1.45 + 0.35 * (T.pace - 1)) + D[0].value(t, 0.1) * 0.7) * (1 + 0.3 * (T.pace - 1));
    const giggle = this.laugh.step(this.face.feeling === 'laugh' ? 1 : 0, 3, dt) * Math.max(0, Math.sin(t * 24)) * (0.55 + 0.45 * D[1].value(t, 0.6));
    const h = P.hip, over = this.habit.loose ? 1.6 : 1; h.x = lean * 0.042 * over + 0.006 * D[2].value(t, 0.3) * still + this.sway(stride, w); h.z = 0.008 * D[3].value(t, 0.27) * still - 0.012 * T.back * 8 * still * (1 - low);
    h.roll = -lean * 0.050 * over + this.sway(stride, w) * 1.2; h.yaw = lean * 0.05 - stride * 0.11; h.pitch = 0.02 * w;
    P.knees = 0.05 + 0.16 * sat + 0.12 * squat; for (const l of this.skin.lap) l.influences[l.at] = low;
    if (low > 0) {
      const { high, back, feet } = this.seat, down = B.hipHeight - (high + 0.085), deep = B.hipHeight - 0.40; h.y = -down * sat - deep * squat * (1 - sat) + (feet ? 0.07 * Math.sin(Math.PI * sat) : 0); h.z += -back * ease(feet ? 0.2 : 0, feet ? 0.95 : 0.75, sat) - 0.16 * squat; h.pitch += -0.12 * sat + 0.10 * squat + 0.55 * Math.sin(Math.PI * sat) * 0.5;
      // On a high stool the feet go up to the bar, and on a bed they hang.
      if (feet && sat > 0.001) for (const f of this.foot) { const k = ease(0.05, 0.75, sat), by = (feet.ahead - back) * k; f.x += s * by; f.z += c * by; f.lift += feet.up * k; }
      if (squat > 0.001) { const f = this.foot[1], k = squat; f.x -= s * 0.24 * k; f.z -= c * 0.24 * k; f.tip = -0.75 * k; f.lift = B.ball * Math.sin(0.75 * k) - B.ankle * (1 - Math.cos(0.75 * k)); }
    } else h.y = 0;
    const most = B.reach(this.foot, this.place, { x: h.x, z: h.z, yaw: h.yaw, roll: h.roll }) - B.hipHeight;
    h.y = Math.min(h.y - 0.004 - 0.012 * w, most - 0.0015);

    this.gazeAt(dt);
    const f = this.face, talk = this.talk += ((this.speaking ? 1 : 0) - this.talk) * (1 - Math.exp(-5 * dt)), nod = this.nodding(t) + this.knock.step(f.beat * talk, 14, dt) * 0.14 * T.nod, b = P.back;
    b.pitch = T.back + 0.02 * D[4].value(t, 0.17) + 0.03 * w + 0.16 * sat + 0.28 * squat - giggle * 0.03 + 0.55 * Math.sin(Math.PI * sat) * 0.6; b.yaw = 0.035 * D[5].value(t, 0.13) * still + stride * 0.20 + clamp(this.look2.yaw.x * 0.28, -0.30, 0.30); b.roll = lean * 0.055 * over + 0.012 * D[6].value(t, 0.2) - this.sway(stride, w) * 1.1;
    P.breath = breath; const up = T.shoulders + 0.05 * D[7].value(t, 0.2) + giggle * 0.10; P.shrug[0] = up; P.shrug[1] = up;
    const hd = P.head; hd.yaw = this.look2.yaw.x - b.yaw - h.yaw * 1; hd.pitch = this.look2.pitch.x + T.head + nod - b.pitch * 0.85 - h.pitch + 0.02 * D[8].value(t, 0.35) - giggle * 0.05; hd.roll = this.look2.roll.step(T.tilt + (this.dart.off ? 0.05 : 0) * Math.sign(this.dart.yaw), 3, dt) + 0.030 * D[9].value(t, 0.3) * (1 + talk) - (b.roll + h.roll) * 0.7;
    hd.yaw = clamp(hd.yaw, -LIMITS.headYaw, LIMITS.headYaw); hd.pitch = clamp(hd.pitch, -LIMITS.headUp, LIMITS.headDown);

    this.moveArms(dt, t, stride, w, sat);
    f.update(dt, this.speaking, -this.eye.pitch);
    P.jaw = this.jaw * f.now.open;
    B.apply(P, this.place);
    this.aimEyes(dt); this.paint();
    if (this.held?.model.both) this.carry(this.held.model.object);
  }

  /** The hips go over the foot that is down. */
  private sway(stride: number, w: number): number { return w * 0.016 * (this.foot[0].down === this.foot[1].down ? 0 : this.foot[0].down ? 1 : -1) * (1 - Math.min(1, Math.abs(stride))); }

  private gazeAt(dt: number): void {
    const t = this.t, T = this.face.temper, d = this.dart;
    if (!this.target && t > this.wanderAt) { this.wanderAt = t + 1.4 + this.r() * 3.8; const a = (this.r() - 0.5) * 1.1, y = 1.62 - this.r() * 0.35 - (this.trip ? 0.35 : 0); this.wander.set(Math.sin(a) * 3, y, Math.cos(a) * 3); }
    if (this.habit.loose && t > this.roundAt) {
      this.roundAt = t + 10 + this.r() * 12;
      if (!this.speaking && !this.trip && !this.doing) { d.off = true; d.yaw = (this.r() < 0.5 ? -1 : 1) * (0.75 + 0.55 * this.r()); d.pitch = 0.06 * this.r(); d.at = t + 1.2 + this.r() * 1.3; }
    }
    // Eyes jump. Mostly round the other's face, now and then right away to think.
    if (t > d.at) {
      const think = this.target && !this.trip && this.r() < T.away * (this.speaking ? 1.5 : 0.7) && !d.off; d.off = !!think;
      if (think) { d.yaw = (this.r() < 0.5 ? -1 : 1) * (0.16 + 0.24 * this.r()); d.pitch = this.r() < T.down ? -0.16 - 0.14 * this.r() : 0.05 + 0.10 * this.r(); d.at = t + 0.45 + this.r() * (0.7 + T.away * 2); } else { d.yaw = (this.r() - 0.5) * 0.050; d.pitch = (this.r() - 0.62) * 0.045; d.at = t + 0.35 + this.r() * 1.9; }
    }
    const at = this.target ? this.local(this.target, v0) : v0.copy(this.wander), from = this.body.place('eyeL', v1).add(this.body.place('eyeR', v2)).multiplyScalar(0.5); at.sub(from);
    let yaw = Math.atan2(at.x, at.z), pitch = Math.atan2(at.y, Math.hypot(at.x, at.z)); if (at.lengthSq() < 0.04) { yaw = 0; pitch = 0; }
    const away = this.doing?.act === 'lookaway' ? ease(this.doing.from, this.doing.from + 0.5, t) * (1 - ease(this.doing.to - 0.5, this.doing.to, t)) : 0;
    yaw = lerp(yaw, clamp(yaw, -0.5, 0.5) + (this.doing?.away ?? 0), away); pitch = lerp(pitch, -0.30, away);
    // Too far round to see: give up and look ahead, rather than flick from one shoulder to the other.
    const lost = ease(2.5, 2.9, Math.abs(yaw)); yaw *= 1 - lost; if (Math.abs(this.look2.yaw.x) > 0.6 && Math.sign(yaw) !== Math.sign(this.look2.yaw.x) && Math.abs(yaw) > 2.0) yaw = 0;
    this.want.yaw = yaw + d.yaw; this.want.pitch = pitch + d.pitch;
    const near = (x: number, dead: number): number => Math.sign(x) * Math.max(0, Math.abs(x) - dead), slow = 6.2 * this.pace() * (d.off ? 0.75 : 1);
    this.look2.yaw.step(clamp(near(yaw + d.yaw * (d.off ? 0.6 : 0), 0.05) * 0.94, -1.25, 1.25), slow, dt); this.look2.pitch.step(clamp(near(-pitch - d.pitch * (d.off ? 0.5 : 0), 0.05) * 0.72, -0.5, 0.5), slow * 0.9, dt);
  }
  private readonly want = { yaw: 0, pitch: 0 };

  /** From where the head ended up, what is left for the eyes to do. They stay on their mark while it moves. */
  private aimEyes(dt: number): void {
    const B = this.body, w = this.want, q = qa.copy(B.turn('head')).invert(), aim = v1.set(Math.sin(w.yaw) * Math.cos(w.pitch), Math.sin(w.pitch), Math.cos(w.yaw) * Math.cos(w.pitch)).applyQuaternion(q);
    const yaw = clamp(Math.atan2(aim.x, aim.z), -LIMITS.eyeYaw, LIMITS.eyeYaw), pitch = clamp(Math.asin(clamp(aim.y, -1, 1)), -LIMITS.eyeDown, LIMITS.eyeUp), jump = Math.hypot(yaw - this.eye.yaw, pitch - this.eye.pitch);
    if (jump > 0.35 && this.r() < 0.6) this.face.blink();
    const k = toward(58, dt); this.eye.yaw = lerp(this.eye.yaw, yaw, k); this.eye.pitch = lerp(this.eye.pitch, pitch, k);
    // Two eyes on one point turn in a little.
    const cross = 0.018; for (const i of [0, 1]) { this.pose.eyes[i].yaw = this.eye.yaw + (i ? cross : -cross); this.pose.eyes[i].pitch = this.eye.pitch; B.bones[B.at[i ? 'eyeR' : 'eyeL']].quaternion.setFromEuler(eu.set(-this.eye.pitch, this.pose.eyes[i].yaw, 0)); this.skin.gaze[i]?.set(this.pose.eyes[i].yaw, this.eye.pitch); }
  }

  private nodding(t: number): number {
    if (!this.speaking && this.target && t > this.nodAt && !this.trip) { this.nodAt = t + 2.8 + this.r() * 6; if (this.r() < 0.75) this.nods.push({ at: t, size: 0.035 + 0.045 * this.r(), n: this.r() < 0.55 ? 2 : 1 }); }
    let x = 0; this.nods = this.nods.filter((n) => t - n.at < n.n * 0.42);
    for (const n of this.nods) { const u = (t - n.at) / 0.42; x += n.size * Math.sin(Math.PI * (u % 1)) ** 2 * (u > 1 ? 0.6 : 1); }
    return x;
  }

  private moveArms(dt: number, t: number, stride: number, w: number, sat: number): void {
    const H = this.habit, T = this.face.temper, f = this.face;
    if (t > this.standAt && !this.speaking) { this.standAt = t + 9 + this.r() * 14; this.stand = H.stand[Math.floor(this.r() * H.stand.length)]; }
    const how: Stand = sat > 0.4 ? (this.id === 'ruth' ? 'knot' : 'lap') : this.low === 'crouch' ? 'knot' : w > 0.15 || this.trip || this.sling ? 'hang' : this.stand, base = STANDS[how];
    // Gestures come and go with the talk.
    const size = T.hands * (0.6 + 0.4 * H.lively);
    if (this.gesture && t > this.gesture.until) { const more = this.speaking && this.r() < 0.35 + 0.45 * size; if (more) this.pick(t, size); else { this.gesture = null; this.restUntil = t + (0.5 + this.r() * 3.2) / (0.4 + size); } } else if (!this.gesture && this.speaking && t > this.restUntil && f.stressed && !this.doing && w < 0.3) { if (this.r() < 0.25 + 0.7 * size) this.pick(t, size); else this.restUntil = t + 0.8 + this.r(); }
    for (const i of [0, 1] as const) {
      let to = [...base[i]] as Arm, rate = 7.2 * this.pace();
      if (how === 'hang') { const fwd = (i ? 1 : -1) * stride; to[2] += 0.40 * fwd * (fwd > 0 ? 1 : 0.8) + 0.05 * w; to[1] += 0.075 * fwd * fwd + 0.02 * w; to[0] -= 0.05 * w * Math.max(0, fwd); to[4] += 0; to[5] += 0.5 * Math.max(0, fwd); to[9] += 0.05 * w; if (w > 0.2) rate = 26; }
      to[0] += 0.012 * this.drift[i].value(t, 0.4); to[2] += 0.014 * this.drift[i + 2].value(t, 0.33); to[11] += 0.06 * this.drift[i + 4].value(t, 0.25); to[10] += 0.08 * this.drift[i + 6].value(t, 0.3);
      const hold = this.held && HOLDS[this.held.kind]; let busy = false;
      if (hold && (i === 1 || hold.other)) { const a = i === 1 ? hold.arm : hold.other!; to = w > 0.2 && !hold.other ? mixArm(a, STANDS.hang[i], 0.45) : [...a] as Arm; to[1] += 0.008 * f.beat; to[1] += 0.01 * this.drift[i].value(t, 0.3); busy = true; }
      if (this.gesture?.hands[i] && !(busy && i === 1)) {
        const g = TALK[this.gesture.kind], k = clamp(0.35 + 0.75 * (g.size ?? size), 0.4, 1.12), a = [...g.arm] as Arm; to = mixArm(to, a, 1); to[1] = lerp(-0.86, a[1], Math.min(1, k)); to[2] *= lerp(0.75, 1, k); to[0] *= k; rate = lerp(6, 9.5, clamp(size, 0, 1)) * this.pace();
        to[0] += 0.05 * this.drift[i].value(t, 0.7) * k; to[1] += 0.05 * this.drift[i + 2].value(t, 0.8) * k; to[4] += 0.12 * this.drift[i + 5].value(t, 0.6);
        if (f.stressed) { const j = f.beat * k * (0.7 + 0.6 * this.r()) * 9; this.pushV[i].x += g.beat[0] * j; this.pushV[i].y += g.beat[1] * j; this.pushV[i].z += g.beat[2] * j; }
      }
      [to, rate] = this.asked(i, to, rate, t);
      if (this.sling && i === 0) { to = [...SLUNG] as Arm; rate = 12; }
      // A beat is a knock that the arm swings back from.
      const p = this.push[i], v = this.pushV[i]; for (let left = dt; left > 1e-4; left -= 1 / 60) { const h = Math.min(left, 1 / 60); for (const k of ['x', 'y', 'z'] as const) { v[k] += (-p[k] * 190 - v[k] * 21) * h; p[k] += v[k] * h; } }
      const now = this.armNow[i], A = this.arms[i];
      for (let j = 0; j < 13; j++) now[j] = A[j].step(to[j], j < 3 ? rate : j < 9 ? rate * 0.85 : rate * 1.25, dt);
      now[0] += p.x; now[1] += p.y; now[2] += p.z;
    }
    this.pose.arms = this.armNow;
    if (this.doing && t > this.doing.to) this.doing = null;
  }

  private pick(t: number, size: number): void {
    const L = this.habit.talk, last = this.gesture?.kind; let kind = L[Math.floor(this.r() * L.length)]; if (kind === last) kind = L[(L.indexOf(kind) + 1) % L.length];
    const right = this.held ? false : this.r() < 0.68, both = !!TALK[kind].both && size > 0.35 && !this.held; this.gesture = { kind, hands: both ? [true, true] : [!right, right], until: t + (0.9 + this.r() * 1.7) / this.pace() };
  }

  /** The movement that was asked for, laid over whatever the arm was doing. */
  private asked(i: 0 | 1, to: Arm, rate: number, t: number): [Arm, number] {
    const d = this.doing; if (!d) return [to, rate];
    const u = t - d.from, n = d.to - d.from, inout = ease(0, 0.35, u) * (1 - ease(n - 0.6, n - 0.25, u)), turnTo = clamp(this.look2.yaw.x, -0.9, 0.9);
    const aim = (a: Arm): Arm => { const b = [...a] as Arm, side = i ? -1 : 1, y = turnTo * 0.55 * side, c = Math.cos(y), s = Math.sin(y); for (const k of [0, 3, 6]) { const x = b[k], z = b[k + 2]; b[k] = x * c + z * s; b[k + 2] = z * c - x * s; } return b; };
    const hold = this.held && HOLDS[this.held.kind];
    if (d.act === 'lift') {
      const a = [...(this.held?.kind === 'cup' ? DO.liftWide : DO.lift)] as Arm; a[1] += 0.05 * Math.sin(u * 5.2) * ease(0.7, 1.1, u); if (this.held || i === 1) to = mixArm(to, a, inout);
    } else if (d.act === 'wave') {
      if (i === 1) { const a = [...DO.wave] as Arm, s = Math.sin(u * 6.4); a[0] += 0.13 * s; a[3] += 0.30 * s; to = mixArm(to, a, inout); }
    } else if (d.act === 'spray') {
      const a = [...DO.spray] as Arm, shake = 1 - ease(1.2, 1.7, u); a[1] += 0.13 * Math.sin(u * 46) * shake + 0.05 * Math.sin(u * 3.1) * (1 - shake); a[2] -= 0.12 * shake; a[0] += (i ? 1 : -1) * 0.10 * Math.sin(u * 2.3) * (1 - shake);
      return [mixArm(to, a, inout), 30];
    } else if (d.act === 'give') {
      if (hold?.other || i === 1) to = mixArm(to, hold?.other ? push(i === 1 ? hold.arm : hold.other, 0.24) : aim(DO.reach), inout);
      if (u > n * 0.66 && !d.done && i === 1) { d.done = true; this.hold(null); }
    } else if (d.act === 'take') {
      const two = d.prop && HOLDS[d.prop].other; if (i === 1 || two) to = mixArm(to, two ? push(i === 1 ? HOLDS[d.prop!].arm : two, 0.24) : aim(DO.reach), inout);
      if (u > n * 0.5 && !d.done && i === 1) { d.done = true; if (d.prop) this.hold(d.prop); }
    } else if (d.act === 'show' && hold) { const a = i === 1 ? hold.show ?? hold.arm : hold.other ? hold.showOther ?? hold.show ?? hold.other : null; if (a) to = mixArm(to, i === 1 && !hold.other ? aim(a) : a, inout); } else if (d.act === 'point' && i === 1) to = mixArm(to, aim(DO.point), inout); else if (d.act === 'handshake' && i === 1) { to = mixArm(to, aim(DO.shake), inout); to[1] += 0.055 * inout * Math.sin((u - 0.6) * 15) * ease(0.55, 0.7, u) * (1 - ease(1.3, 1.6, u)); rate = 13; }
    return [to, Math.max(rate, 8)];
  }

  /** Something in both hands sits between them. */
  private carry(o: THREE.Object3D): void {
    const B = this.body, l = B.place('middleL', v1).add(B.place('handL', v2)).multiplyScalar(0.5), r = B.place('middleR', v2).add(B.place('handR', v3)).multiplyScalar(0.5);
    o.position.copy(l).add(r).multiplyScalar(0.5); const across = l.sub(r).normalize(), up = v3.set(0, 1, 0).applyQuaternion(B.turn('upper')), f = v4.copy(across).cross(up).normalize(); up.copy(f).cross(across);
    o.quaternion.setFromRotationMatrix(mx.makeBasis(across, up, f)); const m = this.held!.model; o.position.addScaledVector(up, m.up ?? 0).addScaledVector(f, m.ahead ?? 0);
  }

  private paint(): void {
    const n = this.face.now;
    for (const m of this.skin.morphs) for (const [s, i] of Object.entries(m.at)) m.influences[i] = n[s as Shape];
    this.skin.shut.set(n.blinkL, n.blinkR);
    this.skin.lids.forEach((l, i) => { const rest = this.skin.lidsAtRest[i], b = i ? n.blinkR : n.blinkL; l.set(lerp(rest.x, rest.y, b) + 0.0022 * n.stare, rest.y + 0.0016 * n.squint); });
  }

  dispose(): void { this.object.removeFromParent(); this.skin.dispose(); }
}

const push = (a: Arm, z: number): Arm => { const b = [...a] as Arm; b[2] += z; return b; };
const v0 = vec(), v1 = vec(), v2 = vec(), v3 = vec(), v4 = vec(), qa = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), mx = new THREE.Matrix4();
