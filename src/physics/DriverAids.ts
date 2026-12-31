import { requiredDecelMs2, TRAFFIC_STANDOFF_M } from '../ai/TrafficAwareness';
import { clamp, clamp01 } from '../core/MathUtils';
import type { TrackSpline } from '../track/TrackSpline';
import { steerRackLimit, type VehicleControls, type VehiclePhysics } from './VehiclePhysics';

/**
 * The player's driving aids, applied at physics rate.
 *
 * WHY THIS EXISTS. A Formula 1 car has over a thousand horsepower and no
 * traction control, and the game handed exactly that to somebody holding two
 * arrow keys. Played through the real key path with the settings a new player
 * gets, a standing start with the throttle held and one touch of steering was a
 * 47-degree slide at 49 km/h, and the race was over before the first corner.
 *
 * The old "traction assist" could not save it. It ran once per rendered frame,
 * so at 60fps it was answering a question two physics steps old, and it was off.
 *
 * NONE OF THIS ADDS GRIP. An aid decides what the pedals and the wheel are
 * allowed to ask for; every newton still comes out of the same tyres through the
 * same friction circle the rival cars use. That is what keeps an aided lap
 * comparable with an unaided one, and it is why the ideal lap with aids on is a
 * little SLOWER than the ideal lap without.
 */
export type AidLevel = 0 | 1 | 2;

export interface DriverAids {
  /**
   * 0: the key or stick sets the steering angle.
   * 1: it sets how hard the front tyres work, up to their peak and not past it,
   *    and the wheels follow the direction of travel when nothing is asked —
   *    which is what the caster in a real steering rack does.
   * 2: the same, and it follows most of the road's own bend, so the keys place
   *    the car across the road rather than balancing it. See `followRoad`.
   */
  steering: AidLevel;
  /** Traction control. 1 lets the rears slip a little, 2 does not. */
  traction: AidLevel;
  /** Anti-lock brakes. */
  abs: boolean;
  /** Stability control: catches a slide that has already started. */
  stability: boolean;
  /**
   * 0: none. 1: a safety net that brakes only when the corner ahead can no
   * longer be made otherwise. 2: the car brakes for corners by itself.
   */
  braking: AidLevel;
  /**
   * The car makes the pit stop: over to the pit side for the entry, down the
   * lane, stopped on its marks and away again. The driver still makes the call
   * and picks the tyres.
   */
  pit: boolean;
  /** The car is held on the grid until the lights go out, whatever the driver does. */
  start: boolean;
  /** Share of an impact the player's car takes. 1 is what everybody else's takes. */
  damage: number;
}

export type AidPresetId = 'rookie' | 'racer' | 'pro';

export interface AidPreset { id: AidPresetId; label: string; note: string; aids: DriverAids }

export const AID_PRESETS: Record<AidPresetId, AidPreset> = {
  rookie: {
    id: 'rookie',
    label: 'Rookie',
    note: 'Traction control, anti-lock brakes and stability on. The steering follows '
      + 'the road and the keys place you on it, the car brakes for you if you leave it too late, it '
      + 'makes the pit stop for you once you call it, and a knock costs you less than half what it would.',
    aids: { steering: 2, traction: 2, abs: true, stability: true, braking: 1, pit: true, start: true, damage: 0.45 },
  },
  racer: {
    id: 'racer',
    label: 'Racer',
    note: 'Light traction control and anti-lock brakes. You pick every braking point, '
      + 'the car will slide if you ask too much of it, and pit stops are still made for you. '
      + 'Pull away before the lights go out and you have jumped the start.',
    aids: { steering: 1, traction: 1, abs: true, stability: false, braking: 0, pit: true, start: false, damage: 0.8 },
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    note: 'Nothing at all, as in the real sport. Best with a wheel or an analogue pad.',
    aids: { steering: 0, traction: 0, abs: false, stability: false, braking: 0, pit: false, start: false, damage: 1 },
  },
};

export const AID_PRESET_IDS: AidPresetId[] = ['rookie', 'racer', 'pro'];
export const DEFAULT_AID_PRESET: AidPresetId = 'rookie';
export const NO_AIDS: DriverAids = AID_PRESETS.pro.aids;

export function aidPreset(id: unknown): AidPreset {
  return AID_PRESETS[id as AidPresetId] ?? AID_PRESETS[DEFAULT_AID_PRESET];
}

/** What a player has changed one at a time, on top of the preset they started from. */
export type AidOverrides = Partial<DriverAids>;

/** The aids the car actually runs. */
export function resolveAids(id: unknown, own: AidOverrides | null | undefined): DriverAids {
  return { ...aidPreset(id).aids, ...own };
}

/** Whatever is on disk, reduced to values the car can use and that differ from the preset. */
export function normaliseAidOverrides(id: unknown, raw: unknown): AidOverrides {
  const preset = aidPreset(id).aids;
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, base] of Object.entries(preset)) {
    const v = from[key];
    if (key === 'damage' || v === undefined || typeof v !== typeof base || v === base) continue;
    if (typeof v === 'number' && ![0, 1, 2].includes(v)) continue;
    out[key] = v;
  }
  return out as AidOverrides;
}

/**
 * Slip angle the magic formula peaks at: `sin(C atan(B a))` with C = 1.42 is
 * largest where `C atan(B a) = pi/2`. See `VehiclePhysics.magicFormula`.
 */
const PEAK_SLIP_NUMERATOR = Math.tan(Math.PI / 2 / 1.42);
const FORMULA_C = 1.42;

/** Below this the slip-angle picture is meaningless and the wheel is a wheel. */
const LOW_SPEED_MS = 4;
const FULL_SPEED_MS = 11;
/** Below this the car is as good as standing, and turning the wheel does nothing. */
const CRAWL_MS = 0.5;

/** Metres ahead the braking aid looks. Longer than any stop on the calendar. */
const BRAKE_SCAN_M = 330;

/**
 * Shapes one physics step of the player's controls in place.
 *
 * `c` must be the engine's per-step COPY, never the input layer's own block —
 * see the note in `RaceEngine.step`.
 */
export function applyDriverAids(
  aids: DriverAids, car: VehiclePhysics, c: VehicleControls,
  track: TrackSpline | null, s: number, state: AidState, dt: number,
  road: RoadHold | null = null,
  /** The car in front that this one would drive into, if there is one. */
  inWay: { gapM: number; speedMs: number } | null = null,
): void {
  const v = car.speedMs;
  const vx = car.forwardSpeedMs;
  state.brakeIntervention = 0;

  // --- Steering ------------------------------------------------------------
  // Cleared only by whoever set it. With the steering aid off this function has
  // no business with the slip command, and a stand-in driver may own it.
  if (aids.steering > 0 || state.heldSlip) {
    car.slipSteerRad = 0;
    car.slipSteerBlend = 0;
    state.heldSlip = false;
  }
  // Into the pits and back out is the pit aid's, whoever is steering otherwise.
  const led = road !== null && road.lane !== null && aids.pit;
  const follow = aids.steering === 2 || led;
  if (led || (road?.walled && follow)) c.steer *= road!.walled ? 0.12 : 0.25;
  if ((aids.steering > 0 || led) && vx > LOW_SPEED_MS && !car.inReverse) {
    // The hands. A key is on or off; an arm is not, and at 280 km/h the same
    // movement is worth five times the force it is at 60. So the demand winds on
    // at a rate that falls with speed and comes off faster than it went on —
    // easing off is never what gets anybody into trouble.
    const want = clamp(c.steer, -1, 1);
    const gentle = aids.steering === 2 ? 1 : 1.7;
    const windOn = gentle * (1.5 + 3.2 * clamp01(1 - (v - 15) / 65));
    const unwinding = Math.abs(want) < Math.abs(state.steer) || want * state.steer < 0;
    const step = (unwinding ? Math.max(windOn * 2, 6) : windOn) * dt;
    state.steer += clamp(want - state.steer, -step, step);
    const demand = state.steer;
    const peak = PEAK_SLIP_NUMERATOR / car.spec.corneringStiffnessFront;

    // Share of the front axle's peak the driver may call on. Under brakes some
    // of the budget has to be left for stopping, or holding both keys would
    // spend everything on turning and nothing on slowing down.
    const share = (aids.steering === 2 ? 0.94 : 0.985) * (1 - 0.30 * clamp01(c.brake));

    // Progressive: half a stick asks for less than half the force, and a brief
    // tap of a key is a nudge rather than a lane change.
    const mag = Math.abs(demand);
    const shaped = aids.steering === 2 ? mag * (0.45 + 0.55 * mag) : mag * (0.75 + 0.25 * mag);
    // Force is what the driver is asking for; invert the tyre curve for the
    // slip angle that makes it, so the response is linear in cornering force.
    let force = Math.min(shaped * share, 0.995) * (demand < 0 ? -1 : 1);
    if (follow && road) {
      const asked = turnAsked(car, road, s, demand);
      force = followRoad(car, road, s, asked, share, force);
      // It cannot turn as tightly as the road does, and more power only takes it wider.
      // Not when slow: there it is a car against a wall, and power is what gets it away.
      if (!led) c.throttle *= 1 - 0.8 * clamp01((Math.abs(asked) - 1) / 0.35) * clamp01((car.speedMs - 8) / 6);
    }
    if (aids.stability) force = catchSlide(car, force);
    const alpha = Math.min(slipForForce(Math.abs(force), car.spec.corneringStiffnessFront), peak);
    // Positive steer is RIGHT, and a right turn needs positive front slip.
    car.slipSteerRad = Math.sign(force) * alpha;
    car.slipSteerBlend = clamp01((vx - LOW_SPEED_MS) / (FULL_SPEED_MS - LOW_SPEED_MS));
    state.heldSlip = true;
  }

  if (car.slipSteerBlend === 0) state.steer = clamp(c.steer, -1, 1);
  // Slow, the slip command fades and what is left is the wheel itself. Somebody
  // who has let go of it still expects to be taken round the hairpin.
  if (aids.steering === 2 && road && !led && !car.inReverse && vx > CRAWL_MS && car.slipSteerBlend < 1) {
    c.steer = turnWheel(car, road, s, clamp(c.steer, -1, 1));
  }

  // --- Braking aid ---------------------------------------------------------
  const onRoad = car.surface === 'track' || car.surface === 'curb' || car.surface === 'pitlane';
  const forCar = aids.braking > 0 && track && inWay !== null && !car.inReverse && v > 3
    ? trafficNeed(car, track, inWay) : 0;
  if (aids.braking > 0 && track && onRoad && !car.inReverse && (v > 12 || forCar > 0)) {
    const need = Math.max(forCar, v > 12 ? brakingNeed(car, track, s, aids.braking === 2 ? 0.86 : 0.97) : 0);
    // Slew the pedal: an aid that stamps reads as a fault.
    state.brake += clamp(need - state.brake, -6 * dt, 7 * dt);
    if (state.brake > 0.04 && state.brake > c.brake) {
      state.brakeIntervention = state.brake;
      c.brake = state.brake;
      c.throttle = 0;
    }
  } else {
    state.brake = 0;
  }

  if (led && !road!.walled && v > road!.capMs) {
    c.throttle = 0;
    c.brake = Math.max(c.brake, clamp((v - road!.capMs) * 0.14, 0, 0.8));
  }

  // --- Anti-lock -----------------------------------------------------------
  // In reverse the brake is what drives the car, and at a standstill the limit is
  // a sixth of the pedal: it could not back out of anything.
  if (aids.abs && c.brake > 0 && !(c.reverse && vx < 1.2)) c.brake = Math.min(c.brake, car.brakeLimitFraction * 0.97);

  // --- Traction control ----------------------------------------------------
  if ((aids.traction > 0 || led) && c.throttle > 0 && !car.inReverse) {
    c.throttle = Math.min(c.throttle, car.tractionLimitFraction * (aids.traction === 2 || led ? 0.95 : 1.12));
  }

  // --- Stability -----------------------------------------------------------
  car.stabilityAid = 0;
  if ((aids.stability || led) && vx > 3) {
    const slide = Math.abs(Math.atan2(car.localVelY, Math.max(vx, 1)));
    const urgency = clamp01((slide - 0.055) / 0.16);
    car.stabilityAid = urgency;
    // Lift, but never close the throttle completely: a rear axle with no drive
    // on it is unloaded, and a sharp lift is what starts half of all spins.
    if (urgency > 0) c.throttle *= 1 - 0.75 * urgency;
  }
}

/** Where the car is on the road, for the steering aid. */
export interface RoadHold {
  track: TrackSpline;
  /** Metres left of the centreline. */
  lateral: number;
  /** Lateral the car is held at when nothing is asked, or null for wherever it is. */
  lane: number | null;
  /** Metres across for each metre along, where that lane moves over. */
  laneSlope: number;
  /** A lane with a wall down it, where the keys only nudge. */
  walled: boolean;
  /** Fastest the road ahead can be taken on that lane, m/s. Only read while led. */
  capMs: number;
  /** Leave the edges alone: the driver is heading for the pits. */
  free: boolean;
}

/** Share of the road's bend the aid steers by itself. The rest is the driver's. */
const FOLLOW = 0.8;
/** Sideways speed across the road at full lock, m/s. */
const ACROSS_MS = 8.5;
/** How briskly the heading is brought to what was asked, 1/s. */
const HEADING_GAIN = 2.6;

/**
 * Steering help for two arrow keys.
 *
 * WHY. A key is on or off, and with nothing but force behind it every tap leaves
 * the car pointing somewhere new until it is tapped back. Driven through the
 * real key path by somebody with slow reactions (`scripts/play.mjs --driver
 * clumsy`), the car left the road 45 times in one lap of Silverstone, eight of
 * them on the first straight.
 *
 * So the demand is read as a direction across the road instead. Let go, and the
 * car lines up with the road. It is still the tyres that turn it: too fast for
 * the corner and it runs wide, exactly as it did.
 *
 * Returns the share of the front axle's peak to use, positive to the right.
 */
function followRoad(
  car: VehiclePhysics, road: RoadHold, s: number, asked: number, share: number, raw: number,
): number {
  const trust = trustIn(car, road, s);
  // Half round or more, this is a recovery and the wheel is the driver's.
  return trust === 0 ? raw : raw + (clamp(asked, -share, share) - raw) * trust;
}

/** What following the road takes, as a share of the grip there is. Over 1 the car runs wide. */
function turnAsked(car: VehiclePhysics, road: RoadHold, s: number, demand: number): number {
  const v = Math.max(car.speedMs, 6);
  const grip = USABLE_GRIP * car.spec.baseMu * car.tyreGripNow
    * car.surfaceGripNow * (9.81 + car.spec.clBase * v * v / car.totalMassKg);
  return turnWanted(car, road, s, demand, v) / Math.max(grip, 1);
}

/** Share of the front axle given back for each radian the rear is past its best. */
const CATCH_GAIN = 9;

/**
 * Steering into a slide.
 *
 * With the back stepping out, a front axle kept at its best goes on turning the
 * car, and it went round backwards with the help switched on and nobody near it.
 */
function catchSlide(car: VehiclePhysics, force: number): number {
  const rear = car.rearSlipRad;
  const past = Math.abs(rear) - 0.85 * PEAK_SLIP_NUMERATOR / car.spec.corneringStiffnessRear;
  if (past <= 0) return force;
  return clamp(force - Math.sign(rear) * past * CATCH_GAIN, -0.94, 0.94);
}

/** The same help as a wheel angle, for speeds where the tyres hardly slip. */
function turnWheel(car: VehiclePhysics, road: RoadHold, s: number, raw: number): number {
  const v = Math.max(car.speedMs, 6);
  const bend = turnWanted(car, road, s, raw, v) / (v * v);
  const lock = car.spec.maxSteerRad * steerRackLimit(car.speedMs);
  const help = clamp(Math.atan(bend * car.spec.wheelbaseM) / lock, -1, 1);
  // Whoever is turning the wheel gets the wheel: this is where cars are manoeuvred.
  return raw + (help - raw) * trustIn(car, road, s) * (1 - Math.abs(raw));
}

/** How far the nose is off the line of the road, radians, positive to the left. */
function offRoad(car: VehiclePhysics, road: RoadHold, s: number): number {
  const off = car.heading - road.track.headingAt(s + Math.max(car.speedMs, 6) * 0.12);
  return Math.atan2(Math.sin(off), Math.cos(off));
}

function trustIn(car: VehiclePhysics, road: RoadHold, s: number): number {
  return 1 - clamp01((Math.abs(offRoad(car, road, s)) - 0.7) / 0.5);
}

/** Sideways acceleration that takes the car where it was asked to go, positive to the right. */
function turnWanted(car: VehiclePhysics, road: RoadHold, s: number, demand: number, v: number): number {
  const { track, lateral } = road;
  // Direction of travel, not of the nose: in a slide they differ. Positive is left in both.
  const travel = offRoad(car, road, s) + Math.atan2(car.localVelY, Math.max(car.forwardSpeedMs, 1));

  let across = -demand * ACROSS_MS;
  if (road.lane !== null) across += clamp((road.lane - lateral) * 1.2, -4, 4) + road.laneSlope * v;
  else if (!road.free) {
    // Never aimed off the road. A second ahead, and the kerbs are fair game.
    const room = track.halfWidthAt(s + v * 0.5) - 0.9;
    across = clamp(across, Math.min(6, -room - lateral), Math.max(-6, room - lateral));
  }
  const want = Math.atan2(across, v);
  let bend = track.curvature[track.indexAt(s + v * 0.22)];
  // Off to one side of the road the bend is a different size: ten metres inside a
  // twenty-metre corner it is a ten-metre one.
  if (road.lane === null) bend *= FOLLOW;
  else bend /= Math.max(1 + bend * lateral, 0.3);
  return v * v * bend + v * HEADING_GAIN * (travel - want);
}

/**
 * Inverts the magic formula: the slip angle that makes `share` of an axle's peak
 * lateral force. Clamped just short of the peak, so it can never ask for the
 * falling side of the curve.
 */
export function slipForForce(share: number, stiffness: number): number {
  const f = clamp(share, -0.995, 0.995);
  return Math.tan(Math.asin(f) / FORMULA_C) / stiffness;
}

/** What an aid carries between steps, and what the HUD may read back. */
export interface AidState {
  /** Steering demand after the hands' own rate limit. */
  steer: number;
  brake: number;
  /** The slip command on the car is this function's own. */
  heldSlip: boolean;
  /** Pedal the aid is applying over the driver's own, 0 when it is not. */
  brakeIntervention: number;
}

export function createAidState(): AidState { return { steer: 0, brake: 0, heldSlip: false, brakeIntervention: 0 }; }

/**
 * Pedal needed NOW for every corner in view to be makeable, 0 when none is.
 *
 * Asked of this car, on these tyres, on this road: `corneringSpeedForCar` and
 * `brakingDecelForCar` are the same two functions the coloured racing line is
 * drawn from, so what the line shows and what the aid does cannot disagree.
 */
function brakingNeed(car: VehiclePhysics, track: TrackSpline, s: number, commitment: number): number {
  const v = car.speedMs;
  const cap = CAP;
  cap.mu = USABLE_GRIP * car.spec.baseMu * car.tyreGripNow * car.surfaceGripNow;
  cap.cl = car.spec.clBase * car.dirtyAirDownforceMult;
  cap.cd = car.spec.cdBase;
  cap.massKg = car.totalMassKg;
  cap.maxBrakeForceN = car.spec.maxBrakeForceN;
  cap.maxSpeedMs = track.solverParams.maxSpeedMs;

  let worst = 0;
  const step = 6;
  // Distance covered while the pedal comes up, so the stop is not planned from
  // a point the car will already have passed.
  const lead = v * 0.12;
  const available = track.brakingDecelForCar(v, cap) * 0.92;
  // Some stops are made in a bend, and tyres that are turning have less left to stop
  // with. `straight` is how much, taken over the road between here and the corner.
  const scan = Math.min(BRAKE_SCAN_M, ((v * v) / (2 * available) + lead) * 1.4 + 30);
  let straight = 0, points = 0;
  for (let d = 0; d <= scan; d += step) {
    const vc = track.corneringSpeedForCar(track.indexAt(s + d), cap);
    const vt = vc * commitment;
    const u = Math.min((v * v) / (vc * vc), 1);
    if (!(vt < v)) { straight += Math.sqrt(1 - u * u); points++; continue; }
    const decel = (v * v - vt * vt) / (2 * Math.max(d - lead, 3));
    // Fraction of the stop this car has. Planned at the mean speed of the stop,
    // because downforce — and with it the braking — falls away on the way down.
    const have = track.brakingDecelForCar((v + vt) * 0.5, cap) * 0.92
      * (points > 0 ? Math.max(straight / points, 0.4) : 1);
    const need = decel / Math.max(have, 1);
    if (need > worst) worst = need;
  }
  // Nothing at all until the stop is nearly at the limit; that is what makes it
  // a net under the driver instead of a hand on the pedal.
  return worst < 0.88 ? 0 : clamp01((worst - 0.80) / 0.18);
}

/**
 * Pedal needed now not to run into the car in front, 0 when there is no need.
 *
 * The same sum as a corner, with their speed and the gap in place of the apex's.
 */
function trafficNeed(car: VehiclePhysics, track: TrackSpline, them: { gapM: number; speedMs: number }): number {
  const v = car.speedMs;
  const room = them.gapM - (v - them.speedMs) * 0.2;
  const decel = requiredDecelMs2(v, room, them.speedMs, TRAFFIC_STANDOFF_M);
  if (decel === 0) return 0;
  CAP.mu = USABLE_GRIP * car.spec.baseMu * car.tyreGripNow * car.surfaceGripNow;
  CAP.cl = car.spec.clBase * car.dirtyAirDownforceMult;
  CAP.cd = car.spec.cdBase;
  CAP.massKg = car.totalMassKg;
  CAP.maxBrakeForceN = car.spec.maxBrakeForceN;
  const worst = decel / Math.max(track.brakingDecelForCar((v + them.speedMs) * 0.5, CAP) * 0.92, 1);
  return worst < 0.6 ? 0 : clamp01((worst - 0.5) / 0.4);
}

/**
 * Share of the two axles' combined grip a balanced corner can actually use.
 *
 * The car understeers on purpose, so the front gives up first and the rear never
 * reaches its peak. Measured on the skidpad by `scripts/diagAids.ts`: 0.86-0.90
 * of mu*(weight + downforce) from 60 to 300 km/h.
 */
export const USABLE_GRIP = 0.87;

const CAP = { mu: 1, cl: 1, cd: 1, massKg: 1, maxBrakeForceN: 1, maxSpeedMs: 100 };
