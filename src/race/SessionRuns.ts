import { clamp, loopDelta, Rng, Vec2, wrapAngle } from '../core/MathUtils';
import { PIT_GARAGE_PARK_INSET_M, PIT_GARAGE_SPACING_M } from '../track/PitGeometry';
import { getCompound, type CompoundId } from '../data/tires';
import {
  driveOut, pathClearanceM, poseOn, pushedFrom, REAR_ARM_M, rollIn, NOSE_OUT,
  type FloorPath, type FloorPose,
} from './GaragePath';
import type { CarEntry } from './CarEntry';
import type { RaceEngine } from './RaceEngine';
import { wetCompoundFor } from './Weather';

/**
 * What the computer's cars do with a practice or a qualifying session: they wait
 * in the garage, drive out, warm the tyres up on a slow lap, do a fast one or a
 * few, come back in slowly, and are pushed back into the garage until next time.
 *
 * A session that starts on the circuit, and every race, has none of this.
 */
export type RunPhase = 'garage' | 'leaving' | 'out' | 'push' | 'cool' | 'in' | 'arriving';

export interface CarRun {
  phase: RunPhase;
  /** When this car wants to leave the garage, session seconds. Infinity: not again. */
  leaveAt: number;
  /** Fast laps meant for this run, and done on it. */
  pushes: number;
  /** One good time will do. */
  once: boolean;
  done: number;
  /** Times it has left the garage. */
  runs: number;
  /** Put on the road by somebody else, a staged scene or a test: keeps driving fast laps. */
  adopted: boolean;
  /** Its own share of the pace on a slow lap. */
  slowPace: number;
  /** Where it is on the way in or out of the garage. */
  path: FloorPath | null;
  distM: number;
  speedMs: number;
  /** Seconds until the crew have hold of it. */
  grabS: number;
  backwards: boolean;
  /** How far from the path it was when they took hold of it. */
  off: FloorPose;
  /** Seconds it has been waiting for a gap in the lane. */
  waitedS: number;
  /** Moves over for a faster car until then. */
  letByUntil: number;
  /** It is right behind. */
  close: boolean;
  /** It is on the tail of another slow one. */
  tight: boolean;
  lookAt: number;
  /** The pace, and the side of the road, that bring it to where the faster car can go by. */
  meetPace: number;
  meetSide: number;
  meetUntil: number;
}

/** How far off the pace of a fast lap the slow ones are. */
const OUT_PACE = 0.85, COOL_PACE = 0.74, GAP_PACE = 0.6;
/** Out of the garage: how fast, and how briskly. Pushed back in: at a walk. */
const ROLL_MS = 5.5, ROLL_ACCEL = 2.6, PUSH_MS = 1.9, PUSH_ACCEL = 0.9;
/** Rolling in to the crew. */
const STOP_DECEL = 3.2, STOP_DECEL_MAX = 9, TURN_IN_G = 8;
/** Metres of road the car pulls across in, and how far short of the box it waits if somebody is in the way. */
const PULL_IN_M = 22, HOLD_SHORT_M = 17;
/** On the way out it stops here, nose at the door, if somebody is coming. */
const DOOR_M = 5.2;
const GRAB_S = 1.4;
/** A car coming down the lane this near is waited for; less once we have been waiting a while. */
const LOOK_BACK_M = 55, LOOK_BACK_MIN_M = 45, LOOK_AHEAD_M = 19, PATIENCE_S = 9;
/** Least time in the garage between two runs: wheels, fuel, a word with the engineer. */
const TURNROUND_S = 14;
/** Two cars alongside each other's garage doors do not move at once. */
const NEXT_DOOR_M = PIT_GARAGE_SPACING_M * 1.5;
/** Fuel for a run, litres: what every car starts a session with. */
const RUN_FUEL_L = 40;
/** How near their working range the tyres are brought on a slow lap, and how fast, degrees and degrees a second. */
const WARM_BELOW_C = 12, HURRIED_BELOW_C = 26, WARM_RATE_C = 3;
/** A faster car this close behind is let by. */
const LET_BY_S = 3.2;
/** From this far back it is reckoned where they will meet, over this much road, and at which pace that is best. */
const MEET_LOOK_S = 12, MEET_AHEAD_M = 1100, MEET_PACES = [1, 0.92, 0.85, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3];
/** Passing takes from this long before they are level, seconds. */
const MEET_S = 0.55;
/** With the faster car this close behind it lifts on the next bit of road with room for two, to this pace. */
const CLOSE_M = 45, LIFT_PACE = 0.36;
/** What a car held up could be doing a moment later if it were not, m/s. */
const PICK_UP_MS = 14;
/** With nobody watching: seconds between two cars leaving. */
const HURRIED_GAP_S = 3.2;
/** Share of the field that goes out in the first part of the session. */
const SOON_SHARE = 0.75;
/** Share of the field content with one time in qualifying, if it is good enough and there is no time for a second run. */
const ONCE_SHARE = 0.5;
/** How far the order they go out in is from the order of the garages, as a share of the field. */
const LUCK = 0.3;
/** Between the line and a car that has moved off it, middle to middle, to be passed without a lift. */
const ROOM_M = 2.7;
/** Cornering at which a car on a fast lap does not leave the line, m/s². */
const PASSING_G = 14;
/** Up to this there is room on the inside or the outside of a car that keeps to the line. */
const ROOM_G = 24;
/** A bend this gentle, 1/m, is no bend to a car that has lifted. */
const OPEN_BEND = 1 / 45;

export class SessionRuns {
  private readonly rng: Rng;
  private readonly laneY: number;
  private readonly workY: number;
  private readonly out: FloorPath;
  private readonly back: FloorPath;
  private readonly stopX: number;
  private readonly tmp = new Vec2();
  /** Seconds from the line to each bit of the lap at full speed, and where there is room for a second car on the left and on the right of the line. */
  private readonly clock: number[] = [0];
  private readonly roomL: boolean[] = [];
  private readonly roomR: boolean[] = [];
  private readonly open: boolean[] = [];
  /** What a fast lap takes here today, once somebody has done one. */
  private lapS: number;
  private lapAt = -1;
  private readonly checkS: number[] = [];
  /** Nobody is watching. */
  private hurried = false;

  constructor(private readonly engine: RaceEngine, cars: readonly CarEntry[]) {
    const { pitGeom, track, config } = engine;
    this.rng = new Rng(config.seed ^ 0x5e5510);
    this.laneY = pitGeom.centre - pitGeom.garageFace;
    this.workY = (pitGeom.divider - pitGeom.garageFace) / 2;
    this.out = driveOut(this.laneY);
    this.back = pushedFrom(0, this.workY);
    this.stopX = poseOn(this.back, this.back.lengthM).x + REAR_ARM_M;
    this.lapS = track.referenceLapTime * 1.14;
    const n = Math.round(track.length / 10), ds = track.length / n;
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * ds, i = track.indexAt(s), v = track.targetSpeed[i], hw = track.halfWidthAt(s);
      this.clock.push(this.clock[k] + ds / Math.max(v, 8));
      const g = Math.abs(track.curvature[i]) * v * v, straight = g < ROOM_G;
      this.open.push(Math.abs(track.curvature[i]) < OPEN_BEND);
      const aside = Math.min(hw * 0.72, hw - 1.7);
      this.roomL.push(straight && aside - track.lineOffset[i] > ROOM_M);
      this.roomR.push(straight && aside + track.lineOffset[i] > ROOM_M);
    }

    const mine = cars.filter((c) => c.ai && !c.sittingOut);
    // Spread over the first part of the session, the quicker teams rather before the
    // others: a car that catches nobody has its lap to itself.
    const at = mine.map((car, i) => ({ car, key: (i + 0.5) / mine.length + this.rng.range(-LUCK, LUCK) }));
    const order = at.sort((a, b) => a.key - b.key).map((o) => o.car);
    order.forEach((car, i) => {
      const pace = this.rng.range(0.98, 1.03);
      this.checkS[car.index] = 0;
      car.run = {
        phase: 'garage', leaveAt: 0, pushes: 1, once: false, done: 0, runs: 0, adopted: false, slowPace: pace,
        path: null, distM: 0, speedMs: 0, grabS: 0, backwards: false, off: { x: 0, y: 0, th: 0, k: 0 }, waitedS: 0, letByUntil: -1, close: false, tight: false,
        lookAt: this.rng.next() * 0.1, meetPace: 1, meetSide: 0, meetUntil: -1,
      };
      this.parkInGarage(car);
      const share = (i + this.rng.next()) / order.length;
      const { soon, late } = this.firstSpreadS(car);
      // Most of them early on, and a few who sit and wait for the others to clean the road.
      car.run.leaveAt = 1.5 + (share < SOON_SHARE ? (share / SOON_SHARE) * soon
        : soon + (share - SOON_SHARE) / (1 - SOON_SHARE) * (late - soon));
      this.planRun(car);
      if (config.kind === 'practice') car.nextRunTyre = this.practiceTyre();
    });
  }

  // --- What the rest of the engine asks -------------------------------------

  /** On a lap that nobody is timing, and driving like it. */
  slow(car: CarEntry): boolean {
    const p = car.run?.phase;
    return p === 'out' || p === 'cool' || p === 'in';
  }

  /** Share of its full pace a car is doing this instant. */
  pace(car: CarEntry): number {
    const run = car.run;
    if (!run || !this.slow(car) || car.inPitLane || (this.hurried && run.phase === 'out')) return 1;
    const { time } = this.engine;
    let pace = this.ownPace(run);
    // Somebody faster is coming: to be met on a straight. Right behind, it lifts where there
    // is room to go by, and gets a move on where there is not.
    if (time < run.meetUntil) pace = run.meetPace;
    if (time < run.letByUntil && run.close) pace = this.openAt(car.s, 35) ? LIFT_PACE - (run.tight ? 0.1 : 0) : Math.max(pace, 0.7);
    if (run.phase === 'in') return pace;
    const { track } = this.engine;
    const toLine = track.length - car.s;
    const fast = track.length / this.lap();
    const left = this.leftS() - 5;
    // The clock comes first. A lap has to be started before it runs out.
    const needed = left > 0 ? toLine / (fast * left) : 1;
    if (needed > pace) return Math.min(needed * 1.06, 1);
    // Then a gap to the car in front, made in the last part of the lap.
    const ahead = car.perception.ahead;
    if (car.s > track.length * 0.62 && ahead && ahead.gapM < fast * 6
      && toLine / (fast * GAP_PACE) < left) pace = GAP_PACE;
    return pace;
  }

  /** The pace of its slow lap with nobody about. */
  private ownPace(run: CarRun): number {
    return (run.phase === 'out' ? OUT_PACE : COOL_PACE) * run.slowPace;
  }

  /** The side a car on a slow lap goes to for a faster one: +1 left, -1 right, 0 as it likes. */
  giveSide(car: CarEntry): number {
    return car.run && this.engine.time < car.run.meetUntil ? car.run.meetSide : 0;
  }

  /**
   * How fast to go so that the car behind comes by where there is room for two, and
   * not in the middle of a corner: its driver has been told how far back it is.
   */
  private planMeeting(car: CarEntry, run: CarRun, fast: CarEntry): void {
    const { track } = this.engine, L = track.length, n = this.clock.length - 1, ds = L / n;
    const lapF = fast.bestLapTime > 0 ? fast.bestLapTime : this.lap() * (fast.isPlayer ? 1.1 : 1);
    const kF = lapF / this.clock[n];
    const at = (s: number): number => {
      const x = s / ds, laps = Math.floor(x / n), i = Math.floor(x) - laps * n;
      return laps * this.clock[n] + this.clock[i] + (this.clock[i + 1] - this.clock[i]) * (x - Math.floor(x));
    };
    const s0 = car.s, gap = loopDelta(fast.s, s0, L), slow0 = at(s0), fast0 = at(s0 - gap + (s0 < gap ? L : 0)) - (s0 < gap ? this.clock[n] : 0);
    const own = this.ownPace(run);
    // Off the line already: it stays on that side, for the other driver has seen it go there.
    const side = this.engine.time < run.letByUntil ? run.meetSide : 0;
    // Still behind at the end of all that: no matter from far back, but not from close up.
    const later = 0.2 + 1.6 * clamp(1 - (slow0 - fast0) * kF / 8, 0, 1);
    let best = Infinity;
    for (const p of MEET_PACES) {
      let bad = 0, left = 0, right = 0, met = false;
      for (let d = 0; d < MEET_AHEAD_M; d += ds) {
        const t = at(s0 + d), mine = (t - slow0) * kF / p, theirs = (t - fast0) * kF;
        const behind = theirs - mine;
        if (behind > MEET_S) continue;
        if (behind < -MEET_S * 0.7) { met = true; break; }
        const i = Math.floor((s0 + d) / ds) % n;
        bad++;
        if (this.roomL[i]) left++;
        if (this.roomR[i]) right++;
      }
      const cost = (bad ? (bad - (side > 0 ? left : side < 0 ? right : Math.max(left, right))) * ds / 25 : 0) + (met ? 0 : later)
        + Math.abs(p - own) * 0.5 + (Math.abs(p - run.meetPace) < 0.1 ? 0 : 0.15);
      if (cost < best) { best = cost; run.meetPace = p; if (!side) run.meetSide = left >= right ? 1 : -1; }
    }
    run.meetUntil = this.engine.time + 0.8;
  }

  /** Has that car, on a slow lap, moved far enough aside for this one to go by on the line? */
  leavesTheLine(car: CarEntry, other: CarEntry): boolean {
    if (!this.slow(other) || this.slow(car) || this.engine.time >= other.run!.letByUntil) return false;
    const { track } = this.engine;
    // All the way to where this one will be past it.
    const v = other.physics.speedMs, gap = Math.max(loopDelta(car.s, other.s, track.length), 0);
    const reach = clamp(v * (gap + 12) / Math.max(this.couldDo(car) - v, 2), 40, 140);
    for (let d = -10; d <= reach; d += 10) {
      if (Math.abs(track.lineOffset[track.indexAt(other.s + d)] - other.lateral) < ROOM_M) return false;
    }
    return true;
  }

  /** Its speed in a moment, with nobody in front of it. */
  private couldDo(car: CarEntry): number {
    const { track } = this.engine, v = car.physics.speedMs;
    return Math.max(v, Math.min(track.targetSpeed[track.indexAt(car.s + v)], v + PICK_UP_MS));
  }

  /** Nothing but straights and gentle bends for that far: the other car can come by. */
  private openAt(s: number, m: number): boolean {
    const n = this.open.length, ds = this.engine.track.length / n;
    for (let d = 0; d <= m; d += ds) if (!this.open[Math.floor((s + d) / ds) % n]) return false;
    return true;
  }

  /** On a slow lap, with the other on a fast one. */
  givesWayTo(car: CarEntry, fast: CarEntry): boolean {
    return !this.slow(fast) && (this.slow(car) || (car.isPlayer && car.onOutLap));
  }

  /** Does this car pull out to pass that one, slow or not? Only where it is not cornering for its life. */
  passes(car: CarEntry, other: CarEntry): boolean {
    const { track } = this.engine, v = Math.max(car.physics.speedMs, 20);
    // Both of them all but stopped: there is time to go round.
    if (car.physics.speedMs < 17 && other.physics.speedMs < 11) return true;
    // As far as it takes to be past.
    const gap = Math.max(loopDelta(car.s, other.s, track.length), 0);
    const needS = (gap + 12) / Math.max(this.couldDo(car) - other.physics.speedMs, 2);
    if (needS > 6) return false;
    for (let d = 0; d <= v * Math.max(needS, 1.2) + 15; d += 10) {
      if (Math.abs(track.curvature[track.indexAt(car.s + d)]) * v * v > PASSING_G) return false;
    }
    return true;
  }

  /** Should this car move over for the one behind it? */
  letsBy(car: CarEntry): boolean {
    const run = car.run, { time, cars, track } = this.engine;
    if (!run || !this.slow(car) || car.inPitLane) return false;
    if (time >= run.lookAt) {
      run.lookAt = time + 0.1;
      const mine = car.physics.speedMs, letting = time < run.letByUntil;
      let next: CarEntry | null = null, nextS = MEET_LOOK_S, close = false;
      let mate: CarEntry | null = null, tight = false;
      // Not only the next car back: there may be another slow one in between.
      for (const o of cars) {
        if (o === car || o.inPitLane || o.retired || o.sittingOut) continue;
        if (this.slow(o)) {
          const up = loopDelta(car.s, o.s, track.length);
          if (up > 0 && up < 40) { mate = o; tight ||= up < 16; }
          continue;
        }
        const v = o.physics.speedMs, gap = loopDelta(o.s, car.s, track.length);
        if (gap < -4) continue;
        const inS = gap / Math.max(track.targetSpeed[track.indexAt(o.s)], 20);
        if (inS < nextS) { nextS = inS; next = o; }
        if (gap > Math.max(v, 20) * LET_BY_S || v < mine + (letting || gap < 25 ? -3 : 1.5)) continue;
        run.letByUntil = time + 0.5;
        if (gap < CLOSE_M) close = true;
      }
      run.close = close;
      run.tight = tight;
      if (next && time > run.meetUntil - 0.5) this.planMeeting(car, run, next);
      // Two of them giving way together do it in line and on one side, not next to each other.
      if (mate && run.meetUntil > time && mate.run!.meetUntil > time) run.meetSide = mate.run!.meetSide;
    }
    return time < run.letByUntil;
  }

  /** Is this car on its way to its garage, or does it want to be? */
  comingIn(car: CarEntry): boolean {
    const run = car.run;
    if (!run || run.adopted) return false;
    return run.phase === 'in';
  }

  /** Metres down the lane to where this car stops, or -1. */
  stopAheadM(car: CarEntry): number {
    if (car.run?.phase !== 'in' || !car.inPitLane) return -1;
    const toBox = loopDelta(car.s, car.pitBoxS, this.engine.track.length);
    const clear = this.floorClear(car, true);
    const m = toBox + (clear ? this.endX(car) : -HOLD_SHORT_M);
    return m > -12 ? Math.max(m, 0) : -1;
  }

  /** Is there nothing left for this car to do? A time on the board, and no more runs. */
  settled(car: CarEntry): boolean {
    const run = car.run;
    if (!run || run.adopted) return car.bestLapTime > 0 && car.lap >= 3;
    if (this.hurried) return car.bestLapTime > 0 && run.phase !== 'out';
    return car.bestLapTime > 0
      && (run.phase === 'in' || run.phase === 'arriving' || run.phase === 'garage')
      && run.leaveAt === Infinity;
  }

  /**
   * Nobody is watching: no waiting about in the garage, no slow laps, and it is done once
   * everybody has a time. Those who left first go on doing fast laps until then.
   */
  hurry(): void {
    if (this.hurried) return;
    this.hurried = true;
    const { cars, time } = this.engine;
    // In the order of the garages, the quick teams first, so that nobody is stuck behind somebody slower.
    const waiting = cars.filter((c) => c.run?.phase === 'garage' && c.run.leaveAt < Infinity);
    waiting.forEach((c, i) => {
      const run = c.run!;
      run.leaveAt = c.bestLapTime > 0 ? Infinity : time + 1.5 + i * HURRIED_GAP_S;
    });
  }

  // --- One step ---------------------------------------------------------------

  /** True if the car was held or moved here, and the driving is not for the physics. */
  step(car: CarEntry, dt: number): boolean {
    const run = car.run!;
    const parked = run.phase === 'garage' || run.phase === 'leaving' || run.phase === 'arriving';
    if (!car.inPitLane && parked) {
      // Lifted out of the garage and put on the road by somebody else.
      run.phase = car.onOutLap ? 'out' : 'push';
      run.adopted = true;
      run.path = null;
      car.inGarage = false;
      return false;
    }
    if (run.phase === 'garage') { this.wait(car, run, dt); return true; }
    if (run.phase === 'in' && car.inPitLane) this.pullIn(car, run);
    if (run.phase === 'leaving') { this.rollOut(car, run, dt); return true; }
    if (run.phase === 'arriving') { this.takeIn(car, run, dt); return true; }
    if ((run.phase === 'out' || run.phase === 'cool') && !car.inPitLane) this.warmTyres(car, dt);
    // Something wrong with it, or the wrong tyres for the weather: in at the next chance.
    if (run.phase !== 'in' && !run.adopted && !car.inPitLane && (this.checkS[car.index] += dt) > 1) {
      this.checkS[car.index] = 0;
      const wet = (c: CompoundId): boolean => getCompound(c).isWetWeather;
      if (car.tyreLeak.some((l) => l > 0) || car.damage.worst().health < 0.55
        || (wet(this.tyre(car)) !== wet(car.compound)
          && this.leftS() > this.inS(car) + TURNROUND_S + this.outS(car) + 5)) this.goIn(car, run);
    }
    return false;
  }

  /** On a slow lap the driver works the tyres, on the brakes and from side to side, so as not to start a fast one on cold ones. */
  private warmTyres(car: CarEntry, dt: number): void {
    const { frontTires, rearTires } = car.physics;
    for (const t of [frontTires, rearTires]) {
      const want = t.compound.optimalTempMinC - (this.hurried ? HURRIED_BELOW_C : WARM_BELOW_C);
      if (t.tempC < want) t.tempC = Math.min(want, t.tempC + WARM_RATE_C * dt);
    }
  }

  /** Over the line, on the circuit. */
  onLine(car: CarEntry): void {
    const run = car.run;
    if (!run || car.inPitLane) return;
    if (car.finished) { this.goIn(car, run); return; }
    if (run.phase === 'out' || run.phase === 'cool') { run.phase = 'push'; car.onInLap = false; return; }
    if (run.phase === 'in') return;
    run.done++;
    if (run.adopted) return;
    const left = this.leftS(), again = left > 1;
    if (this.hurried) {
      if (!again) this.goIn(car, run);
      return;
    }
    if (this.engine.config.kind === 'practice') {
      if (again && (run.done < run.pushes || car.bestLapTime <= 0)) return;
      this.goIn(car, run);
      return;
    }
    if (!again) { this.goIn(car, run); return; }
    if (car.bestLapTime <= 0) return;
    // Back in for new tyres if there is time for all of it. If not, a slow lap and
    // another go on these, or another go at once.
    if (left > this.inS(car) + TURNROUND_S + 8 + this.outS(car) + 6) this.goIn(car, run);
    else if (run.done >= 3 || (run.once && car.position <= (this.engine.config.advancing ?? 6))) this.goIn(car, run);
    else if (left > this.lap() / COOL_PACE + 8) { run.phase = 'cool'; car.onInLap = true; }
    else if (run.done < 2) return;
    else this.goIn(car, run);
  }

  private goIn(car: CarEntry, run: CarRun): void {
    run.phase = 'in';
    run.waitedS = 0;
    car.onInLap = true;
    this.planNext(car, run);
  }

  // --- The plan ----------------------------------------------------------------

  /** Seconds left on the clock, or Infinity. */
  private leftS(): number {
    const { config, time } = this.engine;
    return config.durationS > 0 ? config.durationS - time : Infinity;
  }

  private lap(): number {
    const { time, cars } = this.engine;
    if (time - this.lapAt > 5 || this.lapAt < 0) {
      this.lapAt = time;
      for (const c of cars) if (c.bestLapTime > 0) this.lapS = Math.min(this.lapS, c.bestLapTime * 1.03);
    }
    return this.lapS;
  }

  /** From the garage to the line at the end of the slow lap out. */
  private outS(car: CarEntry): number {
    const { track } = this.engine, { pitLane } = track.def;
    const lane = loopDelta(car.pitBoxS, pitLane.exitS, track.length) / (pitLane.speedLimitKph / 3.6);
    return 9 + lane + this.lap() * (1 - pitLane.exitS / track.length) / (OUT_PACE * 1.04);
  }

  /** From the line to standing in the garage. */
  private inS(car: CarEntry): number {
    const { track } = this.engine, { pitLane } = track.def;
    const lane = loopDelta(pitLane.entryS, car.pitBoxS, track.length) / (pitLane.speedLimitKph / 3.6);
    return 16 + lane + this.lap() * (pitLane.entryS / track.length) / (COOL_PACE * 1.04);
  }

  /** Over how long the first runs are spread, so that everybody still gets what they came for. */
  private firstSpreadS(car: CarEntry): { soon: number; late: number } {
    const T = this.leftS(), lap = this.lap(), out = this.outS(car);
    if (T === Infinity) return { soon: 100, late: 180 };
    const most = T * 0.35;
    const quick = T - (out + lap + 12);
    const from = (room: number): { soon: number; late: number } => {
      const soon = clamp(Math.min(most, room), 5, 300);
      return { soon, late: clamp(Math.min(T * 0.5, quick), soon, 600) };
    };
    if (this.engine.config.kind === 'practice') return from(quick);
    const two = T - (2 * out + lap + this.inS(car) + TURNROUND_S + 20);
    const slowBetween = T - (out + lap + lap / COOL_PACE + 12);
    return from(two > 45 ? two : slowBetween > 45 ? slowBetween : quick);
  }

  private planRun(car: CarEntry): void {
    const run = car.run!;
    run.done = 0;
    run.pushes = this.engine.config.kind === 'practice'
      ? this.rng.int(1, clamp(Math.round(this.leftS() / this.lap() / 2) + 1, 2, 6)) : 1;
    run.once = this.rng.next() < ONCE_SHARE;
  }

  /** When it goes out again, decided on the way in. */
  private planNext(car: CarEntry, run: CarRun): void {
    const { config, time, clockOut } = this.engine;
    const left = this.leftS(), out = this.outS(car);
    const ready = car.inGarage ? TURNROUND_S : this.inS(car) + TURNROUND_S;
    const spare = left - ready - out;
    if (clockOut || spare < 6) { run.leaveAt = car.bestLapTime > 0 || left < 1 ? Infinity : time + ready; return; }
    if (this.hurried) { run.leaveAt = car.bestLapTime > 0 ? Infinity : time + ready; return; }
    if (config.kind === 'practice') {
      run.leaveAt = time + ready + this.rng.range(6, Math.min(50, spare));
      return;
    }
    // The last run ends with the clock: over the line to start the lap with a little to spare.
    // In much the same order as at the start.
    const turn = clamp(1 - car.index / this.engine.cars.length + this.rng.range(-LUCK, LUCK), 0, 1);
    const last = Math.max(spare - 6 - turn * this.lap() * 1.3, 0);
    const whole = out + this.lap() + this.inS(car) + TURNROUND_S + 30;
    run.leaveAt = time + ready + (last > whole ? this.rng.range(10, Math.min(90, last - whole + 10)) : last);
  }

  private practiceTyre(): CompoundId {
    return this.rng.pick<CompoundId>(['soft', 'soft', 'medium', 'medium', 'hard']);
  }

  // --- In the garage ------------------------------------------------------------

  /** Stands the car in its garage, nose to the lane. */
  parkInGarage(car: CarEntry): void {
    const { track } = this.engine;
    const lat = this.engine.pitGeom.sign * (this.engine.pitGeom.garageFace + PIT_GARAGE_PARK_INSET_M);
    car.placeOnTrack(track, car.pitBoxS, lat, 0);
    this.settle(car);
    this.setPose(car, { x: 0, y: PIT_GARAGE_PARK_INSET_M + REAR_ARM_M, th: NOSE_OUT, k: 0 }, 0, 0);
    car.physics.stop();
    car.holdPose();
    car.renderX = car.prevX; car.renderZ = car.prevZ; car.renderHeading = car.prevHeading;
    car.renderS = car.s; car.renderLateral = car.lateral;
  }

  private settle(car: CarEntry): void {
    const run = car.run;
    if (run) { run.phase = 'garage'; run.path = null; run.speedMs = 0; run.waitedS = 0; }
    car.inGarage = true;
    car.inPitLane = true;
    car.inPitBox = false;
    car.pulledAwayFromBox = false;
    car.servicedThisVisit = true;
    car.onOutLap = true;
    car.onInLap = false;
    car.releaseTimer = 0;
  }

  private wait(car: CarEntry, run: CarRun, dt: number): void {
    const { time, raceControl, clockOut } = this.engine;
    car.holdPose();
    car.holdClock(time);
    car.physics.stop();
    car.appliedControls.throttle = 0;
    car.appliedControls.brake = 0;
    car.physics.rpm = car.physics.spec.idleRpm;
    if (time < run.leaveAt || clockOut || raceControl.pitExitClosed || car.finished) return;
    run.waitedS += dt;
    // No longer in time to start a lap.
    if (this.leftS() < this.outS(car) * 0.86) { run.leaveAt = Infinity; return; }
    if (!this.floorClear(car, false) || !this.laneClear(car, run)) return;
    if (this.tyre(car) !== car.compound) this.fit(car);
    run.phase = 'leaving';
    run.runs++;
    run.path = this.out;
    run.distM = run.speedMs = run.waitedS = 0;
    run.backwards = false;
    run.leaveAt = Infinity;
    this.planRun(car);
    car.inGarage = false;
    car.pulledAwayFromBox = true;
  }

  private rollOut(car: CarEntry, run: CarRun, dt: number): void {
    const p = car.physics, path = run.path!;
    let want = run.distM > path.lengthM - 6 ? ROLL_MS * 1.6 : ROLL_MS;
    // Stops with its nose at the door if somebody has turned up since.
    if (run.distM < DOOR_M && !this.laneClear(car, run)) {
      run.waitedS += dt;
      want = Math.sqrt(2 * ROLL_ACCEL * Math.max(DOOR_M - 0.1 - run.distM, 0));
    }
    run.speedMs += clamp(want - run.speedMs, -4 * ROLL_ACCEL * dt, ROLL_ACCEL * dt);
    run.distM += run.speedMs * dt;
    car.appliedControls.throttle = run.speedMs < want ? 0.09 : 0.05;
    car.appliedControls.brake = 0;
    this.setPose(car, poseOn(path, run.distM), run.speedMs, dt);
    if (run.distM < path.lengthM) return;
    // In the lane and pointing down it. The driver has it from here.
    const steer = p.steerAngleRad;
    p.placeAt(p.position.x, p.position.y, p.heading, run.speedMs);
    p.steerAngleRad = steer;
    run.phase = 'out';
    run.path = null;
    car.pitPath.on = false;
    car.servicedThisVisit = true;
    car.onOutLap = true;
    car.ai!.onPitStopComplete();
  }

  /** Nose at its own door, waiting for a gap: beside the lane and not in it. Whoever is in the lane goes first. */
  waitsAtDoor(car: CarEntry): boolean {
    return car.run?.phase === 'leaving' && car.run.distM < DOOR_M;
  }

  // --- Coming in ----------------------------------------------------------------

  /** Where along the lane the car stops for its crew: past its own doors, to be pushed back round into them. */
  private endX(car: CarEntry): number {
    return this.besidePlayer(car) ? poseOn(this.out, this.out.lengthM).x + REAR_ARM_M : this.stopX;
  }

  /**
   * The player's car stands at the box a car is pushed back from. Then the other car
   * stops in the fast lane instead, a car's width further out, for the few seconds it takes.
   */
  private besidePlayer(car: CarEntry): boolean {
    const me = this.engine.playerCar;
    if (!me || me.retired || !(me.inPitLane || me.perception.pitThisLap)) return false;
    const { length } = this.engine.track;
    const spot = this.stopX;
    const near = (x: number): boolean => Math.abs(x - spot) < 7.5;
    const box = loopDelta(car.pitBoxS, me.pitBoxS, length);
    const now = loopDelta(car.pitBoxS, me.s, length);
    // It is there, or it is coming there.
    return me.inPitLane && near(now) && Math.abs(this.localPose(car, me).y - this.workY) < 2.5
      || near(box) && !(me.inPitLane && now > box + 6) && !(me.inPitLane && me.servicedThisVisit && now > box + 3);
  }

  /** Close enough to turn in to the garage, with nobody in the way: from here it is on rails. */
  private pullIn(car: CarEntry, run: CarRun): void {
    const { track } = this.engine;
    const x = loopDelta(car.pitBoxS, car.s, track.length), end = this.endX(car);
    if (x < end - PULL_IN_M || x > end + 40) return;
    if (x > end - 2) {
      // Missed it. Straight through, and round again.
      if (car.ai!.state === 'PIT_APPROACH') car.ai!.onPitStopComplete();
      return;
    }
    if (!this.floorClear(car, true)) { run.waitedS += 1 / 120; return; }
    const inLane = this.besidePlayer(car);
    const back = inLane ? this.out : this.back;
    const from = this.localPose(car, car), to = poseOn(back, back.lengthM);
    to.th = 0;
    run.path = rollIn(from, to);
    run.distM = 0;
    run.speedMs = Math.max(car.physics.localVelX, 0);
    run.backwards = false;
    run.grabS = GRAB_S;
    run.phase = 'arriving';
    car.servicedThisVisit = true;
  }

  private takeIn(car: CarEntry, run: CarRun, dt: number): void {
    const path = run.path!;
    if (!run.backwards) {
      // As fast as the bends ahead allow, and to a stop at the end of it.
      let want = Math.sqrt(2 * STOP_DECEL * Math.max(path.lengthM - run.distM, 0));
      for (let d = 0; d < 9; d += 1.5) {
        const k = Math.abs(poseOn(path, run.distM + d).k);
        want = Math.min(want, Math.sqrt(TURN_IN_G / Math.max(k, 1e-3) + 2 * STOP_DECEL * d));
      }
      if (path.lengthM - run.distM > 0.05) want = Math.max(want, 0.3);
      run.speedMs += clamp(want - run.speedMs, -STOP_DECEL_MAX * dt, 2 * dt);
      run.distM = Math.min(run.distM + run.speedMs * dt, path.lengthM);
      car.appliedControls.throttle = 0;
      car.appliedControls.brake = 0.3;
      const there = path.lengthM - run.distM < 0.02;
      if (there) run.speedMs = 0;
      this.setPose(car, poseOn(path, run.distM), run.speedMs, dt);
      if (!there) return;
      run.grabS -= dt;
      if (run.grabS > 0) return;
      const end = poseOn(this.out, this.out.lengthM);
      const now = poseOn(path, path.lengthM);
      run.path = Math.abs(now.y - end.y) < 0.5 ? this.out : this.back;
      run.distM = run.path.lengthM;
      // Not to the centimetre where the way back begins: it is made up on that way.
      const from = poseOn(run.path, run.distM);
      run.off = { x: now.x - from.x, y: now.y - from.y, th: now.th - from.th, k: 0 };
      run.backwards = true;
      return;
    }
    const want = Math.min(PUSH_MS, Math.sqrt(2 * PUSH_ACCEL * run.distM) + 0.05);
    run.speedMs += clamp(want - run.speedMs, -3 * PUSH_ACCEL * dt, PUSH_ACCEL * dt);
    run.distM = Math.max(run.distM - run.speedMs * dt, 0);
    car.appliedControls.throttle = car.appliedControls.brake = 0;
    const at = poseOn(path, run.distM), rest = run.distM / path.lengthM;
    at.x += run.off.x * rest; at.y += run.off.y * rest; at.th += run.off.th * rest;
    this.setPose(car, at, -run.speedMs, dt);
    if (run.distM > 0) return;
    this.settle(car);
    car.physics.stop();
    this.service(car, run);
  }

  /** What the crew do to it in the garage: other tyres, fuel, and whatever was broken. */
  private service(car: CarEntry, run: CarRun): void {
    const { engine } = this;
    if (engine.config.kind === 'practice') car.nextRunTyre = this.practiceTyre();
    car.damage.repair();
    car.physics.spec = car.damage.applyTo(car.physics.baseSpec);
    this.fit(car);
    this.planNext(car, run);
  }

  /** The set it goes out on, warm from the blankets. */
  /** What it goes out on: with rain falling, what the road will want by the time it is round. */
  private tyre(car: CarEntry): CompoundId {
    const { wetness, rainRate, trackTempC } = this.engine.weather;
    return wetCompoundFor(Math.max(wetness, Math.min(rainRate * 1.2, 0.6)), trackTempC) ?? this.engine.compoundForStint(car);
  }

  private fit(car: CarEntry): void {
    const { weather } = this.engine;
    car.serviceInBox(this.tyre(car), 0, weather.trackTempC + 40);
    car.physics.fuelL = RUN_FUEL_L;
  }

  // --- Who is where ---------------------------------------------------------------

  /** Nobody else is on the floor in front of these doors, or about to be. */
  private floorClear(car: CarEntry, arriving: boolean): boolean {
    const { cars, track } = this.engine;
    for (const o of cars) {
      if (o === car || !o.run || !o.inPitLane) continue;
      const apart = Math.abs(loopDelta(car.pitBoxS, o.pitBoxS, track.length));
      if (apart > NEXT_DOOR_M) continue;
      if (o.run.phase === 'leaving' || o.run.phase === 'arriving') return false;
      // The one already coming down the lane goes first.
      if (!arriving && o.run.phase === 'in' && loopDelta(o.s, o.pitBoxS, track.length) < 90) return false;
    }
    return true;
  }

  /** Is there a gap in the fast lane to drive out into? */
  private laneClear(car: CarEntry, run: CarRun): boolean {
    const { cars, track, pitGeom } = this.engine;
    const back = run.waitedS > PATIENCE_S ? LOOK_BACK_MIN_M : LOOK_BACK_M;
    for (const o of cars) {
      if (o === car || o.inGarage || o.retired || o.sittingOut || !o.inPitLane) continue;
      const x = loopDelta(car.pitBoxS, o.s, track.length);
      if (x > 30 || x < -130) continue;
      const v = o.physics.speedMs;
      if (o.isPlayer && v < 1 && x > -6 && Math.abs(o.lateral) < pitGeom.garageFace) {
        // Standing there. Round it if there is room, and wait if there is not.
        if (pathClearanceM(this.out, this.localPose(car, o)) < 0.4) return false;
        continue;
      }
      // Beside the lane: at its box, or on its own way in or out.
      const beside = Math.abs(o.lateral) > pitGeom.divider + 0.6;
      if (beside && !(o.isPlayer && v > 0.5)) continue;
      const near = o.isPlayer ? Math.max(12, v * 4.6 + 6) : back;
      if (x <= 0 ? v > 1 ? x > -near : x > -9 : x < LOOK_AHEAD_M && v < 12) return false;
    }
    return true;
  }

  // --- Floor and map ------------------------------------------------------------------

  /** Another car as seen from this one's garage doors, by its rear axle. */
  private localPose(car: CarEntry, other: CarEntry): FloorPose {
    const { track, pitGeom } = this.engine, h = track.headingBetween(car.pitBoxS), side = pitGeom.sign;
    track.toWorld(car.pitBoxS, side * pitGeom.garageFace, this.tmp);
    const p = other.physics, dx = p.position.x - this.tmp.x, dz = p.position.y - this.tmp.y;
    const sin = Math.sin(h), cos = Math.cos(h), th = side * wrapAngle(p.heading - h);
    return {
      x: dx * sin + dz * cos - REAR_ARM_M * Math.cos(th),
      y: side * (dx * cos - dz * sin) - REAR_ARM_M * Math.sin(th),
      th, k: 0,
    };
  }

  /** Puts the car on the floor in front of (or behind) its doors. `v` is backwards below nought. */
  private setPose(car: CarEntry, at: FloorPose, v: number, dt: number): void {
    const { track, pitGeom } = this.engine, h = track.headingBetween(car.pitBoxS), side = pitGeom.sign;
    const p = car.physics;
    track.toWorld(car.pitBoxS, side * pitGeom.garageFace, this.tmp);
    const x = at.x + REAR_ARM_M * Math.cos(at.th), y = at.y + REAR_ARM_M * Math.sin(at.th);
    const sin = Math.sin(h), cos = Math.cos(h);
    car.holdPose();
    p.position.set(this.tmp.x + sin * x + side * cos * y, this.tmp.y + cos * x - side * sin * y);
    p.heading += wrapAngle(h + side * at.th - p.heading);
    p.velocity.set(v * Math.sin(p.heading), v * Math.cos(p.heading));
    p.localVelX = v;
    p.localVelY = 0;
    p.yawRate = v * at.k * side;
    const lock = p.spec.maxSteerRad;
    const steer = clamp(Math.atan(p.spec.wheelbaseM * at.k) * side, -lock, lock);
    p.steerAngleRad += clamp(steer - p.steerAngleRad, -1.5 * dt, 1.5 * dt);
    p.wheelRateRadS.fill(v / p.spec.tireRadiusM);
    p.rpm += (p.spec.idleRpm * (v > 0.3 ? 1.35 : 1) - p.rpm) * Math.min(1, 4 * dt);
    p.lateralG = p.longitudinalG = 0;
    if (dt <= 0) return;
    if (car.updateProjection(track)) this.engine.crossedInLane(car);
  }
}
