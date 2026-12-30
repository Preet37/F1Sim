import { whoFill } from '../audio/people';
import { fill, type Fills } from '../audio/phrases';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import type { Add, Try } from './Commentary';
import type { LapEnd, LapEvent, Split } from './LapWatch';
import type { RaceEvent, RaceWatch } from './RaceWatch';

/**
 * Qualifying, as the story of one lap at a time.
 *
 * They pick a car as it comes out of the last corner and they stay with it: the first
 * sector, the gap to the lap that has to be beaten, the second sector, the last corner,
 * the line. The player's lap is always the one. When the player is not on a lap it is
 * whoever has something to win or lose, and if a lap that nobody was watching turns out
 * to be a good one, they go over to it in the middle.
 *
 * THE LAP IN HAND COMES FIRST. Nothing else is begun when the next line is a few seconds
 * away, because a sector called late is a sector not called. A lap that has gone wrong is
 * let go of, with a word, unless it is the player's.
 */

/** A lap this far down after one sector is not going anywhere. */
const HOPELESS_S = 0.75;
/** And this one may still. */
const CLOSE_S = 0.32;
/** Between the end of one lap and the start of another that is not the player's. */
const REST_S = 14;

interface Follow { car: CarEntry; stage: 'on' | 's1' | 's2' | 'last'; }

/** A gap as a commentator puts it: which words, and the number in them. */
export function margin(d: number): readonly [suffix: 'h' | '0' | '1' | 'n' | 's', fills: Fills] {
  const s = Math.abs(d);
  const h = Math.round(s * 100);
  if (h <= 1) return ['0', {}];
  if (h < 10) return ['h', { n: fill.n(h) }];
  const t = Math.round(s * 10);
  return t === 1 ? ['1', {}] : t < 10 ? ['n', { n: fill.n(t) }] : ['s', { gap: fill.dec(s) }];
}

export class LapStory {
  private follow: Follow | null = null;
  private restSince = -1e9;
  /** Whose lap the last thing that was said was about: nobody can tell from a sector time. */
  private named: CarEntry | null = null;
  /** Who was called on pole when nobody could answer any more. */
  private sure: CarEntry | null = null;
  /** The player is on a lap that is not going to change much. */
  private poor = false;
  /** When each car last went quicker than it had before. */
  private readonly gains = new Map<number, number>();

  constructor(
    private readonly engine: RaceEngine, private readonly watch: RaceWatch, private readonly add: Add,
    private readonly random: () => number,
  ) {}

  /** The car they are with. */
  get with(): CarEntry | null { return this.follow?.car ?? null; }
  private get cut(): number { return this.watch.laps.cut; }
  private get player(): CarEntry | null { return this.engine.playerCar; }
  private get left(): number { return this.engine.config.durationS - this.engine.time; }

  /** Whether there is time for something else before the next line. `seconds` is how long it takes. */
  free(seconds: number): boolean {
    const { follow, watch } = this;
    if (!follow || follow.stage === 'last') return !follow;
    return watch.laps.untilNext(follow.car) > seconds;
  }

  /** True for what is told here, and not once more by somebody else. */
  hear(e: RaceEvent): boolean {
    switch (e.kind) {
      case 'lap-on': this.begin(e.car); return true;
      case 'split': this.split(e); return true;
      case 'lap-last': this.last(e.car, e.second); return true;
      case 'lap-end': this.end(e.car, e.end); return true;
      case 'lap-lost': this.lost(e.car, e.why); return true;
      case 'bumped': this.bumped(e.car, e.by); return true;
      // Every one of these is a `lap-end` as well, which knows more.
      case 'best': return true;
      // They will say so themselves, and there is no lap left to talk about.
      case 'off': case 'spin': case 'crash': case 'out': if (this.follow?.car === e.car) this.leave(); return false;
      default: return false;
    }
  }

  private leave(): void { this.follow = null; this.restSince = this.engine.time; }

  /** Cars that have something to win or to lose just now, 0 for one that has not. */
  private worth(c: CarEntry): number {
    if (c === this.player) return 10;
    const { cut, engine } = this;
    const timed = c.bestLapTime > 0;
    if (cut && this.left < 220 && timed && Math.abs(c.position - cut) <= 2) return 4;
    if (timed) return c.position <= 6 ? 5 - c.position / 2 : 0;
    // Before there are times, the ones who are paid to be quick.
    const better = engine.participants.filter((o) => o.driver.skill > c.driver.skill).length;
    return better < 6 ? 4 - better / 2 : 0;
  }

  private begin(car: CarEntry): void {
    const mine = car === this.player;
    if (!mine && (this.follow || this.engine.time - this.restSince < REST_S || this.worth(car) < 1.5 || this.playerNear())) return;
    this.follow = { car, stage: 'on' };
    const who = { who: whoFill(car) };
    this.add(7, 4, () => {
      if (this.follow?.car !== car || this.follow.stage !== 'on') return null;
      this.named = car;
      return this.inTrouble(car) ? [['lap.on.cut', who], ['lap.on', who]] : [['lap.on', who]];
    }, {
      about: [car], then: () => {
        const top = this.engine.standings[0];
        if (!(top?.bestLapTime > 0)) return null;
        return top === car ? [['lap.on.own']] : [['lap.on.target', { whom: whoFill(top) }]];
      },
    });
  }

  /** The player is about to begin one, or is on one. */
  private playerNear(): boolean {
    const me = this.player;
    if (!me || me.retired || me.finished || me.inPitLane) return false;
    return this.watch.laps.flying(me) || me.onOutLap && me.s > this.engine.track.length * 0.6;
  }

  private inTrouble(car: CarEntry): boolean {
    return this.cut > 0 && this.left < 260 && car.position > this.cut && this.engine.standings[this.cut - 1]?.bestLapTime > 0;
  }

  private split(e: Extract<LapEvent, { kind: 'split' }>): void {
    const { car, sector, split, first } = e;
    const mine = car === this.player;
    const { follow, cut } = this;
    let join = false;
    if (follow?.car !== car) {
      const saves = cut > 0 && this.inTrouble(car) && split.place > 0 && split.place <= cut && sector === 2;
      const hot = split.delta !== null && split.to !== car && (split.delta < 0.04 || sector === 2 && split.delta < 0.12);
      // Somebody else is on a good one while the player's is not. A word about it, and back.
      if (!mine && follow?.car === this.player && sector === 2 && this.poor && split.delta !== null && split.to !== car && split.delta < 0.1) {
        this.aside(car, split, first);
        return;
      }
      if (!mine && (follow || this.playerNear() || this.engine.time - this.restSince < 4 || !(hot || saves))) return;
      join = !mine;
    }
    const stage = sector === 1 ? 's1' : 's2';
    this.follow = { car, stage };
    const f: Fills = { who: whoFill(car), place: fill.place(split.rank), ...(split.to ? { whom: whoFill(split.to) } : {}) };
    const still = (): boolean => this.follow?.car === car && this.follow.stage === stage;
    const key = sector === 1
      ? split.rank === 1 ? 'lap.s1.purple' : split.rank === 2 ? 'lap.s1.second' : split.rank <= 6 ? 'lap.s1.place' : split.better ? 'lap.s1.green' : 'lap.s1.slow'
      // Nobody needs to hear which place that was.
      : split.rank > 8 && !split.better && !this.inTrouble(car) && split.delta !== null ? ''
        : split.rank === 1 ? first.rank === 1 ? 'lap.s2.both' : 'lap.s2.purple' : split.rank === 2 ? 'lap.s2.second' : split.better && split.rank > 4 ? 'lap.s2.green' : 'lap.s2.place';
    this.add(8, 4, () => {
      if (!still()) return null;
      const over = join ? 'lap.join' : this.named !== car && (key || this.gap(car, sector, split, f).length) ? 'lap.back' : '';
      this.named = car;
      return over ? [...(!join && key ? [[key, f, true] as const] : []), [over, f]] : key ? [[key, f]] : this.gap(car, sector, split, f);
    }, {
      about: [car], then: (said) => (!key && !/^lap\.(join|back)/.test(said) ? [] : [...(key && /^lap\.(join|back)/.test(said) ? [[key, f] as const] : []), ...this.gap(car, sector, split, f), ...this.course(car, sector, split)]),
    });
    const { delta } = split;
    this.poor = mine && delta !== null && delta > 0.6;
    const lost = delta !== null && delta > HOPELESS_S && !this.inTrouble(car);
    if (lost && !mine) { this.leave(); return; }
    // One of them says what it is like in there, if there is time before the next line.
    if (delta !== null && Math.abs(delta) < HOPELESS_S && split.to !== car) {
      this.add(3, 16, () => (still() && this.free(7.5) ? [[delta < 0 ? 'lap.mid.up' : 'lap.mid.down']] : null), { wait: 7 });
    }
  }

  private aside(car: CarEntry, split: Split, first: Split): void {
    const f: Fills = { who: whoFill(car), place: fill.place(split.rank), ...(split.to ? { whom: whoFill(split.to) } : {}) };
    const at = this.engine.time;
    this.add(6, 5, () => {
      if (!this.free(7) || this.engine.time - at >= 5) return null;
      this.named = car; return [['lap.join', f]];
    }, {
      about: [car], then: () => [
        ...(split.rank <= 2 ? [[split.rank === 2 ? 'lap.s2.second' : first.rank === 1 ? 'lap.s2.both' : 'lap.s2.purple', f] as const] : []),
        ...this.gap(car, 2, split, f),
      ],
    });
  }

  private gap(car: CarEntry, sector: 1 | 2, { delta, to, toCut }: Split, f: Fills): Try[] {
    // For somebody who is going out, the lap to beat is not the best one.
    if (toCut !== null && this.inTrouble(car) && Math.abs(toCut) < 0.95) {
      const [size, n] = margin(toCut);
      return [[`cut.${toCut < 0 ? 'up' : 'down'}.${size === 'n' ? 'n' : '0'}`, { ...f, ...n }]];
    }
    if (delta === null || !to) return [];
    const [size, n] = margin(delta);
    if (to === car) return delta < 0 ? (size === 'n' ? [['gap.own.up', n]] : []) : delta > 0.05 ? [['gap.own.down']] : [];
    return [[`gap${sector}.${delta < 0 ? 'up' : 'down'}.${size === '0' ? 'h' : size}`, { ...f, ...n }]];
  }

  /** What it would be worth, when it is not going to be first. */
  private course(car: CarEntry, sector: 1 | 2, s: Split): Try[] {
    if (sector === 1 || s.delta === null || s.delta < 0.1 || s.place === 0) return [];
    if (this.inTrouble(car)) return [];
    const now = car.bestLapTime > 0 ? car.position : 99;
    return s.place < now && s.place > 1 ? [['lap.course', { who: whoFill(car), place: fill.place(s.place) }]] : [];
  }

  private last(car: CarEntry, second: Split): void {
    const { follow } = this;
    if (follow?.car !== car) return;
    follow.stage = 'last';
    // Only when the line can still make a difference to somebody.
    if (second.delta === null || second.delta > CLOSE_S && !this.inTrouble(car)) return;
    this.add(8, 0.8, () => (this.follow === follow ? [['lap.last', { who: whoFill(car) }]] : null), { about: [car] });
  }

  private end(car: CarEntry, e: LapEnd): void {
    const { engine, cut } = this;
    if (e.improved && e.was) this.gains.set(car.index, engine.time);
    const mine = car === this.player;
    const followed = this.follow?.car === car;
    if (followed) this.leave();
    const { place } = e;
    this.named = car;
    const f: Fills = {
      who: whoFill(car), place: fill.place(place), ...(e.was ? { was: fill.place(e.was) } : {}), ...(e.to ? { whom: whoFill(e.to) } : {}),
    };
    if (!e.improved) {
      if (!followed && !mine) return;
      const nearly = e.second !== null && e.second.delta !== null && e.second.delta < 0 && place > 1;
      this.add(6, 6, () => (car.position !== place ? null
        : this.inTrouble(car) ? [['lap.still.out', f], ['lap.no', f]] : place === 1 ? [['lap.no.top', f], ['lap.no', f]] : nearly ? [['lap.fade', f], ['lap.no', f]] : [['lap.no', f]]),
      { about: [car], then: () => (nearly ? [['lap.fade.why']] : null) });
      return;
    }
    const [size, n] = margin(e.gap ?? 0);
    const g = { ...f, ...n };
    if (place === 1) {
      const sure = !cut && this.watch.laps.settled;
      if (sure) this.sure = car;
      this.add(followed || mine || sure ? 9 : 7.5, 8, () => {
        if (car.position !== 1) return null;
        if (e.gap === null) return [['lap.first', f], ['q.first', f]];
        if (cut) return [['lap.top', f], ['q.first', f]];
        return [...(sure ? [['lap.pole.sure', f] as const] : e.again ? [['lap.own', f] as const] : []), ['lap.pole', f], ['q.first', f]];
      }, {
        about: [car],
        // Unless the next one over the line has gone quicker still.
        then: () => (e.gap === null || car.position !== 1 ? null : [
          ['by.' + size, g],
          // A roar has somebody answering it, though not every time somebody else is quick.
          ...(mine || sure || followed && this.random() < 0.5 ? [['lap.wow'] as const] : []),
        ]),
      });
      return;
    }
    // Somebody else's lap that nobody was watching is only news near the front, or at the cut.
    if (!followed && !mine && place > 3 && !e.through) return;
    this.add(followed || mine ? 8.5 : e.through ? 5 : 4, 7, () => {
      // They come round close together, and somebody else may have gone past on the board by now.
      const now = car.position;
      const g2 = { ...f, place: fill.place(now) };
      if (now === 2 && place === 2 && e.gap !== null) return [['lap.second', f], ['q.place', f]];
      return !e.was ? [['q.place', g2]] : e.was > now ? [['lap.place', g2], ['q.place', g2]] : [['lap.same', g2], ['q.place', g2]];
    }, {
      about: [car], then: () => [
        ...(e.through && this.left < 260 && car.position <= cut ? [['lap.in', f] as const] : []),
        ...(followed || mine ? this.miss(car, e, size, g) : []),
        ...(mine && place <= 3 && (e.gap ?? 9) < 0.35 ? [['lap.wow'] as const] : []),
      ],
    });
  }

  /** How far from the top, unless it is so far that nobody was thinking of the top. */
  private miss(car: CarEntry, e: LapEnd, size: string, g: Fills): Try[] {
    return e.gap === null || e.gap > 4 || e.gap > 2.5 && this.cut > 0 && car.position > 5 ? [] : [['miss.' + size, g]];
  }

  private lost(car: CarEntry, why: 'deleted' | 'pits'): void {
    if (this.follow?.car !== car) return;
    this.leave();
    const who = { who: whoFill(car) };
    this.add(7, 6, () => [[why === 'pits' ? 'lap.pits' : 'lap.deleted', who]], {
      about: [car], then: () => (why === 'deleted' ? [['lap.deleted.why']] : null),
    });
  }

  private bumped(car: CarEntry, by: CarEntry): void {
    if (this.left > 240 && car !== this.player) return;
    this.add(car === this.player ? 8 : 6, 9, () => (car.position > this.cut && !this.watch.laps.flying(car)
      ? [['lap.bump', { whom: whoFill(car), who: whoFill(by) }]] : null), { about: [car] });
  }

  // --- When no lap is being followed --------------------------------------------------------------

  /** What there is to say about the board. A score, how often, and the words. */
  topics(add: (name: string, every: number, score: number, lines: () => readonly Try[] | null, about?: CarEntry[]) => void): void {
    const { engine, cut, left, player: me } = this;
    const board = engine.standings.filter((c) => c.bestLapTime > 0);
    const [a, b, c] = board;
    const who = (x: CarEntry): ReturnType<typeof whoFill> => whoFill(x);
    if (!a) {
      if (engine.time > 25) add('q.outlap', 1e6, 5, () => [['q.outlap']]);
      return;
    }
    if (left <= 0) return;
    if (c) add('q.board', 170, 2, () => [['q.board', { who: who(a), whom: who(b), third: who(c) }]], [a, b, c]);
    if (b) {
      const [size, n] = margin(b.bestLapTime - a.bestLapTime);
      if (size === 'n') add('q.lead', 150, 2.2, () => [['q.lead', { who: who(a), whom: who(b), ...n }]], [a, b]);
    }
    const close = board.filter((x) => x.bestLapTime - a.bestLapTime < 1).length;
    if (close >= 6) add('q.tight', 1e6, 2.4, () => [['q.tight', { n: fill.n(close) }]]);
    if (me && me.bestLapTime > 0 && me !== a && !this.watch.laps.flying(me)) {
      const out = cut > 0 && me.position > cut;
      const [size, n] = margin(me.bestLapTime - a.bestLapTime);
      const f = { who: who(me), place: fill.place(me.position), ...n };
      add('q.you', out ? 80 : 130, out ? 4 : 2.6, () => (out ? [['q.you.drop', f]] : size === 'n' ? [['q.you', f]] : size === 's' ? [['q.you.s', f]] : null), [me]);
    }
    const first = board[cut];
    const safe = board[cut - 1];
    if (cut && first && safe && left < 280) add('q.drop', 75, 3.6, () => [['q.drop', { who: who(first), whom: who(safe) }]], [first, safe]);
    const road = engine.participants.filter((x) => !x.inPitLane && !x.retired && !x.finished && x.physics.speedMs > 20).length;
    if (left < 105 && left > 30 && road >= 6) add('q.rush', 1e6, 4, () => [['q.rush', { n: fill.n(road) }]]);
    const better = [...this.gains.values()].filter((t) => engine.time - t < 120).length;
    if (better >= 4) add('q.faster', 230, 3, () => [['q.faster', { n: fill.n(better) }]]);
  }

  // --- The end of it ----------------------------------------------------------------------------------

  /** The clock has run out and there are laps still being driven. */
  timeUp(): readonly Try[] {
    const n = this.engine.cars.filter((c) => c.onFinalLap).length;
    return n > 1 ? [['q.still', { n: fill.n(n) }], ['q.flag']] : [['q.flag']];
  }

  over(): void {
    const { engine, cut, player: me } = this;
    this.follow = null;
    const at = me ? { who: whoFill(me), place: fill.place(me.position) } : null;
    if (cut) {
      const first = engine.standings[cut];
      if (first && first !== me) this.add(5, 30, () => [['q.cut', { who: whoFill(first) }]], { about: [first] });
      if (me && at && engine.participants.includes(me)) this.add(7, 40, () => [[me.position <= cut ? 'q.you.in' : 'q.you.out', at]], { about: [me] });
      return;
    }
    const pole = engine.standings[0];
    if (pole?.bestLapTime > 0 && this.sure !== pole) {
      this.add(9, 30, () => [['q.pole.win', { who: whoFill(pole) }], ['q.pole', { who: whoFill(pole) }]], {
        about: [pole], then: () => (pole === me ? [['lap.wow']] : null),
      });
    }
    if (me && at && me !== pole && me.bestLapTime > 0) this.add(5, 40, () => [['q.end', at]], { about: [me] });
  }
}
