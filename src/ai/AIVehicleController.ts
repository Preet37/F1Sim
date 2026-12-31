import { slipForForce, USABLE_GRIP } from '../physics/DriverAids';
import { clamp, clamp01, damp, lerp, loopDelta, Rng, wrapAngle, Vec2 } from '../core/MathUtils';
import type { CarCapability, TrackSpline } from '../track/TrackSpline';
import type { VehiclePhysics, VehicleControls, ErsMode } from '../physics/VehiclePhysics';
import { steerRackLimit } from '../physics/VehiclePhysics';
import {
  NEUTRAL_FLOOR_MS, UNLAP_PACE_MULT, neutralisedLimit, neutralisedPlan, queueHoldMs,
} from '../physics/NeutralisedLimiter';
import {
  PIT_ENTRY_DECEL_MS2, pitEntryDecelMs2, PIT_ENTRY_SCAN_M, PIT_ENTRY_SETTLE_M, PIT_ENTRY_TARGET_SHARE,
  PIT_LIMITER_ARM_M, brakeFor, pitEntryTargetMs, pitLimiterSetpointMs,
} from '../physics/PitLimiter';
import {
  BLOCKAGE_CLEARANCE_M, BLOCKAGE_CRAWL_MS, BLOCKAGE_SIDE_DEADBAND_M, CONTACT_GAP_M,
  PIT_DECEL_MS2, PIT_STANDOFF_M, RACING_ROOM_M, TRAFFIC_STANDOFF_M,
  HAZARD_CORRIDOR_M, isAlongside, requiredDecelMs2, safeFollowSpeedMs,
} from './TrafficAwareness';

import type { Driver } from '../data/teams';

/**
 * AI driver: a finite state machine over an explicit spatial picture of the cars
 * around it.
 *
 * The design principle is that the AI drives the *same car* through the *same
 * physics* as the player. It has no grip bonus, no rubber-banding, and no
 * scripted lap times. Everything it does is expressed as throttle, brake, steer,
 * DRS and ERS — the identical five inputs the player has. When an AI car is
 * quicker it is because its driver's skill parameters let it brake later and
 * carry more speed, and when it makes a mistake the mistake is real.
 *
 * States:
 *   LINE_FOLLOWER  clean air; track the solved racing line at the solved speed
 *   OVERTAKE       committed to a pass; offset off-line and use everything
 *   DEFEND         under attack; take the inside line before the braking zone
 *   FOLLOW         held up but no opportunity; sit in the tow and mind the tires
 *   AVOID          something has stopped on the road; go round it
 *   RECOVER        off-track or spun; rejoin safely
 *   PIT_APPROACH   entering the pit lane
 *   PIT_EXIT       leaving the pit lane, rejoining
 *
 * Steering uses pure pursuit toward a look-ahead point on the target path. The
 * look-ahead distance scales with speed, which is what makes the same controller
 * stable both through Monaco's hairpin and along Monza's back straight.
 */

export type AIState =
  | 'LINE_FOLLOWER'
  | 'OVERTAKE'
  | 'DEFEND'
  | 'FOLLOW'
  | 'AVOID'
  | 'RECOVER'
  | 'PIT_APPROACH'
  | 'PIT_EXIT';

/** How long a driver holds the lane the car was parked in, off the grid, seconds. */
const LAUNCH_HOLD_S = 4.5;
/** The most a driver gives away to open a gap to the car in front, m/s. */
const FOLLOW_OPEN_MS = 4;

/** What the AI knows about a neighbouring car. Filled in by the race sim. */
export interface Neighbour {
  /** Index into the race sim's car array. */
  index: number;
  /** Signed gap along the track in metres; positive means ahead. */
  gapM: number;
  /** Signed gap in seconds at current closing speed. */
  gapS: number;
  /** Lateral offset from the centreline, +left, metres. */
  lateral: number;
  /** Their speed, m/s. */
  speedMs: number;
  /** Closing rate, m/s. Positive means we are catching them. */
  closingMs: number;
  /** Broken, or crawling with nothing in front of it. */
  limping: boolean;
  /** On a slow lap while we are on a fast one: it will move over, so nothing is gained by diving past it in a corner. */
  easy: boolean;
  /** The side of the road it is going to for that: +1 left, -1 right, 0 not known. */
  aside: number;
  /** Told by race control to give its place back to us: the one car that may be passed under a flag. */
  cedes: boolean;
}

/** Spatial picture the race sim hands the AI each decision tick. */
export interface AIPerception {
  /**
   * Metres of pit-exit blend zone remaining. Above zero, the car must keep off
   * the racing line and let faster traffic through.
   */
  blendRemainingM: number;
  ahead: Neighbour | null;
  behind: Neighbour | null;
  /** Cars alongside, within a car length longitudinally. */
  alongsideLeft: Neighbour | null;
  alongsideRight: Neighbour | null;
  /**
   * The car in front that this one has to avoid HITTING, as opposed to the car
   * in front on the timing screen.
   *
   * Different from `ahead` in the two ways that decide whether a collision
   * happens. It is filtered to the corridor this car is actually driving down,
   * so a car being cleanly passed two metres across the road is not something to
   * brake for; and it is chosen by which car imposes the lowest safe speed
   * rather than by which is nearest, so a stopped car sixty metres away outranks
   * a fast one at twenty.
   *
   * `ahead` is deliberately left exactly as it was — the racing logic that reads
   * it (overtake range, follow distance, defending) is about position, and
   * position is a longitudinal idea.
   */
  hazard: Neighbour | null;
  /**
   * A car that has STOPPED on the road in front of this one, or null.
   *
   * The third picture, and the one that answers "is there something here I have
   * to drive round". Neither of the other two can:
   *
   *   `ahead` is the car in front on the timing screen, and the racing logic
   *   that reads it holds station on it. Holding station on a car that is not
   *   moving means stopping — and then the car behind holds station on US, and
   *   the whole field is parked. Measured at Monza and Monaco with one car
   *   pinned to the racing line: 0 of the field still moving four minutes later
   *   (`npm run probe:blockage`).
   *
   *   `hazard` is corridor-filtered, so it vanishes the instant this car has
   *   moved a couple of metres across the road — which is exactly when the
   *   avoidance is half done, and letting go of it there steers straight back
   *   into the obstacle.
   *
   * So this one has no corridor filter, carries the obstacle's own lateral
   * position (the number needed to choose a side), and is qualified by how long
   * the car has been standing rather than by how slowly it is going — a grid
   * full of stationary cars at the start is not twenty obstacles.
   */
  blockage: Neighbour | null;
  /**
   * Metres this car may move to its LEFT before its bodywork reaches another
   * car's. `Infinity` when the road on that side is clear.
   *
   * Measured to bodywork rather than to centres, so zero means touching, and it
   * accounts for cars that are not beside us yet but will be by the time the
   * move completes — see `lateralOverlap`.
   */
  roomLeftM: number;
  /** The same, to the right. */
  roomRightM: number;
  /** True when overtaking is forbidden here — any yellow, or a neutralisation. */
  localYellow: boolean;
  /**
   * 0 green, 1 single waved yellow, 2 double waved yellow.
   *
   * Single yellow: "reduce their speed and be prepared to change direction"
   * (2025 Art. 26.1a / 2026 Art. B1.8.4a). Double: "reduce your speed
   * significantly ... and be prepared to change direction or stop" (Art. 26.1b /
   * B1.8.4b). A driver who treats the two the same is not obeying either.
   */
  yellowLevel: 0 | 1 | 2;
  /** True when the car is being lapped and must yield. */
  blueFlag: boolean;
  /** Where to stop a car that has broken, metres left of the centreline. 0 for none. */
  pullOverLat: number;
  /** Safety car or VSC in force — hold position and respect the delta. */
  neutralised: boolean;
  /** Speed cap the neutralisation imposes, m/s. 0 when not applicable. */
  neutralisedTargetMs: number;
  /**
   * Fraction of the racing-line speed to run at under a neutralisation.
   *
   * The cap alone only bites on the straights, which is why a safety car built
   * from a cap alone produced a lap barely slower than a racing one at a circuit
   * whose corners were already under it. See `SC_PACE_SCALE`.
   */
  neutralisedScale: number;
  /** Multiplier a car over the queue gap limit may use to close it. */
  neutralisedCatchUpMult: number;
  /**
   * Maximum gap to the car ahead under a safety car, metres. 0 when free.
   * Ten car lengths — Art. 55.7 / B5.13.2b.
   */
  queueGapM: number;
  /**
   * Metres to whatever is in front of this car in the queue, or -1 for nothing.
   *
   * Not the same as `ahead.gapM`, and the difference is the whole of the
   * form-up defect. The queue forms up behind the SAFETY CAR (Art. 55.7 /
   * B5.13.2b), so for the leader the thing in front is the safety car and not
   * a racing car at all. With only `ahead` to read, the leader had no gap to
   * close, never closed one, and the nineteen cars behind it dutifully held
   * station on a leader that was itself hundreds of metres adrift.
   */
  queueAheadM: number;
  /**
   * Metres to the safety car ahead on the road, or -1 when it is not there.
   *
   * Separate from `queueAheadM` because it answers a different question: how
   * close this car may get before it would be driving past the safety car.
   */
  safetyCarAheadM: number;
  /** Speed of the safety car, m/s. */
  safetyCarSpeedMs: number;
  /** Speed of whatever `queueAheadM` measures to, m/s. */
  queueAheadSpeedMs: number;
  /**
   * This car has been waved past and must unlap itself past the lead-lap cars
   * and the safety car. Art. 55.14 / B5.13.4c.
   */
  mustUnlap: boolean;
  /**
   * Lead-lap car while others unlap: hold the racing line and let them by.
   * Art. 55.14 / B5.13.4c.
   */
  holdRacingLine: boolean;
  /**
   * The safety car has come in but this car has not yet crossed the Line, so
   * overtaking is still forbidden. Art. 55.8 / B5.13.2c.
   */
  holdUntilLine: boolean;
  /** True when the strategy wants this car in the pits this lap. */
  pitThisLap: boolean;
  /**
   * Metres still to run to this car's own pit box, or -1 when there is no box
   * to stop at — not in the lane, or already serviced this visit.
   *
   * A driver in the pit lane is not driving to the end of it, they are driving
   * to a painted rectangle with their own crew standing in front of it, and
   * they have to arrive at it stopped. Without this the AI simply held the
   * limiter the length of the lane and drove out the far end.
   */
  pitBoxAheadM: number;
  /** Where across the pit lane this car belongs: the fast lane, or over by its box. */
  pitLaneLat: number;
  /** On the road into or out of the pits: where across it to be, how much that moves for each metre, and how fast the way out can be driven. 0 anywhere else. */
  pitRoadLat: number;
  pitRoadSlope: number;
  /** How hard it bends a moment ahead, over and above the bend of the circuit, 1/m to the left. */
  pitRoadBend: number;
  /** That road is the one in. */
  pitArriving: boolean;
  pitExitCapMs: number;
  /** 0 dry .. 1 standing water, AT THIS CAR'S POSITION. */
  wetness: number;
  /**
   * How far off the dry line the grip has moved, 0..1.
   *
   * 0 says the racing line is the place to be, which is the answer on a dry
   * track and on a track that has dried. 1 says the rubbered groove has gone
   * slick under the water and there is meaningfully more grip beside it.
   *
   * It is a GRIP measurement, not a wetness threshold — `TrackSurface`
   * computes it by asking its own grip function the same question the driver is
   * asking — so the line the AI takes and the grip the physics gives it cannot
   * come apart. This is the field that makes twenty cars visibly abandon the
   * racing line when the rain arrives and drift back onto it as it dries.
   */
  lineAvoidance: number;
  /**
   * How hard this driver has to save fuel, 1 = not at all.
   *
   * From `FuelPlan.fuelPaceScale`, which is where the whole argument lives.
   * The short version: the tank is emptied per second and was filled per
   * kilometre, and the failure mode of getting that wrong is not a slow car —
   * `VehiclePhysics.step` makes no drive force at all on an empty tank, so the
   * car simply coasts to a halt on the racing surface with the throttle open.
   * Measured on `main`: sixteen of twenty cars retired that way in one
   * full-distance race.
   *
   * It is a lift-and-coast instruction, which is a real and extremely common
   * one, and this codebase already puts it on the team radio (`RaceEngineer`
   * files a `fuel` note when the margin goes negative). Nothing listened to it.
   */
  fuelPaceScale: number;
  /** On a lap out of or into the pits in practice or qualifying, that nobody is timing. */
  slowLap: boolean;
  /** Which side it leaves the line to for that, +1 left, -1 right, or 0 to choose. */
  giveSide: number;
}

export function createPerception(): AIPerception {
  return {
    blendRemainingM: 0,
    ahead: null, behind: null, alongsideLeft: null, alongsideRight: null,
    hazard: null, blockage: null, roomLeftM: Infinity, roomRightM: Infinity,
    localYellow: false, yellowLevel: 0, blueFlag: false, pullOverLat: 0, neutralised: false,
    neutralisedTargetMs: 0, neutralisedScale: 0, neutralisedCatchUpMult: 1,
    queueGapM: 0, queueAheadM: -1, safetyCarAheadM: -1, safetyCarSpeedMs: 0,
    queueAheadSpeedMs: 0, mustUnlap: false,
    holdRacingLine: false, holdUntilLine: false,
    pitThisLap: false, pitBoxAheadM: -1, pitLaneLat: 0, pitRoadLat: 0, pitArriving: false, pitRoadSlope: 0, pitRoadBend: 0, pitExitCapMs: Infinity, wetness: 0, lineAvoidance: 0,
    fuelPaceScale: 1, slowLap: false, giveSide: 0,
  };
}

/**
 * The fastest this car can get through the corner at `sAt`, from the lateral
 * force balance:
 *
 *     m v^2 / R = mu (m g + cl v^2)
 *  => v^2 = mu m g / (m/R - mu cl)
 *
 * When the denominator goes non-positive the corner is aero-limited — grip
 * grows with speed faster than the demand does — so it is flat out. That single
 * term is why an F1 car takes a 500m-radius kink without lifting.
 *
 * Uses the LIMITING axle's grip, not the average: the car lets go when the
 * first end runs out, not when the mean does.
 *
 * Module-level and exported because the PLAYER needs it too and has no AI to
 * ask. The neutralised limiter applied to the player's car has to be computed
 * against the same reference the nineteen cars around them are driving to, or
 * it is a different limit with the same name: measured at Monaco, a limit
 * derived from the raw racing-line speed instead let the player run 47% quicker
 * than the queue they were in, while every individual number in it looked
 * right.
 */
export function corneringSpeedLimitMs(
  track: TrackSpline, car: VehiclePhysics, sAt: number,
  /** How much of the grip to count on. In a fast corner this is worth far more than a share of the speed. */
  share = 1,
): number {
  // The worst curvature over the next stretch, so the limit is set by the
  // tightest part of the corner rather than by wherever the sample landed.
  // A short window only. Twenty-four metres is eight nodes, which flattens a
  // whole corner down to its single tightest point and holds the car at that
  // speed through the entry and the exit as well as the apex. The braking
  // scan already looks ahead properly, so this only needs to cover the
  // sampling grid.
  let k = 0;
  for (let d = 0; d <= 9; d += 3) {
    const a = Math.abs(track.lineCurvature[track.indexAt(sAt + d)]);
    if (a > k) k = a;
  }
  if (k < 1e-5) return Infinity;

  const radius = 1 / k;
  const m = car.totalMassKg;
  const grip = car.tyreGripNow;
  const mu = car.spec.baseMu * grip * share;
  const cl = car.spec.clBase * car.dirtyAirDownforceMult;

  const denom = m / radius - mu * cl;
  if (denom <= 1e-6) return Infinity;
  return Math.sqrt((mu * m * 9.81) / denom);
}

/** What this car can do on the tyres and the road it has now. One object, used again every time. */
function capabilityOf(car: VehiclePhysics, track: TrackSpline): CarCapability {
  const cap = CORNER_CAP;
  cap.mu = car.spec.baseMu * USABLE_GRIP * car.tyreGripNow * car.weatherGripNow;
  cap.cl = car.spec.clBase * car.dirtyAirDownforceMult;
  cap.cd = car.spec.cdBase;
  cap.massKg = car.totalMassKg;
  cap.maxBrakeForceN = car.spec.maxBrakeForceN;
  cap.maxSpeedMs = track.solverParams.maxSpeedMs;
  return cap;
}

/**
 * The speed a neutralisation is a share of, m/s: what the field's own
 * `speedTargetAt` says for a car on the line. It is the speed of the CORNER
 * here, so on a straight it is as fast as the car goes and the cap is what
 * holds everybody. The player's limiter took a share of the racing speed
 * instead, and at Monaco did 70 km/h in a field doing 101.
 */
export function fieldCornerSpeedMs(track: TrackSpline, car: VehiclePhysics, sAt: number): number {
  const i = track.indexAt(sAt);
  return track.corneringSpeedOnCurve(i, track.lineCurvatureWorst[i], capabilityOf(car, track)) * AI_TUNING.commitmentScale;
}

export function createNeighbour(): Neighbour {
  return { index: -1, gapM: 0, gapS: 0, lateral: 0, speedMs: 0, closingMs: 0, limping: false, easy: false, aside: 0, cedes: false };
}

/** The levels with a name. */
export type AILevelName = 'easy' | 'medium' | 'hard';
/** How hard the field is: a named level, or a number from 0 to 100. */
export type AIDifficultyId = AILevelName | number;

/**
 * How hard the field is to race against.
 *
 * The principle is the same one the whole AI is built on: the opposition drives
 * the same car through the same physics as the player, with the same five
 * inputs. Difficulty therefore changes how well they DRIVE it — how close to
 * the limit they run, how tidy they are, how willing they are to have a go —
 * and never gives or takes grip, power or lap time directly. An easy field is
 * beatable because it brakes earlier and makes more mistakes, which is
 * something the player can watch happening and exploit, rather than because a
 * number was subtracted from its lap time somewhere off-screen.
 *
 * `hard` is the calibrated baseline: every multiplier is 1, so the field runs
 * exactly as `scripts/tuneAI.ts` tuned it. Easier levels only ever scale down
 * from there, which means adding a difficulty cannot change what the validation
 * harness measures.
 */
export interface AIDifficulty {
  id: AILevelName | 'beginner' | 'elite';
  label: string;
  /** Description for the settings screen. */
  blurb: string;
  /** Scale on the speed the driver attempts everywhere on the lap. */
  paceScale: number;
  /** Scale on how close to the computed cornering limit they run. */
  commitmentScale: number;
  /** Scale on how late they brake. */
  brakingScale: number;
  /** Scale on willingness to attack and to defend. */
  aggressionScale: number;
  /** Scale on the size of their errors and the rate they make them. */
  errorScale: number;
}

export const AI_DIFFICULTIES: Record<AILevelName, AIDifficulty> = {
  easy: {
    id: 'easy', label: 'Easy',
    blurb: 'Brakes early, holds the line, rarely fights back',
    paceScale: 0.945, commitmentScale: 0.94, brakingScale: 0.93,
    aggressionScale: 0.55, errorScale: 1.8,
  },
  medium: {
    id: 'medium', label: 'Medium',
    blurb: 'Racing pace, will defend a position',
    paceScale: 0.976, commitmentScale: 0.975, brakingScale: 0.97,
    aggressionScale: 0.8, errorScale: 1.25,
  },
  hard: {
    id: 'hard', label: 'Hard',
    blurb: 'Everything the car has, and they want the place back',
    paceScale: 1, commitmentScale: 1, brakingScale: 1,
    aggressionScale: 1, errorScale: 1,
  },
};

/** The two ends of the slider. Below Easy for a first race, above Hard for a last one. */
const BEGINNER: AIDifficulty = {
  id: 'beginner', label: 'Beginner',
  blurb: 'Slow, polite, and easy to pass',
  paceScale: 0.9, commitmentScale: 0.9, brakingScale: 0.88,
  aggressionScale: 0.3, errorScale: 2.4,
};
const ELITE: AIDifficulty = {
  id: 'elite', label: 'Elite',
  blurb: 'Nothing left on the table and almost no mistakes',
  paceScale: 1.008, commitmentScale: 1.006, brakingScale: 1.02,
  aggressionScale: 1.2, errorScale: 0.5,
};

/** The marks on the 0 to 100 slider. In between is in between. */
export const AI_LEVEL_MARKS: readonly { at: number; level: AIDifficulty }[] = [
  { at: 0, level: BEGINNER },
  { at: 25, level: AI_DIFFICULTIES.easy },
  { at: 50, level: AI_DIFFICULTIES.medium },
  { at: 75, level: AI_DIFFICULTIES.hard },
  { at: 100, level: ELITE },
];

/** Where a setting sits on the slider. */
export function aiLevelOf(id: AIDifficultyId): number {
  if (typeof id === 'number') return clamp(id, 0, 100);
  return AI_LEVEL_MARKS.find((m) => m.level.id === id)?.at ?? 50;
}

/** The nearest named mark, for the label beside the number. */
export function aiLevelMark(id: AIDifficultyId): AIDifficulty {
  return AI_LEVEL_MARKS[Math.round(aiLevelOf(id) / 25)].level;
}

/** What a setting asks of the drivers. */
export function difficultyFor(id: AIDifficultyId): AIDifficulty {
  if (typeof id === 'string') return AI_DIFFICULTIES[id];
  const at = aiLevelOf(id);
  const i = Math.min(Math.floor(at / 25), AI_LEVEL_MARKS.length - 2);
  const a = AI_LEVEL_MARKS[i].level, b = AI_LEVEL_MARKS[i + 1].level;
  const t = (at - AI_LEVEL_MARKS[i].at) / 25;
  return {
    ...aiLevelMark(id),
    paceScale: lerp(a.paceScale, b.paceScale, t),
    commitmentScale: lerp(a.commitmentScale, b.commitmentScale, t),
    brakingScale: lerp(a.brakingScale, b.brakingScale, t),
    aggressionScale: lerp(a.aggressionScale, b.aggressionScale, t),
    errorScale: lerp(a.errorScale, b.errorScale, t),
  };
}

/** What a new player gets, until their own laps say better: see `PaceMatch`. */
export const DEFAULT_AI_DIFFICULTY: AIDifficultyId = 20;

/**
 * What a session that does not specify a level gets.
 *
 * Deliberately NOT the player default. `hard` has every multiplier at 1, so an
 * unconfigured field is exactly the field `scripts/tuneAI.ts` calibrated and
 * every validation script has always measured. Defaulting to the player's level
 * instead would silently re-baseline the entire harness the moment a difficulty
 * setting was added — every lap-time check in the suite would move because of a
 * menu option.
 */
export const CALIBRATION_DIFFICULTY: AIDifficultyId = 'hard';

/** Coerces anything stored in a save into a valid difficulty. */
export function toDifficultyId(value: unknown): AIDifficultyId {
  if (typeof value === 'string' && value in AI_DIFFICULTIES) return value as AILevelName;
  // The slider moves in fives, so anything between nought and one is the bare
  // share that much older saves stored. Map it onto the nearest level so a
  // career in progress keeps roughly the opposition it was being played at.
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value === 0 || value > 1) return clamp(value, 0, 100);
    if (value < 0.75) return 'easy';
    if (value < 0.92) return 'medium';
    return 'hard';
  }
  return DEFAULT_AI_DIFFICULTY;
}

/** Tuning derived once from a driver's attributes. */
interface DriverProfile {
  /** Fraction of the reference speed profile this driver attempts. */
  paceFactor: number;
  /** How late they brake relative to the reference. >1 is later. */
  brakingConfidence: number;
  /** Gap in seconds at which they commit to an overtake. */
  overtakeThresholdS: number;
  /** How close they will run to the car ahead. Lower is braver. */
  followDistanceS: number;
  /** Magnitude of random steering/throttle noise. */
  errorScale: number;
  /** Willingness to use the full track width when defending. */
  defenceCommitment: number;
  /** How hard they lean on the tires. Lower saves them. */
  tyreAbuse: number;
}

/**
 * A junior grid drives one car and a second and a half covers it. Carried on in
 * a straight line the scale put three seconds a lap between the best and the
 * worst Formula 3 driver, and a race was a procession by the third lap.
 */
const JUNIOR_KNEE = 0.75;
const JUNIOR_SLOPE = 0.4;

function profileFor(d: Driver, wetness: number, diff: AIDifficulty): DriverProfile {
  // Wet conditions shift the weighting from raw pace toward wet skill, which is
  // why the order shuffles in the rain rather than staying fixed.
  const raw = lerp(d.skill, d.wetSkill, clamp01(wetness));
  const effSkill = raw < JUNIOR_KNEE ? JUNIOR_KNEE - (JUNIOR_KNEE - raw) * JUNIOR_SLOPE : raw;
  // Difficulty scales the driver's attributes, so the SPREAD between a good
  // driver and a poor one survives at every level — an easy field is still led
  // by the quick drivers, it is just slower and messier as a whole.
  const aggression = clamp01(d.aggression * diff.aggressionScale);
  const racecraft = clamp01(d.racecraft * diff.aggressionScale);
  return {
    // A 0.77-skill backmarker runs ~2.5% off the reference; a 0.97 driver is
    // essentially on it. Across a 90s lap that is a spread of about 2.2s.
    paceFactor: lerp(0.968, 1.0, (effSkill - 0.75) / 0.25) * diff.paceScale,
    brakingConfidence: lerp(0.9, 1.02, (effSkill - 0.75) / 0.25) * diff.brakingScale,
    // A brave driver has a go from further back.
    overtakeThresholdS: lerp(0.7, 1.15, aggression),
    followDistanceS: lerp(0.9, 0.35, aggression),
    errorScale: lerp(0.028, 0.004, d.consistency) * diff.errorScale,
    defenceCommitment: lerp(0.45, 1.0, racecraft),
    tyreAbuse: lerp(1.12, 0.9, d.tyreManagement),
  };
}

/**
 * Global scale on how close every AI runs to its computed limit.
 *
 * Exposed as a mutable module constant so `scripts/tuneAI.ts` can sweep it and
 * find the highest value at which the whole field completes clean laps on every
 * circuit. Tuning this empirically against the real simulation is far more
 * reliable than reasoning about it — the value that works is a property of the
 * controller's tracking accuracy, not something derivable from the physics.
 */
export const AI_TUNING = {
  /** How close to its computed cornering limit the whole field runs. */
  commitmentScale: 0.985,
  /**
   * Share of the rear axle's remaining longitudinal capacity the AI will use.
   *
   * `tractionLimitFraction` is the pedal at which the rears begin to spin, so
   * sitting exactly on it leaves the tire at the edge of its friction circle
   * with nothing in reserve for the lateral force the corner still needs.
   *
   * THIS WAS 1.03, AND THE COMMENT ABOVE ARGUES FOR A VALUE BELOW 1. Both were
   * right, because the number it multiplies was wrong. Until issue #1's work,
   * `tractionLimitFraction`'s denominator credited the car with full
   * `ersPowerW` whatever the deployment mode was actually doing, so the limit
   * it returned was too small — and by a factor that MOVED WITH THE ENERGY
   * STRATEGY: 1.212x too small in `harvest`, 1.084x in `balanced`, 1.025x in
   * `push`, and correct only in `overtake` (measured, `probe:envelope` §2).
   *
   * So a nominal 1.03 was really a throttle discipline that wandered between
   * 0.85 and 1.03 of the rear axle's true limit as a side effect of which ERS
   * mode `chooseErsMode` had picked. Nobody chose that coupling and nothing
   * recorded it.
   *
   * With the denominator corrected, 1.03 means what it says — the whole field
   * genuinely 3% past its traction limit — and `probe:racesweep` says that
   * costs races: 11/55 -> 14/55, retirements 0.62 -> 1.02, Spa over the
   * off-track bar at 96 and 106. 0.95 is the value that keeps the discipline
   * the field was really calibrated at (1.03/1.084 = 0.95 in `balanced`, which
   * is `chooseErsMode`'s default) now that the limit is honest, and it is one
   * of the four values in `scripts/tuneAI.ts`'s own throttle sweep rather than
   * a number invented here.
   *
   * A single car cannot choose this and it is worth knowing why: `tuneAI.ts
   * throttle` flies ONE car and reports 11/11 clean and ZERO excursions at
   * every value from 0.85 to 1.10, monotonically faster the higher it goes.
   * The cost only exists in traffic, which is #1 and #30 being different
   * problems (PROJECT.md §7).
   */
  throttleShare: 0.95,
  /** Share of the lock-up-limited brake pedal the AI will use. */
  brakeShare: 0.98,
};

/**
 * Fraction of the tires' grip circle a driver commits to STRAIGHT-LINE braking.
 *
 * Not 1.0, because a braking zone is never perfectly straight and the car is
 * already turning in by the end of it. Not the old 0.72 either — that reserved
 * so much grip that the AI began braking half again as early as it needed to.
 */
const BRAKING_GRIP_SHARE = 0.9;

/**
 * Deceleration used to bring a car to rest on its pit box, m/s².
 *
 * Gentle: this is a driver rolling up to their crew under the limiter, not a
 * braking zone.
 *
 * MEASURED, not chosen. This was 6, which reads like a modest number next to
 * the 20-plus a braking zone uses — but a car in the pit lane is doing 80km/h
 * on tyres that have been cooling since the entry, and the friction circle was
 * scaling its brake demand down to under a tenth. Full pedal delivered about
 * 4m/s². Planning the approach at 6 meant the profile was never achievable, so
 * the car crossed its own box at 8-9m/s, was not serviced, left the lane, and
 * — its strategy still calling for a stop — came straight back in next lap.
 * Half the field spent the race doing that.
 *
 * At 3.2 the approach is planned at a rate the car can actually hold with the
 * pedal in reserve. From the limit that needs about 77 metres, and the boxes
 * sit at least 90 past the pit entry (see PitGeometry), so there is room.
 */
const PIT_BOX_DECEL_MS2 = 3.2;
/** Behind a car that is about to move over a driver does not brake until this much of the brakes is needed for it. */
const EASY_BRAKE_SHARE = 0.7;
/** Cornering a driver asks for off the line, passing a car on a slow lap, m/s². */
const OFF_LINE_G = 15;
/** How near its box the car counts as having arrived, metres. */
const PIT_BOX_ARRIVED_M = 0.4;
/**
 * How near its box a car is committed to stopping, metres.
 *
 * Inside this, the driver is stopping — full stop, on the brakes, whatever the
 * approach profile says. Without it the controller let go of the brake the
 * instant the box went behind the car (the perception reports -1 for "no box
 * ahead") and drove away from a stop it was two metres from completing.
 */
const PIT_BOX_COMMIT_M = 12;
/** How long a committed car keeps the brake on after its box goes behind it. */
const PIT_BOX_HOLD_S = 3;
/**
 * The pit lane constants and the entry braking profile live in
 * `physics/PitLimiter` rather than here.
 *
 * They used to be local to this file, which was fine while the AI was the only
 * thing that knew how to arrive at a pit lane. It is not: the player's limiter
 * is applied automatically by the race engine, the cap itself is enforced in
 * `VehiclePhysics`, and all three have to agree to the km/h or race control
 * penalises a car the simulation was itself holding at the wrong speed.
 */

/**
 * How much of its speed a driver gives up for a yellow flag.
 *
 * A modelling choice, not a regulation — see the note at the call site. The
 * FIA fixes the ordering (a double must be a bigger lift than a single, and
 * both must be discernible) and publishes no numbers.
 */
const YELLOW_LIFT_SINGLE = 0.88;
const YELLOW_LIFT_DOUBLE = 0.62;

/** How far out a car starts across to the pit side of the road, metres. */
const PIT_CROSS_M = 260;

/**
 * How close a car may get to the one in front while overtaking is forbidden,
 * metres.
 *
 * Three car lengths. Under a neutralisation the overtaking ban is absolute
 * (Art. 55.8 / B5.13.2c, Art. 56.5 / B5.12.2b), and the only thing that makes a
 * ban real in a simulation is a following car that will not close the gap far
 * enough to get alongside. Comfortably inside the ten-car-length queue limit, so
 * a queue that holds this distance is also a queue that satisfies Art. 55.7.
 */
const NO_PASS_HOLD_M = 17;

/**
 * How far behind the safety car a driver starts giving way to it, metres.
 *
 * More than twice `NO_PASS_HOLD_M`, and the floor it tapers to is much lower,
 * because the two are not the same instruction. A car ahead is something you
 * may end up alongside and must then not complete a pass on; the safety car is
 * something no F1 car may be in front of at all while it is deployed — the
 * queue forms up BEHIND it (Art. 55.7 / B5.13.2b) and overtaking is forbidden
 * from deployment until the Line (Art. 55.8 / B5.13.2c). A soft hold measured
 * at the car-to-car distance was not enough: the leader arrived, sat at fifteen
 * metres targeting 95% of the safety car's speed, overshot on a corner exit,
 * and was a hundred and forty metres in front of it a lap later.
 */
const SC_HOLD_M = 40;

/**
 * Below this speed the car ahead is treated as an obstacle rather than a rival,
 * m/s.
 *
 * About 50 km/h — slower than any corner on the calendar is taken, so a car
 * under it has spun, is limping, or has stopped. The overtaking ban is not a
 * requirement to crash into it.
 */
const NO_PASS_MIN_AHEAD_MS = 14;
/** ...or under this share of what the flag allows there, in a corner that is slower than that itself. */
const STOPPED_SHARE = 0.4;
/** How hard the field slows when a VSC or a safety car is called, m/s². */
const NEUTRAL_ARRIVAL_MS2 = 9;

/**
 * Below this target speed the driver is stopping rather than going slowly, m/s.
 *
 * About 9 km/h — under any speed a racing car is ever asked to hold, including
 * the slowest hairpin on the calendar and the pit lane limit, so nothing that is
 * merely slow can be mistaken for a stop.
 */
const CRAWL_MS = 2.5;

/** How often the FSM re-evaluates its state, in seconds. */
const DECISION_INTERVAL = 0.1;

/** This far to the side of a stopped car, centre to centre, it can be driven past. */
const BLOCKAGE_PAST_M = 2.35;
/** Pace past a stopped car with only that much room, m/s. */
const BLOCKAGE_PASS_MS = 24;
/** Straight, in seconds, that is worth starting a move on. */
const PASS_STRAIGHT_S = 2.2;
/** Speed from which Override gives more than every car has, m/s: 290 km/h. */
const OVERRIDE_FROM_MS = 80.6;
/** A car this close behind has earned Override, or is about to, seconds. */
const OVERRIDE_GAP_S = 1;
/** The share of the brakes a car ahead has to need before anybody brakes for it. */
const CAR_BRAKE_SHARE = 0.55;
/** Closer than half of this there is no waiting, and past one and a half all of it, seconds. */
const CAR_NEAR_S = 0.5;
/** A car doing this much of what its piece of road allows is racing, not in trouble. */
const USUAL_PACE_SHARE = 0.6;
/** Closing speed at which the car ahead is simply in the way, m/s. */
const QUICK_CLOSING_MS = 8;
/** How many seconds of that closing speed out a driver starts to move over. */
const QUICK_LOOK_S = 3;
/** Closing speed past which defending is only getting in the way, m/s. */
const HOPELESS_CLOSING_MS = 14;
/** Room given to a car in trouble, centre to centre, metres. */
const LIMPING_CLEARANCE_M = 3;
/** Gap a driver tucks up to in the tow before a move, seconds. */
const TOW_GAP_S = 0.3;
/** Straight a lapped car wants before it moves off the line, seconds. */
const BLUE_YIELD_STRAIGHT_S = 1.8;
/** How often the proximity scan runs while committed to a move. */
const CLOSE_QUARTERS_INTERVAL = 1 / 120;

/**
 * How often the braking scan runs. Forty times a second is a metre and a half at
 * 300 km/h, and it is the most expensive thing twenty cars do.
 */
const PLAN_INTERVAL = 1 / 40;
/** Seconds of pushing at something solid before a driver selects reverse. */
const WEDGED_S = 2;
/** Closer than this to a stopped car, the nose cannot be turned past it. */
const PINNED_GAP_M = 7;
/** Share of a full stop that has to be needed before the brakes go on. */
const BRAKE_TRIGGER_SHARE = 0.90;
/** Share of the closed-form braking the car really delivers. See `diagAids`. */
const BRAKING_YIELD = 0.92;
/** Scratch for the per-car cornering solve. Never held across a call. */
const CORNER_CAP: CarCapability = {
  mu: 1, cl: 1, cd: 1, massKg: 1, maxBrakeForceN: 1, maxSpeedMs: 100,
};

/** How long a missed braking point is felt for, s. */
const MISS_LASTS_S = 2.4;
/** Clear air this driver keeps to a car alongside, bodywork to bodywork, m. */
const LANE_ROOM_M = 0.9;
/** How far ahead a driver reads two cars drifting together, s. */
const SQUEEZE_LOOK_S = 0.45;
/** Rate the room beside us is closing. A jump is a different car, not a rate. */
function squeezeMs(before: number, now: number, dt: number): number {
  if (!(before < 20) || !(now < 20)) return 0;
  const rate = (before - now) / dt;
  return rate > 0 && rate < 8 ? rate : 0;
}

export class AIVehicleController {
  readonly driver: Driver;
  private readonly track: TrackSpline;
  private readonly rng: Rng;

  state: AIState = 'LINE_FOLLOWER';
  /** On the brakes for the car in front. */
  private brakingForCar = false;
  /** True once the car is close enough to its box to be stopping at it. */
  private boxCommitted = false;
  /** Coming in from a racing line on the far side of the road, and moving over for it. */
  private pitCrossing = false;
  /** Which side of the road a car on a slow lap has gone to for a faster one. */
  yieldSide = 0;
  /** Seconds spent on the brake past the box while committed to the stop. */
  private boxOvershootS = 0;
  /** Seconds spent in the current state. */
  stateTime = 0;

  /** Lateral offset the AI is currently targeting, relative to centreline. */
  targetLateral = 0;
  private smoothedLateral = 0;

  /** The controls this AI produced last tick. */
  readonly controls: VehicleControls = {
    throttle: 0, brake: 0, steer: 0,
    drsRequested: false, ersMode: 'balanced', gearRequest: 0, pitLimiter: false, speedLimitMs: 0,
    reverse: false,
  };

  /**
   * The speed this driver was asking for last tick, m/s, after every cap.
   *
   * Written for one reason: so that a harness can tell "the AI aimed low" apart
   * from "the AI aimed correctly and could not hold it". Those are different
   * defects with different fixes, and for the whole life of issue #1 the only
   * number anybody had was the lap time, which is their sum. A probe that
   * recomputes the target itself is measuring its own copy of the rule
   * (PROJECT.md §3.2), so the real one is published instead. Never read by the
   * simulation.
   */
  lastTargetSpeedMs = 0;

  private profile: DriverProfile;
  private decisionTimer = 0;
  private errorPhase = 0;
  /** Slowly-varying pace noise, so a driver has good and bad laps. */
  private formNoise = 0;
  /** Counts down after an off-track moment; the driver backs off while it runs. */
  private shakenTimer = 0;
  /** How long the car has been at a standstill while trying to recover. */
  private stallTimer = 0;
  /** Seconds left of a deliberate reversing manoeuvre. */
  private reverseTimer = 0;
  /** Seconds of throttle with nothing to show for it, nose against something. */
  private wedgedS = 0;
  /** False on the grid, where standing still is the idea. */
  private underWay = false;

  /**
   * FIA regulations allow one change of direction to defend a position. This
   * tracks whether that move has been used on the current straight, and resets
   * when the car next brakes for a corner.
   */
  private defensiveMoveUsed = false;
  private lastPassingZone = false;

  /** Set when the AI decides to commit to a pass, cleared when done. */
  private overtakeTargetIndex = -1;
  private overtakeSide = 0;

  /**
   * Which stopped car is being driven round, and on which side.
   *
   * Latched, because the side has to be decided ONCE. Re-deciding it every tick
   * against a shrinking gap is how a car ends up steering left, then right,
   * then arriving at the obstacle in the middle of the road having committed to
   * nothing — and there is no second chance with something that is not moving.
   */
  private avoidSide = 0;

  /** Cached scratch to avoid allocating in the hot path. */
  private readonly lookAheadPoint = new Vec2();

  /** Node index hint for the track projection, kept between ticks. */
  nodeHint = 0;

  /** Room either side last tick, and how fast it is being taken away, m/s. */
  private lastRoomLeftM = Infinity;
  private lastRoomRightM = Infinity;
  private squeezeLeftMs = 0;
  private squeezeRightMs = 0;
  /** The neutralised limit this car is held to now, m/s. 0 when there is none. */
  private neutralMs = 0;
  /** Previous steering output, for the rate limiter. */
  private lastSteer = 0;
  /** Metres left of the racing line this car is deliberately driving. */
  private pathBias = 0;
  /** How fast that offset is changing, m/s. */
  private biasRate = 0;
  /** Held to a lane by a car alongside, and where that lane is. */
  private pinned = false;
  private pinnedLateral = 0;
  /** Start the path from where the car is: on the grid, or after a spin. */
  private reseatPath = true;
  /** Front slip angle being asked for, after the hands' own lag. */
  /** Seconds left of holding the grid lane after a standing start, and the lane. */
  private launchS = 0;
  private launchLateral = 0;
  private slipCommand = 0;
  private planTimer = 0;
  /** How many times this driver has missed a braking point. */
  mistakes = 0;
  /** A missed braking point being paid for: seconds left, and metres late. */
  private missS = 0;
  private missLateM = 0;
  private plannedDecel = 0;
  private brakingForCorner = false;

  /**
   * How much margin this circuit demands, 0..1, applied to cornering speed.
   *
   * What forgives a tracking error is RUN-OFF, not track width. The margin used
   * to be derived from the width alone, which gets Monaco right by accident and
   * Jeddah completely wrong: Jeddah is a wide circuit lined with walls, so the
   * AI committed to it as though it were Silverstone and fifteen of twenty cars
   * retired against the barriers in a five-lap race. Half a metre of error
   * costs nothing on a permanent circuit and ends the race on a street one.
   */
  private readonly runoffCaution: number;

  /** How hard this driver is to race against. */
  private difficulty: AIDifficulty = difficultyFor(CALIBRATION_DIFFICULTY);
  private lastWetness = 0;

  constructor(driver: Driver, track: TrackSpline, seed: number, difficulty?: AIDifficultyId) {
    this.driver = driver;
    this.track = track;
    this.runoffCaution = track.def.scenery === 'street' ? 0.96 : 1.0;
    this.rng = new Rng(seed);
    if (difficulty !== undefined) this.difficulty = difficultyFor(difficulty);
    this.profile = profileFor(driver, 0, this.difficulty);
    this.errorPhase = this.rng.range(0, 100);
  }

  /** Changes the difficulty mid-session. Used by the settings screen. */
  setDifficulty(id: AIDifficultyId): void {
    this.difficulty = difficultyFor(id);
    this.profile = profileFor(this.driver, this.lastWetness, this.difficulty);
  }

  /** Recomputes the driver profile when conditions change materially. */
  onConditionsChanged(wetness: number): void {
    this.lastWetness = wetness;
    this.profile = profileFor(this.driver, wetness, this.difficulty);
  }

  /**
   * How far off the dry line this driver has decided to run, 0..1.
   *
   * Damped toward what the surface model says is available rather than set from
   * it, and damped SLOWLY — three seconds or so to make the move. A driver does
   * not step sideways the instant the grip changes; they feel it over a corner
   * or two and then commit. Setting it directly made the whole field twitch
   * laterally as they crossed between a soaked node and a slightly less soaked
   * one, which looks like a bug because it is one.
   *
   * `driver.wetSkill` scales it: a driver who is good in the wet finds the
   * off-line grip and a driver who is not stays on the familiar line for
   * longer. That is a real difference between drivers and it costs the ones who
   * do not adapt real lap time, through the same grip model as everyone else.
   */
  private lineAvoidance = 0;

  private updateLineAvoidance(dt: number, want: number): void {
    const willing = 0.55 + this.driver.wetSkill * 0.45;
    this.lineAvoidance = damp(this.lineAvoidance, clamp01(want) * willing, 0.35, dt);
  }

  /**
   * Produces controls for this physics step.
   *
   * The FSM transition check runs at 10Hz because racing decisions do not need
   * to be re-litigated 120 times a second, but the steering and pedal control
   * runs every step so the car is smooth. While actually alongside another car,
   * the proximity check escalates to full rate — that is the one situation where
   * a 100ms-stale picture causes a collision.
   */
  update(
    dt: number,
    car: VehiclePhysics,
    s: number,
    lateral: number,
    perception: AIPerception,
  ): VehicleControls {
    this.stateTime += dt;
    this.decisionTimer -= dt;
    this.updateLineAvoidance(dt, perception.lineAvoidance);
    this.squeezeLeftMs = squeezeMs(this.lastRoomLeftM, perception.roomLeftM, dt);
    this.squeezeRightMs = squeezeMs(this.lastRoomRightM, perception.roomRightM, dt);
    this.lastRoomLeftM = perception.roomLeftM;
    this.lastRoomRightM = perception.roomRightM;
    // Owned by `steerForPath`; anything else that drives sets a wheel angle.
    car.slipSteerBlend = 0;
    if (this.launchS > 0 && car.speedMs >= 1) this.launchS -= dt;
    if (this.shakenTimer > 0) this.shakenTimer -= dt;
    if (car.speedMs > 15) this.underWay = true;
    const pushing = this.underWay && car.speedMs < 0.8 && this.controls.throttle > 0.05
      && !this.controls.reverse && this.state !== 'RECOVER' && perception.pitLaneLat === 0;
    // Nose to tail behind something stopped, with no road left to turn in.
    const pinned = this.state === 'AVOID' && car.speedMs < 0.8 && perception.blockage !== null
      && perception.blockage.gapM < PINNED_GAP_M && perception.pitLaneLat === 0;
    this.wedgedS = pushing || pinned ? this.wedgedS + dt : 0;

    const closeQuarters =
      perception.alongsideLeft !== null ||
      perception.alongsideRight !== null ||
      (perception.ahead !== null && perception.ahead.gapM < 12);

    if (this.decisionTimer <= 0) {
      this.evaluateState(car, s, lateral, perception);
      this.decisionTimer = closeQuarters ? CLOSE_QUARTERS_INTERVAL : DECISION_INTERVAL;
    }

    this.driveTowardTarget(dt, car, s, lateral, perception);
    return this.controls;
  }

  // =========================================================================
  // State machine
  // =========================================================================

  private setState(next: AIState): void {
    if (this.state === next) return;
    this.state = next;
    this.stateTime = 0;
  }

  private evaluateState(
    car: VehiclePhysics,
    s: number,
    lateral: number,
    p: AIPerception,
  ): void {
    const track = this.track;
    const halfWidth = track.halfWidthAt(s);

    // --- Highest priority: recovery. Everything else is irrelevant if the car
    // is off the road or pointing the wrong way.
    const offTrack = Math.abs(lateral) > halfWidth + 1.2;
    // A car can be a long way sideways and still be recovering under control, so
    // "spun" means genuinely pointing the wrong way, not merely oversteering.
    const spun = Math.abs(wrapAngle(car.heading - track.headingAt(s))) > 1.55;
    // --- Pit exit blend ---------------------------------------------------
    // Rejoining traffic holds the pit side of the road until it is up to speed.
    // Without this, cars leaving the garage merge onto the racing line at a
    // third of racing speed and are collected by the field — which in testing
    // retired five of the ten runners in Q3 before anyone set a lap.
    // The road out is beyond the edge of the circuit, and is not off it: the
    // solid line between the two is not to be crossed.
    if (p.pitRoadLat !== 0 && !spun) {
      if (!p.pitArriving) this.setState('LINE_FOLLOWER');
      this.targetLateral = p.pitRoadLat;
      return;
    }
    if (p.blendRemainingM > 0 && !offTrack && !spun) {
      this.setState('LINE_FOLLOWER');
      const pitSide = Math.sign(track.def.pitLane.lateralOffsetM || 1);
      this.targetLateral = clamp(pitSide * halfWidth * 0.7, -halfWidth, halfWidth);
      return;
    }

    // --- No power. Get it off the road, and out of everybody's way.
    if (p.pullOverLat !== 0) {
      this.setState('LINE_FOLLOWER');
      this.targetLateral = p.pullOverLat;
      return;
    }

    // --- Inside the pit lane, nothing else applies -------------------------
    // This has to come BEFORE the off-track test, because a car in the pit lane
    // is by definition a long way outside the track's half-width and the test
    // cannot tell the difference.
    //
    // It could not, and the consequences were severe. A pit lane offset ten or
    // more metres from the centreline — which is most of the calendar — put
    // every car that entered the pits straight into RECOVER. RECOVER steers for
    // the racing line; the pit-lane code simultaneously drags the car back to
    // the pit offset and rebuilds its position from (s, lateral), which
    // discards exactly the lateral motion the AI was generating. The result is
    // a car doing 50 km/h whose distance-along-lap does not advance at all: it
    // sits in the pit lane burning its whole velocity sideways, for the rest of
    // the race, holding a yellow flag and a safety car with it. Half the field
    // ended up in that state, which is why races took four times as long as
    // they should and why almost nobody was classified.
    //
    // It is also, from the outside, exactly what the pit lane looked like:
    // one car crawling, everyone else queued behind it.
    if ((this.state === 'PIT_APPROACH' || this.state === 'PIT_EXIT') && this.isInPitLane(s)) {
      this.targetLateral = p.pitLaneLat || track.def.pitLane.lateralOffsetM;
      return;
    }

    // Against a wreck, or another car, with the throttle on: back out of it.
    const wedged = this.wedgedS > WEDGED_S;
    if (wedged) this.reverseTimer = 1.1;
    // See it through: a tenth of a second of reverse gains nothing.
    if (this.state === 'RECOVER' && this.reverseTimer > 0 && !offTrack && !spun) return;
    if (offTrack || spun || wedged) {
      this.shakenTimer = 6;
      this.setState('RECOVER');
      this.targetLateral = clamp(this.lineAtNode(track.indexAt(s)), -halfWidth * 0.5, halfWidth * 0.5);
      return;
    }
    if (this.state === 'RECOVER') {
      // Hysteresis: require the car to be comfortably back on the road, not just
      // barely inside the line, before resuming racing. Without the margin the
      // state flaps every decision tick and the controller never settles.
      const safelyOn = Math.abs(lateral) < halfWidth - 0.8;
      const recovered = safelyOn && !spun && car.forwardSpeedMs > 8 && this.stateTime > 0.6;
      if (!recovered) return;
      this.setState('LINE_FOLLOWER');
    }

    // --- Pit lane states are sticky; the strategy layer owns them.
    if (this.state === 'PIT_APPROACH' || this.state === 'PIT_EXIT') {
      // Hold the pit lane's own lateral offset while inside it.
      //
      // This used to return without touching targetLateral, so the car kept
      // whatever line it had been aiming at — which is the RACING line. Cars
      // leaving a garage therefore drove diagonally out of the pit lane onto
      // the circuit while still in the pit lane's distance range, arrived at
      // racing-line lateral doing 80 km/h, and were collected by the field.
      if (this.isInPitLane(s)) {
        this.targetLateral = p.pitLaneLat || track.def.pitLane.lateralOffsetM;
      }
      // NOT moved across to the pit-entry side on the approach, though a real
      // driver does. Tried, and it costs more than it saves: the pit side of
      // the road is the outside of some of the corners leading to it, and a car
      // holding three quarters of the half-width through those simply runs out
      // of road. Off-track excursions went UP by a third across the calendar,
      // and Spa acquired a hundred of its own. The approach stays on the line
      // the solver produced until the car is actually in the lane — and that
      // has to be SAID, every tick. Leaving `targetLateral` at whatever it last
      // was pins the car to one absolute offset while the racing line moves
      // across the road under it, which put cars on the grass on their in-lap.
      else {
        // Only as far over as the entry asks for, and only for the last stretch.
        const pitSide = Math.sign(track.def.pitLane.lateralOffsetM || 1);
        const line = this.lineAtNode(track.indexAt(s));
        const near = loopDelta(s, track.def.pitLane.entryS, track.length) < PIT_CROSS_M;
        this.pitCrossing = this.state === 'PIT_APPROACH' && near && line * pitSide < -0.25 * halfWidth;
        this.targetLateral = this.pitCrossing ? pitSide * -0.25 * halfWidth : line;
      }
      return;
    }
    if (p.pitThisLap) {
      const pit = track.def.pitLane;
      // Commit once inside the braking distance for the pit entry.
      //
      // The commitment is decided by whether there is ROOM TO STOP, not by a
      // fixed distance. A strategist's call can arrive at any moment — a tyre
      // going off, a safety car, a puncture — and if it lands eighty metres
      // before the pit entry line at 280 km/h, the car physically cannot be
      // under 80 km/h by the line. Diving in anyway is what produced the loop
      // that ate the race: cross the line over the limit, take a drive-through,
      // come in to serve it, arrive over the limit again, take another.
      //
      // A driver in that position stays out and comes in next lap, and so does
      // this. The 1.15 is margin for the brakes not biting instantly.
      const toEntry = loopDelta(s, pit.entryS, track.length);
      const vAtLine = pitEntryTargetMs(pit);
      const v = car.speedMs;
      const roomNeeded =
        Math.max(v * v - vAtLine * vAtLine, 0) / (2 * pitEntryDecelMs2(car)) + PIT_ENTRY_SETTLE_M;
      if (toEntry > 0 && toEntry < PIT_ENTRY_SCAN_M && toEntry > roomNeeded * 1.08) {
        this.setState('PIT_APPROACH');
        this.pitCrossing = false;
        return;
      }
    }

    // --- AVOID. Something has stopped on the road. Go round it.
    //
    // ABOVE THE NEUTRALISATION BRANCH ON PURPOSE, and this is the one place the
    // ordering is a regulation rather than a preference. Art. 55.14 / B5.13.4c
    // requires cars on the lead lap to "always stay on the racing line unless
    // deviating is unavoidable" — and a car parked on the racing line is the
    // definition of unavoidable. It is also the case that matters most: the
    // stopped car is very often WHY the race was neutralised, so a rule that
    // put every car back on the racing line while it was neutralised would send
    // the whole field, in order, into the thing being recovered.
    //
    // What this is NOT is an overtake. There is no gate on a passing zone, on
    // closing speed, or on a yellow flag, because none of those questions are
    // being asked: a stationary car is not a position being contested, it is an
    // obstacle, and a driver under double waved yellows is instructed to "be
    // prepared to change direction or stop" (Art. 26.1b / B1.8.4b) — to change
    // direction, not to stop behind it. The speed the car goes past at is
    // already handled elsewhere: the yellow lift, the neutralisation cap and
    // the `hazard` following bound all still apply on top of this, and all
    // three are speed limits rather than steering.
    const block = p.blockage;
    if (block !== null) {
      const committing = this.state !== 'AVOID' || this.avoidSide === 0;
      this.setState('AVOID');
      // DECIDE THE SIDE ONCE, ON ENTERING, AND THEN LIVE WITH IT.
      //
      // Not once per obstacle, which is what this did first and what does not
      // work: a queue behind a stopped car is itself a row of stopped cars, so
      // the NEAREST one keeps changing as they shuffle, and a decision keyed on
      // its identity is re-taken every few steps. Nor freshly every tick. Both
      // produce the same failure, measured at Monza in the `[held]` mode of
      // `probe:blockage`: a car sitting directly behind the obstacle is a
      // hand's width to one side of it, the tie-break flips on that hand's
      // width, and the target offset alternates between +0.3m and -6.7m at the
      // decision rate. The car never commits to either, tracks the average,
      // arrives still on the racing line, and stops.
      //
      // Cars either side of us are still read live below, because the room on
      // the left is exactly what changes while nineteen other cars are making
      // the same decision. It is the SIDE that is latched.
      if (committing) {
        // THE SIDE THIS CAR IS ALREADY ON, unless the road is not there.
        //
        // Choosing purely by which side has more asphalt is wrong and was also
        // measured wrong. A stopped car sits near the middle of the road, so
        // "more asphalt" comes out the same way for every car in the field —
        // and a car already four metres to the right of it is then asked to
        // cross the whole road, in front of it, to reach the side that won by a
        // few centimetres. `roomLimited` correctly refuses to drive that car
        // through the obstacle, so the target it can actually reach is a
        // position two and a half metres away, which is inside
        // `HAZARD_CORRIDOR_M` and therefore still something to brake for.
        const roomIfLeft = halfWidth - block.lateral;
        const roomIfRight = halfWidth + block.lateral;
        const dLat = lateral - block.lateral;
        if (Math.abs(dLat) > BLOCKAGE_SIDE_DEADBAND_M) {
          // Far enough to one side that "the side I am on" means something.
          let side = Math.sign(dLat);
          const roomOurs = side > 0 ? roomIfLeft : roomIfRight;
          const roomOther = side > 0 ? roomIfRight : roomIfLeft;
          // Only cross if the road genuinely is not there on our own side,
          // which is the case that matters at a hairpin.
          if (roomOther > roomOurs + BLOCKAGE_CLEARANCE_M) side = -side;
          this.avoidSide = side;
        } else if (Math.abs(roomIfLeft - roomIfRight) > 1.0) {
          // Squarely behind it: take the side with the road on it.
          this.avoidSide = roomIfLeft > roomIfRight ? 1 : -1;
        } else {
          // Squarely behind it, in the middle of a symmetric road. Go the way
          // the racing line is not, which is where the cars are not.
          this.avoidSide = -Math.sign(this.lineAtNode(track.indexAt(s)) || 1);
        }
      }
      const freeLeft = p.roomLeftM > RACING_ROOM_M + 1.0;
      const freeRight = p.roomRightM > RACING_ROOM_M + 1.0;
      // ...but never into a side somebody else is already using. Taking the
      // wider side regardless is how two cars avoiding the same obstacle end up
      // avoiding it into each other.
      // Nor across to a side with a wall where the road would have to be: better
      // to wait for the cars on the open one.
      if (this.avoidSide > 0 && !freeLeft && freeRight && halfWidth + block.lateral > BLOCKAGE_CLEARANCE_M) this.avoidSide = -1;
      else if (this.avoidSide < 0 && !freeRight && freeLeft && halfWidth - block.lateral > BLOCKAGE_CLEARANCE_M) this.avoidSide = 1;

      // Clear of its bodywork by a margin, measured from where IT is rather
      // than from the centreline, and held inside the white line so that going
      // round a stopped car is not itself a track-limits offence.
      const want = block.lateral + this.avoidSide * BLOCKAGE_CLEARANCE_M;
      this.targetLateral = clamp(want, -halfWidth * 0.92, halfWidth * 0.92);
      return;
    }
    // Past it, or it moved. The next obstacle is a fresh decision.
    this.avoidSide = 0;

    // --- Under a safety car or VSC nobody races.
    //
    // Except for one case that the regulations single out: a car that has been
    // waved past is REQUIRED to unlap itself, and it cannot do that by holding
    // station. "the message 'LAPPED CARS MAY NOW OVERTAKE' will be sent ... to
    // signal to all cars that have been lapped by the leader that they are
    // required to pass the cars on the lead lap and the Safety Car"
    // (2025 Art. 55.14 / 2026 Art. B5.13.4c). So it goes past, off the racing
    // line, while the lead-lap cars hold theirs.
    // The other is a place that is being handed back. Both did as they were told
    // once, one waiting to be passed and one not passing, and stopped.
    if (p.mustUnlap || (p.localYellow && p.ahead?.cedes)) {
      this.setState('OVERTAKE');
      const lineOffset = this.lineAtNode(track.indexAt(s));
      this.targetLateral = clamp(-Math.sign(lineOffset || 1) * halfWidth * 0.6, -halfWidth, halfWidth);
      return;
    }
    if (p.neutralised) {
      this.setState('FOLLOW');
      // "cars on the lead lap must always stay on the racing line unless
      // deviating is unavoidable" while lapped cars come past —
      // Art. 55.14 / B5.13.4c. Off the racing line is precisely where the
      // unlapping cars are, which is why the rule exists.
      this.targetLateral = this.lineAtNode(track.indexAt(s));
      return;
    }

    // --- The safety car has come in, but this car has not yet reached the
    // Line. Racing does not resume until it does — Art. 55.8 / B5.13.2c.
    if (p.holdUntilLine) {
      this.setState('FOLLOW');
      this.targetLateral = this.lineAtNode(track.indexAt(s));
      return;
    }

    const lineOffset = this.lineAtNode(track.indexAt(s));
    const straightS = this.straightLeftS(s, car.speedMs);

    // --- Blue flag: yield, on a straight. Off the line in a corner is where
    // the marbles are and where the car lapping you does not expect you, so
    // into and through one a lapped car keeps to its line and gives way after.
    if (p.slowLap && p.blueFlag) {
      // On a slow lap with a fast one behind: off the line and stay off it until
      // they are by. At this pace there is grip to spare for that in a corner too.
      this.setState('FOLLOW');
      if (p.giveSide !== 0) this.yieldSide = p.giveSide;
      if (this.yieldSide === 0) {
        let line = 0;
        for (let d = 20; d <= 140; d += 30) line += this.lineAtNode(track.indexAt(s + d));
        // Not across the front of them, unless the line is about to go over there.
        this.yieldSide = Math.abs(line) > halfWidth ? -Math.sign(line) : Math.sign(lateral - lineOffset) || 1;
      }
      // Round a hairpin it takes all the lock there is to stay on the line, so it
      // goes nearer to it there, but not over to the other side.
      const aside = Math.min(halfWidth * 0.72, halfWidth - 1.7);
      let bend = 0;
      for (let d = 0; d <= 30; d += 10) bend = Math.max(bend, Math.abs(track.curvature[track.indexAt(s + d)]));
      this.targetLateral = this.yieldSide * (bend > 1 / 45 ? clamp(this.yieldSide * lineOffset, 0.8, aside) : aside);
      return;
    }
    this.yieldSide = 0;
    if (p.blueFlag) {
      this.setState('FOLLOW');
      this.targetLateral = straightS > BLUE_YIELD_STRAIGHT_S
        ? -Math.sign(lineOffset || 1) * halfWidth * 0.72
        : straightS > 0.8 ? lineOffset + this.pathBias : lineOffset;
      return;
    }

    const inPassingZone = track.inPassingZone(s);
    // Anywhere with a straight long enough to do something on.
    const onRun = inPassingZone || track.inDrsZone(s) || straightS > PASS_STRAIGHT_S;

    // One defensive move a straight, so the next corner gives it back.
    if (this.lastPassingZone && !onRun && straightS < 0.4) this.defensiveMoveUsed = false;
    this.lastPassingZone = onRun || (this.lastPassingZone && straightS >= 0.4);

    const ahead = p.ahead;
    const behind = p.behind;
    const prof = this.profile;

    // --- LAUNCH. Off the grid a driver goes straight.
    //
    // Two columns twenty cars long, all steering for the same metre of road in
    // the first second, is not a race start, it is a zip fastener: every car
    // finds another in front of it, lifts, and the back of the grid stops. So
    // the lane the car was parked in is its lane until there is some speed and
    // some road between it and the others, or until the first corner comes.
    if (car.speedMs < 1) { this.launchS = LAUNCH_HOLD_S; this.launchLateral = lateral; }
    if (this.launchS > 0) {
      if (this.straightLeftS(s, Math.max(car.speedMs, 20)) < 1.8) this.launchS = 0;
      else {
        this.setState('FOLLOW');
        this.targetLateral = this.launchLateral;
        // Unless the car in front has not got away, which is what mirrors and
        // the empty half of the road are for.
        const slow = ahead !== null && ahead.closingMs > 2 && Math.abs(ahead.lateral - lateral) < 2.4;
        if (!slow) return;
      }
    }

    // --- DEFEND. Being attacked takes priority over attacking: losing a place
    // costs more than gaining one is worth, and it is what real drivers do.
    // The gap the sim reports is unsigned, so "within 0.8s and not losing more
    // than half a metre a second" described essentially every car in a
    // twenty-car pack for the whole race: eleven cars at a time sat in DEFEND
    // on lap one, all moving off the racing line into each other. A driver
    // defends when someone is genuinely on their gearbox AND genuinely quicker,
    // which is a much narrower condition than that.
    const underAttack =
      behind !== null &&
      behind.gapS < 0.45 &&
      behind.closingMs > 0.6 &&
      // Not against a car in another league. That only costs both of them time.
      behind.closingMs < HOPELESS_CLOSING_MS;

    // Somebody on a slow lap is letting this one by: go, whatever the speeds are just now.
    const invited = ahead !== null && ahead.easy && ahead.limping && !p.slowLap;

    if (underAttack && onRun && !p.localYellow && !invited) {
      this.setState('DEFEND');
      // Take the inside line for the corner ahead, denying the attacker the
      // apex. Which side is "inside" depends on which way the next corner goes.
      const nextCurve = this.upcomingCurvature(s, 160);
      let defensive: number;
      if (Math.abs(nextCurve) > 1 / 900) {
        // Inside of a left-hander is the left of the track.
        // Curvature is positive to the right and lateral positive to the left,
        // so the inside is the side the curvature is NOT signed for.
        defensive = -Math.sign(nextCurve) * halfWidth * 0.55 * prof.defenceCommitment;
      } else {
        // On a pure straight, cover the side the attacker is using.
        defensive = Math.sign(behind.lateral || 1) * halfWidth * 0.4 * prof.defenceCommitment;
      }

      // One change of direction only. If the move is already made, hold it. And
      // none at all once they are half alongside: that road is theirs.
      const alongside = behind.gapM < 6.5 && Math.abs(behind.lateral - lateral) > 1.4;
      if (this.defensiveMoveUsed || alongside || straightS < 1.6) {
        this.targetLateral = lineOffset + this.pathBias;
      } else {
        if (Math.abs(defensive - lineOffset) > halfWidth * 0.18) this.defensiveMoveUsed = true;
        this.targetLateral = clamp(defensive, -halfWidth * 0.8, halfWidth * 0.8);
      }
      return;
    }

    // --- OVERTAKE. Requires a real opportunity: close enough, actually
    // catching, and somewhere a pass is physically possible.
    if (ahead !== null) {
      // A car in trouble, or one being caught hand over fist, is passed wherever
      // there is road to do it on. Queueing behind it is how one damaged car
      // used to hold up the whole field for a lap.
      const quick = ahead.limping || ahead.closingMs > QUICK_CLOSING_MS;
      const withinRange = ahead.gapS < prof.overtakeThresholdS || (invited && ahead.gapM < 25) ||
        (quick && ahead.gapM < Math.max(ahead.closingMs * QUICK_LOOK_S, 15));
      const catching = ahead.closingMs > 0.4 || (invited && ahead.gapM < 25);
      // On a slow lap there is nobody to race.
      const canPass = ahead.easy || p.slowLap ? ahead.limping : onRun || quick;

      // A pass needs somewhere to put the car. Both tests below are about the
      // TARMAC — how much road is left on each side of the car being passed —
      // and neither of them ever asked whether a third car was standing in it,
      // which is how a driver ends up committing to a move into an occupied
      // gap and then having to complete it or crash.
      const freeLeft = p.roomLeftM > RACING_ROOM_M + 1.0;
      const freeRight = p.roomRightM > RACING_ROOM_M + 1.0;

      // ...and enough straight to finish it. Already pulled out, a driver sees it
      // through; still tucked in behind, they wait for the next one.
      const committed = this.state === 'OVERTAKE' && this.overtakeTargetIndex === ahead.index;
      const clearOf = Math.abs(lateral - ahead.lateral) > 1.9;
      // How long a move takes depends on how much quicker you are.
      const needS = quick
        ? clamp((ahead.gapM + 10) / Math.max(ahead.closingMs, 1), 0.9, 2.2) : 2.2;
      const roomToFinish = straightS > (committed ? 0.9 : needS) || ahead.limping;

      if (withinRange && (catching || committed) && canPass && !p.localYellow &&
          (freeLeft || freeRight) && (roomToFinish || clearOf)) {
        this.setState('OVERTAKE');
        if (!roomToFinish) {
          // Alongside into the corner: hold the lane, both cars get round.
          this.targetLateral = lineOffset + this.pathBias;
          return;
        }
        if (this.overtakeTargetIndex !== ahead.index) {
          this.overtakeTargetIndex = ahead.index;
          // Pick the side with more room, biased away from the car ahead.
          const theirSide = Math.sign(ahead.lateral || lineOffset || 1);
          const roomIfLeft = halfWidth - Math.max(0, ahead.lateral);
          const roomIfRight = halfWidth + Math.min(0, ahead.lateral);
          this.overtakeSide = roomIfLeft > roomIfRight ? 1 : -1;
          // Never pick the side they are already hugging.
          if (this.overtakeSide === theirSide && Math.abs(ahead.lateral) > halfWidth * 0.3) {
            this.overtakeSide = -theirSide;
          }
        }
        // ...and never the side somebody else is already using. Choosing by
        // available tarmac alone put two cars into the same piece of road on
        // lap one at every circuit with a wide run to turn one.
        if (this.overtakeSide > 0 && !freeLeft) this.overtakeSide = -1;
        else if (this.overtakeSide < 0 && !freeRight) this.overtakeSide = 1;

        if (ahead.aside !== 0) this.overtakeSide = -ahead.aside;
        if (ahead.limping) {
          // Round it by a car's width and a bit, whatever the road is doing.
          this.targetLateral = clamp(ahead.lateral + this.overtakeSide * LIMPING_CLEARANCE_M,
            -halfWidth * 0.88, halfWidth * 0.88);
          return;
        }
        // Offset far enough to be clearly alongside, not just nudging.
        const offset = this.overtakeSide * Math.min(halfWidth * 0.68, Math.abs(lineOffset) + 3.4);
        this.targetLateral = clamp(offset, -halfWidth * 0.85, halfWidth * 0.85);
        return;
      }

      // --- FOLLOW. Stuck behind with no opportunity: hold a sensible gap and
      // keep the tires alive rather than burning them in dirty air.
      if (ahead.gapS < prof.followDistanceS * 2.2) {
        this.setState('FOLLOW');
        this.overtakeTargetIndex = -1;
        // Sit slightly offset for cleaner air and a better run onto the
        // straight — but only where there is room to do it. Stepping a metre
        // off the line in the middle of a corner spends grip the corner needs,
        // and in a pack it is how cars end up in the gravel on lap one.
        const side = Math.sign(lineOffset || 1);
        this.targetLateral = inPassingZone
          ? clamp(lineOffset - side * 1.1, -halfWidth * 0.8, halfWidth * 0.8)
          : lineOffset;
        return;
      }
    }

    // --- Default: the racing line.
    this.setState('LINE_FOLLOWER');
    this.overtakeTargetIndex = -1;
    this.targetLateral = lineOffset;
  }


  /**
   * Limits how fast the steering may change. Full lock takes ~0.22s at rest.
   *
   * The rate is a ROAD-WHEEL angular rate converted to input units, not a rate
   * on the input itself. Those are the same thing only at a standstill, and
   * capping the input rate meant the AI's real steering rate was whatever
   * fraction of lock the rack happened to allow — so every past attempt to gear
   * the rack for the front tire also silently halved how fast the AI could turn
   * the wheel, made the cars run wide everywhere, and was reverted as a failure.
   *
   * `schedule` carries the same speed taper the rest of the feedback path uses,
   * because this limit was measured with it in the loop. The point is not to
   * change the AI's behaviour — it is to make that behaviour independent of the
   * rack ratio, which is a separate design choice.
   */
  private slewSteer(target: number, dt: number, radPerInput = 0.42, schedule = 1): number {
    // 1.9 rad/s at the road wheel — centre to full lock in a little over 0.2s,
    // which is about as fast as hands actually move.
    const RATE_RAD_PER_S = 1.9 * schedule;
    // Clamped so the very small rack ratios at top speed cannot turn this into
    // an instantaneous input step the tires could never follow.
    const maxDelta = Math.min(RATE_RAD_PER_S / Math.max(radPerInput, 0.06), 14) * dt;
    const d = target - this.lastSteer;
    this.lastSteer += d > maxDelta ? maxDelta : d < -maxDelta ? -maxDelta : d;
    return clamp(this.lastSteer, -1, 1);
  }

  /**
   * Control while off the track or spun.
   *
   * The normal controller cannot rescue a stopped car: it aims at a point far up
   * the track, which from a standstill facing the wrong way produces a steering
   * command that does nothing. Recovery instead aims at the nearest point on the
   * racing surface, applies enough throttle to actually move on a low-grip
   * surface, and reverses when the car is pointing the wrong way.
   */
  private driveRecovery(dt: number, car: VehiclePhysics, s: number, lateral: number): void {
    const track = this.track;
    const c = this.controls;
    const speed = car.speedMs;
    c.reverse = false;
    this.reseatPath = true;

    // Aim at the racing line ahead. The look-ahead scales with speed for the same
    // reason it does in normal driving: a fixed short target at 120km/h demands a
    // steering angle the tires cannot deliver, and the car simply spins.
    const lookAhead = clamp(18 + speed * 0.55, 20, 60);
    track.racingLineAt(s + lookAhead, this.lookAheadPoint);
    const dx = this.lookAheadPoint.x - car.position.x;
    const dz = this.lookAheadPoint.y - car.position.y;
    const desired = Math.atan2(dx, dz);
    const err = wrapAngle(desired - car.heading);

    const facingBackwards = Math.abs(err) > 1.9;

    // --- Getting unstuck ---------------------------------------------------
    // A car that has stopped is the most destructive thing that can happen to a
    // race: it holds a local yellow, which keeps the safety car out, which stops
    // anybody ever completing the distance.
    //
    // This branch used to set `throttle = 0` and `brake = 0.3`, with a comment
    // saying "the only way out is to reverse" — but it never set the reverse
    // control, so the car simply sat there for the rest of the session. At
    // Monaco the lead car did exactly that on its first lap every single time,
    // which is why that circuit never recorded a lap at all.
    if (speed < 2.5) this.stallTimer += dt; else this.stallTimer = 0;
    if (this.reverseTimer <= 0 && this.stallTimer > 1.0) {
      this.reverseTimer = facingBackwards ? 2.6 : 1.4;
      this.stallTimer = 0;
    }

    if (this.reverseTimer > 0 && speed < 9) {
      this.reverseTimer -= dt;
      // Back up under power, steering to swing the nose toward the track. A
      // reversing car rotates the opposite way for a given lock, hence the sign
      // flip against the forward case below.
      c.reverse = true;
      c.throttle = 0.85;
      c.brake = 0;
      c.steer = this.slewSteer(clamp(err * 1.3, -1, 1), dt);
      c.gearRequest = 0;
      c.drsRequested = false;
      c.ersMode = 'harvest';
      c.pitLimiter = false;
      this.smoothedLateral = lateral;
      return;
    }
    this.reverseTimer = 0;

    if (speed > 14) {
      // Still carrying real speed. If the car is sideways, the first job is to
      // catch it, and you catch a slide by steering toward where the car is
      // actually travelling — not toward where you want to go. Only once the nose
      // is pointing along the velocity vector does aiming at the track make sense.
      const travelHeading = Math.atan2(car.velocity.x, car.velocity.y);
      const slideAngle = wrapAngle(travelHeading - car.heading);

      if (Math.abs(slideAngle) > 0.25) {
        c.steer = this.slewSteer(clamp(-slideAngle * 1.6, -1, 1), dt);
        c.throttle = 0;
        c.brake = clamp01((speed - 18) / 40) * car.brakeLimitFraction * 0.5;
      } else {
        // Under control: gentle correction back toward the road. An aggressive
        // gain here is what turns a small excursion into a spin.
        c.steer = this.slewSteer(clamp(-err * 0.55, -0.75, 0.75), dt);
        c.brake = clamp01((speed - 22) / 30) * car.brakeLimitFraction * 0.7;
        c.throttle = 0;
      }
    } else {
      // Slow and roughly pointing the right way: drive back onto the road.
      const offTrack = Math.abs(lateral) > track.halfWidthAt(s);
      c.steer = this.slewSteer(clamp(-err * 1.1, -1, 1), dt);
      c.brake = 0;
      const wantSpeed = offTrack ? 16 : 28;
      c.throttle = speed < wantSpeed
        ? Math.min(clamp01(0.6 - Math.abs(err) * 0.15), car.tractionLimitFraction * 1.05)
        : 0.2;
    }

    c.gearRequest = 0;
    c.drsRequested = false;
    c.ersMode = 'harvest';
    c.pitLimiter = false;
    this.smoothedLateral = lateral;
  }

  /**
   * Linearly interpolated sample of a per-node track array.
   *
   * The track is stored every three metres and `indexAt` floors, so reading
   * `lineOffset[indexAt(s)]` gives a staircase. For rendering that is
   * invisible; for a control loop it is not. In a 13m-radius hairpin the
   * centreline heading changes 0.23 radians between adjacent nodes, so the
   * cross-track error the controller measures is a sawtooth riding on top of
   * the real signal — and the controller faithfully steers against it.
   * Interpolating costs two array reads and removes the whole effect.
   */
  private sample(arr: Float32Array, s: number): number {
    const { length, count } = this.track;
    let u = s / length;
    u -= Math.floor(u);
    u *= count;
    const i0 = Math.floor(u);
    const f = u - i0;
    const i1 = i0 + 1 >= count ? 0 : i0 + 1;
    return arr[i0] * (1 - f) + arr[i1] * f;
  }

  /**
   * The line to drive at `s`, blended between the dry line and the wet one.
   *
   * EVERY read of the racing line in this controller goes through here or
   * through `lineCurvAt`, and that is deliberate. The steering is a curvature
   * feedforward plus a cross-track error against a target, and if those two
   * were blended by different amounts — or one blended and one not — the car
   * would feed forward for a corner it is not taking. That failure is silent
   * and looks exactly like a badly tuned controller.
   *
   * On a dry track `lineAvoidance` is zero and both of these are byte-for-byte
   * the old behaviour: `lineOffsetAt` returns early.
   */
  private lineAt(s: number): number {
    const a = this.lineAvoidance;
    if (a <= 0) return this.sample(this.track.lineOffset, s);
    return this.sample(this.track.lineOffset, s)
      + (this.sample(this.track.wetLineOffset, s) - this.sample(this.track.lineOffset, s)) * a;
  }

  /** The curvature of that same line. Blended with the same weight. */
  private lineCurvAt(s: number): number {
    const a = this.lineAvoidance;
    if (a <= 0) return this.sample(this.track.lineCurvature, s);
    return this.sample(this.track.lineCurvature, s)
      + (this.sample(this.track.wetLineCurvature, s) - this.sample(this.track.lineCurvature, s)) * a;
  }

  /** Where the car means to be at `s`: the line, plus its offset, on the road. */
  private pathAt(s: number): number {
    const edge = this.track.halfWidthAt(s) - 1.05;
    // Wheel to wheel, the line is not ours to follow: hold the lane.
    if (this.pinned) return clamp(this.pinnedLateral, -edge, edge);
    return clamp(this.lineAt(s) + this.pathBias, -edge, edge);
  }

  /** Curvature of that path, positive to the LEFT. */
  private pathCurvLeft(s: number): number {
    if (this.pinned) {
      const c = this.track.curvature;
      const kc = -(this.sample(c, s) + this.sample(c, s - 5) + this.sample(c, s + 5)) / 3;
      return kc / Math.max(1 - this.pathAt(s) * kc, 0.3);
    }
    // A curve parallel to the line, which has an exact answer, plus whatever the
    // edge of the road bends it by where the offset runs out of tarmac.
    const H = 10;
    const k = -this.lineCurvAt(s);
    const d = this.pathAt(s) - this.lineAt(s);
    const bend = (this.pathAt(s + H) - this.lineAt(s + H) - 2 * d
      + this.pathAt(s - H) - this.lineAt(s - H)) / (H * H);
    return k / Math.max(1 - d * k, 0.3) + bend;
  }

  /**
   * Seconds of straight road left before the next corner, on the line.
   * What a driver weighs before pulling out: is there room to finish the move.
   */
  private straightLeftS(s: number, speed: number): number {
    const v = Math.max(speed, 20);
    const kCorner = 14 / (v * v);
    const track = this.track;
    for (let d = 10; d < v * 4.5; d += 12) {
      if (Math.abs(track.lineCurvature[track.indexAt(s + d)]) > kCorner) return d / v;
    }
    return 4.5;
  }

  /** Node-indexed form, for the decision layer which works in nodes. */
  private lineAtNode(i: number): number {
    return this.track.lineOffsetAt(i, this.lineAvoidance);
  }

  /**
   * A lateral target, clamped to the road that is actually free.
   *
   * The clamp is one-sided per side and measured from where the car IS, not from
   * where the line is, which is what makes it behave like a driver rather than
   * like a rule. A car with four metres of room to its left may move up to four
   * metres left and no further, so a move across the circuit proceeds as far as
   * it can, stops at the other car, and continues the moment the space opens.
   * The alternative — refusing the move outright while anything is there — is
   * how an AI ends up parked on the wrong line for half a lap.
   *
   * Negative room means the cars are already inside racing room of each other,
   * in which case the clamp pushes the target AWAY. That is the "do not
   * converge" half of the obligation: two cars side by side through a corner may
   * touch and that is racing, but neither of them may be the one steering into
   * the other.
   */
  private roomLimited(
    want: number, lateral: number, p: AIPerception, inLane: boolean,
  ): number {
    // Not in the pit lane. Down there the driver does not choose a line at all:
    // the lane is single file between a wall and the garages, and `updatePitLane`
    // owns the car's lateral placement outright — it drags the car onto the lane
    // offset, or across to the working lane and its box, at a rate of its own.
    // An AI steering for a room-limited target while the engine drags it
    // somewhere else is two hands on the same wheel, and the car loses. Measured
    // at Austin, where the boxes sit off the fast lane so a serviced car really
    // is three metres to one side of the queue: the cars behind steered away
    // from it, fought the drag, burned their grip budget sideways, and a third
    // of the field spent the race stationary in the pit lane. Twenty-four
    // car-laps of a hundred simply never happened.
    if (inLane) return want;
    const left = p.roomLeftM - LANE_ROOM_M - this.squeezeLeftMs * SQUEEZE_LOOK_S;
    const right = p.roomRightM - LANE_ROOM_M - this.squeezeRightMs * SQUEEZE_LOOK_S;
    if (left === Infinity && right === Infinity) return want;
    const capLeft = lateral + left;
    const capRight = lateral - right;
    // Squeezed from both sides — a three-wide moment. There is no legal target,
    // so split the difference and stay where the least contact is.
    if (capRight > capLeft) return (capRight + capLeft) * 0.5;
    return clamp(want, capRight, capLeft);
  }

  /** Largest curvature within `distance` metres ahead. Signs the corner. */
  private upcomingCurvature(s: number, distance: number): number {
    const track = this.track;
    const step = 12;
    let peak = 0;
    for (let d = 20; d <= distance; d += step) {
      const k = track.lineCurvature[track.indexAt(s + d)];
      if (Math.abs(k) > Math.abs(peak)) peak = k;
    }
    return peak;
  }

  // =========================================================================
  // Control
  // =========================================================================

  private driveTowardTarget(
    dt: number,
    car: VehiclePhysics,
    s: number,
    lateral: number,
    p: AIPerception,
  ): void {
    if (this.state === 'RECOVER') {
      this.driveRecovery(dt, car, s, lateral);
      return;
    }
    const track = this.track;
    const prof = this.profile;
    const c = this.controls;
    const spec = car.spec;
    const speed = Math.max(car.speedMs, 0.5);
    c.reverse = false;

    // In the pit lane, and here on the driver's own terms rather than the
    // engine's: the state machine is what decides whether this car is using the
    // lane, and a car that merely happens to be passing the pits at racing speed
    // is not in it.
    const inLane = (this.state === 'PIT_APPROACH' || this.state === 'PIT_EXIT') &&
      this.isInPitLane(s);

    // What the brakes can do, right now. Computed here rather than down in the
    // braking section because the traffic rules below are expressed in the same
    // currency — a car's safe following speed is a fact about its brakes — and
    // the braking section reads them a second time unchanged.
    const mass = car.totalMassKg;
    const tireGrip = car.tyreGripNow;
    const dragForceN = spec.cdBase * speed * speed;
    const gripLimitN =
      spec.baseMu * tireGrip *
      (mass * 9.81 + spec.clBase * car.dirtyAirDownforceMult * speed * speed);
    // Not the whole circle: a braking zone is never perfectly straight and the
    // pedal is modulated rather than stamped.
    const brakeForceAvailN = Math.min(spec.maxBrakeForceN, gripLimitN * BRAKING_GRIP_SHARE);
    const decelAvail = (brakeForceAvailN + dragForceN) / mass;

    // Move toward the target offset at a rate the car can actually achieve.
    // Snapping the target would produce a steering step change the tires cannot
    // follow, and the car would simply slide.
    //
    // The target is filtered through the road that is actually free first. A
    // driver moving across the circuit looks before they go; this controller
    // used to move to wherever the state machine wanted regardless of what was
    // there, which is the whole of the race-start complaint — a car on the right
    // of the grid heading for a racing line on the left drove through anything
    // in between, because nothing in the path from `targetLateral` to the
    // steering command ever mentioned another car.
    // AVOID moves at the committed rate for the same reason OVERTAKE does: the
    // move has to be finished before the car gets there, and there is less road
    // to do it in than a pass has.
    const lateralRate =
      this.state === 'OVERTAKE' || this.state === 'DEFEND' || this.state === 'AVOID' ? 3.2 : 2.0;
    this.smoothedLateral =
      damp(this.smoothedLateral,
        this.roomLimited(this.targetLateral, lateral, p, inLane), lateralRate, dt);

    // --- Steering ----------------------------------------------------------
    // Decide the lateral acceleration, then ask the front tyres for it.
    //
    // The controller this replaced produced a wheel ANGLE and pushed it through
    // the rack taper. Whether that angle was before or past the front tyre's
    // peak was somebody else's problem, so in every quick corner the front
    // scrubbed past its peak, the car ran wide, and the margins that hid it cost
    // twenty seconds a lap. This one works in the unit the tyre works in.
    const satisfied = this.steerForPath(dt, car, s, lateral, p, inLane);

    // Slow random drift in a driver's pace, so laps are not identical.
    this.formNoise = damp(this.formNoise, this.rng.gaussian(0, 0.006), 0.35, dt);

    // One function computes the speed this driver will attempt at any point on
    // the track, and BOTH the current target and the braking scan below go
    // through it.
    //
    // Keeping them consistent is essential. When the scan targeted the raw
    // reference profile while the car actually tried to hold a margin-reduced
    // speed, the AI braked for a speed ~19% higher than it then attempted, so it
    // arrived at every corner too fast, tried to shed the difference mid-corner
    // while already using its grip to turn, exceeded the friction circle, and
    // spun. Every tight corner on the lap ended in the gravel.
    let targetSpeed = this.speedTargetAt(car, s, p);
    let limiterMs = 0;
    /** Road there is to lose too much speed in, m. */
    let shedOverM = 30;

    // Off-line and near the edge: the road remaining is not the road the profile
    // assumed, so back off rather than arriving at the barrier at the limit.
    // The threshold has to sit OUTSIDE the racing line itself. The solved line
    // runs at (halfWidth - 1.95) metres from the centre at an apex, which on
    // every circuit in the calendar is between 0.70 and 0.74 of the half-width
    // — so this fired at every single apex and cut the corner speed by up to a
    // quarter for a car that was exactly where it was supposed to be. That one
    // off-by-a-little threshold was most of the AI's missing pace.
    const halfW = track.halfWidthAt(s);
    if (Math.abs(lateral) > halfW * 0.88) {
      targetSpeed *= lerp(1, 0.85, clamp01((Math.abs(lateral) / halfW - 0.88) / 0.16));
    }

    // --- Fuel ---------------------------------------------------------------
    // Lift and coast. A pace scale rather than a throttle cap, because the
    // saving comes from arriving at the braking point slower and not from
    // feathering the pedal on the straight, and because a pace scale composes
    // with every bound below it — a car saving fuel behind a safety car is
    // already under the neutralised limit and this changes nothing.
    //
    // It is 1 for almost every car in almost every race. When it is not, the
    // alternative is not a slow car, it is a stopped one: see `FuelPlan.ts`.
    targetSpeed *= p.fuelPaceScale;
    targetSpeed = Math.min(targetSpeed, p.pitExitCapMs);
    // Past somebody on a slow lap, and so off the line: not at the speed the line allows.
    if (this.state === 'OVERTAKE' && p.ahead?.easy) {
      for (let d = 0; d <= 60; d += 10) {
        const k = Math.abs(track.curvature[track.indexAt(s + d)]);
        targetSpeed = Math.min(targetSpeed, Math.sqrt(OFF_LINE_G / Math.max(k, 1e-4) + 2 * 9 * d));
      }
    }

    // --- Yellow flags ------------------------------------------------------
    // Two different instructions, so two different lifts.
    //
    // Single waved yellow: "must reduce their speed and be prepared to change
    // direction ... expected to have braked earlier and/or discernibly reduced
    // speed in the relevant marshalling sector" (2025 Art. 26.1a / 2026 Art.
    // B1.8.4a). Double waved yellow: "reduce your speed significantly ... and
    // be prepared to change direction or stop" (Art. 26.1b / B1.8.4b; ISC
    // Appendix H Art. 2.5.5b) — the hazard is blocking the track, or there are
    // marshals standing on it.
    //
    // The two factors below are a MODELLING CHOICE, not a regulation. The FIA
    // publishes no numeric lift for either flag; the standard is qualitative
    // and judged by the stewards. What the regulations do fix is the ORDERING —
    // a double yellow must be a bigger lift than a single, and both must be
    // discernible — and that is what these encode. A car that is already slow
    // for a corner is not asked to slow further.
    if (!p.neutralised && p.yellowLevel > 0) {
      targetSpeed *= p.yellowLevel === 2 ? YELLOW_LIFT_DOUBLE : YELLOW_LIFT_SINGLE;
    }

    // Neutralised: obey the delta.
    //
    // Note that the regulation's obligation is to stay above the minimum time
    // "at least once in each marshalling sector" (Art. 55.7 and 56.5 /
    // B5.13.2b and B5.12.2b) rather than to hold a speed continuously — race
    // control times the sectors and penalises the ones done too quickly. The AI
    // satisfies that by simply running at the delta pace, which is what a real
    // driver does because it is the easy way to stay legal.
    if (p.neutralised && p.neutralisedTargetMs > 0) {
      // The cap and the scale come from `NeutralisedLimiter`, which is the same
      // function `RaceEngine` runs for the PLAYER. That sharing is the point:
      // "under safetycar and flags and everything every car has to follow the
      // speedlimit" is one rule, and nineteen cars obeying a rule the twentieth
      // is not held to is not that rule.
      //
      // The limit is applied as a CAP and a SCALE, never as a target the car is
      // asked to reach. Raising the target directly looks equivalent and is
      // catastrophic: it overrides the cornering limit computed from the car's
      // own grip, so a car told to close a ten-car-length gap tried to take
      // Monaco's hairpin at safety car pace and went straight on. Monaco's
      // off-track count doubled and the field spread went from 89 seconds to
      // 268 the moment this was a max() instead of a min().
      //
      // The gap that decides whether this car is catching up is the gap to
      // whatever is in front of it IN THE QUEUE, which for the leader is the
      // safety car itself. Reading only `ahead` left the leader with no reason
      // to close on a car it could not see: it cruised at the queue pace while
      // the safety car ran away from it, and the whole train behind stayed
      // strung out because the front of it never arrived.
      const limit = neutralisedLimit(
        p.neutralisedTargetMs,
        p.neutralisedScale,
        p.neutralisedCatchUpMult,
        p.queueGapM,
        p.queueAheadM,
        p.mustUnlap,
        UNLAP_PACE_MULT,
      );
      // The limit where the car IS is not enough of it. A driver who reads only
      // that arrives at every corner at the straight's speed and brakes when the
      // corner has begun: the field did Monaco's at 65 km/h with a limit of 36,
      // and drove past the player, who was held to it. So it is planned, by the
      // function that holds the player.
      const { ceilingMs } = neutralisedPlan(speed, (d) => this.speedTargetAt(car, s + d, p), limit);
      // From the speed the car has when the boards come on, and down at the rate
      // the player's limiter manages. All of it at once is a full stop from 270
      // with nineteen cars behind, and at Suzuka five of them hit each other.
      this.neutralMs = Math.max(ceilingMs, (this.neutralMs || Math.max(speed, ceilingMs)) - NEUTRAL_ARRIVAL_MS2 * dt);
      targetSpeed = Math.min(targetSpeed, this.neutralMs);
      // ...and held by the limiter in the car, like the player's.
      if (!inLane) limiterMs = this.neutralMs;

      // STATION-KEEPING, from the same shared rule the player's assist uses.
      // Measured at a wet Monza before it existed, the leader's gap to the
      // safety car swung between 48 and 630 metres for two full safety car
      // laps: everybody was obeying a pace and nobody was driving to a queue.
      //
      // The floor for "the thing in front has stopped racing" has to scale with
      // the neutralised pace: a queue genuinely does crawl through a chicane,
      // and the racing-speed threshold would switch station-keeping off exactly
      // where it is needed most.
      targetSpeed = Math.min(targetSpeed, queueHoldMs(
        p.queueAheadM, p.queueAheadSpeedMs, p.queueGapM,
        Math.min(NO_PASS_MIN_AHEAD_MS, p.neutralisedTargetMs * 0.25),
      ));

      // And nobody drives past the safety car. The overtaking ban runs from the
      // moment it is deployed (Art. 55.8 / B5.13.2c) and it is not limited to
      // the other F1 cars — the queue forms up BEHIND the safety car, which is
      // the whole of Art. 55.7 / B5.13.2b.
      if (p.safetyCarAheadM >= 0 && p.safetyCarAheadM < SC_HOLD_M) {
        const t = clamp01(p.safetyCarAheadM / SC_HOLD_M);
        targetSpeed = Math.min(targetSpeed, p.safetyCarSpeedMs * lerp(0.2, 1, t));
      }
    }

    this.controls.speedLimitMs = limiterMs;
    if (!limiterMs) this.neutralMs = 0;

    // NOBODY PASSES.
    //
    // "no driver may overtake another F1 Car on the track" from the moment the
    // safety car is deployed until they pass the Line after it has come in
    // (Art. 55.8 / B5.13.2c), identically under the VSC (Art. 56.5 / B5.12.2b),
    // and under a waved yellow (ISC Appendix H Art. 2.5.5b). `localYellow` is
    // exactly that set of conditions.
    //
    // The state machine already refuses to enter OVERTAKE under any of them,
    // and that turned out to be worth very little: measured over a staged
    // deployment, 140 passes were completed under the VSC and 55 under the
    // safety car, because a car that is simply quicker than the one in front
    // does not need an overtaking STATE to drive past it. What stops it is not
    // being allowed to close the last few metres.
    //
    // The taper reaches 1 at the hold distance, which is what stops it
    // compounding down the queue — a car sitting at the hold distance targets
    // exactly the speed of the car in front, not a fraction of it. An earlier
    // version targeted 92% of the car ahead unconditionally; over nineteen cars
    // that is a factor of five, and the back of the train crawled at 65 km/h.
    if (p.localYellow && !p.mustUnlap && p.ahead !== null && !p.ahead.cedes &&
        p.ahead.gapM < NO_PASS_HOLD_M &&
        // You do not queue behind a car that has stopped racing. A driver going
        // round a spun or crawling car is not overtaking it in any sense a
        // steward recognises, and refusing to would park the entire field
        // behind the incident the flag is there to warn about.
        //
        // Stopped for WHERE IT IS, though. A round of Monaco at VSC pace has
        // half its corners under 50 km/h, and three cars drove round the player
        // in them as if they were a wreck.
        p.ahead.speedMs > this.stoppedBelowMs(car, s + p.ahead.gapM, p)) {
      const t = clamp01(p.ahead.gapM / NO_PASS_HOLD_M);
      const hold = p.ahead.speedMs * lerp(0.55, 1, t);
      if (hold < targetSpeed) {
        targetSpeed = hold;
        // In thirty metres is too late at a walking pace: it rolled past.
        if (speed < 20) shedOverM = clamp(p.ahead.gapM, 4, 30);
      }
    }

    // Pit lane speed limit, and the stop in the box.
    if (this.state === 'PIT_APPROACH' || this.state === 'PIT_EXIT') {
      const pit = track.def.pitLane;
      const inLane = this.isInPitLane(s);
      const limitMs = pitLimiterSetpointMs(pit);

      // Arm the limiter just BEFORE the line, not on it. The button is pressed
      // on the approach in a real car, and engaging it on the same step the car
      // crosses the line loses the race between "am I in the pit lane" and "was
      // I speeding when I got here" — which race control judges on that step.
      const toEntryNow = loopDelta(s, pit.entryS, track.length);
      c.pitLimiter = inLane ||
        (this.state === 'PIT_APPROACH' && toEntryNow >= 0 && toEntryNow < PIT_LIMITER_ARM_M);

      if (inLane) {
        targetSpeed = Math.min(targetSpeed, limitMs);
      } else if (this.state === 'PIT_APPROACH') {
        // Brake for the pit entry so the car crosses the line AT the limit.
        //
        // Without this the AI carried racing speed all the way to the entry and
        // arrived in the pit lane at 270 km/h, because the limiter only comes on
        // once the car is already inside. Every stop therefore began with a
        // drive-through penalty for pit lane speeding, and the car was still
        // doing three times the limit when it reached its box.
        if (toEntryNow >= 0 && toEntryNow < PIT_ENTRY_SCAN_M) {
          const vAtLine = limitMs * PIT_ENTRY_TARGET_SHARE;
          const d = Math.max(toEntryNow - PIT_ENTRY_SETTLE_M, 0);
          targetSpeed = Math.min(
            targetSpeed,
            Math.sqrt(vAtLine * vAtLine + 2 * pitEntryDecelMs2(car) * d),
          );
        }
      }

      // Slow to a standstill on the box. A square-root profile is simply the
      // constant-deceleration solution v = sqrt(2 a d), so the car sheds speed
      // smoothly down the lane and arrives at zero on the mark rather than
      // stamping on the brakes at the last metre.
      if (p.pitBoxAheadM >= 0) {
        targetSpeed = Math.min(targetSpeed, Math.sqrt(2 * PIT_BOX_DECEL_MS2 * p.pitBoxAheadM));
      }
    } else {
      c.pitLimiter = false;
    }

    // Following: hold a comfortable gap rather than sitting in dirty air. This
    // is the driver's PREFERENCE — how close they like to run — and it is a
    // per-driver number in seconds because that is how a driver thinks about it.
    //
    // Note that `ahead` can no longer be a car that has STOPPED: this bound is
    // `ahead.speedMs` times a shade under one, so a stationary car in front
    // makes it a target speed of zero — a comfort preference expressed as a
    // hard stop, which no amount of steering round the obstacle escapes because
    // it never asks where either car is across the road. That exclusion is made
    // once, in `RaceEngine.buildPerception`, along with the two other rules that
    // had the same failure. The floor underneath (`hazard`, below) is the bound
    // that actually keeps this car out of the back of that one, it is
    // corridor-filtered, and it is not going anywhere.
    if (p.ahead !== null && this.state !== 'OVERTAKE') {
      // With a straight in hand a driver tucks up into the tow for a run at it.
      const run = !p.localYellow && !p.blueFlag && this.straightLeftS(s, speed) > PASS_STRAIGHT_S;
      const desiredGapM = Math.max(6, (run ? Math.min(prof.followDistanceS, TOW_GAP_S)
        : prof.followDistanceS) * speed);
      if (p.ahead.gapM < desiredGapM) {
        // Metres a second, not a share of the speed. A share compounds: twenty
        // cars each asking for 78 per cent of the car in front is a target of
        // nought by the back of the queue, and a gap only needs a gentle opening
        // rate to come back. And only behind a car that is in front: one in the
        // other lane is not something to drop back from.
        const deficit = 1 - clamp01(p.ahead.gapM / Math.max(desiredGapM, 1));
        const inFront = clamp01((HAZARD_CORRIDOR_M + 0.6 - Math.abs(p.ahead.lateral - lateral)) / 0.8);
        if (inFront > 0 && !isAlongside(p.ahead.gapM, p.ahead.lateral - lateral)) {
          // Its speed when it was where we are: it is already braking for the
          // corner we have yet to reach, and slowing as soon as it does opens the
          // gap by a car's length at every corner, for every car in the queue.
          const here = track.targetSpeed[track.indexAt(s)];
          const there = track.targetSpeed[track.indexAt(s + p.ahead.gapM)];
          const then = p.ahead.speedMs * clamp(here / Math.max(there, 1), 1, 2);
          targetSpeed = Math.min(targetSpeed,
            then - deficit * inFront * Math.min(FOLLOW_OPEN_MS, p.ahead.speedMs * 0.22)
            + (1 - inFront) * 20);
        }
      }
    }

    // --- The floor underneath all of that -----------------------------------
    //
    // A preference is not a guarantee, and the gap above is only a preference:
    // it is a fraction of a second of travel, it is scaled by how brave the
    // driver is, and — the part that made it useless — it says nothing about
    // whether the gap can still be SHED. At 80 m/s a 0.6s preference is 48
    // metres and the car needs 107 to stop. The preference was satisfied the
    // whole way into the accident.
    //
    // So underneath it sits a hard bound with no opinion in it: the fastest this
    // car can be going and still wash the difference off before it reaches the
    // one in front. It applies in EVERY state including OVERTAKE, because a
    // driver committed to a pass is still responsible for not driving into the
    // car being passed, and it applies to the corridor-filtered `hazard` rather
    // than to `ahead`, so a car already alongside and clear of us is not
    // something we brake for.
    //
    // In clean air the bound is hundreds of metres per second and binds nothing.
    // That is the design: this is not a caution term, it is a floor.
    let hz = p.hazard;
    // The corridor asks who is in front of us NOW. Into a corner that is the
    // wrong moment: a car ahead on the inside is not in our way until the line
    // we are both turning onto brings us together at the apex. If our path at
    // the point where they are runs through them, they are in front of us.
    if (hz === null && !inLane && p.ahead !== null && p.ahead.gapM < speed * 0.6 &&
        p.ahead.speedMs > NO_PASS_MIN_AHEAD_MS) {
      const meet = s + p.ahead.gapM + p.ahead.speedMs * 0.5;
      if (Math.abs(this.pathAt(meet) - p.ahead.lateral) < 2.2 &&
          Math.abs(this.pathAt(meet) - lateral) > 1) hz = p.ahead;
    }
    // Much slower and no way by before the line comes back over to it.
    if (!inLane && p.ahead?.easy && !p.ahead.limping && this.state !== 'OVERTAKE'
      && p.ahead.closingMs > 4 && !(hz !== null && hz.gapM < p.ahead.gapM)) hz = p.ahead;
    /*
     * A THING THAT WAS TRIED HERE AND MEASURED WORSE. Recorded so it is not
     * retried blind, because the reasoning for it is good and it is wrong.
     *
     * Both bounds below solve `v² = v_lead² + 2 a d`, and both are handed the
     * lead car's speed RIGHT NOW — which asserts it will still be doing it when
     * we arrive. Into a braking zone that is the one moment the assertion is
     * most wrong: the car ahead is about to shed two hundred km/h for a corner
     * it is already turning into. The obvious correction is to plan against
     * `min(hz.speedMs, speedTargetAt(car, s + hz.gapM, p))` — what a driver
     * means by "he has to brake for the same corner I do".
     *
     * Measured at Spa, three seeds, quarter distance, F3, before and after:
     *
     *   off-track excursions   12.7 -> 6.3 a race     better, and consistently
     *   car-to-car contacts    20.0 -> 28.0 a race    WORSE, 2 of 3 seeds
     *   retirements             3.00 -> 3.67 a race   worse
     *
     * And `validate:race` at Monaco, which is where it showed up worst — the
     * tightest circuit on the calendar, so the most to bunch:
     *
     *   finishers of 20         15 -> 0     with the change, nobody finished
     *   retirements              5 -> 8
     *   position swaps         277 -> 485   a field shuffling, not racing
     *
     * Pace itself was never the cost: Bahrain's fastest race lap is 1:56.917
     * either way, identical to the digit. It is not a caution tax, it is a
     * concertina — a field that brakes earlier for the car in front arrives at
     * the corner bunched harder and touches more once it is there. Excursions
     * are an intermediate quantity; finishers, retirements and contacts are what
     * the player sees, and all three moved the wrong way.
     *
     * (Overtakes at Bahrain read 181 without and 197 with. Do not read that as
     * the change buying overtaking — at Monaco the same counter went to 485 for
     * a race no one finished, which is what a bunched field does to a
     * position-swap count.)
     *
     * The braking-zone error above is real and still unfixed. Whatever fixes it
     * has to not bunch the field to do it.
     */
    // Going round a stopped car: once this one is a body's width to the side of
    // it, it is passed, not followed, however much road that leaves.
    const goingRound = hz !== null && this.state === 'AVOID' && p.blockage !== null &&
      hz.index === p.blockage.index;
    if (hz !== null && goingRound && Math.abs(hz.lateral - lateral) > BLOCKAGE_PAST_M) {
      hz = null;
      targetSpeed = Math.min(targetSpeed, BLOCKAGE_PASS_MS);
    }
    let creeping = false;
    if (hz !== null) {
      const standoff = inLane ? PIT_STANDOFF_M : TRAFFIC_STANDOFF_M;
      // The pit lane gets a measured deceleration rather than the computed one.
      // Down there the tyres have been cooling since the entry and the friction
      // circle scales the pedal to about a tenth of a braking zone's, so the
      // grip model's own answer is an order of magnitude too optimistic and the
      // car plans a stop it cannot make. See `PIT_BOX_DECEL_MS2`.
      const decel = inLane ? PIT_DECEL_MS2 : decelAvail;
      // Planned at slightly less than everything the car has, so the demand
      // shows up as a lift before it has to show up as a stamp on the pedal.
      targetSpeed = Math.min(
        targetSpeed, safeFollowSpeedMs(hz.gapM, hz.speedMs, decel * 0.72, standoff),
      );

      // --- ...except that a car which has come to a complete stop cannot
      // steer, and going round something requires steering.
      //
      // THE DEADLOCK THIS BREAKS, measured at Monza in the `[held]` mode of
      // `probe:blockage`. The bound above is `sqrt(v_lead² + 2 a d)` against a
      // lead speed of zero, and inside the standoff it tapers to zero at
      // contact — so a car that arrives behind a stopped one settles about seven
      // metres back at zero. At zero there is no lateral force to be had at any
      // steering angle, so it cannot move across the road; being unable to move
      // across the road it stays in the hazard corridor; being in the corridor
      // the bound stays at zero. Sixteen of twenty cars queued up in that state
      // and were retired for stopping on track, having each been told to go
      // round something they were pointed straight at.
      //
      // A driver in that position picks their way past at walking pace, and so
      // does this. It is a FLOOR under a bound and not a target: it only ever
      // raises a demand the obstacle itself has pushed to nothing, only while
      // this car is committed to going round, and only while the side it has
      // chosen is actually free — if somebody is there, there is nothing to
      // creep into and the car waits like anyone else.
      const sideFree = this.avoidSide > 0
        ? p.roomLeftM > RACING_ROOM_M + 1.0 : p.roomRightM > RACING_ROOM_M + 1.0;
      if (goingRound && sideFree && hz.gapM > CONTACT_GAP_M) {
        targetSpeed = Math.max(targetSpeed, BLOCKAGE_CRAWL_MS);
        // ...and the pedal has to know. The braking demand below is worked out
        // from the gap alone and was holding the car still at its own floor.
        creeping = speed <= BLOCKAGE_CRAWL_MS * 1.2;
      }
    }

    // --- Braking -----------------------------------------------------------
    // The AI brakes from a REQUIRED-DECELERATION model rather than from a
    // threshold on a scalar "urgency". For every point in the scan window, the
    // deceleration needed to arrive there at that point's target speed is
    //
    //     a_req = (v^2 - v_target^2) / (2 * d)
    //
    // and the pedal is the brake force that satisfies the largest such demand
    // once drag has been credited against it. That is a continuous control law
    // with no threshold and no ramp band to tune: far from a corner the demand
    // is smaller than drag alone and the pedal stays shut, and approaching the
    // braking point it rises smoothly through partial pedal to full. It is also
    // self-correcting, because if the car is late a_req keeps rising.
    //
    // The old formulation stacked three separate safety margins — a 0.72 share
    // of the grip circle, a 1/confidence threshold, and a further 0.86 factor —
    // which compounded to braking roughly 55% earlier than necessary. That was
    // the single largest component of the AI's missing lap time.
    // `mass`, `dragForceN` and `decelAvail` were computed at the top of this
    // method, because the traffic rules above are the same arithmetic.

    // Scan far enough to cover the car's whole stopping distance. Deriving the
    // window from the current corner gives zero on a straight, which is how the
    // AI came to look 40m ahead while needing 99m to slow for a chicane.
    //
    // At the speed the stop averages, not the speed it starts from. On worn or wet
    // tyres nearly all the braking is downforce and it is gone halfway through, so
    // counting on it to the end put the car in the wall at the first corner.
    const mid2 = speed * speed * 0.36;
    const decelMid = (Math.min(spec.maxBrakeForceN,
      spec.baseMu * tireGrip * (mass * 9.81 + spec.clBase * mid2) * BRAKING_GRIP_SHARE)
      + spec.cdBase * mid2) / mass;
    const horizon = clamp((speed * speed) / (2 * Math.max(decelMid, 4)) * 1.3 + 45, 60, 700);

    // A confident driver treats the corner as being where it actually is; a
    // cautious one behaves as though it were slightly closer.
    const reach = clamp(prof.brakingConfidence, 0.85, 1.0);

    // Already above the speed for the corner we are IN: shed it over the next
    // few metres rather than waiting for the scan to notice.
    // A small deadband matters here: without it the car chatters between
    // throttle and brake either side of the target speed, because the throttle
    // is trying to reach it and any overshoot at all reads as a braking demand.
    const holdSpeed = targetSpeed * 1.012;
    let aReq = speed > holdSpeed
      ? (speed * speed - holdSpeed * holdSpeed) / (2 * shedOverM)
      : 0;

    // A real driver is flat out until the board, then hard on the pedal. So a
    // corner ahead counts for nothing until stopping for it needs most of what
    // the car has, and from then on for exactly what it needs. Braking for the
    // demand itself, at whatever fraction it happened to be, meant lifting two
    // hundred metres early for every corner on the calendar.
    if (this.missS > 0) {
      this.missS -= dt;
      // By now the driver knows. What is left is making what they can of the corner.
      if (this.missS < MISS_LASTS_S * 0.5) this.missLateM = 0;
    }
    this.planTimer -= dt;
    if (this.planTimer <= 0) {
      this.planTimer = PLAN_INTERVAL;
      this.planBraking(car, s, p, speed, horizon, reach);
    }
    if (this.brakingForCorner && this.plannedDecel > aReq) aReq = this.plannedDecel;

    // The car in front is a braking point like any other, and it enters the
    // model at exactly the same place a corner does.
    //
    // Feeding traffic in only as a target speed was not enough on its own: the
    // overspeed term above sheds a target-speed excess over a FIXED thirty
    // metres, which is the right horizon for a corner the car is already in and
    // far too long for something solid twelve metres away. Asking the same
    // question about the actual gap is what makes a stationary car stop this one
    // rather than merely slow it. `reach` is deliberately not applied — a
    // driver's confidence is about how late they dare brake for a corner, and
    // nobody is confident about the back of another car.
    if (hz !== null && !creeping) {
      const a = requiredDecelMs2(
        speed, hz.gapM, hz.speedMs, inLane ? PIT_STANDOFF_M : TRAFFIC_STANDOFF_M,
      );
      // And like a corner it counts for nothing until most of the brakes are
      // needed for it. A car two hundred metres up the road and slowing for the
      // next corner had the one behind off the throttle on the straight, and the
      // one behind that sooner still: with three seconds of clear road a car
      // lost seven tenths at a single corner. One that is slower than its corner
      // asks for is another matter, and so is one right in front.
      const usual = !inLane && hz.speedMs > this.speedTargetAt(car, s + hz.gapM, p) * USUAL_PACE_SHARE;
      const patience = p.ahead?.easy && hz === p.ahead ? decelMid * EASY_BRAKE_SHARE : usual ? decelMid * CAR_BRAKE_SHARE * clamp01(hz.gapM / speed / CAR_NEAR_S - 0.5) : 0;
      this.brakingForCar = a > (this.brakingForCar ? patience * 0.4 : patience);
      if (this.brakingForCar && a > aReq) aReq = a;
    } else this.brakingForCar = false;

    // --- Pedals ------------------------------------------------------------
    // Brake force needed once drag has done its share. Negative means coasting
    // alone is enough, so the pedal stays shut.
    const pedal = (mass * aReq - dragForceN) / spec.maxBrakeForceN;

    if (pedal > 0.02) {
      // Cap at the point the first axle locks — there is no ABS, and a locked
      // front both stops later and flat-spots the tire.
      c.brake = clamp(pedal, 0, car.brakeLimitFraction * AI_TUNING.brakeShare);
      c.throttle = 0;
    } else {
      c.brake = 0;
      // Throttle: as much as the rear axle will take, unless we are at or past
      // the target speed, or a braking zone is close enough that accelerating
      // into it would be foolish. `tractionLimitFraction` is the friction circle
      // applied to the pedal, so this feeds in gently on a corner exit by
      // itself, and the share below leaves the rear something in reserve for
      // the lateral force the corner still needs.
      const over = speed / Math.max(targetSpeed, 1) - 1;
      const want = clamp01(1 - over * 12);
      c.throttle = Math.min(want, car.tractionLimitFraction * AI_TUNING.throttleShare);
      // The front is out of grip and the car is not going where it was asked:
      // more power only makes that worse.
      if (satisfied < 0.97) c.throttle *= clamp01((satisfied - 0.72) / 0.25);
    }

    // A target speed of zero means STOP, and neither of the two laws above can
    // say so.
    //
    // `over` is a RELATIVE overspeed with a floor of 1 m/s under the divisor, so
    // at half a metre a second against a target of nought it reads as "well
    // under the target" and asks for full throttle. The brake side is no better:
    // the required deceleration to arrive at a stationary car a metre away is
    // small in absolute terms, so `pedal` comes out under its own deadband and
    // the brake stays shut.
    //
    // Between them that is how a car which had correctly worked out that it must
    // stop still crept the last two metres into the back of a parked one under
    // power and sat there resting against it — measured in the pit lane at every
    // circuit, bodywork overlapping by six centimetres, for the rest of the
    // session. The queue behind it did the same thing to it in turn.
    //
    // Only while the car is actually going FASTER than it should be. The first
    // version of this clause left that out and shut the throttle whenever the
    // target was low, which pinned every car in a pit-lane queue at nought:
    // asked for 1.6 m/s and given no throttle to reach it, each car became the
    // stationary obstacle that set the car behind it the same impossible target.
    // A whole pit lane of cars, none of them touching, none of them moving.
    if (targetSpeed < CRAWL_MS && speed > targetSpeed) {
      c.throttle = 0;
      // Proportional to how much speed there is still to lose, so a car already
      // stopped is not pinned — see the note on the pit box for why holding the
      // brake on a stationary car unconditionally is a race-ending idea.
      const shed = clamp01((speed - targetSpeed) / CRAWL_MS);
      if (shed > 0.02) c.brake = Math.max(c.brake, shed * 0.9);
    }

    // Published for measurement only — see the field's own comment.
    this.lastTargetSpeedMs = targetSpeed;

    // --- Braking for the pit entry and for the box -------------------------
    // Commanded directly rather than left to the pedal model above, because
    // that model only ever sees the speed profile of the CIRCUIT: its braking
    // scan samples `speedTargetAt`, which knows about corners and knows nothing
    // about a pit entry or a pit box. Feeding either in as a target speed alone
    // produces a very gentle roll-off spread over thirty metres — the car
    // coasts through its box at walking pace instead of stopping in it.
    //
    // The arithmetic is the whole controller: the deceleration needed to reach
    // a given speed at a given distance, as a share of what the brakes can do.
    //
    // Note what this deliberately does NOT do: hold the brake down whenever the
    // car happens to be stationary. An earlier version did, via a `speed < 0.6`
    // clause, and it deadlocked the race. A car that stopped anywhere in the
    // lane — for instance because it had arrived at the entry far too fast and
    // stood the car on its nose — satisfied the clause, held full brake for
    // ever, and sat in the pit lane holding a yellow flag and a safety car for
    // the rest of the race. The car is only pinned when it is actually ON its
    // box, and everywhere else it is free to drive away.
    if (this.state === 'PIT_APPROACH' && !this.isInPitLane(s)) {
      const pit = track.def.pitLane;
      const toEntry = loopDelta(s, pit.entryS, track.length);
      const vAtLine = pitEntryTargetMs(pit);
      const settled = Math.max(toEntry - PIT_ENTRY_SETTLE_M, 0.01);
      if (toEntry >= 0 && toEntry < PIT_ENTRY_SCAN_M && speed > vAtLine) {
        // NOT capped at the lock-up limit, unlike every other brake application
        // in this controller. That cap exists because a locked wheel stops the
        // car later than a rolling one, and it is right everywhere else — but
        // here the alternative to a flat spot is a drive-through penalty, and
        // no driver has ever chosen the tyre. Capping it held the pedal at 0.21
        // on a car that needed everything it had, and the car crossed the line
        // at 159 km/h against a limit of 80.
        // Slicks in the rain are the exception: there it brakes earlier instead.
        const decel = pitEntryDecelMs2(car);
        let pedal = brakeFor(speed, vAtLine, settled, decel);
        if (decel < PIT_ENTRY_DECEL_MS2) pedal = Math.min(pedal, car.brakeLimitFraction * AI_TUNING.brakeShare);
        if (pedal > c.brake) { c.brake = pedal; c.throttle = 0; }
      }
    }

    if (p.pitBoxAheadM >= 0) {
      if (p.pitBoxAheadM <= PIT_BOX_COMMIT_M) this.boxCommitted = true;
      if (p.pitBoxAheadM < PIT_BOX_ARRIVED_M) {
        // On the mark. Hold it still — a car that creeps forward out of its own
        // box while the crew works on it is a car the crew cannot work on.
        c.throttle = 0;
        c.brake = 1;
      } else {
        // Under the locking point. Stabbing at it locked all four on worn tyres,
        // each stab left them with less grip, and the car slid past its own crew.
        const pedal = Math.min(brakeFor(speed, 0, p.pitBoxAheadM, PIT_BOX_DECEL_MS2),
          car.brakeLimitFraction * 0.95);
        if (pedal > c.brake) { c.brake = pedal; c.throttle = 0; }
      }
    } else if (this.boxCommitted) {
      // Committed to the stop and the box has gone behind us: the driver is a
      // metre long, not back on his way. Stay on the brake — that is what a
      // driver does, and stopping just past the mark is still inside the box.
      //
      // Time-limited, because a car that came in far too hot is past any help
      // from the brake, and a car sitting stationary on the brake for ever in
      // the middle of the pit lane is a worse outcome than a missed stop.
      this.boxOvershootS += dt;
      if (this.boxOvershootS < PIT_BOX_HOLD_S) { c.throttle = 0; c.brake = 1; }
      else this.boxCommitted = false;
    }

    // Late on the brakes, and standing on them: the fronts lock and the car slides on.
    if (this.missS > MISS_LASTS_S * 0.45 && c.brake > 0.3) c.brake = Math.min(1, c.brake * 1.35);

    c.drsRequested = car.drsAvailable && c.brake < 0.02 && speed > 25;

    // --- ERS ---------------------------------------------------------------
    c.ersMode = this.chooseErsMode(car, s, p);

    // Being lapped: once off the line and with the road to do it on, lift and
    // let it be over. Never in a corner, where the car behind would arrive.
    if (p.blueFlag && Math.abs(lateral - this.lineAtNode(track.indexAt(s))) > 2 &&
        this.straightLeftS(s, speed) > 0.8) {
      c.throttle *= 0.62;
    }
  }


  /** Slower than this at `sAt` under a flag, and a car has stopped racing, m/s. */
  private stoppedBelowMs(car: VehiclePhysics, sAt: number, p: AIPerception): number {
    let usual = this.speedTargetAt(car, sAt, p);
    if (p.neutralised && p.neutralisedTargetMs > 0) usual = Math.min(usual * p.neutralisedScale, p.neutralisedTargetMs);
    return Math.min(NO_PASS_MIN_AHEAD_MS, Math.max(usual, NEUTRAL_FLOOR_MS) * STOPPED_SHARE);
  }

  /**
   * The speed this driver will attempt at a given point on the track.
   *
   * Used both for the speed the car holds right now and for the braking scan's
   * view of what is coming. They MUST be the same function — see the note at the
   * call site for what happens when they diverge.
   */
  private speedTargetAt(car: VehiclePhysics, sAt: number, p: AIPerception): number {
    const track = this.track;
    const prof = this.profile;
    const i = track.indexAt(sAt);

    // What THIS car can do here on these tyres and this road — the same question
    // the coloured racing line and the player's braking aid ask.
    const cap = capabilityOf(car, track);
    const balance = car.tyreGripNow;
    // Off the line the corner is a different corner, usually a tighter one.
    const off = clamp01(Math.abs(this.pathBias) / 1.2);
    const worst = track.lineCurvatureWorst[i];
    const k = off < 0.05 ? worst
      : lerp(worst, Math.max(Math.abs(this.pathCurvLeft(sAt)), worst * 0.85), off);
    let v = track.corneringSpeedOnCurve(i, k, cap);

    // How much of it this driver dares use. One number per reason, each small:
    // the four that used to be here multiplied out to 0.75.
    let commitment = AI_TUNING.commitmentScale * prof.paceFactor * (1 + this.formNoise);
    commitment *= this.runoffCaution;
    if (this.shakenTimer > 0) commitment *= 0.95;
    // On tyres that are finished the car stops answering, and a driver nurses it.
    if (balance < 0.5) commitment *= lerp(0.84, 1, clamp01((balance - 0.25) / 0.25));
    commitment *= this.difficulty.commitmentScale;
    if (p.wetness > 0.02) {
      commitment *= lerp(1, lerp(0.93, 0.98, this.driver.wetSkill), clamp01(p.wetness));
    }
    v *= commitment;
    return v;
  }

  /**
   * Does this driver get this braking point wrong?
   *
   * Once in every handful of laps for a steady one, more for a scrappy one, and a
   * good deal more with somebody in the mirrors. Asked once a corner, and never
   * where the cost would be somebody else's race.
   */
  private missesBraking(speed: number, p: AIPerception): boolean {
    if (speed < 40 || p.neutralised || p.yellowLevel > 0 || p.pitThisLap || p.blueFlag) return false;
    if (p.alongsideLeft || p.alongsideRight || (p.ahead !== null && p.ahead.gapM < 30)) return false;
    let odds = this.profile.errorScale * 0.9;
    if (p.behind !== null && p.behind.gapS < 0.8) odds *= 2.5;
    if (p.wetness > 0.1) odds *= 1.6;
    return this.rng.next() < odds;
  }

  /**
   * Finds the most demanding stop in view, and decides whether it has started.
   *
   * Measured as a SHARE of what the car has at the mean speed of each stop —
   * downforce goes with v squared, so a car that could brake at 5g from 320 is
   * down to 2g by the time it reaches a hairpin.
   */
  private planBraking(
    car: VehiclePhysics, s: number, p: AIPerception,
    speed: number, horizon: number, reach: number,
  ): void {
    const cap = CORNER_CAP;
    let share = 0;
    let decel = 0;
    // Where the car will be by the time the pedal is up to pressure.
    const lead = speed * 0.06;
    // In the wet, road that is already turning is not all braking distance: the
    // tyres spend one budget on both. `lost` is how much of it the turning took.
    // The share is measured: in full it costs seven per cent of a lap, at 0.35 one,
    // and either keeps a wet field out of the barrier at La Source.
    // Finished tyres are the same story on a dry road.
    const grip = car.tyreGripNow;
    const wet = Math.max(0.35 * clamp01(p.wetness / 0.3), 0.7 * clamp01((0.6 - grip) / 0.3));
    const was = this.brakingForCorner ? this.plannedDecel : 0;
    let lost = 0;
    let dLast = 0;
    for (let d = 6; d <= horizon; d += Math.max(5, d * 0.07)) {
      const vAhead = this.speedTargetAt(car, s + d, p);
      if (wet > 0) {
        const v2 = Math.max(speed * speed - 2 * was * d, vAhead * vAhead * 0.8);
        const turning = Math.min(0.9, v2 / Math.max(vAhead * vAhead, 1));
        lost += (d - dLast) * wet * (1 - Math.sqrt(1 - turning * turning));
        dLast = d;
      }
      if (vAhead >= speed) continue;
      const a = (speed * speed - vAhead * vAhead)
        / (2 * Math.max(d - lead - lost + this.missLateM, d * 0.4, 3) * reach);
      const have = this.track.brakingDecelForCar((speed + vAhead) * 0.5, cap) * BRAKING_YIELD;
      const u = a / have;
      if (u > share) { share = u; decel = a; }
    }
    this.plannedDecel = decel;
    if (this.brakingForCorner) this.brakingForCorner = share > 0.30;
    else if (share > BRAKE_TRIGGER_SHARE) {
      if (this.missS <= 0 && this.missesBraking(speed, p)) {
        this.mistakes++;
        this.missS = MISS_LASTS_S;
        this.missLateM = this.rng.range(3, 7) * (this.runoffCaution < 1 ? 0.6 : 1);
      } else this.brakingForCorner = true;
    }
  }

  /**
   * Steers to the path and reports how much of what it asked for it can have.
   *
   * 1 means the front tyres have it covered; below 1 the car is being asked to
   * go round tighter than it can at this speed.
   */
  private steerForPath(
    dt: number, car: VehiclePhysics, s: number, lateral: number,
    p: AIPerception, inLane: boolean,
  ): number {
    const track = this.track;
    const c = this.controls;
    const spec = car.spec;
    const speed = Math.max(car.speedMs, 0.5);
    const halfWidth = track.halfWidthAt(s);

    // --- The path: the racing line plus however far off it we want to be -----
    const lineNow = this.lineAt(s);
    const free = (this.state === 'LINE_FOLLOWER' && p.pullOverLat === 0 && p.pitRoadLat === 0) ||
      (!inLane && !p.pitArriving && ((this.state === 'PIT_APPROACH' && !this.pitCrossing) || this.state === 'PIT_EXIT'));
    const wantBias = free ? 0 : this.smoothedLateral - lineNow;
    if (inLane) {
      this.pathBias = wantBias;
      this.biasRate = 0;
    } else {
      if (this.reseatPath) {
        this.pathBias = lateral - lineNow;
        this.biasRate = 0;
        this.reseatPath = false;
      }
      // A move across the road is a manoeuvre, and it costs grip. On a straight
      // a car changes line at three or four metres a second; with the brakes on
      // or a corner in progress it has almost nothing to spare for it, and holds
      // the lane it is in. Without this limit a pass begun at the braking board
      // was a ten-metre swerve at 280 km/h, and it ended in the wall.
      const corner = clamp01(Math.abs(this.lineCurvAt(s + speed * 0.4)) * speed * speed / 22);
      const busy = Math.max(corner, c.brake > 0.15 ? 0.75 : 0);
      const top = (this.state === 'AVOID' ? 4.6 : 3.4) * (1 - 0.8 * busy)
        * clamp01(speed / 14);
      const want = clamp((wantBias - this.pathBias) * 1.8, -top, top);
      const grab = 7 * dt;
      this.biasRate += clamp(want - this.biasRate, -grab, grab);
      this.pathBias += this.biasRate * dt;
    }
    // The road out of the pits is a lane as well, and one that moves over.
    const roadOut = !inLane && p.pitRoadLat !== 0;
    if (roadOut) {
      this.smoothedLateral = p.pitRoadLat;
      this.pathBias = p.pitRoadLat - lineNow;
      this.biasRate = 0;
    }
    let path = inLane ? this.smoothedLateral : lineNow + this.pathBias;
    if (!inLane) {
      // Somebody is alongside, on the side the line wants to go. Following it
      // anyway is how two cars that were level into a corner became one wreck at
      // the apex, so the path becomes a lane: constant offset, the curvature of
      // the road itself, and a speed that suits it.
      const limited = this.roomLimited(path, lateral, p, false);
      this.pinned = Math.abs(limited - path) > 0.05;
      if (this.pinned) {
        this.pinnedLateral = limited;
        this.pathBias = limited - lineNow;
        this.biasRate = 0;
      }
      path = limited;
      const edge = halfWidth - 1.05;
      if (this.state !== 'PIT_APPROACH' && p.pullOverLat === 0 && !roadOut) path = clamp(path, -edge, edge);
    }

    // --- Lateral error, as an acceleration -----------------------------------
    const n = track.indexAt(s);
    const latRate = car.velocity.x * track.nx[n] + car.velocity.y * track.nz[n];
    const along = car.velocity.x * track.tx[n] + car.velocity.y * track.tz[n];
    const H = 6;
    let pathRate = inLane ? 0 : roadOut ? along * p.pitRoadSlope : along
      * (this.pathAt(s + H) - this.pathAt(s - H)) / (2 * H) + this.biasRate;
    // The line may sweep across the road faster than a car beside us leaves room
    // for. Move over no quicker than the gap allows.
    if (!inLane) {
      const top = Math.max(0, p.roomLeftM - LANE_ROOM_M) / SQUEEZE_LOOK_S;
      const low = -Math.max(0, p.roomRightM - LANE_ROOM_M) / SQUEEZE_LOOK_S;
      pathRate = clamp(pathRate, low, top);
    }
    // Natural frequency of the correction. Slower than the car's yaw response by
    // a factor of three or more, which is what keeps it from weaving.
    const wn = clamp(speed * 0.11, 0.7, 2.1);
    const err = clamp(path - lateral, -4, 4);
    let fix = wn * wn * err - 2 * 0.95 * wn * (latRate - pathRate);
    const capTotal = Math.max(car.capFrontN + car.capRearN, 1000) / car.totalMassKg;
    const fixMax = Math.min(14, capTotal * 0.6);
    fix = clamp(fix, -fixMax, fixMax);

    this.errorPhase += dt * 1.7;
    const wander = Math.sin(this.errorPhase) * 0.35 + Math.sin(this.errorPhase * 2.3) * 0.2;
    fix += wander * this.profile.errorScale * Math.min(speed, 40);

    // --- Feedforward: the corner itself, a yaw-response early -----------------
    const lead = clamp(speed * 0.10, 1.5, 8);
    const kPath = (this.lineCurvAt(s + lead - 2) + this.lineCurvAt(s + lead)
      + this.lineCurvAt(s + lead + 2)) / 3;
    // Curvature is positive to the RIGHT; everything below is positive LEFT.
    const off = clamp01(Math.abs(this.pathBias) / 1.2);
    const kLeft = (inLane || roadOut ? -this.sample(track.curvature, s + lead) + (roadOut ? p.pitRoadBend : 0)
      : off < 0.05 ? -kPath : lerp(-kPath, this.pathCurvLeft(s + lead), off))
      + fix / Math.max(speed * speed, 9);

    // --- Slow: the wheel is just a wheel -------------------------------------
    const radPerInput = spec.maxSteerRad * steerRackLimit(speed);
    const kinematic = clamp(-Math.atan(spec.wheelbaseM * kLeft) / radPerInput, -1, 1);
    this.lastSteer += clamp(kinematic - this.lastSteer, -6 * dt, 6 * dt);

    // --- Moving: front force, by way of slip angle ----------------------------
    const rearArm = spec.wheelbaseM - spec.cogToFrontM;
    const mass = car.totalMassKg;
    const bank = 9.81 * Math.sin(car.bankingRad);
    const aLeft = speed * speed * kLeft - bank;
    const wantYaw = speed * kLeft;
    const front = mass * aLeft * (rearArm / spec.wheelbaseM)
      + mass * 1.42 * (wantYaw - car.yawRate) * 7 / spec.wheelbaseM;
    // Braking and turning share one circle. Leave the pedal a little of it.
    const room = Math.max(car.capFrontN, 500) * (c.brake > 0.05 ? 0.90 : 0.985);
    const share = front / room;
    const slip = -slipForForce(clamp(share, -0.985, 0.985), spec.corneringStiffnessFront);
    this.slipCommand = damp(this.slipCommand, slip, 26, dt);

    car.slipSteerRad = this.slipCommand;
    car.slipSteerBlend = clamp01((car.forwardSpeedMs - 5) / 6);
    // Published for everything that reads the wheel: the cockpit, the stewards.
    c.steer = car.slipSteerBlend > 0.5
      ? clamp(-car.steerAngleRad / radPerInput, -1, 1) : this.lastSteer;

    const steady = Math.abs(mass * aLeft * (rearArm / spec.wheelbaseM)) / room;
    return steady > 1 ? 1 / steady : 1;
  }

  /**
   * ERS strategy. Deploy where it pays (out of slow corners, on straights, when
   * attacking) and harvest where it does not.
   */
  private chooseErsMode(car: VehiclePhysics, s: number, p: AIPerception): ErsMode {
    if (p.neutralised || this.controls.pitLimiter || p.slowLap) return 'harvest';
    // What came with Override goes where the others have no electric power left.
    if (car.overrideExtraJ > 0 && car.speedMs > OVERRIDE_FROM_MS) return 'overtake';
    if (car.ersChargePercent < 0.12) return 'harvest';

    const attacking = this.state === 'OVERTAKE' && !(p.ahead?.limping ?? false);
    const defending = this.state === 'DEFEND';
    if (attacking) return 'overtake';
    if (defending) return car.ersChargePercent > 0.4 ? 'push' : 'balanced';
    // Close behind with a straight to come is what a full battery is saved for.
    const run = (p.ahead !== null && p.ahead.gapS < 1) || (p.behind !== null && p.behind.gapS < OVERRIDE_GAP_S)
      ? this.straightLeftS(s, Math.max(car.speedMs, 20)) : 0;
    if (p.ahead !== null && p.ahead.gapS < 1 && car.ersChargePercent > 0.35 && run > PASS_STRAIGHT_S) {
      return car.overrideReady ? 'overtake' : 'push';
    }
    // And with somebody that close behind, who has more power than you have at the end of it.
    if (car.spec.rules === 'f1' && p.behind !== null && p.behind.gapS < OVERRIDE_GAP_S
      && car.ersChargePercent > 0.25 && run > PASS_STRAIGHT_S) return 'push';

    // Deploy on the exit of a corner onto a straight, which is where energy
    // converts most efficiently into lap time.
    const kNow = Math.abs(this.track.lineCurvature[this.track.indexAt(s)]);
    const kAhead = Math.abs(this.track.lineCurvature[this.track.indexAt(s + 120)]);
    const openingOut = kNow > 1 / 500 && kAhead < 1 / 900;
    if (openingOut && car.ersChargePercent > 0.3) return 'push';

    if (car.ersChargePercent > 0.8) return 'push';
    return 'balanced';
  }

  /** True when `s` lies inside the pit lane's distance range. */
  private isInPitLane(s: number): boolean {
    const pit = this.track.def.pitLane;
    const len = this.track.length;
    const fromEntry = loopDelta(pit.entryS, s, len);
    const toExit = loopDelta(s, pit.exitS, len);
    return fromEntry >= 0 && toExit >= 0;
  }

  /** Called by the session when this car enters the pit box. */
  onPitStopComplete(): void {
    this.boxCommitted = false;
    this.boxOvershootS = 0;
    this.setState('PIT_EXIT');
  }

  /** Called when the car rejoins the track after a stop. */
  onRejoinTrack(): void {
    this.boxCommitted = false;
    this.boxOvershootS = 0;
    this.setState('LINE_FOLLOWER');
    this.defensiveMoveUsed = false;
  }

  /** Human-readable state for the debug overlay. */
  get stateLabel(): string {
    return this.state;
  }
}
