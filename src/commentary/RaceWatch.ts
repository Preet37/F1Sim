import { clamp, loopDelta } from '../core/MathUtils';
import type { CarEntry } from '../race/CarEntry';
import type { Penalty, RaceControlMessage } from '../race/RaceControlManager';
import type { RaceEngine } from '../race/RaceEngine';
import { LapWatch, type LapEvent } from './LapWatch';

/**
 * Turns the state of a race into the things that happened in it.
 *
 * IT ONLY READS. The commentators and the engineer both work from what this returns, and
 * nothing goes back: a race with everybody talking and a race in silence end the same way,
 * to the last bit. `probe:voice` runs both.
 *
 * A position that changes is not a pass. Cars swap places when one of them stops, spins,
 * or breaks, and for a tenth of a second whenever two of them are side by side. So a pass
 * is: both cars on the road and racing, the new order held for a second, and the one that
 * came through clearly ahead.
 */
export type RaceEvent =
  | { kind: 'lights' }
  /** The slow lap to the grid has begun. */
  | { kind: 'formation' }
  | { kind: 'go'; again?: boolean }
  /** The first corners are done and there is an order. */
  | { kind: 'settled' }
  | { kind: 'pass'; by: CarEntry; on: CarEntry; place: number; corner: string; fight: boolean; back: boolean }
  | { kind: 'pit-in'; car: CarEntry; lead: boolean; first: boolean }
  | { kind: 'pit-out'; car: CarEntry; seconds: number; slow: boolean }
  /** `by` stopped first, and `on` has come out of the pits behind them. */
  | { kind: 'undercut'; by: CarEntry; on: CarEntry }
  /** `by` stopped later, and has come out ahead of `on`, who was in front before the stops. */
  | { kind: 'overcut'; by: CarEntry; on: CarEntry }
  /** `again` when the last one was theirs as well. */
  | { kind: 'fastest'; car: CarEntry; again: boolean }
  | { kind: 'off'; car: CarEntry; corner: string }
  | { kind: 'spin'; car: CarEntry }
  | { kind: 'crash'; car: CarEntry; corner: string }
  | { kind: 'contact'; a: CarEntry; b: CarEntry }
  | { kind: 'out'; car: CarEntry }
  | { kind: 'flag'; to: 'safety-car' | 'vsc' | 'in' | 'green' | 'red' | 'grid' }
  | { kind: 'penalty'; car: CarEntry; penalty: Penalty }
  | { kind: 'rain' }
  | { kind: 'drying' }
  /** The leader has started a lap with this many left, that one included. */
  | { kind: 'lap'; lap: number; left: number }
  | { kind: 'finish'; car: CarEntry; place: number }
  /** Qualifying: a car has gone quicker than it had before. */
  | { kind: 'best'; car: CarEntry; place: number }
  | { kind: 'clock'; left: number }
  | { kind: 'over' }
  | LapEvent;

/** Two cars that have been close for a while. */
export interface Fight {
  front: CarEntry;
  back: CarEntry;
  gap: number;
  /** Whole laps it has lasted. */
  laps: number;
  seconds: number;
}

/** A gap that has gone the same way for some laps in a row. */
export interface Run {
  /** The car ahead. */
  front: CarEntry;
  /** How many laps in a row, all of them closer or all of them further away. */
  laps: number;
  closing: boolean;
  /** The gap before the first of them, and now. */
  from: number;
  gap: number;
  /** What the last lap did to it, seconds. */
  step: number;
}

/** Less than this in a lap is noise, and more than the other is not pace. */
const RUN_STEP_S = 0.08;
const RUN_MOST_S = 2.5;

/** Five times a second is plenty for people talking. */
const SAMPLE_S = 0.2;
const PASS_HELD_S = 1;
const PASS_CLEAR_M = 4;
/** After the pits, a car is slotting in rather than racing. */
const PIT_SETTLE_S = 9;
const FIGHT_S = 1.1;
/** Off the road for this long is a mistake and not a wide exit. */
const OFF_S = 0.9;
/** An impact that somebody watching would see. */
const TOUCH = 0.12;

interface Trace {
  lap: number;
  inPits: boolean;
  pitOutAt: number;
  pitInAt: number;
  /** Who was just ahead when it came in. */
  aheadAtStop: number[];
  behindAtStop: number[];
  penalties: number;
  best: number;
  offFor: number;
  offSaid: number;
  spunAt: number;
  crashAt: number;
  touchedAt: number;
  retired: boolean;
  finished: boolean;
  passedAt: number;
}

export class RaceWatch {
  /** The grid, first to last, by car index. */
  readonly grid: number[] = [];
  readonly fights: Fight[] = [];
  /** Seconds a lap the gap ahead is changing by. Negative is catching. */
  readonly closing: number[] = [];
  /** The same over some laps, by the car behind. Empty where a gap goes up and down. */
  readonly runs: (Run | undefined)[] = [];
  /** Laps against the clock, in a session that has them. */
  readonly laps: LapWatch;

  private next = -1;
  private traces: Trace[] = [];
  /** The order as last agreed on, front to back. */
  private order: CarEntry[] = [];
  private readonly turned = new Map<number, { since: number; corner: string }>();
  private readonly since = new Map<number, { at: number; lap: number; seen: number }>();
  private readonly gaps: { lap: number; to: number; gap: number; line: boolean }[] = [];
  private lastMessage: RaceControlMessage | null = null;
  private saw = {
    lights: false, go: false, again: false, parade: false, settled: false, stops: 0, fastest: Infinity, fastestBy: -1, neutral: 'none', ending: 'none',
    raining: false, wet: 0, lap: 0, over: false, minute: Infinity, goAt: 0,
  };

  constructor(private readonly engine: RaceEngine) {
    this.laps = new LapWatch(engine);
    this.traces = engine.cars.map((c) => ({
      lap: c.lap, inPits: c.inPitLane, pitOutAt: -99, pitInAt: -99, aheadAtStop: [], behindAtStop: [], penalties: c.penalties.length,
      best: c.bestLapTime, offFor: 0, offSaid: -99, spunAt: -99, crashAt: -99, touchedAt: -99,
      retired: c.retired, finished: c.finished, passedAt: -99,
    }));
    this.lastMessage = engine.raceControl.messages.at(-1) ?? null;
    this.saw.raining = engine.weather.rainRate > 0.05;
  }

  get racing(): boolean { return this.engine.config.kind === 'race'; }

  /** Seconds since the start. */
  get since0(): number { return this.saw.go ? this.engine.time - this.saw.goAt : -1; }

  /** On the road, in the race, and going somewhere. */
  running(c: CarEntry): boolean { return !c.retired && !c.finished && !c.disqualified && c.failing === null; }

  corner(s: number): string { return this.engine.track.cornerNameAt(s); }

  /** What has happened since the last call. Every frame: nearly all of them return nothing. */
  update(): RaceEvent[] {
    const { engine } = this;
    const out: RaceEvent[] = [];
    this.touches(out);
    this.finishes(out);
    if (engine.time < this.next && !engine.over) return out;
    const dt = this.next < 0 ? SAMPLE_S : engine.time - this.next + SAMPLE_S;
    if (dt > 4) this.catchUp();
    this.next = engine.time + SAMPLE_S;

    this.start(out);
    this.flags(out);
    this.sky(out);
    this.messages(out);
    for (const car of engine.cars) this.car(car, this.traces[car.index], Math.min(dt, 1), out);
    if (this.racing) this.race(out);
    else { this.laps.update(out as LapEvent[]); this.clock(out); }
    return out;
  }

  /** The race was run on without anybody watching. What happened then is not news now. */
  private catchUp(): void {
    const { engine, saw } = this;
    this.lastMessage = engine.raceControl.messages.at(-1) ?? null;
    this.order = this.live();
    this.turned.clear();
    this.since.clear();
    this.runs.length = 0;
    this.laps.catchUp();
    saw.settled ||= engine.started;
    saw.lap = engine.standings[0]?.lap ?? 0;
    for (const car of engine.cars) {
      const t = this.traces[car.index];
      t.penalties = car.penalties.length;
      t.best = car.bestLapTime;
      t.retired = car.retired;
      t.finished = car.finished;
      t.inPits = car.inPitLane;
    }
  }

  /** The renderer empties `impacts` every frame, so this looks every frame, before it does. */
  private touches(out: RaceEvent[]): void {
    const { impacts, cars, time } = this.engine;
    for (let i = 0; i < impacts.length; i++) {
      const a = cars[impacts[i].carIndex];
      if (!a || impacts[i].severity < TOUCH) continue;
      for (let j = i + 1; j < impacts.length; j++) {
        const b = cars[impacts[j].carIndex];
        if (!b || a === b || Math.hypot(a.physics.position.x - b.physics.position.x, a.physics.position.y - b.physics.position.y) > 9) continue;
        const [ta, tb] = [this.traces[a.index], this.traces[b.index]];
        if (time - Math.max(ta.touchedAt, tb.touchedAt) > 6) out.push({ kind: 'contact', a, b });
        ta.touchedAt = tb.touchedAt = time;
      }
    }
  }

  /** Every frame too: who won is said the moment it is true, before anybody else says it. */
  private finishes(out: RaceEvent[]): void {
    if (!this.racing) return;
    for (const car of this.engine.cars) {
      const t = this.traces[car.index];
      if (!car.finished || t.finished) continue;
      t.finished = true;
      if (!this.engine.over) out.push({ kind: 'finish', car, place: car.position });
    }
  }

  private start(out: RaceEvent[]): void {
    const { engine, saw } = this;
    if (!this.racing) return;
    if (engine.formation) {
      if (!saw.parade) out.push({ kind: 'formation' });
      saw.parade = true;
      return;
    }
    if (!saw.lights && !engine.started) {
      saw.lights = true;
      this.grid.push(...engine.standings.map((c) => c.index));
      out.push({ kind: 'lights' });
    }
    if (saw.go && !engine.started) saw.again = true;
    if (saw.again && engine.started) {
      saw.again = false;
      out.push({ kind: 'go', again: true });
    }
    if (!saw.go && engine.started) {
      saw.go = true;
      saw.goAt = engine.time;
      if (this.grid.length === 0) this.grid.push(...engine.standings.map((c) => c.index));
      out.push({ kind: 'go' });
    }
    if (saw.go && !saw.settled && engine.started && engine.time - saw.goAt > 14) {
      saw.settled = true;
      this.order = this.live();
      out.push({ kind: 'settled' });
    }
  }

  private flags(out: RaceEvent[]): void {
    const rc = this.engine.raceControl;
    if (rc.neutralisation !== this.saw.neutral) {
      const was = this.saw.neutral;
      this.saw.neutral = rc.neutralisation;
      // A stopped race and the lap to the grid both end with the lights, which have words of their own.
      if (rc.neutralisation === 'red-flag') out.push({ kind: 'flag', to: 'red' });
      else if (was === 'red-flag') out.push({ kind: 'flag', to: 'grid' });
      else if (rc.neutralisation !== 'formation' && was !== 'formation') out.push({ kind: 'flag', to: rc.neutralisation === 'safety-car' || rc.neutralisation === 'vsc' ? rc.neutralisation : 'green' });
    }
    if (rc.endingPhase !== this.saw.ending) {
      this.saw.ending = rc.endingPhase;
      if (rc.endingPhase === 'sc-in') out.push({ kind: 'flag', to: 'in' });
    }
  }

  private sky(out: RaceEvent[]): void {
    const w = this.engine.weather;
    const raining = w.rainRate > (this.saw.raining ? 0.02 : 0.08);
    if (raining && !this.saw.raining) out.push({ kind: 'rain' });
    this.saw.raining = raining;
    this.saw.wet = Math.max(this.saw.wet, w.wetness);
    if (!raining && this.saw.wet > 0.35 && w.wetness < 0.2) { this.saw.wet = 0; out.push({ kind: 'drying' }); }
  }

  private messages(out: RaceEvent[]): void {
    const all = this.engine.raceControl.messages;
    const from = this.lastMessage ? all.lastIndexOf(this.lastMessage) + 1 : 0;
    for (let i = from; i < all.length; i++) {
      const m = all[i];
      const car = this.engine.cars[m.carIndex];
      if (!car || !m.team) continue;
      const t = this.traces[car.index];
      if (m.team.kind === 'off' && this.engine.time - t.crashAt > 8) {
        t.offSaid = t.crashAt = this.engine.time;
        out.push(m.team.heavy ? { kind: 'crash', car, corner: m.team.corner } : { kind: 'off', car, corner: m.team.corner });
      } else if (m.team.kind === 'stop') {
        t.pitInAt = this.engine.time;
      }
    }
    this.lastMessage = all.at(-1) ?? null;
  }

  private car(car: CarEntry, t: Trace, dt: number, out: RaceEvent[]): void {
    const { engine } = this;
    const { time } = engine;
    if (car.retired && !t.retired) {
      t.retired = true;
      out.push({ kind: 'out', car });
    }
    while (t.penalties < car.penalties.length) {
      const penalty = car.penalties[t.penalties++];
      if (penalty.kind !== 'track-limits-warning') out.push({ kind: 'penalty', car, penalty });
    }
    if (car.bestLapTime > 0 && (t.best <= 0 || car.bestLapTime < t.best - 1e-4)) {
      t.best = car.bestLapTime;
      if (!this.racing) out.push({ kind: 'best', car, place: car.position });
      else if (car.bestLapTime < this.saw.fastest) {
        this.saw.fastest = car.bestLapTime;
        // Everybody's second lap is the fastest so far. It is news from the fourth on.
        if (car.lap > 4) out.push({ kind: 'fastest', car, again: this.saw.fastestBy === car.index });
        this.saw.fastestBy = car.index;
      }
    }
    if (car.inPitLane !== t.inPits) {
      t.inPits = car.inPitLane;
      if (car.inPitLane && this.running(car) && this.racing) {
        t.pitInAt = time;
        const at = this.order.indexOf(car);
        t.aheadAtStop = this.order.slice(Math.max(0, at - 3), Math.max(0, at)).map((c) => c.index);
        t.behindAtStop = at < 0 ? [] : this.order.slice(at + 1, at + 3).map((c) => c.index);
        out.push({ kind: 'pit-in', car, lead: car.position === 1, first: this.saw.stops++ === 0 });
      } else if (!car.inPitLane) {
        t.pitOutAt = time;
        if (this.running(car) && this.racing) this.leftPits(car, t, out);
      }
    }

    if (!this.running(car) || car.inPitLane) { t.offFor = 0; return; }
    const { physics } = car;
    // Which way it is pointing against which way the road goes.
    const i = engine.track.indexAt(car.s);
    const along = Math.sin(physics.heading) * engine.track.tx[i] + Math.cos(physics.heading) * engine.track.tz[i];
    if (along < -0.2 && this.since0 !== 0 && time - t.spunAt > 15 && (!this.racing || this.saw.go)) {
      t.spunAt = t.offSaid = time;
      out.push({ kind: 'spin', car });
    }
    const off = car.offTrackNow && physics.speedMs > 8;
    t.offFor = off ? t.offFor + dt : 0;
    if (t.offFor > OFF_S && time - t.offSaid > 25 && time - t.touchedAt > 3) {
      t.offSaid = time;
      out.push({ kind: 'off', car, corner: this.corner(car.s) });
    }
  }

  private leftPits(car: CarEntry, t: Trace, out: RaceEvent[]): void {
    const { engine } = this;
    const stop = engine.pitStopOf(car);
    const seconds = stop.lastStationaryS;
    if (engine.time - t.pitInAt < 40 && seconds > 0) {
      out.push({ kind: 'pit-out', car, seconds, slow: seconds > car.team.performance.pitCrewTimeS + 2 });
    }
    // Anybody who was behind this car, stopped before it did, and is ahead of it now.
    for (const other of engine.cars) {
      const o = this.traces[other.index];
      if (other === car || !this.running(other) || other.inPitLane) continue;
      const before = t.pitInAt - o.pitInAt;
      if (before > 20 && before < 6 * engine.track.referenceLapTime && o.aheadAtStop.includes(car.index)
        && other.pitStops === car.pitStops && other.position < car.position && car.position - other.position < 4) {
        out.push({ kind: 'undercut', by: other, on: car });
        return;
      }
      if (before > 20 && before < 6 * engine.track.referenceLapTime && o.behindAtStop.includes(car.index)
        && other.pitStops === car.pitStops && other.position > car.position && other.position - car.position < 4) {
        out.push({ kind: 'overcut', by: car, on: other });
        return;
      }
    }
  }

  private live(): CarEntry[] {
    return this.engine.standings.filter((c) => !c.retired && !c.disqualified);
  }

  private race(out: RaceEvent[]): void {
    const { engine, saw } = this;
    if (engine.over) {
      if (!saw.over) { saw.over = true; out.push({ kind: 'over' }); }
      return;
    }
    if (!saw.settled) return;
    this.passes(out);
    this.watchFights();
    const lap = engine.standings[0]?.lap ?? 0;
    if (lap > saw.lap) {
      saw.lap = lap;
      const total = engine.config.laps || engine.track.def.raceLaps;
      if (lap > 1 && lap <= total) out.push({ kind: 'lap', lap, left: total - lap + 1 });
    }
  }

  private passes(out: RaceEvent[]): void {
    const { engine } = this;
    const { time } = engine;
    const now = this.live();
    const place = new Map(now.map((c, i) => [c, i]));
    this.order = this.order.filter((c) => place.has(c));
    for (let i = 1; i < this.order.length; i++) {
      for (let j = i; j > 0; j--) {
        const by = this.order[j];
        const on = this.order[j - 1];
        const key = by.index * 100 + on.index;
        if (place.get(by)! > place.get(on)!) { this.turned.delete(key); break; }
        const [tb, to] = [this.traces[by.index], this.traces[on.index]];
        const racing = this.running(by) && this.running(on) && !by.inPitLane && !on.inPitLane
          && time - tb.pitOutAt > PIT_SETTLE_S && time - to.pitOutAt > PIT_SETTLE_S
          && engine.raceControl.neutralisation === 'none';
        if (racing) {
          const turned = this.turned.get(key);
          if (!turned) { this.turned.set(key, { since: time, corner: this.corner(on.s) }); break; }
          if (time - turned.since < PASS_HELD_S || by.totalDistance - on.totalDistance < PASS_CLEAR_M) break;
          const trouble = time - to.offSaid < 6 || time - to.spunAt < 12 || on.physics.speedMs < by.physics.speedMs * 0.6;
          // Two places in one go are one pass, on the car now right behind.
          if (!trouble && place.get(on) === place.get(by)! + 1) {
            out.push({
              kind: 'pass', by, on, place: place.get(by)! + 1, corner: turned.corner,
              fight: this.fights.some((f) => f.back === by && f.front === on && f.seconds > 12),
              back: time - to.passedAt < 25 && this.turned.has(-key),
            });
          }
          // Remembered under a minus sign, for the one that is taken straight back.
          this.turned.set(-(on.index * 100 + by.index), { since: time, corner: '' });
          tb.passedAt = time;
        }
        this.turned.delete(key);
        this.order[j - 1] = by;
        this.order[j] = on;
      }
    }
    for (const c of now) if (!this.order.includes(c)) this.order.push(c);
  }

  private watchFights(): void {
    const { engine } = this;
    this.fights.length = 0;
    const quiet = engine.raceControl.neutralisation === 'none';
    for (let i = 1; i < this.order.length; i++) {
      const [front, back] = [this.order[i - 1], this.order[i]];
      const key = back.index * 100 + front.index;
      const gap = back.interval;
      const both = quiet && this.running(front) && this.running(back) && !front.inPitLane && !back.inPitLane
        && back.position === front.position + 1;
      this.rate(front, back, gap, both);
      let s = this.since.get(key);
      if (both && gap < FIGHT_S) {
        if (!s) this.since.set(key, s = { at: engine.time, lap: back.lap, seen: engine.time });
        s.seen = engine.time;
      } else if (s && engine.time - s.seen > 8) {
        this.since.delete(key);
        s = undefined;
      }
      if (s && both && gap < FIGHT_S * 1.5) {
        this.fights.push({ front, back, gap, laps: back.lap - s.lap, seconds: engine.time - s.at });
      }
    }
  }

  /** The gap ahead, once a lap, and what it did since the lap before. */
  private rate(front: CarEntry, back: CarEntry, gap: number, both: boolean): void {
    const was = this.gaps[back.index];
    if (was?.lap === back.lap && was.to === front.index) return;
    // Only two gaps taken at the line can be compared: not the grid, and not one from the
    // middle of a lap, when somebody else came between them.
    const line = back.lap > 1 && was?.lap === back.lap - 1;
    const same = both && was && was.to === front.index && back.lap === was.lap + 1;
    const step = same ? gap - was.gap : 0;
    this.closing[back.index] = clamp(step, -3, 3);
    const run = this.runs[back.index];
    const going = line && !!was?.line && Math.abs(step) > RUN_STEP_S && Math.abs(step) < RUN_MOST_S;
    this.runs[back.index] = !going ? undefined
      : run && run.front === front && run.closing === step < 0 ? { ...run, laps: run.laps + 1, gap, step }
        : { front, laps: 1, closing: step < 0, from: was!.gap, gap, step };
    this.gaps[back.index] = { lap: back.lap, to: front.index, gap, line };
  }

  private clock(out: RaceEvent[]): void {
    const { engine, saw } = this;
    const left = engine.config.durationS - engine.time;
    for (const mark of [120, 0]) if (left <= mark && saw.minute > mark) { saw.minute = mark; out.push({ kind: 'clock', left: mark }); }
    if (engine.over && !saw.over) { saw.over = true; out.push({ kind: 'over' }); }
  }

  /** Whether a car behind on the road is close enough to matter, metres. */
  roadGap(from: CarEntry, to: CarEntry): number { return loopDelta(from.s, to.s, this.engine.track.length); }
}
