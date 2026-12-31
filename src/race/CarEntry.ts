import { wrapDistance } from '../core/MathUtils';
import { VehiclePhysics, type VehicleControls } from '../physics/VehiclePhysics';
import { applySetup, baselineSetupFor, specForTeam, type CarSetup } from '../physics/VehicleSpec';
import {
  AIVehicleController, createPerception,
  type AIPerception, type AIDifficultyId,
} from '../ai/AIVehicleController';
import { createProjection, type TrackProjection } from '../track/TrackSpline';
import type { TrackSpline } from '../track/TrackSpline';
import type { Driver, Team } from '../data/teams';
import type { CompoundId } from '../data/tires';
import { NeutralisedAssistState } from '../physics/NeutralisedLimiter';
import { CarDamage } from './DamageModel';
import { RecoveryOperation } from './Recovery';
import { SERVE_WITHIN_LAPS, type Penalty } from './RaceControlManager';
import type { CarRun } from './SessionRuns';

/**
 * One car in the session: its driver, its physics, its timing, and its state.
 *
 * This is deliberately a mutable long-lived object. A race allocates twenty of
 * them once and then never allocates again — the arrays it owns (sector times,
 * used compounds, penalties) are the only things that grow, and they grow a
 * handful of entries per race rather than per frame.
 */

export type StintPlan = {
  compound: CompoundId;
  /** Lap on which to pit and switch to the next compound. */
  pitOnLap: number;
};

export class CarEntry {
  /** Index into the race engine's car array. Stable for the session. */
  readonly index: number;
  readonly driver: Driver;
  readonly team: Team;
  readonly physics: VehiclePhysics;
  /** Null for the player's car. */
  readonly ai: AIVehicleController | null;
  /** True for the car the player controls. */
  readonly isPlayer: boolean;

  setup: CarSetup;

  // --- What has gone wrong: see `Mishaps` -------------------------------------
  /** Share of its air each tyre loses a second. Wheel order as `WHEEL_FL`. */
  readonly tyreLeak = [0, 0, 0, 0];
  /** Coolant, degrees. */
  engineC = 100;
  readonly mishapSaid = new Set<string>();

  // --- Track-space position ------------------------------------------------
  readonly projection: TrackProjection = createProjection();
  /** Distance along the current lap, metres. */
  s = 0;
  /** Lateral offset from the centreline, +left, metres. */
  lateral = 0;
  /** Total distance covered this session, metres. Drives race position. */
  totalDistance = 0;
  private lastS = 0;
  /**
   * `totalDistance` at the last crossing of the Line that was accepted as a lap.
   *
   * Negative infinity until the first crossing, so the first one always counts —
   * a car starts on the grid a few metres behind the Line and has covered almost
   * nothing when it first passes it.
   *
   * See `updateProjection` for why this exists.
   */
  private distanceAtLastCrossing = -Infinity;

  /**
   * Where the car was at the top of this physics step, in world space.
   *
   * Written by the race engine immediately before `physics.step`, so together
   * with the position afterwards it describes the segment the car actually
   * travelled this step. Collision against the static world is a SWEPT test
   * over that segment: at 72 m/s a 120Hz step is 0.6m, which is wider than a
   * barrier is thick, so a test that only looks at where the car ended up can
   * find it clear on both sides of a wall it went straight through.
   */
  prevX = 0;
  prevZ = 0;
  /** Heading at the top of the step, so the swept footprint rotates with it. */
  prevHeading = 0;
  /**
   * Track-space pose at the top of the step, for the render interpolation.
   *
   * `prevX`/`prevZ`/`prevHeading` are the car in PLAN and are all the swept
   * collision test needs. Nothing in the scene takes its HEIGHT from them:
   * the road is a swept ribbon, so how high the asphalt is under a car is a
   * question about where it is along the lap and across the road, and it is
   * answered from `s` and `lateral` (`bankedCarGroundY`). Interpolating the
   * plan and stepping the height draws a world that glides horizontally and
   * climbs a staircase vertically — issue #54. Written in the same place and
   * on the same step as the three above so the five cannot disagree about
   * which instant they describe.
   */
  prevS = 0;
  prevLateral = 0;

  // --- Render pose ---------------------------------------------------------
  /**
   * Where the car is DRAWN, as opposed to where the solver last put it.
   *
   * The physics is a fixed 120Hz staircase and the display is not, so the two
   * do not line up: at 50fps a frame is worth 2.4 steps, which the accumulator
   * delivers as 2, 2, 3, 2, 3... At 80 m/s a step is 0.67m, so a car drawn at
   * the last completed step's position advances 1.33m on one frame and 2.00m on
   * the next — a 50% swing in apparent speed, every frame, forever. That is the
   * "one frame and then the next frame that car moves to another position"
   * report, and it is why it was every car EXCEPT the player's: the camera
   * rides the player, so the player's car is the one thing the error cancels
   * against. See `Renderer.updateRenderPoses` and `probe:framerate`.
   *
   * These are written twice. The race engine sets them to the solver's state at
   * the end of every step, so that anything running without a renderer — every
   * probe that drives `CameraDirector` directly — sees the physics pose and
   * behaves exactly as it did before. The renderer then overwrites them once
   * per frame with the interpolated pose, before anything reads them.
   *
   * FIVE NUMBERS, NOT THREE. `renderS` and `renderLateral` are the vertical
   * half of the same pose: every height in the scene — the car's own wheels,
   * the camera's eye, the tyre smoke, the shadow frustum — is
   * `bankedCarGroundY(track, s, lateral)`, so leaving those two stepped left
   * the world bobbing while the cars glided. Issue #54; `Renderer.syncCars`
   * and `CameraDirector.update` read all five and must read the same five.
   */
  renderX = 0;
  renderZ = 0;
  renderHeading = 0;
  /** Distance along the lap the car is DRAWN at, metres. In [0, length). */
  renderS = 0;
  /** Lateral offset the car is DRAWN at, +left, metres. */
  renderLateral = 0;

  // --- Timing --------------------------------------------------------------
  /** Completed laps. */
  lap = 0;
  /** Session time at which the current lap began. */
  lapStartTime = 0;
  lastLapTime = 0;
  bestLapTime = 0;
  /** Sector times for the lap in progress. */
  readonly currentSectors: number[] = [0, 0, 0];
  readonly bestSectors: number[] = [0, 0, 0];
  readonly lastSectors: number[] = [0, 0, 0];
  private sectorStartTime = 0;
  /**
   * Sector being driven, 0..2.
   *
   * Readable so the HUD can show the sector in progress live rather than
   * leaving the board blank until the sector is completed — which would make it
   * useful only three times a lap.
   */
  currentSectorIndex = 0;
  /** True when the lap in progress has been invalidated (track limits). */
  currentLapInvalidated = false;

  /** Every completed lap time, for the career's statistics and the UI. */
  readonly lapHistory: number[] = [];

  // --- Standings -----------------------------------------------------------
  /** 1-based classified position. */
  position = 1;
  /** Seconds behind the leader. */
  gapToLeader = 0;
  /** Seconds behind the car directly ahead. */
  interval = 0;
  /**
   * Whole laps behind the leader.
   *
   * A timing tower's single most important job for a car at the back is to say
   * that it is a lap down, and this is what lets it. Without it a car one lap
   * behind is displayed as though it were three seconds behind the car ahead,
   * which is not merely imprecise — it is the opposite of the truth, and it
   * makes the whole lower half of the tower read as a close battle that is not
   * happening.
   */
  lapsDown = 0;

  // --- Tyres and strategy --------------------------------------------------
  compound: CompoundId = 'medium';
  readonly usedCompounds: CompoundId[] = [];
  /** Planned stints for the race. The AI strategist may revise this. */
  plan: StintPlan[] = [];
  pitStops = 0;
  /** Lap the strategist wants this car to pit on. */
  targetPitLap = -1;

  // --- Pit lane state ------------------------------------------------------
  inPitLane = false;
  /** True while stationary in the box. */
  inPitBox = false;
  /** Remaining stationary time, seconds. */
  pitBoxTimer = 0;
  pitSpeedingFlagged = false;
  /** Already punished for the line on this way out of the pits. */
  pitExitLineCrossed = false;
  /** Lap on which the car most recently entered the pit lane. */
  lastPitLap = -1;
  /** The story's doing: its driver does not believe in the rain until this lap. */
  slicksUntilLap = 0;
  /**
   * This car's own pit box: its slot in the row, and where that slot sits.
   *
   * A pit lane has one box per car and a driver stops in THEIRS. The simulation
   * used to service every car at the single `pitLane.boxS` from the track data,
   * which is one point on the lap for twenty cars — so nobody had a box of their
   * own to aim at, the player had nowhere marked to stop, and the paint the
   * circuit builder lays down (which does use one box per slot) described a pit
   * lane the simulation was not running.
   *
   * Assigned by the race engine from `PitGeometry.boxS(slot)`, which is the same
   * function the mesh builder and the paddock use, so the box the car stops in
   * is the box painted on the road with this team's garage behind it.
   */
  pitSlot = 0;
  /** Distance along the lap of this car's own box. */
  pitBoxS = 0;
  /**
   * True when this car has been called in, independently of who decided it.
   *
   * The player's pit request and the AI strategist's decision have to live in
   * the same field, because the pit-lane code needs one answer to "is this car
   * coming in", and they must SURVIVE the perception rebuild. The request used
   * to be written straight onto `perception.pitThisLap`, which the engine
   * recomputes from the strategy every single physics step — and the strategy
   * hard-returns false for the player. A player pressing the pit button
   * therefore had the request erased 8ms later, every time, which is why the
   * player could never pit at all.
   */
  pitRequested = false;
  /**
   * The compound the DRIVER has asked for at the next stop, or null to take
   * whatever the engineers were going to fit.
   *
   * A pit stop used to be a black box for the player: press the button, drive
   * down the lane, and find out afterwards what was bolted on — chosen by
   * `chooseCompoundForStint`, which is the AI strategist's function and has no
   * concept of what the player wanted. Tyre choice is the single biggest
   * strategic decision in a Grand Prix, and the one car in the field that could
   * not make it was the player's.
   *
   * Null rather than a default compound, so "I did not choose" and "I chose the
   * same thing the engineers would have" stay distinguishable — the pit screen
   * shows the engineers' recommendation as such until it is overridden.
   */
  pitCompoundRequest: CompoundId | null = null;
  /**
   * Whether to change the nose at the next stop, or null to let the crew decide.
   *
   * A new front wing costs the better part of ten seconds stationary, so with a
   * lightly damaged one it is a genuine choice rather than an obvious yes. The
   * crew's own rule — change it below 70% — is what null means.
   */
  pitNoseChangeRequest: boolean | null = null;
  /** Decision taken when this stop began, so the service matches its own timer. */
  pitNoseChanging = false;
  /** True while a pit request is being refused because the entry is closed. */
  pitEntryRefused = false;
  /** True once this pass at the pit entry has been missed, so it is said once. */
  pitEntryMissed = false;
  /**
   * This visit is a drive-through, so the car does NOT stop.
   *
   * A drive-through penalty is served by entering the pit lane, driving its
   * length under the limiter and rejoining — the whole point is that the car
   * does not stop. Requiring it to stop in its box to have the penalty marked
   * served meant it never was: the car transited the lane, the penalty stayed
   * outstanding, the strategist called it in again on the next lap, and it
   * spent the rest of the race shuttling in and out of the pit lane. Six visits
   * and no stops was a normal race for a car with one drive-through.
   */
  pitTransitOnly = false;
  /** Seconds still to wait at a closed pit exit before being released. */
  pitExitHold = 0;

  // --- Penalties and infractions ------------------------------------------
  readonly penalties: Penalty[] = [];
  /** Total time penalty to add to race time, seconds. */
  penaltySeconds = 0;
  trackLimitStrikes = 0;
  offTrackNow = false;
  disqualified = false;

  /**
   * Index of the car this driver has been told to let back past, or -1.
   *
   * The remedy in Art. B1.8.6 — "At the absolute discretion of the Race Director
   * a driver may be given the opportunity to give back the whole of any
   * advantage he gained by leaving the track" — and the only outcome of a
   * stewards' investigation that is neither a penalty nor nothing at all.
   *
   * Held on the car rather than inside `Stewards` because three separate things
   * have to read it: the stewards, to notice it being obeyed; `RaceEngine`, to
   * make an AI car actually obey it; and the HUD, to tell the player. It is
   * cleared the moment the place is handed back, the moment the deadline passes
   * — which converts it to a penalty — or the moment either car's race ends.
   */
  cedePositionTo = -1;
  /** Who was last handed a place back by this car, and when: that pass was an order, not an offence. */
  cededTo = -1;
  cededAt = 0;
  /** Session time by which `cedePositionTo` must have been satisfied. */
  cedeDeadline = 0;

  // --- Race state ----------------------------------------------------------
  retired = false;
  retirementReason = '';

  /**
   * The marshals' operation on this car: what it needs, and how far through it
   * they are.
   *
   * This owns both of the flags below. Neither is a timer any more — see
   * `Recovery.ts` for what replaced them and why.
   */
  readonly recovery = new RecoveryOperation();

  /**
   * True once this incident has stopped being a reason to neutralise the race.
   *
   * Derived, every step, from `recovery`: it is true when the car has actually
   * been taken away, and true from the start for a car that came to rest
   * somewhere the marshals can work behind the barriers, because the race never
   * needed slowing down for that one in the first place.
   *
   * It used to be a twenty-two second stopwatch that ran whatever had happened
   * and wherever the car was, which is how a green flag ended up next to a car
   * still sitting on the racing line.
   */
  recovered = false;

  /**
   * True once the wreck has actually been taken away.
   *
   * Until it is, the car is a hazard beside — or on — the road, and the sector
   * it stopped in shows a yellow. This is `recovery.done` and nothing else, and
   * it is the single fact the flag, the wreck in the world and its debris all
   * answer to, so the sector cannot go green while the player can still see the
   * car out of the cockpit:
   * "you have the green flag everywhere but if there is a change in flag status
   * like say someone crashed out that sector signals should be yellow flags no?"
   */
  cleared = false;

  /**
   * How comprehensively the car was destroyed, 0..1.
   *
   * Recorded at the retirement rather than inferred later, because it decides
   * whether the recovery is four marshals and a push or a crane and a sweep,
   * and by the time the marshals arrive the damage model has already been
   * folded into the car's spec.
   */
  wreckSeverity = 0;
  finished = false;
  /** Session time at which the car crossed the line for the last time. */
  finishTime = 0;
  /** True while this car is causing a yellow flag. */
  yellowRaised = false;
  /**
   * Which pieces of bodywork have already been thrown on the road.
   *
   * A latch, keyed by `BODY_PART_IDS` order, so a part sheds its carbon ONCE —
   * on the step its health crosses the detach threshold — rather than every
   * step it spends below it. It goes back to false when the part is refitted in
   * the pits, which is what lets a car lose the same wing twice in a race.
   */
  readonly partsShed: boolean[] = [false, false, false, false];
  /**
   * Seconds this car has been stationary, wherever it is standing.
   *
   * NOT "stationary off the road", which is what it used to be and what made a
   * car stopped on the racing line invisible to everything that deals with a
   * stopped car. It is one fact — this car is not moving — and the three things
   * that read it each apply their own rule to it: `RaceEngine.checkStranded`
   * retires it (sooner on the road than in the gravel),
   * `RaceControlManager.updateIncidentFlags` puts the boards out, and the
   * perception sweep tells the cars behind there is something to go round.
   */
  stuckTimer = 0;
  /**
   * Still in its grid slot, and allowed to be: a player reading the controls is
   * not a stranded car. A minute and a half is about when the leaders come
   * round again, and from then on it is a car stopped on the road.
   */
  get waitingOnGrid(): boolean {
    // Until they touch the throttle, however far they have been pushed is not their doing.
    return this.isPlayer && this.stuckTimer < 90
      && (!this.pulledAway || Math.abs(this.totalDistance - this.gridDistance) < 6);
  }
  /** Whether the driver has touched the throttle since the lights. Until then a shove from behind is not their stop. */
  pulledAway = false;
  /** On the formation lap, where nobody is put out of a race that has not begun. */
  parading = false;
  /** Off the mark before the lights went out. */
  jumped = false;
  /** `totalDistance` as the car was placed on the grid. */
  gridDistance = Number.NaN;
  /**
   * Where the car was when `stuckTimer` last started running, world x/z.
   *
   * A car that is MOVING has not stopped, whatever the speedometer says, and
   * `stuckTimer` alone could not tell the difference: it accumulates on any
   * step under `STRANDED_SPEED_MS`, so a car crawling out of a gravel trap at
   * 1.5 m/s ran the timer out and was retired having covered thirteen metres
   * under its own power. Measured on merged `main` at issue #26's own
   * configuration: of nineteen `Beached in the gravel` retirements, THIRTEEN
   * were still moving between 0.7 and 1.9 m/s on the step they were retired
   * and only three were within a whisker of a standstill. See
   * `RaceEngine.checkStranded`.
   */
  stuckAnchorX = 0;
  stuckAnchorZ = 0;
  /**
   * True once the anchor above holds this episode's starting position.
   *
   * A flag rather than a sentinel coordinate, because (0, 0) is a real place on
   * every circuit and because `stuckTimer` is written from outside the engine —
   * `probe:blockage` sets it directly to stage a car that has been standing on
   * the racing line — so "the timer is running" is not the same fact as "the
   * anchor is current".
   */
  stuckAnchorSet = false;
  /**
   * Seconds since this car last dropped below racing speed off the road,
   * whether or not it has been making progress since.
   *
   * The backstop on the progress test above. Without it a car that shuffles a
   * few metres every few seconds resets `stuckTimer` for ever, holds a yellow
   * flag and keeps the race neutralised — which is the failure mode issue #28
   * spent a whole branch on. Reset only when the car is properly racing again:
   * on the racing surface AND above `STRANDED_SPEED_MS`.
   */
  strandedTotalS = 0;
  /** Seconds since retiring, before marshals clear the car. */
  recoveryTimer = 0;
  /** True once serviced during the current pit-lane visit. */
  servicedThisVisit = false;
  /**
   * Seconds still to wait in the garage before this car is released.
   *
   * Above zero the car is held stationary. Releasing twenty cars at once turns
   * the pit exit into a pile-up, and a real session trickles them out anyway.
   */
  releaseTimer = 0;
  /** Seconds between the lights going out and this driver letting the clutch go. */
  reactionS = 0;
  /** How much of the grip they find off the line, 1 being all of it. */
  launchShare = 1;
  /**
   * True once this car has been knocked out of qualifying. An eliminated car
   * keeps its lap time and its grid slot but takes no part in later segments.
   */
  eliminated = false;
  /** The qualifying segment this car was eliminated in, or 0 if it survived. */
  eliminatedInPhase = 0;
  /**
   * True when this car is ENTERED in the session but may take no part in it.
   *
   * Art. B4.3.2: "Any driver whose F1 Car stops in any area other than the Pit
   * Lane during Sprint Qualifying or Qualifying and receives physical
   * assistance will not be permitted to take any further part in that session."
   * Q1, Q2 and Q3 are three periods of ONE session (Art. B2.4.2 — "the session
   * will resume"), so a car the marshals lifted out of the barrier in Q1 is
   * done for the whole of qualifying however quickly the crew could rebuild it.
   *
   * NOT the same thing as `eliminated`, and the difference is the point. An
   * eliminated car has been knocked out and holds a grid slot already decided.
   * A withdrawn car is still in the segment and still gets classified in it —
   * it simply sets no time, so Art. B2.4.3a.v(C) ranks it among the cars that
   * "failed to leave the pits during the period". It sits at the bottom of the
   * segment it could not run, not at the bottom of the field.
   */
  withdrawn = false;
  /** Why the car is sitting in its garage, for the board and the modal. */
  withdrawnReason = '';
  /**
   * True when this car takes no part in the period now running.
   *
   * ONE CONCEPT, ONE NAME. `eliminated` and `withdrawn` arrive by different
   * routes — knocked out of an earlier segment (Art. B2.4.2a-b) versus barred
   * from running by Art. B4.3.2 — and they differ in exactly one respect, which
   * grid slot the car is holding while it sits there. They do NOT differ in
   * anything the simulation does with the car: it is not stepped, it cannot be
   * hit, the AI cannot see it, and it is parked in its garage rather than
   * standing on the circuit.
   *
   * That agreement is the whole reason this getter exists. The step loop used
   * to skip both by testing them separately and `resolveContacts` tested
   * neither, so the five cars knocked out of Q1 stayed solid all through Q2 —
   * frozen where they were never placed, which at Bahrain is five metres from
   * the centreline on the exit of Turn 4 and four metres under the road
   * surface. The player was knocked out of Q2 by a car that could not be seen,
   * twice, at the same corner. See `RaceEngine.resolveContacts` and
   * `npm run probe:qualiboard`.
   */
  get sittingOut(): boolean {
    return this.eliminated || this.withdrawn;
  }
  /**
   * True while the car is on an out-lap and its time must not count.
   *
   * A lap that begins in the garage or in the pit lane includes the stationary
   * wait and the whole speed-limited transit, so it is not a representative
   * lap of the circuit — in qualifying it would be twenty to forty seconds
   * slower than a real flying lap and would poison the classification. Set on
   * leaving the pits, cleared the first time the car crosses the line.
   */
  onOutLap = false;
  /** Between or after its fast laps, driving slowly: cooling the tyres down, or coming in. Not timed either. */
  onInLap = false;
  /** A computer's car in practice and qualifying: where it is in its run. See `SessionRuns`. */
  run: CarRun | null = null;
  /** Behind the garage doors, out of everybody's way. Still "in the pits". */
  inGarage = false;
  /** The tyre the next practice run is on. */
  nextRunTyre: CompoundId | null = null;
  /**
   * True once this car has left the pit lane under its own power this session.
   *
   * The evidence for Art. B2.4.3a.v's third category — "any driver who failed
   * to leave the pits during the period" — which is the bottom of the three
   * groups a no-time driver can be sorted into.
   */
  leftThePits = false;

  /**
   * True once this car has pulled out of its pit box into the fast lane.
   *
   * A car standing in its box is beside the lane, not in it — that is where the
   * paint and the crew are, and it is where a session that starts in the pit
   * lane places every car. A car LEAVING runs down the fast lane. Which of the
   * two a car is doing cannot be read off its speed alone, because the answer
   * has to survive the car being stationary: a driver who never touches the
   * throttle must stay in the box for the whole session, and a car that has
   * pulled out and then had to stop for traffic must not be dragged back across
   * the lane into somebody else's box.
   *
   * So it is a latch, set the first time a released car asks for throttle or
   * gets moving, and it is the difference between issue #83 being fixed and
   * being moved: holding EVERY stationary car in its box deadlocks the car
   * behind the idle one instead of the whole field — it sits in its own box
   * with the idle car in its corridor nine metres up the same working lane,
   * unable to accelerate because of it and unable to pull out because it is not
   * accelerating.
   *
   * DEFAULTS TRUE, and that matters: a car that starts the session ON TRACK has
   * never been in a box, so it must not be treated as sitting in one. Only
   * `placeGrid`'s pit-lane start clears it. Defaulting it false sends a car
   * that is merely driving THROUGH the lane down the working lane instead of
   * the fast lane, past every garage on the way.
   */
  pulledAwayFromBox = true;
  /**
   * True once this car has begun a flying lap this session.
   *
   * Art. B2.4.3a.v's first category, "any driver who attempted to set a lap
   * time by starting a flying lap". Set when the out-lap is completed, which is
   * the crossing that starts the timed one.
   */
  startedFlyingLap = false;
  /**
   * Metres of pit-exit blend zone still to run.
   *
   * A car leaving the pits rejoins at 80 km/h into traffic doing 300, and if it
   * merges straight onto the racing line the closing speed is enough to end
   * both races. Every real circuit paints a blend line for exactly this reason:
   * the rejoining car is required to stay off the racing line until it is up to
   * speed. While this is positive the car holds the pit side of the track.
   */
  blendRemainingM = 0;
  /** The driver has turned the wheel since the pit exit, so the way back onto the road is theirs. */
  exitByHand = false;
  /** The curve it is following into, along or out of the pit lane: see `RaceEngine.followPitPath`. */
  readonly pitPath = { on: false, fromU: 0, lengthM: 1, from: 0, slope: 0, to: 0 };
  /** Where that has the steering wheel, -1..1. */
  pitSteer = 0;
  /** The stop was called with the entry already behind the car: next time round. */
  pitCalledPastEntry = false;
  /** The stop was called to serve a drive-through, and not for tyres. */
  pitCallForPenalty = false;
  /**
   * Per-component condition. Every part feeds a real term in the vehicle spec,
   * so what the damage panel shows is what the physics is running.
   */
  readonly damage = new CarDamage();

  // --- DRS -----------------------------------------------------------------
  /** True when the gap at the last detection point was under one second. */
  drsEligible = false;
  /** Index of the DRS zone the eligibility was earned for. */
  drsEligibleZone = -1;

  /** The clock ran out on a timed session with this lap already started. */
  onFinalLap = false;

  /** Seconds spent well off the pace with a clear road ahead. */
  slowS = 0;

  // --- Stopping for good ---------------------------------------------------
  /** Controls that are used instead of the driver's own: an accident that has to happen. */
  staged: VehicleControls | null = null;

  /**
   * What has broken, once something has. The car has no power and is looking for
   * somewhere to stop; it retires when it does.
   */
  failing: string | null = null;
  /** Seconds since it broke. */
  failingS = 0;
  /** Which side of the road it is pulling off on, positive left. */
  failingSide = 1;

  // --- Flags ---------------------------------------------------------------
  blueFlag = false;
  /** Marshal posts passed with a blue flag out and no attempt to let the car by. */
  blueIgnored = 0;
  /** The marshalling sector the last of those was counted in. */
  blueSector = -1;
  /** Session time a blue flag was last out for this car. */
  blueLastAt = -1;
  /**
   * This car has been waved past and is REQUIRED to unlap itself.
   *
   * "the message 'LAPPED CARS MAY NOW OVERTAKE' will be sent ... to signal to
   * all cars that have been lapped by the leader that they are required to pass
   * the cars on the lead lap and the Safety Car" — 2025 Art. 55.14 / 2026 Art.
   * B5.13.4c. Required, not permitted.
   */
  mustUnlap = false;
  /**
   * This car is on the lead lap while lapped cars are coming past, and must
   * hold the racing line: "cars on the lead lap must always stay on the racing
   * line unless deviating is unavoidable" — Art. 55.14 / B5.13.4c.
   */
  holdRacingLine = false;
  /**
   * Overtaking still forbidden until this car has itself crossed the Line.
   *
   * "no driver may overtake another F1 Car on the track, including the Safety
   * Car, until they pass the Line for the first time after the Safety Car has
   * entered the Pit Entry Road to return to the Pit Lane" — Art. 55.8 /
   * B5.13.2c. The obligation is per-car, not global: the leader is racing again
   * while a car half a lap back still is not.
   */
  holdUntilLine = false;

  // --- Neutralisation delta ------------------------------------------------
  /** Seconds spent in the marshalling sector currently being timed. */
  /**
   * The neutralised speed the limiter is holding this car to, m/s. 0 when free.
   *
   * Written by `RaceEngine.applyNeutralisationAssist` for the player, so the HUD
   * can report the number the car is actually being held at rather than an
   * independently derived one that could disagree with it.
   */
  neutralLimitMs = 0;
  /**
   * The neutralised assist's own memory: the pedal it is holding and the ceiling
   * it is holding, both rate-limited.
   *
   * One per car and allocated with the car, because the per-step path must not
   * allocate. Only the player's is ever driven — the nineteen AI cars fold the
   * same limit into their own target speed — but every car carries one so that
   * whichever car is the player's needs no special case.
   */
  readonly neutralAssist = new NeutralisedAssistState();
  deltaSectorTime = 0;
  /** Marshalling sector being timed, or -1 when not under a neutralisation. */
  deltaSectorIndex = -1;
  /** Marshalling sectors completed below the minimum time. */
  deltaBreaches = 0;
  /**
   * True once this car has been penalised for the delta in the neutralisation
   * currently in force.
   *
   * The whole of the cap. "the stewards may impose either a 5-Second Penalty, a
   * 10-Second Penalty, a Drive-Through Penalty or a Stop-and-Go Penalty on any
   * driver who fails to stay above the minimum time" (2026 Art. B5.13.2b and
   * B5.12.2b / 2025 Art. 55.7 and 56.5) is one decision from a menu, not a
   * charge levied per marshalling sector — and there are twenty of those a lap.
   * Cleared when a neutralisation begins; see `RaceControlManager.penaliseDelta`
   * for what it cost while it did not exist.
   */
  deltaPenalisedThisPeriod = false;
  /** How many separate neutralisations this car has been penalised in. */
  deltaPeriodsPenalised = 0;
  /**
   * True while the sector being timed was joined part-way through, so its time
   * is a stub and must not be judged against a whole sector's minimum.
   */
  deltaSectorPartial = true;

  /** Perception buffer, reused every tick so the AI never allocates. */
  readonly perception: AIPerception = createPerception();

  /** Controls actually applied this step, whether from AI or player input. */
  readonly appliedControls: VehicleControls = {
    throttle: 0, brake: 0, steer: 0,
    drsRequested: false, ersMode: 'balanced', gearRequest: 0, pitLimiter: false, speedLimitMs: 0,
    reverse: false,
  };

  constructor(
    index: number,
    driver: Driver,
    team: Team,
    track: TrackSpline,
    isPlayer: boolean,
    seed: number,
    fuelL: number,
    startCompound: CompoundId,
    difficulty?: AIDifficultyId,
  ) {
    this.index = index;
    this.driver = driver;
    this.team = team;
    this.isPlayer = isPlayer;

    this.setup = baselineSetupFor(track.def.downforceDemand, fuelL);
    const spec = applySetup(specForTeam(team.performance), this.setup);

    this.physics = new VehiclePhysics(spec, startCompound);
    this.physics.fuelL = fuelL;
    this.compound = startCompound;
    this.usedCompounds.push(startCompound);

    // The player's car has no AI, so difficulty can never touch it.
    this.ai = isPlayer ? null : new AIVehicleController(driver, track, seed, difficulty);
  }

  /** Places the car for the start of a session. */
  placeOnTrack(track: TrackSpline, s: number, lateralOffset: number, speedMs: number): void {
    const p = track.tmpA;
    track.toWorld(s, lateralOffset, p);
    this.physics.placeAt(p.x, p.y, track.headingAt(s), speedMs);
    // Both the swept-collision origin and the render pose, so the car is drawn
    // where it was put on the frame it is put there rather than interpolating
    // from wherever it happened to be last — see `renderX`. A placement is a
    // teleport, and the one thing interpolation must never smear across is a
    // teleport.
    this.prevX = this.renderX = p.x;
    this.prevZ = this.renderZ = p.y;
    this.prevHeading = this.renderHeading = this.physics.heading;
    this.s = s;
    this.lastS = s;
    this.lateral = lateralOffset;
    this.projection.s = s;
    this.projection.index = track.indexAt(s);
    if (this.ai) this.ai.nodeHint = this.projection.index;
  }

  /**
   * Declares that this car did NOT move on this physics step.
   *
   * THE BUG THIS FIXES — issue #58, *"there is a lot of shaking back and forth
   * even tho the car has crashed which it shouldnt do"*.
   *
   * `prevX`/`prevZ`/`prevHeading`/`prevS`/`prevLateral` are captured by
   * `RaceEngine.step` immediately before `physics.step`, so for a car that IS
   * stepped they describe the end of the previous step and the render pose is
   * the honest lerp between the last two states. Four branches of that loop
   * `continue` BEFORE the capture — a retired car, a car sitting the period
   * out, a car still on its release timer and the whole field before the lights
   * go out — so for those the pair never advances again. It stays frozen at the
   * state the car had at the top of the LAST step it was stepped on, while
   * `physics.position` holds the state it ended that step in.
   *
   * For a wreck those two differ by exactly one step of travel plus whatever
   * the barrier push-out added — 311mm at Monza off a 293 km/h accident — and
   * `updateRenderPoses` then draws the car at `prev + (pos - prev) * alpha`
   * every frame, forever. `alpha` is the accumulator's remainder and sweeps 0..1
   * as the frame rate beats against 120Hz, so a car that the simulation has
   * frozen is DRAWN sliding back and forth over its last step: measured at
   * **303mm of movement in a single frame** at Monza, 82mm at Monaco, 46mm at
   * Zandvoort, and it never decays because nothing about it is a transient.
   *
   * It is below `TELEPORT_M`, so the snap that exists for placements does not
   * catch it. The fix is not in the interpolation — the interpolation is right.
   * It is that the invariant "prev is where the car was at the top of this
   * step" has to hold for a car that is standing still as well as for one that
   * is moving, and standing still means prev IS now.
   */
  holdPose(): void {
    this.prevX = this.physics.position.x;
    this.prevZ = this.physics.position.y;
    this.prevHeading = this.physics.heading;
    this.prevS = this.s;
    this.prevLateral = this.lateral;
  }

  /**
   * Updates track-space position from the physics position.
   * Returns true if the car crossed the start/finish line this step.
   */
  updateProjection(track: TrackSpline): boolean {
    const hint = this.projection.index;
    track.project(this.physics.position.x, this.physics.position.y, hint, this.projection);
    this.s = this.projection.s;
    this.lateral = this.projection.lateral;
    if (this.ai) this.ai.nodeHint = this.projection.index;

    // Distance travelled along the lap, handling the wrap at the line.
    let delta = this.s - this.lastS;
    const half = track.length * 0.5;
    if (delta < -half) delta += track.length;
    else if (delta > half) delta -= track.length;

    // Guard against a spurious projection jump (e.g. at Suzuka's crossover)
    // being counted as progress.
    if (Math.abs(delta) < 60) this.totalDistance += delta;

    // Geometric crossing of the Line, travelling forwards.
    //
    // On its own this is not enough to call a lap. Nothing about it says the car
    // went ROUND: reversing back over the Line does not fire (the test is
    // deliberately one-directional), so the counter never comes back down, and
    // the next forward crossing — which may be forty metres later — scores
    // another full lap. Rocking back and forth over the Line therefore adds a lap
    // every few seconds, for free, and since a race ends on the lap counter that
    // is enough to take the chequered flag from a standstill. A car spun round at
    // the Line in traffic hits the same thing by accident.
    //
    // So a crossing only counts if the car has actually covered most of a lap's
    // worth of ground since the last one that did. `totalDistance` is the right
    // yardstick because it is SIGNED — it goes down when the car goes backwards —
    // and it is already what decides race position.
    //
    // Half a lap is a deliberately loose bar. It has to sit above anything a car
    // can gain by shuffling around near the Line, and below the shortest honest
    // lap, which is a full lap minus whatever the pit lane cuts off and whatever
    // the 60m projection guard above drops at a crossover. Nothing legitimate
    // comes close to it from either side.
    const geometricCrossing = this.lastS > track.length * 0.75 && this.s < track.length * 0.25;
    const crossedLine = geometricCrossing &&
      this.totalDistance - this.distanceAtLastCrossing >= track.length * 0.5;
    if (crossedLine) this.distanceAtLastCrossing = this.totalDistance;
    this.lastS = this.s;
    return crossedLine;
  }

  /** A car waiting for the lights has not started a lap or a sector. */
  holdClock(sessionTime: number): void {
    this.lapStartTime = sessionTime;
    this.sectorStartTime = sessionTime;
  }

  /** Records a completed lap. */
  completeLap(sessionTime: number, sectorCount = 3): void {
    const lapTime = sessionTime - this.lapStartTime;

    // Close out the final sector — of a lap. The dash from the grid to the Line
    // is not one, and showing it as S3 put a six-second sector on the board.
    // Nor is any part of an out lap: the run from the garage door to the Line was
    // a fourteen-second S3 in purple that no sector of the session could beat.
    if (this.lap > 0 && !this.onOutLap && !this.onInLap) {
      this.currentSectors[sectorCount - 1] = sessionTime - this.sectorStartTime;
    }

    // An out-lap is completed by this crossing, not timed by it. Discard the
    // time and let the flying lap that starts here be the one that counts.
    if (this.onOutLap || this.onInLap) {
      this.onOutLap = false;
      // This crossing ends the out-lap and starts the flying one. Whether the
      // car ever finishes it, the attempt has been made — Art. B2.4.3a.v(A).
      this.startedFlyingLap = true;
      this.lap++;
      this.lapStartTime = sessionTime;
      this.sectorStartTime = sessionTime;
      this.currentSectorIndex = 0;
      this.currentLapInvalidated = false;
      this.physics.onLapComplete();
      return;
    }

    if (this.lap > 0 && lapTime > 5) {
      this.lastLapTime = lapTime;
      for (let i = 0; i < sectorCount; i++) this.lastSectors[i] = this.currentSectors[i];

      if (!this.currentLapInvalidated) {
        this.lapHistory.push(lapTime);
        if (this.bestLapTime === 0 || lapTime < this.bestLapTime) this.bestLapTime = lapTime;
        for (let i = 0; i < sectorCount; i++) {
          const st = this.currentSectors[i];
          if (st > 0 && (this.bestSectors[i] === 0 || st < this.bestSectors[i])) {
            this.bestSectors[i] = st;
          }
        }
      }
    }

    this.lap++;
    this.lapStartTime = sessionTime;
    this.sectorStartTime = sessionTime;
    this.currentSectorIndex = 0;
    this.currentLapInvalidated = false;
    this.physics.onLapComplete();
  }

  /** Called when the car crosses a sector boundary. */
  crossSector(sectorIndex: number, sessionTime: number, sectorCount = 3): void {
    if (sectorIndex === this.currentSectorIndex) return;

    // Only ever advance to the NEXT sector.
    //
    // This used to accept any change of sector index, which meant a car moving
    // BACKWARDS across a boundary — reversing out of a gravel trap, spinning
    // back over the line, or simply oscillating on the boundary itself —
    // recorded a sector time of whatever fraction of a second it had been on
    // the other side. That is where the 0.008s sector times came from, and
    // once one is recorded it becomes a "personal best" that can never be
    // beaten, which poisons the delta and the timing board for the session.
    const expected = (this.currentSectorIndex + 1) % sectorCount;
    if (sectorIndex !== expected) {
      // Going backwards over a boundary invalidates the lap: the car has not
      // driven the full circuit in order.
      if (sectorIndex !== this.currentSectorIndex) this.currentLapInvalidated = true;
      return;
    }

    const prev = this.currentSectorIndex;
    if (prev >= 0 && prev < this.currentSectors.length && !this.onOutLap && !this.onInLap) {
      this.currentSectors[prev] = sessionTime - this.sectorStartTime;
    }
    this.sectorStartTime = sessionTime;
    this.currentSectorIndex = sectorIndex;
  }

  /** Elapsed time on the lap in progress. */
  /** Time spent in the sector currently being driven, seconds. */
  currentSectorElapsed(sessionTime: number): number {
    return Math.max(0, sessionTime - this.sectorStartTime);
  }

  /**
   * Live delta to this car's best lap, in seconds.
   *
   * Compares elapsed time on this lap against how long the best lap had taken
   * by the same point. That reference point is approximated from completed
   * sectors: exact at every sector boundary and interpolated in between, which
   * is the same compromise a real delta display makes.
   */
  deltaToBest(sessionTime: number): number {
    if (this.bestLapTime <= 0) return 0;
    const elapsed = this.currentLapTime(sessionTime);

    // Time the best lap had used by the start of the current sector.
    let reference = 0;
    for (let i = 0; i < this.currentSectorIndex; i++) reference += this.bestSectors[i];

    // Add a proportional share of the sector in progress.
    const bestThis = this.bestSectors[this.currentSectorIndex];
    if (bestThis > 0) {
      const into = this.currentSectorElapsed(sessionTime);
      reference += Math.min(into, bestThis);
    }
    return elapsed - reference;
  }

  currentLapTime(sessionTime: number): number {
    return sessionTime - this.lapStartTime;
  }

  /**
   * Put on a grid slot, `lap` laps into the race. The lap that was being driven
   * is over without a time, and whatever this car was doing in the pits with it.
   */
  lineUp(track: TrackSpline, back: number, side: number, lap: number, sessionTime: number): void {
    this.placeOnTrack(track, wrapDistance(-back, track.length), side, 0);
    this.lap = lap;
    this.totalDistance = lap * track.length - back;
    this.gridDistance = this.totalDistance;
    this.distanceAtLastCrossing = this.totalDistance - track.length;
    this.holdClock(sessionTime);
    this.currentSectorIndex = 0;
    this.currentSectors.fill(0);
    this.currentLapInvalidated = false;
    this.onOutLap = this.onInLap = false;
    this.inPitLane = this.inPitBox = false;
    this.pitBoxTimer = 0;
    this.blendRemainingM = 0;
    this.exitByHand = false;
    this.pitRequested = this.pitEntryRefused = this.pitEntryMissed = this.pitTransitOnly = false;
    this.perception.pitThisLap = false;
    this.stuckTimer = this.strandedTotalS = 0;
    this.stuckAnchorSet = false;
    this.pulledAway = this.jumped = this.parading = false;
    this.ai?.onRejoinTrack();
  }

  /** Fits a new set of tyres and adds fuel. */
  serviceInBox(compound: CompoundId, fuelToAddL: number, blanketTempC: number): void {
    this.physics.serviceCar(compound, fuelToAddL, blanketTempC);
    this.tyreLeak.fill(0);
    this.compound = compound;
    this.usedCompounds.push(compound);
    this.pitStops++;
  }

  /**
   * Retires the car and opens a recovery on it.
   *
   * @param wreckSeverity 0..1, how badly the car was destroyed. A reliability
   *        failure leaves an intact car that can be pushed away; a barrier
   *        impact leaves one that has to be lifted and swept up after.
   */
  retire(reason: string, sessionTime: number, wreckSeverity = 0): void {
    if (this.retired || this.parading) return;
    this.retired = true;
    this.retirementReason = reason;
    this.finishTime = sessionTime;
    this.wreckSeverity = wreckSeverity;
    this.recovery.reset();
  }

  /** Race time including penalties, used for final classification. */
  classifiedTime(): number {
    return this.finishTime + this.penaltySeconds;
  }

  /** Unserved drive-through or stop-go, if any. */
  pendingServePenalty(): Penalty | null {
    for (const p of this.penalties) {
      if (!p.served && (p.kind === 'drive-through' || p.kind === 'stop-go-10s')) return p;
    }
    return null;
  }

  /** Laps left to come in for the penalty above, this one included. 0 when there is none. */
  serveLapsLeft(): number {
    const p = this.pendingServePenalty();
    return p ? p.lapsLeft ?? SERVE_WITHIN_LAPS : 0;
  }

  /**
   * Unserved 5- or 10-second time penalty, if any.
   *
   * Deliberately NOT part of `pendingServePenalty`. That one answers "does this
   * car have to come to the pit lane", and a time penalty does not force a stop:
   * Art. B1.9.5a lets the driver "elect not to stop, provided he carries out no
   * further pit stop before the end of the TTCS", in which case the five seconds
   * are added to the elapsed time instead. This one answers a different
   * question — "if the car is stopping anyway, what does the crew owe" — and the
   * answer is that they may not touch it for the duration.
   */
  pendingTimePenalty(): Penalty | null {
    for (const p of this.penalties) {
      if (!p.served && (p.kind === 'time-5s' || p.kind === 'time-10s')) return p;
    }
    return null;
  }

  /**
   * Seconds the crew must stand back for at this stop, before any work.
   *
   * Art. B1.9.5c: "Whilst a Car is stationary in the Pit Lane as a result of
   * incurring a 5-Second Penalty ... or a 10-Second Penalty ..., it may not be
   * worked on until the Car has been stationary for the duration of the penalty.
   * In this context, touching the Car or driver by hand or tools or equipment
   * will all constitute working."
   *
   * This is why a five-second penalty costs a driver much more than five
   * seconds: the stop itself happens afterwards, on top. Zero when there is
   * nothing to serve, so a caller can add it unconditionally.
   */
  penaltyHoldS(): number {
    const p = this.pendingTimePenalty();
    return p === null ? 0 : p.timeS;
  }

  /**
   * Marks a time penalty served in the pit box and takes it back off the clock.
   *
   * The seconds were added to `penaltySeconds` when the penalty was issued, so
   * the tower could show the driver carrying it. Serving it in the box is the
   * alternative to paying it at the flag, not an addition to it, so it comes
   * back off here — otherwise a driver who did the right thing would be charged
   * twice for it.
   */
  servePenaltyInBox(): number {
    const p = this.pendingTimePenalty();
    if (p === null) return 0;
    p.served = true;
    this.penaltySeconds = Math.max(0, this.penaltySeconds - p.timeS);
    return p.timeS;
  }

  /** Estimated tyre wear per lap, from the last few laps. For the strategy UI. */
  wearPerLapEstimate(): number {
    const t = this.physics.rearTires;
    if (t.lapsOnSet < 1) return 0.02;
    return (1 - t.wear) / Math.max(t.lapsOnSet, 1);
  }
}
