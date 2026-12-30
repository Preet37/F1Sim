import * as THREE from 'three';
import type { Actor, Mouth, Seat } from '../contracts';
import type { HelmetDesign } from '../../career/Identity';
import type { Act, CastId, Mood, Prop } from '../types';
import { Body, mixArm, type Arm, type Pose } from './body';
import { Face } from './face';
import type { Figure } from './figure';
import { DO, feetOf, gaitOf, HABITS, LIFT, SPRAY, STANDS, TALK, type Gesture, type Stand } from './hands';
import { clamp, Drift, ease, Follow, lerp, seeded, toward, wrap, type Random } from './motion';
import type { Shape } from './moods';
import type { TeamLook } from './team';
import type { DriverFace } from './driver';
import type { HandShape } from './grasp';
import { GIVE, Holding, SHAKE, type Meeting, type Spot } from './holding';
import type { Papers } from './papers';
import type { Carry, PropModel } from './props';
import { makeSling } from './sling';
import { beside, chain, feetAfter, footAt, shiftTrip, through, turnTrip, walkTrip, type FootPose, type Gait, type Place, type Stance, type Trip } from './steps';

export interface PersonOptions {
  intercom?: boolean;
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
  /** What is written on the things they may hold. */
  papers?: Papers;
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
  /** The skin of both hands, the left one in a mirror. */
  hands: readonly [HandShape, HandShape];
  dispose(): void;
}

type V = THREE.Vector3;
const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z);
const SPEED: Partial<Record<Mood, number>> = { tired: 0.95, sad: 0.9, quiet: 1.0, urgent: 1.65, shout: 1.65, laugh: 1.25 };
/** How far the eyes and the head can go. The head is what the neck and the top of the back add up to. */
export const LIMITS = { eyeYaw: 0.60, eyeUp: 0.38, eyeDown: 0.46, headYaw: 1.10, headUp: 0.50, headDown: 0.62 } as const;
/** With a helmet on, whose edge comes to the collar and the shoulders first. Down is less when it is turned as well, and when they sit, for then the suit rides up. */
const HELMET = { yaw: 0.80, sat: 0.36, up: 0.08, down: 0.43, turned: 0.22, roll: 0.07 } as const;

const SLUNG: Arm = [-0.36, -0.44, 0.42, -0.98, 0.12, 0.18, -0.1, 0.05, -1, 0.35, 0.25, 0.3, 0.3];

interface Doing { act: Act['act']; from: number; to: number; away?: number; /** What is done with somebody else, and whether this is the one who began it. */ with?: Meeting; first?: boolean; /** How far it has got. */ step: number }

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
  still = false;
  private place: Place = { x: 0, z: 0, yaw: 0 };
  private set = { x: 0, z: 0, yaw: 0 };
  private feet: [Place, Place];
  /** A foot that is being put somewhere else while they stand. `feet` has it there already. */
  private step: { trip: Trip; at: number } | null = null; private stepAt = 6;
  private readonly foot: [FootPose, FootPose] = [{ x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }, { x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }];
  private low: 'stand' | 'sit' | 'crouch' = 'stand'; private readonly sat = new Follow(); private readonly squat = new Follow();
  private doing: Doing | null = null;
  private readonly holding: Holding;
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

  private readonly helmeted: boolean; private stood: Stand = 'hang'; private round = 0;
  constructor(readonly id: CastId, figure: Figure, private readonly skin: Skin, body: Body, options: PersonOptions = {}) {
    this.helmeted = figure.parts.has('lid');
    this.r = seeded(options.seed ?? id); this.object = skin.object; this.body = body; this.face = new Face(this.r); this.seat = { high: options.seat ?? 0.46, back: 0.30 }; this.sling = options.sling ?? false; this.holding = new Holding(body, skin.hands, this.object);
    this.jaw = figure.header.jaw * Math.PI / 180;
    this.drift = Array.from({ length: 10 }, () => new Drift(this.r));
    this.gait = gaitOf(id); this.stance = feetOf(id); this.feet = this.both(); this.stepAt = 4 + this.r() * 8;
    this.stand = this.stood = this.habit.stand[0]; this.standAt = 5 + this.r() * 8;
    this.armNow = STANDS[this.stand].map((a, i) => [...(this.sling && i === 0 ? SLUNG : a)]) as [Arm, Arm]; this.arms = this.armNow.map((a) => a.map((x) => new Follow(x)));
    this.pose = {
      hip: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }, back: { pitch: 0, yaw: 0, roll: 0 }, breath: 0, shrug: [0, 0], head: { pitch: 0, yaw: 0, roll: 0 },
      arms: this.armNow, feet: this.foot, knees: 0.05, jaw: 0, eyes: [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }],
    };
    this.update(0);
    if (this.sling) body.bones[body.at.upper].add(makeSling(body));
  }
  private readonly jaw: number; private readonly gait: Gait; private readonly stance: Stance;
  private both(): [Place, Place] { return [beside(this.place, 0, this.stance), beside(this.place, 1, this.stance)]; }
  private get habit(): (typeof HABITS)[string] { return HABITS[this.id] ?? HABITS.owen; }

  typing?: boolean;
  eyes(out: V): V {
    this.object.updateWorldMatrix(true, false);
    this.body.place('eyeL', out).add(this.body.place('eyeR', v0)).multiplyScalar(0.5);
    return this.object.localToWorld(out);
  }
  thing(out: V, top?: V): V | null { const o = this.held?.model.object; if (!o) return null; o.getWorldPosition(out); top?.setFromMatrixColumn(o.matrixWorld, 1).normalize(); return out; }
  private get held(): Holding['held'] { return this.holding.held; }
  /** Which hands are shut on what they hold. */
  on(): [boolean, boolean] { return this.holding.on(); }
  /** On their way out, with nobody left to stand about for: the hands stay down. */
  private off = false;
  look(at: V | null): void { this.off = !at && (this.off || !!this.target); if (!at) { this.target = null; return; } if (!this.target || this.target.distanceTo(at) > 0.35) { this.dart.off = false; this.dart.at = this.t + 0.8; if (this.r() < 0.5) this.face.blink(); } this.target = (this.target ?? vec()).copy(at); }
  feel(mood: Mood): void { this.face.feel(mood); }
  mouth(shape: Mouth): void { this.face.mouth(shape); }
  talking(on: boolean): void { if (on && !this.speaking) this.restUntil = this.t + 0.15 + this.r() * 0.5; if (!on && this.speaking) { this.nodAt = this.t + 1.5 + this.r() * 3; if (this.gesture) this.gesture.until = Math.min(this.gesture.until, this.t + 0.5); } this.speaking = on; }

  /** It is in their hands from this moment, or it is gone. For a cut: nobody sees where it came from. */
  hold(prop: Prop | null, offered = false): void {
    if (this.held?.kind !== prop) { this.finish(); if (prop) this.holding.have(prop, this.skin.props(prop)); else this.holding.drop(); this.body.afresh(); }
    this.reading = false; if (offered) this.held?.model.face?.(true);
  }
  private reading = false; private readAt = 0;
  read(on: boolean): void { on &&= !!this.held?.model.read; if (on && !this.reading) this.readAt = this.t; this.reading = on; }

  act(act: Act['act'], prop?: Prop): number {
    const go = (seconds: number): number => this.begin(act, seconds);
    switch (act) {
      case 'sit': this.settle(); this.low = 'sit'; return 1.5;
      case 'crouch': this.settle(); this.low = 'crouch'; return 1.3;
      case 'stand': { const was = this.low; this.low = 'stand'; return was === 'stand' ? 0.2 : 1.4; }
      case 'turn': { const w = this.towardTarget(), by = Math.abs(w) > 0.35 ? w : Math.PI; return this.go(turnTrip(this.place, { ...this.place, yaw: this.place.yaw + by }, this.feet, this.pace(), this.stance), this.rising()); }
      // With nobody to give it to, it is only held out.
      case 'give': if (prop) this.hold(prop); return go(2.1);
      case 'take': { const s = go(2.4); if (prop) this.holding.fetch(prop, this.skin.props(prop), this.low === 'sit'); return s; }
      case 'show': if (prop) this.hold(prop); return go(3.2);
      case 'steer': case 'pat': case 'reset': return go(3.6);
      case 'point': return go(2.0);
      case 'handshake': return go(2.4);
      case 'lift': return go(3.4);
      case 'wave': return go(4.2);
      case 'spray': return go(6.5);
      case 'lookaway': { const s = go(2.6); this.doing!.away = (this.r() < 0.5 ? -1 : 1) * (0.55 + 0.25 * this.r()); return s; }
      default: return 0;
    }
  }
  private begin(act: Act['act'], seconds: number): number { this.finish(); this.doing = { act, from: this.t, to: this.t + seconds, step: 0 }; this.gesture = null; return seconds; }

  /** Hands what they hold to somebody who stands within reach. Both of them have hold of it for a moment. */
  give(to: Actor, prop?: Prop): number {
    const other = to as Person; if (prop) this.hold(prop, true); if (!this.held) return 0; this.held.model.face?.(!this.held.turned); this.reading = false; other.finish(); other.holding.drop();
    const m: Meeting = { at: this.between(other, this.held.model.offer), thing: { held: this.held, from: this.holding } };
    for (const p of [this, other]) { p.begin(p === this ? 'give' : 'take', GIVE.long); p.doing!.with = m; p.doing!.first = p === this; }
    this.holding.offers(m); return GIVE.long;
  }
  /** Shakes hands with somebody who stands within reach. */
  shake(other_: Actor): number {
    const other = other_ as Person, m: Meeting = { at: this.between(other, HANDS), thing: null };
    // Whoever has both hands full takes it in the left one first.
    const wait = this.held || other.held ? 0.65 : this.holding.folded || other.holding.folded ? 0.36 : 0;
    for (const p of [this, other]) { p.begin('handshake', SHAKE.long + wait); p.doing!.with = m; p.doing!.first = p === this; p.doing!.from += wait; p.holding.frees(); }
    const at = m.at.p.y, up: Spot = { p: m.at.p.clone(), q: m.at.q }, pump = (p: Person) => (): Spot => { const u = p.t - (p.doing?.from ?? p.t), k = ease(SHAKE.shut - 0.05, SHAKE.shut + 0.1, u) * (1 - ease(SHAKE.off - 0.25, SHAKE.off, u)); up.p.y = at + 0.026 * k * Math.sin((u - SHAKE.shut) * 15); return up; };
    this.holding.shakes(pump(this), other.holding, false, wait); other.holding.shakes(pump(other), this.holding, true, wait); return SHAKE.long + wait;
  }
  get fetching(): boolean { return this.held?.model.object.visible === false; }
  /** Works out beforehand how they will hold it, or somebody's hand: that takes longer than a picture lasts. */
  practise(prop: Prop | null, with_?: Actor): void {
    const other = with_ as Person | undefined; if (!prop) { if (other) this.holding.readyToShake(other.holding); return; }
    const m = this.skin.props(prop); this.holding.ready(prop, m); other?.holding.ready(prop, m, true); if (other) other.holding.ready(prop, m);
  }
  /** Whatever two people are in the middle of is done, at once. */
  private finish(): void { const d = this.doing; this.doing = null; if (d?.with?.thing && !d.first && d.step < 2) { this.holding.takesOver(d.with); this.read(true); } if (d?.with && !d.with.thing && d.step < 1) this.holding.leaves(1, 0.3); }

  /** The middle between two people, as high as both can reach, and looking from the first to the second. */
  private between(other: Person, how: Carry): Spot {
    const a = this.holding.shoulders(vec()), b = other.holding.shoulders(vec()), way = b.clone().sub(a).setY(0).normalize(), p = a.clone().add(b).multiplyScalar(0.5); p.y -= 0.27;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(how.turn[0], Math.atan2(way.x, way.z) + how.turn[1], how.turn[2], 'YXZ')); return { p: p.add(vec(...how.at).applyQuaternion(q)), q };
  }

  walkTo(to: V, facing: number, by?: readonly { x: number; z: number }[]): number {
    this.settle();
    const trip = this.way(to, facing, by), up = this.rising();
    this.low = 'stand'; this.object.position.y = to.y; this.finish(); this.gesture = null;
    return this.go(trip, up);
  }
  wouldWalk(to: V, facing: number, by?: readonly { x: number; z: number }[]): { seconds: number; at(t: number): Place } {
    const trip = this.way(to, facing, by), up = this.rising();
    return { seconds: trip.seconds + up, at: (t) => trip.body(clamp(t - up, 0, trip.seconds)) };
  }
  ahead(seconds: number): Place { return this.trip ? this.trip.body(clamp(this.t - this.tripAt + seconds, 0, this.trip.seconds)) : this.place; }
  /** Seconds before somebody who sits has got up, and before both feet are on the floor. */
  private rising(): number { return this.low !== 'stand' ? 1.0 : this.step ? Math.max(0, this.step.at + this.step.trip.seconds - this.t) : 0; }

  /** The whole of a walk, and nothing done about it yet. */
  private way(to: V, facing: number, by?: readonly { x: number; z: number }[]): Trip {
    const from = this.place, goal: Place = { x: to.x, z: to.z, yaw: facing }, speed = (SPEED[this.face.feeling] ?? 1.28) / 1.28 * this.gait.speed, tall = this.body.hipHeight / 0.92;
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.45) return turnTrip(from, goal, this.feet, this.pace(), this.stance);
    const track = through(by && by.length > 1 ? [from, ...by.slice(1, -1), goal] : [from, goal]), out = track.at(0).yaw, in_ = track.at(track.long).yaw, first = wrap(out - from.yaw), last = wrap(facing - in_);
    const before = Math.abs(first) > 0.9, after = Math.abs(last) > 0.9;
    const a: Place = before ? { ...from, yaw: from.yaw + first } : from, b: Place = after ? { ...goal, yaw: in_ } : goal;
    const walk = (feet: [Place, Place]): Trip => walkTrip(a, b, feet, speed, tall, track, this.gait, this.stance);
    let trip = before ? chain(turnTrip(from, a, this.feet, this.pace() * 1.15, this.stance), walk) : walk(this.feet);
    if (after) trip = chain(trip, (feet) => turnTrip(b, goal, feet, this.pace(), this.stance));
    return trip;
  }

  private pace(): number { return clamp(this.face.temper.pace, 0.75, 1.4); }
  private go(trip: Trip, wait = 0): number { this.trip = trip; this.tripAt = this.t + wait; return trip.seconds + wait; }
  /** Ends a walk that is under way where it is. */
  private settle(): void { if (!this.trip) return; const at = this.t - this.tripAt; if (at >= 0) { this.place = this.trip.body(at); this.feet = this.both(); } this.trip = null; }
  private towardTarget(): number { if (!this.target) return 0; this.local(this.target, v0); return Math.atan2(v0.x, v0.z); }
  private local(world: V, out: V): V { this.object.updateWorldMatrix(true, false); return this.object.worldToLocal(out.copy(world)); }

  update(dt: number): void {
    dt = clamp(dt, 0, 0.1);
    const t = (this.t += dt), P = this.pose, B = this.body, T = this.face.temper, D = this.drift, o = this.object;
    // Put somewhere else from outside: the feet go too.
    if (Math.abs(o.position.x - this.set.x) + Math.abs(o.position.z - this.set.z) > 1e-4 || Math.abs(wrap(o.rotation.y - this.set.yaw)) > 1e-4) { this.place = { x: o.position.x, z: o.position.z, yaw: o.rotation.y }; this.feet = this.both(); this.trip = this.step = null; }
    let walking = 0;
    if (this.trip && t >= this.tripAt) {
      const u = t - this.tripAt; const was = this.place; this.place = this.trip.body(u);
      for (const i of [0, 1] as const) footAt(this.trip, i, u, B.heel, B.ball, B.ankle, this.foot[i]);
      walking = dt > 0 ? clamp(Math.hypot(this.place.x - was.x, this.place.z - was.z) / dt / 0.9, 0, 1) : 0;
      if (u >= this.trip.seconds) { this.feet = feetAfter(this.trip); this.trip = null; }
    }
    if (!this.trip || t < this.tripAt) for (const i of [0, 1] as const) { if (this.step) footAt(this.step.trip, i, t - this.step.at, B.heel, B.ball, B.ankle, this.foot[i]); else Object.assign(this.foot[i], this.feet[i], { lift: 0, tip: 0, down: true }); }
    if (this.step && t > this.step.at + this.step.trip.seconds) this.step = null;
    o.position.x = this.place.x; o.position.z = this.place.z; o.rotation.set(0, this.place.yaw, 0); this.set = { x: o.position.x, z: o.position.z, yaw: o.rotation.y };
    const w = this.walkMix.step(walking, 7, dt), still = 1 - w;

    const sat = this.sat.step(this.low === 'sit' ? 1 : 0, 4.2, dt), squat = this.squat.step(this.low === 'crouch' && !this.step ? 1 : 0, 4.6, dt), low = Math.max(sat, squat);
    const c = Math.cos(this.place.yaw), s = Math.sin(this.place.yaw), ahead = (f: FootPose): number => (f.x - this.place.x) * s + (f.z - this.place.z) * c, stride = clamp((ahead(this.foot[0]) - ahead(this.foot[1])) / 0.62, -1.2, 1.2) * w;

    // Standing: the weight goes from one leg to the other, never on a beat.
    if (t > this.weight.at) { this.weight.at = t + 3.5 + this.r() * 8; const side = Math.sign(this.weight.to) || 1; this.weight.to = this.r() < 0.72 ? -side * (0.45 + 0.55 * this.r()) : side * 0.2 * this.r(); }
    // Now and then the foot that has nothing to carry is put somewhere else, once the weight is off it.
    if (!this.trip && !this.step && low < 0.01 && this.low === 'stand' && t > this.stepAt && !this.doing && Math.abs(this.weight.to) > 0.4 && Math.sign(this.weight.x.x) === Math.sign(this.weight.to) && Math.abs(this.weight.x.x) > 0.35) {
      this.stepAt = t + (6 + this.r() * 12) / this.pace(); this.weight.at = Math.max(this.weight.at, t + 1.6); const foot = this.weight.to > 0 ? 1 : 0, how = this.stance, by = (n: number): number => (this.r() - 0.5) * n, toe: [number, number] = [how.toe[0] + by(0.24), how.toe[1] + by(0.24)], was = this.feet;
      const trip = shiftTrip(this.place, foot, was, { wide: how.wide * (0.85 + 0.45 * this.r()), toe, ahead: [how.ahead[0] + by(0.10), how.ahead[1] + by(0.10)] }, 0.1); this.step = { trip, at: t }; this.feet = feetAfter(trip);
    }
    const G = this.gait, lean = this.weight.x.step(this.weight.to, 1.9 * this.pace(), dt) * still * (1 - low), breath = Math.sin(t * (1.45 + 0.35 * (T.pace - 1)) + D[0].value(t, 0.1) * 0.7) * (1 + 0.3 * (T.pace - 1));
    const giggle = this.laugh.step(this.face.feeling === 'laugh' ? 1 : 0, 3, dt) * Math.max(0, Math.sin(t * 24)) * (0.55 + 0.45 * D[1].value(t, 0.6));
    const h = P.hip, over = this.habit.loose ? 1.6 : 1; h.x = lean * 0.050 * over + 0.006 * D[2].value(t, 0.3) * still + this.sway(stride, w); h.z = 0.008 * D[3].value(t, 0.27) * still - 0.012 * T.back * 8 * still * (1 - low) + 0.062 * w;
    // The side that carries is the high one, standing and walking, and the shoulders go the other way.
    h.roll = lean * 0.080 * over + this.sway(stride, w) * 2.6; h.yaw = -lean * 0.06 - stride * 0.12 * (0.6 + 0.4 * G.roll); h.pitch = 0.02 * w;
    P.knees = 0.05 + 0.16 * sat + 0.12 * squat; for (const l of this.skin.lap) l.influences[l.at] = low;
    if (low > 0) {
      const { high, back, feet } = this.seat, down = B.hipHeight - (high + 0.085), deep = B.hipHeight - 0.40; h.y = -down * sat - deep * squat * (1 - sat) + (feet ? 0.07 * Math.sin(Math.PI * sat) : 0); h.z += -back * ease(feet ? 0.2 : 0, feet ? 0.95 : 0.75, sat) - 0.16 * squat; h.pitch += -0.12 * sat + 0.10 * squat + 0.55 * Math.sin(Math.PI * sat) * 0.5;
      // On a high stool the feet go up to the bar, and on a bed they hang.
      if (feet && sat > 0.001) for (const f of this.foot) { const k = ease(0.05, 0.75, sat), by = (feet.ahead - back) * k; f.x += s * by; f.z += c * by; f.lift += feet.up * k; }
      if (squat > 0.001) { const f = this.foot[1], k = squat; f.x -= s * 0.24 * k; f.z -= c * 0.24 * k; f.tip = -0.75 * k; f.lift = B.ball * Math.sin(0.75 * k) - B.ankle * (1 - Math.cos(0.75 * k)) + 0.05 * Math.sin(Math.PI * Math.sqrt(k)); }
    } else h.y = 0;
    const most = B.reach(this.foot, this.place, { x: h.x, z: h.z, yaw: h.yaw, roll: h.roll }) - B.hipHeight;
    // Walking, the hips are carried over a leg that is all but straight, highest in the middle of the step, and lowest with both feet down.
    const want = h.y - 0.004 - 0.007 * w - G.stoop * 0.10 * w, soft = 0.0015; h.y = Math.min(want, most) - soft * Math.log(1 + Math.exp(-Math.abs(want - most) / soft));
    if (this.trip && w > 0.01 && low < 0.01) h.y = Math.min(most, lerp(h.y, this.carriedOver(t, h, want), w));

    this.gazeAt(dt);
    const f = this.face, talk = this.talk += ((this.speaking ? 1 : 0) - this.talk) * (1 - Math.exp(-5 * dt)), nod = this.nodding(t) + this.knock.step(f.beat * talk, 14, dt) * 0.14 * T.nod, b = P.back;
    // Whoever hands something over leans a little towards the other one, and to a drawer one leans down.
    const d = this.doing, drawer = d?.act === 'take' && !d.with && this.low === 'sit' && t < d.from + 0.85, bow = this.bow.step(d?.with?.thing && t < d.from + GIVE.home ? 0.13 : drawer ? 0.20 : 0, 6, dt);
    b.pitch = T.back + bow + 0.02 * D[4].value(t, 0.17) + (0.03 + G.stoop) * w + 0.16 * sat + 0.28 * squat - giggle * 0.03 + 0.55 * Math.sin(Math.PI * sat) * 0.6; b.yaw = 0.035 * D[5].value(t, 0.13) * still + stride * 0.21 * G.roll + clamp(this.look2.yaw.x * 0.28, -0.30, 0.30); b.roll = -lean * 0.105 * over + 0.012 * D[6].value(t, 0.2) - this.sway(stride, w) * (3.0 - 1.2 * (G.roll - 1));
    P.breath = breath; const up = T.shoulders + 0.05 * D[7].value(t, 0.2) + giggle * 0.10; P.shrug[0] = up; P.shrug[1] = up;
    const hd = P.head; hd.yaw = this.look2.yaw.x - b.yaw - h.yaw * 1; hd.pitch = this.look2.pitch.x + T.head + nod - b.pitch * 0.85 - h.pitch + 0.02 * D[8].value(t, 0.35) - giggle * 0.05; hd.roll = this.look2.roll.step(T.tilt + (this.dart.off ? 0.05 : 0) * Math.sign(this.dart.yaw), 3, dt) + 0.030 * D[9].value(t, 0.3) * (1 + talk) - (b.roll + h.roll) * 0.7;
    if (this.helmeted) { hd.yaw = HELMET.yaw * Math.tanh(hd.yaw / HELMET.yaw); hd.pitch = clamp(hd.pitch, -HELMET.up, HELMET.down - HELMET.turned * Math.abs(hd.yaw) - HELMET.sat * sat); hd.roll = clamp(hd.roll, -HELMET.roll, HELMET.roll) * (1 - 0.7 * sat); }
    hd.yaw = clamp(hd.yaw, -LIMITS.headYaw, LIMITS.headYaw); hd.pitch = clamp(hd.pitch, -LIMITS.headUp, LIMITS.headDown);

    this.moveArms(dt, t, stride, w, sat);
    f.update(dt, this.speaking, -this.eye.pitch);
    P.jaw = this.jaw * f.now.open;
    this.dealing(); B.room = sat > 0.4 || this.held?.kind === 'camera' ? 0.5 : 2.5;
    B.apply(P, this.place, () => this.holding.step(dt, this.carried(t), 0.006 * f.beat, this.doing?.act === 'spray' ? 16 : 7.5));
    this.aimEyes(dt); this.paint();
  }

  private readonly later: [FootPose, FootPose] = [{ x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }, { x: 0, z: 0, yaw: 0, lift: 0, tip: 0, down: true }];
  /**
   * How high the hips are now, on a line without a corner in it. From one step to the next the legs allow a row of arches that meet in a
   * point; the lowest of what is just behind and just ahead, and then the middle of that, is under every arch and has no points. It is also
   * what bends the knee that has just taken the weight, and the one behind that is about to leave the floor.
   */
  private carriedOver(t: number, h: Pose['hip'], want: number): number {
    const B = this.body, trip = this.trip!, high: number[] = [], n = 3, by = 0.062 / n / Math.sqrt(this.gait.speed); let sum = 0;
    for (let k = -2 * n; k <= 2 * n; k++) {
      const u = t - this.tripAt + k * by, place = trip.body(clamp(u, 0, trip.seconds)); for (const i of [0, 1] as const) footAt(trip, i, u, B.heel, B.ball, B.ankle, this.later[i]);
      high.push(Math.min(want, B.reach(this.later, place, h) - B.hipHeight));
    }
    for (let k = 0; k <= 2 * n; k++) sum += Math.min(...high.slice(k, k + 2 * n + 1));
    return sum / (2 * n + 1);
  }

  /** The hips go over the foot that is down. */
  private sway(stride: number, w: number): number { return w * 0.021 * (0.5 + 0.5 * this.gait.roll) * (this.foot[0].down === this.foot[1].down ? 0 : this.foot[0].down ? 1 : -1) * (1 - Math.min(1, Math.abs(stride))); }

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
    const on = this.minding(t), at = on ? this.local(on, v0) : this.target ? this.local(this.target, v0) : v0.copy(this.wander), from = this.body.place('eyeL', v1).add(this.body.place('eyeR', v2)).multiplyScalar(0.5); at.sub(from);
    let yaw = Math.atan2(at.x, at.z), pitch = Math.atan2(at.y, Math.hypot(at.x, at.z)); if (at.lengthSq() < 0.04) { yaw = 0; pitch = 0; }
    const away = this.doing?.act === 'lookaway' ? ease(this.doing.from, this.doing.from + 0.5, t) * (1 - ease(this.doing.to - 0.5, this.doing.to, t)) : 0;
    yaw = lerp(yaw, clamp(yaw, -0.5, 0.5) + (this.doing?.away ?? 0), away); pitch = lerp(pitch, -0.30, away);
    // Too far round to see: give up and look ahead, rather than flick from one shoulder to the other.
    const lost = ease(2.5, 2.9, Math.abs(yaw)); yaw *= 1 - lost; if (Math.abs(this.look2.yaw.x) > 0.6 && Math.sign(yaw) !== Math.sign(this.look2.yaw.x) && Math.abs(yaw) > 2.0) yaw = 0;
    // From line to line, and back to the left for the next one.
    if (on) { d.off = false; d.yaw = d.pitch = 0; if (this.reading && !this.doing) { const u = (t - this.readAt) / 1.15, x = u % 1; d.yaw = 0.10 - 0.20 * ease(0, 0.82, x) + 0.20 * ease(0.86, 1, x); d.pitch = 0.05 - 0.016 * (Math.floor(u) % 7); } }
    this.want.yaw = yaw + d.yaw; this.want.pitch = pitch + d.pitch;
    const near = (x: number, dead: number): number => Math.sign(x) * Math.max(0, Math.abs(x) - dead), slow = 6.2 * this.pace() * (d.off ? 0.75 : 1);
    this.look2.yaw.step(clamp(near(yaw + d.yaw * (d.off ? 0.6 : 0), 0.05) * 0.94, -1.25, 1.25), slow, dt); this.look2.pitch.step(clamp(near(-pitch - d.pitch * (d.off ? 0.5 : 0), 0.05) * 0.72, -0.5, 0.5), slow * 0.9, dt);
  }
  /** What they do with their hands is what they look at, for as long as it matters: the page on its way across, and the words on it. */
  private minding(t: number): V | null {
    const d = this.doing, u = d ? t - d.from : 0, m = d?.with, thing = (): V | null => { const o = this.held?.model.object; return o ? o.getWorldPosition(va) : null; };
    // Whoever gives it looks up at the other one while it goes across, and down again until it has gone.
    if (m?.thing && d!.first) return u > 0.05 && u < 0.62 ? thing() ?? m.at.p : u > 1.05 && u < GIVE.off + 0.15 ? m.at.p : null;
    if (m?.thing) return u < 0.22 ? null : u < GIVE.over ? m.at.p : thing();
    if (m && d!.act === 'handshake') return u > 0.12 && u < SHAKE.met ? m.at.p : null;
    if (d?.act === 'take' && u > 0.15) return thing();
    if (d?.act === 'show' && this.held?.model.read) return u > 0.1 && u < 1.0 ? thing() : null;
    return this.reading ? thing() : null;
  }
  private readonly want = { yaw: 0, pitch: 0 }; private readonly bow = new Follow();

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
    const next: Stand = sat > 0.4 ? (this.typing !== undefined ? 'keys' : this.id === 'ruth' ? 'knot' : 'lap') : this.low === 'crouch' ? 'knot' : w > 0.15 || this.trip || this.off || this.sling || this.doing?.with || (this.stand === 'behind' && (this.held || this.doing)) ? 'hang' : this.stand;
    // From behind the back to the front, and the other way, hands go round by the sides.
    if (next !== this.stood) { if ((next === 'behind') !== (this.stood === 'behind')) this.round = t + 0.75; this.stood = next; }
    // Beside a thing in the other hand there is no folding of hands: the free one hangs.
    const how: Stand = this.still || t < this.round || (this.held && !this.held.model.holds[0] && ['clasp', 'fold', 'belt'].includes(next)) ? 'hang' : next, base = STANDS[how];
    // One hand takes the other when it is in front, and not from the hip straight through the stomach.
    this.holding.folds((how === 'clasp' || how === 'knot' || how === 'behind') && !this.gesture && !this.doing && this.low !== 'crouch' && (this.holding.folded || (how === 'behind' ? this.armNow[1][2] < base[1][2] * 0.7 : this.armNow[1][2] > base[1][2] * 0.7)));
    // Gestures come and go with the talk.
    const size = T.hands * (0.6 + 0.4 * H.lively);
    if (this.gesture && t > this.gesture.until) { const more = this.speaking && this.r() < 0.35 + 0.45 * size; if (more) this.gesturing(t, size); else { this.gesture = null; this.restUntil = t + (0.5 + this.r() * 3.2) / (0.4 + size); } } else if (!this.gesture && this.speaking && t > this.restUntil && f.stressed && !this.doing && w < 0.3) { if (this.r() < 0.25 + 0.7 * size) this.gesturing(t, size); else this.restUntil = t + 0.8 + this.r(); }
    for (const i of [0, 1] as const) {
      let to = [...base[i]] as Arm, rate = 7.2 * this.pace();
      if (how === 'hang' && w > 0.01) {
        // A pendulum from the shoulder: nearly straight behind, and the elbow gives as it comes forward.
        const fwd = (i ? 1 : -1) * stride * this.gait.swing, on = Math.max(0, fwd), turn = 0.10 + (fwd > 0 ? 0.36 : 0.32) * fwd, long = 0.972 - 0.034 * on, hand = turn + 0.12 + 0.45 * on;
        to[2] = lerp(to[2], long * Math.sin(turn), w); to[1] = lerp(to[1], -long * Math.cos(turn), w); to[0] += w * (0.035 - 0.07 * on); to[4] = lerp(to[4], -Math.cos(hand), w); to[5] = lerp(to[5], Math.sin(hand), w); if (w > 0.2) rate = 40;
      }
      to[0] += 0.012 * this.drift[i].value(t, 0.4); to[2] += 0.014 * this.drift[i + 2].value(t, 0.33); to[11] += 0.06 * this.drift[i + 4].value(t, 0.25); to[10] += 0.08 * this.drift[i + 6].value(t, 0.3);
      if (how === 'keys' && this.typing) { const beat = (s: number): number => Math.max(0, Math.sin(t * s + i * 2.1) * Math.sin(t * s * 0.37 + i)), go = this.drift[i].value(t, 0.5) > -0.35 ? 1 : 0; to[10] += 0.34 * beat(15) * go; to[11] += 0.26 * beat(19) * go; to[1] += 0.012 * beat(12) * go; to[0] += 0.035 * this.drift[i + 2].value(t, 1.1); }
      if (this.gesture?.hands[i] && !this.holding.busy(i)) {
        const g = TALK[this.gesture.kind], k = clamp(0.35 + 0.75 * (g.size ?? size), 0.4, 1.12), a = [...g.arm] as Arm; to = mixArm(to, a, 1); to[1] = lerp(-0.86, a[1], Math.min(1, k)); if (this.seat && to[1] < -0.40) to[1] = -0.40; to[2] *= lerp(0.75, 1, k); to[0] *= k; rate = lerp(6, 9.5, clamp(size, 0, 1)) * this.pace();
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
  }

  private gesturing(t: number, size: number): void {
    const L = this.habit.talk, last = this.gesture?.kind; let kind = L[Math.floor(this.r() * L.length)]; if (kind === last) kind = L[(L.indexOf(kind) + 1) % L.length];
    const right = this.held ? false : this.r() < 0.68, both = !!TALK[kind].both && size > 0.35 && !this.held; this.gesture = { kind, hands: both ? [true, true] : [!right, right], until: t + (0.9 + this.r() * 1.7) / this.pace() };
  }

  /** The movement that was asked for, laid over whatever the arm was doing. */
  private asked(i: 0 | 1, to: Arm, rate: number, t: number): [Arm, number] {
    // A page is light: while it goes across, the other hand hangs, and only then comes to it from the side.
    const across = this.doing?.with?.thing && (this.doing.first || t - this.doing.from < GIVE.over);
    if (this.held?.model.holds[0] && !(this.held.model.read && across) && !this.holding.busy(i)) return [[...DO.beside], 9];
    const d = this.doing; if (!d) return [to, rate];
    const u = t - d.from, n = d.to - d.from, inout = ease(0, 0.35, u) * (1 - ease(n - 0.6, n - 0.25, u)), turnTo = clamp(this.look2.yaw.x, -0.9, 0.9);
    const aim = (a: Arm): Arm => { const b = [...a] as Arm, side = i ? -1 : 1, y = turnTo * 0.55 * side, c = Math.cos(y), s = Math.sin(y); for (const k of [0, 3, 6]) { const x = b[k], z = b[k + 2]; b[k] = x * c + z * s; b[k + 2] = z * c - x * s; } return b; };
    if (d.act === 'steer' || d.act === 'pat' || d.act === 'reset') {
      // Nine and three. Start every demonstration with the same grip.
      let hand = [...DO.wheel] as Arm;
      if (d.act === 'steer') {
        const lock = Math.sin(Math.PI * ease(0.45, 2.8, u));
        hand[1] += (i ? 1 : -1) * 0.16 * lock;
        hand[0] -= 0.05 * lock;
      } else if (d.act === 'pat' && i === 1) {
        // Lift the thumb from the rim and pat it back down.
        const lift = ease(0.6, 1.2, u) * (1 - ease(1.35, 1.62, u));
        hand[12] -= 0.76 * lift;
        hand[1] += 0.06 * lift;
        hand[2] -= 0.04 * lift;
      } else if (d.act === 'reset' && i === 0) {
        const press = ease(0.9, 1.6, u) * (1 - ease(2.35, 2.9, u));
        hand = mixArm(hand, DO.button, press);
        hand[2] += 0.07 * Math.sin(Math.PI * ease(1.65, 2.2, u));
      }
      to = mixArm(to, hand, inout);
    } else if (d.act === 'lift') {
      const a = [...DO.lift] as Arm; a[1] += 0.05 * Math.sin(u * 5.2) * ease(0.7, 1.1, u); if (i === 1) to = mixArm(to, a, inout);
    } else if (d.act === 'wave') {
      if (i === 1) { const a = [...DO.wave] as Arm, s = Math.sin(u * 6.4); a[0] += 0.13 * s; a[3] += 0.30 * s; to = mixArm(to, a, inout); }
    } else if ((d.act === 'give' || d.act === 'take') && !this.held && !d.with) { if (i === 1) to = mixArm(to, aim(DO.reach), inout); }
    else if (d.act === 'point' && i === 1) to = mixArm(to, aim(DO.point), inout);
    else if (d.act === 'handshake' && i === 1 && !d.with) to = mixArm(to, aim(DO.shake), inout);
    return [to, Math.max(rate, 8)];
  }

  /** What is due now of a thing that is done with somebody, or with something that lies there. */
  private dealing(): void {
    const d = this.doing, H = this.holding; if (!d) return; const u = this.t - d.from, m = d.with;
    const due = (step: number, at: number): boolean => { if (d.step !== step || u < at) return false; d.step += 1; return true; };
    if (m?.thing && d.first) {
      if (d.step === 0) { H.pinned(ease(0, GIVE.out, u)); if (u > 0.3) H.spares(); } if (due(0, GIVE.off)) H.lets(0.5);
    } else if (m?.thing) {
      if (due(0, GIVE.reach)) H.reaches(m); if (due(1, GIVE.over)) { H.takesOver(m); this.read(true); } if (due(2, GIVE.home + 0.25)) H.joins(); if (d.step >= 2) H.pinned(1 - ease(GIVE.home, GIVE.home + 0.75, u));
    } else if (m) { if (due(0, SHAKE.off)) H.leaves(1, 0.6); if (due(1, SHAKE.off + 0.62)) H.joins(); }
    else if (d.act === 'take' && due(0, 1.25)) H.joins();
    if (this.t >= d.to) { if (H.pinnedAt > 0) H.pinned(0); this.doing = null; }
  }

  /** Where the thing is, as long as nobody else has a hand on it. */
  private carried(t: number): Carry {
    const m = this.held?.model, d = this.doing; if (!m) return HANDS; const rest = this.reading && m.read ? m.read : m.carry; if (!d) return rest; const u = t - d.from, n = d.to - d.from, inout = ease(0, 0.35, u) * (1 - ease(n - 0.6, n - 0.25, u));
    if (d.act === 'take' && !d.with) { if (this.low === 'sit' && u < 1.0) return u < 0.78 ? DRAWER : OUT; if (this.low !== 'sit' && u < 0.95) return u < 0.30 ? POCKET : CLEAR; }
    // Not before the right hand is off it.
    if (d.act === 'handshake' && d.with && u > -0.35 && u < SHAKE.off + 0.45) return { ...m.carry, at: [m.carry.at[0] + 0.19, m.carry.at[1] - 0.05, m.carry.at[2]], turn: [m.carry.turn[0], m.carry.turn[1] + 0.35, m.carry.turn[2]] };
    if (d.act === 'show' || (d.act === 'give' && !d.with)) return inout > 0.5 ? (d.act === 'show' && m.read) || m.show : rest;
    if (d.act === 'lift') {
      // Out in front and then up: the straight way goes through the head.
      const k = ease(0, 1.0, u) * (1 - ease(n - 1.0, n, u)), a = m.carry, at = [0, 1, 2].map((j) => a.at[j] * (1 - k) ** 2 + 2 * k * (1 - k) * LIFT.over[j] + k * k * LIFT.up[j]) as [number, number, number];
      at[1] += 0.022 * Math.sin((u - 1) * 5.2) * ease(1.0, 1.4, u) * k; return { at, turn: [a.turn[0] + (LIFT.tip - a.turn[0]) * k, a.turn[1] * (1 - k), a.turn[2] * (1 - k)], out: lerp(a.out, LIFT.out, k) };
    }
    if (d.act === 'spray') {
      const shake = ease(0.15, 0.4, u) * (1 - ease(1.15, 1.5, u)), go = ease(1.15, 1.6, u) * (1 - ease(n - 0.7, n, u)), a = m.carry, s = SPRAY, w = Math.sin(u * 21);
      return { at: [a.at[0] + (s.at[0] - a.at[0]) * go + 0.05 * Math.sin(u * 2.3) * go, a.at[1] + (s.at[1] - a.at[1]) * go + 0.028 * w * shake, a.at[2] + (s.at[2] - a.at[2]) * go + 0.014 * w * shake], turn: [a.turn[0] + (s.turn[0] - a.turn[0]) * go + 0.07 * Math.sin(u * 3.1) * go, 0.16 * Math.sin(u * 2.3) * go, a.turn[2] + (s.turn[2] - a.turn[2]) * go], out: s.out };
    }
    return rest;
  }

  private paint(): void {
    const n = this.face.now;
    for (const m of this.skin.morphs) for (const [s, i] of Object.entries(m.at)) m.influences[i] = n[s as Shape];
    this.skin.shut.set(n.blinkL, n.blinkR);
    this.skin.lids.forEach((l, i) => { const rest = this.skin.lidsAtRest[i], b = i ? n.blinkR : n.blinkL; l.set(lerp(rest.x, rest.y, b) + 0.0022 * n.stare, rest.y + 0.0016 * n.squint); });
  }

  dispose(): void { this.object.removeFromParent(); this.skin.dispose(); }
}

/** Where two hands meet that hold nothing. */
const HANDS: Carry = { at: [0, 0, 0], turn: [0, 0, 0], out: 0.3 };
/** Up and clear of the lap, before it comes across. */
const OUT: Carry = { at: [-0.16, -0.28, 0.34], turn: [1.0, 0, 0.1], out: 0.25 };
/** Where a thing comes from that somebody takes out: under the edge of the desk, or beside the coat. */
const DRAWER: Carry = { at: [-0.19, -0.345, 0.31], turn: [1.45, 0, 0.1], out: 0.20 }, POCKET: Carry = { at: [-0.28, -0.31, 0.23], turn: [0.96, -0.84, -0.19], out: 0.43 };
/** Past the front of the coat with it, before it is turned up to be read. */
const CLEAR: Carry = { at: [-0.26, -0.27, 0.40], turn: [0.9, -0.28, 0.15], out: 0.40 };
const v0 = vec(), v1 = vec(), v2 = vec(), va = vec(), qa = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
