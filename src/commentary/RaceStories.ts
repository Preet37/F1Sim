import { whoFill } from '../audio/people';
import { fill, type Fills } from '../audio/phrases';
import { getCompound } from '../data/tires';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import type { Topic, Try } from './Commentary';
import type { Fight, RaceWatch, Run } from './RaceWatch';

/**
 * What goes on in a race for longer than a sentence.
 *
 * A pass is over in a second. What makes somebody lean forward is the five laps before it:
 * the gap that was four seconds and is now two, the tyres that are nine laps younger, the
 * battery that is empty, the car that has to stop once more. This reads those off the cars,
 * and `Commentary` says them when nothing has just happened.
 *
 * EACH ONE IS A FACT ABOUT TWO CARS, and is told once about those two until it has had time
 * to change. The next time the same fight comes up there is something new to say about it,
 * which is the difference between a story and somebody reading out a list.
 *
 * WHY IS LOOKED UP. The colour man only blames the tyres when the tyres are different.
 */
export interface Booth {
  since(what: string): number;
  mark(what: string): void;
  interest(c: CarEntry): number;
  random(): number;
}

/** The same thing about the same two cars. */
const OLD_NEWS_S = 260;
/** Tyres this many laps apart are not the same tyres. */
const YOUNGER_LAPS = 3;

const age = (c: CarEntry): number => c.physics.rearTires.lapsOnSet;
const wear = (c: CarEntry): number => Math.min(c.physics.frontTires.wear, c.physics.rearTires.wear);
const SOFTNESS: Readonly<Record<string, number>> = { soft: 3, medium: 2, hard: 1 };
const tenths = (s: number): number => Math.round(Math.abs(s) * 10);

export class RaceStories {
  constructor(private readonly engine: RaceEngine, private readonly watch: RaceWatch, private readonly booth: Booth) {}

  private get left(): number { return this.engine.lapsRemaining; }
  /** Laps a car still has to drive, with the one it is on, which is how both of them count. */
  private lapsFor(c: CarEntry): number { return (this.engine.config.laps || this.engine.track.def.raceLaps) - c.lap + 1; }
  private racing(c: CarEntry): boolean { return this.watch.running(c) && !c.inPitLane; }
  /** Not a lap into the pits, out of them, or behind the safety car. */
  private cleanLap(c: CarEntry): boolean { return this.racing(c) && c.lap > 3 && (c.lastPitLap < 0 || c.lap - c.lastPitLap >= 3) && this.booth.since('neutral') > 200; }

  /** Whether this has not been said about these two lately, and from now on it has. */
  private fresh(what: string, a: CarEntry, b: CarEntry): boolean {
    const key = `${what} ${a.index}/${b.index}`;
    if (this.booth.since(key) < OLD_NEWS_S) return false;
    this.booth.mark(key);
    return true;
  }

  /** Why the one behind is the quicker of the two, when the tyres say so, or say that they are not it. */
  why(back: CarEntry, front: CarEntry): string | null {
    if (this.engine.weather.wetness > 0.1) return null;
    const younger = age(front) - age(back);
    const softer = (SOFTNESS[back.compound] ?? 0) - (SOFTNESS[front.compound] ?? 0);
    if (younger >= YOUNGER_LAPS) return 'why.younger';
    if (younger <= -YOUNGER_LAPS && softer <= 0) return 'why.older';
    if (softer > 0) return 'why.softer';
    return Math.abs(younger) <= 1 && softer === 0 ? 'why.pace' : null;
  }

  /** Something about a fight that can be read off the two cars and has not been said yet. */
  facts(f: Fight): readonly Try[] {
    const { front, back } = f;
    const who: Fills = { who: whoFill(back), whom: whoFill(front) };
    const dry = this.engine.weather.wetness < 0.1;
    // Their race is run, and nobody needs a theory about it.
    if (this.engine.standings[0].finished) return [];
    const out: (() => Try | null)[] = [
      () => (back.physics.spec.rules === 'f1' && front.physics.ersChargePercent < 0.12 && this.fresh('battery', back, front) ? ['batt.low', who] : null),
      () => {
        const n = age(front) - age(back);
        return dry && n >= YOUNGER_LAPS && this.fresh('age', back, front) ? ['tyre.age', { ...who, n: fill.n(n) }] : null;
      },
      () => {
        const n = age(back) - age(front);
        return dry && n >= YOUNGER_LAPS && this.fresh('age', back, front) ? ['tyre.age.old', { ...who, n: fill.n(n) }] : null;
      },
      () => (dry && front.compound !== back.compound && this.left >= 5 && this.booth.since('kinds') > 210 && this.fresh('kind', back, front) ? (this.booth.mark('kinds'), ['tyre.mix', {
        ...who, tyres: fill.tyre(getCompound(back.compound).name), others: fill.tyre(getCompound(front.compound).name),
      }]) : null),
      () => (front.pitStops - back.pitStops === 1 && this.left < this.engine.standings[0].lap && this.fresh('stops', back, front) ? ['stops.more', who] : null),
      () => (back.physics.spec.rules === 'f1' && back.physics.overrideReady && this.booth.since('override') > 150 && this.fresh('override', back, front)
        ? (this.booth.mark('override'), ['over.ready', who]) : null),
    ];
    for (const fact of out) { const t = fact(); if (t) return [t]; }
    return [];
  }

  /** What Dex adds to a line that has no answer of its own. */
  then(key: string, f: Fight): string | null {
    if (key !== 'tyre.mix') return null;
    return (SOFTNESS[f.back.compound] ?? 0) > (SOFTNESS[f.front.compound] ?? 0) ? 'tyre.mix.soft' : 'tyre.mix.hard';
  }

  /** The gap that has been going one way for longest, about the people who matter most. */
  private chase(): { run: Run; back: CarEntry } | null {
    let best: { run: Run; back: CarEntry } | null = null, most = 0;
    for (const back of this.engine.standings) {
      const run = this.watch.runs[back.index];
      if (!run?.closing || run.laps < 2 || run.gap > 9 || run.front.position !== back.position - 1) continue;
      if (!this.racing(back) || !this.racing(run.front) || back.lapsDown !== run.front.lapsDown) continue;
      if (back.interval > run.gap + 0.3 || back.interval < 0.35 || run.from - back.interval < 0.25) continue;
      if (this.booth.since(`chase ${back.index}/${run.front.index}`) < 62) continue;
      const worth = Math.max(this.booth.interest(back), this.booth.interest(run.front) - 0.5) + Math.min(2, run.laps / 2);
      if (worth > most) { most = worth; best = { run, back }; }
    }
    return most >= 2 ? best : null;
  }

  private chaseLines(run: Run, back: CarEntry): readonly Try[] {
    const { front } = run;
    const left = this.lapsFor(back);
    const now = back.interval;
    const f: Fills = {
      who: whoFill(back), whom: whoFill(front), gap: fill.dec(now), drop: fill.dec(run.from), laps: fill.n(run.laps),
    };
    const out: Try[] = [];
    const rate = (run.from - run.gap) / run.laps;
    const eta = Math.ceil(now / Math.max(rate, 0.01));
    if (front.position === 1) out.push(['chase.lead', f]);
    if (left >= 2 && left <= 6 && now < rate * left * 1.6 + 0.6) out.push(['chase.late', { ...f, laps: fill.n(left) }]);
    const n = tenths(run.step);
    const more: Try[] = [
      ['chase', f],
      ...(n >= 2 && n <= 9 ? [['chase.step', { ...f, n: fill.n(n) }] as const] : []),
      ...(eta >= 2 && eta <= 12 && eta < left ? [['chase.laps', { ...f, laps: fill.n(eta) }] as const] : []),
    ];
    // They are all true. A different one goes first each time.
    const from = Math.floor(this.booth.random() * more.length);
    return [...out, ...more.slice(from), ...more.slice(0, from)];
  }

  topics(topic: Topic): void {
    const { engine, watch, booth } = this;
    const { standings, playerCar: me } = engine;
    const [a, b] = standings;
    const who = (c: CarEntry): ReturnType<typeof whoFill> => whoFill(c);
    const hunt = this.chase();
    if (hunt) {
      const { run, back } = hunt;
      topic('chase', 28, 3.2 + Math.max(booth.interest(back), booth.interest(run.front)) / 2, () => {
        booth.mark(`chase ${back.index}/${run.front.index}`);
        const why = this.why(back, run.front);
        return { lines: () => this.chaseLines(run, back), about: [back, run.front], then: () => (why && this.fresh('why', back, run.front) ? why : null) };
      });
    }
    const gone = b && watch.runs[b.index];
    if (gone && !gone.closing && gone.laps >= 2 && gone.front === a && b.interval > 1.6 && b.interval > gone.from + 0.3 && this.racing(a) && this.racing(b)) {
      topic('stretch', 170, 2.6, () => ({
        lines: () => [['stretch', { who: who(a), whom: who(b), gap: fill.dec(b.interval), drop: fill.dec(gone.from), laps: fill.n(gone.laps) }]],
        about: [a, b], then: () => [['stretch.why']],
      }));
    }

    // One car and its tyres.
    const front = standings.filter((c) => c === me || c.position <= 10);
    const slow = front.find((c) => {
      const [x, y] = c.lapHistory.slice(-2);
      const lost = y - x;
      return this.cleanLap(c) && y === c.lastLapTime && lost > 0.35 && lost < 2.5 && wear(c) < 0.55 && (c.position === 1 || c.interval > 1.3)
        && engine.weather.wetness < 0.1 && c.damage.worst().health > 0.85 && this.left > 2;
    });
    if (slow) {
      const n = tenths(slow.lapHistory.at(-1)! - slow.lapHistory.at(-2)!);
      if (n <= 20) topic('fade', 140, 3, () => ({ lines: () => [['tyre.fade', { who: who(slow), n: fill.n(n) }]], about: [slow] }));
    }
    const old = front.find((c) => this.racing(c) && age(c) >= 8 && wear(c) < 0.62 && !c.pitRequested && this.left > 3);
    if (old && engine.weather.wetness < 0.1) topic('save', 220, 2.3, () => ({ lines: () => [['tyre.save', { who: who(old), n: fill.n(age(old)) }]], about: [old] }));

    // The lap that has just been finished, of two cars that finished it one after the other.
    const pair = [me ?? a, a, b].map((c) => standings[c.position - 2] && [c, standings[c.position - 2]] as const)
      .find((p) => p && p[0].interval < 8 && this.cleanLap(p[0]) && this.cleanLap(p[1]) && p[0].lap === p[1].lap
        && tenths(p[1].lastLapTime - p[0].lastLapTime) >= 2 && p[1].lastLapTime - p[0].lastLapTime > 0 && p[1].lastLapTime - p[0].lastLapTime < 0.94);
    if (pair) {
      const [c, ahead] = pair;
      const n = tenths(ahead.lastLapTime - c.lastLapTime);
      topic('pace', 120, 2.2, () => ({
        lines: () => (c.lap === ahead.lap ? [['pace.lap', { who: who(c), whom: who(ahead), n: fill.n(n) }]] : null), about: [c, ahead],
        then: () => { const why = this.why(c, ahead); return why && this.fresh('why', c, ahead) ? why : null; },
      }));
    }

    if (me && this.racing(me) && a.lap > 1) this.onBoard(topic, me);
  }

  /** Along with the player for a moment, and what is in front of them. */
  private onBoard(topic: Topic, me: CarEntry): void {
    const { standings } = this.engine;
    const ahead = standings[me.position - 2];
    const behind = standings[me.position];
    const near = (c: CarEntry | undefined, gap: number, most: number): c is CarEntry => !!c && this.racing(c) && gap > 0 && gap < most && c.lapsDown === me.lapsDown;
    const chased = near(behind, behind?.interval ?? 0, 1.4);
    if (me.position > 1 && !near(ahead, me.interval, 12) && !chased) return;
    if (me.position === 1 && !near(behind, behind?.interval ?? 0, 40)) return;
    topic('on board', me.position === 1 ? 240 : 95, 2.7, () => ({
      lines: () => {
        const f: Fills = { who: whoFill(me), place: fill.place(me.position) };
        if (me.position === 1) return behind ? [['on.lead', { ...f, whom: whoFill(behind), gap: fill.dec(behind.interval) }]] : null;
        const back: Try[] = chased && behind ? [['on.you.back', { ...f, whom: whoFill(behind), gap: fill.dec(behind.interval) }]] : [];
        const fore: Try[] = near(ahead, me.interval, 12) ? [['on.you', { ...f, whom: whoFill(ahead), gap: fill.dec(me.interval) }]] : [];
        return chased && behind!.interval < me.interval ? [...back, ...fore] : [...fore, ...back];
      },
      about: [me],
    }));
  }

  /** The car in front that a car has just come in to get past, when that is why it came in. */
  underTry(car: CarEntry): CarEntry | null {
    const { engine } = this;
    const front = engine.standings[car.position - 2];
    if (!front || !this.racing(front) || front.pitRequested && front.isPlayer || car.interval > 3 || car.interval <= 0) return null;
    if (front.pitStops !== car.pitStops || front.lapsDown !== car.lapsDown || car.lap < 3 || this.left < 3) return null;
    const why = car.pitTransitOnly || car.pendingServePenalty() || car.damage.worst().health < 0.8 || car.tyreLeak.some((x) => x > 0)
      || engine.weather.wetness > 0.05 || engine.raceControl.neutralisation !== 'none';
    return why ? null : front;
  }
}
