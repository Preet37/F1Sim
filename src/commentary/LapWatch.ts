import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';

/**
 * One lap against the clock, told from the last corner before it to the line at the end.
 *
 * In a timed session nothing happens on the road that anybody would shout about. What
 * happens is on the clock: the first sector, the second, and the line, each held against
 * the lap that is best so far. This watches every car on a timed lap and says when one of
 * those moments has come and how it went. Whom to talk about is decided by who listens.
 *
 * IT ONLY READS, like `RaceWatch`, which it is a part of.
 *
 * A GAP IS BETWEEN TWO LAPS AT THE SAME POINT of the road: the time this car has used up to
 * the line of the sector, less what the car it is compared with had used there on its best
 * lap. The sum of anybody's best three sectors is a lap nobody has driven, and is not used.
 */
export interface Split {
  /** Seconds this sector took. */
  time: number;
  /** How many have been quicker here in this session, and one more. */
  rank: number;
  /** Against its own best here: null when it has none. */
  better: boolean | null;
  /** Seconds behind the lap it is held against at this point. Negative is ahead. Null with nothing to go by. */
  delta: number | null;
  /** Whose lap that is: the best so far, or its own when that is the best. */
  to: CarEntry | null;
  /** The same against the last car that is going through, for one that is not. Null otherwise. */
  toCut: number | null;
  /** The place it would have if everything stayed as it is at this line. 0 when nobody can say. */
  place: number;
}

export type LapEvent =
  /** At the end of its lap out of the pits, just before the line. */
  | { kind: 'lap-on'; car: CarEntry }
  | { kind: 'split'; car: CarEntry; sector: 1 | 2; split: Split; first: Split }
  /** Between the last corner and the line. */
  | { kind: 'lap-last'; car: CarEntry; second: Split }
  | { kind: 'lap-end'; car: CarEntry; end: LapEnd }
  /** It will not get a time out of this one. */
  | { kind: 'lap-lost'; car: CarEntry; why: 'deleted' | 'pits' }
  /** It was going through to the next part, and now it is not. */
  | { kind: 'bumped'; car: CarEntry; by: CarEntry };

export interface LapEnd {
  time: number;
  /** The places before and after, 0 for a car that had no time. */
  was: number;
  place: number;
  improved: boolean;
  /** How far behind the best lap, or ahead of the next one when it is the best itself. */
  gap: number | null;
  to: CarEntry | null;
  /** The best was its own already. */
  again: boolean;
  /** The splits of this lap, when they were seen. */
  second: Split | null;
  /** It is over the cut, and was not before. */
  through: boolean;
}

interface Track {
  lap: number;
  sector: number;
  /** On a lap that will be timed. */
  live: boolean;
  told: boolean;
  lastCorner: boolean;
  first: Split | null;
  second: Split | null;
  was: number;
  best: number;
  led: boolean;
  wasIn: boolean;
  /** When each sector was finished on the best lap, and the lap. */
  splits: readonly [number, number, number] | null;
  /** The lap is over and the order is not made up yet. */
  ended: number;
}

/** From this far out the lap has as good as begun. */
const RUN_IN_M = 420;
const ON_IT_MS = 35;
/** The last corner is worth a word when the line is this many seconds away, and no nearer. */
const LAST_S = [2.6, 7.5] as const;

export class LapWatch {
  private readonly tracks: Track[];
  private readonly lastCornerS: number;
  /** Past the last corner, and not a minute early. */
  private readonly runInS: number;

  constructor(private readonly engine: RaceEngine) {
    this.tracks = engine.cars.map((c) => ({
      lap: c.lap, sector: c.currentSectorIndex, live: false, told: false, lastCorner: false, first: null, second: null,
      was: 0, best: c.bestLapTime, led: false, wasIn: false, splits: null, ended: 0,
    }));
    this.lastCornerS = Math.max(engine.track.def.sector2EndS, ...(engine.track.def.corners ?? []).map((c) => c.s));
    const { length } = engine.track;
    this.runInS = Math.min(length - 90, Math.max(length - RUN_IN_M, this.lastCornerS + 20));
  }

  /** How many go through, or 0 when this part decides the front of the grid. */
  get cut(): number {
    const { advancing } = this.engine.config;
    return advancing !== undefined && advancing < this.engine.participants.length ? advancing : 0;
  }

  /** Nobody is left on a lap that could still change the order. */
  get settled(): boolean { return this.engine.over || this.engine.clockOut && !this.engine.cars.some((c) => c.onFinalLap); }

  /** Whether a car is on a lap that will be timed. */
  flying(car: CarEntry): boolean { return this.tracks[car.index].live; }

  /** Seconds until the next line this car crosses that is worth a word, about. */
  untilNext(car: CarEntry): number {
    // It has crossed one that `update` has not looked at yet, and that comes first.
    const t = this.tracks[car.index];
    if (t.live && (t.sector !== car.currentSectorIndex || t.lap !== car.lap)) return 0;
    const { def, length } = this.engine.track;
    const to = [def.sector1EndS, def.sector2EndS, length][Math.min(2, car.currentSectorIndex)];
    return Math.max(0, to - car.s) / (length / this.engine.track.referenceLapTime);
  }

  update(out: LapEvent[]): void {
    for (const car of this.engine.cars) this.car(car, this.tracks[car.index], out);
    this.cuts(out);
  }

  /** The session was run on without anybody watching. */
  catchUp(): void {
    for (const car of this.engine.cars) {
      const t = this.tracks[car.index];
      this.learn(car, t);
      Object.assign(t, { lap: car.lap, sector: car.currentSectorIndex, live: false, told: false, lastCorner: true, first: null, second: null, ended: 0 });
    }
  }

  private car(car: CarEntry, t: Track, out: LapEvent[]): void {
    const { engine } = this;
    if (t.ended) this.end(car, t, out);
    const running = !car.retired && !car.finished && !car.disqualified && car.failing === null && !car.sittingOut;
    if (car.lap !== t.lap) {
      // Over the line. What it did is told a moment later, when everybody has their place again.
      if (t.live && car.lap === t.lap + 1 && car.lastLapTime > 0) t.ended = car.lastLapTime;
      t.lap = car.lap;
      t.sector = car.currentSectorIndex;
      t.lastCorner = t.told = false;
      if (!t.ended) t.first = t.second = null;
      t.live = running && !car.onOutLap && !car.inPitLane && car.lap > 0 && !engine.clockOut;
      return;
    }
    if (!running) { t.live = false; return; }
    if (car.onOutLap) {
      if (!t.told && !car.inPitLane && !engine.clockOut && car.s > this.runInS && car.physics.speedMs > ON_IT_MS) {
        t.told = true;
        out.push({ kind: 'lap-on', car });
      }
      return;
    }
    if (!t.live) return;
    if (car.inPitLane || car.currentLapInvalidated) {
      t.live = false;
      out.push({ kind: 'lap-lost', car, why: car.inPitLane ? 'pits' : 'deleted' });
      return;
    }
    if (car.currentSectorIndex > t.sector) {
      t.sector = car.currentSectorIndex;
      if (t.sector === 1) { t.first = this.split(car, 0); out.push({ kind: 'split', car, sector: 1, split: t.first, first: t.first }); }
      else if (t.first) { t.second = this.split(car, 1); out.push({ kind: 'split', car, sector: 2, split: t.second, first: t.first }); }
    }
    if (!t.lastCorner && t.second && car.s > this.lastCornerS - 60) {
      // Out of a corner it is slower than it will be, so this is the longest it can take.
      const left = (engine.track.length - car.s) / Math.max(45, car.physics.speedMs + 12);
      if (left < LAST_S[1]) {
        t.lastCorner = true;
        if (left > LAST_S[0]) out.push({ kind: 'lap-last', car, second: t.second });
      }
    }
  }

  /**
   * The times of a best lap at the end of each sector: the ones seen here as it was driven,
   * and otherwise the car's own, as long as they are of that lap. The last sector is not
   * asked for, because the engine sometimes writes a nought there.
   */
  private learn(car: CarEntry, t: Track, seen?: readonly [number, number]): void {
    if (car.bestLapTime <= 0 || car.bestLapTime === t.best && t.splits) return;
    t.best = car.bestLapTime;
    const own = car.lastLapTime === car.bestLapTime ? car.lastSectors : [];
    const [a, b] = seen ?? own;
    t.splits = a > 0 && b > 0 && a + b < car.bestLapTime ? [a, a + b, car.bestLapTime] : null;
  }

  private split(car: CarEntry, i: 0 | 1): Split {
    const { engine } = this;
    const time = car.currentSectors[i];
    const used = i === 0 ? time : car.currentSectors[0] + time;
    let rank = 1;
    for (const o of engine.cars) {
      if (o === car) continue;
      const now = i < o.currentSectorIndex && !o.currentLapInvalidated && !o.onOutLap ? o.currentSectors[i] : 0;
      const best = Math.min(o.bestSectors[i] || Infinity, now || Infinity);
      if (best < time - 1e-4) rank++;
    }
    const own = car.bestSectors[i];
    if (own > 0 && own < time - 1e-4 && rank === 1) rank = 2;
    const top = engine.standings[0];
    const splitsOf = (c: CarEntry): readonly number[] | null => {
      const s = this.tracks[c.index].splits;
      // For a moment after a lap these are still the ones of the lap before it.
      return s && Math.abs(s[2] - c.bestLapTime) < 1e-3 ? s : null;
    };
    const lap = top?.bestLapTime > 0 ? splitsOf(top) : null;
    const safe = this.cut && car.position > this.cut ? engine.standings[this.cut - 1] : undefined;
    const last = safe && safe.bestLapTime > 0 ? splitsOf(safe) : null;
    let place = 1;
    for (const o of engine.cars) {
      if (o === car || o.bestLapTime <= 0) continue;
      const s = splitsOf(o);
      if (!s) { place = 0; break; }
      if (s[i] < used) place++;
    }
    return { time, rank, better: own > 0 ? time < own - 1e-4 : null, delta: lap ? used - lap[i] : null, to: lap ? top : null, toCut: last ? used - last[i] : null, place };
  }

  private end(car: CarEntry, t: Track, out: LapEvent[]): void {
    const { engine } = this;
    const before = t.best;
    const improved = car.bestLapTime > 0 && (before <= 0 || car.bestLapTime < before - 1e-4);
    const [top, next] = engine.standings;
    const led = car === top;
    const other = led ? next : top;
    out.push({
      kind: 'lap-end', car, end: {
        time: t.ended, was: t.was, place: car.position, improved, second: t.second, again: t.led,
        gap: other?.bestLapTime > 0 ? Math.abs(t.ended - other.bestLapTime) : null, to: other?.bestLapTime > 0 ? other : null,
        through: improved && this.cut > 0 && !t.wasIn && car.position <= this.cut,
      },
    });
    t.ended = 0;
    if (improved && t.first && t.second) this.learn(car, t, [t.first.time, t.second.time]);
    t.first = t.second = null;
  }

  /** Who has been pushed out by somebody else's lap, and then where everybody stands now. */
  private cuts(out: LapEvent[]): void {
    const { engine, cut } = this;
    const by = engine.cars.find((c) => c.bestLapTime > 0 && Math.abs(c.bestLapTime - this.tracks[c.index].best) > 1e-4 && c.position <= cut);
    for (const car of engine.cars) {
      const t = this.tracks[car.index];
      const timed = car.bestLapTime > 0;
      if (by && t.wasIn && timed && car !== by && car.position === cut + 1) out.push({ kind: 'bumped', car, by });
      // Not in the moment between the line and the new order.
      if (t.ended) continue;
      this.learn(car, t);
      t.was = timed ? car.position : 0;
      t.led = timed && car.position === 1;
      t.wasIn = cut > 0 && timed && car.position <= cut;
    }
  }
}
