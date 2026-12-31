import { clamp01, loopDelta } from '../core/MathUtils';
import { NEUTRAL_FLOOR_MS, SC_QUEUE_TARGET_SHARE } from '../physics/NeutralisedLimiter';
import type { TrackSpline } from '../track/TrackSpline';
import { pitLaneGeometry, PIT_EXIT_JOIN_M, type PitLaneGeometry } from '../track/PitGeometry';
import type { CarEntry } from './CarEntry';
import { RECOVERY_FAST_SECTION_MS, RECOVERY_TRACKSIDE_M } from './Recovery';
import type { DebrisField } from './DebrisField';
import { Stewards, type StewardsNotice } from './Stewards';
import { SafetyCar } from './SafetyCar';
import type { Offence } from './DrivingStandards';
import type { OfferAbout } from './StrategyWatch';

/** The road into the pits leaves the circuit this far before the line where the lane begins. */
const PIT_ROAD_IN_M = 20;

/**
 * Race Control: flags, track limits, and penalties.
 *
 * Modelled as a per-segment flag state rather than a single global flag, because
 * that is how it actually works — a yellow at turn 4 does not stop the cars in
 * sector 3. The track is divided into marshalling sectors and each carries its
 * own flag state, which is what lets a local yellow slow only the cars that are
 * approaching the incident.
 *
 * Penalties are appended to a car's race time rather than served immediately, in
 * line with how time penalties are applied at the end of a race, with
 * drive-throughs handled as an in-race obligation.
 */

export type FlagState = 'green' | 'yellow' | 'double-yellow' | 'red' | 'chequered';
export type NeutralisationState = 'none' | 'vsc' | 'safety-car' | 'sc-ending' | 'red-flag' | 'formation';

/** Cars standing on the road before it counts as blocked, and how long the field drives slowly before it is stopped. */
const BLOCKED_CARS = 3, RED_SLOW_S = 24;
/** An accident this heavy may have broken the barrier, and how often it has. */
const HEAVY_WRECK = 0.85, BARRIER_CHANCE = 0.12;
/** A race this near its end, or stopped this often already, is not stopped again. */
const RED_LAPS_LEFT = 2, MOST_STOPPAGES = 2;

/**
 * Half the car's OVERALL width, over the tyres, in metres.
 *
 * This is the only width track limits may be judged on, and it is not the same
 * quantity as `VehicleSpec.trackWidthM`. "Track width" in its automotive sense
 * is the distance between the wheel CENTRES — `EffectsDirector` uses the spec
 * field that way, to place the contact patches — and the part of the car that
 * decides whether it is still on the circuit is the outboard face of the tyre,
 * half a tyre width further out again on each side.
 *
 * Taking the axle track for the overall width makes the car narrower than it is
 * drawn, and a threshold set on a car narrower than the real one fires while the
 * real one is still overlapping the paint. That is the reported defect: laps
 * deleted from a car the player can see is still touching the white line.
 *
 * The number is the car in `CarMesh`, measured rather than assumed: the hubs sit
 * at ±(1.0 - tyreWidth/2 - 0.005) and the tyres are 0.325m front and 0.425m
 * rear, so the outboard face of every tyre lands at ±0.995. The regulations cap
 * overall width at 2000mm (2026 Technical Regulations Art. 3.2.2) and this car
 * is built to it, so 0.995 is both what is drawn and what is legal.
 *
 * Kept here rather than in `VehicleSpec` deliberately. Adding a second width to
 * the spec invites the two to be confused again at the next call site; naming
 * this one for what race control needs, next to the only rule that needs it,
 * does not.
 */
export const CAR_HALF_WIDTH_M = 0.995;

/**
 * What a marshal post is actually displaying at a point on the circuit.
 *
 * A superset of `FlagState`, because a neutralisation is signalled by boards and
 * light panels rather than by a flag — "all FIA light panels will display 'VSC'"
 * (Art. 56.2 / B5.12.1), and the safety car is signalled by "SC" boards and
 * waved yellows at every post (Art. 55.5 / B5.13.2a). Modelling them as one
 * enumeration is what lets one lookup drive the map, the trackside panels and
 * the HUD banner, so the three can never disagree with each other.
 */
export type FlagSignal = FlagState | 'vsc' | 'safety-car';

/**
 * Display ordering, worst last.
 *
 * Used to fold twenty marshalling sectors into three timing sectors for the
 * circuit map, and to decide which of two overlapping signals a post shows. It
 * is a presentation ranking, not a regulatory one: a local double yellow ranks
 * above the safety car boards because it is the more urgent instruction to the
 * driver arriving at that specific corner, which is exactly why the yellows keep
 * being waved at the incident while the rest of the lap shows SC.
 */
const SIGNAL_RANK: Record<FlagSignal, number> = {
  green: 0,
  chequered: 1,
  vsc: 2,
  'safety-car': 3,
  yellow: 4,
  'double-yellow': 5,
  red: 6,
};

/** The more severe of two signals, for folding sectors together. */
export function worseSignal(a: FlagSignal, b: FlagSignal): FlagSignal {
  return SIGNAL_RANK[b] > SIGNAL_RANK[a] ? b : a;
}

/**
 * Where a safety car period has got to.
 *
 * The regulations do not describe a safety car as a single state; they describe
 * a sequence with a different obligation on the drivers at each step. Modelling
 * it as one boolean is what makes a simulated safety car feel like a speed limit
 * rather than like a safety car.
 *
 *   DEPLOYING     The order has been given. The message, the "SC" panels and the
 *                 waved yellows at every post are already out, and the car is
 *                 running down the pit lane to join. 2026 Section B Art. B5.13.1
 *                 / 2025 Sporting Regs Art. 55.4 and 55.6.
 *   PICKING_UP    On the circuit with its orange lights on, gathering the field.
 *                 It "will join the track ... regardless of where the leader is"
 *                 (B5.13.1 / Art. 55.6), so what it picks up may not be the
 *                 leader; the green light orders the cars between it and the
 *                 leader past until it is (B5.13.4a / Art. 55.9).
 *   BUNCHING      Leader behind it, field forming up, ten car lengths apart.
 *                 B5.13.2b and B5.13.5a / Art. 55.7 and 55.10.
 *   WAVING_LAPPED "LAPPED CARS MAY NOW OVERTAKE": every car lapped by the
 *                 leader is REQUIRED to pass the cars on the lead lap and the
 *                 safety car itself. B5.13.4c / Art. 55.14.
 *   IN_THIS_LAP   "SAFETY CAR IN THIS LAP", orange lights extinguished. The
 *                 leader now dictates the pace and may fall back beyond the
 *                 maximum gap. B5.13.6 / Art. 55.15.
 *   ENDING        The safety car has entered the Pit Entry Road and the SC
 *                 boards have been withdrawn — but the race is NOT green yet.
 *                 The yellow flags stay out until the leader reaches the Line,
 *                 and it is there that the green is shown. B5.13.6, final
 *                 paragraph / Art. 55.15, final paragraph.
 *   RESTART       Green shown at the Line. Overtaking is still forbidden for
 *                 each car until it has itself passed the Line. B5.13.2c /
 *                 Art. 55.8.
 *
 * THE PHASE THAT WAS MISSING IS `ENDING`, and it is the whole of the difference
 * between the two neutralisations. A VSC ends wherever the cars happen to be:
 * the panels go green "at any time between 10 and 15 seconds" after the warning
 * and "drivers may continue racing immediately" (B5.12.4 / Art. 56.7). A safety
 * car period does not. It ends at a PLACE — "as the leader approaches the Line
 * the yellow flags will be withdrawn and a green flag and/or green light panel
 * will be displayed at the Line" — and the player is right that the game had
 * them the same:
 *
 *   "the vsc ending can happen whenever but safety car ends at the end of the
 *    lap"
 *
 * Before this, the race went green the instant the safety car reached the pit
 * entry, wherever on the lap the leader was.
 */
export type SafetyCarPhase =
  | 'none'
  | 'deploying'
  | 'picking-up'
  | 'bunching'
  | 'waving-lapped'
  | 'in-this-lap'
  | 'ending'
  | 'restart';

export type PenaltyKind =
  | 'track-limits-warning'
  | 'time-5s'
  | 'time-10s'
  | 'drive-through'
  | 'stop-go-10s'
  | 'disqualified';

export interface Penalty {
  kind: PenaltyKind;
  reason: string;
  /** Lap on which it was issued. */
  lap: number;
  /** Seconds added to race time, if a time penalty. */
  timeS: number;
  /** True once a drive-through or stop-go has been served. */
  served: boolean;
  /** Laps left to serve it in. Unset until the first of them has gone by. */
  lapsLeft?: number;
}

/** Laps a driver has to come in for a drive-through or a stop-go. */
export const SERVE_WITHIN_LAPS = 3;

/**
 * Which feed a bulletin belongs on.
 *
 * THE SPORT HAS TWO VOICES AND THIS GAME WAS USING ONE. Every message in this
 * log was being read out by the player's own team principal, so a driver on
 * another team going off at sector 2 arrived as `MARCO VIDAL · TEAM PRINCIPAL
 * — "Yellow flag — HAL off at sector 2"`, and so did a stranger's track-limits
 * warning. Neither is a team matter and neither driver is on the player's team.
 *
 *   "the FIA will say stuff like racing incident noted, and then if someone got
 *    a penalty ... nobody will ever say this person's suspension broke or this
 *    broke, that is a team only conversation so if they are not part of the
 *    users team then they shouldn't be getting those notifs."
 *
 * So a message declares who owns it:
 *
 *   `race-control`  Official and impersonal. Sessions, flags, the safety car,
 *                   incidents noted and investigated, penalties, track limits,
 *                   the chequered flag. Everyone sees it, about anyone.
 *   `team`          The player's own car and their own team-mate. Damage,
 *                   tyres, fuel, pit calls, the gap to the car being raced.
 *                   Shown only when the car it names is on the player's team,
 *                   and DROPPED otherwise. A third party's suspension failure
 *                   never reaches this feed.
 *   `either`        An event both would remark on, from opposite sides: an
 *                   accident, a retirement, a car stranded. Race control notes
 *                   it when it is somebody else's car; the pit wall reacts to
 *                   it when it is one of yours. One event, one card, the right
 *                   voice — never both at once, because the rail is 60 pixels
 *                   tall on a landscape phone and the second card evicts the
 *                   first.
 *
 * The filter is OWNERSHIP, and it is applied by the HUD, which is the only
 * layer that knows which car the player is in.
 */
export type MessageFeed = 'race-control' | 'team' | 'either';

/**
 * An incident as race control words it.
 *
 * Four fields because that is what an official bulletin is: who, where, what,
 * and what is being done about it. A broadcast draws them as a banner reading
 * `RACE CONTROL: <DRIVER>, <DRIVER> INCIDENT` over `TURN 1 · IMPEDING · NOTED`,
 * and keeping them apart rather than pre-baking a sentence is what lets the HUD
 * draw that shape instead of a paragraph.
 */
export interface RaceNotice {
  /** Driver codes named, in the order race control names them. */
  parties: string[];
  /** `TURN 4`, `SECTOR 2`, `PIT LANE`, or '' for a session-wide notice. */
  where: string;
  /** `CONTACT`, `TRACK LIMITS`, `CAR STOPPED`, `PIT LANE SPEEDING`. */
  offence: string;
  /** `NOTED`, `UNDER INVESTIGATION`, `5 SECOND TIME PENALTY`, `LAP DELETED`. */
  status: string;
}

/**
 * A team event, as facts rather than as a sentence.
 *
 * The principal's line is written at the display, from these, because a line
 * written here would be a string in the physics — and because the same event
 * is said differently about your own car and about your team-mate's.
 */
/**
 * THE GOVERNING RULE FOR EVERY FIELD BELOW: it carries something the driver
 * cannot already see.
 *
 * The notes above the rule are events — things that happened to a car. The ones
 * below it are the pit wall's own traffic, and they exist because of a reported
 * fault that was really an architectural one:
 *
 *   "whats this bullshit of holding the minimum every sector. make the radios
 *    legit and smart, think of it like a genuine interaction."
 *
 * "Hold the minimum in every sector" is correct information formatted as a rule
 * restatement. It is what the regulation says, and it is therefore the one thing
 * the driver definitely knows — they are obeying it. What they cannot see is
 * their own number. Real neutralisation radio is "delta positive", "you're plus
 * one-two, that's good", "you're negative, lift".
 *
 * So every note here is a MEASUREMENT or a DECISION, never a category. A field
 * called `gapS` produces a person; a field called `severity` produces a status
 * string. That is the whole difference, and it is enforced by the shape of the
 * data rather than by the discipline of whoever writes the next line.
 */
export type TeamNote =
  // --- Things that happened to a car -------------------------------------
  | { kind: 'off'; corner: string; hit: string; heavy: boolean }
  | { kind: 'damage'; part: string; health: number }
  | { kind: 'retired'; reason: string }
  | { kind: 'failure'; cause: string }
  /** See `Mishaps`: a tyre losing air, an engine too hot, stones on the tyres. */
  | { kind: 'puncture'; slow: boolean }
  | { kind: 'hot' }
  | { kind: 'dirty' }
  /**
   * The car has stopped and is not restarting. `onTrack` is the difference
   * between "you are in the gravel, stay behind the barrier" and "you are
   * standing in the middle of the road" — which are different instructions to a
   * driver, so the pit wall does not get to say the same thing for both.
   */
  | { kind: 'stranded'; onTrack?: boolean }
  | { kind: 'recovered' }
  | {
    kind: 'stop'; compound: string;
    /** How long it took, what went wrong, and the extra job done if there was one. */
    seconds?: number; trouble?: string; extra?: 'wing' | 'penalty' | 'queue';
    /** The place the car will have at the end of the pit lane, in a race. */
    rejoin?: number;
  }
  /** Too far past the box for the crew to reach. */
  | { kind: 'box-missed' }
  /** Out of the pit lane again with the stop still to make. */
  | { kind: 'stop-owed'; served: boolean }
  /** Last lap to come in for a penalty, and the lap after it. */
  | { kind: 'serve-now' }
  | { kind: 'black-flag' }
  /** The planned lap went by. The new one, or -1 for running to the end. */
  | { kind: 'plan'; lap: number; compound: string }
  /** A flat spot the driver will be feeling until the tyres are changed. */
  | { kind: 'flat-spot'; axle: 'front' | 'rear' }
  /** The car is stuck and the marshals are waiting for a gap, or it is back. */
  | { kind: 'rescue'; state: 'stuck' | 'alone' | 'waiting' | 'back'; lapLost: boolean }
  /** The faster car behind has been kept waiting. */
  | { kind: 'blue' }
  /** The clock has run out with a timed lap in progress. */
  | { kind: 'final-lap' }
  | { kind: 'pit-closed' }
  | { kind: 'pit-missed' }
  | { kind: 'pit-fast' }
  | { kind: 'penalty-served' }

  // --- The pit wall's own traffic ----------------------------------------
  /**
   * A car the driver is racing, and the rate it is moving at.
   *
   * `gapS` is the fact; `perLapS` is the one the driver genuinely cannot have —
   * a gap is visible in a mirror, a closing RATE is three laps of arithmetic.
   * Negative `perLapS` means they are coming to you.
   */
  | { kind: 'gap'; who: string; gapS: number; perLapS: number; behind: boolean }
  /**
   * A penalty, at the moment the stewards hand it down.
   *
   * `whenServed` is why this note exists rather than leaving it to race control:
   * the official bulletin says what the penalty is, and the pit wall says what
   * the team is going to do about it, which is the half the driver is asking for.
   */
  | { kind: 'penalty'; seconds: number; offence: string; whenServed: string }
  /** A place the stewards want handed back, and the deadline for doing it. */
  | { kind: 'cede'; who: string; withinS: number }
  /**
   * Weather that has not arrived yet, with the laps it lands on.
   *
   * A forecast is the purest case of the rule: the driver is inside the car and
   * can see the sky, but they cannot see the radar and they cannot see the lap
   * numbers the strategist has already mapped it onto.
   */
  | {
    kind: 'weather'; wet: boolean; minutes: number;
    fromLap: number; toLap: number; confidence: number; plan: string;
  }
  /**
   * The strategist's call, with its question, if it has one.
   *
   * `callId` is the `PitWall`'s own id, carried through so the HUD's answer
   * buttons can be matched back to the call that was actually asked. The offer
   * and the button are two independent clocks and they will race; see
   * `PitWall.answer`.
   */
  | {
    kind: 'call'; message: string; reason: string; compound: string;
    question: string | null; callId: number; urgent: boolean; about?: OfferAbout;
  }
  /** What the wall said back once the driver answered — or did not. */
  | { kind: 'reply'; outcome: 'yes' | 'no' | 'lapsed'; compound: string }
  /**
   * The tyre, as laps rather than as a percentage.
   *
   * The wear bar is on the driver's own screen. How many laps are left in it,
   * and what each of those laps is costing, is not.
   */
  | { kind: 'tyres'; lapsLeft: number; dropOffS: number; axle: 'front' | 'rear' }
  /**
   * A place changing hands, and whether it was to the other side of the garage.
   *
   * `teammate` is the whole reason this is a team note. Losing a place to a
   * stranger is racing; losing it to the car the same people built is politics,
   * and the two cannot be said in the same words.
   */
  | { kind: 'position'; gained: boolean; position: number; who: string; teammate: boolean }
  /** Fuel, as the margin in laps — the number the readout does not give. */
  | { kind: 'fuel'; marginLaps: number }

  // --- The race as the pit wall sees it: `StrategyWatch` -----------------
  /** Somebody you are racing has come in. `owed`: your own stop is still to come. `plan`: its lap, when they are far too early to answer. */
  | { kind: 'rival-in'; who: string; ahead: boolean; teammate: boolean; owed: boolean; gapS: number; plan?: number }
  /** They are out again. Where you would be against them if you stopped now, or where you are if you need not. Less than nothing is in front. */
  | { kind: 'rival-out'; who: string; compound: string; deltaS: number; owed: boolean; teammate: boolean }
  /** Your stop is coming up, and where it will put you. */
  | { kind: 'stop-in'; laps: number; compound: string; position: number; behind: string; gapS: number }
  /** Your place on the road, and your place once everybody has made their stops. */
  | { kind: 'net'; position: number; net: number; toStop: number }
  /** Your last lap against the car you are racing. Less than nothing is quicker. */
  | { kind: 'pace'; who: string; ahead: boolean; deltaS: number; gapS: number }
  /** The other side of the garage. */
  | { kind: 'mate'; who: string; position: number; ahead: boolean; gapS: number; stops: number }
  /** What the team is taking home if it ended now. */
  | { kind: 'team-points'; points: number; rank: number; of: number }
  /** The plan is not what it was: the tyres are going faster, or slower. */
  | { kind: 'replan'; lap: number; was: number; compound: string };

export interface RaceControlMessage {
  /** Session time the message was issued. */
  time: number;
  text: string;
  severity: 'info' | 'warning' | 'critical';
  /** Car this concerns, or -1 for a session-wide message. */
  carIndex: number;
  /** Which voice owns it. */
  feed: MessageFeed;
  /** Structured incident detail, when race control has any. */
  notice?: RaceNotice;
  /** Structured team detail, when the pit wall has any. */
  team?: TeamNote;
}

/** The optional half of `log`, so thirty existing call sites stay as they are. */
export interface MessageDetail {
  feed?: MessageFeed;
  notice?: RaceNotice;
  team?: TeamNote;
}

/** Marshal posts a blue flag may be ignored at before it costs five seconds. */
const BLUE_POSTS = 3;
/** A post only counts with the faster car this close behind, in seconds. */
const BLUE_CLOSE_S = 1;
/** Seconds without a blue flag after which the matter is closed. */
const BLUE_OVER_S = 6;
/** Share of racing speed below which a driver is letting the other car by. */
const BLUE_YIELD_PACE = 0.82;

/** Number of marshalling sectors the track is divided into. */
const MARSHAL_SECTORS = 20;

/** Track-limit infractions before a black-and-white warning flag. */
const TRACK_LIMIT_WARNING_AT = 3;
/** Infractions after which each further one adds a time penalty. */
const TRACK_LIMIT_PENALTY_AT = 4;

/** A car below this speed off-track is treated as a stopped car. */
const STOPPED_SPEED_MS = 8;

/**
 * Seconds a car must have been stationary ON the racing surface before the
 * marshals put the boards out for it.
 *
 * Not zero, because a car that has been shoved to a standstill in a first-lap
 * concertina and drives straight out of it never was a hazard, and putting a
 * third of the lap under double yellows for it would neutralise every start on
 * the calendar. Short, because everything past this point — the field slowing,
 * the VSC, somebody walking out to the car — takes time of its own, and the
 * cars are arriving at it now. Two seconds is about how long a marshal takes to
 * decide that a car which has stopped in front of him is not about to move.
 */
const STOPPED_ON_TRACK_FLAG_S = 2;

/** Regulation pit lane limit tolerance, km/h. */
const PIT_SPEED_TOLERANCE_KPH = 0.5;

/**
 * Length of a Formula 1 car, metres.
 *
 * The regulations express the safety car queue in CAR LENGTHS, not metres, so
 * the conversion has to exist somewhere. A current car is a little over five
 * metres between the axles and about 5.6 overall.
 */
const CAR_LENGTH_M = 5.6;

/**
 * Maximum gap to the car ahead under the safety car, in car lengths.
 *
 * "All F1 Cars must reduce speed and form up behind the Safety Car no more than
 * ten (10) car lengths apart." — 2025 Sporting Regs Art. 55.7 / 2026 Section B
 * Art. B5.13.2b.
 */
const SC_MAX_GAP_CAR_LENGTHS = 10;
/**
 * The low-visibility variant, new for 2026.
 *
 * At the Race Director's sole discretion the maximum allowable gap may be
 * increased to twenty car lengths, announced as "LOW VISIBILITY - MAXIMUM GAP
 * TWENTY CAR LENGTHS". 2026 Section B Art. B5.13.2b; no 2025 equivalent.
 */
const SC_MAX_GAP_CAR_LENGTHS_LOW_VIS = 20;

/**
 * The pace the field runs at under a neutralisation, m/s.
 *
 * IMPORTANT: this is a tuning constant, not a regulation. The regulations only
 * ever say drivers must "stay above the minimum time set by the FIA ECU"
 * (Art. 55.7 and 56.5 / B5.13.2b and B5.12.2b). The FIA publishes neither a
 * percentage nor a formula, and the secondary sources that quote one disagree
 * with each other, so there is no number here that could be cited. These are
 * chosen against the one thing that IS observable: how long a neutralised lap
 * takes relative to a racing one. A real safety car lap is roughly 1.6 to 2
 * times the racing lap, and a VSC lap roughly 1.4 times.
 *
 * These are speed CAPS, not average speeds — a car still slows for the corners
 * underneath them — so the resulting lap is slower than the number suggests.
 * They were originally 22 and 32 m/s, which capped a safety car lap of Monza at
 * over four minutes; a single deployment then consumed a fifth of the race and
 * the field spent more than half of every race neutralised.
 *
 * They are only half the pace model. A cap alone cannot hold a lap-time ratio
 * across circuits — see `SC_PACE_SCALE` below, and the measurement that showed
 * it.
 */
const SC_PACE_MS = 40;
const VSC_PACE_MS = 46;

/**
 * The other half of the neutralised pace: a fraction of the speed of the corner.
 *
 * A speed CAP alone cannot produce a neutralised lap of the right length, and
 * measuring it is what shows this. A cap only binds where the car would have
 * been faster than it — which is the straights — so at Monza, where most of the
 * lap is straight, a 44 m/s cap produced a safety car lap of x1.30 a green one,
 * and at Monaco, where almost nothing on the lap is quicker than 44 m/s anyway,
 * it produced a safety car lap barely slower than a racing one. Neither is a
 * safety car. A real one runs at x1.6 to x2 EVERYWHERE, because the safety car
 * itself is slow through the corners too and the field is queued behind it.
 *
 * So the neutralised target is `min(cornerSpeed * scale, cap)`, for all twenty
 * cars, see `neutralisedPlan`. The scale
 * sets the lap-time ratio and holds it across circuits; the cap stops a queue
 * from doing 200 km/h down a long straight, which no safety car does.
 *
 * These two numbers are a MODELLING CHOICE, like the caps they replace: the
 * regulations fix no percentage and the FIA publishes no formula, only the
 * requirement to stay above the ECU minimum time (Art. 55.7 and 56.5 /
 * B5.13.2b and B5.12.2b). They are calibrated against the one thing that is
 * observable — how long a neutralised lap takes relative to a racing one, about
 * x1.6-2 under the safety car and about x1.4 under the VSC — and
 * `scripts/probeFlags.ts` measures exactly that and fails if it drifts. They were
 * 0.42 and 0.46 while the field did not brake for the limit in time and went
 * through every corner quicker than it, which the player's limiter never let them do.
 */
const SC_PACE_SCALE = 0.5;
const VSC_PACE_SCALE = 0.8;

/**
 * How much of its pace the safety car keeps while it is still picking the
 * leader up.
 *
 * Art. 55.10 / B5.13.5a asks for the leader to end up behind the safety car,
 * and the leader is held to the same speed the safety car is — so unless the
 * safety car gives some of that back the two never meet. Just over a third is
 * what a real safety car does on the lap it is deployed: it is barely moving
 * until the leader arrives, and everyone watching says so.
 */
const SC_BUNCHING_PACE_SHARE = 0.38;
/** How close the leader gets to the safety car before hurrying the last of it. */
const LEADER_HOLDS_UNTIL_M = 250;

/**
 * How far short of the pit exit the leader has to be for the car to be released,
 * metres.
 *
 * The safety car sits at the end of the pit lane with its lights on and is let
 * go when the leader is close enough behind that it will come out in front of
 * them and be caught within a few seconds. That is a judgement the Race Director
 * makes — B1.3.3e gives them "the use of the Safety Car" — and this number is
 * what makes it: enough road that a leader arriving at racing speed cannot get
 * past before it has pulled out and slowed down, and little enough that the
 * pick-up happens on this lap rather than the next one.
 *
 * A car doing 85 m/s braking to a 35 m/s safety car pace covers about 130m more
 * than the safety car does over the same period, so anything under that is a
 * release into the leader's braking zone.
 *
 * Nine hundred metres, not four. Measured at Monza a four-hundred-metre window
 * is about thirteen seconds of opportunity in a hundred-and-fifteen-second
 * neutralised lap, so on a random deployment the car sat in the lane for most of
 * a minute waiting for a chance that the backstop usually took first. A real
 * safety car is released a long way ahead of the leader — it has to get up to
 * speed, and the field is closing on it at a hundred km/h of closing speed while
 * it does.
 */
const SC_RELEASE_WINDOW_M = 900;

/**
 * The longest the order to deploy may go unexecuted, seconds.
 *
 * The car has a pit lane to run down and then a leader to wait for, and the wait
 * is a judgement that can be wrong. The regulation's own position is that it
 * does not wait at all — it "will join the track ... regardless of where the
 * leader is" (B5.13.1 / Art. 55.6) — so a wait that has gone on longer than the
 * car would have taken to reach the leader anyway is not a wait any more, and it
 * goes.
 */
const SC_SCRAMBLE_BACKSTOP_S = 30;

/** Road between a car and the leader before it counts as ahead of the leader, metres. */
const GREEN_LIGHT_CLEAR_M = 15;

/**
 * The longest the safety car may spend gathering the leader, seconds.
 *
 * Longer than a neutralised lap at every circuit in the game, so a pick-up that
 * is going to happen has happened. See the `picking-up` case for what happened
 * without it.
 */
const SC_MAX_PICKUP_S = 90;

/**
 * How close to the Line the leader has to be for the green to be shown, metres.
 *
 * "as the leader APPROACHES the Line ... a green flag and/or green light panel
 * will be displayed at the Line" (B5.13.6 / Art. 55.15). Approaching, not on:
 * the flag is out before the leader gets there, which is what makes it possible
 * to see it and go. A hundred metres is about two seconds at the pace the leader
 * is winding up to.
 */
const SC_GREEN_AT_LINE_M = 100;

/**
 * How far clear one car must be of another before the pass is confirmed, metres.
 *
 * Half a car length. Under a safety car two cars run within a car length of each
 * other for minutes at a time and the classification between them flickers; a
 * deadband is what turns that flicker into nothing. See
 * `checkNeutralisedOvertaking`.
 */
const NEUTRAL_PASS_CLEAR_M = CAR_LENGTH_M * 0.5;

/**
 * How close on the ROAD two cars must be for a change of order to be an
 * overtake at all, metres.
 *
 * Two cars on the same lap can be half a circuit apart, and one pulling away
 * from the other shows up as a change of classification without anybody having
 * passed anybody. An overtake happens between cars that are next to each other.
 */
const NEUTRAL_PASS_PROXIMITY_M = 60;

/**
 * How long the safety car may keep bunching before it gives up and comes in.
 *
 * Art. 55.10 / B5.13.5a says the car "shall be used at least until the leader is
 * behind it and all remaining cars are lined up behind them" — a condition, not
 * a timer. But a condition with no escape is a race that never restarts: a field
 * containing a car with a broken engine may simply never line up. Two safety car
 * laps is the longest a real deployment spends bunching.
 */
const SC_MAX_BUNCH_EXTRA_S = 120;

/** How long the car that was handed a place back may take to be clear of it, s. */
const CEDED_S = 15;

/**
 * Seconds between "VSC ENDING" and the panels going green.
 *
 * "the message 'VSC ENDING' will be sent to all Competitors and, at any time
 * between 10 and 15 seconds later, 'VSC' on the FIA light panels will change to
 * green" — Art. 56.7 / B5.12.4. The window is deliberately variable so that
 * drivers cannot time the restart, so this is drawn at random within it rather
 * than fixed.
 */
const VSC_ENDING_MIN_S = 10;
const VSC_ENDING_MAX_S = 15;

/** Minimum time a safety car spends bunching the field before it can come in. */
const SC_MIN_BUNCH_S = 25;
/**
 * Laps between "LAPPED CARS MAY NOW OVERTAKE" and the safety car coming in.
 *
 * "once the message 'LAPPED CARS MAY NOW OVERTAKE' has been sent ... the Safety
 * Car will return to the pits at the end of the following lap."
 * Art. 55.14 (final paragraph) / B5.13.5b. One full lap.
 */
const SC_LAPS_AFTER_WAVE = 1;

/**
 * How far ahead of, and behind, the safety car the queue is considered to
 * reach, metres.
 *
 * Twenty cars ten car lengths apart is a train a little over a kilometre long,
 * and it is the train, not the safety car alone, that a car released from the
 * pit lane would be released into.
 */
const SC_QUEUE_LEAD_M = 120;
const SC_QUEUE_TAIL_M = 1200;

/**
 * How much quicker than the neutralised pace a car may run before the minimum
 * time is breached.
 *
 * The minimum time is a THRESHOLD, not the pace itself. That distinction is the
 * whole of this constant: a driver who is closing a gap to the queue, or
 * getting a lap time back after being caught out at a bad moment, runs quicker
 * than the cruising pace and is not penalised for it — the regulation's own
 * wording asks only that they be above the minimum time "at least once in each
 * marshalling sector" (Art. 55.7 and 56.5 / B5.13.2b and B5.12.2b), which
 * explicitly tolerates being quick for part of it.
 *
 * Setting the threshold at the cruising pace instead made the safety car's own
 * ten-car-length rule illegal to obey: a car told to close up to the queue was
 * penalised five seconds for doing so, repeatedly, every lap.
 *
 * THIS IS THE ONE NUMBER. `SC_CATCHUP_MULT` — what a car closing the queue is
 * told to run at — is derived from it rather than chosen beside it, because two
 * numbers that must not cross will eventually cross.
 */
export const DELTA_REFERENCE_MARGIN = 1.45;

/**
 * How far inside the penalty threshold the catch-up allowance must sit.
 *
 * A SPEED TARGET IS NOT A SPEED. The AI folds the catch-up cap into a target
 * speed and then drives to it with a controller that overshoots — measured, by
 * about 4% on the straights where the cap binds — and the player's limiter is
 * bounded to a g and cannot hold a setpoint that is falling faster than that.
 * So the gap between "what a car closing a gap is aimed at" and "what earns it a
 * penalty" has to be bigger than the error of the thing doing the aiming, or the
 * penalty is not for speeding, it is for having a controller.
 *
 * Fifteen per cent is roughly three times the measured overshoot. It costs some
 * closing rate — a catching car now runs at x1.26 the queue pace rather than
 * x1.4 — and the safety car's own crawl is what closes the queue now anyway (see
 * `safetyCarPaceMs`), so that is a cost worth paying to make the rule obeyable.
 */
export const CATCHUP_HEADROOM = 1.15;

/**
 * The margin the AI's own controller is measured to overshoot a speed cap by.
 *
 * Not a tuning knob — an observation, recorded here so the invariant below can
 * be stated in terms of it. Cars aimed at a 56 m/s cap were measured at 58.3.
 */
export const MEASURED_CONTROLLER_OVERSHOOT = 1.05;

/**
 * How much quicker than the neutralised pace a car catching the queue may run.
 *
 * DERIVED, NOT CHOSEN, and the reason is that choosing it independently is what
 * produced two hundred and fifty-six penalties in two races at Monza. This was
 * 1.4 and `DELTA_REFERENCE_MARGIN` was 1.45: the controller aimed every catching
 * car at 3.5% under the threshold that penalises it. Measured, the cars sat at
 * 57.8-58.3 m/s against a limit of 58 — the target was inside the penalty band
 * once the car's own overshoot was added, so the field spent every safety car
 * period collecting five-second penalties for tracking the speed it had been
 * told to track. Fifteen of twenty cars carried one. The player's report is
 * "it seems like every driver there had a penalty", and it was not an
 * exaggeration.
 *
 * Two constants that must not cross cannot be maintained by hand. So there is
 * one number — the threshold — and this is what is left of it after the headroom
 * below, which `assertDeltaConstants` checks at load and `validate:flags`
 * asserts against.
 */
const SC_CATCHUP_MULT = DELTA_REFERENCE_MARGIN / CATCHUP_HEADROOM;

/** How far past the near edge of the pit exit line a wheel's middle is when all of it is over. */
const PIT_LINE_WHEEL_M = 0.35;

/**
 * The invariant, checked rather than described.
 *
 * A comment saying "keep this under that" is not a constraint; it is a wish, and
 * this pair of numbers is what happens when the wish is not granted. The rule is
 * simple and it has to hold for the simulation to be self-consistent: the
 * fastest a car obeying the catch-up instruction can actually end up going,
 * INCLUDING the error of the controller doing the obeying, must still be under
 * the speed that earns it a penalty. If it is not, the game is issuing penalties
 * for compliance.
 *
 * Thrown rather than logged, and at module load rather than in a session,
 * because these are compile-time constants: it can only ever fire for whoever is
 * editing them, and it fires the first time they run anything at all.
 * `validate:flags` asserts the same relation from the outside.
 */
function assertDeltaConstants(): void {
  const fastest = SC_CATCHUP_MULT * MEASURED_CONTROLLER_OVERSHOOT;
  if (fastest >= DELTA_REFERENCE_MARGIN) {
    throw new Error(
      'Neutralisation constants are set against each other: a car obeying the ' +
      `catch-up instruction reaches x${fastest.toFixed(3)} the queue pace, and the ` +
      `delta penalty threshold is x${DELTA_REFERENCE_MARGIN.toFixed(3)}. Every car ` +
      'closing a gap would be penalised for closing it. Raise CATCHUP_HEADROOM.',
    );
  }
}
assertDeltaConstants();


export class RaceControlManager {
  private readonly track: TrackSpline;

  /** Flag state per marshalling sector. */
  readonly sectorFlags: FlagState[] = [];
  /** Global session flag — red and chequered override everything. */
  sessionFlag: FlagState = 'green';
  neutralisation: NeutralisationState = 'none';

  /** Speed cap all cars must respect under a neutralisation, m/s. */
  vscTargetMs = 0;
  /**
   * Fraction of the racing-line speed the field runs at under a neutralisation.
   *
   * Zero when the race is green. See `SC_PACE_SCALE` for why a cap on its own is
   * not enough to make a neutralised lap the right length.
   */
  neutralisedScale = 0;
  /** Multiplier a car over the queue gap limit may use to close it. */
  readonly catchUpMult = SC_CATCHUP_MULT;
  /** Lap on which the current neutralisation began. */
  neutralisedSinceLap = 0;
  private neutralisationTimer = 0;

  // --- Safety car ----------------------------------------------------------
  /** Which step of the safety car procedure is in force. */
  scPhase: SafetyCarPhase = 'none';

  /**
   * The safety car itself.
   *
   * A safety car period is a car on the circuit that the field queues behind,
   * not a global speed limit, and the difference shows: the leader has to catch
   * it, everyone else has to catch the leader, and the concertina that produces
   * is most of what a safety car does to a race. See `src/race/SafetyCar.ts` for
   * why it is not a `CarEntry`.
   *
   * Public because the render layer draws it and the probes measure it. It is
   * read-only to both: every order it takes comes from this file.
   */
  readonly safetyCar: SafetyCar;

  /** Where the safety car is on the lap, metres. */
  get scS(): number { return this.safetyCar.s; }
  /** Which lap of the circuit the safety car is on. */
  get scLap(): number { return this.safetyCar.lap; }
  /** How fast it is going, m/s. See `safetyCarPaceMs`. */
  get scSpeedMs(): number { return this.safetyCar.onTrack ? this.safetyCar.speedMs : 0; }
  /** True while the safety car is physically on the racing surface. */
  get scOnTrack(): boolean { return this.safetyCar.onTrack; }
  /**
   * Maximum gap to the car ahead, metres. Ten car lengths, or twenty when the
   * Race Director has declared low visibility.
   */
  maxQueueGapM = SC_MAX_GAP_CAR_LENGTHS * CAR_LENGTH_M;
  lowVisibility = false;
  /**
   * True once lapped cars have been told to unlap themselves and before the
   * safety car comes in. Art. 55.14 / B5.13.4c.
   */
  lappedCarsWaved = false;
  /**
   * Pit EXIT closed while unlapped cars rejoin the back of the queue.
   *
   * "the pit lane exit may be closed at the race director's sole discretion
   * while these cars rejoin" — Art. 55.14 / B5.13.4c.
   */
  pitExitClosed = false;
  /**
   * Pit ENTRY closed.
   *
   * "In exceptional circumstances the Race Director may ask for the pit entry
   * to be closed for safety reasons. At such times drivers may only enter the
   * Pit Lane in order for essential and entirely evident repairs to be carried
   * out." — 2025 Art. 34.15 / 2026 Art. B1.6.4.
   */
  pitEntryClosed = false;
  /**
   * The leader is still a long way behind the safety car and the field is strung
   * out behind the leader. Hurrying to catch it would keep them strung out: with
   * everybody at the same speed no gap closes until the front one has stopped.
   */
  private leaderHoldsPace = false;
  /** Leader's lap when lapped cars were waved past. */
  private scWaveLap = -1;
  private scTimer = 0;
  /** Road left before the safety car reaches the pit entry, metres. */
  private scToEntryM = 0;
  /**
   * Seconds the order to deploy has been outstanding.
   *
   * The car has to get out of the pit lane, and the pit lane is a real distance
   * at a real speed. This is only a backstop against a lane so long, or an exit
   * so placed, that it never arrives.
   */
  private scScrambleS = 0;
  /**
   * The lap the leader was on when the safety car entered the Pit Entry Road.
   *
   * The green comes out when the leader next reaches the Line, and "reaches the
   * Line" has to survive the leader changing identity between two steps in a
   * bunched field — so it is held as a lap number rather than as a car.
   */
  private scGreenLap = -1;
  /** Seconds until the VSC panels go green. Negative when not ending. */
  private vscGreenIn = -1;
  /** Track wetness, supplied by the engine. Drives the low-visibility call. */
  private wetness = 0;
  private readonly rng: () => number;

  /** Rolling log for the radio/UI. Bounded so it cannot grow without limit. */
  readonly messages: RaceControlMessage[] = [];
  private static readonly MAX_MESSAGES = 60;

  /** True once the leader has taken the chequered flag. */
  raceFinished = false;

  /**
   * The bench.
   *
   * Race control notes an incident; the stewards decide what it was. Kept as a
   * separate object with a two-method interface between them because the
   * decision has to be testable on its own — see `npm run probe:stewards`, which
   * stages a squeeze and a corner-priority dispute and asserts the verdict.
   *
   * Created on the first `update` because the field size is not known until the
   * cars arrive.
   */
  private stewardsBench: Stewards | null = null;

  /**
   * How a neutralisation is going to END, as a phase the HUD can announce.
   *
   * "when there is an end to the VSC or SC there has to be a notification up top
   *  saying vsc ending green flag next lap etc etc. follow the rules."
   *
   * The rules are specific and the two procedures are different, which is why
   * this is one accessor with named phases rather than a countdown:
   *
   *   `vsc-ending`   Art. 56.7 / B5.12.4. "The message 'VSC ENDING' will be sent
   *                  to all Competitors and, at any time between 10 and 15
   *                  seconds later, 'VSC' on the FIA light panels will change to
   *                  green." The window is drawn at random INSIDE that range on
   *                  purpose — a driver must not be able to time the restart —
   *                  so the announcement may say a green is coming and must not
   *                  say when.
   *   `unlapping`    Art. 55.14 / B5.13.4c. "LAPPED CARS MAY NOW OVERTAKE", and
   *                  the safety car returns to the pits at the end of the
   *                  FOLLOWING lap — so this phase is itself an announcement
   *                  that the restart is one lap away.
   *   `sc-in`        Art. 55.12 / B5.13.5c. "SAFETY CAR IN THIS LAP". From the
   *                  moment its lights go out the leader dictates the pace
   *                  (Art. 55.15 / B5.13.6).
   *   `hold-line`    Art. 55.8 / B5.13.2c. Green has been shown but no car may
   *                  overtake "until they pass the Line for the first time after
   *                  the Safety Car has entered the Pit Entry Road" — which is
   *                  per-car, so `CarEntry.holdUntilLine` is the individual
   *                  truth and this is the session-wide one.
   *
   * `none` covers both a green track and a neutralisation that is still running
   * with no end called yet.
   */
  get endingPhase(): 'none' | 'vsc-ending' | 'unlapping' | 'sc-in' | 'hold-line' {
    if (this.neutralisation === 'vsc') {
      return this.vscGreenIn >= 0 ? 'vsc-ending' : 'none';
    }
    if (this.neutralisation === 'safety-car') {
      if (this.scPhase === 'waving-lapped') return 'unlapping';
      if (this.scPhase === 'in-this-lap') return 'sc-in';
      return 'none';
    }
    // Green, but the field is still under Art. 55.8 until each car has crossed
    // the Line. `scPhase` stays at `restart` until the next deployment resets it,
    // so the hold has to be read off the cars rather than off the phase alone.
    return this.scPhase === 'restart' && this.holdingLine ? 'hold-line' : 'none';
  }

  /**
   * Whether any car is still under the Art. 55.8 no-overtaking obligation.
   *
   * Written by `update` rather than derived on read, because deriving it means
   * walking the field and this is read by the HUD every frame.
   */
  private holdingLine = false;

  /** The stewards, once a session has started. */
  get stewards(): Stewards | null {
    return this.stewardsBench;
  }

  private readonly pitRoad: PitLaneGeometry;

  constructor(track: TrackSpline, rng?: () => number) {
    this.track = track;
    this.pitRoad = pitLaneGeometry(track.def, track.length);
    this.safetyCar = new SafetyCar(track);
    // Deterministic by default: a replayed race must neutralise identically.
    this.rng = rng ?? (() => 0.5);
    for (let i = 0; i < MARSHAL_SECTORS; i++) this.sectorFlags.push('green');
  }

  /**
   * Reports a car-to-car contact to the stewards.
   *
   * The engine's contact solver calls this at the moment of the hit. It is a
   * report and not a decision: nothing is judged until the bench has had the
   * better part of a lap to look at it.
   */
  reportContact(a: CarEntry, b: CarEntry, severity: number, sessionTime: number): void {
    this.stewardsBench?.reportContact(a, b, severity, sessionTime);
  }

  reset(): void {
    this.stewardsBench?.reset();
    for (let i = 0; i < MARSHAL_SECTORS; i++) this.sectorFlags[i] = 'green';
    this.sessionFlag = 'green';
    this.neutralisation = 'none';
    this.vscTargetMs = 0;
    this.neutralisedScale = 0;
    this.neutralisationTimer = 0;
    this.raceFinished = false;
    this.messages.length = 0;
    this.scPhase = 'none';
    this.safetyCar.reset();
    this.scScrambleS = 0;
    this.lappedCarsWaved = false;
    this.pitExitClosed = false;
    this.pitEntryClosed = false;
    this.lowVisibility = false;
    this.scWaveLap = -1;
    this.vscGreenIn = -1;
    this.stoppages = 0;
    this.stoppedOrder.length = 0;
    this.inspected.clear();
  }

  /** How many marshalling sectors the lap is divided into. */
  get marshalSectorCount(): number {
    return MARSHAL_SECTORS;
  }

  /** Distance along the lap at which marshalling sector `i` begins, metres. */
  marshalSectorStartS(i: number): number {
    return (i / MARSHAL_SECTORS) * this.track.length;
  }

  /**
   * What the marshal post covering this sector is displaying.
   *
   * The local flag wins over the neutralisation boards, because that is what the
   * posts actually do: the incident keeps its waved yellows while the rest of the
   * circuit shows SC or VSC. Everything the player sees — the coloured circuit
   * map, the trackside panels and the HUD banner — reads from this one function,
   * so they cannot drift apart.
   */
  signalForSector(i: number): FlagSignal {
    if (this.sessionFlag === 'red') return 'red';
    const local = this.sectorFlags[((i % MARSHAL_SECTORS) + MARSHAL_SECTORS) % MARSHAL_SECTORS];
    if (local === 'yellow' || local === 'double-yellow' || local === 'red') return local;
    if (this.neutralisation === 'safety-car') return 'safety-car';
    if (this.neutralisation === 'vsc') return 'vsc';
    // The safety car has gone in but the race is not green yet. "As the Safety
    // Car is approaching the Pit Entry Road the SC boards will be withdrawn
    // and ... as the leader approaches the Line the yellow flags will be
    // withdrawn" — B5.13.6 / Art. 55.15. Two withdrawals, and between them the
    // posts show a yellow and no SC board, which is this line.
    if (this.neutralisation === 'sc-ending') return 'yellow';
    if (this.sessionFlag === 'chequered') return 'chequered';
    return 'green';
  }

  /** What the posts are displaying at a distance along the lap. */
  signalAt(s: number): FlagSignal {
    return this.signalForSector(this.sectorIndexAt(s));
  }

  /**
   * The worst signal anywhere between two distances along the lap.
   *
   * This is how a timing sector gets a colour: a timing sector spans several
   * marshalling sectors, and the one that matters is the worst of them. Handles
   * a range that wraps the start/finish line, which sector 3 always does not but
   * a caller might.
   */
  signalBetween(fromS: number, toS: number): FlagSignal {
    const len = this.track.length;
    const first = this.sectorIndexAt(fromS);
    const last = this.sectorIndexAt((toS - 1e-3 + len) % len);
    let worst: FlagSignal = this.signalForSector(first);
    for (let i = first; i !== last; ) {
      i = (i + 1) % MARSHAL_SECTORS;
      worst = worseSignal(worst, this.signalForSector(i));
    }
    return worst;
  }

  /** Marshalling sector index for a distance along the lap. */
  sectorIndexAt(s: number): number {
    const f = (s / this.track.length) * MARSHAL_SECTORS;
    const i = Math.floor(f) % MARSHAL_SECTORS;
    return i < 0 ? i + MARSHAL_SECTORS : i;
  }

  /** Flag a car approaching `s` must obey. */
  flagAt(s: number): FlagState {
    if (this.sessionFlag === 'red' || this.sessionFlag === 'chequered') return this.sessionFlag;
    return this.sectorFlags[this.sectorIndexAt(s)];
  }

  /** True when overtaking is forbidden at this point on the track. */
  overtakingBannedAt(s: number): boolean {
    if (this.neutralisation !== 'none') return true;
    const f = this.flagAt(s);
    return f === 'yellow' || f === 'double-yellow' || f === 'red';
  }

  /**
   * How hard a driver at `s` must lift, 0 = green, 1 = single yellow,
   * 2 = double yellow.
   *
   * The two are genuinely different instructions and the regulations spell out
   * the difference. Single waved yellow: "reduce their speed and be prepared to
   * change direction ... expected to have braked earlier and/or discernibly
   * reduced speed in the relevant marshalling sector" (2025 Art. 26.1a / 2026
   * Art. B1.8.4a; ISC Appendix H Art. 2.5.5b — the hazard is BESIDE or partly
   * on the track). Double waved yellow: "reduce your speed significantly ...
   * and be prepared to change direction or stop" (Art. 26.1b / B1.8.4b;
   * Appendix H 2.5.5b — the hazard is wholly or partly BLOCKING the track, or
   * there are marshals on it).
   *
   * Note that neither carries a published numeric lift. The standard is
   * qualitative and judged by the stewards; the only quantitative obligation in
   * the whole yellow-flag regime is the FIA ECU minimum time, and that applies
   * only to a double yellow inside a safety car or VSC period (Art. 26.1c /
   * B1.8.4c). The lift factors used by the AI are therefore a modelling choice,
   * not a regulation, and are documented as such where they are applied.
   */
  yellowLevelAt(s: number): 0 | 1 | 2 {
    const f = this.flagAt(s);
    if (f === 'double-yellow' || f === 'red') return 2;
    if (f === 'yellow') return 1;
    return 0;
  }

  /**
   * May this car enter the pit lane right now?
   *
   * Two separate rules, commonly conflated and commonly got wrong:
   *
   * 1. The pit lane is NOT closed by a neutralisation. There is no article in
   *    the 2024, 2025 or 2026 regulations that closes it as a consequence of a
   *    safety car — the closed-pits-under-safety-car regime is historic (2007-08)
   *    and has no current basis. What the regulations actually say is a
   *    restriction on the PURPOSE: "no F1 Car may enter the pits whilst the
   *    Safety Car is deployed unless it is for the purpose of changing tyres"
   *    (Art. 55.12 / B5.13.3), and identically for the VSC (Art. 56.4 /
   *    B5.12.3). So a free stop is legal and a drive-through-for-the-sake-of-it
   *    is not.
   *
   * 2. The Race Director MAY close the pit entry in exceptional circumstances,
   *    and then only essential and entirely evident repairs may be carried out
   *    (Art. 34.15 / B1.6.4). That is a real closure, and breaching it is a
   *    Stop-and-Go.
   */
  mayEnterPitLane(forTyres: boolean, forRepairs: boolean): boolean {
    if (this.pitEntryClosed) return forRepairs;
    if (this.neutralisation !== 'none') return forTyres || forRepairs;
    return true;
  }

  /**
   * Files a bulletin.
   *
   * `detail` is optional and defaults to the official feed, which is what every
   * session-wide flag and neutralisation message is. Anything the pit wall owns
   * has to say so, and anything race control would word as an incident carries
   * the four fields it words it with.
   */
  log(
    text: string, severity: RaceControlMessage['severity'], time: number, carIndex = -1,
    detail: MessageDetail = {},
  ): void {
    this.messages.push({
      time, text, severity, carIndex,
      feed: detail.feed ?? 'race-control',
      notice: detail.notice,
      team: detail.team,
    });
    if (this.messages.length > RaceControlManager.MAX_MESSAGES) this.messages.shift();
  }

  // =========================================================================
  // Per-step evaluation
  // =========================================================================

  /**
   * Updates flags from the current state of the field, then evaluates each car
   * for infractions.
   *
   * Called once per physics step by the race engine. Everything here is O(cars)
   * with no allocation.
   */
  update(
    dt: number,
    cars: CarEntry[],
    standings: readonly CarEntry[],
    sessionTime: number,
    isRace: boolean,
    wetness = 0,
    debris?: DebrisField,
  ): void {
    this.wetness = wetness;
    this.updateIncidentFlags(cars, sessionTime, debris);
    this.updateNeutralisation(dt, cars, standings, sessionTime, isRace);
    if (isRace) this.checkNeutralisedOvertaking(cars, sessionTime);

    let holding = false;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.retired) continue;
      if (car.holdUntilLine) holding = true;
      this.checkTrackLimits(car, i, sessionTime, isRace);
      this.checkPitLaneSpeed(car, i, sessionTime, isRace);
      if (isRace) this.checkPitExitLine(car, i, sessionTime);
      this.checkNeutralisationDelta(car, i, dt, sessionTime);
      if (isRace && car.isPlayer) this.checkBlueFlags(car, cars, sessionTime);
    }
    // Art. 55.8 / B5.13.2c, folded once per step so `endingPhase` — which the
    // HUD reads every frame — is a field read rather than a walk of the field.
    this.holdingLine = holding;

    // LAST, and after the per-car loop on purpose: `offTrackNow` is written by
    // `checkTrackLimits` and the stewards read it as their definition of having
    // left the track, so the two must be looking at the same step.
    if (this.stewardsBench === null) {
      this.stewardsBench = new Stewards(this.track, cars.length, this.stewardsWire);
    }
    this.stewardsBench.update(cars, sessionTime, isRace, this.neutralisation !== 'none');
  }

  // =========================================================================
  // The stewards' end of the wire
  // =========================================================================

  /**
   * How the bench speaks to the outside world.
   *
   * Two methods, and both of them end in machinery that already existed: a
   * bulletin on the race-control feed, and a penalty on a car. There is
   * deliberately no new channel to the HUD — a verdict is a `RaceNotice` with a
   * `status` the alert renderer already recognises as a decision, so it reaches
   * the segmented penalty banner without a line of presentation code being
   * touched.
   *
   * The one requirement that is easy to get wrong: `carIndex` must be the car
   * the decision is ABOUT. The old contact bulletin passed -1, which is why it
   * could never render as anything but a note.
   */
  private readonly stewardsWire = {
    file: (
      text: string, severity: RaceControlMessage['severity'], time: number,
      carIndex: number, notice: StewardsNotice,
    ): void => {
      this.log(text, severity, time, carIndex, { notice });
    },
    penalise: (
      car: CarEntry, seconds: 5 | 10, offence: Offence, where: string, time: number,
    ): void => {
      this.issueTimePenalty(car, seconds, offence, where, time);
    },
  };

  /**
   * Imposes a time penalty and announces it.
   *
   * Art. B1.9.5a and B1.9.5b. The seconds go onto `penaltySeconds` here, at the
   * moment of the decision, rather than at the flag — because that is when the
   * driver starts carrying them, and because the timing tower has to be able to
   * show a held penalty against a car that is still on the road. Serving the
   * penalty in the pit lane takes them off again (`CarEntry.servePenaltyInBox`);
   * not serving it leaves them on, and `classifiedTime` charges them at the end.
   */
  issueTimePenalty(
    car: CarEntry, seconds: 5 | 10, offence: Offence, where: string, sessionTime: number,
  ): void {
    const kind: PenaltyKind = seconds === 10 ? 'time-10s' : 'time-5s';
    car.penalties.push({
      kind,
      reason: offence + (where ? ' at ' + where : ''),
      lap: car.lap, timeS: seconds, served: false,
    });
    car.penaltySeconds += seconds;
    this.log(
      car.driver.code + ' — ' + seconds + ' second time penalty, ' + offence.toLowerCase(),
      'critical', sessionTime, car.index,
      { notice: {
        parties: [car.driver.code], where,
        offence, status: seconds + ' SECOND TIME PENALTY',
      } },
    );
  }

  /**
   * Raises and clears yellows based on where stopped or off-track cars are.
   *
   * A yellow is triggered by a car that is off the racing surface and slow, or
   * stationary on it — which is exactly the condition marshals react to, and it
   * means yellows appear as a consequence of incidents rather than being
   * scripted.
   */
  private updateIncidentFlags(
    cars: CarEntry[], sessionTime: number, debris?: DebrisField,
  ): void {
    // Clear to green, then re-raise. Cheap at 20 sectors and avoids stale flags.
    for (let i = 0; i < MARSHAL_SECTORS; i++) {
      if (this.sectorFlags[i] !== 'red') this.sectorFlags[i] = 'green';
    }

    let incidents = 0;
    for (const car of cars) {
      // A car knocked out of qualifying is parked in its garage, which is off
      // the road and in nobody's way.
      if (car.inPitLane || car.sittingOut) continue;

      // What, if anything, is this car giving the marshals to signal?
      //
      // A RETIREMENT signals whatever its RECOVERY needs, for exactly as long
      // as the recovery takes, and the recovery is a real operation rather than
      // a stopwatch — see `Recovery.ts`. Two consequences, and they are the two
      // halves of the reported defect:
      //
      //   The flag comes down when the CAR GOES, not on a timer that runs
      //   independently of it. Twenty-two seconds after a car stopped on the
      //   racing line the sector used to go green with the car still on the
      //   racing line, because the flag was reading a clock that had nothing to
      //   do with whether a crane had been anywhere near it.
      //
      //   A double yellow means people are on or beside the road. That is the
      //   Appendix H distinction (Art. 2.5.5b) and it is now the literal
      //   condition: a recovery inside the working clearance shows double
      //   yellows for its duration, one behind the barriers shows a single. A
      //   car that speared deep into a gravel trap does not put a third of the
      //   lap under double yellows for two minutes, and it does not go green
      //   while a tractor is still hooking it up either.
      //
      // A car that is merely OFF and slow gets a single yellow while it is
      // there and nothing once it has rejoined. It never counts toward a safety
      // car: treating every excursion as safety-car-worthy left the race
      // permanently neutralised, and with twenty cars there is almost always
      // somebody off.
      const halfWidth = this.track.halfWidthAt(car.s);
      const offTrack = Math.abs(car.lateral) > halfWidth + 1.0;
      let severity: FlagState | null = null;
      // True while this car is the one the boards are out for BECAUSE it has
      // stopped where the others are racing — the wording of the message, below,
      // has to say which of the two things happened.
      let blockingTrack = false;
      if (car.retired) {
        severity = car.recovery.signal;
        if (car.recovery.warrantsNeutralisation) incidents++;
        blockingTrack = !offTrack && severity !== null;
      } else if (offTrack) {
        if (car.physics.speedMs < STOPPED_SPEED_MS) severity = 'yellow';
      } else if (car.waitingOnGrid) {
        // Slow away. One yellow behind it, and the race goes on.
        if (car.stuckTimer > STOPPED_ON_TRACK_FLAG_S) severity = 'yellow';
      } else if (car.stuckTimer > STOPPED_ON_TRACK_FLAG_S) {
        // A CAR STANDING ON THE RACING SURFACE. The comment at the top of this
        // method has always said a yellow is raised for a car "off the racing
        // surface and slow, OR STATIONARY ON IT", and the second half of that
        // sentence was never written: the branch above tested `offTrack && slow`
        // and a car parked on the racing line produced no flag, no message and
        // no incident at all. Twenty cars then queued up behind it — measured at
        // Monza and Monaco, 0 of the field still moving four minutes later, see
        // `npm run probe:blockage`.
        //
        // Double waved yellow, not single. That is the literal Appendix H
        // distinction: single for "a hazard beside or partly on the track"
        // (Art. 2.5.5b; 2025 Art. 26.1a / 2026 Art. B1.8.4a), double for one
        // "wholly or partly blocking the track" (Art. 2.5.5b; Art. 26.1b /
        // B1.8.4b). A car standing on the road is the second.
        //
        // And it counts as an incident, which is what neutralises the race.
        // Art. 56.1a / B5.12 deploys the VSC exactly when "double waved yellow
        // flags are needed on any section of track and Competitors or officials
        // may be in danger" — the cars have to be slowed down before anyone can
        // be sent to move it. The excursion case above is deliberately NOT
        // counted and still is not: somebody is always running wide somewhere,
        // and nobody has to walk out for it.
        severity = 'double-yellow';
        blockingTrack = true;
        incidents++;
      }

      if (severity !== null) {
        const sec = this.sectorIndexAt(car.s);
        // The incident sector and the one before it — drivers need warning
        // before they arrive, which is the whole point of a yellow.
        const prev = (sec + MARSHAL_SECTORS - 1) % MARSHAL_SECTORS;
        this.raiseFlag(sec, severity);
        this.raiseFlag(prev, severity);

        if (!car.yellowRaised) {
          car.yellowRaised = true;
          const where = (this.track.cornerNameAt(car.s) || 'track sector ' + (sec + 1));
          // `either`: race control notes a stranger's excursion and raises the
          // flag; the pit wall reacts when the car in the gravel is one of
          // yours. The player's own principal has no business narrating a
          // rival's off, and that is exactly what he was doing.
          this.log(
            blockingTrack
              ? 'Double waved yellow — ' + car.driver.code + ' stopped on track at ' + where
              : car.waitingOnGrid ? 'Yellow flag — ' + car.driver.code + ' slow away'
                : 'Yellow flag — ' + car.driver.code + ' off at ' + where,
            blockingTrack ? 'critical' : 'warning', sessionTime, car.index,
            {
              feed: 'either',
              notice: {
                parties: [car.driver.code],
                where: where.toUpperCase(),
                offence: blockingTrack ? 'CAR STOPPED ON TRACK' : car.waitingOnGrid ? 'SLOW AWAY' : 'CAR OFF TRACK',
                status: blockingTrack ? 'DOUBLE WAVED YELLOW' : 'YELLOW FLAG',
              },
              team: { kind: 'off', corner: where, hit: '', heavy: severity !== 'yellow' },
            },
          );
        }
      } else if (car.yellowRaised) {
        car.yellowRaised = false;
      }
    }

    // --- Debris on the racing surface --------------------------------------
    //
    // A yellow, at the post covering it and the one before, for exactly as long
    // as it takes somebody to walk out and pick it up. That is the sequence a
    // televised race shows a dozen times a season, and modelling it is the only
    // thing that makes bodywork on the road TEMPORARY without inventing a
    // lifetime for it — the flag goes out because the carbon is there, and the
    // carbon goes because the flag brought marshals to it.
    //
    // Deliberately NOT counted toward `activeIncidents`. That counter decides
    // whether to deploy a safety car, and the article that deploys one (2025
    // Art. 55.3 / 2026 Art. B5.13.1) is about people in immediate physical
    // danger. A marshal collecting an endplate under a local yellow is the
    // routine alternative to that, not an instance of it, and wiring debris
    // into it would neutralise a race for every piece of carbon on the circuit.
    if (debris) {
      for (const pile of debris.piles) {
        const signal = pile.signal;
        if (signal === null) continue;
        const sec = this.sectorIndexAt(pile.s);
        this.raiseFlag(sec, signal);
        this.raiseFlag((sec + MARSHAL_SECTORS - 1) % MARSHAL_SECTORS, signal);
      }
    }

    this.activeIncidents = incidents;
  }

  /** The most race control may do about an accident. Flags always come out. */
  mostSevere: 'safety-car' | 'vsc' | 'none' = 'safety-car';

  /** Number of cars currently causing a yellow. Drives SC/VSC decisions. */
  activeIncidents = 0;

  private raiseFlag(sector: number, state: FlagState): void {
    const cur = this.sectorFlags[sector];
    if (cur === 'red') return;
    // Never downgrade a double yellow to a single.
    if (cur === 'double-yellow' && state === 'yellow') return;
    this.sectorFlags[sector] = state;
  }

  /**
   * Decides whether to neutralise the race, and runs the procedure.
   *
   * The choice between the two is the regulation's own: the VSC is "used when
   * double waved yellow flags are needed on any section of track and Competitors
   * or officials may be in danger, but the circumstances are not such as to
   * warrant use of the Safety Car" (2025 Art. 56.1a / 2026 Art. B5.12), and the
   * safety car is used "only if Competitors or officials are in immediate
   * physical danger on or near the track but the circumstances are not such as
   * to necessitate suspending" the session (Art. 55.3 / B5.13.1). So: a stopped
   * car somewhere fast, or more than one, is immediate physical danger and gets
   * the full safety car; a single car in a safe place gets the VSC.
   */
  private updateNeutralisation(
    dt: number,
    cars: CarEntry[],
    standings: readonly CarEntry[],
    sessionTime: number,
    isRace: boolean,
  ): void {
    if (!isRace) {
      // In practice and qualifying, incidents produce yellows but never a
      // safety car — sessions are red-flagged instead.
      this.neutralisation = 'none';
      this.scPhase = 'none';
      this.safetyCar.reset();
      return;
    }

    if (this.neutralisation === 'red-flag') {
      this.redTimer = Math.max(0, this.redTimer - dt);
      return;
    }
    const reason = this.reasonToStop(cars, standings);
    if (reason) {
      this.beginNeutralisationPeriod(cars);
      this.stopRace(reason, standings, sessionTime);
      return;
    }
    if (this.neutralisation === 'safety-car' || this.neutralisation === 'sc-ending') {
      this.runSafetyCar(dt, cars, standings, sessionTime);
      return;
    }
    // Still driving itself back down the pit lane after the period has ended.
    // The renderer is drawing it, so it has to keep moving.
    if (this.safetyCar.visible) {
      this.safetyCar.advance(dt, 0, this.track.def.pitLane.lateralOffsetM);
    }
    if (this.neutralisation === 'vsc') {
      this.runVirtualSafetyCar(dt, sessionTime);
      return;
    }

    if (this.activeIncidents === 0 || this.mostSevere === 'none') return;

    // A stranded car in a fast place is more dangerous than one in a
    // gravel trap, so the response escalates with where the incident is.
    let dangerous = false;
    for (const car of cars) {
      if (!car.retired || car.recovered) continue;
      const halfWidth = this.track.halfWidthAt(car.s);
      const nearTrack = Math.abs(car.lateral) < halfWidth + RECOVERY_TRACKSIDE_M;
      const fastHere =
        this.track.targetSpeed[this.track.indexAt(car.s)] > RECOVERY_FAST_SECTION_MS;
      // A crane counts as being near the track wherever the car is. The jib
      // swings over the circuit and the tractor is driven in through a gate, so
      // the working area is the road itself however deep in the gravel the car
      // ended up — and doing that at the end of a straight is the "immediate
      // physical danger ... on or near the track" the safety car exists for
      // (Art. 55.3 / B5.13.1) rather than the lesser case the VSC covers.
      if (fastHere && (nearTrack || car.recovery.method === 'crane')) dangerous = true;
    }

    // The test is DANGER, not a head count. A safety car is for "immediate
    // physical danger on or near the track" (Art. 55.3 / B5.13.1); the VSC is
    // for when double yellows are needed and "the circumstances are not such as
    // to warrant use of the Safety Car" (Art. 56.1a / B5.12). Two cars parked
    // in gravel traps on opposite sides of the circuit are two VSC situations,
    // not a safety car — and treating them as one meant a field that crashes
    // often spent a third of the race behind a safety car that the regulations
    // would never have deployed.
    if (this.mostSevere !== 'vsc' && (dangerous || this.activeIncidents >= 3)) {
      this.deploySafetyCar(cars, sessionTime);
    } else {
      this.deployVirtualSafetyCar(cars, sessionTime);
    }
  }

  // -------------------------------------------------------------------------
  // Virtual safety car — Art. 56 / B5.12
  // -------------------------------------------------------------------------

  /** Laps in this race. */
  raceLaps = Infinity;
  /** Whether races are stopped at all. A staged moment has its own idea of what happens after a crash. */
  redFlags = true;
  /** How often this race has been stopped, and the order it was in when it was. */
  stoppages = 0;
  readonly stoppedOrder: number[] = [];
  private redTimer = 0;
  private readonly inspected = new Set<number>();

  /** The field has slowed down and everybody who could get back has: they can be lined up again. */
  get readyToRestart(): boolean { return this.neutralisation === 'red-flag' && this.redTimer <= 0; }

  /**
   * Why the race has to be stopped, or null. Only where a safety car would not
   * do: the road is blocked, or a barrier has to be mended before anybody may
   * pass it at speed.
   */
  private reasonToStop(cars: readonly CarEntry[], standings: readonly CarEntry[]): string | null {
    if (!this.redFlags || this.mostSevere !== 'safety-car' || this.raceFinished || this.stoppages >= MOST_STOPPAGES) return null;
    const lead = standings[0];
    if (!lead || lead.lap < 1 || this.raceLaps - lead.lap < RED_LAPS_LEFT) return null;
    let onRoad = 0;
    let broken: CarEntry | null = null;
    for (const car of cars) {
      if (!car.retired || car.recovered || car.inPitLane || car.sittingOut) continue;
      if (Math.abs(car.lateral) < this.track.halfWidthAt(car.s) + 1) onRoad++;
      if (this.inspected.has(car.index)) continue;
      this.inspected.add(car.index);
      if (car.wreckSeverity >= HEAVY_WRECK && this.rng() < BARRIER_CHANCE) broken = car;
    }
    if (onRoad >= BLOCKED_CARS) return 'the track is blocked';
    return broken ? 'barrier repairs at ' + (this.track.cornerNameAt(broken.s) || 'the scene of the accident') : null;
  }

  private stopRace(reason: string, standings: readonly CarEntry[], sessionTime: number): void {
    this.stoppages++;
    this.stoppedOrder.length = 0;
    for (const c of standings) this.stoppedOrder.push(c.index);
    this.neutralisation = 'red-flag';
    this.scPhase = 'none';
    this.safetyCar.reset();
    this.lappedCarsWaved = false;
    this.pitExitClosed = false;
    this.redTimer = RED_SLOW_S;
    this.vscTargetMs = VSC_PACE_MS;
    this.neutralisedScale = VSC_PACE_SCALE;
    this.vscGreenIn = -1;
    this.redFlag(reason, sessionTime);
  }

  /** The slow lap to the grid. Nobody races, and nothing is judged. */
  beginFormation(sessionTime: number): void {
    this.neutralisation = 'formation';
    this.vscTargetMs = VSC_PACE_MS;
    this.neutralisedScale = VSC_PACE_SCALE;
    this.log('Formation lap', 'info', sessionTime);
  }

  /** Everybody is on the grid. */
  lineUp(cars: readonly CarEntry[], sessionTime: number): void {
    const stopped = this.sessionFlag === 'red';
    this.neutralisation = 'none';
    this.scPhase = 'none';
    this.safetyCar.reset();
    this.vscTargetMs = 0;
    this.neutralisedScale = 0;
    this.lappedCarsWaved = false;
    this.confirmedOrder = [];
    for (const car of cars) {
      car.holdUntilLine = false;
      car.mustUnlap = false;
      car.cedePositionTo = -1;
      car.yellowRaised = false;
      car.deltaSectorIndex = -1;
      car.deltaSectorTime = 0;
      car.deltaSectorPartial = true;
    }
    if (!stopped) return;
    this.sessionFlag = 'green';
    this.sectorFlags.fill('green');
    this.log('Race to be restarted from the grid', 'info', sessionTime);
  }

  /** Moved before the lights went out. */
  jumpStart(car: CarEntry, sessionTime: number): void {
    this.issueTimePenalty(car, 5, 'JUMP START', 'the grid', sessionTime);
  }

  private deployVirtualSafetyCar(cars: CarEntry[], sessionTime: number): void {
    this.beginNeutralisationPeriod(cars);
    this.neutralisation = 'vsc';
    this.vscTargetMs = VSC_PACE_MS;
    this.neutralisedScale = VSC_PACE_SCALE;
    this.neutralisationTimer = 30;
    this.vscGreenIn = -1;
    // The message and the panels are both part of the procedure: "the message
    // 'VSC DEPLOYED' will be sent to all Competitors [and] all FIA light panels
    // will display 'VSC'" — Art. 56.2 / B5.12.1.
    this.log('VSC DEPLOYED', 'warning', sessionTime);
  }

  private runVirtualSafetyCar(dt: number, sessionTime: number): void {
    // Already ending: count down the 10-to-15 second window to the green.
    if (this.vscGreenIn >= 0) {
      this.vscGreenIn -= dt;
      if (this.vscGreenIn <= 0) {
        this.neutralisation = 'none';
        this.vscTargetMs = 0;
        this.neutralisedScale = 0;
        this.vscGreenIn = -1;
        this.log('GREEN FLAG — VSC ended', 'info', sessionTime);
      }
      return;
    }

    this.neutralisationTimer -= dt;
    if (this.neutralisationTimer > 0 || this.activeIncidents > 0) return;

    // "the message 'VSC ENDING' will be sent to all Competitors and, at any time
    // between 10 and 15 seconds later, 'VSC' on the FIA light panels will change
    // to green" — Art. 56.7 / B5.12.4. The delay is drawn inside the window
    // rather than fixed, because the whole point of the window is that a driver
    // cannot time the restart.
    this.vscGreenIn = VSC_ENDING_MIN_S + this.rng() * (VSC_ENDING_MAX_S - VSC_ENDING_MIN_S);
    this.log('VSC ENDING', 'warning', sessionTime);
  }

  // -------------------------------------------------------------------------
  // Safety car — Art. 55 / B5.13
  // -------------------------------------------------------------------------

  /**
   * A new neutralisation. Everything that is counted per period starts again.
   *
   * A driver's delta record does NOT start again — `deltaBreaches` and
   * `deltaPeriodsPenalised` are the history the escalation is chosen from, and a
   * driver who was under the delta in the last safety car period and is under it
   * again in this one is precisely the case the article's four-item menu is for.
   * What starts again is the once-per-period cap.
   */
  private beginNeutralisationPeriod(cars: CarEntry[]): void {
    for (const car of cars) {
      car.deltaPenalisedThisPeriod = false;
      car.deltaSectorTime = 0;
      car.deltaSectorIndex = -1;
      car.deltaSectorPartial = true;
    }
  }

  private deploySafetyCar(cars: CarEntry[], sessionTime: number): void {
    this.beginNeutralisationPeriod(cars);
    this.neutralisation = 'safety-car';
    this.scPhase = 'deploying';
    this.vscTargetMs = SC_PACE_MS;
    this.neutralisedScale = SC_PACE_SCALE;
    this.scTimer = SC_MIN_BUNCH_S;
    this.scScrambleS = 0;
    this.lappedCarsWaved = false;
    this.scWaveLap = -1;
    this.pitExitClosed = false;
    this.scToEntryM = Infinity;

    // The car leaves its garage and runs down the pit lane. Everything the
    // drivers see happens NOW and not when it arrives: "the message 'SAFETY CAR
    // DEPLOYED' will be sent to all Competitors, all FIA light panels will
    // display 'SC', all marshal's posts will display waved yellow flags and 'SC'
    // boards, and the Safety Car will join the track with its orange lights
    // illuminated regardless of where the leader is" — B5.13.1 / Art. 55.4 and
    // 55.6. One sentence, and the order inside it is the order here.
    this.safetyCar.scramble();

    this.log('SAFETY CAR DEPLOYED', 'critical', sessionTime);

    // Ten car lengths, or twenty if the Race Director declares low visibility.
    //
    // New for 2026 and with no 2025 equivalent: "at the Race Director's sole
    // discretion the maximum allowable gap ... may be increased to twenty (20)
    // car lengths", announced with its own message (Art. B5.13.2b). Spray
    // behind a car in standing water is the reason the discretion exists, so
    // heavy rain is what triggers it here.
    this.lowVisibility = this.wetness > 0.65;
    this.maxQueueGapM = CAR_LENGTH_M *
      (this.lowVisibility ? SC_MAX_GAP_CAR_LENGTHS_LOW_VIS : SC_MAX_GAP_CAR_LENGTHS);
    if (this.lowVisibility) {
      this.log('LOW VISIBILITY — MAXIMUM GAP TWENTY CAR LENGTHS', 'warning', sessionTime);
    }
  }

  /**
   * Runs the safety car through its phases.
   *
   * Every transition below is a specific instruction in the regulations, and
   * each one changes what the drivers are required to do — which is why the
   * phases exist rather than a single timer.
   */
  private runSafetyCar(
    dt: number,
    cars: CarEntry[],
    standings: readonly CarEntry[],
    sessionTime: number,
  ): void {
    this.scTimer -= dt;

    const leader = standings.length > 0 ? standings[0] : null;
    const sc = this.safetyCar;

    // Where it runs: off the racing line, on the pit-lane side of the road, so
    // the queue behind it is legible and so it is already on the correct side
    // when it peels into the entry road.
    const pitSign = Math.sign(this.track.def.pitLane.lateralOffsetM) || -1;
    const before = sc.s;
    sc.advance(
      dt,
      this.safetyCarPaceMs(leader, standings),
      SafetyCar.runningLine(this.track.halfWidthAt(sc.s), pitSign),
    );
    if (sc.onTrack) {
      let travelled = sc.s - before;
      if (travelled < -this.track.length * 0.5) travelled += this.track.length;
      this.scToEntryM -= travelled;
    }

    switch (this.scPhase) {
      case 'deploying': {
        // The car is running down the pit lane. The field is already
        // neutralised — the boards and the message went out with the order, and
        // that is the sentence's own order in B5.13.1 — so nothing here is
        // waiting for the car to arrive.
        //
        // WHEN IT PULLS OUT. It is released so that it picks the leader up:
        // held at the exit line with its lights on until the leader is close
        // enough behind that it will come out in front of them and be caught
        // within a few seconds. That timing is the Race Director's — B1.3.3e
        // gives them authority over "the use of the Safety Car" and B1.2.1j
        // appoints a driver to execute it — and it is what actually happens on
        // television.
        //
        // It is a MODELLING CHOICE and the regulation admits the other case:
        // the car "will join the track ... regardless of where the leader is"
        // (B5.13.1 / Art. 55.6), and when that picks up the wrong car the green
        // light on the safety car orders the cars between it and the leader past
        // (B5.13.4a / Art. 55.9). That remedy exists precisely because the
        // release is a judgement that can be got wrong. Simulating the judgement
        // being got RIGHT is both the common case and the one the player is
        // asking for — "the safety car should be in front of the leader" — and
        // it avoids inventing a second overtaking exemption to correct a mistake
        // this simulation need not make.
        //
        // The backstop is the regulation's own case, and it is why the phase
        // that follows still has to pick the leader up rather than assume it.
        this.scScrambleS += dt;
        const ready = sc.readyToJoin;
        const gapToExit = leader
          ? loopDelta(leader.s, this.track.def.pitLane.exitS, this.track.length)
          : -1;
        const leaderArriving = gapToExit >= 0 && gapToExit < SC_RELEASE_WINDOW_M;
        if ((ready && leaderArriving) || this.scScrambleS > SC_SCRAMBLE_BACKSTOP_S) {
          sc.join(leader ? leader.lap : 0);
          this.scPhase = 'picking-up';
        }
        return;
      }

      case 'picking-up': {
        // On the circuit with the orange lights on, waiting to be caught. The
        // phase ends when the leader is actually behind it — which is the first
        // half of the condition the regulation puts on the whole deployment:
        // "the Safety Car shall be used at least until the leader is behind it
        // and all remaining F1 Cars are queued behind them" (B5.13.5a /
        // Art. 55.10). The second half is `bunching`.
        if (!leader) return;
        this.showGreenLight(cars, leader);
        const toSafetyCar = loopDelta(leader.s, sc.s, this.track.length);
        // Bounded, and it has to be. If the backstop released the car with the
        // leader already past the pit exit, the leader has to come the whole way
        // round to get behind it — at a closing rate of a fraction of the
        // neutralised pace, because the safety car is crawling to be caught.
        // Measured at Bahrain with no bound at all, a safety car deployed on lap
        // five was still picking the leader up at the chequered flag: it ate
        // sixteen minutes of a twenty-eight minute race and never came in.
        //
        // A minute and a half is longer than a neutralised lap at every circuit
        // in the game. Past it the next phase takes over, and the next phase
        // wants the same thing — B5.13.5a's condition is "the leader is behind
        // it AND all remaining F1 Cars are queued behind them", and `bunching`
        // tests both with an escape of its own.
        if ((toSafetyCar >= 0 && toSafetyCar <= this.maxQueueGapM * 3) ||
            sc.stationS > SC_MAX_PICKUP_S) {
          this.scPhase = 'bunching';
          this.scTimer = SC_MIN_BUNCH_S;
        }
        return;
      }

      case 'bunching': {
        // "The Safety Car ... shall be used at least until the leader is behind
        // it and all remaining cars are lined up behind them" —
        // Art. 55.10 / B5.13.5a.
        //
        // That is a CONDITION, and it used to be implemented as a 25-second
        // timer, which is a different rule with a different result. Measured on
        // a staged deployment at Monza the field was still strung out over
        // 590 metres a car when the safety car left this phase — it had spent
        // fifty seconds bunching a field that needed two laps, and then come in
        // and restarted a race that had never formed up. The condition below is
        // the sentence the regulation actually contains.
        //
        // AND IT LEAVES WHEN THE HAZARD HAS GONE, NOT WHEN A CLOCK SAYS SO.
        // `activeIncidents` is a count of `RecoveryOperation.warrantsNeutralisation`
        // — an operation that is not finished AND puts people or a recovery
        // vehicle where the racing cars run (see `src/race/Recovery.ts`). So the
        // safety car is called in by the marshals finishing, which is the direct
        // reading of the article that put it out there: it is deployed because
        // "Competitors or officials are in immediate physical danger on or near
        // the track" (B5.13.1 / Art. 55.3), and the moment nobody is, the reason
        // has gone. A crane that takes three minutes holds it for three minutes
        // and a car pushed behind a barrier in twenty seconds does not hold it
        // at all, and neither number is written down anywhere in this file.
        if (leader) this.showGreenLight(cars, leader);
        if (this.scTimer > 0 || this.activeIncidents > 0) return;
        if (!leader) return;
        if (!this.fieldFormedUp(standings) && this.scTimer > -SC_MAX_BUNCH_EXTRA_S) return;

        // Are there cars a lap or more down? If so they are told to unlap
        // themselves before the car comes in.
        if (this.countLappedCars(cars, leader) > 0) {
          this.waveLappedCarsPast(cars, leader, sessionTime);
        } else {
          for (const car of cars) car.mustUnlap = false;
          this.callSafetyCarIn(sessionTime);
        }
        return;
      }

      case 'waving-lapped': {
        // The pit exit is closed only while the train is actually there.
        //
        // The regulation is specific about when: the exit may be closed "while
        // these cars rejoin ... when the Safety Car and the line of cars are
        // approaching or passing the pit exit" (Art. 55.14 / B5.13.4c). Holding
        // it shut for the whole phase instead is a very different rule — it
        // pins a car that has finished its stop at the end of the lane for a
        // complete safety car lap, which at Bahrain was over two minutes and
        // pushed the field's lap-time spread past four minutes.
        this.pitExitClosed = this.queueNearPitExit();

        // "once the message 'LAPPED CARS MAY NOW OVERTAKE' has been sent ... the
        // Safety Car will return to the pits at the end of the following lap"
        // — Art. 55.14 final paragraph / B5.13.5b.
        const lapsSince = leader ? leader.lap - this.scWaveLap : 0;
        const allUnlapped = leader ? this.countLappedCars(cars, leader) === 0 : false;
        if (lapsSince >= SC_LAPS_AFTER_WAVE || allUnlapped) {
          // The pit exit reopens once they are back in the queue.
          this.pitExitClosed = false;
          for (const car of cars) car.mustUnlap = false;
          this.callSafetyCarIn(sessionTime);
        }
        return;
      }

      case 'in-this-lap': {
        // The safety car peels into the Pit Entry Road at the end of this lap.
        // From the moment the orange lights go out the leader dictates the pace
        // (Art. 55.15 / B5.13.6), which is what `queueGapLimitM` reads.
        //
        // WHAT THIS DOES NOT DO ANY MORE IS GO GREEN. It used to, right here,
        // the instant the safety car reached the pit entry — wherever on the lap
        // the leader happened to be. That is the VSC's rule applied to the
        // safety car, and it is exactly the difference the player reported:
        //
        //   "the vsc ending can happen whenever but safety car ends at the end
        //    of the lap"
        //
        // The regulation puts the green at a PLACE. "As the Safety Car is
        // approaching the Pit Entry Road the SC boards will be withdrawn and,
        // other than on the last lap of the TTCS, as the leader approaches the
        // Line the yellow flags will be withdrawn and a green flag and/or green
        // light panel will be displayed at the Line" (B5.13.6 final paragraph /
        // Art. 55.15 final paragraph). Two events, in that order, at two
        // different points on the lap — and the second one is at the Line.
        if (this.scToEntryM <= 0) {
          sc.returnToPits();
          this.scPhase = 'ending';
          // The SC boards come down with the car. The speed cap goes with them:
          // the thing the field was queued behind has gone and the leader is
          // now setting the pace, so there is nothing left to hold them to.
          //
          // `neutralisation` does NOT go to 'none'. The race is not green: the
          // yellows are still out, overtaking is still forbidden, and the pit
          // lane is still restricted to tyres. `'sc-ending'` is that state, and
          // it is why the enumeration has always had a fourth member.
          this.neutralisation = 'sc-ending';
          this.vscTargetMs = 0;
          this.neutralisedScale = 0;
          // "no driver may overtake another F1 Car on the track ... until they
          // pass the Line for the first time after the Safety Car has entered
          // the Pit Entry Road" — Art. 55.8 / B5.13.2c. Each car carries the
          // obligation individually until it has itself crossed the Line, and
          // this is the moment the article names.
          for (const car of cars) car.holdUntilLine = !car.retired;
          this.scGreenLap = leader ? leader.lap : -1;
          this.log('SAFETY CAR IN — track clear', 'warning', sessionTime);
        }
        return;
      }

      case 'ending': {
        // Waiting for the leader to reach the Line, which is where the green is
        // shown. "as the leader approaches the Line the yellow flags will be
        // withdrawn and a green flag and/or green light panel will be displayed
        // at the Line" — B5.13.6 / Art. 55.15.
        //
        // The backstop is the field being gone: with nobody circulating there is
        // no leader to approach anything, and a race cannot be left neutralised
        // for ever because the last car retired on the lap the safety car came
        // in.
        if (!leader) {
          this.greenAtTheLine(sessionTime);
          return;
        }
        const toLine = this.track.length - leader.s;
        if (toLine <= SC_GREEN_AT_LINE_M || leader.lap > this.scGreenLap) {
          this.greenAtTheLine(sessionTime);
        }
        return;
      }

      default:
        return;
    }
  }

  /**
   * The green flag at the Line, and the end of the safety car period.
   *
   * Not the end of every obligation: `holdUntilLine` is still set on every car
   * and is cleared individually as each one crosses, because "no driver may
   * overtake ... until they pass the Line for the first time" is a per-car
   * requirement (B5.13.2c / Art. 55.8). The leader is racing while a car half a
   * lap back still is not.
   */
  private greenAtTheLine(sessionTime: number): void {
    this.scPhase = 'restart';
    this.neutralisation = 'none';
    this.vscTargetMs = 0;
    this.neutralisedScale = 0;
    this.scGreenLap = -1;
    this.log('GREEN FLAG — green at the Line', 'info', sessionTime);
  }

  /**
   * How fast the safety car is going, m/s.
   *
   * TWO BUGS IN ONE CONSTANT. It used to be `SC_PACE_MS` — a flat 40 m/s — and
   * the field it was leading was held to `min(racingLineSpeed * 0.42, 40)`,
   * which at Monza is around 30. The safety car was therefore a third quicker
   * than the cars it was supposed to be bunching, and it drove away from them:
   * measured, the median form-up gap was 62m against a 56m limit at one seed
   * and 293m at the next, with 72-99% of samples over the ten-car-length limit
   * of Art. 55.7 / B5.13.2b. The queue could not form up because the front of
   * it was chasing something it could not catch.
   *
   * So the safety car runs the same profile the field runs — the same cap and
   * the same fraction of the racing line, so it slows for the same corners at
   * the same points, which is the whole reason a real safety car lap is 1.6 to
   * 2 times a racing one everywhere rather than only on the straights.
   *
   * And it waits. "The Safety Car ... shall be used at least until the leader
   * is behind it and all remaining cars are lined up behind them"
   * (Art. 55.10 / B5.13.5a) is a condition that cannot be satisfied by a car
   * driving away from the leader at the leader's own maximum speed, so while
   * the field is still bunching it backs off toward a crawl until the leader
   * has closed onto it. That is exactly what the real car does, and it is why
   * the first lap behind a safety car is the slowest one.
   *
   * IT WAITS FOR THE WHOLE FIELD, NOT FOR THE LEADER. That is the third bug and
   * the one that kept `validate:flags` red for as long as it has been. The crawl
   * used to end the moment the LEADER was within a few car lengths — but the
   * regulation's condition has two halves, and the second is "and all remaining
   * F1 Cars are queued behind them". Once the leader was aboard, the safety car
   * went to full pace, the leader went with it, and the nineteen cars strung out
   * over the rest of the lap were left to close a kilometre of road at the only
   * margin they are allowed — `SC_CATCHUP_MULT`, forty per cent over the queue
   * pace, which is about ten metres a second of closing speed. Measured at
   * Monza: a median form-up gap of 219m against a 56m limit, 88% of samples
   * over it, and a bunching phase that ran for 185 seconds and then gave up on
   * its own escape hatch without ever forming a queue.
   *
   * A real safety car does the opposite: it drives slowly for as long as it
   * takes, and the whole field concertinas onto it. So the crawl is now driven
   * by the LAST car in the queue rather than the first, and it lifts only as
   * that car closes. Slowing the front of a queue is the only thing that
   * shortens the back of it.
   */
  private safetyCarPaceMs(leader: CarEntry | null, standings: readonly CarEntry[]): number {
    const sc = this.safetyCar;
    this.leaderHoldsPace = false;
    if (!sc.onTrack) return 0;
    const line = this.track.targetSpeed[this.track.indexAt(sc.s)];
    // Never below the speed the cars behind are allowed to fall to. Waiting for
    // the back of the queue took it round Monaco's hairpin at 2 m/s; the cars
    // behind, holding station on it, were then retired as stopped on the track.
    const floor = Math.min(line, NEUTRAL_FLOOR_MS);
    const pace = Math.max(Math.min(line * SC_PACE_SCALE, SC_PACE_MS), floor);

    // Only while the queue is still forming. Once it has, the safety car sets
    // the pace and the field holds station on it.
    if (!leader) return pace;
    if (this.scPhase !== 'bunching' && this.scPhase !== 'picking-up') return pace;

    // How far back the queue reaches. Measured from the safety car to the car
    // furthest behind it that is still expected to join — which is every
    // running car except the ones a lap down, who are the next phase's problem
    // and are explicitly not required to be here (see `fieldFormedUp`).
    const len = this.track.length;
    let tail = 0;
    for (const car of standings) {
      if (car.retired || car.inPitLane) continue;
      if (car !== leader && this.isLapped(car, leader)) continue;
      let behind = loopDelta(car.s, sc.s, len);
      if (behind < 0) behind += len;
      if (behind > tail) tail = behind;
    }

    // The queue as it should be: every car at the gap it settles to, which is
    // well inside the limit. While the real one is longer than that, the safety
    // car waits. Waiting only down to the limit itself left the field hovering
    // on it, because from there everybody was doing the same speed.
    const limit = this.maxQueueGapM * Math.max(standings.length, 2);
    const want = limit * SC_QUEUE_TARGET_SHARE;
    let toLeader = loopDelta(leader.s, sc.s, len);
    if (toLeader < 0) toLeader += len;
    // Not only while it is being picked up: that phase gives up after three minutes, and a
    // leader still two kilometres back then hurried off and stretched the queue out again.
    this.leaderHoldsPace = toLeader > LEADER_HOLDS_UNTIL_M && tail - toLeader > want;
    const t = clamp01((tail - want) / limit);
    return Math.max(pace * (1 - t * (1 - SC_BUNCHING_PACE_SHARE)), floor);
  }

  /**
   * Cars that have been lapped by the leader and are therefore required to
   * unlap themselves when told to.
   *
   * Eligibility is fixed at the moment they crossed the Line — "only apply to
   * F1 Cars that were lapped at the time they crossed the Line at the end of the
   * lap during which they crossed the first safety car line for the second time
   * after the Safety Car was deployed" (Art. 55.14 / B5.13.4c). Approximated
   * here as "a lap or more down on the leader", which is the same set in every
   * case that matters.
   */
  /**
   * Is the leader behind the safety car with the field lined up behind them?
   *
   * The literal test from Art. 55.10 / B5.13.5a, with two allowances that the
   * regulation's own structure implies rather than states.
   *
   * Cars a lap or more down are not required to be in the queue at this point:
   * they are precisely the cars the next phase exists to deal with, and waiting
   * for a car that is half a lap behind the leader to close onto the car
   * classified ahead of it would mean waiting for it to make up a lap under the
   * safety car, which is the opposite of what is about to be asked of it.
   *
   * The tolerance is 1.6x the stated gap rather than 1x because the gap rule is
   * a target the drivers close onto, not a tripwire — a queue whose cars are
   * each within a couple of car lengths of the limit IS formed up, and demanding
   * that all twenty simultaneously sit inside it is a condition a real safety
   * car period never satisfies either.
   *
   * And the queue as a whole has to average the stated gap. Without that, twenty
   * cars evenly strung out at just under the per-car tolerance counted as formed
   * up while they were still closing, and the safety car came in too soon.
   */
  private fieldFormedUp(standings: readonly CarEntry[]): boolean {
    const running = standings.filter((c) => !c.retired && !c.inPitLane);
    if (running.length < 2) return true;

    const leader = running[0];
    // The leader has to be behind the safety car, and reasonably close to it.
    const toSafetyCar = loopDelta(leader.s, this.scS, this.track.length);
    if (toSafetyCar < 0 || toSafetyCar > this.maxQueueGapM * 3) return false;

    const tolerance = this.maxQueueGapM * 1.6;
    let total = 0;
    let pairs = 0;
    for (let i = 1; i < running.length; i++) {
      if (this.isLapped(running[i], leader)) continue;
      const gap = loopDelta(running[i].s, running[i - 1].s, this.track.length);
      if (gap < 0 || gap > tolerance) return false;
      total += gap;
      pairs++;
    }
    return pairs === 0 || total / pairs <= this.maxQueueGapM;
  }

  /**
   * Is this car a full lap or more behind the leader?
   *
   * ON DISTANCE, not on the lap counter, and that distinction is most of why a
   * safety car queue never formed up. `car.lap < leader.lap` is true of every
   * car that has not yet crossed the Line on the lap the leader is currently
   * on — which, a metre after the leader takes the flag, is the entire rest of
   * the field. Measured at Monza, eighteen of the twenty cars were classified
   * as lapped at every deployment, all eighteen were told to unlap themselves
   * under Art. 55.14 / B5.13.4c, and all eighteen were then entitled to run at
   * 1.75x the queue pace past everybody. There was no queue left to form.
   *
   * A lap of distance is a lap of distance: where the two cars happen to be
   * relative to the start/finish line has nothing to do with it.
   */
  private isLapped(car: CarEntry, leader: CarEntry): boolean {
    const len = this.track.length;
    return (leader.lap * len + leader.s) - (car.lap * len + car.s) >= len;
  }

  private countLappedCars(cars: CarEntry[], leader: CarEntry): number {
    let n = 0;
    for (const car of cars) {
      if (car.retired || car.inPitLane) continue;
      if (this.isLapped(car, leader)) n++;
    }
    return n;
  }

  private waveLappedCarsPast(cars: CarEntry[], leader: CarEntry, sessionTime: number): void {
    this.scPhase = 'waving-lapped';
    this.lappedCarsWaved = true;
    this.scWaveLap = leader.lap;
    // "the pit lane exit may be closed at the race director's sole discretion
    // while these cars rejoin" — Art. 55.14 / B5.13.4c.
    this.pitExitClosed = true;

    for (const car of cars) {
      // Note the wording: lapped cars are REQUIRED to pass, not permitted to.
      // The 2021 partial-unlap has no basis in the text — it is all of them.
      car.mustUnlap = !car.retired && !car.inPitLane && this.isLapped(car, leader);
    }
    this.log('LAPPED CARS MAY NOW OVERTAKE', 'warning', sessionTime);
  }

  /**
   * Is the safety car, and the queue strung out behind it, at the pit exit?
   *
   * The queue occupies the road from the safety car backwards, so "approaching
   * or passing the pit exit" means the exit lies inside a stretch running from
   * a little ahead of the safety car to some way behind it.
   */
  private queueNearPitExit(): boolean {
    const exitS = this.track.def.pitLane.exitS;
    // Signed distance from the safety car to the pit exit, forwards positive.
    const ahead = loopDelta(this.scS, exitS, this.track.length);
    return ahead < SC_QUEUE_LEAD_M && ahead > -SC_QUEUE_TAIL_M;
  }

  /**
   * The green light on the safety car: whoever is between it and the leader goes
   * past, and runs round to the back of the queue (Art. 55.9 / B5.13.4a).
   *
   * When it had to join in the middle of the field these cars were held there,
   * just under a lap behind the leader coming round to join them. They were not
   * lapped, so nobody ever waved them past, and they lost the lap for good.
   */
  private showGreenLight(cars: readonly CarEntry[], leader: CarEntry): void {
    const len = this.track.length;
    const behind = (c: CarEntry): number => ((this.scS - c.s) % len + len) % len;
    const reach = Math.min(behind(leader) - GREEN_LIGHT_CLEAR_M, this.maxQueueGapM * 3);
    for (const car of cars) {
      car.mustUnlap = car !== leader && !car.retired && !car.inPitLane
        && behind(car) < reach && !this.isLapped(car, leader);
    }
  }

  private callSafetyCarIn(sessionTime: number): void {
    this.scPhase = 'in-this-lap';
    // "SAFETY CAR IN THIS LAP" means it peels off at the end of the lap it is
    // ON — so what remains is the distance from where the car actually is to
    // the pit entry, not a fresh lap of the circuit. Charging a full lap here
    // instead doubled the length of every deployment and left the field
    // neutralised for nearly half the race.
    const toEntry = loopDelta(this.scS, this.track.def.pitLane.entryS, this.track.length);
    const remaining = toEntry >= 0 ? toEntry : toEntry + this.track.length;
    // Held as a DISTANCE rather than as a time. It used to be
    // `max(remaining, 60) / SC_PACE_MS`, which converts a distance to a time
    // using the speed CAP rather than the speed — and now that the safety car
    // slows for the corners like everything else, the cap is not the speed
    // anywhere. A phase whose length is an estimate of a distance the same
    // object is simultaneously covering exactly is an estimate that does not
    // need to exist.
    this.scToEntryM = Math.max(remaining, 60);
    this.log('SAFETY CAR IN THIS LAP', 'warning', sessionTime);
  }

  /**
   * Overtaking under a neutralisation, and the place being handed back.
   *
   * THE BAN. "no driver may overtake another F1 Car on the track, including the
   * Safety Car, until they pass the Line for the first time after the Safety Car
   * has entered the Pit Entry Road" (2026 Section B Art. B5.13.2c / 2025
   * Sporting Regs Art. 55.8), and under the VSC "no driver may overtake another
   * F1 Car on the track whilst the VSC procedure is in use" (B5.12.2c /
   * Art. 56.6). Both articles then list their exceptions, and the exceptions are
   * most of the rule — every one of them is implemented below.
   *
   * THE REMEDY IS THE PLACE, NOT A PENALTY. That is how this is actually
   * refereed: a driver who gains a position under a neutralisation is told to
   * hand it back, and only a driver who does not hand it back is penalised. The
   * machinery for exactly that already exists — `CarEntry.cedePositionTo`, the
   * stewards' `runCedeLoop` which watches it and fines five seconds if the
   * deadline passes, and `RaceEngine.applyCedeInstruction` which makes an AI car
   * obey it. Nothing here is new; this is a second source of the same
   * instruction, and the reason it has to live in this file is that
   * `Stewards.drainContacts` explicitly declines to judge anything under a
   * neutralisation: "a contact under a neutralisation is a different offence
   * (Art. B5.13/B5.12) that this module does not own".
   *
   * IT IS A CONFIRMED ORDER, NOT A COMPARISON OF CONSECUTIVE STEPS. Under a
   * safety car two cars sit within a car length of each other for minutes and
   * the classification flickers between them dozens of times a lap. Comparing
   * one step against the last would issue a give-back order for every flicker.
   * A car is only recorded as having passed another once it is clear of it by
   * more than half a car length, which is the same deadband `validate:flags`
   * uses to count the same event from the outside.
   */
  private checkNeutralisedOvertaking(cars: CarEntry[], sessionTime: number): void {
    if (this.confirmedOrder.length !== cars.length) {
      this.confirmedOrder = cars.map((c) => c.index);
    }
    const order = this.confirmedOrder;
    const len = this.track.length;

    // One bubble pass per step. A pass takes a second or two to complete and
    // this runs at 120Hz, so a single pass per step keeps the order current at
    // a cost of nineteen comparisons rather than a full sort.
    for (let i = 0; i + 1 < order.length; i++) {
      const b = cars[order[i]];
      const a = cars[order[i + 1]];
      if (a.totalDistance - b.totalDistance <= NEUTRAL_PASS_CLEAR_M) continue;

      order[i] = a.index;
      order[i + 1] = b.index;

      // Not an overtake at all: a retirement, a pit stop, or two cars a long way
      // apart on the road whose classification happened to cross.
      if (a.retired || b.retired || a.inPitLane || b.inPitLane) continue;
      const roadGap = loopDelta(b.s, a.s, len);
      if (roadGap < 0 || roadGap > NEUTRAL_PASS_PROXIMITY_M) continue;

      // Is the ban even in force for this car? `overtakingBannedAt` covers both
      // neutralisations and the local yellows; `holdUntilLine` is the tail of a
      // safety car period, where the race is green but this particular car has
      // not yet reached the Line (B5.13.2c / Art. 55.8).
      if (!this.overtakingBannedAt(a.s) && !a.holdUntilLine) continue;

      // --- The exceptions -------------------------------------------------
      // B5.13.2c-i and B5.13.4c / Art. 55.8a and 55.14: a car shown the green
      // light is REQUIRED to pass. Ordering the place back would be punishing
      // compliance with the instruction race control has just given.
      if (a.mustUnlap) continue;
      // Nor is a place that `b` was told to hand back. Ordered back in its turn, it
      // went to and fro between the same two cars once a second until the green.
      if (b.cedePositionTo === a.index || (b.cededTo === a.index && sessionTime - b.cededAt < CEDED_S)) continue;
      // B5.13.2c-viii and B5.12.2c-iv / Art. 55.8h and 56.6d: "if any F1 Car
      // slows with an obvious problem". You cannot be required to queue behind a
      // car that is no longer racing, and no steward has ever asked anyone to.
      // The floor is the same one the AI uses to decide the car in front has
      // stopped racing: under a neutralisation a share of the speed that is
      // allowed there. It was 79 km/h everywhere, so at Monaco a pass in any slow
      // corner went unpunished.
      const bLine = this.track.targetSpeed[this.track.indexAt(b.s)];
      const stopped = this.vscTargetMs > 0
        ? Math.min(14, Math.max(8, Math.min(bLine * this.neutralisedScale, this.vscTargetMs)) * 0.4)
        : Math.max(14, bLine * 0.45);
      if (b.physics.speedMs < stopped || Math.abs(b.lateral) > this.track.halfWidthAt(b.s)) {
        continue;
      }
      // Already under an instruction about this car, or about anyone.
      if (a.cedePositionTo >= 0) continue;

      // --- The instruction ------------------------------------------------
      a.cedePositionTo = b.index;
      // A lap to do it in. The same window the stewards use for a give-back
      // ordered after a contact, and for the same reason: a place is handed back
      // at a sensible point on the circuit, not at the first corner.
      a.cedeDeadline = sessionTime + Math.max(30, this.track.referenceLapTime);
      this.log(
        a.driver.code + ' — give the position back to ' + b.driver.code,
        'warning', sessionTime, a.index,
        {
          feed: 'race-control',
          notice: {
            parties: [a.driver.code, b.driver.code],
            where: 'SECTOR ' + (this.sectorIndexAt(a.s) + 1),
            offence: this.neutralisation === 'vsc' ? 'OVERTAKING UNDER VSC'
              : this.neutralisation !== 'none' || a.holdUntilLine ? 'OVERTAKING UNDER SAFETY CAR'
                : 'OVERTAKING UNDER YELLOW FLAG',
            status: 'POSITION TO BE GIVEN BACK',
          },
        },
      );
    }
  }

  /**
   * What a driver gets for being under the delta.
   *
   * ONE DECISION PER NEUTRALISATION, ESCALATING. The regulation's own remedy is
   * a menu, not a tariff: "the stewards may impose either a 5-Second Penalty, a
   * 10-Second Penalty, a Drive-Through Penalty or a Stop-and-Go Penalty on any
   * driver who fails to stay above the minimum time" (2026 Section B
   * Art. B5.13.2b and B5.12.2b / 2025 Sporting Regs Art. 55.7 and 56.5, both
   * cross-referring to Art. 54.3a-d). Four options in ascending severity, and
   * the stewards pick ONE — that is what "either ... or" means, and it is what
   * happens in practice: a driver who is under the delta is told, and if they go
   * on doing it they are penalised once, harder.
   *
   * WHAT IT USED TO DO. It issued a fresh five-second penalty for every
   * marshalling sector, of which there are twenty a lap, with no cap of any kind.
   * Measured over two races at Monza: 262 penalties, 256 of them from here, none
   * at all from the stewards or from track limits, and fifteen of twenty cars
   * carrying one. The player's car collected twelve in a single race. The
   * player's report is "it seems like every driver there had a penalty", and a
   * rule that fines a car a hundred seconds for one lap of misjudged pace is not
   * a rule anybody wrote down.
   *
   * So: the first breach in a neutralisation is a warning, the second is the
   * penalty, and that is the end of it for that neutralisation. The severity is
   * chosen from the article's own list by how many neutralisations the driver
   * has now offended in — a driver who does it in three separate safety car
   * periods is a different case from a driver who did it once, and the list
   * exists to say so.
   */
  private penaliseDelta(
    car: CarEntry, index: number, sector: number, sessionTime: number,
  ): void {
    const where = 'SECTOR ' + (sector + 1);
    const under = this.neutralisation === 'vsc' ? 'VSC' : 'the safety car';

    // The first one is a warning, always. It is also the only thing that
    // happens if the driver corrects it, which is what a warning is for.
    if (car.deltaBreaches < 2) {
      this.log(
        car.driver.code + ' — warning, below the delta', 'warning', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where, offence: 'BELOW THE DELTA', status: 'WARNING',
        } },
      );
      return;
    }
    // Already dealt with in this neutralisation. Race control has said its
    // piece; saying it again nineteen more times before the lap is out is not
    // an escalation, it is a bug.
    if (car.deltaPenalisedThisPeriod) return;
    car.deltaPenalisedThisPeriod = true;
    car.deltaPeriodsPenalised++;

    // The article's own menu, in the article's own order.
    const step = Math.min(car.deltaPeriodsPenalised, 4);
    const kind: PenaltyKind =
      step === 1 ? 'time-5s' : step === 2 ? 'time-10s'
        : step === 3 ? 'drive-through' : 'stop-go-10s';
    const timeS = kind === 'time-5s' ? 5 : kind === 'time-10s' ? 10 : 0;
    const label =
      kind === 'time-5s' ? '5 SECOND TIME PENALTY'
        : kind === 'time-10s' ? '10 SECOND TIME PENALTY'
          : kind === 'drive-through' ? 'DRIVE-THROUGH PENALTY' : 'STOP AND GO PENALTY';

    car.penalties.push({
      kind, reason: 'Below the delta under ' + under,
      lap: car.lap, timeS, served: false,
    });
    car.penaltySeconds += timeS;
    this.log(
      car.driver.code + ' — ' + label.toLowerCase() + ', below the delta',
      'critical', sessionTime, index,
      { notice: { parties: [car.driver.code], where, offence: 'BELOW THE DELTA', status: label } },
    );
  }

  /**
   * The confirmed running order, by car index, with a deadband.
   *
   * Held here rather than derived from `standings` because `standings` is
   * re-sorted at 20Hz with no hysteresis, and it is the hysteresis that is the
   * whole point — see `checkNeutralisedOvertaking`.
   */
  private confirmedOrder: number[] = [];

  /**
   * Enforces the minimum time under a neutralisation.
   *
   * "drivers must stay above the minimum time set by the FIA ECU at least once
   * in each marshalling sector and at both the first and second safety car
   * lines (a marshalling sector is defined as the section of track between each
   * of the FIA light panels)." — Art. 55.7 and 56.5 / B5.13.2b and B5.12.2b.
   *
   * The "at least once in each marshalling sector" wording matters and is
   * routinely simulated wrongly as a continuous speed cap. It is not: a driver
   * may legally be below the delta momentarily inside a sector provided the
   * sector as a whole took at least the minimum time. So the check is on the
   * TIME TAKEN to cross each marshalling sector, which is what the ECU actually
   * measures, and a car is only penalised for completing one too quickly.
   *
   * Penalty menu is the regulation's own: 5-second, 10-second, drive-through or
   * stop-and-go (Art. 55.7 / 56.5, cross-referencing Art. 54.3a-d).
   */
  private checkNeutralisationDelta(car: CarEntry, index: number, dt: number, sessionTime: number): void {
    // A car that has been waved past is under an instruction to pass the whole
    // queue and the safety car within a lap (Art. 55.14 / B5.13.4c), which is
    // not something that can be done above the minimum time. Timing it against
    // the delta penalises it for obeying the other article — measured, twenty
    // five-second penalties were issued in a single race to cars doing exactly
    // what race control had just told them to do.
    if (car.mustUnlap) {
      car.deltaSectorTime = 0;
      car.deltaSectorIndex = -1;
      car.deltaSectorPartial = true;
      return;
    }
    // ...and neither is a car closing the queue. THE SAME ARTICLE CONTAINS BOTH
    // OBLIGATIONS: B5.13.2b / Art. 55.7 requires cars to "form up in a queue
    // behind the Safety Car no more than the maximum allowable gap of ten (10)
    // car lengths apart" and, in the very next paragraph, to "stay above the
    // minimum time set by the FIA ECU at least once in each marshalling sector".
    // A car half a kilometre adrift of the queue cannot satisfy the first at the
    // second's pace, and the wording of the second is what resolves it: AT LEAST
    // ONCE in each sector, which explicitly tolerates being quick for part of
    // one. A car spending a whole sector closing is doing what it was told.
    //
    // Measured: making the safety car crawl until the WHOLE field had formed up
    // — which is what fixed the form-up — left cars out of the queue for longer,
    // and the delta penalties issued in one Bahrain race went from five to
    // thirty-four. Every one of them was a car closing a gap it is required to
    // close.
    //
    // Safety car only. Under a VSC there is no queue and no closing up: the gaps
    // are held as they were (Art. 56.5 / B5.12.2b asks for the delta and for
    // nothing else), so there is no other article to be caught between.
    if (this.neutralisation === 'safety-car') {
      const limit = this.queueGapLimitM(car, false);
      const gap = car.perception.queueAheadM;
      if (limit > 0 && gap > limit) {
        car.deltaSectorTime = 0;
        car.deltaSectorIndex = -1;
        car.deltaSectorPartial = true;
        return;
      }
    }
    // The delta obligation has an end, and the regulation states it: drivers
    // must stay above the minimum time "from the time at which all Competitors
    // have been sent the 'SAFETY CAR DEPLOYED' message until the time that each
    // F1 Car crosses the first safety car line for the second time"
    // (B5.13.2b / Art. 55.7). Once the safety car has gone in, what governs is
    // a different sentence with no number in it — "drivers must proceed at a
    // pace which involves no erratic acceleration or braking" (B5.13.6 /
    // Art. 55.15) — and timing the leader against a minimum while it is winding
    // the field up for the restart penalises it for doing what that sentence
    // asks. There is also nothing left to time against: the cap is zero.
    if (this.neutralisation === 'none' || this.neutralisation === 'sc-ending' ||
        car.inPitLane) {
      car.deltaSectorTime = 0;
      car.deltaSectorIndex = -1;
      car.deltaSectorPartial = true;
      return;
    }

    const sector = this.sectorIndexAt(car.s);
    if (car.deltaSectorIndex !== sector) {
      // Closed out a marshalling sector. Judge the one just completed —
      // unless it was only partly driven under the neutralisation.
      //
      // The very first sector a car is timed through is the one it happened to
      // be in when the safety car was called, and it may already have been
      // nine tenths of the way through it. Timing that stub against a whole
      // sector's minimum makes every car in the field look like it was doing
      // ten times the delta, and the first thing a VSC did was hand out five
      // second penalties to whoever was unlucky enough to be near a boundary.
      const minimum = this.minimumSectorTimeS;
      if (!car.deltaSectorPartial && car.deltaSectorTime > 0.5 &&
          car.deltaSectorTime < minimum) {
        car.deltaBreaches++;
        this.penaliseDelta(car, index, sector, sessionTime);
      }
      // Only a sector entered cleanly at its boundary is judged in full.
      car.deltaSectorPartial = car.deltaSectorIndex < 0;
      car.deltaSectorIndex = sector;
      car.deltaSectorTime = 0;
    }
    car.deltaSectorTime += dt;
  }

  /**
   * How far the car's four contact patches reach, either side of the
   * centreline, in the track's own lateral coordinate.
   *
   * Written to `contactSpan`, which is reused every step for every car.
   *
   * THE POINTS. The regulation asks whether any part of the car is still in
   * contact with the track, so the points that matter are the four tyres, and
   * of each tyre the OUTBOARD face — because the tyre nearest the circuit is
   * the last thing touching it, and it is that tyre's far edge that has to
   * clear the line. They sit at ±`CAR_HALF_WIDTH_M` on the front and rear axle
   * lines.
   *
   * THE YAW. This is why the four points are computed rather than assumed. A
   * car pointing straight down the road spans exactly ±`CAR_HALF_WIDTH_M`
   * across the track, so the old test — the car's centre, plus or minus half a
   * width — was right for that one case and wrong for every other. A car with
   * fifteen degrees of slip angle spans two thirds of a metre wider, and a car
   * running wide at a corner exit is never pointing straight down the road:
   * that is the whole reason it is running wide. Ignoring the yaw shrinks the
   * car to its own centreline projection and deletes the lap of a driver whose
   * inside rear is still on the paint, which is exactly the reported defect.
   *
   * A body point (`bx` outboard, `bz` forward) lands at track lateral
   * `car.lateral + bx cos psi + bz sin psi`, where `psi` is the car's heading
   * relative to the track's.
   */
  private readonly contactSpan = { min: 0, max: 0 };

  private measureContactSpan(car: CarEntry): void {
    const spec = car.physics.spec;
    const psi = car.physics.heading - this.track.headingAt(car.s);
    const c = Math.cos(psi);
    const s = Math.sin(psi);
    const halfW = CAR_HALF_WIDTH_M * c;
    const front = spec.cogToFrontM * s;
    const rear = -(spec.wheelbaseM - spec.cogToFrontM) * s;

    let min = Infinity;
    let max = -Infinity;
    for (const along of [front, rear]) {
      for (const across of [halfW, -halfW]) {
        const lat = car.lateral + across + along;
        if (lat < min) min = lat;
        if (lat > max) max = lat;
      }
    }
    this.contactSpan.min = min;
    this.contactSpan.max = max;
  }

  /**
   * Track limits.
   *
   * "A driver will be judged to have left the track if no part of the car
   * remains in contact with it" (2025 Sporting Regulations Art. 33.3), and the
   * track is bounded by the OUTER edge of the white lines — the line itself is
   * part of the track, which is why a car with a tyre still on the paint has
   * not left it.
   *
   * That boundary is `halfWidthAt`, exactly and with no margin of its own:
   * `TrackMesh` paints the edge line INBOARD of the half-width, so the outer
   * edge of the paint the driver can see and the number tested here are the
   * same line. Adding a fudge factor to either would separate them again.
   *
   * An infraction is counted once per excursion rather than once per physics
   * step, which would issue 120 penalties a second.
   */
  private checkTrackLimits(car: CarEntry, index: number, sessionTime: number, isRace: boolean): void {
    // The road out of the pits runs outside the white line all the way to the merge.
    if (car.inPitLane || car.blendRemainingM > 0) return;
    // So does the last of the road in, and nobody gains anything on it at that speed.
    const pit = this.track.def.pitLane, toEntry = loopDelta(car.s, pit.entryS, this.track.length);
    if (toEntry >= 0 && toEntry < PIT_ROAD_IN_M && car.lateral * pit.lateralOffsetM > 0 && car.physics.speedMs * 3.6 < pit.speedLimitKph) return;

    const halfWidth = this.track.halfWidthAt(car.s);
    this.measureContactSpan(car);
    // Off only when EVERY contact patch is beyond the SAME edge. Testing the
    // two edges separately rather than against `Math.abs(lateral)` matters for
    // a car spun across a narrow circuit, where a bare magnitude test can find
    // it beyond both edges at once and call that an excursion.
    const allFourOff =
      this.contactSpan.min > halfWidth || this.contactSpan.max < -halfWidth;

    if (allFourOff) {
      if (!car.offTrackNow) {
        car.offTrackNow = true;
        // Only counts if the car gained something — leaving the road under
        // control at a corner exit counts, spinning off into a gravel trap and
        // losing four seconds does not, and stewards apply the same logic.
        const lostTime = car.physics.speedMs < this.track.targetSpeed[this.track.indexAt(car.s)] * 0.72;
        // ...and, outside a race, only if there is a lap time to lose. See
        // `sanctionableLap`.
        if (!lostTime && this.sanctionableLap(car, isRace)) {
          car.trackLimitStrikes++;
          this.onTrackLimitInfraction(car, index, sessionTime, isRace);
        }
      }
    } else if (car.offTrackNow) {
      car.offTrackNow = false;
    }
  }

  /**
   * Is there anything the stewards could actually do about an excursion here?
   *
   * The driver has still left the track — Art. B1.8.6 defines that by where the
   * car is and says nothing about which lap it is on, so the excursion is real
   * and the physics of running through the gravel are unchanged. The question
   * this answers is narrower: whether the offence carries a sanction.
   *
   * In a Lap Time Classified Session it does not, on a lap that will not be
   * timed. Art. B1.9.4 is the whole of what the stewards may do about an
   * incident in an LTCS — "the Stewards may delete a driver's lap time (or lap
   * times) or drop the driver such number of grid positions as they consider
   * appropriate" — and on an out-lap the first of those has no object. There is
   * no lap time to delete. The game was deleting one anyway and announcing it:
   * "lap time deleted — track limits at Turn 4", on the lap out of the garage,
   * about a time that was never going to be classified. Reported by a player,
   * who was right about it: "idt there should be penalties or limits for the
   * first lap of qualifying."
   *
   * It also stopped the strike counter running away. The 3-strike black-and-
   * white flag and the 5-second penalty above it are race machinery — Art.
   * B1.9.5's penalties are all TTCS penalties, and an LTCS has no accumulating
   * ladder at all — so a strike recorded in practice or qualifying exists only
   * to be printed beside the driver's name on the timesheet. Counting one for
   * an offence that carried no sanction made that column say something untrue.
   *
   * WHAT THIS DELIBERATELY DOES NOT SUPPRESS. Art. B1.9.4's second remedy, the
   * grid drop, applies perfectly well to an out-lap, and the offence it is most
   * often used for — impeding a driver who is on a flying lap while you crawl
   * on the racing line — is an out-lap offence almost by definition. This game
   * does not model impeding at all today. That is a gap in it, not something
   * this function is closing: when impeding arrives it belongs on the out-lap
   * and must not be gated on this.
   *
   * A race has no untimed laps, so `isRace` short-circuits the whole question.
   */
  private sanctionableLap(car: CarEntry, isRace: boolean): boolean {
    if (isRace) return true;
    // The lap out of the garage or out of the pit box. `RaceEngine` already
    // throws its time away at the line, so there is nothing here to delete.
    if (car.onOutLap || car.onInLap) return false;
    // The lap in. Its time is never classified either — the car turns off
    // before the line and `completeLap` never runs — so a deletion notice for
    // it is noise about a time that does not exist.
    if (car.pitRequested) return false;
    return true;
  }

  private onTrackLimitInfraction(car: CarEntry, index: number, sessionTime: number, isRace: boolean): void {
    const n = car.trackLimitStrikes;
    const corner = this.track.cornerNameAt(car.s)
      || 'track sector ' + (this.sectorIndexAt(car.s) + 1);

    // In qualifying and practice, an off-track lap is simply deleted — there is
    // no strike system, because the penalty is losing the lap time (Art.
    // B1.9.4). `sanctionableLap` has already established that there IS a lap
    // time here to lose.
    if (!isRace) {
      car.currentLapInvalidated = true;
      this.log(
        car.driver.code + ' lap time deleted — track limits at ' + corner,
        'warning', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where: corner.toUpperCase(),
          offence: 'TRACK LIMITS', status: 'LAP TIME DELETED',
        } },
      );
      return;
    }

    if (n === TRACK_LIMIT_WARNING_AT) {
      car.penalties.push({
        kind: 'track-limits-warning',
        reason: 'Track limits x3 at ' + corner,
        lap: car.lap, timeS: 0, served: true,
      });
      this.log(
        car.driver.code + ' — black and white flag, track limits',
        'warning', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where: corner.toUpperCase(),
          offence: 'TRACK LIMITS x3', status: 'BLACK AND WHITE FLAG',
        } },
      );
    } else if (n >= TRACK_LIMIT_PENALTY_AT) {
      car.penalties.push({
        kind: 'time-5s',
        reason: 'Track limits x' + n + ' at ' + corner,
        lap: car.lap, timeS: 5, served: false,
      });
      car.penaltySeconds += 5;
      this.log(
        car.driver.code + ' — 5 second time penalty, track limits',
        'critical', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where: corner.toUpperCase(),
          offence: 'TRACK LIMITS x' + n, status: '5 SECOND TIME PENALTY',
        } },
      );
    } else {
      this.log(
        car.driver.code + ' — track limits warning ' + n + '/3 at ' + corner,
        'info', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where: corner.toUpperCase(),
          offence: 'TRACK LIMITS', status: 'WARNING ' + n + ' OF 3',
        } },
      );
    }
  }

  /**
   * Pit lane speed limit.
   *
   * Exceeding it is a drive-through in a race. The check uses a small tolerance
   * so a car sitting exactly on the limiter is not penalised for float noise.
   *
   * JUDGED ON SPEED ALONG THE LANE, not on the magnitude of the velocity, and
   * the difference between those two is worth a drive-through. A pit lane speed
   * limit is a limit on how fast you travel DOWN the pit lane — it is measured
   * between two loops set in the road — and the limiter that holds a car to it
   * is an engine cut, which can only ever act on forward speed. Judging the
   * magnitude instead charges the driver for sideslip the automatic limiter has
   * no mechanism to remove.
   *
   * Measured, Monza, a car driven the length of the lane on full throttle: the
   * limiter held it at vx = 80.09 km/h against an 80 limit while `speedKph` read
   * 86.86 — 22.8 degrees of slip — and the drive-through was issued at 80.6 with
   * the car doing 79.85 forward. No limiter setpoint can cover that, because the
   * excess is not a speed the limiter controls. `PitLimiter.ts` already states
   * the rule this restores: "if the game presses the button, the game owes the
   * driver an entry that is not an instant penalty."
   *
   * A car genuinely travelling too fast down the lane is unaffected — that speed
   * IS its forward speed.
   */
  private checkPitLaneSpeed(car: CarEntry, index: number, sessionTime: number, isRace: boolean): void {
    if (!car.inPitLane) {
      car.pitSpeedingFlagged = false;
      return;
    }

    const alongLaneKph = Math.abs(car.physics.forwardSpeedMs) * 3.6;
    const limit = this.track.def.pitLane.speedLimitKph + PIT_SPEED_TOLERANCE_KPH;
    if (alongLaneKph > limit && !car.pitSpeedingFlagged) {
      car.pitSpeedingFlagged = true;
      if (!isRace) {
        // A fine for the team outside the race, and never a wasted visit.
        this.log(
          car.driver.code + ' — too fast in the pit lane, the team is fined',
          'warning', sessionTime, index,
          { notice: {
            parties: [car.driver.code], where: 'PIT LANE',
            offence: 'SPEEDING IN THE PIT LANE', status: 'FINE',
          } },
        );
        return;
      }
      car.penalties.push({
        kind: 'drive-through',
        reason: 'Speeding in the pit lane (' + alongLaneKph.toFixed(1) + ' km/h)',
        lap: car.lap, timeS: 0, served: false,
      });
      this.log(
        car.driver.code + ' — DRIVE THROUGH PENALTY, pit lane speeding',
        'critical', sessionTime, index,
        { notice: {
          parties: [car.driver.code], where: 'PIT LANE',
          offence: 'SPEEDING IN THE PIT LANE', status: 'DRIVE-THROUGH PENALTY',
        } },
      );
    }
  }

  /**
   * The solid line at the pit exit.
   *
   * It keeps a car that is still getting up to speed off the racing line. All of
   * a wheel over it, before the road out has met the circuit, is five seconds.
   */
  private checkPitExitLine(car: CarEntry, index: number, sessionTime: number): void {
    if (car.blendRemainingM <= 0) {
      car.pitExitLineCrossed = false;
      return;
    }
    if (car.pitExitLineCrossed || car.inPitLane) return;
    const road = this.pitRoad;
    const u = road.u(car.s) - road.exitU;
    if (u < 0 || u > PIT_EXIT_JOIN_M) return;
    this.measureContactSpan(car);
    const nearest = road.sign > 0 ? this.contactSpan.min : -this.contactSpan.max;
    if (nearest > road.edgesAt(road.exitU + u, this.track.halfWidthAt(car.s)).inner - PIT_LINE_WHEEL_M) return;
    car.pitExitLineCrossed = true;
    car.penalties.push({
      kind: 'time-5s', reason: 'Crossing the line at the pit exit', lap: car.lap, timeS: 5, served: false,
    });
    car.penaltySeconds += 5;
    this.log(
      car.driver.code + ' — 5 second time penalty, crossed the line at the pit exit',
      'critical', sessionTime, index,
      { notice: {
        parties: [car.driver.code], where: 'PIT EXIT',
        offence: 'CROSSING THE PIT EXIT LINE', status: '5 SECOND TIME PENALTY',
      } },
    );
  }

  // =========================================================================
  // End-of-race checks
  // =========================================================================

  /**
   * The mandatory two-compound rule.
   *
   * In a dry race a car must use at least two different dry compounds. Failing
   * to is a disqualification, not a time penalty. Cars that took a wet-weather
   * tire at any point are exempt, because the rule is suspended once the race is
   * declared wet.
   */
  checkMandatoryCompounds(cars: CarEntry[], raceWasWet: boolean, sessionTime: number): void {
    if (raceWasWet) return;

    for (const car of cars) {
      if (car.retired) continue;
      // Only cars that actually finished are subject to it.
      if (!car.finished) continue;

      const unique = new Set<string>();
      let usedWet = false;
      for (const c of car.usedCompounds) {
        if (c === 'intermediate' || c === 'wet') usedWet = true;
        else unique.add(c);
      }
      if (usedWet) continue;

      if (unique.size < 2) {
        car.penalties.push({
          kind: 'disqualified',
          reason: 'Did not use two different dry compounds',
          lap: car.lap, timeS: 0, served: true,
        });
        car.disqualified = true;
        this.log(
          car.driver.code + ' DISQUALIFIED — mandatory tyre rule not satisfied',
          'critical', sessionTime, car.index,
          { notice: {
            parties: [car.driver.code], where: '',
            offence: 'MANDATORY TYRE RULE', status: 'DISQUALIFIED',
          } },
        );
      }
    }
  }

  /**
   * Converts penalties nobody ever came in to serve.
   *
   * A penalty is not waived by the flag falling. Art. B1.9.5 closes off both
   * escapes:
   *
   *   - A five or ten second penalty may be taken in the pit lane OR paid at the
   *     end — "The relevant driver may however elect not to stop, provided he
   *     carries out no further pit stop before the end of the TTCS. In such
   *     cases five (5) seconds will be added to the elapsed TTCS time of the
   *     driver concerned." Nothing is needed here for those: the seconds went
   *     onto `penaltySeconds` when the penalty was imposed and stayed there
   *     unless a pit stop took them off.
   *
   *   - A drive-through or a stop-and-go has no such election, so the regulation
   *     supplies a conversion for the case where there was no time to serve it:
   *     "If any of the four (4) penalties above are imposed during the last
   *     three (3) laps, or after the end of a TTCS ... twenty seconds will be
   *     added ... in the case of (c) and thirty seconds in the case of (d)."
   *     Twenty and thirty rather than the nominal cost of the penalty, because a
   *     penalty that cannot be served is worth more than one that can.
   *
   * A car that retired never had the opportunity either, and for that case the
   * regulation reaches for a grid penalty at the next race instead — which this
   * game has no machinery for. It is left alone rather than converted, because
   * adding thirty seconds to a DNF changes nothing and would put a number on the
   * results screen that means nothing.
   */
  convertUnservedPenalties(cars: readonly CarEntry[], sessionTime: number): void {
    // The bench first. An incident on the last lap has to be decided before its
    // penalty can be converted, and a decision after the flag is a real thing —
    // Art. B1.9.5 has a clause for exactly it.
    this.stewardsBench?.closeOutstanding(cars, sessionTime);

    for (const car of cars) {
      if (car.retired) continue;
      for (const p of car.penalties) {
        if (p.served) continue;
        const add = p.kind === 'drive-through' ? 20 : p.kind === 'stop-go-10s' ? 30 : 0;
        if (add === 0) continue;
        p.served = true;
        p.timeS = add;
        car.penaltySeconds += add;
        this.log(
          car.driver.code + ' — ' + add + ' seconds added, penalty not served',
          'critical', sessionTime, car.index,
          { notice: {
            parties: [car.driver.code], where: '',
            offence: 'PENALTY NOT SERVED', status: add + ' SECOND TIME PENALTY',
          } },
        );
      }
    }
  }

  /**
   * A car has crossed the line, on the track, with a penalty still to come in for.
   *
   * Three laps, and then the black flag. Laps behind a safety car do not count,
   * because a penalty may not be served there.
   *
   * @returns true when the last of them has gone and the car is out of the race
   */
  countServeLap(car: CarEntry, sessionTime: number): boolean {
    const pen = car.pendingServePenalty();
    // The first crossing only starts lap one.
    if (!pen || car.lap <= 1 || this.neutralisation !== 'none' || this.raceFinished) return false;
    pen.lapsLeft = (pen.lapsLeft ?? SERVE_WITHIN_LAPS) - 1;
    if (pen.lapsLeft > 1) return false;
    if (pen.lapsLeft === 1) {
      this.log(car.driver.code + ' — last lap to serve the penalty', 'warning', sessionTime, car.index,
        { feed: 'team', team: { kind: 'serve-now' } });
      return false;
    }
    pen.served = true;
    car.penalties.push({
      kind: 'disqualified', reason: 'Did not come in to serve a penalty', lap: car.lap, timeS: 0, served: true,
    });
    car.disqualified = true;
    this.log(car.driver.code + ' DISQUALIFIED — penalty not served', 'critical', sessionTime, car.index, {
      feed: 'either',
      notice: {
        parties: [car.driver.code], where: '',
        offence: 'PENALTY NOT SERVED', status: 'DISQUALIFIED',
      },
      team: { kind: 'black-flag' },
    });
    return true;
  }

  /** Red-flags the session, freezing the order. */
  redFlag(reason: string, sessionTime: number): void {
    this.sessionFlag = 'red';
    for (let i = 0; i < MARSHAL_SECTORS; i++) this.sectorFlags[i] = 'red';
    this.log('RED FLAG — ' + reason, 'critical', sessionTime);
  }

  /** Waves the chequered flag. */
  chequeredFlag(sessionTime: number): void {
    this.sessionFlag = 'chequered';
    this.raceFinished = true;
    this.log('Chequered flag', 'info', sessionTime);
  }

  /** Clears a red flag back to green, for a restart. */
  resumeFromRed(sessionTime: number): void {
    this.sessionFlag = 'green';
    for (let i = 0; i < MARSHAL_SECTORS; i++) this.sectorFlags[i] = 'green';
    this.log('Green flag — session resumed', 'info', sessionTime);
  }

  /**
   * Blue flag: is this car about to be lapped by a faster one?
   *
   * "the flag should normally be shown to a car about to be lapped ... When
   * shown, the driver concerned must allow the following car to pass at the
   * earliest opportunity." — ISC Appendix H Art. 2.5.5e. Yielding is required
   * within a few corners, so the check is a distance one.
   *
   * The well-known "three blue flags and it is a penalty" is a convention from
   * the Race Director's event notes rather than an article. See
   * `checkBlueFlags`, which is where it is applied.
   *
   * Suspended under a neutralisation: nobody is being lapped behind a safety
   * car, and while lapped cars are unlapping themselves the obligation is
   * reversed — see `mustUnlap`.
   */
  shouldShowBlueFlag(car: CarEntry, cars: CarEntry[]): boolean {
    return this.lappingCarM(car, cars) < 190;
  }

  /** Metres back to the nearest faster car about to lap this one, or Infinity. */
  private lappingCarM(car: CarEntry, cars: readonly CarEntry[]): number {
    let nearest = Infinity;
    if (car.finished || car.inPitLane || car.retired || this.neutralisation !== 'none') return nearest;
    for (const other of cars) {
      if (other === car || other.retired || other.inPitLane) continue;
      // Really a lap or more ahead. By ground covered: the lap counters differ
      // by one for any two cars either side of the line, so a race for position
      // was being waved apart every time it crossed it.
      if (other.totalDistance - car.totalDistance < this.track.length * 0.5) continue;
      const gap = loopDelta(car.s, other.s, this.track.length);
      // Behind us and coming quickly.
      if (gap < 0 && -gap < nearest && other.physics.speedMs > car.physics.speedMs + 1.5) nearest = -gap;
    }
    return nearest;
  }

  /**
   * The player and the blue flag: a warning at the second post passed without
   * giving way, five seconds at the third.
   *
   * Only posts passed at racing speed count. A driver who has lifted has done
   * what was asked, and it is not their fault if the other car hesitates.
   */
  private checkBlueFlags(car: CarEntry, cars: readonly CarEntry[], sessionTime: number): void {
    if (!car.blueFlag) {
      // The flag blinks as the car behind brakes and accelerates, so it is only
      // over when it has been away for a while.
      if (sessionTime - car.blueLastAt > BLUE_OVER_S) { car.blueIgnored = 0; car.blueSector = -1; }
      return;
    }
    car.blueLastAt = sessionTime;
    const sector = this.sectorIndexAt(car.s);
    if (sector === car.blueSector) return;
    const first = car.blueSector < 0;
    car.blueSector = sector;
    // The post the flag first came out at is the one that told them.
    if (first) return;
    const pace = car.physics.speedMs /
      Math.max(this.track.targetSpeed[this.track.indexAt(car.s)], 1);
    if (pace < BLUE_YIELD_PACE) return;
    // Nobody has been held up by a car that is still a hundred metres ahead.
    if (this.lappingCarM(car, cars) > car.physics.speedMs * BLUE_CLOSE_S) return;

    car.blueIgnored++;
    if (car.blueIgnored === BLUE_POSTS - 1) {
      this.log(
        car.driver.code + ' — let the faster car past', 'warning', sessionTime, car.index,
        {
          feed: 'either',
          notice: {
            parties: [car.driver.code], where: '',
            offence: 'IGNORING BLUE FLAGS', status: 'WARNING',
          },
          team: { kind: 'blue' },
        },
      );
    } else if (car.blueIgnored >= BLUE_POSTS) {
      car.blueIgnored = 0;
      this.issueTimePenalty(car, 5, 'IGNORING BLUE FLAGS', '', sessionTime);
    }
  }

  /**
   * Gap this car must not exceed to the car ahead, metres, or 0 when free.
   *
   * Ten car lengths under the safety car (Art. 55.7 / B5.13.2b), lifted for the
   * leader from the moment the orange lights go out, because at that point
   * "the first F1 Car in line behind the Safety Car may dictate the pace and may
   * fall back from the Safety Car, exceeding the maximum allowable gap"
   * (Art. 55.15 / B5.13.6). That single sentence is the reason a leader can
   * back the field up before a restart.
   */
  queueGapLimitM(car: CarEntry, isLeader: boolean): number {
    if (this.neutralisation !== 'safety-car') return 0;
    // A car in the pit lane is not in the queue.
    if (car.inPitLane || car.retired) return 0;
    // Nothing to queue behind yet: the safety car is still in the pit lane.
    if (this.scPhase === 'deploying') return 0;
    if (isLeader && this.scPhase === 'in-this-lap') return 0;
    if (isLeader && this.leaderHoldsPace) return 0;
    return this.maxQueueGapM;
  }

  /**
   * The minimum time a marshalling sector may be crossed in, seconds.
   *
   * The quantity the regulations actually impose under both neutralisations —
   * "drivers must stay above the minimum time set by the FIA ECU at least once
   * in each marshalling sector" (Art. 55.7 and 56.5 / B5.13.2b and B5.12.2b) —
   * and therefore the number the HUD has to be able to show. A driver cannot
   * read this off a speedometer, which is the whole reason the limit is applied
   * for the player rather than left to them to judge.
   *
   * Public because three things need the same number: race control judging the
   * sector, the HUD reporting it, and the probe asserting that they agree.
   * Zero when the race is green.
   */
  get minimumSectorTimeS(): number {
    if (this.vscTargetMs <= 0) return 0;
    return (this.track.length / MARSHAL_SECTORS) /
      (this.vscTargetMs * DELTA_REFERENCE_MARGIN);
  }

  // =========================================================================
  // What the display layer reads
  // =========================================================================
  //
  // The announcements a safety car period produces are the HUD's to word — it
  // owns the rail, the timing and the voice. What it cannot do is derive the
  // sequence, because the sequence is a state machine and the state machine is
  // here. So this is the whole of the surface it needs, and it is deliberately
  // small:
  //
  //   `neutralisation`      'none' | 'vsc' | 'safety-car' | 'sc-ending'
  //   `scPhase`             the seven-step procedure, see `SafetyCarPhase`
  //   `safetyCar`           the vehicle: `.station`, `.orangeLights`,
  //                         `.greenLight`, `.visible`, `.onTrack`, `.s`, `.lap`
  //   `lappedCarsWaved`     "LAPPED CARS MAY NOW OVERTAKE" has been sent
  //   `lowVisibility`       "LOW VISIBILITY — MAXIMUM GAP TWENTY CAR LENGTHS"
  //   `maxQueueGapM`        ten car lengths, or twenty
  //   `pitExitClosed`       the exit is shut while unlapped cars rejoin
  //   `minimumSectorTimeS`  the FIA ECU delta, the number a driver cannot read
  //                         off a speedometer
  //   `restartImminent`     the safety car has gone in and the green is coming
  //                         at the Line
  //
  // Each maps to exactly one message in the regulations, and the mapping is in
  // the doc comment of the thing it maps to.

  /**
   * The safety car has entered the Pit Entry Road and the green will be shown at
   * the Line.
   *
   * The state that has no VSC equivalent, and the one the display most needs:
   * between these two events the race is neither neutralised in the sense of a
   * speed limit nor green, and the driver's obligation is a sentence rather than
   * a number — "drivers must proceed at a pace which involves no erratic
   * acceleration or braking nor any other manoeuvre which is likely to endanger
   * other drivers or impede the restart" (B5.13.6 / Art. 55.15).
   */
  get restartImminent(): boolean {
    return this.neutralisation === 'sc-ending';
  }

  /** 0..1 severity used to tint the HUD flag banner. */
  get flagSeverity(): number {
    if (this.sessionFlag === 'red') return 1;
    if (this.neutralisation === 'safety-car') return 0.85;
    if (this.neutralisation === 'sc-ending') return 0.55;
    if (this.neutralisation === 'vsc') return 0.6;
    let worst = 0;
    for (const f of this.sectorFlags) {
      if (f === 'double-yellow') worst = Math.max(worst, 0.5);
      else if (f === 'yellow') worst = Math.max(worst, 0.3);
    }
    return clamp01(worst);
  }
}
