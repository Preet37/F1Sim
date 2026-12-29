import { AIVehicleController, aiLevelOf, type AIDifficultyId } from '../ai/AIVehicleController';
import { loopDelta, wrapDistance } from '../core/MathUtils';
import { DRIVERS, getDriver, getTeam, type Driver } from '../data/teams';
import { getCompound, type CompoundId } from '../data/tires';
import { getCircuit } from '../data/tracks/circuits';
import type { TrackDefinition } from '../data/tracks/TrackDefinition';
import { NO_AIDS, type DriverAids } from '../physics/DriverAids';
import type { VehicleControls } from '../physics/VehiclePhysics';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine, SessionConfig } from '../race/RaceEngine';
import { stintLife } from '../race/Strategy';
import type { TrackSpline } from '../track/TrackSpline';
import { CHAPTERS, STORY_CAR } from './index';
import type { MomentResult, StorySave } from './contracts';
import { LAP_SEED, lapToBeat } from './lapTimes';
import { IVAN_RACES, needOf, ORDINALS, pointsFor, racePlaceFrom, secondSeason, type NeedPlace } from './season';
import type { Cue, Flag, Goal, Line, Moment, Only, RadioCue } from './types';

/**
 * Sets up one moment of the story in the ordinary race engine, and watches it.
 *
 * Nothing here draws or makes a sound. The engine runs its own race, with its
 * own rules; this puts the cars where the script says, judges the goals while
 * the race goes on, and decides when somebody has something to say. `say` is
 * the one way out for words: give it recorded voices, a radio card, or a clock.
 */

/** Says these lines, one after another, and resolves when the last one is over. */
export type Say = (lines: Line[]) => Promise<void>;

export interface MomentOptions {
  difficulty: AIDifficultyId;
  seed: number;
  say: Say;
  /** Whose name is on the car. Left out, the number has to do. */
  name?: Pick<Driver, 'firstName' | 'lastName' | 'code' | 'nationality'>;
}

/**
 * How each goal stands. `on` is true as things are, `off` is not yet; `done`
 * and `missed` cannot change any more.
 */
export type GoalState = 'on' | 'off' | 'done' | 'missed';
export interface GoalView { goal: Goal; label: string; state: GoalState; note: string }

/** The story car's driver. */
export const STORY_ID = 'nineteen';

/** Race lap against the solver's perfect one, measured on the eight circuits: 1.18 to 1.21. */
const RACE_PACE = 1.195;
/** What these cars use when nobody is saving anything, measured the same way. Under safety cars it is less. */
const BURN_L_PER_S = 0.0245;
/** The computer drives this long, so nobody is handed a car in a corner. The last three are counted. */
export const READY_S = 5;
export const COUNT_S = 3;
/** Straight road wanted after the car is handed over, seconds. More than this is not better. */
const CLEAR_ROAD_S = 6;
/** Seconds of the lap in before a flying lap starts. */
const RUN_UP_S = 7.2;
/** How many laps are allowed before one counts. */
export const LAP_TRIES = 3;

/** The lights wait for the radio check, but not for ever. */
const LIGHTS_WAIT_S = 18;
/** How long a player who is still out there after the winner is waited for. */
const HOME_S = 150;

/** Quiet between two things on the radio, seconds. */
const QUIET_S = 3.5;
/** The computer, bringing the car to the hand-over, pays no attention to a car further ahead than this. */
const LEAVE_IT_M = 30;
/** The marshals' answer about the driver in the wall, seconds after the crash. */
const CRASH_OK_S = 15;
/** A touch lighter than this is paint. */
const TOUCH = 0.12;
/** ...and one harder than this is worth a word on the radio. */
const KNOCK = 0.25;

/**
 * Above medium the others go up in smaller steps than in a whole race. This is
 * the ninth car of ten with four laps to do something in, and at the full step
 * the cars it has to beat are out of reach, whoever drives it.
 */
const levelOf = (d: AIDifficultyId): number => {
  const l = aiLevelOf(d);
  return l > 50 ? 50 + (l - 50) * 0.4 : l;
};

/**
 * The harder the season left it, the less the cars in front fight the last
 * race: levels off the difficulty for each place that can be asked for. Fourth
 * and eighth should both be a race, not one a walk and the other a wall.
 */
const NEED_LEVEL: Record<NeedPlace, number> = { 8: 8, 6: 0, 5: -3, 4: -10 };

/** Where the script says the accident is. */
const CRASH_AT: Record<string, string> = { spa: 'Les Combes' };

const other = (id: string): Driver => getDriver(id);

/** Best first, as this season has gone: the car counts for more than the driver. */
function pecking(field: readonly Driver[]): Driver[] {
  const worth = (d: Driver): number => {
    const p = getTeam(d.teamId).performance;
    return (p.powerMult + p.downforceMult + p.mechanicalGripMult - p.dragMult) * 3 + d.skill;
  };
  return field.slice().sort((a, b) => worth(b) - worth(a));
}

/** In the second season these two have changed places. */
const MOVED: Record<string, string> = { WHI: 'kestrel', PET: 'albion' };

/** The twenty, in team order, with the story's driver in the car. Late in the first season there is one Kestrel. */
export function storyField(moment: Moment, name?: MomentOptions['name']): Driver[] {
  const seat = DRIVERS.find((d) => d.code === STORY_CAR.seatOf) as Driver;
  const me: Driver = {
    ...seat, id: STORY_ID, firstName: 'Number', lastName: 'Nineteen', code: 'YOU',
    ...name, raceNumber: STORY_CAR.number,
  };
  const chapter = chapterOf(moment);
  if (secondSeason(chapter)) {
    const by = (code: string): Driver => ({ ...other(DRIVERS.find((d) => d.code === code)!.id), teamId: MOVED[code] });
    return DRIVERS.map((d) => (d === seat ? me : d.code === 'WHI' ? by('PET') : d.code === 'PET' ? by('WHI') : other(d.id)));
  }
  return DRIVERS
    .filter((d) => chapter <= IVAN_RACES || d.code !== 'PET')
    .map((d) => (d === seat ? me : other(d.id)));
}

const chapterOf = (moment: Moment): number => CHAPTERS.findIndex((c) => c.moment.id === moment.id) + 1;

/** What the engine has to be built with for a moment. */
export function momentSession(moment: Moment, opts: MomentOptions): {
  def: TrackDefinition; config: SessionConfig; field: Driver[];
} {
  const field = storyField(moment, opts.name);
  let order = field;
  if (moment.start === 'grid') {
    const rest = pecking(field.filter((d) => d.id !== STORY_ID));
    order = [...rest.slice(0, moment.place - 1), field.find((d) => d.id === STORY_ID) as Driver, ...rest.slice(moment.place - 1)];
  }
  const lap = moment.start === 'lap';
  return {
    def: getCircuit(moment.circuit),
    field: order,
    config: {
      kind: lap ? 'qualifying' : 'race',
      name: moment.title,
      durationS: lap ? 1800 : 0,
      laps: lap ? 0 : moment.of,
      playerIndex: order.findIndex((d) => d.id === STORY_ID),
      standingStart: moment.start === 'grid',
      pitLaneStart: lap,
      mandatoryStop: false,
      noBreakdowns: true,
      noStrategist: true,
      conditions: 'dry',
      aiDifficulty: opts.difficulty,
      seed: lap ? LAP_SEED : opts.seed,
    },
  };
}

interface Waiting { cue: RadioCue; rank: number; until: number }

/** What matters most, and for how many seconds it is still worth saying. */
const URGENCY: Record<string, [rank: number, freshS: number]> = {
  flag: [100, 1e9], script: [90, 25], box: [80, 6], released: [80, 8], stopped: [80, 4],
  rain: [75, 25], passed: [70, 14], passedBy: [70, 12], lastLap: [65, 25], grid: [60, 1e9], lights: [60, 20],
  offTrack: [55, 7], contact: [55, 10], wall: [55, 10], lockup: [50, 4], pointsLost: [50, 10],
  within: [45, 6], firstPass: [45, 12], firstCorner: [45, 12], lapsLeft: [40, 25], seconds: [35, 25], halfway: [30, 40],
};

export class MomentDirector {
  readonly car: CarEntry;
  readonly goals: GoalView[];
  readonly need: NeedPlace;
  /** Set when the moment is over, however it ended. */
  result: MomentResult | null = null;
  /** Laps lost to the track limits, on a flying lap. */
  tries = 0;
  /** Somebody is on the radio. The game's own chatter waits. */
  talking = false;
  /** Every cue that was read out, in order. */
  readonly said: { cue: Cue; atS: number }[] = [];

  private readonly flags = new Set<Flag>();
  private readonly fired = new Set<RadioCue>();
  private waiting: Waiting[] = [];
  private quietUntil = 0;
  private tick = 0;
  private readonly autopilot: AIVehicleController;
  /** The player's own aids, while the computer drives without them. */
  private aids: DriverAids | null = null;
  private atWheel = false;
  private readonly from: number;
  private readonly length: number;
  private readonly corner: number;
  /** Cars that began behind the player, and those that began ahead. */
  private readonly beganBehind = new Set<CarEntry>();
  private readonly beganAhead = new Set<CarEntry>();
  /** For each car, since when it has been on the other side of the player than it began. */
  private readonly swapped = new Map<CarEntry, number>();
  private readonly passes = new Set<string>();
  private readonly losses = new Set<string>();
  private hits = 0;
  private solid = 0;
  private wasRequested = false;
  private wasInBox = false;
  private wasInLane = false;
  private offS = 0;
  private laneAt = -99;
  private lockS = 0;
  private wasScoring: boolean;
  private rained = false;
  private crash: { car: CarEntry; state: 'waiting' | 'going' | 'gone' | 'told'; atS: number } | null = null;
  private lapStarted = false;
  private lapHalf = false;
  private boxed: 'first' | 'late' | null = null;
  private ended = false;
  /** The others have long been home, and the player is not. */
  private late = false;
  private leaderHomeS = 0;
  private readonly lights: number;

  constructor(
    readonly engine: RaceEngine, readonly moment: Moment, readonly save: StorySave, readonly opts: MomentOptions,
  ) {
    this.car = engine.playerCar as CarEntry;
    this.length = engine.track.length;
    this.need = needOf(save);
    this.goals = [moment.goal, ...moment.extra].map((goal) => ({
      goal, label: goal.label.replace('{need}', ORDINALS[this.need]), state: 'off', note: '',
    }));
    this.autopilot = new AIVehicleController(this.car.driver, engine.track, opts.seed ^ 0x51, 'hard');
    if (moment.start === 'rolling') this.placeRolling();
    // On the grid the others start on what they planned, and the player on what the script says.
    if (moment.start === 'grid' && moment.tyre) {
      this.car.plan = [{ compound: moment.tyre.compound, pitOnLap: -1 }];
      this.car.targetPitLap = -1;
      engine.fitStartingTyres();
    }
    if (moment.start === 'lap') this.placeForLap();
    this.autopilot.nodeHint = engine.track.indexAt(this.car.s);
    if (moment.power) this.hurt(moment.power);
    if (moment.rainInS !== undefined) engine.weather.rainAt(moment.rainInS - (this.gentle ? 14 : 0), 0.7, 22);
    if (moment.crash) {
      const car = this.find(moment.crash.car);
      if (car) this.crash = { car, state: 'waiting', atS: 0 };
    }
    for (const c of engine.cars) if (c !== this.car) (this.aheadOfMe(c) ? this.beganAhead : this.beganBehind).add(c);
    this.from = this.car.totalDistance;
    this.corner = firstCornerPast(engine.track);
    this.wasScoring = this.placeOnRoad() <= 10;
    this.solid = this.car.damage.hitsBy.solid;
    this.setLevel(opts.difficulty);
    // Five laps behind a safety car is not a moment. Somebody else's accident gets its flags and no more.
    engine.raceControl.mostSevere = moment.crash ? 'vsc' : 'none';
    engine.holdOpen = true;
    this.lights = engine.startLights;
    engine.onContact = (a, b, severity) => this.touched(a, b, severity);
    this.judge();
  }

  // -------------------------------------------------------------------------
  // Setting it up
  // -------------------------------------------------------------------------

  private find(code: string): CarEntry | undefined {
    return this.engine.cars.find((c) => c.driver.code === code);
  }

  /** Metres per second the timing tower turns a distance into a gap with. */
  private get pace(): number { return this.engine.referencePaceMs(); }

  /**
   * A race that is already going. The gaps are the timing tower's, so the
   * player reads on the screen what the script says.
   */
  private placeRolling(): void {
    const { engine, moment, length } = this;
    const { track } = engine;
    const lapS = track.referenceLapTime * RACE_PACE;
    const at0 = (moment.lap - 1) * length + startOf(track);

    const near = [...moment.near ?? []].sort((a, b) => a.gapS - b.gapS);
    const nearby = new Set(near.map((n) => n.car));
    const rest = pecking(engine.cars.map((c) => c.driver))
      .map((d) => this.find(d.code) as CarEntry)
      .filter((c) => c !== this.car && !nearby.has(c.driver.code));
    const ahead = near.filter((n) => n.gapS < 0), behind = near.filter((n) => n.gapS > 0);
    const farAhead = rest.slice(0, moment.place - 1 - ahead.length);
    const farBehind = rest.slice(farAhead.length);
    // Nobody is a lap down, and nobody will be: the race ends for everybody when the leader is home.
    const room = lapS * 0.27;
    const gaps = new Map<CarEntry, number>([[this.car, 0]]);
    for (const n of near) { const c = this.find(n.car); if (c) gaps.set(c, n.gapS); }
    const spread = (cars: CarEntry[], first: number, sign: 1 | -1): void => {
      const step = Math.min(5.5, (room - first) / Math.max(1, cars.length));
      cars.forEach((c, i) => {
        gaps.set(c, sign * (first + step * (i + 1) * (0.86 + 0.28 * jitter(c, this.opts.seed))));
      });
    };
    spread(farAhead.reverse(), Math.max(2, -(ahead[0]?.gapS ?? 0)), -1);
    spread(farBehind, Math.max(2, behind[behind.length - 1]?.gapS ?? 0), 1);

    // The tower reckons with the leader's last lap.
    const lastLap = (c: CarEntry): number => lapS * (1 + 0.012 * jitter(c, 7));
    const leader = [...gaps].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
    const pace = length / lastLap(leader);
    for (const [car, gapS] of gaps) {
      const along = at0 - gapS * pace;
      const s = wrapDistance(along, length);
      const i = track.indexAt(s);
      // The solver's speeds are for a light car on new tyres. In a corner that is too much.
      const share = clearRoad(track, s, 1.5) >= 1.5 ? 0.9 : 0.8;
      car.placeOnTrack(track, s, track.lineOffset[i], track.targetSpeed[i] * share);
      car.totalDistance = along;
      car.lap = Math.floor(along / length) + 1;
      car.lapStartTime = 0;
      car.slicksUntilLap = moment.near?.find((n) => n.car === car.driver.code)?.slicksUntilLap ?? 0;
      car.holdClock(engine.time - (s / length) * lapS);
      // Three equal shares are close enough for the lap that is half done.
      car.currentSectorIndex = track.sector[i] - 1;
      car.lastLapTime = lastLap(car);
      car.bestLapTime = lapS * (0.975 + 0.01 * jitter(car, 11));
      car.pulledAway = true;
      car.ai?.onRejoinTrack();
      const script = moment.near?.find((n) => n.car === car.driver.code);
      const mine = car === this.car;
      const tyre = mine ? moment.tyre : script?.tyre ? { compound: script.tyre, ageLaps: script.ageLaps ?? 12 } : undefined;
      this.dress(car, tyre ?? { compound: jitter(car, 3) > 0.5 ? 'hard' : 'medium', ageLaps: 11 + Math.round(9 * jitter(car, 5)) },
        this.gentle && script && script.gapS < 0 ? 0.08 : 0);
    }
    engine.standings.sort((a, b) => b.totalDistance - a.totalDistance);
    engine.standings.forEach((c, i) => { c.position = i + 1; });
  }

  /** Worn tyres, a nearly empty tank, and the stop already made. */
  private dress(car: CarEntry, tyre: { compound: 'soft' | 'medium' | 'hard'; ageLaps: number }, gone = 0): void {
    const { moment, engine } = this;
    const { track } = engine;
    const life = stintLife(car.team, car.driver, track.def, moment.of)[tyre.compound];
    const spec = getCompound(tyre.compound);
    for (const t of [car.physics.frontTires, car.physics.rearTires]) {
      t.fit(tyre.compound, (spec.optimalTempMinC + spec.optimalTempMaxC) / 2);
      // The strategist counts a life down to the cliff, at 0.4. Nobody would be left out there to fall off it.
      t.wear = Math.max(0.5, 1 - 0.6 * (tyre.ageLaps / life)) - gone;
      t.lapsOnSet = tyre.ageLaps;
      t.distanceOnSet = tyre.ageLaps * track.length;
    }
    const before: CompoundId = tyre.compound === 'medium' ? 'hard' : 'medium';
    const stopped = Math.max(1, moment.lap - tyre.ageLaps);
    car.compound = tyre.compound;
    car.usedCompounds.length = 0;
    car.usedCompounds.push(before, tyre.compound);
    car.plan = [{ compound: before, pitOnLap: stopped }, { compound: tyre.compound, pitOnLap: -1 }];
    car.targetPitLap = -1;
    car.lastPitLap = stopped;
    car.pitStops = 1;

    const lapS = track.referenceLapTime * RACE_PACE;
    const perLap = lapS * BURN_L_PER_S * Math.pow(car.team.performance.powerMult, 2 / 3);
    const left = moment.of - car.lap + 1 - car.s / track.length;
    car.physics.fuelL = perLap * (left * 1.08 + 0.7);
    // The engineer and the drivers work out what a lap costs from what has gone since the start.
    car.setup.fuelLoadL = car.physics.fuelL + perLap * (car.lap - 1 + car.s / track.length);
  }

  /** The last lap of qualifying: everybody else has a time, and is in the garage. */
  private placeForLap(): void {
    const { engine, car } = this;
    const { track } = engine;
    const level = Math.max(0, levelOf(this.opts.difficulty) + (this.moment.rivals ?? 0));
    for (const c of engine.cars) {
      if (c === car) continue;
      c.releaseTimer = Infinity;
      c.lap = 2;
      c.bestLapTime = c.lastLapTime = lapToBeat(c.driver.code, level);
      const share = [track.def.sector1EndS, track.def.sector2EndS - track.def.sector1EndS, track.length - track.def.sector2EndS];
      share.forEach((m, i) => { c.bestSectors[i] = c.lastSectors[i] = c.bestLapTime * (m / track.length); });
    }
    const s = placeBefore(track, 0, RUN_UP_S);
    const i = track.indexAt(s);
    car.placeOnTrack(track, s, track.lineOffset[i], track.targetSpeed[i] * 0.88);
    car.releaseTimer = 0;
    car.inPitLane = false;
    car.leftThePits = true;
    car.pulledAwayFromBox = true;
    car.servicedThisVisit = false;
    car.onOutLap = true;
    car.pulledAway = true;
    this.readyForLap();
  }

  /**
   * Everything a flying lap needs. Also given again after a lap that was
   * deleted: a second try on worn tyres and an empty battery is two and a half
   * seconds slower, which is no second try.
   */
  private readyForLap(): void {
    const { car } = this;
    const tyre = this.moment.tyre ?? { compound: 'soft', ageLaps: 0 };
    const spec = getCompound(tyre.compound);
    for (const t of [car.physics.frontTires, car.physics.rearTires]) {
      t.fit(tyre.compound, spec.optimalTempMinC + 4);
      t.lapsOnSet = 1;
    }
    car.compound = tyre.compound;
    car.physics.fuelL = 6;
    car.setup.fuelLoadL = 6;
    car.physics.batteryJ = car.physics.spec.batteryCapacityJ;
  }

  /**
   * Easy and beginner. The computer is not slower than its slowest, and in this
   * car that is not slow enough to pass. So the tyres of the cars in front are
   * nearer their end, and there is a little longer to make up your mind about
   * the rain before the pit lane goes by.
   */
  private get gentle(): boolean { return aiLevelOf(this.opts.difficulty) <= 25; }

  /** The difficulty the player chose, moved as far as this moment needs. */
  setLevel(difficulty: AIDifficultyId): void {
    const { moment, engine } = this;
    if (moment.start === 'lap') return;
    const ask = moment.goal.kind === 'need' ? NEED_LEVEL[this.need] : 0;
    for (const c of engine.cars) {
      const near = moment.near?.find((n) => n.car === c.driver.code)?.level;
      // On the gentle settings nobody near the player drives harder than the rest, but a little less hard.
      const own = near === undefined ? moment.rivals ?? 0 : this.gentle ? Math.min(-4, near) : near;
      c.ai?.setDifficulty(Math.min(100, Math.max(0, levelOf(difficulty) + own + ask)));
    }
  }

  /** Power lost for good, through the damage the car already knows about. */
  private hurt(power: number): void {
    const { car } = this;
    // `CarDamage.applyTo`: 0.55 of the power is there with no health left at all.
    car.damage.health.engine = Math.max(0.3, (power - 0.55) / 0.45);
    car.damage.anyDamage = true;
    car.physics.spec = car.damage.applyTo(car.physics.baseSpec);
  }

  // -------------------------------------------------------------------------
  // The hand-over
  // -------------------------------------------------------------------------

  /** Seconds since the moment began. */
  get t(): number { return this.engine.time; }

  /** Seconds until the player has the car. Zero once they have. */
  get handover(): number {
    if (this.moment.start === 'grid') return 0;
    return Math.max(0, READY_S - this.t);
  }

  /**
   * The computer has the wheel until the hand-over. To be asked before every
   * step. Returns false, and touches nothing, while the player is driving.
   */
  drive(dt: number, out: VehicleControls): boolean {
    const { car, engine } = this;
    if (this.handover <= 0) {
      if (this.atWheel) {
        this.atWheel = false;
        engine.playerAids = this.aids ?? engine.playerAids;
        this.aids = null;
        // The computer steers by the slip of the tyre. Left set, it would hold the wheel against a player without aids.
        car.physics.slipSteerRad = 0;
        car.physics.slipSteerBlend = 0;
      }
      return false;
    }
    this.atWheel = true;
    // The aids are for the player's hands, and would correct the computer's.
    if (engine.playerAids !== NO_AIDS) { this.aids = engine.playerAids; engine.playerAids = NO_AIDS; }
    // Passing somebody is the player's to do. The computer pulled out behind a car seventy metres
    // ahead, and handed the wheel over on the wrong side of the road.
    const { perception } = car, far = perception.ahead !== null && perception.ahead.gapM > LEAVE_IT_M;
    const c = this.autopilot.update(dt, car.physics, car.s, car.lateral, far ? { ...perception, ahead: null } : perception);
    out.throttle = c.throttle; out.brake = c.brake; out.steer = c.steer;
    out.gearRequest = 0; out.reverse = false; out.drsRequested = false;
    out.pitLimiter = false; out.speedLimitMs = 0;
    return true;
  }

  // -------------------------------------------------------------------------
  // Watching it
  // -------------------------------------------------------------------------

  /** After every step of the engine. */
  update(dt: number): void {
    this.watch(dt);
    this.stage();
    if (!this.engine.started && this.t < LIGHTS_WAIT_S && (this.t < 0.5 || !this.quiet)) this.engine.startLights = this.lights;
    this.tick += dt;
    if (this.tick < 0.05) return;
    this.tick = 0;
    if (!this.ended) {
      this.follow();
      this.judge();
      this.checkEnd();
    }
    this.talk();
  }

  /** Metres the player is ahead of a car, on the road. */
  private lead(c: CarEntry): number { return this.car.totalDistance - c.totalDistance; }
  private aheadOfMe(c: CarEntry): boolean { return !c.retired && this.lead(c) < 0; }
  /** Seconds the player is ahead of a car, as the tower counts them. */
  gapTo(c: CarEntry): number { return this.lead(c) / this.pace; }

  placeOnRoad(): number {
    if (this.moment.start === 'lap') return this.gridPlace();
    let place = 1;
    for (const c of this.engine.cars) if (c !== this.car && this.beats(c)) place++;
    return place;
  }

  /** Whether that car is ahead, with the seconds the stewards gave out counted once there is a flag. */
  private beats(c: CarEntry): boolean {
    const { car } = this;
    if (c.retired || c.disqualified) return false;
    // A car that has had the flag a lap down has not beaten anybody still going.
    if (!car.finished && !c.finished) {
      // Side by side, as on every row of the grid: whoever was in front stays in front.
      return c.totalDistance > car.totalDistance || (c.totalDistance === car.totalDistance && c.position < car.position);
    }
    if (!car.finished) return c.lap > car.lap;
    if (c.finished && c.lap !== car.lap) return c.lap > car.lap;
    // Still going, and further than a player who had the flag a lap down.
    if (!c.finished && this.lead(c) < 0) return true;
    const theirs = c.finished ? c.finishTime : car.finishTime + Math.max(0.05, this.lead(c) / this.pace);
    return theirs + c.penaltySeconds < car.finishTime + car.penaltySeconds;
  }

  private gridPlace(): number {
    const mine = this.car.bestLapTime;
    if (mine <= 0) return this.engine.cars.length;
    return 1 + this.engine.cars.filter((c) => c !== this.car && c.bestLapTime > 0 && c.bestLapTime < mine).length;
  }

  private touched(a: CarEntry, b: CarEntry, severity: number): void {
    if (a !== this.car && b !== this.car) return;
    if (severity < TOUCH || this.ended || this.handover > 0) return;
    const them = a === this.car ? b : a;
    if (severity >= KNOCK) this.fire('contact');
    // Being run into is not hitting somebody.
    if (loopDelta(this.car.s, them.s, this.length) < -2.5) return;
    this.hits++;
  }

  private watch(dt: number): void {
    const { car, engine } = this;
    if (this.ended || this.handover > 0) return;
    // The way out of the pits runs beside the road for a while.
    if (car.inPitLane) this.laneAt = this.t;
    const off = this.t - this.laneAt > 8 && Math.abs(car.lateral) > engine.track.halfWidthAt(car.s) + 1.2;
    this.offS = off ? this.offS + dt : 0;
    this.lockS = car.physics.wheelsLocked && car.physics.speedMs > 20 ? this.lockS + dt : 0;
    if (this.lockS > 0.35) this.fire('lockup');
    if (this.offS > 0.5 && this.moment.start !== 'lap') this.fire('offTrack');
    if (car.damage.hitsBy.solid > this.solid) {
      this.solid = car.damage.hitsBy.solid;
      this.walls++;
      this.fire('wall');
      this.fire('contact');
    }
    if (car.pitRequested && !this.wasRequested) this.fire('box');
    this.wasRequested = car.pitRequested;
    if (car.inPitBox && !this.wasInBox) this.fire('stopped');
    if (!car.inPitBox && this.wasInBox) this.fire('released');
    this.wasInBox = car.inPitBox;
    if (car.inPitLane && !this.wasInLane && this.boxed === null) {
      const g = this.moment.extra.concat(this.moment.goal).find((x) => x.kind === 'boxBefore');
      const rival = g?.kind === 'boxBefore' ? this.find(g.car) : undefined;
      this.boxed = rival && (rival.pitStops > this.stopsAtStart(rival) || rival.inPitLane) ? 'late' : 'first';
    }
    this.wasInLane = car.inPitLane;
  }
  private walls = 0;
  private stopsAtStart(_c: CarEntry): number { return this.moment.start === 'rolling' ? 1 : 0; }

  /** Places won and lost, laps, and the clock: everything a cue can wait for. */
  private follow(): void {
    const { car, engine, moment, t } = this;

    for (const c of engine.cars) {
      if (c === car || moment.start === 'lap') continue;
      const swap = this.beganBehind.has(c) ? this.aheadOfMe(c) : this.lead(c) > 0 && !c.retired;
      if (!swap) { this.swapped.delete(c); continue; }
      const since = this.swapped.get(c) ?? t;
      this.swapped.set(c, since);
      // A pass is a pass when it has lasted, and when it was on the road.
      if (t - since < 1.2 || c.inPitLane || car.inPitLane) continue;
      const code = c.driver.code;
      if (this.beganAhead.has(c) && !this.passes.has(code)) {
        this.passes.add(code);
        this.fire('passed', code);
        if (car.totalDistance > this.corner || moment.start !== 'grid') this.fire('firstPass');
      } else if (this.beganBehind.has(c) && !this.losses.has(code)) {
        this.losses.add(code);
        this.fire('passedBy', code);
      }
    }
    for (const c of this.beganAhead) {
      const flag = 'passed-' + c.driver.code;
      if (this.lead(c) > 0 || c.retired) this.flags.add(flag); else this.flags.delete(flag);
    }
    // Nobody is told about the car behind when it is not behind any more.
    for (const c of this.beganBehind) {
      const flag = 'lost-' + c.driver.code;
      if (this.aheadOfMe(c) || c.retired) this.flags.add(flag); else this.flags.delete(flag);
    }

    const scoring = this.placeOnRoad() <= 10;
    if (this.wasScoring && !scoring && !car.inPitLane) this.fire('pointsLost');
    this.wasScoring = scoring;

    if (engine.started || moment.start !== 'grid') {
      if (moment.start === 'grid') this.fire('lights');
      if (car.totalDistance > this.corner) this.fire('firstCorner');
    } else this.fire('grid');
    if (moment.start === 'lap') this.followLap();
    else {
      const end = moment.of * this.length;
      if (car.totalDistance - this.from > (end - this.from) / 2) this.fire('halfway');
      // Not said late: words that had to wait for a place may be waiting still at the last corner.
      if (car.lap === moment.of && car.s < this.length / 2) this.fire('lastLap');
    }

    for (const r of moment.radio) {
      const { cue } = r;
      if (cue.at === 'seconds' && t >= cue.n) this.queue(r);
      if (cue.at === 'lapsLeft') {
        const left = moment.of - car.lap + 1;
        if (car.lap > 0 && left === cue.n && car.s / this.length >= (cue.share ?? 0)) this.queue(r);
      }
      if (cue.at === 'within' && this.handover <= 0) {
        const c = this.find(cue.car);
        if (!c || c.retired || c.inPitLane || car.inPitLane) continue;
        // On the side it began: "he is right behind you" is wrong once he has gone past.
        const side = this.beganAhead.has(c) ? -1 : 1;
        const gap = this.gapTo(c) * side;
        if (gap > 0 && gap <= (cue.gapS ?? 1)) this.queue(r);
      }
    }

    if (engine.weather.rainRate > 0.12 && !this.rained) { this.rained = true; this.fire('rain'); }
  }

  /** One lap against the clock. */
  private followLap(): void {
    const { car } = this;
    if (car.onOutLap) return;
    if (!this.lapStarted) { this.lapStarted = true; this.fire('lights'); }
    if (car.s > this.length / 2 && car.s < this.length * 0.6 && !this.lapHalf) {
      this.lapHalf = true;
      if (!car.currentLapInvalidated) this.fire('halfway');
    }
    if (car.currentLapInvalidated) this.fire('offTrack');
    const tries = Math.max(0, car.lap - 1 - (car.bestLapTime > 0 ? 1 : 0));
    if (tries > this.tries && tries < LAP_TRIES) this.readyForLap();
    this.tries = tries;
  }

  /** The accident that has to happen. */
  private stage(): void {
    const { crash, moment, engine, t } = this;
    if (!crash || !moment.crash) return;
    const c = crash.car;
    if (crash.state === 'waiting') {
      if (t < moment.crash.afterS || (moment.rainInS !== undefined && engine.weather.wetness < 0.1)) return;
      if (c.retired) { crash.state = 'gone'; crash.atS = t; this.fire('script', 'crash'); return; }
      if (c.inPitLane || c.finished) return;
      const late = t > moment.crash.afterS + 150;
      const spot = engine.track.def.corners?.find((k) => k.name === CRASH_AT[moment.circuit])?.s;
      const to = spot === undefined ? 0 : loopDelta(c.s, spot, this.length);
      if (!late && (to < 0 || to > 70)) return;
      // Out of everybody's way, the player's above all.
      const close = engine.cars.some((o) => o !== c && !o.retired
        && Math.abs(loopDelta(c.s, o.s, this.length)) < (o === this.car ? 60 : 14));
      if (close && !late) return;
      crash.state = 'going';
      crash.atS = t;
      // The brakes go on, the car does not turn, and the grass does nothing for it.
      const side = Math.sign(engine.track.lineCurvature[engine.track.indexAt(wrapDistance(c.s + 60, this.length))]) || 1;
      c.staged = {
        throttle: 0.35, brake: 0, steer: -0.12 * side, drsRequested: false, ersMode: 'balanced',
        gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false,
      };
      return;
    }
    if (crash.state === 'going') {
      const hit = c.damage.hitsBy.solid > 0 && t - crash.atS > 0.4;
      if (!c.retired && !(hit && c.physics.speedMs < 25) && t - crash.atS < 9) return;
      if (!c.retired) c.retire('Accident', t, 0.8);
      c.staged = null;
      crash.state = 'gone';
      crash.atS = t;
      this.fire('script', 'crash');
      return;
    }
    if (crash.state === 'gone' && t - crash.atS > CRASH_OK_S) {
      crash.state = 'told';
      this.fire('script', 'crash-ok');
    }
  }

  // -------------------------------------------------------------------------
  // The goals
  // -------------------------------------------------------------------------

  private judge(): void { for (const v of this.goals) this.judgeOne(v); }

  private judgeOne(v: GoalView): void {
    const { car, moment } = this;
    const g = v.goal;
    const over = this.ended;
    const out = car.retired || this.late;
    const set = (yes: boolean, note = ''): void => {
      v.note = note;
      v.state = over ? (yes ? 'done' : 'missed') : yes ? 'on' : 'off';
    };
    const place = this.placeOnRoad();
    switch (g.kind) {
      case 'finish':
        v.state = car.finished ? 'done' : out ? 'missed' : 'on';
        v.note = car.finished || out ? '' : lapsLeft(moment.of - Math.max(1, car.lap) + 1);
        return;
      case 'place':
      case 'need': {
        const want = g.kind === 'need' ? this.need : g.place;
        set(!out && place <= want, out ? 'Out' : 'P' + place);
        return;
      }
      case 'gridPlace': {
        if (car.bestLapTime > 0) { set(place <= g.place, 'P' + place); return; }
        const beat = this.timeFor(g.place);
        const d = this.lapDelta(beat);
        if (over) set(false);
        else if (d === null) { v.state = 'off'; v.note = clock(beat); } else { v.state = d < 0 ? 'on' : 'off'; v.note = signed(d); }
        return;
      }
      case 'team': {
        const c = this.find(g.car);
        const his = c && !c.retired ? this.placeOf(c) : 99;
        const best = Math.min(out ? 99 : place, his);
        set(best === 1, best === 99 ? 'Out' : best === his ? 'Rory is P' + his : 'P' + best);
        return;
      }
      case 'ahead':
      case 'behind': {
        const c = this.find(g.car);
        if (!c) { set(g.kind === 'ahead' && !out); return; }
        const gap = this.gapTo(c);
        const leading = c.retired || !this.beats(c);
        const yes = leading === (g.kind === 'ahead');
        const s = Math.abs(gap).toFixed(1) + ' s';
        const note = c.retired ? 'Out' : Math.abs(gap) < 0.05 ? 'Side by side' : yes ? 'by ' + s : s + ' short';
        set(!out && yes && !(g.kind === 'behind' && c.retired), over ? '' : note);
        return;
      }
      case 'clean': {
        const bad = moment.start === 'lap' ? this.tries > 0 || (!car.onOutLap && car.currentLapInvalidated) : this.hits + (g.walls ? this.walls : 0) > 0;
        if (v.state === 'missed') return;
        v.state = bad || out ? 'missed' : over ? 'done' : 'on';
        return;
      }
      case 'boxBefore': {
        if (v.state === 'done' || v.state === 'missed') return;
        const c = this.find(g.car);
        const theirs = !!c && (c.inPitLane || c.pitStops > this.stopsAtStart(c));
        v.state = this.boxed === 'first' ? 'done' : theirs || this.boxed === 'late' || over ? 'missed' : 'off';
        v.note = v.state === 'off' && this.rained ? 'Pit now' : '';
        return;
      }
    }
  }

  /** The time that is good for this place on the grid. */
  timeFor(place: number): number {
    const times = this.engine.cars.filter((c) => c !== this.car && c.bestLapTime > 0).map((c) => c.bestLapTime).sort((a, b) => a - b);
    return times[place - 1] ?? 0;
  }

  /** Seconds up (minus) or down on a lap of this time, here and now. Null before the lap has begun. */
  lapDelta(lapS: number): number | null {
    const { car, engine } = this;
    if (car.onOutLap || car.lap < 1 || car.currentLapInvalidated) return null;
    return car.currentLapTime(engine.time) - lapS * lapShare(engine.track, car.s);
  }

  // -------------------------------------------------------------------------
  // The end
  // -------------------------------------------------------------------------

  private checkEnd(): void {
    const { car, moment } = this;
    const lap = moment.start === 'lap';
    const lapDone = lap && (car.bestLapTime > 0 || this.tries >= LAP_TRIES);
    if (this.engine.raceControl.raceFinished) this.leaderHomeS ||= this.t;
    const late = this.leaderHomeS > 0 && this.t - this.leaderHomeS > HOME_S;
    if (!car.finished && !car.retired && !lapDone && !late) return;
    this.late = late && !car.finished && !lapDone;
    this.ended = true;
    this.judge();
    const [goal, ...extra] = this.goals.map((g) => g.state === 'done');
    const place = car.retired || this.late ? null : this.placeOnRoad();
    for (const a of moment.after) {
      const c = a.car ? this.find(a.car) : undefined;
      const yes = a.when === 'goal' ? goal : a.when === 'missed' ? !goal : a.when === 'out' ? car.retired
        : a.when === 'carPlace' ? !!c && !c.retired && this.placeOf(c) <= (a.place ?? 1)
          : a.when === 'extra0' ? extra[0] : a.when === 'extra1' ? extra[1] : a.when === 'carOut' ? !!c?.retired
          // A car that is out was neither passed nor followed home.
          : c !== undefined && !c.retired && place !== null && (this.beats(c) === (a.when === 'behindCar'));
      if (yes) this.flags.add(a.flag);
    }
    this.result = {
      place, goal, extra,
      flags: moment.after.map((a) => a.flag).filter((f) => this.flags.has(f)),
      points: this.points(place),
    };
    // Nothing said now is about the race that is over, except about its end.
    this.waiting = this.waiting.filter((w) => w.rank >= 90);
    if (place !== null) this.fire('flag');
  }

  /** For the team: the player's, and Ivan's while he is racing. */
  private points(place: number | null): number {
    const chapter = chapterOf(this.moment);
    if (this.moment.start === 'lap') return pointsFor(place === null ? null : racePlaceFrom(place));
    const ivan = chapter <= IVAN_RACES ? this.find('PET') : undefined;
    if (!ivan || ivan.retired) return pointsFor(place);
    return pointsFor(place) + pointsFor(this.placeOf(ivan));
  }

  /** Where another car is, or would be if the race ended now. */
  private placeOf(car: CarEntry): number {
    let his = 1;
    for (const c of this.engine.cars) {
      if (c === car || c.retired) continue;
      if (c === this.car ? !this.beats(car) : c.totalDistance > car.totalDistance) his++;
    }
    return his;
  }

  /** Nothing more to say, and nobody saying it. */
  get quiet(): boolean { return !this.talking && this.waiting.length === 0; }

  /** Lets go of the engine. */
  dispose(): void {
    this.engine.onContact = null;
    this.engine.holdOpen = false;
    if (this.crash) this.crash.car.staged = null;
    this.waiting = [];
  }

  // -------------------------------------------------------------------------
  // The radio
  // -------------------------------------------------------------------------

  private fire(at: Cue['at'], what?: string): void {
    for (const r of this.moment.radio) {
      const { cue } = r;
      if (cue.at !== at) continue;
      if (('car' in cue && cue.car !== what) || (cue.at === 'script' && cue.id !== what)) continue;
      this.queue(r);
    }
  }

  private queue(r: RadioCue): void {
    if (this.fired.has(r)) return;
    // Two ways of saying one thing: whichever came first was it, though the place may change after.
    const { at } = r.cue;
    if ((at === 'lastLap' || at === 'halfway') && [...this.fired].some((f) => f.cue.at === at)) return;
    if (!this.allowed(r.only)) {
      // At the flag there is no later. Anywhere else the flag may still turn.
      if (r.cue.at === 'flag') this.fired.add(r);
      return;
    }
    this.fired.add(r);
    const [rank, fresh] = URGENCY[r.cue.at] ?? [30, 20];
    this.waiting.push({ cue: r, rank, until: this.t + fresh });
  }

  private allowed(only: Only | undefined): boolean {
    if (!only) return true;
    const has = (f: Flag): boolean => this.flags.has(f) || this.save.flags.includes(f);
    const list = (f: Flag | Flag[] | undefined): Flag[] => (f === undefined ? [] : Array.isArray(f) ? f : [f]);
    return list(only.has).every(has) && !list(only.not).some(has);
  }

  private talk(): void {
    if (this.talking || this.waiting.length === 0) return;
    this.waiting = this.waiting.filter((w) => w.until >= this.t);
    this.waiting.sort((a, b) => b.rank - a.rank);
    const next = this.waiting[0];
    if (!next || (this.t < this.quietUntil && next.rank < 70)) return;
    this.waiting.shift();
    if (!this.allowed(next.cue.only)) return;
    const lines = next.cue.lines.filter((l) => this.allowed(l.only));
    if (lines.length === 0) return;
    this.said.push({ cue: next.cue.cue, atS: this.t });
    this.talking = true;
    const done = (): void => { this.talking = false; this.quietUntil = this.t + QUIET_S; };
    this.opts.say(lines).then(done, done);
  }
}

// ---------------------------------------------------------------------------
// Where on the lap
// ---------------------------------------------------------------------------

/** A number from 0 to 1 that is this car's own, the same every time. */
function jitter(car: CarEntry, salt: number): number {
  const x = Math.sin((car.driver.raceNumber + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Seconds from the line to each node, at the pace a race is driven. */
const clocks = new WeakMap<TrackSpline, Float32Array>();
function clockOf(track: TrackSpline): Float32Array {
  let t = clocks.get(track);
  if (t) return t;
  t = new Float32Array(track.count + 1);
  const step = track.length / track.count;
  for (let i = 0; i < track.count; i++) t[i + 1] = t[i] + step / Math.max(8, track.targetSpeed[i]);
  clocks.set(track, t);
  return t;
}

/** Share of the lap time that has gone at this distance. */
export function lapShare(track: TrackSpline, s: number): number {
  const t = clockOf(track);
  const at = (wrapDistance(s, track.length) / track.length) * track.count;
  const i = Math.min(track.count - 1, Math.floor(at));
  return (t[i] + (t[i + 1] - t[i]) * (at - i)) / t[track.count];
}

/** The place this many seconds of racing before another. */
function placeBefore(track: TrackSpline, s: number, seconds: number): number {
  const step = track.length / track.count;
  let at = s, left = seconds;
  while (left > 0) {
    at -= step;
    left -= step / Math.max(8, track.targetSpeed[track.indexAt(wrapDistance(at, track.length))] * 0.9);
  }
  return wrapDistance(at, track.length);
}

/** Metres covered from here in this many seconds of racing. */
function reach(track: TrackSpline, s: number, seconds: number): number {
  const step = track.length / track.count;
  let d = 0;
  for (let left = seconds; left > 0; d += step) {
    left -= step / Math.max(8, track.targetSpeed[track.indexAt(wrapDistance(s + d, track.length))] * 0.9);
  }
  return d;
}

/** Seconds of road from here with nothing to do but hold the throttle down, up to a limit. */
function clearRoad(track: TrackSpline, s: number, upTo: number): number {
  const step = track.length / track.count;
  let seconds = 0;
  for (let d = 0; seconds < upTo; d += step) {
    const i = track.indexAt(wrapDistance(s + d, track.length));
    const next = track.indexAt(wrapDistance(s + d + step * 2, track.length));
    if (Math.abs(track.lineCurvature[i]) > 0.0045 || track.targetSpeed[next] < track.targetSpeed[i] - 0.4) break;
    seconds += step / Math.max(8, track.targetSpeed[i]);
  }
  return seconds;
}

/**
 * Where a race that is already going picks up: at the start of a straight long
 * enough for the hand-over and some seconds after it, as early in the lap as
 * there is one. A little below zero is before the line, on the way over it.
 */
export function startOf(track: TrackSpline): number {
  const { length } = track;
  let best = 0, score = -Infinity;
  for (let s = -500; s < length * 0.6; s += 10) {
    const clear = clearRoad(track, s, READY_S + CLEAR_ROAD_S);
    if (clear < READY_S + 2 || s + reach(track, s, READY_S) < 10) continue;
    const worth = clear - 9 * Math.max(0, s / length);
    if (worth > score + 0.01) { score = worth; best = s; }
  }
  return best;
}

/** Just past the first corner of the lap. */
function firstCornerPast(track: TrackSpline): number {
  return (track.def.corners?.[0]?.s ?? 400) + 90;
}

const lapsLeft = (n: number): string => (n <= 1 ? 'Last lap' : n + ' laps left');
const signed = (d: number): string => (d < 0 ? '\u2212' : '+') + Math.abs(d).toFixed(2) + ' s';
export function clock(s: number): string {
  const m = Math.floor(s / 60);
  return m + ':' + (s - m * 60).toFixed(3).padStart(6, '0');
}
