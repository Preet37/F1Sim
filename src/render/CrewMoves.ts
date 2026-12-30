import * as THREE from 'three';
import {
  LEFT, RIGHT, KNEE_M, THIGH_M, SHIN_M, besideChest, makeGrip, makeHand, makeStance,
  type Grip, type Hand, type Side, type Size, type Stance,
} from './CrewPose';
import {
  CONTROL_HOLD_M, DRIVER_GRIP, FRONT_JACK, GUN_GRIP, GUN_HOOP, HUBS, HUB_Y, JACK_HANDLE_M, JACK_HANDS_M, REAR_JACK, jackAngle, type JackPlan,
} from './PitKit';
import { FRONT_LIFT_M, REAR_LIFT_M, carOnJacks, makeOnJacks } from './CarOnJacks';
import type { CornerClock, CrewStation } from '../race/PitStopChoreography';

/**
 * Who does what, and when, in a pit stop.
 *
 * Things first, people after. A gun, a wheel or a jack has a path of its own
 * through the stop, worked out from the clock, and whoever is on that job has
 * their hands on it: so a hand is always round the thing it holds, and the nut
 * turns with the gun on it. `CrewPose` finds the rest of the body.
 *
 * Everything is in the box's own frame: the middle of the car on the ground,
 * +z along its nose, +x to its left. Nothing here remembers the last frame, so
 * a replay or a pause is the same picture.
 */

// --- Time ---------------------------------------------------------------------

/** Nobody goes from one pose to another in less than this, seconds. */
const QUICKEST_S = 0.13;

/** 0 to 1 the way a person moves: slowly away, quick in the middle, slowly in. */
export const ease = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * x * (10 - 15 * x + 6 * x * x);
};
/** The same between two moments, and never quicker than a person is. */
export const during = (t: number, from: number, to: number): number => (t > from ? ease((t - from) / Math.max(to - from, QUICKEST_S)) : 0);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const hash = (n: number): number => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
/** Slow and never quite repeating, -1 to 1. */
const drift = (t: number, seed: number): number => (Math.sin(t * 0.9 + seed * 7) + Math.sin(t * 1.73 + seed * 13) * 0.6 + Math.sin(t * 0.41 + seed * 29) * 0.8) / 2.4;

// --- What the crew are told ------------------------------------------------------

export interface Cue {
  /** Seconds since the car stopped and the work could begin; below nought while they wait. Runs on after it leaves. */
  t: number;
  /** For breathing and shifting about. */
  wall: number;
  clocks: readonly CornerClock[] | null;
  /** When the car starts to come down, and when it is down. */
  dropFrom: number; dropTo: number;
  /** How far up each end is, 0..1. */
  jackFront: number; jackRear: number;
  /** The wing change, 0..1, and whether there is one. */
  nose: number; noseChange: boolean;
  /** The old wing is already lying somewhere on the track: there is only a new one to carry. */
  wingGone?: boolean;
  /** Metres the car still has to come. */
  toGo: number;
  /** How far the two jack men have closed in on a car that is still stopping, 0..1. */
  frontIn: number; rearIn: number;
  /** Where they stood ready, from where the car stopped, and how far they have come from there, 0..1. */
  offX: number; offZ: number; settle: number;
  /** How far round each of its old wheels stopped, radians. */
  spin: readonly number[];
  /** Seconds since it drove away, or nought; and where it is now. */
  gone: number;
  car: THREE.Vector3;
  /** True when it has to turn out sharply and the people beside its nose must run. */
  sharp: boolean;
  /** +1 when the garages are on the car's left. */
  outward: number;
}

/** What is in somebody's hands, where it is and which way it lies. */
export interface Prop { at: THREE.Vector3; turn: THREE.Quaternion; shown: boolean }
const makeProp = (): Prop => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), shown: false });
export interface JackProp { pivot: THREE.Vector3; yaw: number; angle: number }

export interface Person { stance: Stance; hands: [Hand, Hand]; look: THREE.Vector3; size: Size }

// --- The car on its jacks ------------------------------------------------------------

const _on = makeOnJacks();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

/** Where a point of the car has gone to. */
function onCar(out: THREE.Vector3, x: number, y: number, z: number, onWheels = false): THREE.Vector3 {
  const c = Math.cos(_on.pitch), s = Math.sin(_on.pitch), yy = onWheels ? y - _on.droop : y;
  return out.set(x, yy * c - z * s + _on.lift, yy * s + z * c);
}

// --- Standing, kneeling, walking ---------------------------------------------------------

interface How { drop?: number; lean?: number; twist?: number; tilt?: number; wide?: number; stagger?: number; lead?: Side; heel?: number }

/** Both boots flat, hips over them. `yaw` is the way they face. */
function stand(o: Stance, x: number, z: number, yaw: number, how: How = {}): Stance {
  const f = [Math.sin(yaw), Math.cos(yaw)], l = [Math.cos(yaw), -Math.sin(yaw)];
  const wide = 0.125 + (how.wide ?? 0.03), step = (how.stagger ?? 0.10) / 2, lead = how.lead ?? LEFT, lean = how.lean ?? 0.05;
  o.x = x - f[0] * lean * 0.10; o.z = z - f[1] * lean * 0.10; o.y = 0.955 - (how.drop ?? 0.015);
  o.yaw = yaw; o.lean = lean; o.twist = how.twist ?? 0; o.tilt = how.tilt ?? 0;
  for (const s of [RIGHT, LEFT] as const) {
    const side = s === LEFT ? 1 : -1, on = s === lead ? step : -step;
    // The ball of the foot is ahead of the ankle, and it is the ankle that is under the hip.
    o.fx[s] = x + l[0] * side * wide + f[0] * (on + 0.11); o.fz[s] = z + l[1] * side * wide + f[1] * (on + 0.11);
    o.fy[s] = 0; o.fyaw[s] = yaw + side * (0.16 + (how.wide ?? 0.03) * 0.9);
    o.heel[s] = s === lead ? 0 : how.heel ?? 0; o.open[s] = 0.12;
  }
  return o;
}

const HEEL_UP = 1.15;
/** On one knee: the other boot flat in front. */
function kneel(o: Stance, x: number, z: number, yaw: number, down: Side, how: How = {}): Stance {
  const f = [Math.sin(yaw), Math.cos(yaw)], l = [Math.cos(yaw), -Math.sin(yaw)], side = down === LEFT ? 1 : -1, up = (1 - down) as Side;
  const ahead = 0.10, hip = 0.098;
  o.x = x; o.z = z; o.y = KNEE_M + Math.sqrt(THIGH_M * THIGH_M - ahead * ahead) - 0.004;
  o.yaw = yaw; o.lean = how.lean ?? 0.3; o.twist = how.twist ?? 0; o.tilt = how.tilt ?? 0;
  // Back from the knee along the ground, up on the toes.
  const ankleY = 0.090 * Math.cos(HEEL_UP) + 0.148 * Math.sin(HEEL_UP), shin = Math.sqrt(SHIN_M * SHIN_M - (ankleY - KNEE_M) ** 2);
  const back = ahead - shin - (0.090 * Math.sin(HEEL_UP) - 0.148 * Math.cos(HEEL_UP));
  o.fx[down] = x + l[0] * side * hip * 1.15 + f[0] * back; o.fz[down] = z + l[1] * side * hip * 1.15 + f[1] * back;
  o.fy[down] = 0; o.fyaw[down] = yaw; o.heel[down] = HEEL_UP; o.open[down] = 0.05;
  const wide = 0.15 + (how.wide ?? 0);
  o.fx[up] = x - l[0] * side * wide + f[0] * 0.44; o.fz[up] = z - l[1] * side * wide + f[1] * 0.44;
  o.fy[up] = 0; o.fyaw[up] = yaw - side * 0.18; o.heel[up] = 0; o.open[up] = 0.10;
  return o;
}

/** Hips moved over boots that stay where they are. */
function shift(o: Stance, dx: number, dz: number, dy = 0, lean = 0): Stance {
  o.x += dx; o.z += dz; o.y += dy; o.lean += lean;
  // On a knee the hips go round it, not up off it.
  for (const s of [RIGHT, LEFT] as const) if (o.heel[s] > 0.9) {
    const f = [Math.sin(o.fyaw[s]), Math.cos(o.fyaw[s])], along = dx * f[0] + dz * f[1];
    o.y = KNEE_M + Math.sqrt(Math.max(0.02, THIGH_M * THIGH_M - (0.10 - along) ** 2)) - 0.004;
  }
  return o;
}

/** From one stance to another in steps, `k` 0 to 1 at an even pace: the hips go smoothly and the boots take turns. */
function walk(o: Stance, a: Stance, b: Stance, k: number, bow = 0, lead?: Side): Stance {
  if (k <= 0) return copy(o, a);
  if (k >= 1) return copy(o, b);
  const dx = b.x - a.x, dz = b.z - a.z, far = Math.hypot(dx, dz);
  const n = Math.max(2, Math.ceil(far / 0.62) + 1), e = ease(k);
  const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  // Straight there, or round in a curve that is `bow` metres off the straight line half way.
  const wide = (q: number): number => (far > 0.01 ? bow * Math.sin(Math.PI * q) / far : 0);
  o.x = mix(a.x, b.x, e) + dz * wide(e); o.z = mix(a.z, b.z, e) - dx * wide(e);
  // Nobody walks bent double: up in the middle of it, and down again when the feet are there.
  o.y = mix(a.y, b.y, e) + Math.max(0, 0.90 - Math.max(a.y, b.y)) * Math.max(0, Math.min(1, (far - 0.6) * 2.5)) * Math.sin(Math.PI * e) * 0.8;
  o.yaw = a.yaw + turn * e;
  o.lean = mix(a.lean, b.lean, e); o.twist = mix(a.twist, b.twist, e); o.tilt = mix(a.tilt, b.tilt, e);
  // One boot is still in the air when the other leaves the ground once it is a run.
  const swing = 1.12 + 0.70 * Math.max(0, Math.min(1, (far - 0.9) / 1.1)), pace = 1 / (n - 1 + swing);
  // The foot on the side they are going to goes first.
  const l = [Math.cos(a.yaw), -Math.sin(a.yaw)], first = lead ?? (dx * l[0] + dz * l[1] >= 0 ? LEFT : RIGHT);
  for (const s of [RIGHT, LEFT] as const) {
    const side = s === LEFT ? 1 : -1, order = s === first ? 0 : 1;
    let from = 0, to = 0, u = 1;
    for (let j = order; j < n; j += 2) {
      const last = j >= n - 2, q = last ? 1 : (j + 1.6) / n;
      const start = j * pace;
      if (k >= start) { from = to; to = q; u = Math.min(1, (k - start) / (swing * pace)); }
    }
    const step = ease(u);
    const w = [Math.cos(o.yaw) * side * 0.12, -Math.sin(o.yaw) * side * 0.12], f = [Math.sin(o.yaw) * 0.10, Math.cos(o.yaw) * 0.10];
    const px = (q: number): number => (q <= 0 ? a.fx[s] : q >= 1 ? b.fx[s] : mix(a.x, b.x, q) + dz * wide(q) + w[0] + f[0]);
    const pz = (q: number): number => (q <= 0 ? a.fz[s] : q >= 1 ? b.fz[s] : mix(a.z, b.z, q) - dx * wide(q) + w[1] + f[1]);
    o.fx[s] = mix(px(from), px(to), step); o.fz[s] = mix(pz(from), pz(to), step);
    const long = Math.hypot(px(to) - px(from), pz(to) - pz(from));
    const up = Math.sin(Math.PI * Math.min(1, u)) * Math.min(1, long * 4);
    o.fy[s] = mix(a.fy[s], b.fy[s], e) + up * Math.min(0.10, 0.03 + long * 0.13);
    const done = to >= 1 ? step : 0, was = to <= 0 ? 1 : from <= 0 ? 1 - step : 0;
    const dy = Math.atan2(Math.sin(b.fyaw[s] - a.fyaw[s]), Math.cos(b.fyaw[s] - a.fyaw[s]));
    o.fyaw[s] = a.fyaw[s] + dy * mix(e, 1, done);
    o.heel[s] = a.heel[s] * was + b.heel[s] * done + up * 0.35;
    o.open[s] = mix(a.open[s], b.open[s], e);
  }
  return o;
}

function copy(o: Stance, a: Stance): Stance {
  o.x = a.x; o.y = a.y; o.z = a.z; o.yaw = a.yaw; o.lean = a.lean; o.twist = a.twist; o.tilt = a.tilt;
  for (let s = 0; s < 2; s++) { o.fx[s] = a.fx[s]; o.fy[s] = a.fy[s]; o.fz[s] = a.fz[s]; o.fyaw[s] = a.fyaw[s]; o.heel[s] = a.heel[s]; o.open[s] = a.open[s]; }
  return o;
}

// --- Hands ----------------------------------------------------------------------------------

const grip = (g: Grip, at: THREE.Vector3, shut: number): Grip => { g.at.copy(at); g.shut = shut; return g; };
/** Round a bar, with the thumb lying along `thumb`. */
function onBar(g: Grip, at: THREE.Vector3, thumb: THREE.Vector3, shut = 1): Grip {
  grip(g, at, shut); g.palm.copy(thumb); g.fingers.set(0, 0, 0); g.bar = true; return g;
}
/** Flat on something whose surface faces `out`. */
function onFlat(g: Grip, at: THREE.Vector3, out: THREE.Vector3, fingers: THREE.Vector3, shut = 0.12): Grip {
  grip(g, at, shut); g.palm.copy(out).negate(); g.fingers.copy(fingers); g.bar = false; return g;
}
function shiftTo(h: Hand, from: Grip, to: Grip, k: number, arc = 0): void { h.from = from; h.to = to; h.k = k; h.arc = arc; }

/** Hanging, or held ready in front, or up in the air. */
function idleGrip(g: Grip, st: Stance, size: Size, s: Side, how: 'hang' | 'ready' | 'up' | 'knee'): Grip {
  const side = s === LEFT ? 1 : -1, f = [Math.sin(st.yaw + st.twist), Math.cos(st.yaw + st.twist)], l = [f[1], -f[0]];
  g.bar = false;
  if (how === 'up') {
    besideChest(st, size, side * 0.24, 0.40, 0.10, g.at);
    g.fingers.set(l[0] * side * 0.12, 1, l[1] * side * 0.12); g.palm.set(f[0], 0, f[1]); g.shut = 0;
  } else if (how === 'ready') {
    besideChest(st, size, side * 0.20, -0.34, 0.34, g.at);
    g.fingers.set(f[0] - l[0] * side * 0.25, 0.10, f[1] - l[1] * side * 0.25); g.palm.set(-l[0] * side, -0.55, -l[1] * side); g.shut = 0.25;
  } else if (how === 'knee') {
    g.at.set(st.x + f[0] * 0.34 + l[0] * side * 0.15, 0.56, st.z + f[1] * 0.34 + l[1] * side * 0.15);
    g.fingers.set(f[0] - l[0] * side * 0.2, -0.45, f[1] - l[1] * side * 0.2); g.palm.set(0, -1, 0); g.shut = 0.25;
  } else {
    besideChest(st, size, side * 0.25, -0.60, 0.07 + st.lean * 0.25, g.at);
    g.fingers.set(f[0] * 0.25, -1, f[1] * 0.25); g.palm.set(-l[0] * side, 0, -l[1] * side); g.shut = 0.35;
  }
  return g;
}

/**
 * A wing change, step by step: where the wing is and how high, `x` towards the
 * garage, and how much it still belongs to the car. `at` is the share of the time.
 * The wing is 2.6 m ahead of the z given here, and the pillar between two garages
 * can start 4.4 m ahead of the box: nothing goes through the mouth beyond that.
 */
const WING_PLAN: readonly { at: number; x: number; y: number; z: number; home: number }[] = [
  { at: 0, x: 0, y: 0, z: 0, home: 1 }, { at: 0.085, x: 0, y: 0, z: 0, home: 1 }, { at: 0.20, x: 0, y: 0, z: 0, home: 1 },
  { at: 0.265, x: 0, y: 0.40, z: 1.33, home: 0 }, { at: 0.425, x: 3.75, y: 0.50, z: 1.33, home: 0 }, { at: 0.505, x: 3.75, y: 0, z: 0.05, home: 0 },
  { at: 0.585, x: 3.75, y: 0, z: 1.25, home: 0 }, { at: 0.62, x: 3.75, y: 0.50, z: 1.33, home: 0 }, { at: 0.79, x: 0, y: 0.40, z: 1.33, home: 0 },
  { at: 0.86, x: 0, y: 0, z: 0, home: 1 }, { at: 0.945, x: 0, y: 0, z: 0, home: 1 }, { at: 1, x: 0, y: 0, z: 0, home: 1 },
];
/** The step at which the old one is on the floor, and the one at which they have hold of the new one. */
const WING_DOWN = 5, WING_UP = 6;

// --- The whole crew ---------------------------------------------------------------------------

const V = (): THREE.Vector3 => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _n = V(), _f = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class CrewMoves {
  readonly people: Person[];
  readonly guns: Prop[] = [0, 1, 2, 3].map(makeProp);
  /** The four coming off and then the four going on, as their centres and how they are turned. */
  readonly wheels: Prop[] = Array.from({ length: 8 }, makeProp);
  readonly jacks: { front: JackProp; rear: JackProp; spareFront: JackProp; spareRear: JackProp };
  readonly drivers: Prop[] = [0, 1].map(makeProp);
  /** What the light is worked from, and the two extinguishers. */
  readonly control = makeProp();
  readonly bottles: Prop[] = [0, 1].map(makeProp);
  /** The front wing coming off and the one going on, as the origin of the car each belongs to. */
  readonly wings: Prop[] = [0, 1].map(makeProp);
  /** True while a corner of the car has no wheel of its own on it. */
  readonly bare: boolean[] = [false, false, false, false];

  private readonly s0 = makeStance();
  private readonly s1 = makeStance();
  private readonly s2 = makeStance();
  private readonly s3 = makeStance();
  private readonly held: [Grip, Grip][];
  private readonly free: [Grip, Grip][];
  private readonly rest: [Grip, Grip][];
  private readonly corners: number[];

  constructor(private readonly crew: readonly CrewStation[], sizes: readonly Size[]) {
    this.people = crew.map((_, i) => ({ stance: makeStance(), hands: [makeHand(), makeHand()], look: V(), size: sizes[i] }));
    this.held = crew.map(() => [makeGrip(), makeGrip()]);
    this.free = crew.map(() => [makeGrip(), makeGrip()]);
    this.rest = crew.map(() => [makeGrip(), makeGrip()]);
    this.corners = crew.map((c) => (c.corner ? ['FL', 'FR', 'RL', 'RR'].indexOf(c.corner) : -1));
    const jack = (): JackProp => ({ pivot: V(), yaw: 0, angle: 0 });
    this.jacks = { front: jack(), rear: jack(), spareFront: jack(), spareRear: jack() };
  }

  update(cue: Cue): void {
    carOnJacks(cue.jackFront, cue.jackRear, cue.t - cue.dropTo, _on);
    for (let c = 0; c < 4; c++) { this.oldWheel(cue, c); this.newWheel(cue, c); this.gun(cue, c); }
    this.jack(cue, FRONT_JACK, this.jacks.front, cue.jackFront);
    this.jack(cue, REAR_JACK, this.jacks.rear, cue.jackRear);
    this.frontWings(cue);
    const seen = { spare: 0, wing: 0, fire: 0 };
    this.crew.forEach((c, i) => {
      const p = this.people[i];
      switch (c.role) {
        case 'gun': this.gunner(cue, p, i, this.corners[i]); break;
        case 'wheel-off': this.offMan(cue, p, i, this.corners[i]); break;
        case 'wheel-on': this.onMan(cue, p, i, this.corners[i]); break;
        case 'front-jack': this.jackMan(cue, p, i, FRONT_JACK, this.jacks.front); break;
        case 'rear-jack': this.jackMan(cue, p, i, REAR_JACK, this.jacks.rear); break;
        case 'spare-jack': this.spare(cue, p, i, seen.spare++); break;
        case 'stabiliser': this.steady(cue, p, i, Math.sign(c.x) * cue.outward); break;
        case 'front-wing': this.wing(cue, p, i, Math.sign(c.x) * cue.outward, seen.wing++); break;
        case 'fire': this.fire(cue, p, i, seen.fire++); break;
        default: this.spotter(cue, p, i); break;
      }
      this.shuffle(cue, p.stance, i % 2 as Side);
      // Nobody is a statue.
      const w = cue.wall + i * 3.7, st = p.stance;
      st.x += drift(w, i + 1) * 0.010; st.z += drift(w, i + 40) * 0.008;
      st.lean += drift(w * 1.3, i + 80) * 0.018; st.twist += drift(w * 0.8, i + 120) * 0.030;
    });
  }

  // --- The wheels -------------------------------------------------------------------

  /** Off along the axle, round behind the man with the gun, and down flat on the ground. */
  private oldWheel(cue: Cue, c: number): void {
    const p = this.wheels[c], h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c];
    const { t } = cue;
    this.bare[c] = !!k && t >= k.offFrom && cue.gone <= 0;
    p.shown = !!k && t >= k.offFrom;
    onCar(p.at, h.x, HUB_Y, h.z, true);
    _e.set(_on.pitch + (cue.spin[c] ?? 0), 0, 0); p.turn.setFromEuler(_e);
    if (!k || t < k.offFrom) return;
    const L = k.offTo - k.offFrom;
    const a = during(t, k.offFrom, k.offFrom + L * 0.55), b = during(t, k.offFrom + L * 0.32, k.offTo + 0.14), d = during(t, k.offTo - 0.04, k.offTo + 0.46);
    p.at.x += out * (0.30 * a + 0.24 * b + 0.30 * d);
    p.at.z += -0.70 * b - 0.34 * d;
    p.at.y = mix(p.at.y, mix(0.42, h.w / 2 + 0.004, d), Math.max(b, d));
    // Round towards whoever has it, then over on its back, tread to the ground last.
    _q.setFromAxisAngle(UP, out * 0.55 * b * (1 - d));
    _q2.setFromAxisAngle(_a.set(0, 0, 1), out * Math.PI / 2 * d);
    p.turn.premultiply(_q).premultiply(_q2);
    if (d < 1) p.at.y = Math.max(p.at.y, 0.36 * Math.cos(Math.PI / 2 * d) + h.w / 2 * Math.sin(Math.PI / 2 * d) + 0.004);
  }

  /** Stood on the ground beside its man, up to the axle, and home along it. */
  private newWheel(cue: Cue, c: number): void {
    const p = this.wheels[4 + c], h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c];
    const { t } = cue;
    p.shown = cue.gone <= 0;
    let a = 0, b = 0, late = 0;
    if (k) {
      const L = k.onTo - k.onFrom;
      a = during(t, k.onFrom, k.onFrom + L * 0.70); b = during(t, k.onFrom + L * 0.42, k.onTo);
      late = k.problem === 'wheel-late' ? 1 - during(t, k.onFrom - 0.42, k.onFrom) : 0;
    }
    const sway = drift(cue.wall + c * 2.1, c + 5) * (1 - a);
    onCar(_a, h.x, HUB_Y, h.z, true);
    p.at.x = mix(h.x + out * (0.64 + 0.22 * late), _a.x + out * 0.29 * (1 - b), a);
    p.at.z = mix(h.z + 0.64 + 0.30 * late + sway * 0.006, _a.z, a);
    p.at.y = mix(0.366, _a.y, during(t, k ? k.onFrom : 1e9, k ? k.onFrom + (k.onTo - k.onFrom) * 0.5 : 1e9 + 1));
    _e.set(_on.pitch * a, out * -0.50 * (1 - a) * (1 + 0.04 * sway), out * -0.10 * (1 - a)); p.turn.setFromEuler(_e);
  }

  // --- The guns ------------------------------------------------------------------------

  private gun(cue: Cue, c: number): void {
    const p = this.guns[c], h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c];
    const { t } = cue, w = cue.wall + c * 1.9;
    p.shown = true;
    onCar(_a, h.x, HUB_Y, h.z, true);
    const face = h.w / 2;
    // Distance of the mouth from the hub, its height, how far it is off to the side, and which way it points.
    let far = face + 0.34 + drift(w, 3) * 0.02, y = 0.40 + drift(w * 1.2, 9) * 0.012, z = 0.03, tip = 0.10, roll = 0;
    if (k) {
      const on = during(t, Math.max(0, k.start - 0.17), k.start - 0.01);
      far = mix(far, h.nut, on); y = mix(y, _a.y, on); z = mix(z, 0, on); tip = mix(tip, 0, on);
      const back = during(t, k.loosened - 0.02, k.loosened + 0.24);
      far = mix(far, face + 0.62, back); y = mix(y, 0.54, back); z = mix(z, 0.10, back); tip = mix(tip, -0.10, back);
      const again = during(t, k.tightFrom - 0.26, k.tightFrom);
      far = mix(far, h.nut, again); y = mix(y, _a.y, again); z = mix(z, 0, again); tip = mix(tip, 0, again);
      const off = during(t, k.done + 0.01, k.done + 0.30);
      far = mix(far, face + 0.50, off); y = mix(y, 0.44, off); z = mix(z, 0.04, off); tip = mix(tip, 0.62, off);
      // It does not bite, and has to come off and go on again.
      const slip = (at: number): number => { const u = (t - at) / 0.46; return u > 0 && u < 1 ? Math.sin(Math.PI * ease(u)) : 0; };
      if (k.problem === 'gun-slip') { const s = slip(k.start + 0.12); far += 0.11 * s; y += 0.02 * s; tip += 0.05 * s; }
      if (k.problem === 'cross-thread') { const s = slip(k.tightFrom + 0.30) + slip(k.tightFrom + 0.30 + k.lostS * 0.55); far += 0.13 * s; y += 0.03 * s; tip -= 0.08 * s; }
      // Never closer than the wheel it is following in or out.
      for (const q of [this.wheels[c], this.wheels[4 + c]]) {
        if (q.shown && Math.abs(q.at.z - _a.z) < 0.22 && (q === this.wheels[c] ? t < k.offTo : t > k.onFrom)) far = Math.max(far, (q.at.x - h.x) * out + h.nut);
      }
      // The kick as it takes up, and the shake while it runs.
      const run = (from: number, to: number): void => {
        if (t < from || t > to) return;
        const u = t - from;
        roll += Math.exp(-u * 9) * 0.16 * Math.sin(Math.min(1, u * 16) * Math.PI / 2) + Math.sin(u * 190) * 0.010;
        far += Math.sin(u * 230 + c) * 0.0012; y += Math.sin(u * 210) * 0.0015;
      };
      run(k.start, k.loosened); run(k.tightFrom, k.done);
    }
    p.at.set(h.x + out * far, y, _a.z + z);
    // Mouth towards the car.
    _e.set(tip, out > 0 ? -Math.PI / 2 : Math.PI / 2, roll * out); p.turn.setFromEuler(_e);
  }

  private gunner(cue: Cue, p: Person, i: number, c: number): void {
    const h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c], { t } = cue, face = Math.abs(h.x) + h.w / 2;
    const yaw = out > 0 ? -Math.PI / 2 : Math.PI / 2, own = hash(i);
    // The knee that is down is the one on the side the old wheel goes.
    const down: Side = out > 0 ? RIGHT : LEFT;
    const st = kneel(p.stance, out * (face + 1.00 + own * 0.05), h.z + 0.04, yaw, down, { lean: 0.34 + own * 0.10, wide: 0.02 });
    let in_ = 0, back = 0, rest = 0;
    if (k) {
      in_ = during(t, k.start - 0.20, k.start + 0.05) * (1 - during(t, k.loosened - 0.04, k.loosened + 0.28)) + during(t, k.tightFrom - 0.28, k.tightFrom + 0.04) * (1 - during(t, k.done, k.done + 0.34));
      back = during(t, k.loosened - 0.04, k.loosened + 0.28) * (1 - during(t, k.tightFrom - 0.28, k.tightFrom + 0.04));
      rest = during(t, k.done, k.done + 0.40);
    }
    shift(st, -out * (0.13 * in_ - 0.10 * back - 0.05 * rest), 0, 0, 0.26 * in_ - 0.22 * back - 0.14 * rest);
    st.twist += (out > 0 ? 1 : -1) * 0.10 * back;
    const [r, l] = this.held[i], g = this.guns[c];
    this.barOn(r, g, GUN_GRIP.at, GUN_GRIP.thumb); this.barOn(l, g, GUN_HOOP.at, _b.set(-1, 0, 0));
    // The free hand goes up when the nut is tight, and stays up until the car is down.
    const up = k ? during(t, k.done + 0.03, k.done + 0.33) : 0, away = during(t, cue.dropTo + 0.35, cue.dropTo + 0.85);
    const finished = k ? k.done + 0.32 : Infinity, free = this.freeS(cue, out, h.z, finished);
    this.leave(cue, p, i, out, h.z, 0.10 + own * 0.35, finished);
    shiftTo(p.hands[RIGHT], r, r, 0);
    if (away <= 0) shiftTo(p.hands[LEFT], l, idleGrip(this.free[i][0], p.stance, p.size, LEFT, 'up'), up, 0.05);
    else shiftTo(p.hands[LEFT], idleGrip(this.free[i][0], p.stance, p.size, LEFT, 'up'), idleGrip(this.free[i][1], p.stance, p.size, LEFT, 'hang'), away);
    if (free > 0) { g.at.copy(this.carryGun(p, g)); this.barOn(r, g, GUN_GRIP.at, GUN_GRIP.thumb); }
    this.watch(cue, p, _c.set(out * (face + 0.05), 0.42, h.z), 0.35, k ? k.start : 0);
  }

  /** Once they are on their feet the gun hangs from the hand and not from the nut. */
  private carryGun(p: Person, g: Prop): THREE.Vector3 {
    const st = p.stance, k = Math.max(0, Math.min(1, (st.y - 0.52) / 0.28)), side = -1;
    const f = [Math.sin(st.yaw), Math.cos(st.yaw)], l = [f[1], -f[0]];
    _e.set(1.05, st.yaw, 0); _q.setFromEuler(_e);
    besideChest(st, p.size, side * 0.26, -0.52, 0.16, _a).sub(_b.copy(GUN_GRIP.at).applyQuaternion(_q));
    _a.x += l[0] * 0; _a.z += l[1] * 0;
    g.turn.slerp(_q, k);
    return _a.lerp(g.at, 1 - k);
  }

  private barOn(g: Grip, prop: Prop, at: THREE.Vector3, thumb: THREE.Vector3): Grip {
    _n.copy(thumb).applyQuaternion(prop.turn);
    return onBar(g, _a.copy(at).applyQuaternion(prop.turn).add(prop.at), _n);
  }

  /** A palm on the tread: `round` is degrees up from the front of the wheel, `across` from the middle of it to the outside. */
  private onTread(g: Grip, prop: Prop, out: number, round: number, across: number, slant = 0): Grip {
    const a = round * Math.PI / 180;
    _n.set(0, Math.sin(a), Math.cos(a));
    _a.copy(_n).multiplyScalar(0.362).setX(across * out).applyQuaternion(prop.turn).add(prop.at);
    _f.set(-out, -Math.cos(a) * slant, Math.sin(a) * slant).applyQuaternion(prop.turn);
    return onFlat(g, _a, _n.applyQuaternion(prop.turn), _f, 0.18);
  }

  private offMan(cue: Cue, p: Person, i: number, c: number): void {
    const h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c], { t } = cue, hx = Math.abs(h.x), own = hash(i);
    const turned = (dx: number, dz: number): number => Math.atan2(out * dx, dz);
    const lead: Side = out > 0 ? LEFT : RIGHT;
    const wait = stand(this.s0, out * (hx + 0.84 + own * 0.04), h.z - 0.84, turned(-0.80, 0.60), { drop: 0.27 + own * 0.05, lean: 0.80, wide: 0.10, stagger: 0.26, lead });
    const pull = stand(this.s1, out * (hx + 1.02), h.z - 1.02, turned(-0.62, 0.78), { drop: 0.27, lean: 0.72, wide: 0.10, stagger: 0.24, lead });
    const lay = stand(this.s2, out * (hx + 1.10), h.z - 1.66, turned(-0.32, 0.95), { drop: 0.42, lean: 1.02, wide: 0.13, stagger: 0.20, lead });
    let a = 0, b = 0, on = 0, off = 0;
    if (k) {
      const L = k.offTo - k.offFrom;
      on = during(t, 0.02, k.start + 0.10);
      a = (t - k.offFrom + 0.02) / (L * 0.70); b = (t - k.offTo + 0.10) / 0.62;
      off = during(t, k.offTo + 0.56, k.offTo + 0.90);
    }
    if (b > 0) walk(p.stance, a >= 1 ? pull : walk(this.s3, wait, pull, a), lay, b); else walk(p.stance, wait, pull, a);
    // Up again off the wheel once it is down, one hand still on it.
    if (off > 0) { p.stance.y += 0.09 * off; p.stance.lean -= 0.22 * off; }
    const far: Side = out > 0 ? LEFT : RIGHT, near = (1 - far) as Side, w = this.wheels[c], [g0, g1] = this.held[i];
    this.onTread(g0, w, out, 97, h.w * 0.20, 0.25); this.onTread(g1, w, out, 197, h.w * 0.20, -0.2);
    if (!k || t < k.offFrom) {
      // Hands open a little way off it until the car has stopped.
      const gap = (1 - on) * 0.20;
      g0.at.addScaledVector(g0.palm, -gap); g1.at.addScaledVector(g1.palm, -gap * 0.9);
      g0.at.x += out * gap * 0.5; g1.at.x += out * gap * 0.5;
      g0.shut = g1.shut = mix(0.05, 0.18, on);
    }
    const finished = k ? k.offTo + 0.92 : Infinity;
    this.leave(cue, p, i, out, h.z - 1.2, 0.05 + own * 0.3, finished);
    const lying = k ? during(t, k.offTo + 0.02, k.offTo + 0.40) : 0;
    // The hand on top ends up under it, so it changes to the face of the wheel on the way down.
    const top = this.free[i][0];
    _n.set(out, 0, 0).applyQuaternion(w.turn);
    onFlat(top, _a.set(out * (h.w / 2 + 0.004), 0.02, -0.29).applyQuaternion(w.turn).add(w.at), _n, _f.set(-out * 0.3, 0.1, 1), 0.1);
    shiftTo(p.hands[far], g0, top, lying, 0.04);
    if (off > 0) shiftTo(p.hands[near], g1, idleGrip(this.free[i][1], p.stance, p.size, near, 'knee'), off, 0.05); else shiftTo(p.hands[near], g1, g1, 0);
    this.letGo(p, i, this.freeS(cue, out, h.z - 1.2, finished));
    const done = k ? during(t, k.offTo + 0.30, k.offTo + 0.60) : 0;
    this.watch(cue, p, _c.copy(w.at).lerp(_b.set(out * (hx + 0.1), 0.45, h.z), done), 0.30, k ? k.start : 0);
  }

  private onMan(cue: Cue, p: Person, i: number, c: number): void {
    const h = HUBS[c], out = Math.sign(h.x), k = cue.clocks?.[c], { t } = cue, hx = Math.abs(h.x), own = hash(i);
    const turned = (dx: number, dz: number): number => Math.atan2(out * dx, dz);
    const lead: Side = out > 0 ? RIGHT : LEFT, late = k?.problem === 'wheel-late' && !(cue.noseChange && h.z > 0) ? during(t, 0, 0.35) * (1 - during(t, k.onFrom - 0.42, k.onFrom)) : 0;
    const wait = stand(this.s0, out * (hx + 1.10 + 0.16 * late), h.z + 1.16 + 0.26 * late, turned(-0.62, -0.78), { drop: 0.33 + own * 0.05, lean: 0.84, wide: 0.11, stagger: 0.24, lead });
    const push = stand(this.s1, out * (hx + 0.82), h.z + 0.84, turned(-0.78, -0.62), { drop: 0.28, lean: 0.86, wide: 0.10, stagger: 0.30, lead });
    // With a wing being changed, that is going on where the ones at the front would step back to.
    const tight = cue.noseChange && h.z > 0 ? 1 : 0;
    const clear = stand(this.s2, out * (hx + 1.12 - 0.1 * tight), h.z + 1.30 - 0.60 * tight, turned(-0.70, -0.72), { drop: 0.10, lean: 0.34, wide: 0.05, stagger: 0.12, lead });
    let a = 0, b = 0, off = 0;
    if (k) {
      const L = k.onTo - k.onFrom;
      a = (t - k.onFrom) / (L * 0.85); b = (t - k.onTo + 0.02) / 0.62; off = during(t, k.onTo - 0.03, k.onTo + 0.30);
    }
    if (b > 0) walk(p.stance, a >= 1 ? push : walk(this.s3, wait, push, a), clear, b); else walk(p.stance, wait, push, a);
    const far: Side = out > 0 ? RIGHT : LEFT, near = (1 - far) as Side, w = this.wheels[4 + c], [g0, g1] = this.held[i];
    this.onTread(g0, w, out, 84, h.w * 0.20, -0.25); this.onTread(g1, w, out, -16, h.w * 0.20, 0.2);
    const finished = k ? k.onTo + 0.60 : Infinity;
    this.leave(cue, p, i, out, h.z + 1.3, 0.12 + own * 0.3, finished);
    shiftTo(p.hands[far], g0, idleGrip(this.free[i][0], p.stance, p.size, far, 'ready'), off, 0.03);
    shiftTo(p.hands[near], g1, idleGrip(this.free[i][1], p.stance, p.size, near, 'ready'), off, 0.03);
    this.letGo(p, i, this.freeS(cue, out, h.z + 1.3, finished));
    this.watch(cue, p, _c.set(out * (hx + 0.1), 0.42, h.z), 0.40, k ? k.start : 0);
  }

  // --- The jacks ---------------------------------------------------------------------------

  /**
   * Where a jack is at each stage of the stop: waiting, close to a car about to
   * stop, under it, turned to the garage side with the car up, and drawn away.
   */
  private stage(cue: Cue, plan: JackPlan, n: number): { yaw: number; off: number; lat: number } {
    const o = cue.outward;
    if (plan.dir > 0) {
      const turn = cue.noseChange ? 1.45 : 0.66;
      return [{ yaw: 0, off: 0.72, lat: 0 }, { yaw: 0, off: 0.15, lat: 0 }, { yaw: 0, off: 0, lat: 0 },
        { yaw: turn * o, off: 0, lat: 0 }, cue.noseChange ? { yaw: turn * o, off: 0.62, lat: 0.62 * o } : { yaw: 0.92 * o, off: 0.62, lat: 0.32 * o }][n];
    }
    // Behind and beside where it will pass, then in after it.
    const turn = 0.34;
    return [{ yaw: Math.PI, off: 1.55, lat: 1.36 * o }, { yaw: Math.PI, off: 0.15, lat: 0 }, { yaw: Math.PI, off: 0, lat: 0 },
      { yaw: Math.PI - turn * o, off: 0, lat: 0 }, { yaw: Math.PI - turn * o, off: 0.60, lat: 0.30 * o }][n];
  }

  /** Which two stages it is between, and how far. */
  private between(cue: Cue, front: boolean): [number, number] {
    const { t } = cue;
    if (t > cue.dropTo - 0.02) return [3, Math.min(1, (t - cue.dropTo + 0.02) / 0.62)];
    if (t > 0.36) return [2, Math.min(1, (t - 0.36) / (cue.noseChange ? 1.35 : 0.78))];
    const near = front ? cue.frontIn : cue.rearIn;
    return near < 1 && t < 0 ? [0, near] : [1, Math.max(0, Math.min(1, t / 0.16))];
  }

  private jack(cue: Cue, plan: JackPlan, j: JackProp, up: number): void {
    const [n, k] = this.between(cue, plan.dir > 0), e = ease(k), a = this.stage(cue, plan, n), b = this.stage(cue, plan, n + 1);
    const pad = onCar(_a, 0, plan.underside, plan.z), load = up > 0.001;
    // The jack lets go of the car at once; the handle comes up again at the speed of an arm.
    const loose = jackAngle(plan, -0.012), high = jackAngle(plan, plan.dir > 0 ? FRONT_LIFT_M : REAR_LIFT_M);
    const drop = cue.t > cue.dropFrom ? mix(high, loose, during(cue.t, cue.dropFrom, cue.dropFrom + 0.40)) : -9;
    j.angle = Math.max(drop, load ? jackAngle(plan, pad.y - plan.underside) : loose);
    j.yaw = mix(a.yaw, b.yaw, e);
    const reach = plan.arm * Math.cos(j.angle) + mix(a.off, b.off, e);
    j.pivot.set(Math.sin(j.yaw) * reach + mix(a.lat, b.lat, e), plan.pivotY, (load ? pad.z : plan.z) + Math.cos(j.yaw) * reach);
  }

  /** The bar at the end of the handle, `side` metres along it. */
  private jackBar(j: JackProp, plan: JackPlan, along: number, out: THREE.Vector3): THREE.Vector3 {
    const lie = plan.crank - j.angle, f = JACK_HANDLE_M * Math.cos(lie), dx = Math.sin(j.yaw), dz = Math.cos(j.yaw);
    return out.set(j.pivot.x + dx * f + dz * along, j.pivot.y + JACK_HANDLE_M * Math.sin(lie), j.pivot.z + dz * f - dx * along);
  }

  private jackMan(cue: Cue, p: Person, i: number, plan: JackPlan, j: JackProp): void {
    const front = plan.dir > 0, up = front ? cue.jackFront : cue.jackRear;
    const [n, k] = this.between(cue, front);
    // Boots behind the bar at each stage, and a walk between them; the body goes down on the bar with the car's weight.
    // The jack holds the car by itself: with a wing going past they hold on at arm's length.
    const room = front && cue.noseChange ? 0.26 : 0;
    const at = (o: Stance, m: number): Stance => {
      const s = this.stage(cue, plan, m), bear = m === 3 ? 1 : m === 2 ? up : 0, lie = plan.crank - jackAngle(plan, 0.12 * bear);
      const d = plan.arm * 0.9 + s.off + JACK_HANDLE_M * Math.cos(lie) + mix(0.44, 0.30, bear) + (m === 3 ? room : 0);
      return stand(o, Math.sin(s.yaw) * d + s.lat, plan.z + Math.cos(s.yaw) * d, s.yaw + Math.PI, {
        drop: mix(0.05, front ? 0.24 : 0.30, bear), lean: mix(0.36, 0.74, bear), wide: 0.07, stagger: 0.30, lead: front ? LEFT : RIGHT,
      });
    };
    // Round the end of the wing with the handle, and not across the one kneeling there.
    walk(p.stance, at(this.s0, n), at(this.s1, n + 1), k, front && cue.noseChange && n === 2 ? -0.47 * cue.outward : 0);
    const [r, l] = this.held[i], tx = _c.set(Math.cos(j.yaw), 0, -Math.sin(j.yaw));
    // They face back along the handle, so their left hand is on its -x end.
    onBar(l, this.jackBar(j, plan, -JACK_HANDS_M, _a), _n.copy(tx)); onBar(r, this.jackBar(j, plan, JACK_HANDS_M, _a), _n.copy(tx).negate());
    shiftTo(p.hands[RIGHT], r, r, 0); shiftTo(p.hands[LEFT], l, l, 0);
    this.watch(cue, p, _c.set(0, 0.35, plan.z), 0.5, 0);
  }

  private spare(cue: Cue, p: Person, i: number, which: number): void {
    const j = which === 0 ? this.jacks.spareFront : this.jacks.spareRear, plan = which === 0 ? FRONT_JACK : REAR_JACK;
    const { outward: o } = cue, x = o * (which === 0 ? 2.80 : 2.95), z = which === 0 ? 0.95 : -1.55;
    j.yaw = o * (which === 0 ? 0.75 : 2.4); j.angle = jackAngle(plan, -0.01);
    j.pivot.set(x - Math.sin(j.yaw) * 0.95, plan.pivotY, z - Math.cos(j.yaw) * 0.95);
    const st = stand(p.stance, x + Math.sin(j.yaw) * 0.05, z + Math.cos(j.yaw) * 0.05, j.yaw + Math.PI, { lean: 0.16, stagger: 0.12, lead: i % 2 as Side });
    st.twist += 0.1;
    const [r, l] = this.held[i], tx = _c.set(Math.cos(j.yaw), 0, -Math.sin(j.yaw));
    onBar(l, this.jackBar(j, plan, -JACK_HANDS_M, _a), _n.copy(tx)); onBar(r, this.jackBar(j, plan, JACK_HANDS_M, _a), _n.copy(tx).negate());
    shiftTo(p.hands[RIGHT], r, r, 0); shiftTo(p.hands[LEFT], l, l, 0);
    this.watch(cue, p, _c.set(0, 0.6, which === 0 ? 2.4 : -2.2), 0.6, 0);
  }

  // --- Steadying the car, the wing, and the one who watches the lane ------------------------------

  private steady(cue: Cue, p: Person, i: number, side: number): void {
    const { t } = cue, yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2, own = hash(i);
    const on = during(t, 0.0, 0.20), off = during(t, cue.dropTo - 0.02, cue.dropTo + 0.24);
    stand(this.s0, side * (1.24 + own * 0.04), -0.06, yaw, { drop: 0.10, lean: 0.30, wide: 0.12, stagger: 0.22, lead: side > 0 ? LEFT : RIGHT });
    stand(this.s1, side * 1.13, -0.06, yaw, { drop: 0.13, lean: 0.66, wide: 0.12, stagger: 0.28, lead: side > 0 ? LEFT : RIGHT });
    stand(this.s2, side * 1.52, -0.10, yaw, { drop: 0.03, lean: 0.12, wide: 0.05, stagger: 0.10 });
    if (t > cue.dropTo - 0.02) walk(p.stance, this.s1, this.s2, (t - cue.dropTo + 0.02) / 0.58); else walk(p.stance, this.s0, this.s1, t / 0.30);
    // One palm on the top of the sidepod, one on the flank of the engine cover.
    const fore: Side = side > 0 ? LEFT : RIGHT, aft = (1 - fore) as Side, [g0, g1] = this.held[i];
    onFlat(g0, onCar(_a, side * 0.575, 0.603, 0.26), _n.set(side * 0.28, 0.96, 0), _f.set(-side, 0, 0.35), 0.1);
    onFlat(g1, onCar(_a, side * 0.352, 0.610, -0.16), _n.set(side * 0.45, 0.88, 0), _f.set(-side, 0.1, -0.2), 0.1);
    this.leave(cue, p, i, side, -0.1, 0.1 + own * 0.3);
    const a = idleGrip(this.free[i][0], p.stance, p.size, fore, off > 0 ? 'hang' : 'ready'), b = idleGrip(this.free[i][1], p.stance, p.size, aft, off > 0 ? 'hang' : 'ready');
    if (off > 0) { shiftTo(p.hands[fore], g0, a, off, 0.05); shiftTo(p.hands[aft], g1, b, off, 0.05); }
    else { shiftTo(p.hands[fore], a, g0, on, 0.03); shiftTo(p.hands[aft], b, g1, on, 0.03); }
    this.watch(cue, p, _c.set(side * 0.7, 0.4, own > 0.5 ? 1.8 : -1.8), 0.4, 0);
  }

  /** When each part of a wing change happens, in shares of the time there is for it. */
  private wingAt(cue: Cue, n: number): number { return 0.12 + WING_PLAN[n].at * (cue.dropFrom - 0.40); }
  /** Which of two places the wings are between at this moment, and how far. */
  private wingStep(cue: Cue): [number, number] {
    let n = 0;
    while (n < WING_PLAN.length - 2 && cue.t >= this.wingAt(cue, n + 1)) n++;
    const from = this.wingAt(cue, n);
    return [n, Math.max(0, Math.min(1, (cue.t - from) / (this.wingAt(cue, n + 1) - from)))];
  }
  /** One off, away into the garage and down on the floor; the other up off the floor and on. */
  private frontWings(cue: Cue): void {
    const [old, fresh] = this.wings, o = cue.outward;
    old.shown = fresh.shown = cue.noseChange && cue.t >= 0;
    if (!old.shown) return;
    const [n, k] = this.wingStep(cue), e = ease(k), a = WING_PLAN[n], b = WING_PLAN[n + 1];
    onCar(_a, 0, 0, 0);
    const put = (p: Prop, x: number, y: number, z: number, home: number): void => {
      p.at.set(o * x, y, z).lerp(_a, home); _e.set(_on.pitch * home, 0, 0); p.turn.setFromEuler(_e);
    };
    const x = mix(a.x, b.x, e), y = mix(a.y, b.y, e), z = mix(a.z, b.z, e), home = mix(a.home, b.home, e);
    if (n < WING_DOWN) put(old, x, y, z, home); else put(old, WING_PLAN[WING_DOWN].x, 0, WING_PLAN[WING_DOWN].z, 0);
    if (n >= WING_UP) put(fresh, x, y, z, home); else put(fresh, WING_PLAN[WING_UP].x, 0, WING_PLAN[WING_UP].z, 0);
  }

  /** The two on the front wing when there is a new one to fit: a man at each end of it, there and back. */
  private changeWing(cue: Cue, p: Person, i: number, side: number, which: number): void {
    const o = cue.outward, d = this.drivers[which], own = hash(i), yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const [n, k] = this.wingStep(cue), last = WING_PLAN.length - 1;
    const at = (into: Stance, m: number): Stance => {
      const w = WING_PLAN[m];
      if (m <= 1 || m >= last - 1) return kneel(into, side * 0.98, 3.58, Math.PI - side * 0.12, side > 0 ? LEFT : RIGHT, { lean: 0.42 + 0.30 * during(cue.t, 0.1, 0.7) });
      const low = w.y < 0.1 && !(cue.wingGone && m === WING_DOWN) ? 1 : 0;
      // At the car they stand ahead of the end of it: the one with the wheel is right behind them.
      return stand(into, o * w.x + side * 1.24, w.z + 2.70 + 0.27 * w.home, yaw, { drop: mix(0.10, 0.44, low), lean: mix(0.42, 1.14, low), wide: 0.08, stagger: 0.22, lead: side > 0 ? LEFT : RIGHT });
    };
    walk(p.stance, at(this.s0, n), at(this.s1, n + 1), k);
    const end = this.wingAt(cue, last), away = (cue.t - end) / 1.0;
    if (away > 0) walk(p.stance, at(this.s0, last), stand(this.s1, side * 1.62, 3.95 + own * 0.1, yaw, { drop: 0.04, lean: 0.14, stagger: 0.10 }), away);
    this.leave(cue, p, i, side, 3.9, 0.1 + own * 0.25);

    // Hands under the ends of whichever wing they have, or on the tool and the endplate.
    const { t } = cue, T = (m: number): number => this.wingAt(cue, m);
    const w = this.wings[t < (T(WING_DOWN) + T(WING_UP)) / 2 ? 0 : 1], tool: Side = side > 0 ? LEFT : RIGHT, flat = (1 - tool) as Side;
    const [g0, g1] = this.held[i], [f0, f1] = this.free[i];
    const work = Math.max(during(t, 0.15, 0.45) * (1 - during(t, T(1) - 0.25, T(1))), during(t, T(last - 1) + 0.1, T(last - 1) + 0.4) * (1 - during(t, end - 0.1, end + 0.2)));
    // The tool goes on the belt while both hands are wanted for the wing.
    const belt = during(t, T(1), T(1) + 0.32) * (1 - during(t, T(9) + 0.32, T(9) + 0.64));
    const hold = (cue.wingGone ? 0 : 1) * during(t, T(1) + 0.32, T(2)) * (1 - during(t, T(WING_DOWN), T(WING_DOWN) + 0.3)) + during(t, T(WING_UP) - 0.32, T(WING_UP) + 0.04) * (1 - during(t, T(9), T(9) + 0.32));
    besideChest(p.stance, p.size, (tool === LEFT ? 1 : -1) * 0.24, -0.56, 0.06, _b);
    besideChest(p.stance, p.size, side * 0.10, -0.30, 0.62, _c).lerp(_b, belt);
    d.at.copy(_c).lerp(onCar(_a, side * 0.74, 0.215, 2.66), work); d.shown = true;
    _e.set(mix(mix(0.25, 1.35, belt), 0.62, work), p.stance.yaw + side * 0.30 * (1 - belt), Math.sin(t * 24) * 0.05 * work); d.turn.setFromEuler(_e);
    // Under the foot of the endplate, one hand ahead of the other.
    const under = (g: Grip, z: number): Grip => onBar(g, _a.set(side * 0.985, 0.045, z).applyQuaternion(w.turn).add(w.at), _n.set(0, 0, z > 2.7 ? 1 : -1));
    const ahead: Side = side > 0 ? RIGHT : LEFT;
    under(g0, tool === ahead ? 2.90 : 2.58); under(g1, flat === ahead ? 2.90 : 2.58);
    shiftTo(p.hands[tool], this.barOn(f0, d, DRIVER_GRIP.at, DRIVER_GRIP.thumb), g0, hold, 0.03);
    if (t < T(3) || t > T(8)) onFlat(f1, onCar(_a, side * 0.996, 0.347, 2.74), _n.set(0, 1, 0), _f.set(-side * 0.3, 0, -1), 0.45);
    else idleGrip(f1, p.stance, p.size, flat, 'ready');
    if (t < 0.45) shiftTo(p.hands[flat], idleGrip(this.rest[i][0], p.stance, p.size, flat, 'knee'), f1, during(t, 0.10, 0.40), 0.03);
    else if (t > end) shiftTo(p.hands[flat], f1, idleGrip(this.rest[i][0], p.stance, p.size, flat, 'hang'), during(t, end, end + 0.3), 0.04);
    else if (cue.wingGone && t < T(3)) {
      // Nothing to lift off: the hand leaves the nose and goes with them.
      onFlat(g1, onCar(_a, side * 0.996, 0.347, 2.74), _n.set(0, 1, 0), _f.set(-side * 0.3, 0, -1), 0.45);
      shiftTo(p.hands[flat], g1, idleGrip(f1, p.stance, p.size, flat, 'ready'), during(t, T(1), T(1) + 0.32), 0.03);
    } else shiftTo(p.hands[flat], f1, g1, hold, 0.03);
    _c.copy(this.wings[0].at).lerp(this.wings[1].at, during(t, T(WING_DOWN) + 0.1, T(WING_UP) - 0.1));
    this.watch(cue, p, _c.add(_f.set(0, 0.2, 2.7)), 0.5, 0);
  }

  private wing(cue: Cue, p: Person, i: number, side: number, which: number): void {
    if (cue.noseChange && cue.t >= 0) { this.changeWing(cue, p, i, side, which); return; }
    const { t } = cue, own = hash(i), yaw = Math.PI - side * 0.12;
    const d = this.drivers[which];
    // In, a quarter turn of the flap, out again and out of the way.
    const from = 0.10 + own * 0.10, end = cue.noseChange ? cue.dropFrom - 0.25 : 0.90 + own * 0.20;
    const on = during(t, from, from + 0.28), off = during(t, end, end + 0.30);
    const st0 = kneel(this.s0, side * 0.98, 3.58 + own * 0.04, yaw, side > 0 ? LEFT : RIGHT, { lean: 0.42 });
    shift(st0, 0, -0.09 * on * (1 - off), 0, 0.34 * on * (1 - off));
    // The one on the garage side leaves room for the front jack coming out past them.
    const near = side * cue.outward > 0;
    const aside = stand(this.s1, side * (near ? 1.55 : 1.62), near ? 3.52 : 3.95 + own * 0.1, yaw - side * 0.45, { drop: 0.04, lean: 0.14, stagger: 0.10 });
    walk(p.stance, st0, aside, (t - end - 0.10) / 1.0);
    this.leave(cue, p, i, side, near ? 3.5 : 3.9, 0.1 + own * 0.25, end + 1.1);
    // The driver in the hand nearest the nose, the other on the endplate.
    const tool: Side = side > 0 ? LEFT : RIGHT, flat = (1 - tool) as Side, [g0, g1] = this.held[i], [f0, f1] = this.free[i];
    const work = on * (1 - off), turn = Math.sin(Math.max(0, t - from - 0.3) * 24) * 0.05 * work;
    onCar(_a, side * 0.74, 0.215, 2.66);
    besideChest(p.stance, p.size, side * 0.10, -0.30, 0.62, _b);
    d.at.lerpVectors(_b, _a, work); d.shown = true;
    _e.set(mix(0.25, 0.62, work), p.stance.yaw + side * 0.30, turn); d.turn.setFromEuler(_e);
    this.barOn(g0, d, DRIVER_GRIP.at, DRIVER_GRIP.thumb);
    onFlat(g1, onCar(_a, side * 0.996, 0.347, 2.74), _n.set(0, 1, 0), _f.set(-side * 0.3, 0, -1), 0.45);
    shiftTo(p.hands[tool], g0, g0, 0);
    if (off > 0) shiftTo(p.hands[flat], g1, idleGrip(f0, p.stance, p.size, flat, 'hang'), off, 0.04);
    else shiftTo(p.hands[flat], idleGrip(f1, p.stance, p.size, flat, 'knee'), g1, on, 0.03);
    this.watch(cue, p, _c.set(side * 0.74, 0.2, 2.7), 0.5, 0);
  }

  private spotter(cue: Cue, p: Person, i: number): void {
    const { t, outward: o } = cue;
    // Out of the way of a wing that is on its way to the garage, and not in the pillar.
    const st = stand(p.stance, o * (cue.noseChange ? 3.30 : 2.50), cue.noseChange ? -0.35 : 3.15, o > 0 ? -2.3 : 2.3, { lean: 0.04, stagger: 0.14, lead: LEFT });
    // Both hands on the unit, head up; a thumb goes down on it when the car may leave.
    const press = during(t, cue.dropTo - 0.10, cue.dropTo + 0.02) * (1 - during(t, cue.dropTo + 0.25, cue.dropTo + 0.6)), c = this.control, [r, l] = this.held[i];
    besideChest(st, p.size, 0, -0.25 - 0.02 * press, 0.33, c.at); _e.set(0.30, st.yaw + st.twist * 0.6, 0); c.turn.setFromEuler(_e); c.shown = true;
    for (const s of [RIGHT, LEFT] as const) this.barOn(s === LEFT ? l : r, c, _b.set(s === LEFT ? CONTROL_HOLD_M : -CONTROL_HOLD_M, 0, 0), _c.set(s === LEFT ? -0.25 : 0.25, 0.35, 1).normalize());
    shiftTo(p.hands[RIGHT], r, r, 0); shiftTo(p.hands[LEFT], l, l, 0);
    // Up the lane until the car is in, then over the car, then up the lane again for the next one.
    _c.set(-o * 3, 1.0, -14).lerp(_b.set(0, 0.6, 0), during(t, 0, 0.4) * (1 - during(t, cue.dropFrom - 0.9, cue.dropFrom - 0.4)));
    this.watch(cue, p, _c, 0.0, 0);
  }

  /** Standing by at the mouth of the garage with an extinguisher hanging from one hand. */
  private fire(cue: Cue, p: Person, i: number, which: number): void {
    const o = cue.outward, x = o * (which ? 3.70 : 2.62), z = which ? -2.75 : -3.62, st = stand(p.stance, x, z, o * (which ? -1.15 : -0.62), { lean: 0.05, wide: 0.05, stagger: 0.12, lead: which as Side });
    const arm: Side = which ? RIGHT : LEFT, other = (1 - arm) as Side, b = this.bottles[which], f = _f.set(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    besideChest(st, p.size, (arm === LEFT ? 1 : -1) * 0.27, -0.585, 0.10, b.at); _e.set(0, st.yaw, 0); b.turn.setFromEuler(_e); b.shown = true;
    const g = onBar(this.held[i][0], b.at, f); shiftTo(p.hands[arm], g, g, 0);
    const rest = idleGrip(this.free[i][0], st, p.size, other, 'hang'); shiftTo(p.hands[other], rest, rest, 0);
    this.watch(cue, p, _c.set(0, 0.6, -1.0), 0.4, 0);
  }

  // --- After it has gone -----------------------------------------------------------------------------

  /**
   * How long somebody has been free to go. Usually that is since the car went,
   * but when it has to turn out across where they stand, since their own job was done.
   */
  private freeS(cue: Cue, side: number, z: number, done: number): number {
    return cue.sharp && side * cue.outward < 0 && z > 0 ? Math.max(cue.gone, cue.t - Math.min(done, cue.dropTo)) : cue.gone;
  }

  /** Up off the knees and a pace back from the car. */
  private leave(cue: Cue, p: Person, i: number, side: number, z: number, wait: number, done = Infinity): void {
    const free = this.freeS(cue, side, z, done);
    if (free <= 0) return;
    const own = hash(i + 60);
    copy(_from, p.stance);
    if (free > cue.gone) {
      // Out to the side first, then back past its tail, outside the ones at the rear wheel.
      // Each in a line of their own, the ones from furthest forward furthest out, so that nobody has to wait for anybody.
      const face = side > 0 ? -0.6 : 0.6, x = side * (2.50 + Math.max(0, z - 1.4) ** 2 * 0.115);
      walk(p.stance, _from, stand(this.s3, x, _from.z - 0.15, face, { lean: 0.10, stagger: 0.16 }), free / 0.62);
      copy(_from, p.stance);
      walk(p.stance, _from, stand(this.s3, x, 0.4 - (3.9 - z) * 0.62, face, { lean: 0.10, stagger: 0.16 }), (free - 0.40) / 1.2);
      return;
    }
    stand(this.s3, side * (Math.max(1.72, Math.abs(p.stance.x) + 0.06)), z + (own - 0.5) * 0.16,
      side > 0 ? -0.75 - own * 0.5 : 0.75 + own * 0.5, { lean: 0.03 + own * 0.05, stagger: 0.08 + own * 0.10, lead: own > 0.5 ? LEFT : RIGHT });
    walk(p.stance, _from, this.s3, (cue.gone - wait) / (0.95 + own * 0.35));
  }

  /** Boots stay on the ground while everybody comes across from the marks to where the car stopped. */
  private shuffle(cue: Cue, st: Stance, first: Side): void {
    if (cue.settle >= 1 || cue.settle <= 0) return;
    copy(_from, st);
    for (let s = 0; s < 2; s++) { _from.fx[s] += cue.offX; _from.fz[s] += cue.offZ; }
    _from.x += cue.offX; _from.z += cue.offZ;
    copy(_to, st);
    walk(_step, _from, _to, cue.settle, 0, first);
    const left = 1 - ease(cue.settle);
    for (let s = 0; s < 2; s++) {
      st.fx[s] = _step.fx[s] - cue.offX * left; st.fz[s] = _step.fz[s] - cue.offZ * left;
      st.fy[s] = _step.fy[s]; st.heel[s] = _step.heel[s];
      // Two metres in half a second is a run: a boot that would be left a leg's length behind is already in the air.
      const dx = st.fx[s] - _to.fx[s], dz = st.fz[s] - _to.fz[s], far = Math.hypot(dx, dz), over = far - 0.34;
      if (over > 0) {
        st.fx[s] -= dx / far * over; st.fz[s] -= dz / far * over;
        st.fy[s] += Math.min(0.14, over * 0.35);
      }
    }
  }

  /** Hands off whatever they were on once they are free to go. */
  private letGo(p: Person, i: number, free: number): void {
    if (free <= 0) return;
    const k = during(free, 0.05, 0.50);
    for (const s of [RIGHT, LEFT] as const) {
      const h = p.hands[s], was = h.k >= 0.5 ? h.to : h.from;
      shiftTo(h, was, idleGrip(this.rest[i][s], p.stance, p.size, s, 'hang'), k);
    }
  }

  /** What they look at: the car coming, their own job, then the car going. */
  private watch(cue: Cue, p: Person, job: THREE.Vector3, up: number, from: number): void {
    const w = cue.wall * 0.5 + p.size.height * 50;
    _b.set(0, 0.7, 1.2 - Math.max(0, cue.toGo));
    p.look.copy(_b).lerp(job, cue.toGo > 0 ? 0 : during(cue.t, Math.max(0, from - 0.45), from));
    const light = during(cue.t, cue.dropFrom - 0.12, cue.dropTo + 0.1) * up;
    if (light > 0) p.look.lerp(_b.set(0, 1.0, 2.6), light);
    if (cue.gone > 0) p.look.lerp(_b.copy(cue.car).setY(0.7), during(cue.gone, 0.05, 0.55));
    p.look.x += drift(w, 3) * 0.10; p.look.y += drift(w, 5) * 0.06;
  }
}
const _from = makeStance(), _to = makeStance(), _step = makeStance();
