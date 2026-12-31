import { applyDriverAids, createAidState, NO_AIDS, type AidState, type DriverAids, type RoadHold } from '../physics/DriverAids';
import { Vec2, clamp, clamp01, damp, lerp, loopDelta, Rng, wrapDistance, MS_TO_KPH } from '../core/MathUtils';
import { PHYSICS_DT } from '../core/SimClock';
import { TrackSpline } from '../track/TrackSpline';
import { CarEntry } from './CarEntry';
import { SessionRuns } from './SessionRuns';
import {
  compoundsAvailableTo, crossoverCandidates, crossoverCase, driverWear, fieldPlan, isWetCompound, stintLife, tyreFor, tyreWearRate,
  carriesSecondCompoundRule,
} from './Strategy';
import {
  PitWall, Weather, wetCompoundFor, type PitWallContext, type RadioAnswer,
} from './Weather';
import { RaceControlManager } from './RaceControlManager';
import { BLANKET_LOSS, CLIFF_START } from '../physics/TireModel';
import { StrategyWatch } from './StrategyWatch';
import { RaceEngineer } from './RaceEngineer';
import {
  bandOf, COMPONENT_NAMES, BODY_PART_IDS, PART_DETACH_HEALTH, PART_REPAIR_HEALTH,
  PART_SIZE_M, type BodyPartId, type ImpactZone, type DamageSource,
} from './DamageModel';
import { DebrisField } from './DebrisField';
import { ENGINE_HARM_C, Mishaps } from './Mishaps';
import { classificationTier } from './Classification';
import { DRIVERS, getTeam, type Driver } from '../data/teams';
import { DRY_COMPOUNDS, getCompound, type CompoundId } from '../data/tires';
import {
  HALF_TRACK_M, WET_WINGS, WHEEL_FL, WHEEL_RL, type EnvironmentState, type VehicleControls,
} from '../physics/VehiclePhysics';
import {
  DISC_OFFSETS_M, DISC_RADIUS_M, makeCarContactHit, resolveCarContact,
} from '../physics/CarContact';
import { SurfaceMap, bodySurfaceOf } from './SurfaceMap';
import type { Neighbour, AIDifficultyId } from '../ai/AIVehicleController';
import { PaceMatch } from './PaceMatch';
import { corneringSpeedLimitMs, createNeighbour, fieldCornerSpeedMs } from '../ai/AIVehicleController';
import {
  CONTACT_GAP_M, CONTACT_WIDTH_M, HAZARD_CORRIDOR_M, isAlongside, lateralOverlap, safeFollowSpeedMs,
} from '../ai/TrafficAwareness';
import { RECOVERY_CRANE_OFFROAD_M } from './Recovery';
import {
  pitLaneGeometry, PIT_ENTRY_LEAD_M, PIT_EXIT_JOIN_M, PIT_EXIT_MERGE_M, PIT_GARAGE_PARK_INSET_M, PIT_GARAGE_SPACING_M, type PitLaneGeometry,
} from '../track/PitGeometry';
import type { TrackDefinition } from '../data/tracks/TrackDefinition';
import { buildWorldModel, type Obstacle, type WorldModel } from '../track/WorldObstacles';
import {
  PIT_ENTRY_DECEL_MS2, PIT_ENTRY_RESCUE_M, PIT_ENTRY_SCAN_M, PIT_ENTRY_SETTLE_M,
  PIT_LIMITER_ARM_M, brakeFor, pitEntryCeilingMs, pitEntryDecelMs2, pitEntryRoomNeededM,
  pitEntryTargetMs, pitLimiterShedDistanceM,
} from '../physics/PitLimiter';
import {
  NEUTRAL_FLOOR_MS, UNLAP_PACE_MULT, neutralisedLimit, neutralisedPlan, queueHoldMs,
} from '../physics/NeutralisedLimiter';
import { fuelPaceScale, raceFuelLoadL } from '../physics/FuelPlan';
import { BASE_JUNIOR_SPEC, baseSpecFor, type TeamPerformance } from '../physics/VehicleSpec';
import { harvestLimitJ } from '../physics/HybridRules';
import {
  makePitStopProgress, pitStopProgress, resolvePitStop,
  type PitStopProgress, type PitStopResult,
} from './PitStopChoreography';

/**
 * The simulation. Owns the track, the cars, race control, timing and the
 * weather, and steps everything at a fixed rate.
 *
 * Deliberately headless: it knows nothing about Three.js, the DOM, or the HUD.
 * The render layer reads its state and draws it. That separation is what lets the
 * validation scripts run entire race weekends in a few seconds with no browser,
 * which is the only practical way to test whether the AI can actually race.
 */

export type SessionKind = 'practice' | 'qualifying' | 'race';

export interface SessionConfig {
  /** The driving school: one car, and somebody telling its driver what to press. */
  school?: boolean;
  /**
   * Overrides whether two dry compounds are compulsory. Left out, the distance
   * decides — see `RaceEngine.secondCompoundApplies`.
   */
  mandatoryStop?: boolean;
  /** Nothing breaks by itself. For a short race where a failure would be bad luck and nothing else. */
  noBreakdowns?: boolean;
  /** Nobody talks strategy, or offers a stop to cover somebody else's. For a race that has its own words. */
  noStrategist?: boolean;
  /** The sky for this session. Left out, the circuit's own climate decides. */
  conditions?: 'forecast' | 'dry' | 'wet';
  /** The shorter race of a sprint weekend. The career decides what that means; the engine just runs a race. */
  sprint?: 'drive' | 'paper';
  kind: SessionKind;
  /** Display name: FP1, Q2, Grand Prix. */
  name: string;
  /** Session length in seconds, or 0 for a lap-limited session. */
  durationS: number;
  /** Race distance in laps, or 0 for a time-limited session. */
  laps: number;
  /** Index into the car array for the player, or -1 for a fully simulated race. */
  playerIndex: number;
  /** Cars start from a standing grid rather than rolling out of the pits. */
  standingStart: boolean;
  /** A slow lap behind the leader first, and then the lights. */
  formationLap?: boolean;
  /** Moving before the lights go out is possible, and costs five seconds. */
  jumpStarts?: boolean;
  /** Races are stopped when a safety car is not enough. On unless this is false. */
  redFlags?: boolean;
  /**
   * Cars begin stationary in their garages and must leave down the pit lane
   * under the speed limiter.
   *
   * This is the correct default for every session that is not a race start. A
   * real practice or qualifying session never begins with cars already at
   * speed on the circuit — they roll out of the garage, serve the pit lane at
   * 80 km/h, and pick up the track at the pit exit.
   */
  pitLaneStart: boolean;
  /**
   * Qualifying knockout segment: 1, 2 or 3. Undefined outside qualifying.
   */
  qualifyingPhase?: 1 | 2 | 3;
  /**
   * How many cars survive this segment. The slowest are eliminated and take
   * grid slots from the back in the order they were knocked out.
   */
  advancing?: number;
  /**
   * Car indices allowed to participate. Undefined means the whole field.
   * Q2 and Q3 run with a progressively smaller field.
   */
  participants?: readonly number[];
  /**
   * Car indices that are entered in this segment but may not run in it.
   *
   * Art. B4.3.2 — a car the marshals had to recover during qualifying takes no
   * further part in the session. These cars stay in `participants`, so they are
   * counted and classified, and are simply never released from the garage. They
   * set no time and Art. B2.4.3a.v(C) ranks them accordingly.
   */
  withdrawn?: readonly number[];
  /**
   * How hard the AI field is to race against. Defaults to the medium level.
   *
   * Applies to the opposition only — the player's car has no AI to scale — and
   * the hard level is the calibrated baseline with every multiplier at 1, so
   * the validation harness measures the same field it always did.
   */
  aiDifficulty?: AIDifficultyId;
  /** Move that level to the player's pace as the session goes on. */
  matchPace?: boolean;
  seed: number;
}

/**
 * `Weather` used to be defined here, inline, in forty lines that drifted one
 * number between 0 and 1. It now lives in `./Weather` along with the water it
 * puts on the road and the pit wall that can see it coming — see that file's
 * header for why. Re-exported because a good deal of code says
 * `import { Weather } from './RaceEngine'` and there is nothing wrong with it.
 */
export { Weather, PitWall, TrackSurface, Forecast } from './Weather';
export type {
  RadioCall, RadioAnswer, ForecastReading, PitWallContext, Precipitation,
} from './Weather';

/**
 * Length of the pit-exit blend zone, metres.
 *
 * Long enough for a car leaving at the 80 km/h limit to be back at racing pace
 * before it takes the line. Roughly 250m is what a real circuit paints.
 */
const PIT_EXIT_BLEND_M = 260;
/** How far outside the solid line at the pit exit a car's middle keeps: half its width and a metre. */
const PIT_LINE_CLEAR_M = 1.95;
/** Share of the wheel that says the driver wants the car back on the way out of the pits. */
const EXIT_BY_HAND = 0.2;
/** From how hard a hit, as a share of one that ends a race, the player's car is marked by a wall. */
const WALL_MARKS_PLAYER = 0.12;
/** How much of a part a wall takes off the player's car, against a touch between two cars. */
const WALL_LOSS = 0.9;
/** How far past a detection line a car has just crossed it, at 20 looks a second. */
const DETECTION_REACH_M = 14;

/**
 * How near its own box a car has to be for the crew to take it, metres.
 *
 * Half a car length either side of the painted stop bar. Wide enough that a
 * driver who is roughly right is served, tight enough that "stop in your box"
 * is a real instruction and stopping in somebody else's does nothing.
 */
const PIT_BOX_WINDOW_M = 3.2;

/** How far before the entry line the pit aid starts moving the car across. */
const PIT_SIDE_FROM_M = 260;
/** How hard the pit aid brakes for the box, m/s². Half of what the car has at 80 km/h. */
const PIT_AID_DECEL_MS2 = 7;

/**
 * How far outside that window the crew will still take the car, metres.
 *
 * A crew does not wave a driver round for stopping a metre and a half long.
 * They shuffle: the jack man walks the jack forward, the gunmen step, the whole
 * box moves to the car — and it costs time, which is what `PIT_BOX_SHUFFLE_S`
 * charges for. Beyond this, though, the car is somewhere the equipment cannot
 * reach and the crew's own hand signal is to go round.
 *
 * Without a band like this the box was pass/fail on a 6.4m window at 80 km/h,
 * so a driver who braked a tenth late was sent round a whole lap for an error
 * a real crew absorbs without comment.
 */
const PIT_BOX_REACH_M = 7.5;
/**
 * What stopping off the marks costs, seconds per metre of error beyond the box.
 *
 * The crew has to physically move to the car, and everything downstream of the
 * jack waits for the jack.
 */
const PIT_BOX_SHUFFLE_S = 0.55;
/** What counts as on the marks, metres; and what each metre costs from there to the end of the box, seconds. */
export const PIT_MARKS_M = 0.7;
export const PIT_MARKS_LOSS_S = 0.40;
/** What a new front wing adds to a stop: nine or ten seconds in all, the longer the more bent the old one is. */
const noseChangeS = (frontWing: number): number => (frontWing < 0.999 ? 6.5 + (1 - frontWing) * 1.5 : 0);
/** With the pit aid on, how long the car waits on green for its driver before it goes by itself, seconds. */
const PIT_AID_GOES_S = 0.5;
/** The same for a driver whose foot was down before the light changed. */
const PIT_EARLY_FOOT_S = 0.3;
/**
 * How far before its box a car pulls out of the fast lane and across into the
 * working lane — a car's length, plus the room to make the move in.
 */
const PIT_BOX_PULL_IN_M = 34;
/**
 * The speed at which a car waiting in its box counts as having pulled away and
 * joins the fast lane, m/s.
 *
 * Walking pace. Low enough that a car under power is out of its box almost at
 * once, and high enough that a car being drawn along by nothing — the idle
 * player of issue #83 — never leaves it.
 */
const PIT_BOX_PULL_AWAY_MS = 1.5;
/** ...or this much throttle, which is a driver who intends to go. */
const PIT_BOX_PULL_AWAY_THROTTLE = 0.05;
/** Metres a car takes to cross from its box into the fast lane, and how far before its marks it is straight again. */
const PIT_PULL_OUT_M = 15;
const PIT_BOX_STRAIGHT_M = 5;
/** Fastest a car in the lane is turned to face along its path, rad/s. */
const PIT_TURN_RATE = 2.5;
/** Share of its grip a car on the road into or out of the pits counts on. */
const PIT_ROAD_GRIP = 0.8;
const PIT_PATH = { lat: 0, slope: 0, bend: 0 };
/** How far it goes straight on first, past the crew beside its nose, when the box ahead is empty. */
const PIT_PULL_OUT_STRAIGHT_M = 5.5;
/**
 * Speed below which a car counts as stopped in its box, m/s.
 *
 * Walking pace. This is a "have you stopped" test, and it has to sit well below
 * the pit lane limiter — see the note in `updatePitLane` for what happens when
 * it does not.
 */
const PIT_BOX_STOP_SPEED_MS = 1.6;
/**
 * How near the marks counts as "arrived", metres.
 *
 * Inside this the car is on its marks and walking pace counts as stopped;
 * outside it, the car is still rolling in and has to be genuinely stationary
 * before the crew take it. See the note at the service test in `updatePitLane`.
 */
const PIT_BOX_SETTLE_M = 2.0;

/**
 * How near a car in the fast lane has to be for the release light to be held,
 * metres ahead of and behind the box.
 *
 * The spotter's whole job. A car released across the nose of one already in the
 * fast lane is an unsafe release, and in this simulation it is also a collision
 * with a car doing 80 km/h that has nowhere to go. The window is asymmetric
 * because the danger is not: something already level with the box is a problem
 * for the next tenth of a second, while something 30m back is a problem for the
 * whole of the pull-away.
 */
const PIT_RELEASE_LOOK_BACK_M = 32;
const PIT_RELEASE_LOOK_AHEAD_M = 6;
/**
 * The longest the light will be held for traffic, seconds.
 *
 * A cap and nothing more: a pit lane in which a car can be held indefinitely is
 * one in which a queue of cars deadlocks itself, and by this point the car
 * ahead has moved or the release is being taken anyway.
 */
const PIT_RELEASE_MAX_HOLD_S = 6;

/**
 * The chance that a stop's release is delayed by traffic the model does not
 * simulate, for a race and for a session where the lane is empty.
 *
 * `resolvePitStop` takes this as its `trafficRisk`. The simulation DOES hold
 * the light for cars it can actually see (`PIT_RELEASE_LOOK_BACK_M` above), so
 * this covers only what it cannot: a car about to leave the box two bays down,
 * a crew still crossing the lane, the fast lane momentarily blocked further up.
 * In practice and qualifying the lane is quiet and the figure is near zero.
 */
const PIT_TRAFFIC_RISK_RACE = 0.03;
const PIT_TRAFFIC_RISK_QUIET = 0.008;

/**
 * How late the strategist will leave the mandatory second compound, in laps.
 *
 * Late enough that the free choice is exhausted first — a stop taken to satisfy
 * the rule and nothing else is a stop taken as late as possible — but with
 * enough road left that a car which is held up, or which arrives at a closed
 * pit entry, still gets another chance before the flag.
 */
const MANDATORY_COMPOUND_MARGIN_LAPS = 4;

/**
 * How many laps early a strategist will pull a planned stop forward to take
 * advantage of a neutralisation.
 *
 * ONE. The saving on offer is the pit loss you were going to pay anyway, so it
 * only exists if you were going to pay it very soon; pulled further forward the
 * "cheap" stop costs a set of tyres with most of its life left and leaves a final
 * stint too long for the one that replaces it. A neutralisation lasts several
 * laps, so a lap of reach is enough for any car whose window opens while it is
 * running — and it is short enough that the plan the player was shown is still
 * recognisably the plan the race executed. See the note at the call site for
 * what a generous version of this did to the field.
 */
const NEUTRALISED_PULL_FORWARD_LAPS = 1;

/**
 * Tyre life at which a stop is due on its own merits, 0..1.
 *
 * Deliberately the same number `pitAdvice` uses for "TYRES WORN — PIT WINDOW
 * OPEN". The player is given that radio call and the AI acts on it; if the two
 * were different constants the strategist would be recommending one thing and
 * doing another, which is the failure this whole area exists to avoid.
 */
const TYRE_PIT_WINDOW = 0.45;

/**
 * Neighbour records kept per car: ahead, behind, left, right, hazard, blockage.
 */
const NEIGHBOUR_SLOTS = 6;

/**
 * Speed below which a car counts as STOPPED rather than slow, m/s.
 *
 * 2.5 m/s is 9 km/h. Nothing on a racing circuit travels that slowly on
 * purpose: the slowest corner on the calendar is Monaco's Grand Hotel hairpin
 * and a Formula 3 car still takes it at three times this. So a car under it is
 * not going round, it has stopped — which is the thing the marshals react to.
 */
const STRANDED_SPEED_MS = 2.5;

/**
 * Seconds a car may stand still ON the racing surface before it is retired.
 *
 * SHORTER THAN THE GRAVEL TIMEOUT, and deliberately, because the two are
 * different hazards. A car buried in a gravel trap is out of the way and the
 * only question is how long the crane takes. A car standing on the racing line
 * is what Art. B1.8.4b / ISC Appendix H Art. 2.5.5b call a hazard "wholly or
 * partly blocking the track": the field is arriving at it at racing speed, so
 * race control does not wait.
 *
 * Not zero either. A driver who has spun and stalled gets the few seconds it
 * takes to try the clutch, and a car nudged to a standstill in a first-lap
 * concertina gets to drive out of it, before anyone declares the race over for
 * them. Twelve seconds is long enough that neither of those is retired and
 * short enough that the field is never queued behind a parked car for more than
 * a corner's worth of running.
 */
const STOPPED_ON_TRACK_RETIRE_S = 12;

/** Seconds a car may stand still off the road before it is retired. */
const BEACHED_RETIRE_S = 9;

/**
 * Seconds a car may spend off the road WITHOUT ever getting back on it,
 * however much it is moving.
 *
 * The backstop on `checkStranded`'s progress test — see the long note there.
 * The test resets the stranded timer whenever the car has covered its own
 * length, which is what stops a driver crawling out of a gravel trap being
 * written off for being slow; this is what stops the same test being a licence
 * to potter around the run-off for the rest of the afternoon.
 *
 * Derived from the two numbers the test itself is built out of. The slowest a
 * car can go and still keep resetting the timer is `CONTACT_GAP_M` over
 * `BEACHED_RETIRE_S` — 5.7m in nine seconds, 0.63 m/s. The furthest out a car
 * can be and still be a car that DRIVES back rather than one that is lifted is
 * `RECOVERY_CRANE_OFFROAD_M`, which is where `Recovery` stops sending marshals
 * to push and sends a tractor. So the longest a genuine recovery can honestly
 * take is the second divided by the first, and anything past it is not a
 * recovery in progress. Twelve metres at 0.63 m/s is nineteen seconds — about
 * twice what a car that has actually stopped gets, which is the right shape.
 *
 * THE FIRST VERSION OF THIS USED `RECOVERY_BACKSTOP_S` (210s) AND THAT WAS
 * WRONG, for a reason worth keeping: it is an existing constant of roughly the
 * right kind, but it answers a different question — how long before the
 * MARSHALS have finished, not how long a DRIVER may take. Using it let a car
 * shuffle about in the COTA run-off for three minutes and finish the race,
 * which `validate:race` caught immediately as `cota: 187.9s spread between
 * fastest and slowest car`. 187.9 is 210 minus a lap. An existing constant is
 * not automatically the derived one.
 */
const BEACHED_ABANDON_S =
  RECOVERY_CRANE_OFFROAD_M / (CONTACT_GAP_M / BEACHED_RETIRE_S);

/**
 * Metres beyond the white line at which a stopped car stops being a blockage
 * and becomes a car in the run-off.
 *
 * The same margin `Recovery` uses to decide whether marshals working on the car
 * would be standing where the racing cars run, minus the road itself — one
 * number for one question, as `RECOVERY_TRACKSIDE_M` says.
 */
const STRANDED_OFFROAD_M = 2;

/**
 * Deceleration the perception sweep assumes when it RANKS hazards, m/s².
 *
 * Only a scoring constant. The engine's job here is to decide which of the cars
 * in front is the one worth reporting; the controller then recomputes the answer
 * from its own live grip, downforce and tyre state, which is the number that
 * actually decides the pedal. Deliberately on the optimistic side so the ranking
 * does not smother a genuinely urgent hazard behind a merely close one.
 */
const HAZARD_REFERENCE_DECEL_MS2 = 22;

/**
 * Seconds a car must have been stationary before the cars behind treat it as
 * something on the road rather than as the car in front.
 *
 * The discriminator matters more than the number. Speed alone would fire on a
 * standing grid — twenty cars at rest, each one deciding to swerve round the one
 * in front on the step the lights go out — and on any car momentarily stopped in
 * a first-lap concertina. A car that has been at a standstill for a whole second
 * is not in a queue, it has stopped.
 */
const BLOCKAGE_SETTLE_S = 1.0;

/**
 * Seconds of travel ahead a car looks for a stationary obstacle, and the range
 * that look is clamped to, metres.
 *
 * It has to be a TIME rather than a distance because the thing it buys is the
 * time to move across the road: the lateral rate is a couple of metres a second
 * and a pass needs three or four metres of it, so a car doing 80 m/s that first
 * sees a stopped car sixty metres away has already arrived. The far cap is what
 * a driver can see and what the marshals' boards would have told them anyway;
 * beyond it this is not perception, it is clairvoyance.
 */
const BLOCKAGE_LOOK_S = 2.5;
const BLOCKAGE_LOOK_MIN_M = 40;
const BLOCKAGE_LOOK_MAX_M = 160;

/** What race control calls each kind of solid object a car can hit. */
const OBSTACLE_NAMES: Record<Obstacle['kind'], string> = {
  building: 'a building',
  grandstand: 'the grandstand',
  barrier: 'the barrier',
  pitwall: 'the pit wall',
};

/** Fixed grid-slot geometry: 8m between rows, ~4m side offset. */
const GRID_ROW_SPACING_M = 8;
const GRID_SIDE_OFFSET_M = 3.4;

/** Distance behind a leader within which its wake is felt. */
const WAKE_LENGTH_M = 30;
/** How far back a tow is still worth having down a straight, m. */
const TOW_LENGTH_M = 85;
/** Peak downforce loss in the wake. */
const MAX_DIRTY_AIR_LOSS = 0.4;
/** Peak drag reduction from a tow. */
const MAX_SLIPSTREAM_GAIN = 0.2;

/**
 * Impact severity above which loose carbon comes off the car.
 *
 * `severity` is the closing speed divided by 12 m/s, so this is a 6.6 m/s hit —
 * hard enough to break an endplate off, and well clear of the wheel-to-wheel
 * rubbing that goes on all race. The old figure was 0.45, which is a 5.4 m/s
 * nudge, and combined with up to six pieces per event it carpeted the circuit.
 */
const IMPACT_SHED_SEVERITY = 0.55;

/**
 * Size of the piece of bodywork a hard contact breaks off, metres.
 *
 * A front wing endplate, roughly, which is what usually goes. The shards drawn
 * from it are a fraction of this again — see `Wreckage.spawn`.
 */
const IMPACT_SHARD_SIZE_M = [0.45, 0.12, 0.35] as const;

/**
 * How close behind the beneficiary has to be before a car ordered to give a
 * position back actually lifts, metres.
 *
 * Two car lengths and a bit. Close enough that coming off the throttle hands the
 * place over within a corner, far enough that the instruction is not carried out
 * by parking on the racing line while the other car is still half a straight
 * away — which loses time to the rest of the field for no benefit to anyone.
 */
const CEDE_LIFT_RANGE_M = 14;
/** Up to here the driver eases off and waits for the other car to catch up. */
const CEDE_EASE_RANGE_M = 75;
const CEDE_EASE_THROTTLE = 0.35;
/** How hard. Enough to be decisive, not enough to invite a rear-end shunt. */
const CEDE_BRAKE = 0.2;
/** This much slower than the car it is letting by, and it need not slow any more, m/s. */
const CEDE_SLOWER_MS = 6;

/** How far above the road each part is mounted, metres. */
const PART_MOUNT_HEIGHT_M: Record<BodyPartId, number> = {
  frontWing: 0.16, rearWing: 0.85, sidepodL: 0.42, sidepodR: 0.42,
};

/**
 * One car's pit stop, live.
 *
 * The `result` is decided the instant the car comes to rest and does not change
 * afterwards — see `resolvePitStop` for why the whole stop is settled up front
 * — and `elapsedS` walks through it. `holdS` is added on top by the release
 * light when there is a car in the fast lane, which is the one part of a stop
 * that genuinely cannot be known in advance.
 */
/** How often a computer driver goes before the lights do. About one start in twenty has one. */
const AI_JUMPS = 0.0025;

interface PitBoxState {
  result: PitStopResult | null;
  /** Seconds since the car came to rest in the box. */
  elapsedS: number;
  /** Seconds the release light has been held for traffic, on top of the plan. */
  holdS: number;
  /** How far off the painted marks the car stopped, metres. */
  offMarksM: number;
  /** True once this visit's box has been driven past without stopping. */
  missedBox: boolean;
  /** What the crew is fitting, settled the moment the car stops. Null between stops. */
  fitting: CompoundId | null;
  /** There is a car in the box ahead, so this one has to turn out as soon as it moves. */
  sharp: boolean;
  /** Seconds the crew needs to come to a car that is off its marks. */
  shuffleS: number;
  /** When the light went green, whether the driver's foot was up when it did, and how quick they were: -1 until they go. */
  greenAt: number; footUp: boolean; reactionS: number;
  /**
   * The pit request standing on this car was made by the PIT WALL, not by the
   * driver. Only a call the wall made is a call the wall may take back.
   */
  wallCalledIn: boolean;
  /** Stationary time of this car's most recent completed stop, or 0. */
  lastStationaryS: number;
  /** Seconds this stop waited for the crew, and seconds of penalty it served. */
  queueS: number;
  penaltyS: number;
  progress: PitStopProgress;
  /** The object `pitStopOf` hands out. Reused; never reallocated. */
  view: PitStopView;
}

/** The four corners as the driver would say them. */
const CORNER_WORDS: Record<string, string> = {
  FL: 'left front', FR: 'right front', RL: 'left rear', RR: 'right rear',
};
/** Seconds the crew needs to turn round for the team's other car. */
const CREW_RESET_S = 1.2;
/** What getting up to the pit lane limit from a standstill costs, seconds. */
const PULL_AWAY_S = 1.5;
/** A team-mate this close ahead, and stopping too, will still have the crew. */
const CREW_CLASH_S = 8;
/** Tyre left at which it is finished, and the furthest a missed stop is put back. */
const TYRE_GONE = 0.24;
/** Floor lost to each metre dragged hard along the road. A race of it is a few per cent. */
const FLOOR_FILED_PER_M = 0.0000012;
const REPLAN_LAPS = 4;

/** Two cars further apart than this round the lap cannot be touching. */
const SAME_ROAD_M = 60;

/** What a stop that went wrong is called on the radio. */
const PIT_PROBLEM_TEXT: Record<NonNullable<PitStopResult['problem']>, string> = {
  'gun-slip': 'slow gun',
  'cross-thread': 'cross-threaded nut',
  'wheel-late': 'wheel not ready',
  jack: 'jack trouble',
  held: 'held for traffic',
};

/**
 * A pit stop, as everything outside the engine sees it.
 *
 * The renderer animates from this, the probe measures it, and the career will
 * read `stationaryS` off it. It is a live view of the engine's own state rather
 * than a copy, so reading it every frame costs nothing.
 */
export interface PitStopView {
  /** True while the car is stationary in its box being worked on. */
  active: boolean;
  /** Seconds since it came to rest. */
  elapsedS: number;
  /** The resolved stop, or null when there is not one. */
  result: PitStopResult | null;
  /** Where the choreography has got to. */
  progress: PitStopProgress;
  /** Seconds the release has been held for traffic in the fast lane. */
  heldForTrafficS: number;
  /** Of the wait before work starts: how long the crew was with the other car. */
  queueS: number;
  /** ...and how long the car had to stand still for a penalty. */
  penaltyS: number;
  /** How far off the marks the car stopped, metres. */
  offMarksM: number;
  /** Stationary time of this car's last completed stop, or 0 if it has none. */
  lastStationaryS: number;
  /** What is being fitted, which the car itself only has once it is let go. */
  fitting: CompoundId | null;
  /** Somebody is in the box ahead, so it will have to turn out hard. */
  sharp: boolean;
  /** Seconds the crew loses coming to a car that is off its marks. */
  shuffleS: number;
  /** Seconds since the light went green, or -1; and how long the driver took to answer it, or -1 until they do. */
  greenS: number;
  reactionS: number;
}

/** Furthest a wheel can be from the middle of its car, sideways, metres. */
const WHEEL_REACH_M = 2.2;

/** How long a player pushes at a barrier before the team says how to get out of it. */
const PLAYER_RESCUE_S = 1.8;
/** Less ground than this in that time, with the throttle down, is stuck. */
const PLAYER_STUCK_M = 4;
/** Faster than a car can grind along a wall. */
const PLAYER_AWAY_MS = 3.5;
/** A car this close ahead and hardly moving is why the player is not moving. */
const QUEUE_AHEAD_M = 14;
/** How long the marshals take over a stuck car, and the longest they wait for a gap. */
const RESCUE_WORK_S = 3;
const RESCUE_WAIT_MAX_S = 20;
/** Clear road needed behind, as seconds of the next car's travel. */
const RESCUE_GAP_S = 2.5;
/** How far inside the edge of the road they leave it, metres. */
const RESCUE_EDGE_M = 1.4;
/** Seconds a player may sit still before the car is given up for them: they are still trying things. */
const PLAYER_GIVE_UP_S = 40;

/** Share of racing speed, time at it and clear road ahead that make a car a slow one. */
const LIMPING_PACE = 0.72;
const LIMPING_AFTER_S = 2;
const LIMPING_CLEAR_M = 25;

/** How far past the white line a dying car tries to get, and off the wall. */
const VERGE_STOP_M = 2.8;
const VERGE_WALL_M = 1.4;
/** Slow enough to put it on the grass, m/s. */
const VERGE_SPEED_MS = 40;
/** Longest a car is left to roll before it is brought to a stop anyway. */
const FAILURE_ROLL_S = 25;

/** Longest a timed session waits for its last laps, in lap times. */
const FINAL_LAP_MAX = 1.6;

export class RaceEngine {
  readonly track: TrackSpline;
  /**
   * The static world: where the set dressing stands, and which of it is solid.
   *
   * Built here rather than in the renderer so that the headless validation
   * harness collides against exactly the same buildings, stands and walls the
   * browser draws.
   */
  readonly world: WorldModel;
  readonly cars: CarEntry[] = [];
  readonly raceControl: RaceControlManager;
  readonly weather: Weather;
  readonly config: SessionConfig;
  /**
   * The pit lane's plan, shared with the mesh builder and the paddock.
   *
   * Deriving box positions here from the same function that paints them is what
   * makes "stop in your box" mean anything: the simulation services a car at the
   * distance the paint is at, rather than at one arbitrary point on the lap.
   */
  readonly pitGeom: PitLaneGeometry;
  /** What the ground is made of, wherever a wheel goes. */
  readonly surfaces: SurfaceMap;

  /**
   * The live pit stop, per car, indexed by `car.index`.
   *
   * Held here rather than on `CarEntry` because it is a wholly derived thing —
   * resolved when the car stops, discarded when it leaves — and because the
   * renderer needs the SHAPE of the stop (which corner is doing what, right
   * now) rather than a countdown. `car.pitBoxTimer` remains the countdown the
   * timing screen reads; this is the choreography behind it.
   */
  private readonly pitBox: PitBoxState[] = [];

  /**
   * Whether the player's neutralised speed limit is applied for them.
   *
   * On, always, in the game. It exists as a switch for one reason: an assist is
   * worth whatever the difference is between having it and not, and that is a
   * measurement rather than an argument. `probe:neutralplayer` runs each
   * scenario twice — the same seed, the same driver, the same staged safety car
   * — and reports both, which is how the size of the defect this fixes is
   * known rather than asserted.
   */
  neutralisationAssist = true;

  /** Session elapsed time, seconds. */
  time = 0;
  /** True once the session has finished. */
  over = false;
  /** The session does not end while this is set: somebody is still being shown it. */
  holdOpen = false;
  /** Countdown before a standing start releases the cars. */
  startLights = 0;
  /** Length of the whole light sequence, hold included. */
  private startSequenceS = 0;
  /** Red pairs showing: one a second, then all five until they go out. */
  get startLightsLit(): number {
    if (this.started || this.startLights <= 0) return 0;
    return clamp(Math.floor(this.startSequenceS - this.startLights), 0, 5);
  }
  started = false;
  /** The slow lap before the race. `started` is still false: the race has not. */
  formation = false;
  /** How often the field has been put on the grid since the session began, for whoever hides the cut. */
  lineUps = 0;
  private formationHomeS = 0;
  private readonly beforeFormation: { fuel: number; front: number; rear: number; warm: number }[] = [];

  /** Cars in classified order. Rebuilt each timing tick, never reallocated. */
  readonly standings: CarEntry[] = [];

  /**
   * Impacts since the renderer last looked.
   *
   * The renderer cannot detect a collision for itself: contact is resolved
   * inside a 120Hz physics step and is over well before the next frame is
   * drawn, so a hit at 300 km/h can happen, damage the car and finish between
   * one drawn frame and the next with nothing on screen to say it did. This is
   * the only channel that carries "something just hit something" out of the
   * simulation, and it is why `EffectsDirector.reportImpact` had never once
   * fired despite being written, wired and correct.
   *
   * A plain array, drained by the renderer each frame and bounded so a pile-up
   * cannot grow it without limit. Cars are named by index rather than by
   * reference so nothing here keeps a car alive past a session.
   */
  readonly impacts: { carIndex: number; severity: number }[] = [];

  /** Told about every touch between two cars, as it happens. */
  onContact: ((a: CarEntry, b: CarEntry, severity: number) => void) | null = null;

  /**
   * The carbon lying on the circuit, and the marshals coming for it.
   *
   * In the simulation rather than the renderer because it raises FLAGS, and a
   * flag changes how the race is driven. A headless race and a rendered one
   * have to come out the same, so the thing that puts a yellow out cannot live
   * in the half of the program that only exists when there is a screen. See
   * `DebrisField.ts`.
   */
  readonly debris = new DebrisField();
  private readonly mishaps: Mishaps;

  /**
   * The environment the physics reads, rewritten PER CAR before that car steps.
   *
   * It used to be written once per step and shared, which was correct while
   * `wetness` was a session-wide scalar. It is not one any more: the water on a
   * wet circuit is deeper in the dips and shallower on the line the cars have
   * been clearing, and a car that moves two metres sideways is driving on a
   * different surface. So this is now scratch space — filled in from
   * `weather.surface` at the position the car occupies, immediately before
   * `physics.step` reads it — and nothing may hold a reference to it expecting
   * the values to still be about their own car.
   */
  readonly environment: EnvironmentState = {
    trackTempC: 38, airTempC: 24, wetness: 0, surfaceGrip: 1,
    airDensityRatio: 1, abrasion: 1,
  };

  /**
   * The pit wall, one per car, keyed by car index.
   *
   * Every car gets one because the decision is per car — a leader and a
   * backmarker on different tyres get different calls at different moments —
   * but only the player's is ever asked a question. See `updatePitWall`.
   */
  readonly pitWalls: PitWall[] = [];

  /** Who is in the garage, on a slow lap or on a fast one. Practice and qualifying only. */
  runs: SessionRuns | null = null;

  /**
   * The player's race engineer — the thing that decides when the wall speaks.
   *
   * One, not one per car, because it exists to fill the PLAYER's radio and the
   * AI has no radio to fill. See `src/race/RaceEngineer.ts` for why the team
   * channel needed something that watches an ordinary lap rather than only an
   * accident.
   */
  private readonly engineer = new RaceEngineer();
  private strategist = new StrategyWatch();

  private readonly rng: Rng;
  /** Reused neighbour records, five per car, so perception never allocates. */
  private readonly neighbourPool: Neighbour[] = [];
  /** Player control input, written by the input layer each frame. */
  /**
   * The driving aids on the player's car. None by default, so everything that
   * drives this engine without a shell measures the bare car.
   */
  playerAids: DriverAids = NO_AIDS;
  readonly playerAidState: AidState = createAidState();
  private readonly playerRoadHold: RoadHold = { track: null as unknown as TrackSpline, lateral: 0, lane: null, laneSlope: 0, walled: false, capMs: Infinity, free: false };

  readonly playerControls: VehicleControls = {
    throttle: 0, brake: 0, steer: 0,
    drsRequested: false, ersMode: 'balanced', gearRequest: 0, pitLimiter: false, speedLimitMs: 0,
    reverse: false,
  };

  /**
   * Whether a brake held on a stopped car may back the player's car up.
   *
   * Not while anything else has the car: the lights, the garage, the crew, the pit
   * aid at the wheel, the marshals, or an engine that has let go.
   */
  get playerMayReverse(): boolean {
    const car = this.playerCar;
    if (!car || !this.started || this.over) return false;
    if (car.retired || car.disqualified || car.finished || car.sittingOut) return false;
    if (car.releaseTimer > 0 || car.inPitBox || !car.pulledAwayFromBox) return false;
    if (car.inPitLane && this.playerAids.pit) return false;
    return car.staged === null && car.failing === null && this.rescueS < 0;
  }

  private timingAccumulator = 0;
  /** Broadphase scratch for the static-obstacle pass. Reused, never reallocated. */
  private readonly obstacleHits: number[] = [];
  private readonly contactHit = makeCarContactHit();

  constructor(def: TrackDefinition, config: SessionConfig, entries?: readonly Driver[]) {
    this.track = new TrackSpline(def);
    this.world = buildWorldModel(this.track);
    this.config = config;
    if (config.matchPace) this.setMatchPace(true, config.aiDifficulty ?? 'medium');
    this.pitGeom = pitLaneGeometry(def, this.track.length);
    this.surfaces = new SurfaceMap(this.track, this.world, this.pitGeom);
    this.rng = new Rng(config.seed ^ 0x1f2e3d4c);
    // Numbers of its own, so a race with nothing gone wrong in it is the race it always was.
    this.mishaps = new Mishaps(new Rng(config.seed ^ 0x3c91e7), !config.noBreakdowns);
    // Race control draws from its own stream so that adding a decision there
    // cannot shift the sequence the rest of the simulation sees. A replayed
    // race has to neutralise identically.
    const rcRng = new Rng(config.seed ^ 0x7a3b1d95);
    this.raceControl = new RaceControlManager(this.track, () => rcRng.next());
    // The track goes in, so the weather can put water on it where the circuit's
    // own elevation says water would go.
    this.weather = new Weather(def, config.seed, this.track);

    const field = entries ?? DRIVERS;
    // Race fuel: enough for the race that is actually run.
    //
    // IT USED TO BE `min(110, raceLaps x lengthKm x 0.33 + 4)` — filled per
    // KILOMETRE and emptied per SECOND, because `peakFuelBurnLps` is litres a
    // second. Those two agree at exactly one lap time and the field does not
    // run it, so every full-distance race put twenty cars on the road with
    // three quarters of the fuel they needed. Measured at Silverstone, F3:
    // 105.1 L loaded, 2.980 L a lap, dry on lap 35 of 52, and 155.0 L required.
    // Every one of those cars then coasted to a halt on the racing surface and
    // was retired `Stopped on track`, which is issue #26's 10.5 retirements a
    // race and the reason its retirement counts were not measuring attrition.
    // Full derivation and the instrumented trace: `physics/FuelPlan.ts`.
    //
    // THE DISTANCE STILL COMES FROM THE SESSION and not from `def.raceLaps`.
    // A quarter-distance race was being fuelled for a full one, which is a
    // hundred kilos of ballast nobody asked for and a slower car than the
    // player is entitled to.
    const raceLaps = config.laps || def.raceLaps;
    const fuelFor = (perf: TeamPerformance): number => {
      if (config.kind !== 'race') return 40;
      const base = baseSpecFor(perf);
      return raceFuelLoadL(raceLaps, this.track.referenceLapTime, base.fuelCapacityL, perf.powerMult,
        base.peakFuelBurnLps / BASE_JUNIOR_SPEC.peakFuelBurnLps);
    };

    for (let i = 0; i < field.length; i++) {
      const d = field[i];
      const team = getTeam(d.teamId);
      const compound: CompoundId = config.kind === 'race' ? 'medium' : 'soft';
      const car = new CarEntry(
        i, d, team, this.track,
        i === config.playerIndex,
        config.seed + i * 7919,
        fuelFor(team.performance), compound,
        config.aiDifficulty,
      );
      // Each car gets its own box. Slot order follows the entry list, which is
      // ordered by team with two cars per team — exactly the layout `boxS`
      // assumes when it puts two boxes in front of every garage.
      car.pitSlot = i;
      car.pitBoxS = this.pitGeom.boxS(i);
      // The limiter's setpoint is a property of the circuit, not of the car.
      // Monaco is 60 km/h and everywhere else is 80; the physics used to assume
      // 80 everywhere and penalise the Monaco cars for obeying it.
      car.physics.pitSpeedLimitKph = def.pitLane.speedLimitKph;
      car.physics.harvestLimitJ = harvestLimitJ(def.id, config.kind === 'race');
      this.pitBox.push({
        result: null,
        elapsedS: 0,
        holdS: 0,
        offMarksM: 0,
        missedBox: false,
        fitting: null,
        sharp: false,
        shuffleS: 0, greenAt: -Infinity, footUp: false, reactionS: -1,
        wallCalledIn: false,
        lastStationaryS: 0,
        queueS: 0,
        penaltyS: 0,
        progress: makePitStopProgress(),
        view: {
          active: false, elapsedS: 0, result: null, progress: makePitStopProgress(),
          heldForTrafficS: 0, queueS: 0, penaltyS: 0, offMarksM: 0, lastStationaryS: 0, fitting: null, sharp: false, shuffleS: 0, greenS: -1, reactionS: -1,
        },
      });
      // The strategist's number of laps, kept by the tyres: see `tyreWearRate`.
      for (const t of [car.physics.frontTires, car.physics.rearTires]) {
        t.wearScale = car.team.performance.tireWearMult * driverWear(car.driver.tyreManagement);
        t.wearRate = tyreWearRate(def, config.kind === 'race' && config.laps > 0 ? config.laps : def.raceLaps);
      }
      this.cars.push(car);
      this.standings.push(car);
      car.position = this.standings.length;
      this.pitWalls.push(new PitWall());
      for (let n = 0; n < NEIGHBOUR_SLOTS; n++) this.neighbourPool.push(createNeighbour());
    }

    // Cars outside this session's participant list are already knocked out.
    // Marking them here means the step loop, the timing tower and the standings
    // all agree without each needing to consult the config.
    if (config.participants) {
      for (const car of this.cars) {
        if (!config.participants.includes(car.index)) {
          car.eliminated = true;
          car.eliminatedInPhase = (config.qualifyingPhase ?? 1) - 1;
        }
      }
      // ...and stand below everybody who is running, from the first picture.
      this.standings.sort((x, y) => Number(x.eliminated) - Number(y.eliminated));
      this.standings.forEach((car, i) => { car.position = i + 1; });
    }

    // Art. B4.3.2 cars: entered, classified, and going nowhere. Marked here
    // rather than filtered out of `participants`, because filtering them out
    // would make them `eliminated` — which would hand them the grid slot of the
    // segment they were knocked out of instead of the one they are about to be
    // classified last in. The regulation bars the driver from running; it does
    // not strike the entry.
    if (config.withdrawn) {
      for (const car of this.cars) {
        if (config.withdrawn.includes(car.index)) {
          car.withdrawn = true;
          car.withdrawnReason = 'Recovered by the marshals in an earlier segment';
        }
      }
    }

    if (config.conditions === 'wet' || config.conditions === 'dry') {
      this.weather.settle(config.conditions);
    }
    this.planStrategies();
    this.fitStartingTyres();
    this.placeGrid();
    this.updateEnvironment();
  }

  // =========================================================================
  // Setup
  // =========================================================================

  /**
   * Whether this race obliges a car to run two dry compounds.
   *
   * The rule belongs to a Grand Prix. A Sprint — a third of the distance — has
   * never carried it, and applying it to a three-lap race sent the whole field
   * through the pit lane on lap one and told a new player they still owed a
   * stop before they had finished a lap.
   */
  get secondCompoundApplies(): boolean {
    if (this.config.kind !== 'race') return false;
    if (this.config.mandatoryStop !== undefined) return this.config.mandatoryStop;
    const laps = this.config.laps || this.track.def.raceLaps;
    return carriesSecondCompoundRule(laps, this.track.def.raceLaps);
  }

  /**
   * Puts every car on the tyre it will start the race on: the first stint of
   * its plan, unless the road is wet, in which case no plan survives and the
   * whole grid is on inters or wets like any other.
   *
   * Public because the shell rewrites the player's plan after construction.
   */
  fitStartingTyres(): void {
    if (this.config.kind !== 'race' || this.time > 0) return;
    const wet = wetCompoundFor(this.weather.wetness, this.weather.trackTempC);
    for (const car of this.cars) {
      const want = wet ?? car.plan[0]?.compound ?? car.compound;
      if (car.compound === want) continue;
      car.compound = want;
      car.usedCompounds.length = 0;
      car.usedCompounds.push(want);
      const blanketC = wet ? 60 : this.weather.trackTempC + 40;
      car.physics.frontTires.fit(want, blanketC);
      car.physics.rearTires.fit(want, blanketC);
      if (wet) car.targetPitLap = -1;
    }
  }

  /**
   * Builds each AI car's pit strategy.
   *
   * Stint length comes from the compound's wear rate against the circuit's
   * abrasion, so the number of stops is a consequence of the tyre model rather
   * than a fixed number per track. Faster cars tend toward the aggressive
   * strategy, which gives the field genuinely different plans.
   */
  private planStrategies(): void {
    if (this.config.kind !== 'race') return;
    const laps = this.config.laps || this.track.def.raceLaps;

    // Everybody works it out from the same tyres (`Strategy.fieldPlan`), and the
    // answers are close enough together that they do not all agree: some start on
    // softs and stop early, some go long. Shared out by car rather than drawn from
    // the race's own dice, so the plans can change without the race becoming
    // another race.
    //
    // A sprint has no obligation to stop, and there a single set is one of the
    // answers.
    //
    // The stops are also spread across the field. Twenty cars whose tyre model
    // happens to agree will otherwise all queue for the same lap, which in a short
    // race means the entire grid arrives at one pit box at once.
    const roll = (car: CarEntry, n: number): number => {
      const x = Math.sin((this.config.seed % 9973) * 12.9898 + car.index * 78.233 + n * 37.719) * 43758.5453;
      return x - Math.floor(x);
    };
    for (const car of this.cars) {
      const plan = fieldPlan(car.team, car.driver, this.track.def, laps, this.secondCompoundApplies, (n) => roll(car, n));
      const spread = Math.min(3, laps * 0.08) * (((car.index * 7) % 5) - 2) * 0.5;
      let last = 0;
      for (const stint of plan) {
        if (stint.pitOnLap < 0) continue;
        stint.pitOnLap = clamp(Math.round(stint.pitOnLap + spread), last + 1, Math.max(last + 1, laps - 1));
        last = stint.pitOnLap;
      }
      car.plan = plan;
      car.targetPitLap = plan[0].pitOnLap;
    }
  }

  /**
   * Places cars on the grid, or spreads them for a practice session.
   * Grid order is the current standings order (set by qualifying).
   */
  private placeGrid(): void {
    this.placeRunners();
    // ...and then everybody who is not running. Last, so that it overrides the
    // pit-lane placement a withdrawn car picks up from `placeRunners` — a
    // withdrawn car is a participant and is released with the rest of them,
    // which is precisely what it must not be.
    this.parkSittingOut();
  }

  /**
   * Puts every car sitting this period out in its own garage.
   *
   * WHY THIS EXISTS. `placeRunners` places the cars taking part and nothing
   * else, and a `CarEntry` is constructed at the world origin — so a car
   * knocked out of Q1 spent the whole of Q2 and Q3 sitting at (0, 0) with its
   * `s` still reading zero. Two things followed from that, and both of them
   * were reported from a real session at Bahrain.
   *
   * It was SOLID. `resolveContacts` skipped retired cars and cars in their box,
   * and an eliminated car is neither, so all five Q1 casualties were a single
   * stack of collision discs standing on the circuit.
   *
   * And it was INVISIBLE, because the renderer takes a car's height from
   * `elevationAt(car.s)` and `s` was zero. At Bahrain the origin lies 5.0m from
   * the centreline at s = 1948m — inside the 7.5m half-width, on the exit of
   * Turn 4 — where the road is about four metres higher than it is at the Line.
   * The cars were drawn, correctly, four metres underneath the asphalt.
   *
   * So the player was hit and knocked out of Q2 by a car that was not there, at
   * the same corner on two separate runs, which is exactly how a deterministic
   * fixed obstacle behaves. Parking the car where it actually is — in its own
   * box, under its own garage — makes the collision solver, the AI's
   * perception and the renderer all tell the same truth without any of them
   * needing a special case. `npm run probe:qualiboard` measures it.
   *
   * AND THE FIRST VERSION OF THAT FIX PARKED THEM IN THE ROAD. Issues #74 and
   * #75, reported together and one bug:
   *
   *   "q3 there are 20 cars, q2 it should've been 15 but in the pitlane there
   *    were 20 cars"
   *   "you didn't fix the phasing cars issue in the pit"
   *
   * The lateral used here was `pitLane.lateralOffsetM`, which is the FAST
   * LANE'S CENTRELINE — the line a car under the limiter drives down, and the
   * line `updatePitLane` steers every released car onto. The comment above it
   * said "behind the pit wall" and "in its own garage" and it was neither. So
   * the five cars knocked out of Q1 stood in the middle of the road for the
   * whole of Q2, which is the twenty cars the player counted in a fifteen-car
   * segment, and — being `sittingOut`, which is exactly what keeps them out of
   * `resolveContacts` — every runner released from a box further up the lane
   * drove straight through one on its way out. Measured before the fix by
   * `probe:pitcrew`: 675 to 819 samples a segment with two car bodies sharing
   * the same ground, closest approach 0.00m, on all three circuits checked.
   *
   * The same twenty cars in Q1, where nobody is parked, never came closer than
   * 2.24m at Monaco and 7.2m at Bahrain and Monza. Runner against runner was
   * never the problem; the parked cars were.
   *
   * A garage is BEHIND the frontage, not in the lane in front of it, and the
   * paddock builds a real bay there — `PIT_GARAGE_DEPTH_M` deep, with a floor,
   * an opening and a back wall. That is where an eliminated car is in real
   * life, it is out of the fast lane, out of the working lane, and out of the
   * count of cars in the pit lane.
   */
  /**
   * The middle of the working lane: where a car STOPS in the pit lane.
   *
   * Half way between the fast lane's divider and the garage frontage, which is
   * where the box is painted, where the crew stands and where the marker is
   * drawn. Read by `updatePitLane` for a car pulling in and by `placeRunners`
   * for a car that has not left its box yet, and kept in one place because
   * those two disagreeing is issue #83: the placement used the fast lane's
   * centreline and the stop used this, so a car that never moved was parked in
   * the middle of the road instead of in the box it was drawn beside.
   */
  private get pitWorkingLat(): number {
    return this.pitGeom.sign * (this.pitGeom.divider + this.pitGeom.garageFace) * 0.5;
  }

  private parkSittingOut(): void {
    // Inside the garage. `garageFace` is the lane's outer edge and the frontage
    // the paddock is built on, so a car standing `PIT_GARAGE_PARK_INSET_M`
    // beyond it is on the garage floor with the opening in front of it.
    const parkLat =
      this.pitGeom.sign * (this.pitGeom.garageFace + PIT_GARAGE_PARK_INSET_M);
    for (const car of this.cars) {
      if (!car.sittingOut) continue;
      car.placeOnTrack(this.track, car.pitBoxS, parkLat, 0);
      // Nose to the lane, like the ones in there that are only waiting.
      if (this.runs) this.runs.parkInGarage(car);
      car.inGarage = false;
      car.lap = 0;
      car.lapStartTime = 0;
      // NOT in the pit lane, because it is not: it is in the building beside
      // it. Both flags describe WHERE the car is and the renderer, the tower
      // and anything counting cars in the lane read them as such — the honest
      // reason it cannot be hit is `sittingOut`, which says whether it exists.
      // Claiming `inPitLane` for a car in a garage is what made the player
      // count twenty cars in a fifteen-car pit lane.
      car.inPitLane = false;
      car.inPitBox = false;
      // It is not queuing to be released and it is not on an out-lap; it is
      // not going anywhere. Leaving `onOutLap` set would be a claim about a lap
      // this car is never going to start.
      car.releaseTimer = 0;
      car.onOutLap = false;
      car.servicedThisVisit = true;
      car.physics.velocity.set(0, 0);
      car.physics.yawRate = 0;
    }
  }

  private placeRunners(): void {
    const startS = 0;

    // Only cars taking part. Q2 and Q3 run a reduced field; everyone else is
    // already eliminated and sits out.
    const field = this.participants;

    if (this.config.standingStart) {
      for (let i = 0; i < field.length; i++) {
        const car = field[i];
        const row = Math.floor(i / 2);
        const side = i % 2 === 0 ? 1 : -1;
        // Grid slots run backwards from the line.
        const back = 12 + row * GRID_ROW_SPACING_M;
        const s = wrapDistance(startS - back, this.track.length);
        car.placeOnTrack(this.track, s, side * GRID_SIDE_OFFSET_M, 0);
        // Everybody races to the same line, so distance is counted from the line.
        // Counted from each car's own slot, the last row led into the first corner.
        car.totalDistance = -back;
        car.gridDistance = car.totalDistance;
        car.lap = 0;
      }
      // Five pairs, one a second, then a hold nobody can count: the starter
      // chooses it, so it is drawn rather than fixed.
      this.startSequenceS = 5 + 0.4 + this.rng.next() * 2.2;
      this.startLights = this.startSequenceS;
      this.drawStarts();
      this.started = false;
      this.raceControl.raceLaps = this.config.laps || this.track.def.raceLaps;
      this.raceControl.redFlags = this.config.redFlags ?? true;
      if (this.config.formationLap && this.config.kind === 'race') {
        this.formation = true;
        this.formationHomeS = 0;
        for (const car of field) car.parading = true;
        this.raceControl.beginFormation(this.time);
      }
      return;
    }

    if (this.config.pitLaneStart) {
      // Everybody starts at the pits, and leaves under the limiter. This is how
      // every session that is not a race start actually begins — nobody is
      // teleported onto the circuit at speed. The computer's cars are taken from
      // here into their garages, and drive out when their run is due: `SessionRuns`.
      for (let i = 0; i < field.length; i++) {
        const car = field[i];
        // Each car sits in its OWN box, under its own garage, rather than being
        // stacked in a queue backwards from a single point. That is where the
        // paint is and where the buildings are, and it is where a driver
        // looking for their car would expect to find it.
        //
        // In the working lane, where the box is. On the fast lane's centreline a
        // driver who never pulls away holds up everybody behind (issue #83): a
        // car that is standing still is not moved sideways for anyone.
        car.placeOnTrack(this.track, car.pitBoxS, this.pitWorkingLat, 0);
        car.lap = 0;
        car.lapStartTime = 0;
        car.inPitLane = true;
        car.inPitBox = false;
        // In its box until it pulls out of it, whether that is in three seconds
        // or never (#83).
        car.pulledAwayFromBox = false;
        // Already "serviced": these cars are leaving the garage, not stopping
        // for a stop. Without this they would immediately try to take service
        // in the box they are parked next to.
        car.servicedThisVisit = true;
        // The lap out of the garage is an out-lap and must not be timed.
        car.onOutLap = true;
        // Put the AI in its pit-exit state so it drives the lane properly:
        // limiter on, holding the pit lane's lateral offset, until the exit.
        if (car.ai) car.ai.onPitStopComplete();
      }
      if (this.config.kind !== 'race') this.runs = new SessionRuns(this, field);

      this.started = true;
      this.startLights = 0;
      return;
    }

    // Fallback: spread the field around the lap. Used only by the validation
    // harness, which measures pace and does not want to spend a third of a
    // short session watching an out-lap.
    for (let i = 0; i < field.length; i++) {
      const car = field[i];
      const s = (i / field.length) * this.track.length;
      const lineOffset = this.track.lineOffset[this.track.indexAt(s)];
      car.placeOnTrack(this.track, s, lineOffset, this.track.targetSpeed[this.track.indexAt(s)] * 0.8);
      car.lap = 0;
      car.lapStartTime = 0;
    }
    this.started = true;
    this.startLights = 0;
  }

  /**
   * Cars taking part in this session, in the order the last segment classified
   * them.
   *
   * The ORDER is load-bearing and used to be accidental. This mapped over
   * `this.cars` and filtered, which returns car-number order however the
   * entry list was written. Art. B2.4.3a.v ends "the relative classification of
   * drivers in each of the categories (A), (B), or (C) above shall be
   * determined in accordance with the order they were classified in the
   * previous period of Qualifying" — so when several drivers set no time, the
   * previous period's order is the tie-break, and `rankSegment`'s stable sort
   * can only preserve an order it is actually given. `config.participants` is
   * written from the previous segment's classification, so mapping over it in
   * its own order is what makes that regulation come out right.
   */
  get participants(): CarEntry[] {
    const allowed = this.config.participants;
    if (!allowed) return this.cars;
    const byIndex = new Map(this.cars.map((c) => [c.index, c]));
    return allowed
      .map((i) => byIndex.get(i))
      .filter((c): c is CarEntry => c !== undefined);
  }

  /**
   * The parts of the environment that are the same everywhere on the circuit.
   * Called once per step; `applyLocalSurface` finishes the job per car.
   */
  private updateEnvironment(): void {
    this.environment.trackTempC = this.weather.trackTempC;
    this.environment.airTempC = this.weather.airTempC;
    this.environment.wetness = this.weather.wetness;
    this.environment.surfaceGrip = 1;
    this.environment.abrasion = this.track.def.surfaceAbrasion;
    this.environment.airDensityRatio = 1;
  }

  /**
   * Writes the water depth and surface condition at THIS car's position.
   *
   * Called immediately before `physics.step`, and it is the whole reason a wet
   * race is now something a driver can do anything about. Two cars a car's
   * width apart on a soaked circuit are on measurably different surfaces: one
   * on the rubbered groove that has gone slick, one beside it on abrasive
   * asphalt with more water on it and more grip in it. Neither is simply
   * "better" — which is the point, and which is what makes the wet line a
   * decision rather than a setting.
   *
   * Off the racing surface entirely — grass, gravel, the pit lane — the water
   * field does not apply and `SURFACE_GRIP` in the physics is already the
   * dominant term, so this leaves those cases alone.
   */
  private applyLocalSurface(car: CarEntry): void {
    const surf = car.physics.surface;
    if (surf !== 'track' && surf !== 'curb') {
      this.environment.wetness = this.weather.wetness;
      this.environment.surfaceGrip = 1;
      return;
    }
    const i = this.track.indexAt(car.s);
    this.environment.wetness = this.weather.surface.waterAt(i, car.lateral);
    this.environment.surfaceGrip = this.weather.surface.surfaceGripAt(i, car.lateral);
  }

  // =========================================================================
  // The pit wall
  // =========================================================================

  /**
   * The player's pit wall — the one that asks questions.
   *
   * Exposed as its own accessor because it is the whole of the API the HUD
   * needs: `engine.pitWall.pending` is the call to draw and
   * `engine.pitWall.answer(id, yes)` is the button. Everything else on this
   * class stays where it is.
   */
  get pitWall(): PitWall | null {
    const car = this.playerCar;
    return car ? this.pitWalls[car.index] ?? null : null;
  }

  /**
   * How far ahead the wall reasons, in laps.
   *
   * Three laps is roughly the distance over which a tyre decision is still a
   * decision. Shorter, and the wall is reacting rather than planning; longer,
   * and it is projecting a forecast well past the point at which the forecast
   * means anything, which is a confident way to be wrong.
   */
  private static readonly WALL_HORIZON_LAPS = 3;

  private updatePitWalls(dt: number): void {
    // Only in a race. There is no crossover call in a practice session — the
    // car comes in when the run plan says so — and asking one in qualifying
    // would be asking the driver to decide something the format has already
    // decided.
    if (this.config.kind !== 'race') return;

    const refLap = this.track.def.referencePoleTimeS;
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const horizonS = RaceEngine.WALL_HORIZON_LAPS * refLap;
    const projected = this.weather.projectedWetness(horizonS);

    for (const car of this.cars) {
      const wall = this.pitWalls[car.index];
      if (!wall) continue;
      // Only the player is asked. The AI's own strategist is `shouldPit`, which
      // reads the same crossover model — see `wetCrossoverWantsStop` — so the
      // two halves of the field are making the same call from the same numbers
      // and the AI simply does not need to be asked out loud.
      if (!car.isPlayer) continue;

      if (car.retired) { wall.reset(); this.engineer.reset(); this.strategist = new StrategyWatch(); continue; }

      const i = this.track.indexAt(car.s);
      const ctx: PitWallContext = {
        timeS: this.time,
        compound: car.compound,
        dryPreference: this.plannedDryCompound(car),
        wetness: this.weather.surface.waterAt(i, car.lateral),
        trackTempC: this.weather.trackTempC,
        lapsRemaining: Math.max(0, totalLaps - car.lap),
        refLapS: refLap,
        pitCostS: this.track.def.pitLane.transitLossS + car.team.performance.pitCrewTimeS,
        usedDryCompounds: car.usedCompounds.filter((c) => !getCompound(c).isWetWeather),
        hasRained: this.weather.hasRained,
        racing: this.started && !car.inPitLane && !car.retired && car.lap > 0,
        projectedWetness: projected,
        horizonLaps: RaceEngine.WALL_HORIZON_LAPS,
        forecast: this.weather.forecast.reading,
      };
      wall.update(dt, ctx);

      // A yes on the radio is the same thing as pressing the pit-request
      // button, and it goes through the same field so there is exactly one way
      // for a player's car to be called in.
      const box = this.pitBox[car.index];
      if (wall.boxRequested && !car.pitRequested && !car.inPitLane) {
        car.pitRequested = true;
        car.pitCompoundRequest = wall.requestedCompound;
        // Remember that this call came from the WALL. See below.
        box.wallCalledIn = true;
      }
      // "Stay out", answered yes after having agreed to box, cancels the stop.
      //
      // THE TEST IS THE FALLING EDGE, and it has to be. This used to be a
      // static conjunction — the wall is not asking, AND the driver has a pit
      // request, AND the wall has no compound, AND the driver has picked one —
      // and that is exactly the state of a driver who pressed PIT and then
      // chose a tyre on the panel. Nobody had said "stay out"; the four
      // conditions simply happened to line up.
      //
      // So a manual pit call plus a manual tyre choice cancelled itself on the
      // very next step, silently, before the car had moved: press PIT, pick
      // hard, and the request was gone 8ms later. `probe:pitstop` catches it —
      // six of its seven cases fail on it, all six of the ones that choose a
      // compound — and it is the same defect in kind as the stop this branch
      // was sent to fix, arriving down a different road.
      //
      // A request the DRIVER made is not the wall's to withdraw. Only one it
      // made itself is, and only when it actually takes it back.
      if (box.wallCalledIn && !wall.boxRequested && car.pitRequested && !car.inPitLane) {
        car.pitRequested = false;
        car.pitCompoundRequest = null;
        box.wallCalledIn = false;
      }
      if (!car.pitRequested) box.wallCalledIn = false;

      this.fileTeamRadio(car, wall, ctx);
    }
  }

  /**
   * Puts the pit wall's traffic on the team feed.
   *
   * WHY THE ENGINE FILES THIS AND NOT THE HUD. `probe:hudtext` asserts that a
   * twenty-minute race produces at least one team-owned bulletin, and it read
   * the engine's own log to do it — correctly, because the log IS the record of
   * what was said and a conversation that only exists in the DOM cannot be
   * replayed, tested or saved. The team channel was silent not because the wire
   * was broken but because everything on it hung off an accident. See
   * `RaceEngineer` for the rest of that argument.
   *
   * The wall's own strategy call goes on last and separately, because it is the
   * one message in the game the driver can answer and it must not be buried
   * under a gap update filed on the same step.
   */
  private fileTeamRadio(car: CarEntry, wall: PitWall, ctx: PitWallContext): void {
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const mate = this.cars.find((c) => c !== car && c.team.id === car.team.id) ?? null;
    const f = this.weather.forecast.reading;
    const run = Math.max(0, car.lap - 1) + car.s / this.track.length;
    const perLap = run > 0.4
      ? (car.setup.fuelLoadL - car.physics.fuelRemaining) / run : 0;
    const lapsRemaining = Math.max(0, totalLaps - car.lap);

    const notes = this.engineer.update({
      timeS: this.time,
      car,
      mate,
      standings: this.standings,
      lapsRemaining,
      refLapS: this.track.def.referencePoleTimeS,
      wetness: ctx.wetness,
      projectedWetness: ctx.projectedWetness,
      weatherEtaS: f ? f.etaS : null,
      weatherConfidence: f ? f.confidence : 0,
      fuelMarginLaps: perLap > 0.05 && lapsRemaining > 0
        ? car.physics.fuelRemaining / perLap - lapsRemaining : 99,
      racing: ctx.racing,
    });
    if (this.config.kind === 'race' && !this.config.school && !this.config.noStrategist) {
      const nextTyre = this.compoundForStint(car, true);
      const watched = this.strategist.update({
        timeS: this.time, car, mate, standings: this.standings, trackLength: this.track.length, totalLaps,
        stopCostS: ctx.pitCostS + car.penaltyHoldS() - this.cheapStopSavesS(),
        twoKinds: this.secondCompoundApplies && !this.weather.hasRained,
        neutral: this.raceControl.neutralisation !== 'none', racing: ctx.racing && this.raceControl.sessionFlag !== 'red',
        nextTyre, fullPoints: !this.config.sprint, mustStop: this.pitAdvice(car) !== null,
      });
      notes.push(...watched.notes);
      if (watched.offer) wall.propose(watched.offer, nextTyre);
    }

    for (const team of notes) {
      this.raceControl.log(
        car.driver.code + ': ' + team.kind, 'info', this.time, car.index,
        { feed: 'team', team },
      );
    }

    const call = this.engineer.callNote(wall.pending);
    if (call) {
      this.raceControl.log(
        car.driver.code + ': ' + (call.kind === 'call' ? call.message : call.kind),
        call.kind === 'call' && call.urgent ? 'warning' : 'info',
        this.time, car.index, { feed: 'team', team: call },
      );
    }
  }

  /**
   * The driver's answer to the pit wall, and the wall's reply to it.
   *
   * Routed through the engine rather than left to the HUD so that the reply
   * lands on the same log as the question — which is what makes the exchange a
   * conversation with a record rather than two unrelated pieces of UI. The
   * answer may lapse under the player's finger; that outcome is a reply too, and
   * saying nothing when it happens is the case that reads as a bug.
   */
  answerPitWall(id: number, yes: boolean): RadioAnswer {
    const wall = this.pitWall;
    const car = this.playerCar;
    if (!wall || !car) return 'lapsed';
    const compound = wall.pending?.compound ?? null;
    const outcome = wall.answer(id, yes);
    const team = this.engineer.replyNote(
      outcome, compound ? getCompound(compound).name : '',
    );
    this.raceControl.log(
      car.driver.code + ': ' + outcome, 'info', this.time, car.index,
      { feed: 'team', team },
    );
    return outcome;
  }

  /**
   * Whether the weather alone justifies a stop for this car.
   *
   * The AI's half of the same decision the pit wall makes for the player, and
   * it calls into the same `crossoverCase` — which is the whole reason that
   * function is in `Strategy` rather than here. Before this, the engine decided
   * it with two inline thresholds (`wetness > 0.4`, `wetness < 0.12`) that
   * nothing else could see, and the strategy screen's recommendation and the
   * race's behaviour had no way of agreeing except by coincidence.
   */
  /**
   * The slick this car's plan wants next — what it goes back to when the track
   * dries. Falls back to the medium for a car whose plan has run out, which is
   * the same default `compoundForStint` has always used.
   */
  private plannedDryCompound(car: CarEntry): CompoundId {
    const planned = car.plan[Math.min(car.pitStops + 1, car.plan.length - 1)];
    const c = planned ? planned.compound : 'medium';
    return isWetCompound(c) ? 'medium' : c;
  }

  private wetCrossoverWantsStop(car: CarEntry): boolean {
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const lapsLeft = Math.max(0, totalLaps - car.lap);
    if (lapsLeft <= 1) return false;
    const i = this.track.indexAt(car.s);
    const wetness = this.weather.surface.waterAt(i, car.lateral);
    const available = compoundsAvailableTo(
      car.usedCompounds.filter((c) => !getCompound(c).isWetWeather),
      this.weather.hasRained || !this.secondCompoundApplies, lapsLeft, MANDATORY_COMPOUND_MARGIN_LAPS,
    );
    // Restricted to the tyre on the car and the tyre the conditions want. Not
    // restricting it asks "is there a faster tyre", to which the answer on a
    // dry track is always "a new soft" — see `crossoverCandidates`.
    const candidates = crossoverCandidates(
      car.compound, wetness, this.weather.trackTempC, this.plannedDryCompound(car), available,
    );
    const c = crossoverCase(
      car.compound, wetness, this.weather.trackTempC, this.track.def.referencePoleTimeS,
      this.track.def.pitLane.transitLossS + car.team.performance.pitCrewTimeS,
      lapsLeft, candidates,
    );
    // A tyre that has only just been fitted does not come straight back off for
    // a marginal gain. Without this a car crossing a puddle on its out-lap
    // decides it is on the wrong tyre and pits again.
    if (car.physics.rearTires.lapsOnSet < 2 && c.lossPerLapS < 3) return false;
    return c.worthIt;
  }

  // =========================================================================
  // Main step
  // =========================================================================

  /**
   * True if `time` would be the fastest sector `index` anyone has set this
   * session — the purple-sector test.
   */
  isSessionBestSector(index: number, time: number): boolean {
    if (time <= 0) return false;
    for (const car of this.cars) {
      const best = car.bestSectors[index];
      if (best > 0 && best < time - 1e-4) return false;
      // A sector counts from the moment it is driven, not from the end of its lap. On lap one
      // nobody has a best yet, and the last car on the road used to be shown the fastest first sector.
      const now = index < car.currentSectorIndex && !car.currentLapInvalidated && !car.onOutLap ? car.currentSectors[index] : 0;
      if (now > 0 && now < time - 1e-4) return false;
    }
    return true;
  }

  /** Advances the simulation by exactly one fixed physics step. */
  step(): void {
    if (this.over) return;
    const dt = PHYSICS_DT;

    this.time += dt;
    // How many cars are actually circulating, which is most of why a racing
    // line dries first. A red-flagged circuit dries at the rate the sun dries
    // it and no faster.
    let running = 0;
    for (const c of this.cars) if (!c.retired && !c.eliminated && !c.inPitLane) running++;
    this.weather.setTraffic(running);
    this.weather.update(dt);
    this.updateEnvironment();
    this.updatePitWalls(dt);

    // Start lights.
    if (this.formation) this.watchFormation(dt);
    else if (!this.started) {
      this.startLights -= dt;
      if (this.startLights <= 0) {
        this.started = true;
        this.lightsOutAt = this.time;
        this.raceControl.log('Lights out and away we go', 'info', this.time);
      }
    }

    const wetness = this.weather.wetness;

    // 1. Timing and standings at 20Hz. Positions do not need 120Hz updates and
    //    the sort is the most expensive non-physics work in the loop.
    this.timingAccumulator += dt;
    if (this.timingAccumulator >= 0.05) {
      this.timingAccumulator = 0;
      this.updateStandings();
      if (this.cars[0]?.physics.spec.rules === 'f1') this.updateOverride();
      else this.updateDrsEligibility();
    }

    // 2. Per-car update.
    // Marshals recover the stopped cars. Without this a retirement holds a
    // local yellow for the rest of the race, which keeps the safety car
    // deployed permanently and turns every remaining lap into a safety-car lap.
    this.updateRecoveries(dt);
    // ...and collect the carbon. Same shape, same reason: without it a wing
    // that came off in lap two is still on the racing line at the flag.
    this.updateDebris(dt);

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      // A wreck is not stepped, so nothing else in this loop will refresh the
      // pose the renderer interpolates FROM — and a stale one is drawn as a car
      // sliding back and forth over its final step for the rest of the session.
      // See `CarEntry.holdPose` and issue #58.
      if (car.retired) { this.settleWreck(car, dt); continue; }
      // Cars taking no part in this period: knocked out of an earlier segment
      // (Art. B2.4.2a-b), or entered and barred from running by Art. B4.3.2.
      // Both stay parked in their garage for the whole period, and both are
      // held by the same branch on purpose — see `CarEntry.sittingOut`. Testing
      // them separately here is how the two drifted apart in the first place.
      if (car.sittingOut) { this.holdOnGrid(car); continue; }

      // Held in the garage until this car's release slot comes round.
      if (car.releaseTimer > 0) {
        car.releaseTimer -= dt;
        this.holdOnGrid(car);
        continue;
      }

      // In its garage, or on its way in or out of it.
      if (car.run && this.runs!.step(car, dt)) continue;

      this.updateAero(car);
      this.updateSurface(car);
      this.buildPerception(car);

      let controls: VehicleControls;
      if (car.isPlayer) {
        controls = this.playerControls;
      } else {
        car.ai!.onConditionsChanged(wetness);
        controls = car.ai!.update(dt, car.physics, car.s, car.lateral, car.perception);
        if (car.staged) controls = car.staged;
      }

      // Before the lights go out nobody moves.
      if (!this.started && !this.formation && !this.movesEarly(car, controls)) {
        this.holdOnGrid(car);
        continue;
      }

      copyControls(controls, car.appliedControls);
      // Applied to the COPY, not to `playerControls`. The player's own control
      // block is owned by the input layer and rewritten once per rendered
      // frame, while this runs once per physics step; writing the assist back
      // into it would leave a stale brake application behind whenever the assist
      // stopped applying between two input frames.
      if (car.isPlayer) {
        this.applyNeutralisationAssist(car, car.appliedControls);
        this.applyPitLaneAssist(car, car.appliedControls);
        // AFTER the two above, so anti-lock also covers the braking they add.
        applyDriverAids(
          this.playerAids, car.physics, car.appliedControls,
          car.inPitLane ? null : this.track, car.s, this.playerAidState, dt,
          this.roadHoldFor(car), car.inPitLane ? null : car.perception.hazard,
        );
      } else {
        const since = this.time - this.lightsOutAt;
        if (this.started && since < car.reactionS) { car.appliedControls.throttle = 0; car.appliedControls.brake = 1; }
        else if (since < 6 && car.physics.speedMs < 45) car.appliedControls.throttle *= car.launchShare;
        this.applyCedeInstruction(car, car.appliedControls);
      }
      if (car.failing !== null) this.applyFailure(car, dt);
      if (car.inPitLane) {
        car.appliedControls.steer = car.pitSteer;
        car.physics.slipSteerBlend = 0;
      }
      car.physics.drsAvailable = car.physics.spec.rules === 'f1' ? this.wingsAllowed(car) : this.isDrsAllowed(car);
      // Where the car is BEFORE it moves, for the swept test against the solid
      // world below. Recorded here rather than at the end of the previous step
      // so that a car which was teleported (placed on the grid, reset by a
      // probe, craned back on) sweeps from where it now is and not from where
      // it used to be several hundred metres away.
      car.prevX = car.physics.position.x;
      car.prevZ = car.physics.position.y;
      car.prevHeading = car.physics.heading;
      // The same instant in TRACK space, which is where every height in the
      // scene comes from. Recorded here so the five numbers the renderer
      // interpolates between all describe the top of this one step — see
      // `CarEntry.prevS` and issue #54.
      car.prevS = car.s;
      car.prevLateral = car.lateral;
      // Last thing before the step: the water and the surface under THIS car.
      this.applyLocalSurface(car);
      car.physics.step(dt, car.appliedControls, this.environment);

      // Attrition from riding kerbs, running through gravel and holding the
      // engine against the limiter. Small per-second rates, so this is a
      // race-distance cost rather than a corner-by-corner one — which is what
      // gives a track-limits rule real teeth over a stint.
      if (car.blendRemainingM > 0) {
        car.blendRemainingM = Math.max(0, car.blendRemainingM - car.physics.speedMs * dt);
      }

      car.damage.applyWear(dt, car.physics.surface, car.physics.speedMs, car.physics.rpmFraction);
      if (car.physics.plankLoad > 0.15) car.damage.scrape(car.physics.plankLoad * car.physics.speedMs * dt * FLOOR_FILED_PER_M);
      const trouble = this.formation ? null : this.mishaps.step(car, dt, this.weather.airTempC, this.debris.piles);
      if (trouble && this.config.kind !== 'practice') {
        this.raceControl.log(car.driver.code + ': ' + trouble.kind, trouble.kind === 'puncture' ? 'critical' : 'info',
          this.time, car.index, { feed: 'team', team: trouble });
      }
      if (car.damage.specDirty) car.physics.spec = car.damage.applyTo(car.physics.baseSpec);

      const crossedLine = car.updateProjection(this.track);
      // After the projection, so a part that has just come off is filed at the
      // lap distance and lateral offset the car is at NOW — which is the place
      // the marshals will be sent to and the sector that shows the yellow.
      this.updateShedParts(car);
      this.enforceBarriers(car, dt);
      this.collideWithObstacles(car, dt);
      this.updateSectorTiming(car);
      this.updatePitLane(car, dt);

      if (this.formation) { if (car.damage.worst().health < 0.999) car.damage.repair(); continue; }
      if (crossedLine) this.onCrossLine(car);
      this.checkReliability(car, dt);
      if (car.isPlayer) {
        this.watchForStuckPlayer(car, dt);
        if (this.paceMatch && (car.inPitLane || car.stuckTimer > 0 || this.raceControl.neutralisation !== 'none')) this.paceMatch.spoil();
      }
      this.checkStranded(car, dt);
    }

    // 3. Contact resolution between cars.
    this.resolveContacts();

    // 3b. The step's final pose, published as the render pose.
    //
    // Here rather than inside the loop because barriers, obstacles and contact
    // resolution all move cars AFTER their own step, and a pose captured before
    // those would draw a car inside the wall it was just pushed out of.
    //
    // The renderer overwrites these every frame with an interpolated pose (see
    // `CarEntry.renderX`). This assignment is what everything that runs WITHOUT
    // a renderer reads — every probe that drives `CameraDirector` directly — so
    // those keep seeing the solver's own pose and are unaffected.
    for (const car of this.cars) {
      car.renderX = car.physics.position.x;
      car.renderZ = car.physics.position.y;
      car.renderHeading = car.physics.heading;
      car.renderS = car.s;
      car.renderLateral = car.lateral;
    }

    // 4. Race control.
    if (!this.formation) this.raceControl.update(
      dt, this.cars, this.standings, this.time,
      this.config.kind === 'race', this.weather.wetness, this.debris,
    );
    const leadLap = this.leaderLap();
    for (const car of this.cars) {
      car.blueFlag = this.config.kind === 'race' && this.raceControl.shouldShowBlueFlag(car, this.cars);
      // A car on the lead lap holds the racing line while the lapped runners
      // come past — Art. 55.14 / B5.13.4c.
      car.holdRacingLine = this.raceControl.lappedCarsWaved && car.lap >= leadLap;
    }

    if (this.raceControl.readyToRestart) this.restartFromGrid();

    // 5. Session end.
    this.checkSessionEnd();
  }

  private holdOnGrid(car: CarEntry): void {
    // A held car is not stepped either, and the same staleness applies: the
    // three branches that call this all `continue` before the pose capture. See
    // `CarEntry.holdPose`.
    car.holdPose();
    // Hold the car stationary without letting the physics drift it.
    car.physics.velocity.set(0, 0);
    car.physics.yawRate = 0;
    car.physics.localVelX = 0;
    car.physics.localVelY = 0;
    car.appliedControls.throttle = 0;
    car.appliedControls.brake = 1;
    car.holdClock(this.time);
  }

  // =========================================================================
  // Aerodynamic interaction
  // =========================================================================

  /**
   * Dirty air and slipstream.
   *
   * Rather than raycasting backward from every leader (twenty rays a frame for a
   * result that is a pure function of the gap), this uses the gap the timing loop
   * already computed. A car in the 30m wake loses up to 40% of its downforce and
   * up to 20% of its drag — so it corners worse and goes faster in a straight
   * line, which is precisely the trade-off that makes following hard and DRS
   * necessary.
   *
   * The loss is scaled by the circuit's dirty-air sensitivity, which is why
   * following is survivable at Monza and hopeless at Monaco.
   */
  private updateAero(car: CarEntry): void {
    let closestGap = Infinity;
    let lateralAlignment = 0;

    for (const other of this.cars) {
      if (other === car || other.retired || other.inPitLane) continue;
      const gap = loopDelta(car.s, other.s, this.track.length);
      // Only cars ahead, within the wake length.
      if (gap <= 0.5 || gap > TOW_LENGTH_M) continue;
      if (gap < closestGap) {
        closestGap = gap;
        // A car offset to one side leaves cleaner air alongside it, so the
        // follower can move out of the wake — which is how a driver "gets out of
        // the dirty air" onto a different line.
        const lateralSep = Math.abs(other.lateral - car.lateral);
        lateralAlignment = clamp01(1 - lateralSep / 3.2);
      }
    }

    if (closestGap === Infinity) {
      car.physics.dirtyAirDownforceMult = damp(car.physics.dirtyAirDownforceMult, 1, 6, PHYSICS_DT);
      car.physics.slipstreamDragMult = damp(car.physics.slipstreamDragMult, 1, 6, PHYSICS_DT);
      return;
    }

    // Wake strength falls off with distance.
    const proximity = clamp01(1 - closestGap / WAKE_LENGTH_M);
    const strength = proximity * lateralAlignment * this.track.def.dirtyAirSensitivity;

    const dfTarget = 1 - MAX_DIRTY_AIR_LOSS * strength;
    const tow = clamp01(1 - closestGap / TOW_LENGTH_M);
    const dragTarget = 1 - MAX_SLIPSTREAM_GAIN * tow * lateralAlignment;

    car.physics.dirtyAirDownforceMult = damp(car.physics.dirtyAirDownforceMult, dfTarget, 8, PHYSICS_DT);
    car.physics.slipstreamDragMult = damp(car.physics.slipstreamDragMult, dragTarget, 8, PHYSICS_DT);
  }

  /**
   * Keeps cars inside the circuit.
   *
   * Every real track is bounded by a barrier or a wall, and without one a car
   * that runs wide simply keeps travelling — during development one ended up
   * 126 metres off the road, still "racing", permanently stuck in a gravel trap
   * generating a yellow flag for the rest of the session.
   *
   * The barrier is modelled as a lateral limit. This function owns only the
   * geometry — where the wall is and how far the car has gone through it — and
   * hands the velocity response to the vehicle model, which bounces the car off
   * with a restitution scaled by how square the hit was: a graze slides along
   * the wall, a square-on hit rebounds onto the circuit, and a hard enough one
   * damages or ends the car's race. Street circuits have walls right at the
   * track edge, which is why Monaco punishes a mistake Silverstone forgives.
   */
  private enforceBarriers(car: CarEntry, dt: number): void {
    const idx = this.track.indexAt(car.s);
    const halfWidth = this.track.width[idx] * 0.5;
    // The limit is where the barrier ACTUALLY stands at this node, on this
    // side, read from the world model. It used to be a flat fourteen metres
    // (two and a half on a street circuit) all the way round, which is wrong
    // wherever the circuit doubles back within that distance of itself: the
    // barrier is drawn pulled in, but the containment kept letting cars run
    // out to the nominal figure — straight through the wall on screen and into
    // the corridor between two sections of circuit.
    const lat0 = car.lateral;
    // `containment`, not `barrierOffsets`: the same line wherever a wall
    // stands, but closed across the gaps BETWEEN walls. A gap in the chain is
    // not an invitation to leave — the chain resumes two metres off the track
    // edge at the far end of it, and a car that used the gap to get fifteen
    // metres out arrives beside a wall it is already behind. See
    // `containmentOffsets`.
    const off = lat0 >= 0
      ? this.world.containment.left[idx]
      : this.world.containment.right[idx];
    // A zero offset means the barrier gives way to the pit lane or the
    // paddock. There the pit wall is the boundary, and it is enforced as a real
    // object by `collideWithObstacles`; the spline limit only has to stop a car
    // wandering off into the landscape behind it.
    // `garageFace` is already measured from the centreline, not from the track
    // edge — adding the half width to it puts the backstop several metres
    // behind the garages, which is where a car that lost its pit-lane flag
    // ended up parked.
    let limit = off > 0 ? halfWidth + off : this.pitGeom.garageFace;

    if (car.inPitLane) {
      // A car in the pit lane is still contained — just by a different wall.
      //
      // This used to return immediately, leaving pit-lane cars with NO
      // containment at all. That was survivable when the only way to be in the
      // pit lane was to deliberately drive into it, but garage starts put every
      // car in the lane at the start of every practice and qualifying session.
      // Any car whose flag failed to clear could then drive through the
      // barriers and out across the landscape — which is exactly the "stranded
      // a hundred metres outside the fence" state.
      const pitLat = this.track.def.pitLane.lateralOffsetM;
      limit = Math.abs(pitLat) + 6;
      // The other side of the lane is the pit wall, and that is a real object
      // in `collideWithObstacles` — solid from the lane as well as from the
      // circuit. It used to be enforced here as a second, spline-relative
      // clamp, which meant two mechanisms fighting over the same car through
      // the entry and exit tapers and a car at speed slipping between them.
      if (Math.abs(car.lateral) <= limit) return;
    }

    const lat = car.lateral;
    if (Math.abs(lat) <= limit) return;

    const side = Math.sign(lat);
    const nx = this.track.nx[idx] * side;
    const nz = this.track.nz[idx] * side;

    // Correct along the wall normal ONLY, by exactly the overlap.
    //
    // Rebuilding the position from (s, limit) instead looks equivalent but pins
    // the car: it overwrites the along-track component with a value from before
    // this step, so a car against the barrier stops making progress and sits
    // there for the rest of the session. One did exactly that at Parabolica.
    const overlap = Math.abs(lat) - limit;
    car.physics.position.x -= nx * overlap;
    car.physics.position.y -= nz * overlap;
    car.lateral = side * limit;

    // The velocity response — restitution, scrape and yaw damping — belongs to
    // the vehicle model, which owns `velocity` and the body-frame copy of it
    // that has to stay in step. See VehiclePhysics.collideWithBarrier.
    const severity = car.physics.collideWithBarrier(nx, nz, dt);
    this.onSolidImpact(car, severity, nx, nz, 'the barrier');
  }

  /**
   * Books the consequences of hitting something immovable.
   *
   * Shared by the circuit's barrier line, the pit wall and every static
   * obstacle in the world, so a car that drives into a grandstand is punished
   * exactly as hard as one that drives into an armco at the same speed and the
   * same angle. Severity comes from the vehicle model and is the closing speed
   * ALONG THE CONTACT NORMAL as a fraction of the write-off speed — so it
   * already carries both the speed and the angle of the impact, and a
   * glancing brush at 300 km/h costs less than a square-on hit at 80.
   */
  private onSolidImpact(
    car: CarEntry, impact: number, nx: number, nz: number, what: string,
  ): void {
    this.reportImpact(car, impact);
    const severity = impact * (car.isPlayer ? this.playerAids.damage : 1);
    // Decided before the damage is applied, because the damage model needs to
    // know: an impact that ends the session destroys the bodywork it hit, and
    // one that does not merely wears it. See `CarDamage.applyImpact`.
    const writeOff = severity > 0.72;
    // The field's own line is higher: twenty cars that each brush a wall now and then may not all end up slow.
    if (severity > (car.isPlayer ? WALL_MARKS_PLAYER : 0.25)) {
      this.applyContactDamage(
        car, severity, zoneFor(car.physics.heading, nx, nz), writeOff, 'solid',
      );
      const where = this.track.cornerNameAt(car.s) || 'the exit';
      this.raceControl.log(
        car.driver.code + ' into ' + what + ' at ' + where,
        severity > 0.6 ? 'critical' : 'warning', this.time, car.index,
        {
          feed: 'either',
          notice: {
            parties: [car.driver.code], where: where.toUpperCase(),
            offence: 'CONTACT WITH ' + what.toUpperCase(), status: 'NOTED',
          },
          team: { kind: 'off', corner: where, hit: what, heavy: severity > 0.6 },
        },
      );
    }
    // `&& !car.finished`: the same rule `checkReliability` and `checkStranded`
    // carry. A driver who parks it in the wall on the slowing-down lap has still
    // finished the race and is still classified on it. The damage is applied
    // above either way — the car is wrecked, it is simply not a DNF. Issue #44.
    if (writeOff && !car.finished && !car.retired) {
      // The severity goes with the retirement: a car folded into a barrier is a
      // crane job with a debris sweep after it, not something four marshals
      // push through a gap. See `Recovery.ts`.
      car.retire('Accident', this.time, severity);
      // A written-off car is stationary. Retiring without this left the wreck
      // carrying its impact speed, so the HUD kept reading a speed for a car
      // that was out of the race and pinned against a barrier.
      car.physics.stop();
      // Nobody has a foot on anything in a car that is out.
      car.appliedControls.throttle = 0;
      car.appliedControls.brake = 0;
      this.raceControl.log(
        car.driver.code + ' is out on the spot — heavy impact',
        'critical', this.time, car.index,
        {
          feed: 'either',
          notice: {
            parties: [car.driver.code], where: (this.track.cornerNameAt(car.s) || '').toUpperCase(),
            offence: 'CAR STOPPED', status: 'RECOVERY IN PROGRESS',
          },
          team: { kind: 'retired', reason: 'heavy impact' },
        },
      );
    }
  }

  /**
   * Car versus the solid world: buildings, grandstands, the pit wall and the
   * walls down the pit entry and exit roads.
   *
   * Before this the only thing keeping a car in the world was a lateral limit
   * on the spline, which is a fine model of a barrier that follows the track
   * and no model at all of a building standing beside it. Everything else was
   * scenery in the literal sense — the car drove through it.
   *
   * The car is the same three discs `resolveContacts` uses, so its footprint
   * here and its footprint against another car are the same shape. Each disc is
   * tested against the obstacle's oriented box by the standard closest-point
   * construction, the deepest contact wins, and the response is handed to
   * `VehiclePhysics.collideWithBarrier` — the same restitution, scrape and yaw
   * damping the circuit's own barrier uses, so hitting a wall feels like
   * hitting a wall wherever the wall came from.
   *
   * TWO passes, and the order matters.
   *
   * `sweepIntoObstacles` runs first and asks where along this step's motion the
   * car FIRST touched something, then puts it there. The pass below it asks only
   * about the position the car is at now. On its own that second question is not
   * enough, and the reason is arithmetic: a step at 120Hz is 8.3ms, so a car at
   * 72 m/s covers 0.6m in one, and a barrier box is 1.2m thick in plan. Sample
   * the endpoints of a 0.6m stride either side of a thin wall and both are
   * legitimately clear of it — the wall passes between two consecutive frames
   * and never reports a contact at all. That is a tunnel, and it does not need
   * anything exotic to happen: driving at a barrier at 260 km/h is enough.
   *
   * The discrete pass is kept because the swept one does not replace it. A car
   * resting against a wall, or pushed into one by another car after this runs,
   * has no motion to sweep and still has to be pushed back out.
   */
  private collideWithObstacles(car: CarEntry, dt: number): void {
    const field = this.world.obstacles;
    if (field.isEmpty) return;

    const p = car.physics;
    const reach = DISC_OFFSETS_M[0] + DISC_RADIUS_M;

    // ONE broadphase query for both passes. A circle around the midpoint of the
    // step's motion, grown by half its length, contains the whole swept
    // footprint and therefore also the end position the discrete pass needs —
    // so sweeping costs no extra grid work, which is what makes it affordable
    // for twenty cars at 120Hz.
    const travelX = p.position.x - car.prevX;
    const travelZ = p.position.y - car.prevZ;
    const travel = Math.hypot(travelX, travelZ);
    field.query(
      (car.prevX + p.position.x) * 0.5,
      (car.prevZ + p.position.y) * 0.5,
      reach + travel * 0.5,
      this.obstacleHits,
    );

    this.sweepIntoObstacles(car, dt, travel);

    const sinH = Math.sin(p.heading);
    const cosH = Math.cos(p.heading);

    for (const oi of this.obstacleHits) {
      const o: Obstacle = field.obstacles[oi];
      let bestPen = 0;
      let bnx = 0;
      let bnz = 0;

      for (const off of DISC_OFFSETS_M) {
        const dx = p.position.x + sinH * off - o.x;
        const dz = p.position.y + cosH * off - o.z;
        // Into the box's frame: local +X across the track, +Z along it.
        const lx = dx * o.cos - dz * o.sin;
        const lz = dx * o.sin + dz * o.cos;
        const qx = clamp(lx, -o.halfX, o.halfX);
        const qz = clamp(lz, -o.halfZ, o.halfZ);
        const ex = lx - qx;
        const ez = lz - qz;
        const d = Math.hypot(ex, ez);

        let pen: number;
        let nlx: number;
        let nlz: number;
        if (d > 1e-6) {
          pen = DISC_RADIUS_M - d;
          if (pen <= 0) continue;
          nlx = ex / d;
          nlz = ez / d;
        } else {
          // The disc's centre is inside the box. Push it out through the
          // nearest face rather than an arbitrary one, so a car that somehow
          // ends up inside a building comes out of the side it went in.
          const outX = o.halfX - Math.abs(lx);
          const outZ = o.halfZ - Math.abs(lz);
          if (outX < outZ) {
            pen = outX + DISC_RADIUS_M;
            nlx = lx >= 0 ? 1 : -1;
            nlz = 0;
          } else {
            pen = outZ + DISC_RADIUS_M;
            nlx = 0;
            nlz = lz >= 0 ? 1 : -1;
          }
        }

        if (pen > bestPen) {
          bestPen = pen;
          bnx = nlx * o.cos + nlz * o.sin;
          bnz = -nlx * o.sin + nlz * o.cos;
        }
      }

      if (bestPen <= 0) continue;

      // Separate along the contact normal only — the same rule, and for the
      // same reason, as the barrier: rebuilding the position from the spline
      // pins the car in place.
      p.position.x += bnx * bestPen;
      p.position.y += bnz * bestPen;

      // `collideWithBarrier` wants the normal pointing the way the car was
      // travelling when it hit, which is into the obstacle.
      const severity = p.collideWithBarrier(-bnx, -bnz, dt);
      this.onSolidImpact(car, severity, -bnx, -bnz, OBSTACLE_NAMES[o.kind]);
    }
  }

  /**
   * The swept half of the static-world collision: where along this step's
   * motion did the car first touch something, and put it there.
   *
   * The car's footprint is the same three discs as everywhere else, and each
   * one traces a segment from where it was at the top of the step to where it
   * is now. A disc of radius r sweeping against a box is, by the standard
   * Minkowski argument, a POINT sweeping against that box grown by r — so each
   * test is a ray against a box in the box's own frame, which the slab method
   * answers in a handful of multiplies. Growing the box squares off the corners
   * that ought to be rounded, which can register a corner contact a couple of
   * centimetres early; erring toward "solid" is the right way to be wrong here.
   *
   * The earliest contact across every disc and every candidate box wins, the
   * car is placed at that fraction of its motion, and the impact is booked
   * exactly as the discrete pass books one. Everything after the contact point
   * is discarded, which is the whole point: the car stops AT the wall instead of
   * being teleported to the far side of it and asked afterwards where it is.
   *
   * @param travel length of this step's motion, m — already computed by the
   *   caller for the broadphase.
   */
  private sweepIntoObstacles(car: CarEntry, dt: number, travel: number): void {
    const p = car.physics;
    // Below a few centimetres the endpoint test cannot miss anything, and above
    // a few metres this is not a step of motion at all — it is a car being
    // placed on the grid, recovered by the marshals or reset by a probe, and
    // sweeping the line to wherever it came from would collide it with every
    // wall in between.
    if (travel < 0.02 || travel > 8) return;

    // Captured before anything below moves the car.
    const moveX = p.position.x - car.prevX;
    const moveZ = p.position.y - car.prevZ;

    const sin1 = Math.sin(p.heading);
    const cos1 = Math.cos(p.heading);
    const sin0 = Math.sin(car.prevHeading);
    const cos0 = Math.cos(car.prevHeading);

    let bestT = Infinity;
    let bnx = 0;
    let bnz = 0;
    let bestIndex = 0;

    const all = this.world.obstacles.obstacles;
    for (const oi of this.obstacleHits) {
      const o: Obstacle = all[oi];
      // The box grown by the disc radius, so the disc becomes a point.
      const ex = o.halfX + DISC_RADIUS_M;
      const ez = o.halfZ + DISC_RADIUS_M;

      for (const off of DISC_OFFSETS_M) {
        // The disc's path, taken relative to the box centre and rotated into
        // the box's frame — the same frame convention as the discrete pass.
        const ax = car.prevX + sin0 * off - o.x;
        const az = car.prevZ + cos0 * off - o.z;
        const bx = p.position.x + sin1 * off - o.x;
        const bz = p.position.y + cos1 * off - o.z;

        const lax = ax * o.cos - az * o.sin;
        const laz = ax * o.sin + az * o.cos;
        const lbx = bx * o.cos - bz * o.sin;
        const lbz = bx * o.sin + bz * o.cos;

        // Already overlapping at the top of the step: not a tunnel, and the
        // discrete pass owns it.
        if (Math.abs(lax) < ex && Math.abs(laz) < ez) continue;

        const dx = lbx - lax;
        const dz = lbz - laz;

        // Slab method. `tIn` climbs to the last entry, `tOut` falls to the
        // first exit; they cross over when the ray misses the box entirely.
        let tIn = 0;
        let tOut = 1;
        // Which face the ray enters through, as a local-frame unit normal.
        let nlx = 0;
        let nlz = 0;

        let miss = false;
        for (let axis = 0; axis < 2 && !miss; axis++) {
          const a = axis === 0 ? lax : laz;
          const d = axis === 0 ? dx : dz;
          const e = axis === 0 ? ex : ez;
          if (Math.abs(d) < 1e-9) {
            // Parallel to this pair of faces: either inside the slab for the
            // whole sweep, or outside it for the whole sweep.
            if (Math.abs(a) > e) miss = true;
            continue;
          }
          let t1 = (-e - a) / d;
          let t2 = (e - a) / d;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          // Whichever of the two faces is entered, it is always the one facing
          // INTO the oncoming ray, so its outward normal is simply -sign(d).
          // This does not depend on which of t1/t2 turned out to be the smaller
          // and must not be flipped along with them: doing so hands back an
          // inward normal for every approach from the box's positive side,
          // which pushes the car through the wall instead of stopping it at it.
          const sign = d > 0 ? -1 : 1;
          if (t1 > tIn) {
            tIn = t1;
            nlx = axis === 0 ? sign : 0;
            nlz = axis === 0 ? 0 : sign;
          }
          if (t2 < tOut) tOut = t2;
          if (tIn > tOut) miss = true;
        }
        // `nlx === 0 && nlz === 0` means the entry time never moved off zero,
        // i.e. the start point was already inside the grown box on both axes.
        if (miss || tIn > tOut || tIn >= bestT || (nlx === 0 && nlz === 0)) continue;

        bestT = tIn;
        bnx = nlx * o.cos + nlz * o.sin;
        bnz = -nlx * o.sin + nlz * o.cos;
        bestIndex = oi;
      }
    }

    if (bestT === Infinity) return;

    // Stop the car at the contact point, held a hair off the surface so the
    // discrete pass finds no penetration and does not book the same impact a
    // second time.
    const skin = 1e-3;
    p.position.x = car.prevX + moveX * bestT + bnx * skin;
    p.position.y = car.prevZ + moveZ * bestT + bnz * skin;

    const severity = p.collideWithBarrier(-bnx, -bnz, dt);
    this.onSolidImpact(car, severity, -bnx, -bnz, OBSTACLE_NAMES[all[bestIndex].kind]);
  }

  /** Puts each wheel on what is drawn under it. See `SurfaceMap`. */
  private updateSurface(car: CarEntry): void {
    const track = this.track;
    const idx = track.indexAt(car.s);
    const p = car.physics;
    p.bankingRad = track.banking[idx];
    p.gradeRatio = track.gradeAt(car.s);

    if (car.inPitLane) {
      p.surface = 'pitlane';
      return;
    }
    // Far enough from both white lines that no wheel can be over one.
    if (Math.abs(car.lateral) < track.width[idx] * 0.5 - WHEEL_REACH_M) {
      p.surface = 'track';
      return;
    }
    const map = this.surfaces;
    p.surface = bodySurfaceOf(map.at(car.s, car.lateral));

    const turned = p.heading - track.headingAt(car.s);
    const c = Math.cos(turned), n = Math.sin(turned);
    const front = p.spec.cogToFrontM;
    const rear = front - p.spec.wheelbaseM;
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? front : rear;
      const across = i === WHEEL_FL || i === WHEEL_RL ? HALF_TRACK_M : -HALF_TRACK_M;
      const s = car.s + along * c - across * n;
      const lat = car.lateral + along * n + across * c;
      const kind = map.at(s, lat);
      p.wheelSurface[i] = kind;
      p.wheelSink[i] = kind === 'gravel' ? map.sinkAt(s, lat) : 1;
    }
  }

  // =========================================================================
  // Perception
  // =========================================================================

  /**
   * Fills a car's perception with the cars around it.
   *
   * One O(n) sweep per car, writing into pre-allocated records. At twenty cars
   * that is 400 comparisons per step, which is nothing next to the physics.
   */
  private buildPerception(car: CarEntry): void {
    const p = car.perception;
    const base = car.index * NEIGHBOUR_SLOTS;
    const len = this.track.length;

    let bestAhead = Infinity;
    let bestBehind = -Infinity;
    let aheadCar: CarEntry | null = null;
    let behindCar: CarEntry | null = null;
    let leftCar: CarEntry | null = null;
    let rightCar: CarEntry | null = null;

    // The collision picture, which is a different question to the racing one.
    //
    // `hazardCar` is whatever imposes the LOWEST safe speed rather than whatever
    // is nearest — a stopped car sixty metres away is a bigger problem than a
    // fast one at twenty, and picking by distance gets that backwards. Scored
    // with a reference deceleration here because the engine is choosing between
    // candidates, not deciding how hard to brake; the controller redoes the
    // arithmetic with its own live grip.
    let hazardCar: CarEntry | null = null;
    let hazardGap = 0;
    let hazardScore = Infinity;
    let roomLeft = Infinity;
    let roomRight = Infinity;
    const ourSpeed = car.physics.speedMs;

    // The nearest car that has STOPPED on the road in front of us.
    //
    // A third picture, separate from both the racing one (`ahead`) and the
    // collision one (`hazard`), because it answers a third question: is there
    // something here that has to be driven ROUND. `hazard` cannot answer it —
    // it is filtered to the corridor this car is already driving down, so it
    // disappears the moment the avoidance starts working and the car steers
    // straight back into what it was avoiding. This one has no corridor filter
    // and carries the obstacle's own lateral position, which is the number the
    // controller needs to pick a side.
    let blockCar: CarEntry | null = null;
    let blockGap = Infinity;
    const blockLook = clamp(
      ourSpeed * BLOCKAGE_LOOK_S, BLOCKAGE_LOOK_MIN_M, BLOCKAGE_LOOK_MAX_M);

    for (const other of this.cars) {
      // A wreck is there until the marshals have taken it away: never followed
      // or raced, always driven round.
      if (other === car || (other.retired && other.cleared)) continue;
      // A car taking no part in this period is not on the road to be followed,
      // and this has to be here — at the top, before `ahead` is chosen — rather
      // than down with the collision picture.
      //
      // THE BUG THIS CLOSES, which is the second half of the Bahrain Q2 report.
      // The garages are laid out with slot 0 nearest the pit exit, so the car
      // in box 0 is at the head of the queue leaving the lane. Park a car there
      // that never moves — a driver barred by Art. B4.3.2, or before it was
      // parked at all, one of the Q1 casualties standing on the circuit — and
      // it is still `p.ahead` for the car behind it. The follow logic holds
      // station on it, the car behind that holds station on THAT, and the whole
      // lane deadlocks: measured at Bahrain, none of the fifteen Q2 runners
      // left the pits in twelve minutes and the segment was classified with
      // nobody having set a time. Which is exactly what the player was shown —
      // "P1 of 15 in Q2" with no lap.
      //
      // The collision picture below already skipped it. Skipping it there and
      // not here made it a car that could not be hit but had to be queued
      // behind, which is the worst of both.
      if (other.sittingOut || other.inGarage) continue;
      // The pit lane is a different road. It shares this spline — it is modelled
      // as a lateral offset on it — so a car in the lane has an `s` that reads
      // as "just ahead" to a car on the circuit passing the pits, and it was
      // being followed as if it were.
      //
      // That is most of what was left of the form-up defect. Under a safety car
      // half the field stops, every one of them transits the lane at the pit
      // limit, and every car on the circuit that came past a car in the lane
      // treated it as the car in front — under a yellow, which means the
      // no-pass hold applied, which means it slowed to a little over half the
      // speed of a car doing 80 km/h in a different piece of road behind a wall.
      // Measured, one car sat two kilometres behind the queue for three
      // minutes, oscillating between 11 and 58 m/s, unable to close a gap it was
      // being braked for by a car it could not have hit.
      if (other.inPitLane !== car.inPitLane) continue;
      const gap = loopDelta(car.s, other.s, len);
      const theirSpeedNow = other.physics.speedMs;

      // A car that has STOPPED on the road is excluded from the racing picture
      // for exactly the reason `sittingOut` is, and the report above is the
      // same report: everything that reads `ahead` holds station on it, and
      // holding station on a car that is not moving means stopping.
      //
      // Three separate mechanisms were measured doing it. The follow-distance
      // preference is `ahead.speedMs` times a shade under one, which is zero.
      // Under a neutralisation the queue-gap rule holds this car off
      // `queueAheadM`, and `queueAheadM` is built from `ahead` — so a field
      // slowed down BECAUSE somebody stopped then formed up behind the car
      // that stopped, at zero, for the rest of the race. And the third is the
      // one the AI cannot see at all: the car behind holds station on THIS
      // car, which is now also stationary, all the way back through the field.
      // Measured at Monza in `probe:blockage`, sixteen of twenty cars queued
      // up and were retired for stopping on track inside four minutes.
      //
      // It stays in the COLLISION picture below, which is what keeps this car
      // out of the back of it, and it is published as `p.blockage`, which is
      // what tells the driver to go round. Not being raced is not the same as
      // not being there.
      const stoppedOnRoad = (other.retired || other.stuckTimer > BLOCKAGE_SETTLE_S) &&
        Math.abs(other.lateral) < this.track.halfWidthAt(other.s) + 1.0;

      // ...AND THE SAME RULE FOR A CAR THAT IS NOT MOVING IN THE PIT LANE,
      // which needs its own test rather than the one above. Issue #83.
      //
      // Two separate reasons the clause above cannot reach the lane. Its
      // lateral test asks whether the car is on the racing surface, and a car
      // in the pit lane is 12 to 16 metres off the centreline. And
      // `stuckTimer` is not even running: `checkStranded` opens with
      // `if (speedMs >= STRANDED_SPEED_MS || car.inPitLane || car.finished)
      // { car.stuckTimer = 0; return; }` — correct, because a car standing in
      // the pit lane is not a car to send the marshals to, but it means the
      // timer this predicate is built on is pinned at zero for every car down
      // there. So the speed is read directly.
      //
      // What it costs if it is missing: the player idle in box 0 — the box
      // nearest the pit exit, so every other car has to get past them — and
      // **0 of 19 left the pit lane in fifteen minutes**, at Monza, Monaco and
      // Bahrain, in practice and in qualifying. Car 1 was measured 3m from its
      // box with the brake at 0.18 and the throttle shut for the rest of the
      // session, holding station on a car doing 0 m/s, and everybody behind it
      // holding station on THAT. The guard three screens up closes this hole
      // for a `sittingOut` car and its comment describes this exact deadlock;
      // what it cannot cover is a full entrant who simply is not being driven,
      // which is what a player reading the setup screen is.
      //
      // It also covers a car stopped in its box being serviced, which was a
      // candidate for `ahead` — `inPitBox` is only skipped from the COLLISION
      // picture below — and is stationary for two and a half seconds of every
      // stop with a queue of cars behind it.
      //
      // Being dropped from `ahead` is not being ignored. The collision picture
      // below still carries it, with the corridor filter that keeps a car four
      // metres to the side out of it, so a car genuinely stopped in the fast
      // lane is still braked for. Not being raced is not the same as not being
      // there. `blockCar` deliberately does NOT take this: it is the "steer
      // round it" picture, and the pit lane's lateral is a displacement applied
      // every step, so there is nothing down there to steer with.
      const stoppedInTheLane = other.inPitLane && theirSpeedNow < STRANDED_SPEED_MS;

      if (!stoppedOnRoad && !stoppedInTheLane && !other.retired) {
        // One that has moved off the line for us is driven past, not followed.
        if (gap > 0 && gap < bestAhead && !this.runs?.leavesTheLine(car, other)) { bestAhead = gap; aheadCar = other; }
        if (gap < 0 && gap > bestBehind) { bestBehind = gap; behindCar = other; }
      }

      // Alongside: within a car length longitudinally and beside us laterally.
      if (Math.abs(gap) < 5.2) {
        const dLat = other.lateral - car.lateral;
        if (dLat > 0.9 && dLat < 4.2) leftCar = other;
        else if (dLat < -0.9 && dLat > -4.2) rightCar = other;
      }

      // --- Collision picture ---------------------------------------------
      //
      // A car sitting in its box is excluded from both halves, and that is the
      // engine's own rule rather than a new one: `resolveContacts` skips
      // `inPitBox` cars, so it is not something another car can hit. Treating it
      // as solid anyway would be worse than useless — every car whose box is
      // further down the lane would queue behind the one being serviced and the
      // pit lane would deadlock, which is precisely the failure the comment on
      // `isSolidWreck` describes for wrecks on the racing line.
      // The same goes for a car that has not left its box since the session began.
      if (other.inPitBox || (other.inPitLane && !other.pulledAwayFromBox)) continue;

      const theirSpeed = theirSpeedNow;
      const dLat = other.lateral - car.lateral;

      // In front, and in the corridor this car is driving down.
      if (gap > 0 && Math.abs(dLat) < HAZARD_CORRIDOR_M && !isAlongside(gap, dLat)) {
        const safe = safeFollowSpeedMs(gap, theirSpeed, HAZARD_REFERENCE_DECEL_MS2, 1.1);
        if (safe < hazardScore) { hazardScore = safe; hazardCar = other; hazardGap = gap; }
      }

      // ...and the same car, published as the thing to go ROUND. Restricted to
      // the racing surface, because a car crawling through the run-off is not
      // in anybody's way and dragging the field off line for it would be a new
      // bug of the same shape.
      if (stoppedOnRoad && gap > 0 && gap < blockGap && gap < blockLook) {
        blockCar = other;
        blockGap = gap;
      }

      // Beside us, or close enough that a lateral move would put us beside them.
      if (lateralOverlap(gap, ourSpeed, theirSpeed)) {
        if (dLat > 0) roomLeft = Math.min(roomLeft, dLat - CONTACT_WIDTH_M);
        if (dLat < 0) roomRight = Math.min(roomRight, -dLat - CONTACT_WIDTH_M);
      }
    }

    p.ahead = aheadCar ? this.fillNeighbour(this.neighbourPool[base], car, aheadCar, bestAhead) : null;
    p.behind = behindCar ? this.fillNeighbour(this.neighbourPool[base + 1], car, behindCar, bestBehind) : null;
    p.alongsideLeft = leftCar
      ? this.fillNeighbour(this.neighbourPool[base + 2], car, leftCar, loopDelta(car.s, leftCar.s, len))
      : null;
    p.alongsideRight = rightCar
      ? this.fillNeighbour(this.neighbourPool[base + 3], car, rightCar, loopDelta(car.s, rightCar.s, len))
      : null;
    // Slow with somebody in front is a queue. Slow with nobody is a problem.
    const slow = !car.inPitLane && car.blendRemainingM <= 0 && this.started
      && (aheadCar === null || bestAhead > LIMPING_CLEAR_M)
      && ourSpeed < this.track.targetSpeed[this.track.indexAt(car.s)] * LIMPING_PACE;
    car.slowS = slow ? car.slowS + PHYSICS_DT : 0;

    p.hazard = hazardCar
      ? this.fillNeighbour(this.neighbourPool[base + 4], car, hazardCar, hazardGap)
      : null;
    p.blockage = blockCar
      ? this.fillNeighbour(this.neighbourPool[base + 5], car, blockCar, blockGap)
      : null;
    p.roomLeftM = roomLeft;
    p.roomRightM = roomRight;

    const rc = this.raceControl;
    // The ban starts at the BOARD, not at the sector line.
    //
    // A marshalling sector is a couple of hundred metres of road and the flag
    // is shown at the start of it, so a driver has seen the yellow before he is
    // in the zone it covers and has already backed off. Reading the ban at the
    // car's own position instead means a car arrives at the sector boundary at
    // full speed, a car length off the one in front, and is only then told not
    // to pass — by which point it is alongside and the manoeuvre completes
    // inside the yellow. `validate:flags` caught exactly one of those in
    // qualifying at Silverstone and it is the only illegal pass left on the
    // calendar: two cars at 25 m/s, both lifting, one crossing the boundary
    // already committed.
    //
    // A second of travel is roughly the sight line to the post, and it costs
    // nothing where there is no flag out.
    const lookAheadM = Math.max(20, car.physics.speedMs);
    p.localYellow = rc.overtakingBannedAt(car.s) ||
      rc.overtakingBannedAt(car.s + lookAheadM) ||
      car.holdUntilLine;
    p.yellowLevel = rc.yellowLevelAt(car.s);
    p.blueFlag = car.blueFlag || (this.runs?.letsBy(car) ?? false);
    p.neutralised = rc.neutralisation !== 'none';
    p.neutralisedTargetMs = rc.vscTargetMs;
    p.neutralisedScale = rc.neutralisedScale;
    p.neutralisedCatchUpMult = rc.catchUpMult;
    p.queueGapM = rc.queueGapLimitM(car, car.position === 1);

    // The safety car, as something on the road in front of this car.
    //
    // It is not one of `this.cars` — it is a position on the lap owned by race
    // control — so the sweep above cannot see it, and for the LEADER it is the
    // only thing in front. That omission is the form-up defect: the leader had
    // no gap to close, so it never closed one, so the nineteen cars behind it
    // held station on a leader that was itself hundreds of metres adrift of the
    // car they were all supposed to be queueing behind.
    //
    // Except for a car that has been told to go past it. That one went on holding
    // station behind the safety car it had been waved by.
    if (rc.scOnTrack && !car.mustUnlap) {
      const toSc = loopDelta(car.s, rc.scS, len);
      // Ahead of us, and on this lap rather than most of the way round.
      p.safetyCarAheadM = toSc > 0 && toSc < len * 0.5 ? toSc : -1;
      p.safetyCarSpeedMs = rc.scSpeedMs;
    } else {
      p.safetyCarAheadM = -1;
      p.safetyCarSpeedMs = 0;
    }
    // Whatever is nearest in front IN THE QUEUE — which for the leader is the
    // safety car and nothing else.
    //
    // The exclusion is not a detail. `ahead` is the nearest car on the ROAD, and
    // the nearest car on the road in front of the leader is the last car in the
    // field, most of a lap away. Feeding that gap to the catch-up rule told the
    // leader it was hundreds of metres adrift of a queue it was in fact leading,
    // so it was granted the full catch-up relaxation and drove away from the
    // whole field at 210 km/h under a safety car — measured, the gap from the
    // leader to second was still opening at 1900 metres. Everything behind it
    // then held station on nothing.
    const carAhead = car.position === 1 || car.mustUnlap || !p.ahead ? -1 : p.ahead.gapM;
    const scNearer = p.safetyCarAheadM >= 0 && (carAhead < 0 || p.safetyCarAheadM < carAhead);
    p.queueAheadM = scNearer ? p.safetyCarAheadM
      : p.safetyCarAheadM < 0 ? carAhead
      : Math.min(carAhead, p.safetyCarAheadM);
    p.queueAheadSpeedMs = scNearer ? rc.scSpeedMs : (p.ahead ? p.ahead.speedMs : 0);
    p.mustUnlap = car.mustUnlap;
    p.holdRacingLine = car.holdRacingLine;
    p.holdUntilLine = car.holdUntilLine;
    // Both of these are LOCAL: the water this car is driving through, and how
    // much better it would be off the groove where this car is. A car two
    // metres away gets different numbers, which is the point.
    const wi = this.track.indexAt(car.s);
    p.wetness = this.weather.surface.waterAt(wi, car.lateral);
    p.lineAvoidance = this.weather.surface.lineAvoidance(
      wi, this.track.wetLineOffset[wi],
    );
    p.blendRemainingM = car.blendRemainingM;
    const leaving = !car.inPitLane && car.blendRemainingM > PIT_EXIT_BLEND_M - PIT_EXIT_MERGE_M;
    const roadOut = (d: number): number => {
      const at = wrapDistance(car.s + d, this.track.length);
      return this.pitGeom.sign * this.pitExitLat(at, this.track.halfWidthAt(at));
    };
    const arriving = !leaving && !car.isPlayer && this.onRoadIn(car);
    const roadIn = arriving ? this.pitPathAt(car, this.pitGeom.u(car.s)) : null;
    p.pitArriving = arriving;
    p.pitRoadLat = roadIn ? roadIn.lat : leaving ? roadOut(0) : 0;
    p.pitRoadSlope = roadIn ? roadIn.slope : leaving ? (roadOut(3) - roadOut(-3)) / 6 : 0;
    const soon = clamp(car.physics.speedMs * 0.1, 1.5, 8);
    p.pitRoadBend = roadIn ? roadIn.bend
      : leaving ? (roadOut(soon + 6) - 2 * roadOut(soon) + roadOut(soon - 6)) / 36 : 0;
    p.pitExitCapMs = car.blendRemainingM > 0 && !car.inPitLane ? this.pitRoadCapMs(car, true) : Infinity;
    // The fuel instruction, from the same running average `fileTeamRadio` uses
    // to decide whether to say anything about it on the radio — so the number
    // the driver is given and the number the engineer talks about cannot
    // disagree, which is the rule `PitLimiter` and `NeutralisedLimiter` are
    // both built on.
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    p.slowLap = this.runs?.slow(car) ?? false;
    p.giveSide = this.runs?.giveSide(car) ?? 0;
    p.fuelPaceScale = this.config.kind === 'race' && car.lap > 0
      ? fuelPaceScale(
        car.physics.fuelRemaining,
        (car.setup.fuelLoadL - car.physics.fuelRemaining) / car.lap,
        Math.max(0, totalLaps - car.lap),
      )
      : this.runs?.pace(car) ?? 1;
    p.pitThisLap = this.shouldPit(car);
    p.pullOverLat = car.failing !== null && !car.finished ? this.vergeLateral(car) : 0;

    p.pitLaneLat = car.inPitLane ? this.pitLaneTargetLat(car) : 0;
    // Distance to this car's own box, once it is committed to the lane and
    // still owes it a stop. -1 means "nothing to stop for".
    if (car.inPitLane && !car.servicedThisVisit && !car.inPitBox && !car.pitTransitOnly) {
      const d = loopDelta(car.s, car.pitBoxS, len);
      // Only ahead of us, and only within the lane. A box already passed is not
      // something to brake for, and the wrap-around would otherwise report a
      // box just behind the car as being a full lap away.
      p.pitBoxAheadM = d >= -PIT_BOX_WINDOW_M && d < len * 0.5 ? Math.max(d, 0) : -1;
    } else {
      p.pitBoxAheadM = this.runs?.stopAheadM(car) ?? -1;
    }
  }

  private fillNeighbour(n: Neighbour, self: CarEntry, other: CarEntry, gapM: number): Neighbour {
    n.index = other.index;
    n.gapM = Math.abs(gapM);
    n.lateral = other.lateral;
    n.speedMs = other.physics.speedMs;
    n.closingMs = self.physics.speedMs - other.physics.speedMs;
    // Slow because its lap is not being timed is not in trouble: it is passed where there is road for it.
    n.easy = this.runs !== null && this.runs.givesWayTo(other, self);
    n.limping = other.failing !== null || (n.easy ? this.runs!.passes(self, other) : other.slowS > LIMPING_AFTER_S);
    n.cedes = other.cedePositionTo === self.index;
    n.aside = n.easy && other.ai ? other.ai.yieldSide : 0;
    // Gap in seconds at our own speed, which is how a driver perceives it.
    n.gapS = n.gapM / Math.max(self.physics.speedMs, 8);
    return n;
  }

  // =========================================================================
  // Timing and standings
  // =========================================================================

  /**
   * Sorts the field and computes gaps.
   *
   * Race order is by total distance covered, which handles lapped cars correctly
   * without any special-casing. Qualifying and practice order is by best lap.
   */
  private updateStandings(): void {
    const isRace = this.config.kind === 'race';

    // In-place insertion sort. The order barely changes between ticks, so this is
    // effectively O(n) and allocates nothing, unlike Array.sort with a closure.
    const arr = this.standings;
    for (let i = 1; i < arr.length; i++) {
      const item = arr[i];
      let j = i - 1;
      while (j >= 0 && this.ordersBefore(item, arr[j], isRace)) {
        arr[j + 1] = arr[j];
        j--;
      }
      arr[j + 1] = item;
    }

    for (let i = 0; i < arr.length; i++) arr[i].position = i + 1;

    // Gaps.
    const leader = arr[0];
    for (let i = 0; i < arr.length; i++) {
      const car = arr[i];
      if (isRace) {
        const behindM = Math.max(0, leader.totalDistance - car.totalDistance);
        // Whole laps down, from distance rather than from lap counters: a car
        // ten metres behind a leader who has just crossed the line is not a lap
        // down, though its lap counter says it is.
        car.lapsDown = Math.floor(behindM / this.track.length);
        // Convert a distance deficit into a time gap at a REPRESENTATIVE pace,
        // not at whatever speed the car happens to be doing this instant.
        //
        // Instantaneous speed is the wrong divisor and it showed: a car in a
        // slow corner, or under the pit limiter, divides its distance deficit
        // by a third of racing speed and its gap trebles for a second before
        // snapping back. The tower's numbers jittered by tens of seconds every
        // lap with nothing happening on the road.
        const pace = this.referencePaceMs();
        car.gapToLeader = behindM / pace;
        car.interval = i === 0
          ? 0
          : Math.max(0, arr[i - 1].totalDistance - car.totalDistance) / pace;
        if (leader.finished && car !== leader) this.gapAtTheFlag(leader, car, arr[i - 1], pace);
      } else {
        car.gapToLeader = car.bestLapTime > 0 && leader.bestLapTime > 0
          ? car.bestLapTime - leader.bestLapTime
          : 0;
        car.interval = i === 0 || arr[i - 1].bestLapTime === 0 || car.bestLapTime === 0
          ? 0
          : car.bestLapTime - arr[i - 1].bestLapTime;
      }
    }
  }

  /**
   * A representative on-track pace, m/s, for turning distance gaps into times.
   *
   * The leader's most recent lap when there is one, because that is the pace
   * the gaps are actually being opened and closed at; the circuit's reference
   * lap before anyone has completed one.
   */
  referencePaceMs(): number {
    const leader = this.standings[0];
    const lapTime = leader && leader.lastLapTime > 5
      ? leader.lastLapTime
      : this.track.referenceLapTime;
    return this.track.length / Math.max(lapTime, 1);
  }

  private ordersBefore(a: CarEntry, b: CarEntry, isRace: boolean): boolean {
    // Disqualified cars sort to the back of any session; retired cars sort to
    // the back of a RACE only. `classificationTier` owns that rule and cites
    // the articles — the short version is that a Lap Time Classified Session is
    // classified on a lap time (Art. B2.4.3a) and putting the car in a barrier
    // afterwards does not delete the lap. This test used to demote a retired
    // car in every session type, which is how the fastest driver in Q1 ended up
    // sorted twentieth by their own accident and was then shown "P20 — DNF".
    const at = classificationTier(a, isRace);
    const bt = classificationTier(b, isRace);
    if (at !== bt) return at < bt;

    if (isRace) {
      // One has taken the flag and the other is still coming. A car on the same
      // lap count as a lapped one that has finished has covered more road, and
      // will be a lap up on it at the line. Putting every finisher in front told
      // a driver who was twenty-second that they had come tenth.
      if (a.finished !== b.finished) return a.finished ? a.lap > b.lap : a.lap >= b.lap;
      if (a.finished && b.finished) {
        // DISTANCE FIRST, then time. A race is classified by who covered the
        // distance; time only separates cars that covered the same amount of
        // it.
        //
        // This used to compare `classifiedTime()` alone, and that is only the
        // same thing when every finisher completed the same number of laps.
        // They do not: when the flag falls, everyone still circulating is
        // classified where they are, and they all get the same finish time.
        // Comparing on time then ranks the entire field by penalty seconds
        // instead of by laps, and a five-second track-limits penalty put the
        // winner of a three-lap race — the only car to complete it — fifteenth,
        // behind fourteen cars that were still on lap three.
        //
        // A time penalty still costs positions, which is the point of it. It
        // costs them among the cars on the same lap, which is where a five
        // second gap can actually change an order.
        if (a.lap !== b.lap) return a.lap > b.lap;
        return a.classifiedTime() < b.classifiedTime();
      }
      return a.totalDistance > b.totalDistance;
    }
    // Session order: a set lap beats no lap, then fastest first.
    if ((a.bestLapTime > 0) !== (b.bestLapTime > 0)) return a.bestLapTime > 0;
    if (a.bestLapTime === 0) return false;
    return a.bestLapTime < b.bestLapTime;
  }

  private updateSectorTiming(car: CarEntry): void {
    const idx = this.track.indexAt(car.s);
    car.crossSector(this.track.sector[idx] - 1, this.time);
  }

  /** Over the line inside the pit lane, on the way in or out of a garage. */
  crossedInLane(car: CarEntry): void { this.onCrossLine(car); }

  private onCrossLine(car: CarEntry): void {
    // A CAR THAT HAS TAKEN THE CHEQUERED FLAG IS NOT ON A LAP OF THE RACE.
    //
    // "after receiving the end-of-race signal all cars must proceed on the
    // slowing down lap to the post race parc fermé" — 2025 Sporting Regs
    // Art. 43.3 / 2026 Section B Art. B4.2.1. The slowing down lap is not
    // scored, not timed, and reaching the Line at the end of it does not put the
    // driver on another one.
    //
    // Nothing read `car.finished` in the step loop, so it was: `completeLap`
    // incremented `car.lap` and pushed the lap into `lapHistory` and into
    // `bestLapTime`, on every crossing, for as long as `checkSessionEnd` held
    // the session open — up to the 180 seconds the backmarker window allows.
    // Measured by `probe:fieldsize` as "NOR completed 8 laps of a 6-lap race" on
    // 16 of its rows, and by `probe:finish` §4 as seven scored laps after the
    // flag across five races. Issue #44.
    if (this.config.kind === 'race' && car.finished) return;
    // Nor does a timed session start anybody on another lap once the clock has run out.
    if (this.clockOut && !car.onFinalLap) return;

    car.completeLap(this.time);
    if (car.isPlayer && this.paceMatch) {
      const level = this.paceMatch.onPlayerLap(car, this.cars);
      if (level !== null) for (const c of this.cars) c.ai?.setDifficulty(level);
    }
    // The flag at the end of a timed session: that was the last one.
    if (car.onFinalLap) { car.onFinalLap = false; car.finished = true; car.finishTime = this.time; }
    this.runs?.onLine(car);

    // Racing resumes for THIS car at the Line, not when the safety car left the
    // circuit: "no driver may overtake ... until they pass the Line for the
    // first time after the Safety Car has entered the Pit Entry Road"
    // (2025 Art. 55.8 / 2026 Art. B5.13.2c). The leader is racing again while a
    // car half a lap back still is not, which is why the flag is per-car.
    car.holdUntilLine = false;
    // A car that has unlapped itself has completed the manoeuvre.
    if (car.mustUnlap && this.raceControl.lappedCarsWaved) {
      const leader = this.standings[0];
      if (leader && car.lap >= leader.lap) car.mustUnlap = false;
    }

    if (this.config.kind === 'race') {
      const laps = this.config.laps || this.track.def.raceLaps;
      if (!car.inPitLane && car.lap <= laps && this.raceControl.countServeLap(car, this.time)) {
        // Shown the black flag. The car is switched off and pulled off the road.
        car.failing = 'Disqualified';
        car.failingS = 0;
        car.failingSide = this.vergeSideFor(car);
      }
      if (car.isPlayer) { this.replanMissedStop(car, laps); this.revisePlan(car, laps); }
      // The leader finishing waves the chequered flag.
      //
      // "The leader" is the FIRST car to complete the distance, which is what
      // this tests, and not `car.position === 1`, which is what it used to.
      // Position is recomputed at 20Hz and a line crossing happens on a 120Hz
      // step in between, so a leader that crossed the Line during a flicker in
      // the classification — two cars a few metres apart, `totalDistance`
      // accumulating at slightly different rates — was reading a stale 2 and no
      // flag came out. Measured at Spa: the winner crossed to finish, was
      // recorded as P2 for that one step, and the race simply ran on until
      // every car had finished with no chequered flag at all.
      //
      // The test is exact rather than approximate: this is latched, a lapped
      // car by definition has fewer laps than the leader, and a lap can only be
      // earned by distance, so the first car here IS the leader.
      if (!this.raceControl.raceFinished && car.lap > laps) {
        this.raceControl.chequeredFlag(this.time);
      }

      // AND ONCE IT IS OUT, THIS CROSSING IS THE END OF THE RACE FOR THIS CAR —
      // whether or not it covered the distance.
      //
      // "The end-of-race signal will be given at the Line as soon as the leading
      // car has covered the full race distance" (Art. 57.1 / B5.14.1), and it is
      // shown to every car that reaches the Line after that, not only to the
      // ones on the lead lap. A car a lap down has NOT covered the distance and
      // is still classified on what it did (Art. 6.5 / B2.5.1 classifies anyone
      // who covered 90% of the winner's distance).
      //
      // The test used to be `car.lap > laps` alone, which a lapped car can never
      // satisfy. So the only thing that could ever finish one was the batch in
      // `finishSession`, which fires when the 180-second backmarker window
      // expires — and the whole field kept RACING for those 180 seconds, which
      // is where the extra laps came from. Measured at Spa over six laps: 10 of
      // 18 classified finishers carried the session's own end time to the
      // microsecond. Issue #44.
      if (this.raceControl.raceFinished && !car.finished) {
        car.finished = true;
        car.finishTime = this.time;
      }
    }
  }

  // =========================================================================
  // DRS
  // =========================================================================

  /**
   * DRS eligibility, evaluated at the detection points.
   *
   * Eligibility is earned at a detection line and spent in the zone that follows,
   * exactly as the real system works. Checking the gap continuously inside the
   * zone instead would let a driver who has already been passed keep the wing
   * open, and would remove the tactical value of being within a second AT the
   * detection point.
   */
  private updateDrsEligibility(): void {
    const zones = this.track.def.drsZones;
    if (zones.length === 0) return;

    // DRS is disabled for the first two laps of a race, in the wet, and while
    // the race is neutralised.
    const enabled = this.config.kind === 'race' &&
      this.leaderLap() > 2 && this.weather.wetness < 0.25 &&
      this.raceControl.neutralisation === 'none' &&
      this.raceControl.flagSeverity < 0.25;

    for (const car of this.cars) {
      if (!enabled || car.retired || car.inPitLane) {
        car.drsEligible = false;
        car.drsEligibleZone = -1;
        continue;
      }

      for (let z = 0; z < zones.length; z++) {
        const zone = zones[z];
        // Have we just passed this zone's detection point?
        const dToDetection = loopDelta(car.s, zone.detectionS, this.track.length);
        if (dToDetection > -DETECTION_REACH_M && dToDetection <= 0) {
          const ahead = car.perception.ahead;
          const withinASecond = ahead !== null && ahead.gapS <= 1.0;
          car.drsEligible = withinASecond;
          car.drsEligibleZone = withinASecond ? z : -1;
        }
      }

      // Eligibility expires at the end of the zone it was earned for.
      if (car.drsEligibleZone >= 0) {
        const zone = zones[car.drsEligibleZone];
        const past = loopDelta(zone.endS, car.s, this.track.length);
        if (past > 0 && past < this.track.length * 0.5) {
          car.drsEligible = false;
          car.drsEligibleZone = -1;
        }
      }
    }
  }

  /** True once the leader has crossed the line that Override is measured at, on a clear road. */
  private overrideOpen = false;

  /**
   * Override: a car within a second of the one in front, at one line on the lap,
   * has more electric power until it comes to that line again.
   *
   * It waits until the leader has crossed the line, after the start and after
   * every safety car, and there is none on a wet road. In practice and
   * qualifying everybody has it on every lap. (FIA 2026 regulations, Section B.)
   */
  private updateOverride(): void {
    const line = this.track.def.drsZones[0];
    if (!line) return;
    const race = this.config.kind === 'race';
    if (this.weather.wetness >= WET_WINGS || this.raceControl.neutralisation !== 'none') {
      this.overrideOpen = false;
      for (const car of this.cars) car.physics.loseOverride();
      return;
    }
    // In the order they are running, so that the leader opens it for those behind.
    for (const car of this.standings) {
      if (car.retired || car.inPitLane) { car.physics.loseOverride(); continue; }
      const past = loopDelta(line.detectionS, car.s, this.track.length);
      if (past < 0 || past >= DETECTION_REACH_M) {
        if (!race && !car.physics.overrideReady) car.physics.earnOverride();
        continue;
      }
      if (car === this.standings[0]) this.overrideOpen = true;
      const { ahead } = car.perception;
      if (!race || (this.overrideOpen && ahead !== null && ahead.gapS <= 1)) car.physics.earnOverride();
      else car.physics.loseOverride();
    }
  }

  /** Where the straight that the race starts on ends, metres. */
  private get firstCornerM(): number {
    for (const z of this.track.straightZones) if (z.startS > z.endS) return z.endS;
    return 0;
  }

  /**
   * True where a 2026 car may have its wings open: on any straight the FIA has
   * marked, every lap, whoever is in front. Not on a wet road, not under a
   * safety car or past a yellow flag, and not before the first corner of a race.
   */
  private wingsAllowed(car: CarEntry): boolean {
    if (car.inPitLane || !this.track.inStraightZone(car.s, car.appliedControls.wingsByHand)) return false;
    if (this.config.kind === 'race' && car.totalDistance < this.firstCornerM) return false;
    return this.weather.wetness < WET_WINGS && this.raceControl.neutralisation === 'none'
      && this.raceControl.yellowLevelAt(car.s) === 0;
  }

  /** True when this car may open its wing right now. */
  private isDrsAllowed(car: CarEntry): boolean {
    // In practice and qualifying there is nobody to be a second behind: it is
    // free in every zone, as long as the road is dry and nothing has happened.
    if (this.config.kind !== 'race') {
      return !car.inPitLane && this.track.inDrsZone(car.s) && this.weather.wetness < 0.25
        && this.raceControl.neutralisation === 'none'
        && this.raceControl.yellowLevelAt(car.s) === 0;
    }
    if (!car.drsEligible || car.drsEligibleZone < 0) return false;
    const zone = this.track.def.drsZones[car.drsEligibleZone];
    if (!zone) return false;
    const afterStart = loopDelta(zone.startS, car.s, this.track.length);
    const beforeEnd = loopDelta(car.s, zone.endS, this.track.length);
    return afterStart >= 0 && beforeEnd >= 0;
  }

  /**
   * The lap the RACE is on. Never goes down.
   *
   * "Each lap completed while the Safety Car is deployed will be counted as a
   * lap of the TTCS" (2026 Section B Art. B5.13.7 / 2025 Sporting Regs
   * Art. 55.16), and identically for the VSC (B5.12.5 / Art. 56.8). The counter
   * is not suspended by a neutralisation and it does not run backwards.
   *
   * WHAT WAS MEASURED, AND WHAT WAS NOT. The report is:
   *
   *   "when there is a safety car, doesn't mean that the lap isn't continued —
   *    like they crossed the line but were still on lap 6 for some reason. it
   *    should've updated right to the next lap."
   *
   * The counter itself is not the fault and never was. Instrumented against
   * every geometric crossing of the Line over full races at Monza with a staged
   * safety car, the two counts agreed exactly: a hundred crossings under a
   * neutralisation, a hundred laps credited, none missed. `updateProjection`
   * reads no flag and no neutralisation state, and there is no gate anywhere on
   * the path from a crossing to `lap++`. `regress:laps` now asserts that, in
   * both directions, so it stays true.
   *
   * WHAT THIS FIXES IS THE OTHER HALF: the number is DERIVED, and it was derived
   * live from `standings[0].lap`. The standings are sorted on `totalDistance`
   * with no hysteresis (see `ordersBefore`) and a bunched field puts twenty cars
   * nose to tail inside a kilometre, so two cars either side of the Line sit
   * metres apart in distance and a whole lap apart on the counter. Whenever that
   * sort resolves the other way at 20Hz, the published lap goes down. It is
   * seed-dependent — a nine-hundred-second run at seed 5 does not produce it —
   * which is exactly the kind of fault that is reported from a race clip and
   * cannot be reproduced on demand.
   *
   * A lap is a thing that has happened. Once any car has completed one, the race
   * is on the next one, and nothing afterwards un-completes it. A latch says
   * that; a live read of an unstable sort does not, whatever the counter
   * underneath it is doing.
   */
  private raceLapLatch = 0;

  private leaderLap(): number {
    const live = this.standings.length > 0 ? this.standings[0].lap : 0;
    if (live > this.raceLapLatch) this.raceLapLatch = live;
    return this.raceLapLatch;
  }

  // =========================================================================
  // Pit lane
  // =========================================================================

  /**
   * Calls the player in, or cancels the call. Owned by the UI.
   *
   * Written to `pitRequested` and not to `perception.pitThisLap`, because the
   * perception buffer is rebuilt from scratch every physics step and any request
   * left there is erased within 8ms.
   */
  requestPit(car: CarEntry, on: boolean): void {
    car.pitRequested = on;
    if (on) {
      const past = loopDelta(this.track.def.pitLane.entryS, car.s, this.track.length);
      car.pitCalledPastEntry = !car.inPitLane && past >= 0 && past < 60;
      car.pitCallForPenalty = car.pendingServePenalty()?.kind === 'drive-through';
      return;
    }
    car.pitCallForPenalty = false;
    car.pitCalledPastEntry = false;

    // WAVING A STOP OFF HAS TO REACH THE PIT WALL, or it does not happen.
    //
    // `PitWall.boxRequested` is a latch that stands from the driver's yes on
    // the radio until the stop is served, and `updatePitWall` mirrors it onto
    // `car.pitRequested` on every physics step. Writing only to the car meant
    // the mirror put the request straight back 8ms later — together with the
    // wall's own tyre, over the choice the driver had just cleared. The radio
    // said "Stay out, stay out" and the car pitted anyway, on a compound
    // nobody had asked for. `probe:pitstop` §6 measures it: request back after
    // 0 steps, compound `intermediate`, one stop served.
    //
    // This is issue #32's defect read the other way round. That one was the
    // wall cancelling a stop the driver called; this is the wall reinstating
    // one the driver cancelled. Both come from treating a latch as an event,
    // and both are the same rule: the PIT button is the driver's, and the wall
    // does not get to overrule it.
    const box = this.pitBox[car.index];
    if (box) box.wallCalledIn = false;
    this.pitWalls[car.index]?.withdraw();
  }

  /** The stint this car's plan was last changed in, so that it is changed once and not every lap. */
  private revisedStint = -1;

  /**
   * Is the plan still right? It was made for tyres that last as long as the team
   * thought. After a few laps the team can see how long they really last in this
   * driver's hands, and the stop moves with it: forward if the set is going away
   * early, back if there is more in it. It is the player's plan and so the
   * player hears about it; stopping is still up to them.
   */
  private revisePlan(car: CarEntry, laps: number): void {
    const at = car.targetPitLap, from = Math.max(car.lastPitLap, 0), age = car.physics.rearTires.lapsOnSet;
    if (at <= 0 || this.revisedStint === car.pitStops || car.pitRequested || car.inPitLane || isWetCompound(car.compound) || this.weather.hasRained) return;
    if (age < Math.max(3, (at - from) * 0.4) || at - car.lap < 2) return;
    const worst = Math.min(car.physics.rearTires.wear, car.physics.frontTires.wear);
    const life = stintLife(car.team, car.driver, this.track.def, laps)[car.compound as 'soft' | 'medium' | 'hard'];
    // What the set has used, against what it was going to have used by now.
    const rate = (1 - worst) / ((1 - CLIFF_START) * (age - 0.5) / life);
    if (rate > 0.88 && rate < 1.12) return;
    const lap = clamp(Math.round(from + (at - from) / Math.sqrt(rate)), car.lap + 1, laps - 2);
    const next = car.plan[car.pitStops + 1];
    if (Math.abs(lap - at) < 2 || (next && next.pitOnLap > 0 && lap >= next.pitOnLap)) return;
    this.revisedStint = car.pitStops;
    car.targetPitLap = lap;
    const stint = car.plan[Math.min(car.pitStops, car.plan.length - 1)];
    if (stint) stint.pitOnLap = lap;
    this.raceControl.log(car.driver.code + ' — new plan, stop on lap ' + lap, 'info', this.time, car.index,
      { feed: 'team', team: { kind: 'replan', lap, was: at, compound: getCompound(this.compoundForStint(car)).name } });
  }

  /**
   * The planned lap has gone by without a stop. The wall has another plan, or
   * the reminder on the screen simply vanishes and nobody mentions it again.
   */
  private replanMissedStop(car: CarEntry, laps: number): void {
    if (car.lap > laps || car.targetPitLap <= 0 || car.lap <= car.targetPitLap) return;
    if (car.pitRequested || car.inPitLane) return;
    const wear = car.physics.rearTires.wear;
    const perLap = (1 - wear) / Math.max(car.lap - 1 - Math.max(car.lastPitLap, 0), 1);
    const goodFor = perLap > 0.001 ? Math.floor((wear - TYRE_GONE) / perLap) : laps;
    const last = laps - 2;
    const owed = this.secondCompoundApplies && !this.weather.hasRained
      && new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather)).size < 2;
    // Tyres that reach the flag, and no second kind owed: there is no stop to make.
    const stop = owed || goodFor < laps - car.lap;
    const lap = stop && last > car.lap
      ? Math.min(car.lap + clamp(Math.floor(goodFor / 2), 1, REPLAN_LAPS), last)
      : stop ? car.lap : -1;
    car.targetPitLap = lap;
    const stint = car.plan[Math.min(car.pitStops, car.plan.length - 1)];
    if (stint) stint.pitOnLap = lap;
    this.raceControl.log(
      car.driver.code + (lap > 0 ? ' — new plan, stop on lap ' + lap : ' — new plan, no more stops'),
      'info', this.time, car.index,
      { feed: 'team', team: { kind: 'plan', lap, compound: getCompound(this.compoundForStint(car)).name } },
    );
  }

  /**
   * What a stop saves by being made now, behind a safety car, in seconds.
   *
   * The lane takes as long as ever. What shrinks is the ground lost on the road
   * beside it, where everybody else is crawling.
   */
  cheapStopSavesS(): number {
    const share = this.raceControl.neutralisedScale;
    if (this.raceControl.neutralisation === 'none' || share <= 0) return 0;
    const { track } = this;
    const { entryS, exitS } = track.def.pitLane;
    const run = loopDelta(entryS, exitS, track.length);
    const lane = run < 0 ? run + track.length : run;
    let raced = 0, crawled = 0;
    for (let d = 0; d < lane; d += 10) {
      const v = Math.max(track.targetSpeed[track.indexAt(entryS + d)], 10);
      raced += 10 / v;
      crawled += 10 / Math.max(Math.min(v * share, this.raceControl.vscTargetMs || v), NEUTRAL_FLOOR_MS);
    }
    return crawled - raced;
  }

  /** Is this the moment to make a stop that was going to be made anyway? */
  private cheapStopNow(car: CarEntry): boolean {
    if (this.raceControl.neutralisation === 'none' || !this.raceControl.mayEnterPitLane(true, false)) return false;
    if (car.targetPitLap <= 0) return false;
    return car.lap >= car.targetPitLap - NEUTRALISED_PULL_FORWARD_LAPS
      || car.physics.rearTires.wear < TYRE_PIT_WINDOW;
  }

  /**
   * Where a stop made now would put this car: the place, and who would be ahead.
   *
   * Everybody whose lead over us is smaller than the time the stop costs goes
   * past. Null when there is nothing worth saying.
   */
  private rejoinAfterStop(car: CarEntry, stationaryS: number): { position: number; behind: string; gapS: number } | null {
    if (this.config.kind !== 'race' || car.inPitLane || !this.started) return null;
    const after = car.gapToLeader + this.track.def.pitLane.transitLossS + stationaryS - this.cheapStopSavesS();
    let position = 1, behind = '', gapS = Infinity;
    for (const other of this.cars) {
      if (other === car || other.retired || other.disqualified || other.gapToLeader > after) continue;
      position++;
      const gap = after - other.gapToLeader;
      if (gap < gapS) { gapS = gap; behind = other.driver.lastName; }
    }
    return { position, behind, gapS };
  }

  /**
   * The gap once the winner is home: race time against race time, penalties in.
   *
   * Distance stops meaning anything at the flag, because the winner slows down
   * and the others are still racing. It put a ninth place 39.8 seconds back
   * above a tenth place 39.2 seconds back, under the word Classification.
   */
  private gapAtTheFlag(leader: CarEntry, car: CarEntry, ahead: CarEntry, pace: number): void {
    // Everybody stamped at the same moment: the race was cut short, and where
    // they were on the road is all there is to go by.
    if (car.finished && !car.retired && car.finishTime === leader.finishTime) {
      car.gapToLeader = Math.max(0, car.gapToLeader + car.penaltySeconds - leader.penaltySeconds);
    } else if (car.finished && !car.retired) {
      car.lapsDown = Math.max(0, leader.lap - car.lap);
      // A car that finished a lap down crossed seconds after the winner and is
      // still a lap behind: the lap goes in, or the column runs backwards.
      car.gapToLeader = Math.max(0, car.classifiedTime() - leader.classifiedTime())
        + car.lapsDown * this.track.length / pace;
    } else if (!car.retired && car.lap === leader.lap - 1) {
      car.lapsDown = 0;
      car.gapToLeader = this.time - leader.finishTime + Math.max(0, this.track.length - car.s) / pace;
    } else return;
    car.interval = Math.max(0, car.gapToLeader - ahead.gapToLeader);
  }

  /**
   * The place this car will have when it reaches the end of the pit lane.
   *
   * Not the place it holds on its marks. The rest of the lane is driven at the
   * limit while everybody else is on the straight, and at Monza that is another
   * five places: the radio said P15 to a driver who came out twentieth.
   */
  private placeAtPitExit(car: CarEntry): number | undefined {
    if (this.config.kind !== 'race') return undefined;
    const pit = this.track.def.pitLane;
    const pace = this.referencePaceMs();
    const left = Math.max(0, loopDelta(car.s, pit.exitS, this.track.length));
    const after = car.gapToLeader + left / (pit.speedLimitKph / 3.6) + PULL_AWAY_S - left / pace;
    return 1 + this.cars.filter((o) => o !== car && !o.retired && !o.disqualified && o.gapToLeader <= after).length;
  }

  /** Does the strategy want this car in the pits on this lap? */
  /**
   * Why the player should be thinking about the pit lane, or null if they
   * should not.
   *
   * The AI has known this all along — `shouldPit` below is exactly this
   * decision, made every step for nineteen cars — and the player was the one
   * car it was never told to. Nothing is being given away: this is the radio
   * call the driver would already have had.
   */
  pitAdvice(car: CarEntry): string | null {
    if (car.inPitLane || car.retired || car.finished || car.disqualified) return null;

    const pen = car.pendingServePenalty();
    if (pen !== null) {
      return pen.kind === 'drive-through' ? 'DRIVE-THROUGH TO SERVE' : 'PENALTY TO SERVE';
    }

    if (punctured(car)) return 'PUNCTURE';

    // What can end the race comes first, and damage only if the crew can mend it.
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const lapsLeft = totalLaps - car.lap;
    const wear = car.physics.rearTires.wear;
    if (this.config.kind === 'race') {
      if (this.secondCompoundApplies && !this.weather.hasRained && lapsLeft <= MANDATORY_COMPOUND_MARGIN_LAPS) {
        const dryUsed = new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather));
        if (dryUsed.size < 2) return 'SECOND COMPOUND REQUIRED';
      }
      if (wear < TYRE_GONE) return 'TYRES GONE';
    }

    // The crossover, from the shared model rather than from a pair of
    // thresholds written here. The reason is the same one the strategy file
    // exists for: a reason string that disagrees with the stop the car then
    // makes is worse than no reason string.
    if (this.wetCrossoverWantsStop(car)) {
      const onSlicks = !isWetCompound(car.compound);
      return onSlicks ? 'RAIN — WET TYRES' : 'TRACK DRY — SLICKS';
    }

    const { frontWingL, frontWingR, sidepodL, sidepodR } = car.damage.health;
    if (Math.min(frontWingL, frontWingR, sidepodL, sidepodR) < 0.7) return 'DAMAGE — PIT FOR REPAIRS';

    // Practice and qualifying are not races, and past the crossover above the
    // reasons to come in are not race reasons — there is no strategy to serve
    // and no mandatory second compound. They are still real stops with real
    // choices, though: a driver on a scrubbed set at the end of a long run in
    // FP2 comes in for a new one and goes back out, which is most of what a
    // practice session IS, and the panel that offers that choice is raised by
    // `pitDecisionPending` in every session kind.
    if (this.config.kind === 'race' && this.cheapStopNow(car)) return 'SAFETY CAR — CHEAP STOP';
    if (this.config.kind !== 'race') return wear < 0.5 ? 'TYRES SCRUBBED — BOX FOR A NEW SET' : null;
    if (wear < TYRE_PIT_WINDOW) return 'TYRES WORN — PIT WINDOW OPEN';
    return null;
  }

  /**
   * What the crew would do at this car's next stop, and why — the briefing the
   * pit screen shows before the driver chooses.
   *
   * Everything here is read from the same functions that run the stop, so the
   * screen cannot describe a stop the engine would not perform. `compound` is
   * literally `compoundForStint`'s answer with the driver's own instruction
   * excluded, which is what makes it honest to label it "the engineers' call".
   */
  pitBriefing(car: CarEntry): {
    compound: CompoundId;
    /** Dry compounds already used, for the mandatory-two rule. */
    dryUsed: CompoundId[];
    /** True when reaching the flag without another dry compound is a DSQ. */
    secondCompoundRequired: boolean;
    /** Front wing condition, 0..1, and whether the crew would change it. */
    frontWing: number;
    noseChangeAdvised: boolean;
    /** Seconds the stationary time would cost a nose change. */
    noseChangeCostS: number;
    /** Estimated stationary time without a nose change. */
    baseStopS: number;
    lapsRemaining: number;
    /** Where the car comes out again if it stops now. */
    rejoin: { position: number; behind: string; gapS: number } | null;
  } {
    // The engineers' own answer: the same function the stop runs, asked to
    // ignore the driver's instruction rather than having it temporarily deleted
    // off the car. The previous version wrote `null` onto `pitCompoundRequest`,
    // called the chooser, and wrote the value back — a read-only query that
    // mutated the one piece of state the whole pit sheet is derived from. Any
    // throw between the two writes, and any read taken in between, saw a driver
    // who had asked for nothing. That is exactly the shape of "I chose hard and
    // it gave me softs", and no amount of care at the call sites fixes a getter
    // that edits the model.
    const compound = this.compoundForStint(car, true);

    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const dryUsed = [...new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather))];
    const frontWing = Math.min(car.damage.health.frontWingL, car.damage.health.frontWingR);

    return {
      compound,
      dryUsed,
      secondCompoundRequired:
        this.secondCompoundApplies && !this.weather.hasRained && dryUsed.length < 2,
      frontWing,
      noseChangeAdvised: frontWing < 0.7,
      noseChangeCostS: noseChangeS(frontWing),
      baseStopS: car.team.performance.pitCrewTimeS,
      lapsRemaining: Math.max(0, totalLaps - car.lap),
      rejoin: this.rejoinAfterStop(car, car.team.performance.pitCrewTimeS + car.penaltyHoldS()
        + (this.noseChangeForStop(car) ? noseChangeS(frontWing) : 0)),
    };
  }

  /**
   * Is this driver being asked what they want from their stop?
   *
   * THE ONE PLACE that answers "should the pit options panel be open". It is a
   * question about the SIMULATION — is a stop about to happen to this car, and
   * is it the kind of stop with choices in it — so it is answered here rather
   * than in the UI, where it was previously answered by a condition that began
   * `config.kind === 'race'`.
   *
   * That test was the whole of the second reported defect: "whenever I am
   * pitting no matter what session is I should be asked". A stop in practice is
   * the most consequential stop of the weekend — it is where the tyre you are
   * going to qualify on gets chosen and where a damaged wing gets replaced —
   * and the panel simply never appeared. The player pressed PIT in FP2, drove
   * down the lane, and had a compound chosen for them by the race strategist's
   * function in a session that has no strategy.
   *
   * There is exactly one stop with no choices in it, and it is not a session
   * kind: a drive-through penalty, which is served by driving through without
   * stopping. There is nothing to fit and nothing to ask.
   */
  pitDecisionPending(car: CarEntry): boolean {
    if (car.retired || car.finished || car.disqualified || car.failing !== null) return false;
    if (car.pitTransitOnly || car.pendingServePenalty()?.kind === 'drive-through') return false;
    // Settled the moment the wheels stop turning, and not open again until the
    // driver calls for another.
    if (car.inPitBox || (car.inPitLane && car.servicedThisVisit)) return false;
    // Either the driver has called for a stop, or they are already in the lane
    // on their way to one. The second half matters because a stop can begin
    // without the button: a penalty served in the box, or a lane entry that
    // started before the panel was open.
    return car.pitRequested || (car.inPitLane && !car.servicedThisVisit);
  }

  /**
   * Will the crew take the nose off at this car's next stop?
   *
   * The crew's own rule is "below 70%", and a driver who has been asked
   * overrules it in either direction. Public for the same reason
   * `compoundForStint` is: the sheet that offers the choice and the stop that
   * performs it have to be reading one function.
   */
  noseChangeForStop(car: CarEntry): boolean {
    const frontWing = Math.min(car.damage.health.frontWingL, car.damage.health.frontWingR);
    return car.pitNoseChangeRequest ?? (frontWing < 0.7);
  }

  /** The other car this team's crew looks after. */
  private teamMateOf(car: CarEntry): CarEntry | null {
    for (const other of this.cars) {
      if (other !== car && other.team === car.team) return other;
    }
    return null;
  }

  /** Is the team-mate just ahead and on the way in, on the lap this car is due? */
  private crewSpokenFor(car: CarEntry): boolean {
    const mate = this.teamMateOf(car);
    if (!mate || mate.retired || car.lap > car.targetPitLap) return false;
    if (mate.inPitLane) return !mate.servicedThisVisit && !mate.pitTransitOnly;
    const gapS = (mate.totalDistance - car.totalDistance) / this.referencePaceMs();
    return mate.perception.pitThisLap && gapS > 0 && gapS < CREW_CLASH_S;
  }

  private shouldPit(car: CarEntry): boolean {
    // The player is called in by the player, not by the strategist. Their
    // request is a latch that survives until it is served or cancelled.
    if (car.isPlayer) return car.pitRequested && !car.inPitLane;
    if (this.config.kind !== 'race') return !car.inPitLane && (this.runs?.comingIn(car) ?? false);
    if (car.inPitLane) return false;
    if (car.lastPitLap === car.lap) return false;

    // Serving a drive-through is not optional.
    if (car.pendingServePenalty() !== null) return true;
    if (punctured(car)) return true;

    // Wet-weather crossover. Worth many seconds a lap in either direction, so
    // it overrides any planned stop — and it is now the same arithmetic the
    // player's pit wall reasons with rather than a threshold that happened to
    // be in the same neighbourhood.
    if (car.slicksUntilLap > 0 && this.weather.hasRained && !isWetCompound(car.compound)) return car.lap >= car.slicksUntilLap;
    if (this.wetCrossoverWantsStop(car)) return true;

    // Planned stop, or an emergency stop because the tyres are gone.
    // targetPitLap is -1 once the plan has no further stops, and `lap >= -1` is
    // always true — which had every car pitting on every lap.
    const tyresGone = car.physics.rearTires.wear < TYRE_GONE;
    const plannedStopDue = car.targetPitLap > 0 && car.lap >= car.targetPitLap;
    if (tyresGone) return true;
    // One crew to a team. If the other car is about to use it, a planned stop
    // can wait a lap; behind a safety car it is worth queueing for.
    if (plannedStopDue && !(this.raceControl.neutralisation === 'none' && this.crewSpokenFor(car))) return true;

    // The mandatory second compound.
    //
    // Reaching the flag on a single dry compound is a disqualification, not a
    // time penalty, and `checkMandatoryCompounds` duly applies it. Until now no
    // car ever pitted, so the rule never bit and nobody noticed the strategist
    // had no concept of it. With stops working it bites immediately: over a
    // short race the cars whose tyres happened to last were disqualified en
    // masse for a rule they had made no plan to satisfy.
    //
    // A real strategist takes the stop before the end whatever the tyres are
    // doing, because a slow stop costs twenty seconds and a disqualification
    // costs the race. This is that decision.
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const lapsLeft = totalLaps - car.lap;
    if (this.secondCompoundApplies && !this.weather.hasRained && lapsLeft <= MANDATORY_COMPOUND_MARGIN_LAPS) {
      const dryUsed = new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather));
      if (dryUsed.size < 2) return true;
    }

    // The cheap stop.
    //
    // A stop under a neutralisation costs a fraction of what it costs under
    // green, because the whole field is circulating slowly while you serve the
    // pit lane. Every strategist in the paddock takes it, and an AI that did
    // not would be leaving the single biggest strategic swing in the sport on
    // the table. It is legal — the pit lane is NOT closed by a safety car in
    // the current regulations — but it is legal only for one purpose: "no F1
    // Car may enter the pits whilst the Safety Car is deployed unless it is for
    // the purpose of changing tyres" (2025 Art. 55.12 / 2026 Art. B5.13.3, and
    // identically for the VSC at Art. 56.4 / B5.12.3).
    //
    // WHAT MAKES IT CHEAP IS THAT IT IS A STOP YOU WERE GOING TO MAKE ANYWAY.
    // The saving is the pit loss you would otherwise have paid later, and if you
    // were not going to pay it later then there is no saving — there is a
    // twenty-second stop, a set of tyres binned with ninety-six percent of its
    // life left, and a stint at the far end that is now too long for the tyre
    // that has to cover it.
    //
    // The test used to be "more than six laps on this set", which on a
    // thirty-lap race is most of the field most of the time. Measured at
    // Silverstone, seed 7: a safety car came out on lap nine and sixteen of the
    // twenty cars dived in on lap nine or ten, against plans that named laps
    // sixteen to twenty-two, on tyres reading 0.965 of full life. That single
    // branch was the whole of the strategy defect `probe:strategy` reports — not
    // worn tyres and not the mandatory-compound rule, both of which were
    // measured firing far later or not at all. The plan was not being overridden
    // by an emergency; it was being thrown away for a bargain that was not one.
    //
    // A real strategist pulls a stop forward under a safety car by a couple of
    // laps, not by twelve. Either the stop is nearly due, or the tyre is in the
    // window the driver would be told about anyway (`pitAdvice` says "TYRES WORN
    // — PIT WINDOW OPEN" at the same number, so the AI and the player's radio
    // call now agree), or it is not a cheap stop and the plan stands.
    if (this.raceControl.neutralisation !== 'none') {
      if (this.cheapStopNow(car)) return true;
    }
    return false;
  }

  /**
   * Makes an AI car actually give a position back.
   *
   * The stewards can instruct a driver to hand a place back under Art. B1.8.6,
   * and the instruction turns into a five-second penalty if it is not obeyed.
   * A rule that only bound the player would be worse than no rule at all — the
   * player would be the only driver on the circuit who could be penalised for
   * something nineteen other cars simply ignore — so this is the AI's half of
   * obedience.
   *
   * WHY IT IS HERE AND NOT IN `AIVehicleController`. Because it is not racecraft.
   * The AI decides where to place the car and how hard to attack; this is a
   * legal obligation imposed from outside, and it belongs with the other two
   * obligations the engine already imposes on a driver's own controls — the
   * neutralisation limiter and the pit lane limiter. Putting it in the AI would
   * also mean nineteen separate copies of a decision that has exactly one right
   * answer.
   *
   * The behaviour is deliberately the smallest thing that works: come off the
   * throttle and brush the brakes while the beneficiary is close enough behind
   * to take the place, and stop the moment they have it. No line change, because
   * moving off the racing line to concede is a choice a driver makes about a
   * specific corner and getting it wrong puts the two cars back together.
   */
  private applyCedeInstruction(car: CarEntry, c: VehicleControls): void {
    if (car.cedePositionTo < 0 || car.retired || car.inPitLane) return;
    const to = this.cars[car.cedePositionTo];
    if (to.retired || to.inPitLane) return;
    // Already done.
    if (to.totalDistance > car.totalDistance) return;
    // Braking for a car eighty metres back concedes nothing and loses time to
    // everybody else. But one a few lengths too far back never arrives by
    // itself, and the place was never handed over: ease off, and let it come.
    const gapM = car.totalDistance - to.totalDistance;
    if (gapM > CEDE_LIFT_RANGE_M) {
      if (gapM < CEDE_EASE_RANGE_M) c.throttle = Math.min(c.throttle, CEDE_EASE_THROTTLE);
      return;
    }
    // Slow enough to be passed is slow enough. Nobody parks to hand a place back.
    if (car.physics.speedMs < to.physics.speedMs - CEDE_SLOWER_MS) {
      c.throttle = Math.min(c.throttle, CEDE_EASE_THROTTLE);
      return;
    }
    c.throttle = 0;
    c.brake = Math.max(c.brake, CEDE_BRAKE);
  }

  /**
   * The player's neutralised speed limit, applied for them.
   *
   * The pit lane's assist, pointed at the other limit the driver is required to
   * obey. Everything about the shape of it is deliberately the same, because the
   * two are the same problem: the limit is armed BEFORE the car needs it, the
   * car is braked into it on a planning profile rather than dropped onto it, and
   * the HUD says the limiter is on. `applyPitLaneAssist` below is the original
   * and its comment explains why an automatic limiter obliges the game to
   * provide the arrival; this owes the driver exactly the same thing.
   *
   * WHY IT HAS TO EXIST AT ALL. The player's report is one sentence covering
   * both halves — "under safetycar and flags and everything every car has to
   * follow the speedlimit, it should auto put the speed up." The nineteen AI
   * cars were fixed and the twentieth was not, which makes the rule a handicap
   * rather than a rule. And a neutralised limit is much harder to judge by eye
   * than a pit entry: what the regulations actually require is a minimum TIME
   * through each marshalling sector, set by the FIA ECU (2025 Sporting Regs
   * Art. 55.7 and 56.5 / 2026 Section B Art. B5.13.2b and B5.12.2b), which is
   * not a number a driver can read off a speedometer. The penalty for getting
   * it wrong is five seconds.
   *
   * WHAT IT DOES NOT DO. Steering is the driver's, everywhere. The throttle is
   * the driver's everywhere the limit is not binding. And the limit relaxes
   * exactly as it does for the AI when the player is entitled to run quicker —
   * closing a gap to the queue (Art. 55.7 / B5.13.2b requires them to close it)
   * or unlapping themselves (Art. 55.14 / B5.13.4c requires them to pass) — via
   * the same shared `neutralisedLimit`, so the player is never braked for
   * obeying the other article.
   */
  private applyNeutralisationAssist(car: CarEntry, c: VehicleControls): void {
    const rc = this.raceControl;
    // `vscTargetMs` and not `neutralisation !== 'none'`: once the safety car has
    // entered the Pit Entry Road there is no cap left to hold — the leader
    // dictates the pace (Art. 55.15 / B5.13.6) — even though the race is still
    // neutralised in every other sense. A limiter armed with a cap of zero would
    // stop the car dead.
    if (!this.neutralisationAssist || rc.vscTargetMs <= 0 ||
        rc.neutralisation === 'none' || car.inPitLane || car.retired || !(this.started || this.formation)) {
      c.speedLimitMs = 0;
      car.neutralLimitMs = 0;
      car.neutralAssist.reset();
      return;
    }

    const p = car.perception;
    const limit = neutralisedLimit(
      rc.vscTargetMs, rc.neutralisedScale, rc.catchUpMult,
      p.queueGapM, p.queueAheadM, car.mustUnlap, UNLAP_PACE_MULT,
    );

    // The limit `d` metres up the road. The lookahead is what stops the limiter
    // being a thing that cuts in at every corner instead of a thing the car
    // arrives at — the racing line's own speed falls away before a corner and
    // the neutralised limit falls with it.
    // Station-keeping, from the same shared rule the AI drives to. Without it
    // the player's cap comes only from the racing line, and the racing line is
    // not what the queue in front of them is doing: measured at Monaco, where
    // the field runs a long way under the line speed even before a
    // neutralisation, the player was held to 37% of the line while the cars
    // ahead were doing 26% of it. A limit that lets one car run 44% quicker
    // than the queue it is in is not the same limit.
    const hold = queueHoldMs(
      p.queueAheadM, p.queueAheadSpeedMs, p.queueGapM, rc.vscTargetMs * 0.25,
    );

    const len = this.track.length;
    // A share of the same speed the field takes a share of, or it is a different
    // limit with the same name. See `fieldCornerSpeedMs`.
    const plan = neutralisedPlan(
      car.physics.speedMs, (d) => fieldCornerSpeedMs(this.track, car.physics, (car.s + d) % len), limit,
    );

    // Both halves of the assist are rate-limited, and neither used to be. See
    // `NeutralisedAssistState` for the measurement: a pedal that moved half its
    // travel in one 8ms step, fourteen hundred times a race, and a setpoint that
    // moved 22 m/s between two consecutive steps. That is the swerve.
    //
    // The pedal is also capped by the grip the tyres have left after cornering,
    // which is `brakeLimitFraction` — the friction circle's own answer, and the
    // same number the AI brakes just underneath. A demand above it does not brake
    // the car harder; it saturates an axle, and the axle it saturates takes its
    // lateral force with it.
    car.neutralAssist.advance(
      PHYSICS_DT, plan.brake, Math.min(plan.ceilingMs, hold),
      car.physics.brakeLimitFraction,
    );

    c.speedLimitMs = car.neutralAssist.ceilingMs;
    car.neutralLimitMs = c.speedLimitMs;
    if (car.neutralAssist.brake > c.brake) {
      c.brake = car.neutralAssist.brake;
      c.throttle = 0;
    }
  }

  /** Where in the pit lane this car belongs: its own box, or the fast lane. */
  private pitLaneTargetLat(car: CarEntry): number {
    const stopping = !car.servicedThisVisit && !car.pitTransitOnly && !this.pitBox[car.index].missedBox;
    const pullingIn = stopping && loopDelta(car.s, car.pitBoxS, this.track.length) < PIT_BOX_PULL_IN_M;
    // After a stop, that is: at the start of a session there is a car in every box.
    const box = this.pitBox[car.index];
    const clearing = car.servicedThisVisit && !box.sharp && this.time - box.greenAt < 20
      && loopDelta(car.pitBoxS, car.s, this.track.length) < PIT_PULL_OUT_STRAIGHT_M;
    return pullingIn || clearing || car.inPitBox || !car.pulledAwayFromBox
      ? this.pitWorkingLat : this.track.def.pitLane.lateralOffsetM;
  }

  /**
   * A new path across the lane, from where the car is and the way it is going to
   * `lat`, straight along the lane again after `lengthM`.
   */
  private drawPitPath(car: CarEntry, lat: number, lengthM: number): void {
    const path = car.pitPath;
    const off = car.physics.heading - this.track.headingAt(car.s);
    path.on = true;
    path.fromU = this.pitGeom.u(car.s);
    path.lengthM = Math.max(lengthM, 4);
    path.from = car.lateral;
    path.slope = clamp(Math.tan(clamp(Math.atan2(Math.sin(off), Math.cos(off)), -1, 1)), -0.5, 0.5);
    path.to = lat;
  }

  /** Where the path has the car, how fast it goes across, and how hard it bends, at a lane parameter. */
  private pitPathAt(car: CarEntry, u: number): { lat: number; slope: number; bend: number } {
    const { fromU, lengthM: len, from, slope, to } = car.pitPath;
    const out = PIT_PATH, x = clamp((u - fromU) / len, 0, 1);
    if (x >= 1) { out.lat = to; out.slope = out.bend = 0; return out; }
    const d = to - from, m = slope * len;
    const b = 3 * d - 2 * m, c = m - 2 * d;
    out.lat = from + x * (m + x * (b + x * c));
    out.slope = (m + x * (2 * b + x * 3 * c)) / len;
    out.bend = (2 * b + 6 * c * x) / (len * len);
    return out;
  }

  /**
   * Takes a car down the pit lane the way a car goes down one: along a curve, with
   * its nose pointing where it is going and its front wheels turned to match.
   *
   * It used to be pushed across, up to eight metres a second sideways, with its nose
   * a few degrees off straight. That is a slide, and it looked and felt like one.
   */
  private followPitPath(car: CarEntry, want: number, dt: number): void {
    const { track } = this, path = car.pitPath, p = car.physics;
    const u = this.pitGeom.u(car.s);
    // Knocked off it by the wall or by another car, or somewhere new to go.
    const lost = !path.on || u < path.fromU - 1 || Math.abs(this.pitPathAt(car, u).lat - car.lateral) > 0.4;
    if (lost || Math.abs(path.to - want) > 0.05) {
      const toOpen = this.pitGeom.entryOpenU - u;
      const working = Math.abs(want - this.pitWorkingLat) < 0.05;
      this.drawPitPath(car, want,
        // The wall starts where the lane is fully open, so the car is in it by then.
        toOpen > 4 ? toOpen
          : working ? Math.max(loopDelta(car.s, car.pitBoxS, track.length) - PIT_BOX_STRAIGHT_M, 12)
          : PIT_PULL_OUT_M);
    }
    const at = this.pitPathAt(car, u), idx = track.indexAt(car.s);
    const shift = at.lat - car.lateral;
    p.position.x += track.nx[idx] * shift;
    p.position.y += track.nz[idx] * shift;
    car.lateral = at.lat;

    const v = p.localVelX;
    // Between two stations, not at the nearest: in a hairpin the road turns five degrees
    // from one to the next, and the nose would jump with it.
    const off = track.headingBetween(car.s) + Math.atan(at.slope) - p.heading;
    p.heading += clamp(Math.atan2(Math.sin(off), Math.cos(off)), -PIT_TURN_RATE * dt, PIT_TURN_RATE * dt);
    const bend = at.bend / Math.pow(1 + at.slope * at.slope, 1.5) - track.curvature[idx];
    p.yawRate = v * bend;
    p.localVelY = 0;
    p.velocity.set(v * Math.sin(p.heading), v * Math.cos(p.heading));
    p.steerAngleRad = damp(p.steerAngleRad, Math.atan(p.spec.wheelbaseM * bend), 12, dt);
    car.pitSteer = clamp(-p.steerAngleRad / p.spec.maxSteerRad, -1, 1);
  }

  /**
   * The road in, for a car that is coming in: it leaves the edge of the circuit where
   * the lane does, and is on its way across before it reaches the entry line.
   */
  private onRoadIn(car: CarEntry): boolean {
    if (car.inPitLane) return false;
    const u = this.pitGeom.u(car.s);
    const coming = u < PIT_ENTRY_LEAD_M && !car.pitEntryMissed && !car.pitEntryRefused
      && (car.isPlayer ? car.perception.pitThisLap && this.playerAids.pit : car.ai?.state === 'PIT_APPROACH');
    if (!coming) { car.pitPath.on = false; return false; }
    if (!car.pitPath.on) this.drawPitPath(car, this.track.def.pitLane.lateralOffsetM, this.pitGeom.entryOpenU - u);
    return true;
  }

  /** Magnitude of the line back onto the circuit: along the solid line, a metre clear of it, then the edge of the track. */
  private pitExitLat(s: number, half: number): number {
    const u = this.pitGeom.u(s);
    const { inner, outer } = this.pitGeom.edgesAt(u, half);
    const x = clamp((u - this.pitGeom.exitU - PIT_EXIT_JOIN_M) / 65, 0, 1), t = x * x * (3 - 2 * x);
    return Math.min((inner + outer) * 0.5, inner + PIT_LINE_CLEAR_M) * (1 - t) + half * 0.6 * t;
  }

  /**
   * How fast the way in or the way back out can be driven, off the racing line and
   * on whatever tyres there are. The exit road often runs straight into the first
   * corner, and inside it.
   */
  private pitRoadCapMs(car: CarEntry, exit: boolean): number {
    const { track } = this;
    let cap = Infinity;
    for (let d = 0; d <= 110; d += 5) {
      const s = wrapDistance(car.s + d, track.length);
      const half = track.halfWidthAt(s);
      const lat = this.pitGeom.sign * (exit ? this.pitExitLat(s, half) : half * 0.55);
      const tighter = Math.sqrt(Math.max(1 + track.curvature[track.indexAt(s)] * lat, 0.25));
      // A share of the grip and not of the speed: where the wings make most of the
      // grip the two are far apart, and new tyres a corner out of their blankets
      // went straight on at the first bend after the pits.
      const there = corneringSpeedLimitMs(track, car.physics, s, PIT_ROAD_GRIP) * Math.min(tighter, 1);
      cap = Math.min(cap, Math.sqrt(there * there + 2 * 11 * d));
    }
    return cap;
  }

  /**
   * Can the call the driver has made be answered this lap?
   *
   * The same sum the entry braking makes. A stop called inside the braking
   * distance, or after the line has gone by, waits for the next time round — and
   * the screen has to say so rather than promise this one.
   */
  pitCallTooLate(car: CarEntry): boolean {
    if (car.inPitLane) return false;
    const pit = this.track.def.pitLane;
    const len = this.track.length;
    if (car.pitEntryMissed || car.pitCalledPastEntry) return true;
    const toEntry = loopDelta(car.s, pit.entryS, len);
    if (toEntry > PIT_ENTRY_SCAN_M && toEntry < len * 0.5) return false;
    if (toEntry >= len * 0.5) return false;
    // Behind the car, and the line is behind it too: that entry was last lap's,
    // and the one this call is for is still a whole lap of road away.
    if (toEntry < 0 && car.s < pit.entryS) return false;
    return pitEntryRoomNeededM(pit, car.physics.speedMs) > Math.max(toEntry, 0) + PIT_ENTRY_RESCUE_M;
  }

  /** When the lights went out. Long ago, for a session that had none. */
  private lightsOutAt = -1e9;

  /**
   * Whether this car is on its way before the lights have gone out, which costs
   * five seconds. Until all five are lit the throttle only revs the engine. A
   * car with the start held for its driver cannot do it.
   */
  private movesEarly(car: CarEntry, c: VehicleControls): boolean {
    if (car.jumped) return true;
    if (!this.config.jumpStarts || this.startLightsLit < 5) return false;
    if (car.isPlayer ? this.playerAids.start || c.throttle < 0.25 || c.brake > 0.3 : this.startLights > -car.reactionS) return false;
    car.jumped = true;
    this.raceControl.jumpStart(car, this.time);
    return true;
  }

  /** The formation lap is over when the leader is back and the player is, or has had long enough. */
  private watchFormation(dt: number): void {
    // On the first step, because the tyres to start on are chosen after the cars are put here.
    if (this.beforeFormation.length === 0) this.noteBeforeFormation();
    let lead = 0;
    for (const car of this.participants) lead = Math.max(lead, car.totalDistance);
    if (lead < this.track.length - 30) return;
    this.formationHomeS += dt;
    const me = this.playerCar;
    if (me && me.totalDistance < this.track.length - 160 && this.formationHomeS < 20) return;
    this.endFormation();
  }

  private noteBeforeFormation(): void {
    for (const { physics: p } of this.participants) this.beforeFormation.push({ fuel: p.fuelL, front: p.frontTires.wear, rear: p.rearTires.wear, warm: p.rearTires.tempC });
  }

  /** Straight to the lights. The driver may ask for this at any time. */
  endFormation(): void {
    if (!this.formation) return;
    if (this.beforeFormation.length === 0) this.noteBeforeFormation();
    this.formation = false;
    for (const [i, car] of this.participants.entries()) {
      // Weaving about has kept the tyres warm, and that is all the lap did to the car.
      const had = this.beforeFormation[i], p = car.physics;
      p.fuelL = had.fuel;
      p.frontTires.fit(car.compound, Math.max(had.warm, p.frontTires.tempC));
      p.rearTires.fit(car.compound, Math.max(had.warm, p.rearTires.tempC));
      p.frontTires.wear = had.front;
      p.rearTires.wear = had.rear;
      this.lineUpAt(car, i, 0);
    }
    this.linedUp();
  }

  /**
   * After a red flag: everybody still running stands on the grid in the order
   * the race was stopped in, mended and on fresh tyres, with the laps they had.
   */
  private restartFromGrid(): void {
    const L = this.track.length, laps = this.raceControl.raceLaps;
    for (const car of this.cars) {
      if (!car.retired) continue;
      car.recovery.done = car.recovered = car.cleared = true;
      this.debris.clearOwner(car.index);
    }
    for (const pile of [...this.debris.piles]) this.debris.clearOwner(pile.ownerIndex);
    const order = this.raceControl.stoppedOrder.map((i) => this.cars[i]).filter((c) => !c.retired && !c.sittingOut);
    const lead = order[0];
    if (!lead) return;
    // Whole laps down, by distance: whoever had not reached the line yet when the leader crossed it is not a lap down.
    const top = Math.max(...order.map((c) => c.lap)), far = Math.max(...order.map((c) => c.totalDistance));
    order.map((car) => Math.floor((far - car.totalDistance) / L)).forEach((down, i) => {
      const car = order[i];
      this.lineUpAt(car, i, Math.max(0, top - down));
      const box = this.pitBox[car.index];
      box.result = null;
      box.elapsedS = box.holdS = 0;
      box.fitting = null;
      box.wallCalledIn = box.missedBox = false;
      car.damage.repair();
      car.physics.spec = car.damage.applyTo(car.physics.baseSpec);
      this.freshTyres(car, laps);
    });
    // Two cars of a row are level, and a tie is settled by who was ahead before.
    const was = this.raceControl.stoppedOrder;
    this.standings.sort((x, y) => was.indexOf(x.index) - was.indexOf(y.index));
    this.linedUp();
  }

  /** New tyres while the race is stopped. They are the planned stop if that was nearly due, and a bonus if it was not. */
  private freshTyres(car: CarEntry, laps: number): void {
    const due = car.targetPitLap > 0 && car.targetPitLap - car.lap <= Math.max(2, (laps - car.lap) * 0.3);
    const wet = isWetCompound(this.compoundForStint(car)) !== isWetCompound(car.compound);
    const compound = due || wet ? this.compoundForStint(car) : car.compound;
    car.serviceInBox(compound, 0, this.weather.trackTempC + 40);
    if (due) {
      const next = car.plan[Math.min(car.pitStops, car.plan.length - 1)];
      car.targetPitLap = next && next.pitOnLap > car.lap ? next.pitOnLap : -1;
    } else car.pitStops--;
    car.pitCompoundRequest = null;
    car.pitNoseChangeRequest = null;
  }

  private lineUpAt(car: CarEntry, i: number, lap: number): void {
    car.lineUp(this.track, 12 + Math.floor(i / 2) * GRID_ROW_SPACING_M, (i % 2 === 0 ? 1 : -1) * GRID_SIDE_OFFSET_M, lap, this.time);
  }

  private linedUp(): void {
    this.raceControl.lineUp(this.cars, this.time);
    this.startSequenceS = 5 + 0.4 + this.rng.next() * 2.2;
    this.startLights = this.startSequenceS;
    this.drawStarts();
    this.started = false;
    this.lineUps++;
    this.updateStandings();
  }

  /** No two drivers get off the line alike, and once in a while one makes a mess of it. */
  private drawStarts(): void {
    const rng = new Rng(this.config.seed ^ 0x51a7);
    for (const car of this.cars) {
      const steady = car.driver.consistency;
      car.reactionS = 0.14 + rng.next() * lerp(0.3, 0.12, steady);
      car.reactionS = this.config.jumpStarts && !car.isPlayer && rng.next() < AI_JUMPS ? -0.2 : car.reactionS;
      car.launchShare = rng.next() < 0.05 ? 0.72 : lerp(0.86, 1, rng.next() * 0.6 + steady * 0.4);
    }
  }

  private roadHoldFor(car: CarEntry): RoadHold {
    const h = this.playerRoadHold;
    h.track = this.track;
    h.lateral = car.lateral;
    h.walled = car.inPitLane;
    h.capMs = Infinity;
    h.laneSlope = 0;
    h.lane = car.inPitLane ? this.pitLaneTargetLat(car) : null;
    const pit = this.track.def.pitLane;
    const side = this.pitGeom.sign;
    // Past the end of the lane the car is the driver's as soon as they turn the wheel, either way, and stays theirs.
    // It used to be let go only while the wheel was held right over, and was taken back the moment it was not.
    const leaving = car.blendRemainingM > PIT_EXIT_BLEND_M - PIT_EXIT_MERGE_M;
    if (h.lane === null && leaving && Math.abs(car.appliedControls.steer) > EXIT_BY_HAND) car.exitByHand = true;
    // Steering away from the pits is the driver saying no.
    if (h.lane === null && this.playerAids.pit && car.appliedControls.steer * side < 0.6) {
      const half = this.track.halfWidthAt(car.s);
      if (leaving) {
        if (!car.exitByHand) {
          h.lane = side * this.pitExitLat(car.s, half);
          h.capMs = this.pitRoadCapMs(car, true);
        }
      } else if (car.perception.pitThisLap) {
        // Over to the pit side in good time: the entry only takes a car that is there.
        const toEntry = loopDelta(car.s, pit.entryS, this.track.length);
        if (this.onRoadIn(car)) {
          const at = this.pitPathAt(car, this.pitGeom.u(car.s));
          h.lane = at.lat;
          h.laneSlope = at.slope;
          h.capMs = this.pitRoadCapMs(car, false);
        } else if (toEntry >= 0 && toEntry < PIT_SIDE_FROM_M) {
          h.lane = side * half * 0.55;
          h.capMs = this.pitRoadCapMs(car, false);
        }
      }
    }
    // The road out of the pits lies outside the edges of the circuit, and help that knows only those would push the car over them.
    h.free = car.perception.pitThisLap || (leaving && car.exitByHand && !car.inPitLane && Math.abs(car.lateral) > this.track.halfWidthAt(car.s) - 0.9);
    return h;
  }

  /**
   * The player's pit limiter, and the braking that makes it possible.
   *
   * The limiter is automatic for the player — being asked to manage it by hand
   * is tedious rather than interesting — and that decision has a consequence
   * that went unpaid for a long time: if the game presses the button, the game
   * owes the driver an entry that is not an instant penalty.
   *
   * What actually happened was the reverse. `pitLimiter` was set to
   * `car.inPitLane` and nothing else, so it came on one step AFTER the car was
   * already in the lane — the same step race control uses to decide whether the
   * car was speeding. The drive-through was therefore issued before the limiter
   * had cut a single newton, and the limiter then had to shed two hundred and
   * twenty km/h using half a g, which needs more pit lane than exists. The
   * player's report is exact: "you have a speed limiter on but the speed of the
   * car isn't actually reduced and thus giving some pit lane penalty."
   *
   * So this does the two things a driver does, in the order a driver does them.
   * It brakes for the entry — the same square-root profile, the same planning
   * rate and the same shared constants the AI uses, so the player's car and the
   * nineteen around it arrive at the line the same way — and it arms the
   * limiter BEFORE the line rather than on it.
   *
   * It touches nothing else. Steering is the driver's, the throttle is the
   * driver's everywhere except while this is braking, and the moment the car is
   * in the lane the assist stops planning and simply holds the limiter on.
   */
  private applyPitLaneAssist(car: CarEntry, c: VehicleControls): void {
    const pit = this.track.def.pitLane;

    // In the lane: the limiter is on, and that is the whole of it. Speed inside
    // the lane is the limiter's job, and stopping on the box is the driver's.
    if (car.inPitLane) {
      c.pitLimiter = true;
      const box = this.pitBox[car.index];
      if (car.servicedThisVisit && box.reactionS < 0) this.watchFoot(box);
      if (this.playerAids.pit) this.drivePitLane(car, c);
      return;
    }

    c.pitLimiter = false;

    // Not coming in, or not being let in — either way there is nothing to brake
    // for, and slowing the car on the racing line would be an unexplained loss
    // of speed in the middle of a lap.
    //
    // `mayEnterPitLane` is asked directly rather than reading the latched
    // `pitEntryRefused`: that flag records that a refusal has been ANNOUNCED and
    // is only cleared when the driver gives up on the idea, so a pit entry that
    // closed and reopened would leave it set and the assist silently switched
    // off for the rest of the request.
    if (!car.perception.pitThisLap) return;
    const forRepairs = car.damage.worst().health < 0.7 || car.pendingServePenalty() !== null;
    if (!this.raceControl.mayEnterPitLane(true, forRepairs)) return;

    const toEntry = loopDelta(car.s, pit.entryS, this.track.length);
    if (toEntry < 0 || toEntry > PIT_ENTRY_SCAN_M) return;

    // Is this lap the lap? A call that lands inside the braking distance cannot
    // be answered, and standing on the brakes for an entry the car will then be
    // refused is the worst of both. `PIT_ENTRY_RESCUE_M` of slack is what the
    // limiter itself can finish off in the first metres of the lane.
    //
    // The test is stable rather than knife-edge: a car tracking the braking
    // profile has `roomNeeded` exactly equal to `toEntry`, so once the assist
    // is working it stays working with the whole of the slack in hand.
    const speed = car.physics.speedMs;
    const decel = pitEntryDecelMs2(car.physics);
    if (pitEntryRoomNeededM(pit, speed, decel) > toEntry + PIT_ENTRY_RESCUE_M) return;

    if (speed > pitEntryCeilingMs(pit, toEntry, decel)) {
      let pedal = brakeFor(
        speed, pitEntryTargetMs(pit),
        Math.max(toEntry - PIT_ENTRY_SETTLE_M, 0.01),
        decel,
      );
      // Short of grip it brakes for longer, not harder. See `pitEntryDecelMs2`.
      if (decel < PIT_ENTRY_DECEL_MS2) pedal = Math.min(pedal, car.physics.brakeLimitFraction * 0.97);
      if (pedal > c.brake) {
        c.brake = pedal;
        c.throttle = 0;
      }
    }

    c.pitLimiter = toEntry < PIT_LIMITER_ARM_M;
  }

  /** The driver's own part of the stop: how soon after the green light they press. */
  private watchFoot(box: PitBoxState): void {
    const since = this.time - box.greenAt, down = this.playerControls.throttle > 0.3;
    if (down && box.footUp) box.reactionS = since;
    else if (down && since >= PIT_EARLY_FOOT_S) box.reactionS = PIT_EARLY_FOOT_S;
    else if (!down) box.footUp = true;
  }

  /**
   * The pit aid at the wheel, from the entry line to the exit line: down the
   * lane at the limit, stopped on the marks, and away on the green light.
   *
   * It drives with the pedals like anybody else. The wheel is `followPitPath`'s. The stop itself —
   * what counts as on the marks, how long it takes — is `updatePitLane`'s and is
   * the same for a car driven by hand.
   */
  private drivePitLane(car: CarEntry, c: VehicleControls): void {
    // Sent out of the garage at the start of a session: the driver pulls away.
    if (!car.leftThePits && !car.pulledAwayFromBox) return;
    const pit = this.track.def.pitLane;
    const len = this.track.length;
    const v = car.physics.speedMs;
    let want = (pit.speedLimitKph / 3.6) * 0.985;

    // Metres to a stop, planned at a rate that is brisk without locking anything.
    const stopIn = (m: number): number => Math.sqrt(2 * PIT_AID_DECEL_MS2 * Math.max(m, 0));
    const toBox = loopDelta(car.s, car.pitBoxS, len);
    const stopping = !car.servicedThisVisit && !car.pitTransitOnly &&
      !this.pitBox[car.index].missedBox && toBox < len * 0.5;
    if (stopping) want = Math.min(want, stopIn(toBox - 0.4));
    if (car.inPitBox || (stopping && toBox < 0.6)) want = 0;
    // The start is the driver's. It goes without them in the end.
    const box = this.pitBox[car.index];
    if (car.servicedThisVisit && box.reactionS < 0 && this.time - box.greenAt < PIT_AID_GOES_S) want = 0;

    // Not into the back of the car in front.
    for (const other of this.cars) {
      if (other === car || !other.inPitLane || other.inPitBox || other.inGarage || other.retired) continue;
      // Over by the garages, with its crew.
      if (other.run?.phase === 'arriving' && Math.abs(other.lateral) > this.pitGeom.divider + 1) continue;
      // Letting this one by. Waiting for it as well was the whole pit lane shut for the session.
      if (this.runs?.waitsAtDoor(other)) continue;
      // One still in its own box is beside the lane, not in it.
      if (!other.pulledAwayFromBox && !other.leftThePits) continue;
      const gap = loopDelta(car.s, other.s, len);
      if (gap > 0 && gap < 60) want = Math.min(want, other.physics.speedMs + stopIn(gap - 9) * 0.7);
    }

    const err = want - v;
    c.throttle = err > 0 ? clamp(err * 0.45 + 0.12, 0, 0.8) : 0;
    c.brake = want === 0 ? 0.6 : err < -0.15 ? clamp(-err * 0.35, 0.05, 0.9) : 0;
    c.gearRequest = 0;
    c.reverse = false;
  }

  /**
   * Can the limiter get this car under the pit lane limit in the first metres
   * of the lane?
   *
   * Asked at the entry line. A car that says no has missed the pit entry: it is
   * going to be over the limit for most of a pit lane full of standing
   * mechanics, and the drive-through it collects is served by driving down that
   * same pit lane, where it happens again.
   */
  private canMakeThePitLimit(car: CarEntry): boolean {
    return pitLimiterShedDistanceM(this.track.def.pitLane, car.physics.speedMs)
      <= PIT_ENTRY_RESCUE_M;
  }

  /**
   * Moves a car through the pit lane: entry, the box, service, and exit.
   *
   * The pit lane is a lateral offset on the main spline rather than a separate
   * path. For a speed-limited straight running parallel to the track that is a
   * faithful model, and it costs one branch instead of a second geometry
   * pipeline.
   */
  private updatePitLane(car: CarEntry, dt: number): void {
    const pit = this.track.def.pitLane;
    const len = this.track.length;

    const fromEntry = loopDelta(pit.entryS, car.s, len);
    const toExit = loopDelta(car.s, pit.exitS, len);
    const geometricallyInLane = fromEntry >= 0 && toExit >= 0 && fromEntry < len * 0.5;

    // A car is in the pit lane only if it entered deliberately and is offset
    // toward the pit wall.
    if (!car.inPitLane) {
      if (!geometricallyInLane) car.pitCalledPastEntry = false;
      const wantsPit = car.isPlayer
        ? car.perception.pitThisLap && !car.pitCalledPastEntry
        : car.ai!.state === 'PIT_APPROACH';

      // Is the driver ALLOWED in? Under a neutralisation the lane stays open
      // but only for tyres (Art. 55.12 / B5.13.3, Art. 56.4 / B5.12.3), and the
      // Race Director may close the entry outright, in which case only
      // "essential and entirely evident repairs" get through (2025 Art. 34.15 /
      // 2026 Art. B1.6.4). A car serving a penalty is obliged to come in and is
      // not making a free choice, so it is let through either way.
      const forRepairs =
        car.damage.worst().health < 0.7 || car.pendingServePenalty() !== null;
      const allowed = this.raceControl.mayEnterPitLane(true, forRepairs);
      if (wantsPit && !allowed && !car.pitEntryRefused) {
        car.pitEntryRefused = true;
        this.raceControl.log(
          car.driver.code + ' — pit entry closed, stay out',
          'warning', this.time, car.index,
          { feed: 'team', team: { kind: 'pit-closed' } },
        );
      }
      if (!wantsPit) car.pitEntryRefused = false;

      // You get into the pit lane from the PIT SIDE of the road, by crossing the
      // line into the entry road — not from wherever you happen to be.
      //
      // Without this the entry was purely a distance test, so a car on the far
      // edge of the track when it reached the entry line was simply dragged the
      // full width of the circuit into the lane, at whatever speed it was doing.
      // At Monza that produced a car crossing the entry at 179 km/h on the wrong
      // side, collecting a drive-through it had earned, scraping the length of
      // the pit wall — front wing 0.84 down to 0.10 — and missing its box. A car
      // that is not on the pit side at the entry has missed the pit entry, which
      // is what happens in a race, and it comes round again.
      const pitSide = Math.sign(pit.lateralOffsetM) || -1;
      const onPitSide = car.lateral * pitSide > -this.track.halfWidthAt(car.s) * 0.5;
      if (wantsPit && allowed && !onPitSide && geometricallyInLane && fromEntry < 40
          && !car.pitEntryMissed) {
        car.pitEntryMissed = true;
        this.raceControl.log(
          car.driver.code + ' missed the pit entry — round again',
          'warning', this.time, car.index,
          { feed: 'team', team: { kind: 'pit-missed' } },
        );
      }
      // And is the car SLOW ENOUGH to be let in?
      //
      // Only asked of the player. The AI declines the entry on the approach
      // when there is no room to stop, and this is the same judgement made at
      // the line for the one car that has no such state machine. Its limiter
      // and its entry braking are both automatic, so arriving far too fast
      // means the assist was never given a chance — the call landed inside the
      // braking distance — and letting the car in anyway is a guaranteed
      // drive-through, served by driving down the very pit lane it is currently
      // speeding through. A driver in that position stays out and comes round
      // again, and so does this.
      const tooFast = car.isPlayer && !this.canMakeThePitLimit(car);
      if (wantsPit && allowed && onPitSide && geometricallyInLane && fromEntry < 40 &&
          tooFast && !car.pitEntryMissed) {
        car.pitEntryMissed = true;
        this.raceControl.log(
          car.driver.code + ' — too fast for the pit entry, round again',
          'warning', this.time, car.index,
          { feed: 'team', team: { kind: 'pit-fast' } },
        );
      }
      if (!geometricallyInLane) car.pitEntryMissed = false;

      if (wantsPit && allowed && onPitSide && geometricallyInLane && fromEntry < 40 && !tooFast) {
        car.inPitLane = true;
        // From wherever it came over the line, which on the road in is close to the path.
        car.pitPath.on = false;
        car.lastPitLap = car.lap;
        // Every per-visit flag is cleared HERE, on the way in, not on the way
        // out. Clearing them on exit is the same thing only when the exit path
        // actually runs, and it does not always: a car that retires in the
        // lane, is placed in the lane at the start of a session, or is put back
        // on track by the recovery code leaves `servicedThisVisit` latched true
        // — and a latched flag means the next visit drives straight past the
        // box without stopping, for the rest of the race. Resetting on entry
        // makes a visit self-contained and is why a car can now pit twice.
        // A computer's car between two runs goes to its garage, not to a stop.
        car.servicedThisVisit = car.run !== null && !car.run.adopted;
        car.inPitBox = false;
        car.pitBoxTimer = 0;
        car.pitSpeedingFlagged = false;
        // Including the overshoot: a car that sailed past its box last time is
        // entitled to a clean attempt at it this time.
        const box = this.pitBox[car.index];
        box.missedBox = false;
        box.result = null;
        box.elapsedS = 0;
        box.holdS = 0;
        // A drive-through is served by transiting the lane without stopping.
        // A stop-go is not — that one is served stationary in the box.
        const pen = car.pendingServePenalty();
        car.pitTransitOnly = pen !== null && pen.kind === 'drive-through';
      }
      return;
    }

    // Held at the pit exit while unlapped cars rejoin the queue.
    //
    // "the pit lane exit may be closed at the race director's sole discretion
    // while these cars rejoin" — 2025 Art. 55.14 / 2026 Art. B5.13.4c. A car
    // released into the middle of a line of cars unlapping themselves at three
    // times its speed is exactly the situation the discretion exists for. The
    // red light at the end of the lane is the mechanism: "F1 Cars may only be
    // driven out of the Pit Lane when the light at the end of the Pit Lane is
    // green" (2025 Art. 37.2 / 2026 Art. B1.6.3e).
    const atExitLight = toExit >= 0 && toExit < 25;
    if (this.raceControl.pitExitClosed && atExitLight && car.servicedThisVisit) {
      car.physics.velocity.set(0, 0);
      car.physics.localVelX = 0;
      car.physics.localVelY = 0;
      car.pitExitHold += dt;
      return;
    }
    car.pitExitHold = 0;

    if (!geometricallyInLane && !car.inPitBox) {
      // Left the lane. The lap in progress ran through the pit lane, so it is
      // an out-lap and its time must not be classified.
      car.inPitLane = false;
      car.pitPath.on = false;
      car.onOutLap = true;
      // Art. B2.4.3a.v(C) is about drivers who never got out of the garage;
      // this latch is the record that this one did.
      car.leftThePits = true;
      car.blendRemainingM = PIT_EXIT_BLEND_M;
      car.exitByHand = false;
      car.pitSpeedingFlagged = false;
      const served = car.servicedThisVisit;
      car.servicedThisVisit = false;
      // The call has been answered — IF the car was actually served.
      //
      // It used to be cleared unconditionally, which is the second half of the
      // reported bug. A car that overshot its box, or was waved through, left
      // the lane with the pit request wiped and nothing said: from the driver's
      // side the stop had simply evaporated. Now the call stands until the
      // wheels are actually changed, so an overshoot costs a lap and a fresh
      // run at the entry, which is what it costs in a race.
      //
      // A TRANSIT DISCHARGES THE PENALTY, NOT THE STOP, and this used to say the
      // opposite: `served || car.pitTransitOnly`. It is the same defect as the
      // one above, through a different door, and it is the whole of "a missed
      // box is unrecoverable".
      //
      // A drive-through forces `pitTransitOnly` on the NEXT visit, whatever the
      // driver came in for. So: overshoot the box (or pick up a penalty for
      // anything at all while a stop is called), come round again as this file
      // promises you can, and the second visit is spent serving the penalty and
      // then clears the tyre stop you never got. The wheels were never changed,
      // the driver was never told, and on a two-stop strategy that is the
      // two-compound disqualification this branch of the code exists to prevent.
      //
      // Measured at Monza before the fix: visit 1 overshoots and the call
      // correctly stands; visit 2 is a transit; `pitStops` 0, `pitRequested`
      // false, and the car never comes in again.
      if (served) {
        car.pitRequested = false;
        // ...and the pit wall's own latch with it, or it would keep
        // re-requesting a stop that has already happened.
        this.pitWalls[car.index]?.onServed();
      } else if (car.pitTransitOnly && car.pitCallForPenalty) {
        // Called in to serve the penalty and nothing else. It has been served.
        car.pitRequested = false;
        car.pitCallForPenalty = false;
      } else if (car.isPlayer && car.pitRequested) {
        this.raceControl.log(
          car.pitTransitOnly
            ? 'Penalty served — you are still due in for tyres. Box again next lap.'
            : 'No stop — you are still due in. Box again next lap.',
          'warning', this.time, car.index,
          { feed: 'team', team: { kind: 'stop-owed', served: car.pitTransitOnly } },
        );
      }
      // The wall is deliberately NOT told when the stop was MISSED: the car
      // still owes one, so the strategist should still be calling it in.
      // A drive-through is discharged by the transit itself, and it has just
      // been completed.
      if (car.pitTransitOnly) {
        const pen = car.pendingServePenalty();
        if (pen && pen.kind === 'drive-through') {
          pen.served = true;
          this.raceControl.log(
            car.driver.code + ' has served the drive-through penalty',
            'info', this.time, car.index,
            {
              feed: 'either',
              notice: {
                parties: [car.driver.code], where: 'PIT LANE',
                offence: 'DRIVE-THROUGH PENALTY', status: 'SERVED',
              },
              team: { kind: 'penalty-served' },
            },
          );
        }
        car.pitTransitOnly = false;
      }
      if (car.ai) car.ai.onRejoinTrack();
      return;
    }

    // Down the lane along a path drawn for it: see `followPitPath`.
    //
    // WHERE in the lane depends on what the car is here to do.
    //
    // A car passing through runs down the fast lane, which is the lane centre.
    // A car being serviced pulls ACROSS into the working lane and stops on its
    // own box, against the garages — which is where the paint is, where the crew
    // stands and where the marker is drawn. Servicing the car on the lane centre
    // left it stopped in the middle of the road with its box, its crew and its
    // marker four metres away to the side: "it says my box is 0m away but where,
    // I don't see shit" is precisely that, and it was right.
    // ...and a car that has not pulled away from its box yet is still IN it.
    //
    // Issue #83, and this is the half that makes the placement stick. A session
    // that starts in the lane puts every car on `pitWorkingLat`, which is where
    // its box is — but this function runs on the very first step and, with
    // `servicedThisVisit` already true, immediately moved all twenty of them
    // back onto the fast lane's centreline whether they were moving or not. So
    // the placement was correct for one step and the corridor filled up again.
    //
    // The pit lane is single file BY CONSTRUCTION: the lateral here is a
    // path the car is held to, so it cannot steer round anything in the lane.
    // That is why "do not park a car in the fast lane" is the only available fix and
    // why it has to hold for as long as the car is stopped, not just at t=0.
    // `leftThePits` is the right gate rather than a speed test alone: it is
    // false exactly once per session, before the out-lap, so a car that stops
    // in the lane LATER — queuing, or held at the exit light — is not dragged
    // sideways into somebody's box.
    if (!car.pulledAwayFromBox &&
        (car.physics.speedMs >= PIT_BOX_PULL_AWAY_MS ||
         car.appliedControls.throttle > PIT_BOX_PULL_AWAY_THROTTLE)) {
      car.pulledAwayFromBox = true;
    }
    this.followPitPath(car, this.pitLaneTargetLat(car), dt);

    // The box.
    //
    // THIS car's box, not a single point on the lap shared by twenty cars, and
    // the stop is triggered by the car having actually STOPPED in it rather
    // than by a speed threshold it could never satisfy.
    //
    // The old test was `speedMs < 22` at a pit lane limited to 80 km/h. 80 km/h
    // is 22.22 m/s, so a car sitting exactly on its limiter — which is what
    // every car in a pit lane is doing — was always above the threshold by a
    // fifth of a metre a second, and the condition never once became true. Cars
    // drove into the pit lane, straight through the box at the limit, and out
    // the other end: `pitStops` was zero for all twenty cars in a full race,
    // no tyres were ever changed, and every car was disqualified at the flag
    // under the two-compound rule. It also meant the strategy never advanced,
    // because `targetPitLap` is only moved on by a completed stop.
    //
    // One service per visit: without the guard a car that is still within the
    // box window after being serviced simply gets serviced again.
    const box = this.pitBox[car.index];
    const toBox = loopDelta(car.s, car.pitBoxS, len);
    // Signed distance to the marks: positive still to come, negative past them.
    // `loopDelta` wraps, so anything most of a lap ahead is really behind.
    const boxDelta = toBox > len * 0.5 ? toBox - len : toBox;
    const offMarks = Math.abs(boxDelta);
    const withinReach = offMarks <= PIT_BOX_REACH_M;

    // Driven past the box without stopping.
    //
    // This is the reported bug — "sometimes if I don't brake the car just goes
    // through the barrier and skips the pitstop" — and it is exactly what used
    // to happen. There was no test here at all: a car that sailed past its own
    // box at the 80 km/h limit simply carried on down the lane, out the far
    // end, and the exit path below then cleared `pitRequested` as though the
    // call had been answered. The stop was silently deleted. The driver was
    // never told, the tyres were never changed, and on a two-stop strategy the
    // car went to the flag on one set and was disqualified under the
    // two-compound rule for a stop it had asked for and been quietly refused.
    //
    // What happens in a race is that you overshoot, the crew waves you on
    // because they cannot reach the car, and you go round again. So that is
    // what happens here — announced, once, and with the pit call left standing
    // so the driver is still coming in.
    if (!car.inPitBox && !car.servicedThisVisit && !car.pitTransitOnly && !box.missedBox &&
        boxDelta < -PIT_BOX_REACH_M && boxDelta > -len * 0.25) {
      box.missedBox = true;
      this.raceControl.log(
        car.driver.code + ' overshot the box — round again',
        'warning', this.time, car.index,
        { feed: 'team', team: { kind: 'box-missed' } },
      );
    }

    // Stopped, and the crew can reach it.
    //
    // "Stopped" is a speed test ON the marks and a stricter one well short of
    // them. A car rolling up the last few metres at walking pace is not
    // stopped — it is still arriving — and grabbing it there would charge a
    // driver who was about to put the car perfectly on its marks for the four
    // metres they had not covered yet.
    //
    // But the band has to be generous, because a car that HAS arrived does not
    // sit at exactly zero: the AI's own rule is to hold the brake once the box
    // is within 0.4m, and the car settles at a few tenths of a metre a second
    // against it. Requiring near-zero everywhere short of the marks meant every
    // AI stop in the field was refused — `probe:pitstop` went from six stops to
    // none — which is the same class of fault as the 22 m/s threshold in a
    // lane limited to 22.2 documented below, and just as invisible.
    const stopped = boxDelta <= PIT_BOX_SETTLE_M
      ? car.physics.speedMs < PIT_BOX_STOP_SPEED_MS
      : car.physics.speedMs < 0.4;
    if (!car.inPitBox && !car.servicedThisVisit && !car.pitTransitOnly && !box.missedBox &&
        withinReach && stopped) {
      car.inPitBox = true;
      box.elapsedS = 0;
      box.holdS = 0;
      box.offMarksM = offMarks;
      // Decided on arrival, like the wing: the men are standing there holding them.
      box.fitting = this.compoundForStint(car);

      // A damaged nose costs real time to change: the crew has to remove the
      // old assembly and fit a new one, and that is why a driver with a broken
      // wing weighs limping to the end against losing seven seconds more now.
      //
      // The crew's own rule is "change it below 70%". A driver who has been
      // asked can overrule it in either direction, and the decision is latched
      // HERE rather than read again on release: the timer charged for the stop
      // and the work actually done have to be the same decision, or a player
      // who changed their mind mid-stop would be billed for a wing they did not
      // get, or get one they did not pay for.
      const frontWing = Math.min(car.damage.health.frontWingL, car.damage.health.frontWingR);
      // `noseChangeForStop` and not a rule written out again here: the sheet
      // that offers the driver the choice and the stop that performs it have to
      // be reading one function, which is the whole point of that method.
      car.pitNoseChanging = this.noseChangeForStop(car);
      const noseS = car.pitNoseChanging ? noseChangeS(frontWing) : 0;

      // Serve a drive-through by simply passing through without stopping; a
      // stop-go adds its time to the stationary period.
      const pen = car.pendingServePenalty();
      const stopGoS = pen?.kind === 'stop-go-10s' ? 10 : 0;
      if (pen) pen.served = true;

      // Stopping off the marks costs the crew the time it takes them to move to
      // the car. Charged as extra work rather than folded into the crew's own
      // time, because it is not the crew's mistake and a career that reads
      // `stationaryS` back as a judgement of the pit crew should not be told
      // the crew was slow when the driver was long.
      // At the front of the stop, because nothing can start until they are there.
      const shuffleS = box.shuffleS = Math.max(Math.min(offMarks, PIT_BOX_WINDOW_M) - PIT_MARKS_M, 0) * PIT_MARKS_LOSS_S
        + Math.max(offMarks - PIT_BOX_WINDOW_M, 0) * PIT_BOX_SHUFFLE_S;

      // A five or ten second time penalty is served HERE, at the driver's next
      // stop, and the crew has to stand back for it: "it may not be worked on
      // until the Car has been stationary for the duration of the penalty. In
      // this context, touching the Car or driver by hand or tools or equipment
      // will all constitute working" (Art. B1.9.5c).
      //
      // Which is why a five-second penalty is not worth five seconds. The stop
      // still has to happen afterwards, at full length, so the driver pays the
      // penalty AND the stop — and that is the whole reason a driver carrying
      // one weighs staying out against coming in. `servePenaltyInBox` takes the
      // seconds back off the end-of-race total so they are not charged twice.
      //
      // It goes in as `holdBeforeWorkS`, which is a state at the FRONT of the
      // choreography and not an addition to the end of it — exactly as the
      // stewards' coordination note asked. The whole stop shifts back by it:
      // the jacks do not go in, no gun touches a nut, and the crew visibly
      // stand off the car for the duration, because that is what the regulation
      // describes and it is the only version of it a player can see happening.
      const timeS = car.penaltyHoldS();
      if (timeS > 0) car.servePenaltyInBox();
      // One crew to a team. A car that arrives while they are busy with the
      // other one waits for them, and may serve what it owes while it does.
      box.penaltyS = stopGoS + timeS;
      box.queueS = this.crewBusyS(car);
      const holdS = Math.max(box.penaltyS, box.queueS, shuffleS);

      box.result = resolvePitStop({
        crewTimeS: car.team.performance.pitCrewTimeS,
        extraWorkS: noseS,
        penaltyS: 0,
        holdBeforeWorkS: holdS,
        noseChange: car.pitNoseChanging && frontWing < 0.999,
        trafficRisk: this.config.kind === 'race' ? PIT_TRAFFIC_RISK_RACE : PIT_TRAFFIC_RISK_QUIET,
      }, this.rng);
      car.pitBoxTimer = box.result.stationaryS;
    }

    if (car.inPitBox) {
      car.physics.velocity.set(0, 0);
      car.physics.localVelX = 0;
      car.physics.localVelY = 0;
      box.elapsedS += dt;
      // Settled a moment before the end, because the crew at its nose go by it.
      if (!box.result || box.elapsedS < box.result.stationaryS - 0.6) box.sharp = this.boxAheadTaken(car);

      const result = box.result;
      const planned = result ? result.stationaryS : car.pitBoxTimer;

      // THE RELEASE LIGHT.
      //
      // A modern stop is released by a light and not by a person: each gun
      // reports when its nut is tight, the system goes green when all four have
      // and the front jack is down, and the driver is looking at the light
      // rather than at a man with a board. So the driver is gated here, on the
      // light, and the light has one thing that can still hold it — the fast
      // lane. Releasing a car across the nose of one already coming down the
      // lane is an unsafe release; the crew hold it, and so does this.
      let held = false;
      if (box.elapsedS >= planned && box.holdS < PIT_RELEASE_MAX_HOLD_S) {
        held = this.fastLaneBlocked(car);
        if (held) box.holdS += dt;
      }
      car.pitBoxTimer = Math.max(planned - box.elapsedS, 0) + (held ? dt : 0);

      if (result) {
        pitStopProgress(result, box.elapsedS, box.progress);
        // The resolved stop knows nothing about the car that turned up in the
        // fast lane while the wheels were being changed, so the light it
        // computed is overruled by the one the spotter is actually holding.
        if (held) {
          box.progress.green = false;
          box.progress.phase = 'held';
        }
      }

      if (box.elapsedS >= planned && !held) {
        car.inPitBox = false;
        car.pitBoxTimer = 0;
        car.servicedThisVisit = true;
        box.greenAt = this.time;
        box.footUp = this.playerControls.throttle < 0.2;
        box.reactionS = -1;
        // The lap out of the garage is an out-lap and must not be timed.
        car.onOutLap = true;
        // The set they have been holding, whatever the sky has done since.
        const compound = box.fitting ?? this.compoundForStint(car);
        box.fitting = null;
        car.serviceInBox(compound, 0, this.weather.trackTempC + 40);
        car.physics.frontTires.coldLoss = car.physics.rearTires.coldLoss = BLANKET_LOSS;

        // The crew replaces the nose and the bodywork they can reach. Floor,
        // suspension and power unit damage stays with the car for the rest of
        // the race — those are not parts anyone changes in three seconds.
        //
        // The nose is separable from the bodywork because it is the expensive
        // half of the job: the sidepod panels come off and on inside the tyre
        // stop, the front wing assembly does not. A driver who declined the
        // wing keeps the damage and keeps the nine seconds.
        if (car.pitNoseChanging) car.damage.repair('frontWingL', 'frontWingR');
        car.damage.repair('sidepodL', 'sidepodR');
        car.physics.spec = car.damage.applyTo(car.physics.baseSpec);
        // The driver's instructions were for THIS stop. Leaving them latched
        // would silently apply a Monaco tyre call to a stop twenty laps later.
        car.pitCompoundRequest = null;
        car.pitNoseChangeRequest = null;
        // Advance the plan.
        const next = car.plan[Math.min(car.pitStops, car.plan.length - 1)];
        car.targetPitLap = next ? next.pitOnLap : -1;
        if (car.ai) car.ai.onPitStopComplete();
        // The stationary time is reported because it is the number the career
        // is going to be judged on, and because a stop that went wrong should
        // say so on the radio rather than only in the lap chart.
        const stopped = box.elapsedS;
        const trouble = box.result?.problem ?? null;
        const slowCorner = box.result?.corners.find((c) => c.problem !== null && c.problem === trouble)?.corner;
        this.raceControl.log(
          car.driver.code + ' pit stop — ' + getCompound(compound).name +
          ', ' + stopped.toFixed(1) + 's' + (trouble ? ' (' + PIT_PROBLEM_TEXT[trouble] + ')' : ''),
          trouble && stopped > car.team.performance.pitCrewTimeS + 1.5 ? 'warning' : 'info',
          this.time, car.index,
          {
            feed: 'team',
            team: {
              kind: 'stop', compound: getCompound(compound).name, seconds: stopped,
              trouble: trouble && stopped > car.team.performance.pitCrewTimeS + 0.8
                ? PIT_PROBLEM_TEXT[trouble] + (slowCorner ? ', ' + CORNER_WORDS[slowCorner] : '') : undefined,
              rejoin: this.placeAtPitExit(car),
              extra: car.pitNoseChanging ? 'wing' : box.queueS > box.penaltyS ? 'queue' : box.penaltyS > 0 ? 'penalty' : undefined,
            },
          },
        );
        box.lastStationaryS = stopped;
        box.result = null;
        box.elapsedS = 0;
        box.holdS = 0;
        box.progress.phase = 'waiting';
        box.progress.green = false;
        box.progress.jack = box.progress.jackFront = box.progress.jackRear = 0;
      }
    }
  }

  /** Whether a car stands in the working lane where this one would drive on through. */
  private boxAheadTaken(car: CarEntry): boolean {
    for (const o of this.cars) {
      if (o === car || o.retired || o.inGarage || !o.inPitLane || (!o.inPitBox && o.pulledAwayFromBox)) continue;
      const ahead = loopDelta(car.s, o.s, this.track.length);
      if (ahead > 0 && ahead < PIT_GARAGE_SPACING_M * 1.6) return true;
    }
    return false;
  }

  /** Seconds until the crew has finished with this car's team-mate, or 0. */
  private crewBusyS(car: CarEntry): number {
    const mate = this.teamMateOf(car);
    if (!mate || !mate.inPitBox || this.config.kind !== 'race') return 0;
    return mate.pitBoxTimer + CREW_RESET_S;
  }

  /**
   * The view of one car's stop that everything outside the engine reads.
   *
   * Live, not a copy: the renderer calls this every frame for the car it is
   * drawing a crew around, and the returned object is the engine's own state.
   */
  /** Driven past its own box on this visit. It goes round again. */
  pitBoxMissed(car: CarEntry): boolean { return this.pitBox[car.index].missedBox; }

  pitStopOf(car: CarEntry): PitStopView {
    const box = this.pitBox[car.index];
    // Written into the car's own view object rather than returned as a fresh
    // one. The renderer asks this for every car in a box on every frame and the
    // crew asks it again, and a stop is the one moment in a race when the
    // frame budget is already being spent on twenty-three animated figures.
    const v = box.view;
    v.active = car.inPitBox;
    v.elapsedS = box.elapsedS;
    v.result = box.result;
    v.progress = box.progress;
    v.heldForTrafficS = box.holdS;
    v.queueS = box.queueS;
    v.penaltyS = box.penaltyS;
    v.offMarksM = box.offMarksM;
    v.lastStationaryS = box.lastStationaryS;
    v.fitting = box.fitting;
    v.sharp = box.sharp;
    v.shuffleS = box.shuffleS;
    v.greenS = car.servicedThisVisit ? this.time - box.greenAt : -1;
    v.reactionS = box.reactionS;
    return v;
  }

  /**
   * Is there a car in the fast lane that this one would be released into?
   *
   * The spotter's question. Only cars actually IN the pit lane count, and only
   * ones that are moving — a car stationary in the next box is not traffic, it
   * is a car being worked on, and holding for it would deadlock two crews
   * waiting on each other for ever.
   *
   * The window is measured along the lane rather than in world space because
   * the pit lane is a lateral offset on the main spline: two cars at the same
   * `s` are alongside each other whatever the circuit is doing underneath.
   */
  private fastLaneBlocked(car: CarEntry): boolean {
    const len = this.track.length;
    for (const other of this.cars) {
      if (other === car || other.retired || other.eliminated) continue;
      if (!other.inPitLane || other.inPitBox || other.inGarage) continue;
      if (other.physics.speedMs < 2) continue;
      const gap = loopDelta(other.s, car.s, len);
      // Positive `gap` is the other car still short of us; negative is past.
      const behind = gap > 0 && gap < len * 0.5 ? gap : -1;
      const ahead = gap > len * 0.5 ? len - gap : -1;
      if (behind >= 0 && behind < PIT_RELEASE_LOOK_BACK_M) return true;
      if (ahead >= 0 && ahead < PIT_RELEASE_LOOK_AHEAD_M) return true;
    }
    return false;
  }

  /**
   * The compound this car's next stop will fit. THE value, not a copy of it.
   *
   * Public and pure — it reads the car and the session and writes nothing — so
   * the pit sheet, the status line, the briefing and the stop itself are all
   * one function call rather than four re-derivations that drift.
   *
   * @param ignoreDriverRequest asks what the CREW would do, for the line that
   *        says so. It does not, and must not, disturb the driver's own call.
   */
  compoundForStint(car: CarEntry, ignoreDriverRequest = false): CompoundId {
    // A driver who has told the crew what to fit gets what they asked for,
    // including when it is a mistake. The pit screen states the mandatory
    // second-compound position and the weather in plain terms before the choice
    // is made; overriding it here would make the screen a suggestion box.
    if (car.inPitBox && this.pitBox[car.index].fitting) return this.pitBox[car.index].fitting!;
    if (!ignoreDriverRequest && car.pitCompoundRequest) return car.pitCompoundRequest;

    // Weather first: the right tyre for the conditions beats any plan. Solved
    // from the tyre model at this track temperature rather than read off two
    // constants, so the crew fits what the strategist recommended.
    const wetChoice = wetCompoundFor(this.weather.wetness, this.weather.trackTempC);
    if (wetChoice) return wetChoice;

    // No plan outside a race. The fast tyre to qualify on, and more of the same to practise on.
    if (this.config.kind !== 'race') {
      if (this.config.kind === 'practice' && car.nextRunTyre) return car.nextRunTyre;
      return this.config.kind === 'practice' && !isWetCompound(car.compound) ? car.compound : 'soft';
    }

    const planned = car.plan[Math.min(car.pitStops + 1, car.plan.length - 1)];
    let choice: CompoundId = planned ? planned.compound : 'hard';
    // Past the end of the plan nobody has thought about this one yet.
    if (car.pitStops + 1 >= car.plan.length) {
      const left = (this.config.laps || this.track.def.raceLaps) - car.lap;
      choice = tyreFor(left, stintLife(car.team, car.driver, this.track.def, this.config.laps || this.track.def.raceLaps));
    }

    // If this is the last stop and we have only used one dry compound, we must
    // fit a different one or be disqualified at the flag.
    const totalLaps = this.config.laps || this.track.def.raceLaps;
    const lapsRemaining = totalLaps - car.lap;
    const dryUsed = new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather));
    if (this.secondCompoundApplies && dryUsed.size < 2 && lapsRemaining < 30) {
      if (dryUsed.has(choice)) {
        for (const alt of DRY_COMPOUNDS) {
          if (!dryUsed.has(alt)) { choice = alt; break; }
        }
      }
    }
    return choice;
  }

  // =========================================================================
  // Contact
  // =========================================================================

  /**
   * Car-to-car contact.
   *
   * Each car is modelled as three overlapping discs strung along its own
   * centreline, not as one big circle.
   *
   * A single 2.4m-radius circle per car meant contact was reported whenever two
   * centres came within 4.8 metres — more than twice the width of a real car.
   * Cars racing properly side by side, a full car's width apart and never
   * touching, generated a stream of "Contact between..." messages and took
   * damage for it. The circle has to be big enough to cover a 5.6m-long car,
   * so making one circle fit the length inevitably makes it far too fat across.
   *
   * Three discs of half-width radius, spaced along the length, cover the same
   * 5.6m x 2.0m footprint while respecting its shape. Side by side, contact now
   * happens at 2.0m — the real width of two cars touching. Nose to tail it
   * happens at 5.6m. And because the discs rotate with the car, a car turned
   * across another is correctly a different shape to one alongside it.
   *
   * The response is still an impulse rather than a full rigid-body solve:
   * wheel-to-wheel contact in F1 either nudges a car offline or launches it,
   * and an impulse plus a spin torque reproduces both.
   */
  /**
   * Is this wreck something other cars can hit?
   *
   * Only off the racing surface, and the restriction is not cosmetic caution —
   * it is the difference between a race that finishes and one that does not.
   *
   * A retired car used to be excluded from contact entirely, so it was a ghost
   * and cars drove through the wreckage. Making it solid everywhere fixed that
   * and broke something worse: a wreck sitting on the road is an immovable
   * object that the AI cannot see (it is excluded from perception, because
   * treating a permanently stationary car as the car ahead makes the whole
   * field queue behind it at walking pace). Cars arrived at it, stopped dead
   * against it, and stayed there. At Spa the chequered flag stopped coming out
   * at all — the race simply never ended.
   *
   * Off the road there is nothing to block. A wreck in the gravel or against
   * the barriers is exactly where the cameras find it and exactly where it can
   * be solid for free: the only cars that can reach it are cars that have also
   * left the circuit, and them hitting it is correct.
   *
   * A wreck ON the road stays a ghost. That is a compromise, and an honest one:
   * the alternative is a simulation that can deadlock.
   */
  private isSolidWreck(car: CarEntry): boolean {
    // Until the crane has actually taken it away, not until the race has been
    // released. Those are different moments now, and the honest one is the
    // first: a car that is still lying in the gravel is still something another
    // car sliding into the same gravel can hit, and the player can see it there.
    return !car.cleared;
  }

  /** Being driven out of its garage, or taken into it. */
  private onRails(car: CarEntry): boolean {
    return car.run !== null && car.run.path !== null;
  }

  private resolveContacts(): void {
    const cars = this.cars;
    const hit = this.contactHit;

    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      // A car taking no part in this period is not on the circuit to be hit.
      // This is the first test rather than a corollary of `inPitBox`, because
      // the reason it cannot be hit is that it is not in the session — not that
      // it happens to be parked somewhere. See `CarEntry.sittingOut` for the
      // Bahrain Q2 report this closes.
      if (a.sittingOut || a.inGarage || a.inPitBox || (a.retired && !this.isSolidWreck(a))) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.sittingOut || b.inGarage || b.inPitBox || (b.retired && !this.isSolidWreck(b))) continue;
        // Two wrecks lying against each other have nothing left to resolve. Nor
        // does a car on its way in or out of its garage give way: it is on rails.
        const aFixed = a.retired || this.onRails(a), bFixed = b.retired || this.onRails(b);
        if (aFixed && bFixed) continue;
        // A car in the pit lane and a car on the circuit are separated by the
        // pit wall, however close their spline coordinates are. Without this
        // the two collide through the wall wherever the lane runs near the
        // track — which at the pit exit wrote off half the field before anyone
        // had set a lap.
        if (a.inPitLane !== b.inPitLane) continue;
        // Suzuka crosses over itself. Seen from above, a car on the bridge and
        // one underneath it are in the same place; they are not on the same road.
        if (Math.abs(loopDelta(a.s, b.s, this.track.length)) > SAME_ROAD_M) continue;

        // A wreck does not move: pushing it round the circuit with the noses of
        // cars that arrive later would walk it out of the place the accident
        // happened. The running car takes the whole of the blow instead.
        if (!resolveCarContact(a.physics, b.physics, aFixed, bFixed, hit)) continue;
        const { severity, nx, nz } = hit;
        if (severity <= 0) continue;

        this.reportImpact(a.retired ? b : a, severity);

        // Reported before the damage gate, not inside it. The stewards keep
        // their own threshold (`JUDGED_SEVERITY`) and it is a calibrated
        // number, so they have to be able to see the contacts BELOW it to
        // know whether it is still in the right place. Two gates on the same
        // quantity in two files is how one of them goes stale unnoticed.
        this.raceControl.reportContact(a, b, severity, this.time);
        this.onContact?.(a, b, severity);

        if (severity > 0.35) {
          // Work out which face of each car was struck. The contact normal
          // points from a to b, so a is hit on the side facing b and b on the
          // side facing a — projecting that normal into each car's own frame
          // is what makes a side-swipe damage sidepods and a rear-end hit
          // damage wings and gearboxes.
          if (!this.onRails(a)) this.applyContactDamage(a, severity, zoneFor(a.physics.heading, nx, nz));
          if (!this.onRails(b)) this.applyContactDamage(b, severity, zoneFor(b.physics.heading, -nx, -nz));
        }
      }
    }
  }

  /**
   * Queues a hit for the renderer.
   *
   * Deliberately quiet below a threshold: cars rub wheels and brush walls
   * constantly, and a shower of sparks for every one of those is noise that
   * makes the shower for a real accident mean nothing.
   */
  private reportImpact(car: CarEntry, severity: number): void {
    if (severity < 0.08) return;
    this.shedFromImpact(car, severity);
    // Bounded. Twenty cars in a first-corner accident can report a lot of
    // contacts in one frame, and the renderer only needs to know that it was
    // bad, not to draw every individual one.
    if (this.impacts.length >= 24) return;
    this.impacts.push({ carIndex: car.index, severity });
  }

  /**
   * Puts a hard hit's worth of loose carbon on the road.
   *
   * The threshold and the count are both a good deal meaner than they were, and
   * the reason is arithmetic rather than taste. At `severity > 0.45` — a 5.4
   * m/s closing speed, which is a firm nudge — with up to six pieces, the six
   * contact events of an ordinary two-lap stint produced thirty-odd panels of
   * bodywork on the circuit. A real Grand Prix does not leave thirty pieces of
   * visible carbon on the road in two laps; a wheel-to-wheel rub leaves none,
   * and a proper hit leaves an endplate and a couple of fragments.
   *
   * So: nothing until the hit is genuinely hard, and then one to three pieces.
   * `severity` here is the closing speed over 12 m/s, so 0.55 is a 6.6 m/s
   * impact — the point at which an endplate is coming off rather than scuffing.
   */
  private shedFromImpact(car: CarEntry, severity: number): void {
    if (severity < IMPACT_SHED_SEVERITY) return;
    const pieces = Math.min(3, 1 + Math.round((severity - IMPACT_SHED_SEVERITY) * 4));
    this.recordDebris(car, IMPACT_SHARD_SIZE_M, pieces, 0, 0.35);
  }

  /**
   * Notices a whole piece of bodywork leaving the car and puts it on the road.
   *
   * This decision used to be made in the renderer, from the same health numbers,
   * and made there ONLY: the simulation had no idea a wing had come off, so the
   * carbon on the road was invisible to race control and nothing was ever going
   * to be sent to collect it. Reading it here means the ledger, the flag and
   * the shards on screen all follow from one crossing of one threshold.
   */
  private updateShedParts(car: CarEntry): void {
    const h = car.damage.health;
    for (let k = 0; k < BODY_PART_IDS.length; k++) {
      const id = BODY_PART_IDS[k];
      const health = id === 'frontWing'
        ? Math.min(h.frontWingL, h.frontWingR)
        : h[id as 'rearWing' | 'sidepodL' | 'sidepodR'];
      const gone = health <= PART_DETACH_HEALTH;
      if (gone === car.partsShed[k]) {
        // Refitted in the pits: the latch reopens so the same wing can be lost
        // again later in the race.
        if (!gone && health > PART_REPAIR_HEALTH) car.partsShed[k] = false;
        continue;
      }
      if (!gone) {
        if (health > PART_REPAIR_HEALTH) car.partsShed[k] = false;
        continue;
      }
      car.partsShed[k] = true;
      // A wing breaks into more pieces than a sidepod, because it is a thin
      // laminate on two mounts and a sidepod is one large moulding.
      this.recordDebris(
        car, PART_SIZE_M[id], id === 'frontWing' ? 4 : 3, k + 1, PART_MOUNT_HEIGHT_M[id],
      );
    }
  }

  /**
   * Files one pile of bodywork with the marshals.
   *
   * @param size    what the part measures, so the shards are a fraction of the
   *                thing they came off rather than a fixed size
   * @param source  0 for loose carbon off an impact, otherwise the body part's
   *                index plus one, so the renderer can offset the shards to the
   *                point the part was bolted to
   * @param heightM how far above the road it left the car
   */
  private recordDebris(
    car: CarEntry, size: readonly [number, number, number],
    pieces: number, source: number, heightM: number,
  ): void {
    // Where it will COME TO REST, not where it left the car.
    //
    // A wing that comes off at 300 km/h keeps most of that speed for the second
    // or so it is in the air, so it lands the better part of a corner's length
    // further on. The ledger's position is what decides which marshalling post
    // shows the flag and how far somebody has to walk, and both of those are
    // about where the carbon ends up. Filing it at the point of failure put the
    // yellow out at the wrong post at any real speed.
    //
    // The fraction is the one `Wreckage.spawn` carries forward — a piece keeps
    // 55-90% of the car's velocity — times a flight of roughly eight tenths of
    // a second, which is what the ballistic arc there works out to from the
    // launch heights it uses.
    const carryM = Math.min(80, car.physics.speedMs * 0.72 * 0.8);
    const s = wrapDistance(car.s + carryM, this.track.length);
    const offRoadM = Math.abs(car.lateral) - this.track.halfWidthAt(s);
    this.debris.add({
      s,
      lateralM: car.lateral,
      ownerIndex: car.index,
      x: car.physics.position.x,
      y: this.track.elevationAt(car.s) + heightM,
      z: car.physics.position.y,
      vx: car.physics.velocity.x,
      vz: car.physics.velocity.y,
      sizeX: size[0], sizeY: size[1], sizeZ: size[2],
      pieces,
      offRoadM,
      source,
    });
  }

  /**
   * Runs the marshals' operation on every pile of carbon.
   *
   * Same shape as `updateRecoveries`, and deliberately: a piece of bodywork on
   * the racing line is an incident with a flag on it and an operation to end
   * it, not an object with a lifetime. What differs is only the precondition —
   * a car needs the race neutralised before anybody goes near it, and a wing
   * endplate is picked up by hand under the local yellow.
   */
  private updateDebris(dt: number): void {
    const rc = this.raceControl;
    const neutralised = this.config.kind !== 'race' ||
      rc.neutralisation !== 'none' || rc.sessionFlag === 'red';
    this.debris.advance(dt, neutralised);
  }

  /**
   * @param zone     which face of the car took the hit, so the damage lands on
   *                 the components that would actually have been in the way
   * @param writeOff true when this impact has already been judged terminal
   * @param source   `contact` for another car, `solid` for the barrier and the
   *                 static world. Booked so the diagnostic can say which of the
   *                 two actually breaks the field — see `DamageSource`.
   */
  private applyContactDamage(
    car: CarEntry, impact: number, zone: ImpactZone = 'front', writeOff = false,
    source: DamageSource = 'contact',
  ): void {
    // A solid hit has been scaled already, where its write-off was decided.
    const severity = impact * (car.isPlayer && source === 'contact' ? this.playerAids.damage : 1);
    if (!writeOff) this.mishaps.struck(car, severity, zone, source === 'solid');
    const broken = car.damage.applyImpact(zone, severity, writeOff, source, car.isPlayer && source === 'solid' ? WALL_LOSS : undefined);

    // Rebuild the spec from the PRISTINE baseline every time. Deriving it from
    // the current spec instead compounds the multiplier on every hit, and the
    // car quietly decays to no performance while its health numbers still look
    // reasonable.
    car.physics.spec = car.damage.applyTo(car.physics.baseSpec);

    // Report the specific failure rather than a generic "damage", but only when
    // a component actually crosses into a worse band, so a graze stays quiet.
    for (const id of broken) {
      const h = car.damage.health[id];
      if (bandOf(h) === 'ok') continue;
      // Team only, and this is the line the user pointed at: "nobody will ever
      // say this person's suspension broke ... that is a team only
      // conversation". A rival's floor damage is not race control's business
      // and it is certainly not the player's principal's.
      this.raceControl.log(
        car.driver.code + ': ' + COMPONENT_NAMES[id].toLowerCase() + ' damage',
        bandOf(h) === 'critical' ? 'critical' : 'warning', this.time, car.index,
        { feed: 'team', team: { kind: 'damage', part: COMPONENT_NAMES[id], health: h } },
      );
    }

    // `&& !car.finished` for the reason given at the barrier write-off above:
    // a result taken at the Line is not rewritten by the slowing-down lap.
    if (severity > 0.85 && !car.finished && this.rng.chance(0.12)) {
      car.retire('Accident damage', this.time, severity);
      // The same rule as a barrier write-off: the impact that ends a session
      // is the one that takes the bodywork off. Applied here rather than in the
      // call above because whether this contact was terminal is decided by a
      // dice roll, and the destruction has to follow the roll rather than
      // precede it — otherwise every hard racing contact would strip the car.
      car.damage.applyImpact(zone, severity, true, source);
      car.physics.spec = car.damage.applyTo(car.physics.baseSpec);
      this.raceControl.log(
        car.driver.code + ' is out of the race', 'critical', this.time, car.index,
        {
          feed: 'either',
          notice: {
            parties: [car.driver.code], where: '',
            offence: 'CAR RETIRED', status: 'OUT OF THE RACE',
          },
          team: { kind: 'retired', reason: 'terminal damage' },
        },
      );
    }
  }

  /**
   * Runs the marshals' operation on every stopped car.
   *
   * The two flags a retirement carries — `recovered` ("the race no longer needs
   * to be slowed down for this") and `cleared` ("the car has gone") — are
   * written here and nowhere else, and both come from the same operation. That
   * is the whole point: before this they were two independent stopwatches, 22
   * seconds and 150 seconds, and the second one had to be kept equal by hand to
   * a third constant in the renderer for the flag to come down at the moment
   * the wreck stopped being drawn. Now the wreck disappears BECAUSE the
   * recovery finished, and the flag clears on the same step for the same
   * reason.
   *
   * WHEN THE MARSHALS ARE ALLOWED TO WORK. If the operation puts anybody on or
   * beside the racing surface it needs the race neutralised first (Art. 55.3 /
   * B5.13.1 and Art. 56.1a / B5.12 — both are about officials in danger), and
   * the neutralisation in turn only ends when the operation is finished, which
   * is the loop a real VSC runs in. Outside a race there is no safety car to
   * deploy, so the session's own yellow and red flags stand in for it: a
   * practice session is stopped for a recovery, it does not race around one.
   */
  private updateRecoveries(dt: number): void {
    const rc = this.raceControl;
    // In a race, work on the circuit waits for the neutralisation. In practice
    // and qualifying no neutralisation exists — the session is red-flagged
    // instead — so the marshals simply get on with it.
    const permitted = this.config.kind !== 'race' ||
      rc.neutralisation !== 'none' || rc.sessionFlag === 'red';

    for (const car of this.cars) {
      if (!car.retired) continue;
      const op = car.recovery;
      if (op.done) continue;

      // Re-read the site until the marshals are actually there. A car is often
      // still sliding on the step it retires, and planning a crane job from the
      // point of impact rather than the point it came to rest would be planning
      // for the wrong corner.
      const offRoadM = Math.abs(car.lateral) - this.track.halfWidthAt(car.s);
      op.plan(offRoadM, this.track.targetSpeed[this.track.indexAt(car.s)], car.wreckSeverity);

      if (op.advance(dt, permitted)) {
        // The crane takes the wreck and the marshals sweep after it, so this
        // car's bodywork goes off the ledger on the same step the car does.
        this.debris.clearOwner(car.index);
        rc.log(
          car.driver.code + '’s car has been recovered — ' +
          (this.track.cornerNameAt(car.s) || 'track sector ' + (rc.sectorIndexAt(car.s) + 1)) +
          ' is clear',
          'info', this.time, car.index,
          {
            feed: 'either',
            notice: {
              parties: [car.driver.code],
              where: (this.track.cornerNameAt(car.s) ||
                'track sector ' + (rc.sectorIndexAt(car.s) + 1)).toUpperCase(),
              offence: 'CAR RECOVERED', status: 'TRACK CLEAR',
            },
            team: { kind: 'recovered' },
          },
        );
      }
      car.recoveryTimer = op.elapsedS;
      car.recovered = !op.warrantsNeutralisation;
      car.cleared = op.done;
    }
  }

  /**
   * Retires a car that has stopped and is not going to start again.
   *
   * WHAT THIS USED TO BE, and why it was the worst defect in the simulation. The
   * test was `speedMs < 2.5 && Math.abs(lateral) > halfWidth + 2` — the car had
   * to be OFF the road — and this method was the ONLY thing in the engine that
   * ever cleared a stationary car. A car stopped ON the road was therefore never
   * retired, never recovered, and raised no flag naming it. It stood where it
   * stopped for the rest of the race. Measured by `probe:blockage` with one car
   * pinned to the racing line ninety seconds into a race: at Monza the rest of
   * the field completed 14 laps against 42 unblocked and 0 of 16 survivors were
   * still moving four minutes later; at Monaco 10 against 41, and 0 of 20. The
   * method's own comment said a car left in place "stops the race ever
   * finishing" — it was describing the case it did not handle.
   *
   * The regulations do not have two categories here. They have one hazard in two
   * places, and where it is decides how urgent it is:
   *
   *   ON THE RACING SURFACE the car is "wholly or partly blocking the track"
   *   (ISC Appendix H Art. 2.5.5b; 2025 Art. 26.1b / 2026 Art. B1.8.4b). The
   *   field is arriving at it at racing speed, so it is double waved yellows,
   *   the race is neutralised to get somebody to it (Art. 56.1a / B5.12,
   *   Art. 55.3 / B5.13.1) and the driver takes no further part. Race control
   *   does not leave it there and neither does this: `STOPPED_ON_TRACK_RETIRE_S`.
   *
   *   IN THE RUN-OFF it is out of the way and the only question is whether it is
   *   a push or a lift: `BEACHED_RETIRE_S`, unchanged at nine seconds.
   *
   * Both end in the same call. `RecoveryOperation` then reads the site and works
   * out what the marshals actually have to do — and for a car on the road that is
   * an operation inside the working clearance, so it neutralises the race until
   * it is finished. Nothing about the recovery is declared here; that is
   * `Recovery.ts`'s job and it does it from where the car is.
   */
  /** Moves the field to the player's pace, or null where that is switched off. */
  paceMatch: PaceMatch | null = null;
  setMatchPace(on: boolean, level: AIDifficultyId): void { this.paceMatch = on ? new PaceMatch(level) : null; }

  /** Seconds the player has been asking a stationary car to go. */
  private playerStuckS = 0;
  private playerStuckSaid = false;
  private readonly playerStuckAt = new Vec2();
  /** Seconds the marshals have been at it, or -1 when nobody has called them. */
  private rescueS = -1;

  /**
   * Throttle on, car not going anywhere: nose in a barrier, or beached. The team
   * says what can be done about it, once, and the car stays where it is: a driver
   * backs out by themselves or asks for the marshals. It used to be lifted back
   * onto the racing line, rolling, after two seconds, which no race has.
   *
   * Not for a car held up by another car. A queue at a hairpin is a queue.
   */
  private watchForStuckPlayer(car: CarEntry, dt: number): void {
    // Backing out of it is what helps, so a car in reverse is not a stuck one.
    const trying = this.playerControls.throttle > 0.3 && this.playerControls.brake < 0.3 && !this.playerControls.reverse;
    // Ground covered, not speed: a car grinding along a wall creeps at two or
    // three metres a second for as long as the throttle is down.
    const at = car.physics.position;
    const moved = Math.hypot(at.x - this.playerStuckAt.x, at.y - this.playerStuckAt.y);
    if (this.rescueS >= 0) {
      if (car.inPitLane || car.failing !== null || (moved > PLAYER_STUCK_M && car.physics.speedMs > 6)) {
        // Got away without help.
        this.rescueS = -1;
      } else {
        this.runRescue(car, dt);
        return;
      }
    }
    const held = car.perception.hazard;
    // A wreck is not a queue, and nor is a car that has been stood there for a while.
    const ahead = held !== null ? this.cars[held.index] : null;
    const queued = held !== null && ahead !== null && !ahead.retired && ahead.stuckTimer < 3
      && held.gapM < QUEUE_AHEAD_M && held.speedMs < 12;
    if (!trying || queued || car.inPitLane || car.failing !== null || moved > PLAYER_STUCK_M) {
      this.playerStuckAt.set(at.x, at.y);
      this.playerStuckS = 0;
      if (car.physics.speedMs > 12) this.playerStuckSaid = false;
      return;
    }
    this.playerStuckS += dt;
    // One that is already pulling away needs nobody.
    if (this.playerStuckS > PLAYER_RESCUE_S && car.physics.speedMs < PLAYER_AWAY_MS && !this.playerStuckSaid) {
      this.playerStuckSaid = true;
      this.raceControl.log(car.driver.code + ' is stuck', 'warning', this.time, car.index,
        { feed: 'team', team: { kind: 'rescue', state: this.helpEndsRace ? 'alone' : 'stuck', lapLost: false } });
    }
  }

  /**
   * A car that carries on after being pushed by anybody is out of a Formula 1 race.
   * So it is here for whoever drives with no help. With the aids on it costs time only.
   */
  private get helpEndsRace(): boolean {
    return this.config.kind === 'race' && this.playerAids.damage >= 1;
  }

  /** The marshals at work: they need a few seconds, and then a gap. */
  private runRescue(car: CarEntry, dt: number): void {
    this.rescueS += dt;
    car.physics.stop();
    car.stuckTimer = 0;
    // They have it. It is not stranded while they wait for a gap.
    car.strandedTotalS = 0;
    if (this.rescueS < RESCUE_WORK_S) return;
    const s = this.rescueSpot(car);
    if (s < 0 && this.rescueS < RESCUE_WAIT_MAX_S) return;
    if (this.helpEndsRace) {
      this.rescueS = -1;
      this.retireWhereItStands(car, 'Outside help');
      this.raceControl.log(car.driver.code + ' is out — pushed by the marshals', 'critical', this.time, car.index, { feed: 'either' });
      return;
    }
    this.finishRescue(car, s < 0 ? car.s : s);
  }

  /** The first clear piece of road at or just behind the car, or -1. */
  private rescueSpot(car: CarEntry): number {
    const len = this.track.length;
    for (let back = 0; back < 60; back += 6) {
      const at = ((car.s - back) % len + len) % len;
      const clear = this.cars.every((o) => {
        if (o === car || o.cleared || o.sittingOut || o.inPitLane) return true;
        const gap = loopDelta(at, o.s, len);
        // Behind matters more than ahead: they arrive at racing speed.
        return gap > 14 || gap < -Math.max(20, o.physics.speedMs * RESCUE_GAP_S);
      });
      if (clear) return at;
    }
    return -1;
  }

  /**
   * Calls the marshals to the player's car. They take a few seconds and wait for
   * a gap, whatever is broken stays broken, and a timed lap is lost. False when
   * there is nothing to rescue: before the start, in the pits, out of the race.
   */
  rescuePlayer(): boolean {
    const car = this.playerCar;
    if (!car || !this.started || car.retired || car.finished || car.inPitLane) return false;
    if (car.failing !== null || this.rescueS >= 0) return false;
    if (car.physics.speedMs > 25) return false;
    this.rescueS = 0;
    this.playerStuckAt.set(car.physics.position.x, car.physics.position.y);
    this.raceControl.log(car.driver.code + ' is stuck — waiting for a gap', 'warning', this.time,
      car.index, { feed: 'team', team: { kind: 'rescue', state: 'waiting', lapLost: false } });
    return true;
  }

  private finishRescue(car: CarEntry, s: number): void {
    const track = this.track;
    const back = Math.max(loopDelta(s, car.s, track.length), 0);
    // At the edge it went off, standing still, facing the right way. The rest is the driver's.
    const side = car.lateral >= 0 ? 1 : -1;
    car.placeOnTrack(track, s, side * (track.halfWidthAt(s) - RESCUE_EDGE_M), 0);
    car.totalDistance -= back;
    car.stuckTimer = 0;
    car.stuckAnchorSet = false;
    car.strandedTotalS = 0;
    this.playerStuckS = 0;
    this.rescueS = -1;
    // Outside help ends a timed lap.
    const lapLost = this.config.kind !== 'race' && !car.onOutLap;
    if (lapLost) car.currentLapInvalidated = true;
    this.raceControl.log(car.driver.code + ' is back on the road', 'info', this.time, car.index,
      { feed: 'team', team: { kind: 'rescue', state: 'back', lapLost } });
  }

  /** The side of the road a dying car should pull off on: away from the pits. */
  private vergeSideFor(car: CarEntry): number {
    if (this.pitGeom.covers(car.s)) return -this.pitGeom.sign;
    return car.lateral >= 0 ? 1 : -1;
  }

  /** How far left of the centreline a car stopping for good should end up. */
  private vergeLateral(car: CarEntry): number {
    const i = this.track.indexAt(car.s);
    const side = car.failingSide;
    const wall = (side > 0 ? this.world.barrierOffsets.left : this.world.barrierOffsets.right)[i];
    const half = this.track.width[i] * 0.5;
    // Along the edge of the road until it is slow enough for the grass.
    if (car.physics.speedMs > VERGE_SPEED_MS) return side * (half - 1.3);
    const out = Math.min(VERGE_STOP_M, wall > 0 ? wall - VERGE_WALL_M : VERGE_STOP_M);
    return side * (half + Math.max(out, 0));
  }

  /**
   * A car with no power left, still rolling.
   *
   * It coasts for as long as it has the speed to reach somewhere sensible, then
   * brakes. It is out the moment it stops.
   */
  private applyFailure(car: CarEntry, dt: number): void {
    if (car.finished) { car.failing = null; return; }
    const c = car.appliedControls;
    c.throttle = 0;
    c.drsRequested = false;
    car.failingS += dt;
    const v = car.physics.speedMs;
    const off = Math.abs(car.lateral) > this.track.halfWidthAt(car.s) - 1;
    if (!car.isPlayer && (off || v < 14)) c.brake = Math.max(c.brake, 0.25);
    if (car.failingS > FAILURE_ROLL_S) c.brake = Math.max(c.brake, 0.35);
    if (v > 1.5) return;
    this.retireWhereItStands(car, car.failing ?? 'Mechanical');
  }

  private retireWhereItStands(car: CarEntry, reason: string): void {
    car.retire(reason, this.time);
    car.physics.stop();
    car.appliedControls.throttle = 0;
    car.appliedControls.brake = 0;
    if (car.inPitLane) {
      // Its own crew is there. It is pushed into the garage, not craned out.
      car.recovery.done = true;
      car.recovered = true;
      car.cleared = true;
    }
  }

  /**
   * A car that is out but still sliding goes on sliding until it stops. It used
   * to freeze on the step it retired, at whatever speed it was doing.
   */
  private settleWreck(car: CarEntry, dt: number): void {
    car.holdPose();
    const p = car.physics;
    if (car.cleared || p.speedMs < 0.5) {
      if (p.speedMs > 0) p.stop();
      return;
    }
    const c = car.appliedControls;
    c.throttle = 0;
    c.brake = 0.8;
    c.steer = 0;
    c.reverse = false;
    c.speedLimitMs = 0;
    car.prevX = p.position.x;
    car.prevZ = p.position.y;
    car.prevHeading = p.heading;
    this.updateSurface(car);
    this.applyLocalSurface(car);
    p.step(dt, c, this.environment);
    car.updateProjection(this.track);
    this.enforceBarriers(car, dt);
    this.collideWithObstacles(car, dt);
  }

  private checkStranded(car: CarEntry, dt: number): void {
    if (car.isPlayer && !car.pulledAway && this.started && car.appliedControls.throttle > 0.05) {
      car.pulledAway = true;
      // The minute spent looking at the lights was not a minute spent stuck.
      car.stuckTimer = 0;
      car.stuckAnchorSet = false;
      car.strandedTotalS = 0;
    }
    // A car that has taken the chequered flag is not retired for stopping. It
    // has finished; where it comes to rest on the slowing-down lap is between
    // the driver and the marshals, and `retire` after the flag would rewrite a
    // result that has already been earned.
    const offRoadNow =
      Math.abs(car.lateral) > this.track.halfWidthAt(car.s) + STRANDED_OFFROAD_M;
    if (car.physics.speedMs >= STRANDED_SPEED_MS || car.inPitLane || car.finished) {
      car.stuckTimer = 0;
      car.stuckAnchorSet = false;
      // The episode ends only when the car is RACING again, not merely when it
      // is rolling: a car doing 4 m/s in the gravel is still in the incident.
      if (!offRoadNow || car.inPitLane || car.finished) car.strandedTotalS = 0;
      return;
    }
    // One timer for one condition — this car is not moving — with only the
    // deadline depending on where it stopped. Running it everywhere rather than
    // only in the gravel is also what lets race control read it
    // (`updateIncidentFlags`) to get the boards out, which has to happen long
    // before anybody is retired.
    if (!car.stuckAnchorSet) {
      car.stuckAnchorX = car.physics.position.x;
      car.stuckAnchorZ = car.physics.position.y;
      car.stuckAnchorSet = true;
    }
    car.stuckTimer += dt;
    car.strandedTotalS += dt;

    if (car.waitingOnGrid && !(offRoadNow && car.pulledAway)) return;
    const offRoad = offRoadNow;

    // A CAR THAT IS GOING SOMEWHERE HAS NOT STOPPED — issue #26, the third link.
    //
    // `stuckTimer` accumulates on every step under `STRANDED_SPEED_MS`, which
    // is 2.5 m/s, and nothing asked whether the car was making progress. So a
    // driver picking his way out of a gravel trap at 1.5 m/s — under power,
    // pointing at the circuit, covering thirteen metres over the nine seconds —
    // ran the timer out and was retired as "beached". Measured on merged `main`
    // at this issue's own configuration: of nineteen `Beached in the gravel`
    // retirements in two races, THIRTEEN were still doing between 0.7 and
    // 1.9 m/s on the step they were retired, and only three were within a
    // whisker of a standstill. Nine of them had a component under 0.40 and none
    // had been touched by another car in the previous ten seconds, so this is
    // the last link of the damage cascade: contact breaks the car, a broken car
    // leaves the road at three times the rate, and then a car that was crawling
    // back onto it was written off for being slow.
    //
    // The regulation concept is a car that has STOPPED and cannot resume (ISC
    // Appendix H Art. 2.5.5b; 2026 Art. B1.8.4b), and progress is the direct
    // test of it. The distance is the car's own length — `CONTACT_GAP_M` is the
    // nose-to-tail separation at which two of these cars touch, so a car that
    // has moved that far has moved clear of where it stopped by its own size.
    // Derived from the body the simulation already models, not chosen.
    //
    // OFF THE ROAD ONLY, and deliberately. On the racing surface the hazard is
    // not "this driver's race is over", it is that the field is arriving at
    // something at racing speed, and a car crawling along the racing line is
    // still that. `STOPPED_ON_TRACK_RETIRE_S` keeps its exact previous meaning
    // and `probe:blockage` keeps its exact previous ground; nothing here makes
    // the on-track rule weaker. Every one of the nineteen measured retirements
    // this is about was off the road.
    if (offRoad) {
      const movedM = Math.hypot(
        car.physics.position.x - car.stuckAnchorX,
        car.physics.position.y - car.stuckAnchorZ,
      );
      if (movedM > CONTACT_GAP_M) {
        car.stuckTimer = 0;
        car.stuckAnchorSet = false;
        return;
      }
    }

    // The backstop, and it is what keeps the progress test from being a licence
    // to shuffle around the run-off for the rest of the afternoon.
    // `BEACHED_ABANDON_S` derives it; see the note there, including what the
    // first version of it got wrong and how `validate:race` caught that.
    //
    // OFF THE ROAD ONLY, for the same reason the progress test is. A backstop
    // exists to bound the rule it sits under, and on the racing surface there
    // is no new rule to bound: `STOPPED_ON_TRACK_RETIRE_S` still fires on
    // twelve consecutive seconds exactly as it always did. Applying it there
    // too would add a retirement path nothing has measured — a car could
    // accumulate the abandon time in sub-2.5 m/s crawling ON the road across a
    // whole race without ever once having stopped for twelve seconds, and be
    // retired for it. `Stopped on track` is the cause this issue has already
    // been closed wrongly on once (#10), and it is not being reintroduced
    // through the side door.
    const patience = car.isPlayer ? PLAYER_GIVE_UP_S : 0;
    if (car.stuckTimer <= Math.max(patience, offRoad ? BEACHED_RETIRE_S : STOPPED_ON_TRACK_RETIRE_S) &&
        (!offRoad || car.strandedTotalS <= Math.max(patience * 2, BEACHED_ABANDON_S))) return;

    // AN EMPTY TANK IS NOT "STOPPED ON TRACK", AND CALLING IT THAT COST THE
    // PROJECT AN ISSUE. `Stopped on track` is a driver's car that has come to
    // rest for a reason nobody can name; running dry is a car that has run out
    // of a consumable, which is a mechanical retirement and is classified as
    // one by `probe:attrition`'s own rule. It matters because issue #26 read
    // ten and a half `Stopped on track` retirements a race as evidence of a
    // path-tracking failure, then as evidence of a neutralised-limiter stall,
    // and every one of them was this. A retirement the simulation cannot name
    // is a retirement somebody will mis-attribute. See `physics/FuelPlan.ts`.
    if (car.physics.fuelRemaining <= 0.02) {
      car.retire('Out of fuel', this.time);
      this.raceControl.log(
        car.driver.code + ' is out — out of fuel', 'critical', this.time, car.index,
        { feed: 'either' },
      );
      return;
    }

    // Intact, but the site decides the method and `Recovery` reads the site. In
    // particular this does not claim the car has been recovered on the step it
    // stopped, which is what used to make the yellow vanish while a tractor
    // would still have been on its way.
    car.retire(offRoad ? 'Beached in the gravel' : 'Stopped on track', this.time);
    this.raceControl.log(
      car.driver.code + (offRoad ? ' is out — stranded off track' : ' is out — stopped on track'),
      'critical', this.time, car.index,
      {
        feed: 'either',
        notice: {
          parties: [car.driver.code],
          where: (this.track.cornerNameAt(car.s) || '').toUpperCase(),
          offence: offRoad ? 'CAR STOPPED OFF TRACK' : 'CAR STOPPED ON TRACK',
          status: 'RECOVERY IN PROGRESS',
        },
        team: { kind: 'stranded', onTrack: !offRoad },
      },
    );
  }

  // =========================================================================
  // Reliability
  // =========================================================================

  /**
   * The chance that this car's machinery lets go, this step.
   *
   * `TeamPerformance.failureRate` is documented as a probability PER RACE
   * DISTANCE — 0.03 for the best-prepared car on the grid to 0.085 for the
   * worst — and the job here is to spread it over the running. It used to be
   * spread over TIME:
   *
   *     raceSeconds = laps * referenceLapTime
   *     perSecond   = failureRate / raceSeconds
   *
   * and both halves of that were wrong in the same direction, which is why the
   * field was losing two cars a race to mechanicals when a Grand Prix loses
   * about one.
   *
   * TIME IS THE WRONG DENOMINATOR. `referenceLapTime` is the theoretical lap
   * from the solved speed profile — a perfect lap, in a Formula 1 car, with no
   * traffic and no fuel. Nothing ever laps that quickly, so a race always ran
   * longer than the `raceSeconds` its hazard had been normalised against and
   * always produced more failures than `failureRate` promised. A junior car is
   * a fifth slower than the reference and was therefore a fifth more likely to
   * break, having done exactly the same mileage; and a race neutralised twice
   * spent a quarter of an hour at safety-car pace manufacturing failures out of
   * wall-clock, which is the opposite of how a gearbox wears. Distance is the
   * denominator the quantity actually has.
   *
   * AND THE DISTANCE IS THE GRAND PRIX'S, not this session's. `config.laps`
   * meant a 14-lap quarter-distance race carried a full Grand Prix's worth of
   * reliability risk, packed into a quarter of the running — which is precisely
   * the "way too many accidents" the short-race player was looking at, arriving
   * four times as often per race as the sport's own figure. Choose 25% distance
   * and you take 25% of the risk, which is both what a player means by a
   * quarter-distance race and what the number in the roster claims.
   */
  private checkReliability(car: CarEntry, dt: number): void {
    if (this.config.kind !== 'race' || this.config.noBreakdowns) return;
    // A car that has taken the chequered flag has finished the race and is
    // classified on it. What the power unit does on the slowing-down lap is a
    // problem for the mechanics, not a DNF — the result was earned at the Line
    // (Art. 57.1 / B5.14.1) and nothing after it rewrites one. `checkStranded`
    // had carried this rule since #10 and the other three retirement sites had
    // not; see `probe:finish` §4c. Issue #44.
    if (car.finished || car.failing !== null || car.inPitLane) return;
    const gpMetres = this.track.def.raceLaps * this.track.length;
    const perMetre = car.team.performance.failureRate / Math.max(gpMetres, 1);
    // Mileage covered this step. A car stationary in its box is not wearing
    // anything out, and one circulating behind a safety car is wearing it out
    // at the rate it is actually travelling.
    const metres = car.physics.speedMs * dt;
    const hot = Math.max(0, car.engineC - ENGINE_HARM_C);
    if (this.rng.next() < perMetre * metres * (1 + hot * 1.5)) {
      const causes = ['Power unit failure', 'Gearbox failure', 'Hydraulics', 'Overheating', 'Loss of drive'];
      const drawn = this.rng.pick(causes);
      const cause = hot > 0 ? 'Overheating' : drawn;
      // The power goes; the car does not stop dead. It rolls, pulls off the
      // line and retires where it comes to rest. See `applyFailure`.
      car.failing = cause;
      car.failingS = 0;
      car.failingSide = this.vergeSideFor(car);
      this.raceControl.log(
        car.driver.code + ' — ' + cause, 'critical', this.time, car.index,
        {
          feed: 'either',
          notice: {
            parties: [car.driver.code], where: '',
            offence: 'CAR RETIRED', status: cause.toUpperCase(),
          },
          team: { kind: 'failure', cause },
        },
      );
    }
  }

  // =========================================================================
  // Session lifecycle
  // =========================================================================

  private checkSessionEnd(): void {
    const cfg = this.config;

    if (cfg.kind === 'race') {
      // Everyone still running has either finished or retired.
      let anyRunning = false;
      for (const car of this.cars) {
        if (!car.retired && !car.finished) anyRunning = true;
      }
      // STAMP THE FLAG BEFORE TESTING THE WINDOW, not after.
      //
      // These two blocks used to be the other way round, and the order was the
      // whole bug. `raceFinishedAt` starts at 0, so on the step the leader
      // crossed the line the window test read `time > 0 + 180` — true for any
      // race longer than three minutes — and `finishSession()` fired
      // immediately, stamping `finished` and the winner's `finishTime` on every
      // car still circulating.
      //
      // Measured on a 5-lap race before the fix: 1 of 19 classified finishers
      // had actually completed the distance, all 19 carried the winner's time
      // to the microsecond, the finish-time spread was 0.000s, and the race
      // ended 0.00s after the leader crossed. The 180-second backmarker window
      // this line exists to provide had never once elapsed.
      //
      // It also quietly truncated the final lap of every car except the leader
      // in every probe that drives a race, which depressed penalty counts and
      // inflated lap-time spread across the whole suite. See `probe:finish`.
      if (this.raceControl.raceFinished && this.raceFinishedAt === 0) {
        this.raceFinishedAt = this.time;
      }
      // Give backmarkers a window to complete their final lap after the leader.
      if (!anyRunning || (this.raceControl.raceFinished && this.time > this.raceFinishedAt + 180)) {
        this.finishSession();
      }
      return;
    }

    if (cfg.durationS <= 0 || this.time < cfg.durationS) return;
    // The clock is out. Nobody else leaves the pits, and every timed lap that
    // had been started by now is allowed to finish.
    if (!this.clockOut) {
      this.clockOut = true;
      this.raceControl.pitExitClosed = true;
      for (const car of this.cars) car.onFinalLap = this.onTimedLap(car);
      const player = this.playerCar;
      if (player?.onFinalLap) {
        this.raceControl.log(player.driver.code + ' — final lap', 'info', this.time, player.index,
          { feed: 'team', team: { kind: 'final-lap' } });
      }
    }
    let waiting = false;
    for (const car of this.cars) {
      if (car.onFinalLap && (car.retired || car.inPitLane || car.failing !== null)) car.onFinalLap = false;
      if (car.onFinalLap) waiting = true;
    }
    const lap = this.track.def.referencePoleTimeS;
    if (!waiting || this.time > cfg.durationS + lap * FINAL_LAP_MAX) this.finishSession();
  }

  /** True once the clock has run out and only laps in progress are being finished. */
  clockOut = false;

  /** On a lap that will be timed, and going somewhere. */
  private onTimedLap(car: CarEntry): boolean {
    return !car.sittingOut && !car.retired && !car.finished && !car.inPitLane
      && car.releaseTimer <= 0 && !car.onOutLap && !car.onInLap && car.lap > 0 && !car.currentLapInvalidated
      && (car.physics.speedMs > 8 || car.isPlayer);
  }

  private raceFinishedAt = 0;

  private finishSession(): void {
    if (this.over || this.holdOpen) return;
    this.over = true;
    for (const car of this.cars) {
      if (!car.finished && !car.retired) {
        car.finished = true;
        car.finishTime = this.time;
      }
    }
    if (this.config.kind === 'race') {
      // Order matters: the unserved penalties are converted to elapsed time
      // BEFORE the field is re-sorted, because that conversion is exactly what
      // decides who finished where. A driver carrying five seconds only loses a
      // place if somebody is within five seconds of them, and that comparison
      // happens in `updateStandings` through `classifiedTime`.
      this.raceControl.convertUnservedPenalties(this.cars, this.time);
      if (this.secondCompoundApplies) {
        this.raceControl.checkMandatoryCompounds(this.cars, this.weather.hasRained, this.time);
      }
    }
    this.updateStandings();
  }

  /** Forces the session to end, for a UI skip. */
  endNow(): void {
    this.finishSession();
  }

  // =========================================================================
  // Accessors for the render and UI layers
  // =========================================================================

  get playerCar(): CarEntry | null {
    const i = this.config.playerIndex;
    return i >= 0 && i < this.cars.length ? this.cars[i] : null;
  }

  /** Fastest lap of the session and who set it. */
  fastestLap(): { car: CarEntry; time: number } | null {
    let best: CarEntry | null = null;
    for (const car of this.cars) {
      if (car.bestLapTime <= 0) continue;
      if (!best || car.bestLapTime < best.bestLapTime) best = car;
    }
    return best ? { car: best, time: best.bestLapTime } : null;
  }

  /** Session progress 0..1, for the UI. */
  get progress(): number {
    const cfg = this.config;
    if (cfg.kind === 'race') {
      const laps = cfg.laps || this.track.def.raceLaps;
      return clamp01(this.leaderLap() / laps);
    }
    return cfg.durationS > 0 ? clamp01(this.time / cfg.durationS) : 0;
  }

  /** Remaining time or laps, formatted by the caller. */
  get lapsRemaining(): number {
    const laps = this.config.laps || this.track.def.raceLaps;
    return Math.max(0, laps - this.leaderLap());
  }

  get speedKphOfPlayer(): number {
    const p = this.playerCar;
    return p ? p.physics.speedMs * MS_TO_KPH : 0;
  }
}

/** Copies controls without allocating. */
function copyControls(from: VehicleControls, to: VehicleControls): void {
  to.throttle = from.throttle;
  to.brake = from.brake;
  to.steer = from.steer;
  to.drsRequested = from.drsRequested;
  to.wingsByHand = from.wingsByHand;
  to.ersMode = from.ersMode;
  to.gearRequest = from.gearRequest;
  to.pitLimiter = from.pitLimiter;
  to.speedLimitMs = from.speedLimitMs;
  to.reverse = from.reverse;
}

/**
 * Which face of a car a world-space contact normal strikes.
 *
 * The normal points away from the car, into whatever hit it. Rotating it into
 * the car's own frame gives longitudinal and lateral components; whichever
 * dominates names the face. Without this every impact would land on the front
 * wing, and a car tapped from behind would lose its front wing rather than its
 * rear one.
 */
/** Is any tyre losing its air? */
export const punctured = (car: CarEntry): boolean => car.tyreLeak.some((l) => l > 0);

function zoneFor(heading: number, nx: number, nz: number): ImpactZone {
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  // Forward is (sin, cos); right is (cos, -sin), matching the vehicle model.
  const along = nx * sinH + nz * cosH;
  const lateral = nx * cosH - nz * sinH;
  if (Math.abs(along) >= Math.abs(lateral)) return along > 0 ? 'front' : 'rear';
  return lateral > 0 ? 'right' : 'left';
}
