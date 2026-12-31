import { whoFill } from '../audio/people';
import type { Chosen, Picker } from '../audio/Picker';
import { fill, type Fills, type Said } from '../audio/phrases';
import { circuitFill, cornerFill, offenceFill, teamFill } from '../audio/said';
import { getCompound } from '../data/tires';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import { LapStory } from './LapStory';
import { RaceStories } from './RaceStories';
import type { Fight, RaceEvent, RaceWatch } from './RaceWatch';
import { flagKey, quietKeys, type Told } from './Told';

/**
 * The director: what the two commentators talk about now.
 *
 * Things that happen go on a list, each with a weight and a time after which it is old
 * news. Whenever nobody is talking, the heaviest thing that is still true is said. A crash
 * does not wait: it cuts off whatever was being said. When the list is empty they are
 * quiet for a while, and then talk about something that is simply going on: a fight, the
 * gap at the front, where the player is, the circuit, a story.
 *
 * TRUE WHEN IT IS SAID, not when it happened. A line is put together at the moment it is
 * started. A pass that has been undone by then is not called, and a gap is the gap now.
 *
 * NOBODY SAYS THE SAME THING TWICE. No sentence is finished the same way twice in a race,
 * and a sentence with another name in it comes back after `AGAIN_S` at the earliest.
 *
 * SILENCE IS PART OF IT. People who never stop talking are not listened to, and the engine
 * is worth hearing.
 *
 * WHAT LASTS LONGER THAN A SENTENCE is told by two others: `LapStory` has the lap against the
 * clock and `RaceStories` the fight that goes on for laps. They decide what there is to say,
 * and this still decides when.
 */

/** Something that can talk: the booth, or a stand-in that only counts. */
export interface Mouthpiece {
  readonly speaking: boolean;
  /** Whether nobody else is on the air, or, for the biggest moments, only waiting to be. */
  free(big?: boolean): boolean;
  say(turns: readonly Said[], big?: boolean): void;
  stop(fade?: number): void;
  /** When what was last given to it can be heard. */
  started?(): Promise<void>;
}

/** With `named`, only a way of saying it that has the name of `who` in it. */
export type Try = readonly [key: string, fills?: Fills, named?: boolean];
interface Call {
  weight: number;
  /** Before this it cannot be said, and after which it is old. */
  from?: number;
  until: number;
  /** What to say, best first, or null when it is no longer so. */
  lines: () => readonly Try[] | null;
  /** What the second voice may add, by key, or the sentences that belong after it. It is told which line it follows. */
  then?: (key: string) => string | readonly Try[] | null;
  about?: CarEntry[];
  /** It was cut off once already. */
  again?: true;
}

/** Something to say within `seconds`, and not before `wait` of them. */
export type Add = (weight: number, seconds: number, lines: Call['lines'], more?: Partial<Call> & { wait?: number }) => void;
type Said1 = Omit<Call, 'weight' | 'until'>;
/** Something that is going on: how often it may come up, and how much it is worth now. */
export type Topic = (name: string, every: number, score: number, call: () => Said1 | null) => void;

/** From this weight up it does not wait for the end of a sentence about less. */
const CUTS_IN = 8;
/** And from this one up the engineer waits for them: the start, and who won. */
const BIG = 10;
const AGAIN_S = 240;
/** Cut off before this much of it, a line might as well not have been said. */
const HEARD_S = 1.2;

export class Commentary {
  private readonly calls: Call[] = [];
  /** Finished sentences, this race. */
  private readonly heard = new Set<string>();
  private readonly usedAt = new Map<string, number>();
  /** When each subject was last talked about. */
  private readonly last = new Map<string, number>();
  private readonly mentioned: number[] = [];
  private clock = 0;
  private greeted = false;
  private quietSince = 0;
  private wasSpeaking = false;
  private weight = 0;
  private crashes = 0;
  private startGain = 0;
  private saying: { call: Call; at: number; texts: string[] } | null = null;
  private podium = false;
  /** First across the line, with a penalty still to be added. */
  private waiting: CarEntry | null = null;
  private readonly qualifying: LapStory;
  private readonly stories: RaceStories;

  /** Everything said, for the check that reads it. */
  onSaid: ((c: Chosen, weight: number) => void) | null = null;

  constructor(
    private readonly engine: RaceEngine, private readonly watch: RaceWatch,
    private readonly mouth: Mouthpiece, private readonly picker: Picker,
    private readonly random: () => number = Math.random,
    /** What the player said to the press after the last race, when it is worth bringing up. */
    private readonly told: Told | null = null,
  ) {
    this.qualifying = new LapStory(engine, watch, (...a) => { this.add(...a); }, random);
    this.stories = new RaceStories(engine, watch, {
      since: (w) => this.since(w), mark: (w) => { this.mark(w); }, interest: (c) => this.interest(c), random,
    });
  }

  /**
   * Said while the circuit is still being built, so there is somebody there before there
   * is a picture. The grid itself is only a few seconds long.
   */
  async welcome(): Promise<void> {
    const { engine } = this;
    const [a, b] = engine.standings;
    if (!a || !b || this.greeted) return;
    this.greeted = true;
    const f = { ...this.circuit, who: whoFill(a), whom: whoFill(b) };
    const race = this.watch.racing;
    if (!race && (engine.config.qualifyingPhase ?? 1) !== 1) return;
    this.tell({
      weight: 6, until: 0, about: race ? [a, b] : [],
      lines: () => (race ? [...(engine.weather.wetness > 0.3 ? [['welcome.wet', f] as const] : []), ['welcome', f]] : [['q.welcome', f]]),
    });
    // This clock stands still while the circuit is built, so a welcome that ended in peace
    // would look like one that nobody heard, and there would be two of them.
    this.saying = null;
    await this.mouth.started?.();
  }

  /**
   * One subject of the show before the race, said now. The show does the welcoming, so
   * `welcome` has nothing left to do.
   */
  show(lines: readonly Try[], then?: string): boolean {
    this.greeted = true;
    return this.tell({ weight: 6, until: 0, lines: () => lines, then: () => then ?? null });
  }

  /** The radio cut in before anybody could hear what this was about. It is still news. */
  private again(): void {
    const s = this.saying;
    this.saying = null;
    if (!s || s.call.again || this.clock - s.at > HEARD_S) return;
    for (const t of s.texts) this.heard.delete(t);
    if (s.call.weight > 1) this.calls.push({ ...s.call, again: true, from: 0, until: this.clock + 12 });
    else for (const [name, at] of this.last) if (at === s.at) this.last.delete(name);
  }

  /** Nothing left to say. */
  get done(): boolean { return this.calls.length === 0 && !this.mouth.speaking; }

  /** Every frame, with whatever `RaceWatch` saw and the seconds since the last one. */
  update(events: readonly RaceEvent[], dt: number): void {
    // Its own clock: the engine's stops at the end of the race, and there is still a race
    // to say goodbye to.
    const { watch } = this;
    this.clock += dt;
    if (this.engine.raceControl.neutralisation !== 'none') this.mark('neutral');
    const now = this.clock;
    for (const e of events) this.hear(e);
    const talking = this.mouth.speaking;
    if (this.wasSpeaking && !talking) {
      this.quietSince = now;
      this.again();
    }
    this.wasSpeaking = talking;

    for (let i = this.calls.length - 1; i >= 0; i--) if (this.calls[i].until < now) this.calls.splice(i, 1);
    this.calls.sort((a, b) => b.weight - a.weight);
    // Nothing small is begun when the car they are with is about to cross a line.
    const room = watch.racing || this.qualifying.free(6);
    const due = this.calls.filter((c) => (c.from ?? 0) <= now && (room || c.weight >= 6));
    const top = due[0];
    if (talking) {
      if (!top || top.weight < CUTS_IN || top.weight <= this.weight) return;
    } else if (!this.mouth.free(!!top && top.weight >= BIG) || now - this.quietSince < (top ? this.breath(top.weight) : this.patience())) return;

    for (const call of due) {
      if (talking && (call.weight < CUTS_IN || call.weight <= this.weight)) return;
      this.calls.splice(this.calls.indexOf(call), 1);
      if (this.tell(call)) return;
    }
    if (!talking && (watch.racing || this.qualifying.free(13)) && now - this.quietSince >= this.patience()) this.fillSilence();
  }

  // --- How much, and how fast -------------------------------------------------

  /** 0 on a quiet lap in the middle, 1 on the last lap with a fight for the lead. */
  get heat(): number {
    const { engine, watch } = this;
    if (!watch.racing) return engine.config.durationS - engine.time < 150 ? 0.6 : 0.4;
    if (watch.since0 >= 0 && watch.since0 < 60) return 0.8;
    const left = engine.lapsRemaining;
    const total = engine.config.laps || engine.track.def.raceLaps;
    const late = left <= 5 ? (6 - left) / 6 : 0;
    const best = watch.fights.reduce((m, f) => Math.max(m, this.worth(f) / 12), 0);
    return Math.min(1, 0.1 + 0.55 * late * Math.min(1, total / 10) + 0.6 * best);
  }

  /** Between one thing and the next. */
  private breath(weight: number): number { return weight >= CUTS_IN ? 0 : weight >= 5 ? 0.7 : 1.6 + 2.2 * (1 - this.heat); }

  /** How long nothing is said for, when there is nothing to say. */
  private patience(): number { return 4 + 8 * (1 - this.heat); }

  // --- Saying it ----------------------------------------------------------------

  private tell(call: Call): boolean {
    const lines = call.lines();
    if (!lines) return false;
    for (const [key, fills, named] of lines) {
      const chosen = this.choose(key, fills ?? {}, named);
      if (!chosen) continue;
      const turns = [...chosen.turns];
      const add = call.then?.(chosen.key);
      const more: Chosen[] = [];
      for (const [k, f2] of typeof add === 'string' ? (turns.length < 2 ? [[add]] as Try[] : []) : add ?? []) {
        const c = this.choose(k, f2 ?? {});
        if (c) more.push(c);
      }
      for (const c of more) turns.push(...c.turns);
      this.weight = call.weight;
      this.saying = { call, at: this.clock, texts: turns.map((t) => t.text) };
      this.mouth.say(turns, call.weight >= BIG);
      this.quietSince = this.clock;
      this.wasSpeaking = true;
      for (const c of call.about ?? []) this.mentioned[c.index] = this.clock;
      this.onSaid?.(chosen, call.weight);
      for (const c of more) this.onSaid?.(c, call.weight);
      return true;
    }
    return false;
  }

  private choose(key: string, fills: Fills, named = false): Chosen | null {
    const now = this.clock;
    const c = this.picker.pick(key, fills, {
      ok: (o) => now - (this.usedAt.get(o.id) ?? -1e9) > AGAIN_S && o.turns.every((t) => !this.heard.has(t.text)) && !this.told?.used.includes(o.id)
        && (!named || o.turns.some((t) => t.text.includes(fills.who.show))),
    });
    if (!c) return null;
    if (c.key.startsWith('told.')) this.told?.used.push(c.id);
    this.usedAt.set(c.id, now);
    for (const t of c.turns) this.heard.add(t.text);
    return c;
  }

  private add(weight: number, seconds: number, lines: Call['lines'], more: Partial<Call> & { wait?: number } = {}): void {
    const { wait = 0, ...rest } = more;
    this.calls.push({ weight, from: this.clock + wait, until: this.clock + seconds, lines, ...rest });
  }

  private since(what: string): number { return this.clock - (this.last.get(what) ?? -1e9); }
  private mark(what: string): void { this.last.set(what, this.clock); }

  // --- What is worth saying ---------------------------------------------------------

  private get player(): CarEntry | null { return this.engine.playerCar; }
  private get circuit(): Fills { return { circuit: circuitFill(this.engine.track.def.id) }; }

  /** How much people care who a car is, 0 to 4. */
  private interest(c: CarEntry): number {
    return c === this.player ? 4 : c.position === 1 ? 3 : c.position <= 3 ? 2 : c.position <= 10 ? 1 : 0;
  }

  private worth(f: Fight): number {
    return Math.max(this.interest(f.front), this.interest(f.back)) * 2 + Math.min(3, f.laps * 0.6)
      + (f.gap < 0.5 ? 1 : 0) + (f.front.position === 1 ? 2 : 0);
  }

  private hear(e: RaceEvent): void {
    const { engine, watch } = this;
    const at = (i: number): CarEntry | undefined => engine.standings[i];
    const in_ = (c: CarEntry): boolean => watch.running(c);
    if (!watch.racing && engine.config.kind === 'qualifying' && this.qualifying.hear(e)) return;
    switch (e.kind) {
      case 'formation':
        void this.welcome();
        this.add(6, 25, () => (engine.formation ? [['formation']] : null));
        return;
      case 'lights':
        void this.welcome();
        this.add(4, 12, () => (engine.started ? null : [['lights']]));
        return;
      case 'go':
        this.calls.length = 0;
        this.add(10, 2, () => [['go']]);
        if (e.again) return;
        this.add(8, 12, () => {
          const [a, b] = engine.standings;
          if (!a || !b) return null;
          const pole = engine.cars[watch.grid[0]];
          return a === pole ? [['start.lead.keep', { who: whoFill(a), whom: whoFill(b) }]]
            : [['start.lead.new', { who: whoFill(a), whom: whoFill(pole) }]];
        }, { wait: 5.5 });
        return;
      case 'settled': this.settled(); return;

      case 'pass': {
        const hurt = e.on === this.player;
        const first = watch.since0 < 100;
        const w = 2 + Math.max(this.interest(e.by), this.interest(e.on)) + (e.fight ? 1 : 0) + (e.back ? 1 : 0)
          + (e.place === 1 ? 5 : e.place <= 3 ? 1 : 0) - (first ? 1 : 0);
        // Fourteenth taking thirteenth is not worth a word while there is anything else.
        if (w < 3 && (first || this.since('pass') < 40)) return;
        const corner = cornerFill(e.corner);
        const hot = w >= 6 || w >= 4 && this.heat > 0.6;
        this.add(w, e.place === 1 || hurt || e.by === this.player ? 9 : 6, () => {
          if (!in_(e.by) || !in_(e.on) || e.by.position !== e.place || e.on.position <= e.place) return null;
          this.mark('pass');
          const f: Fills = { who: whoFill(e.by), whom: whoFill(e.on), place: fill.place(e.place), ...(corner ? { corner } : {}) };
          if (e.place === 1) return [['pass.lead', f], ['pass.hot', f]];
          if (e.back) return [['pass.back', f], ['pass.hot', f], ['pass', f]];
          return hot ? (this.random() < 0.6 ? [['pass.hot.at', f], ['pass.hot', f], ['pass.at', f], ['pass', f]] : [['pass.hot', f], ['pass', f]])
            : this.random() < 0.5 ? [['pass.at', f], ['pass', f]] : [['pass', f], ['pass.at', f]];
        }, { about: [e.by, e.on], then: () => (e.place === 1 && this.random() < 0.6 ? 'why.lead' : w >= 6 && this.random() < 0.5 ? this.why(e.by, e.on, corner !== null) : null) });
        return;
      }

      case 'pit-in': {
        const next = at(1);
        const w = 1 + this.interest(e.car) + (e.lead ? 1 : 0) + (e.first ? 2 : 0);
        if (w < 3 && this.since('pit') < 45) return;
        this.add(w, 7, () => {
          if (!in_(e.car)) return null;
          this.mark('pit');
          const f = { who: whoFill(e.car), ...(next ? { whom: whoFill(next) } : {}) };
          const past = w >= 3 ? this.stories.underTry(e.car) : null;
          if (past) return [['under.try', { ...f, whom: whoFill(past) }], ['pit.in', f]];
          return e.lead && next && in_(next) ? [['pit.in.leader', f], ['pit.in', f]] : [['pit.in', f]];
        }, { about: [e.car], then: () => (e.first ? 'pit.first' : null) });
        return;
      }
      case 'pit-out': {
        const i = this.interest(e.car);
        if (i < 2 && !(e.slow && i > 0)) return;
        this.add(e.slow ? 5 : i, 8, () => {
          if (!in_(e.car) || e.car.inPitLane) return null;
          const f = {
            who: whoFill(e.car), place: fill.place(e.car.position), tyres: fill.tyre(getCompound(e.car.compound).name),
          };
          return e.slow ? [['pit.slow', f]] : [['pit.out', f]];
        }, { about: [e.car] });
        return;
      }
      case 'undercut':
        this.add(4 + Math.max(this.interest(e.by), this.interest(e.on)), 10, () => (
          in_(e.by) && in_(e.on) && e.by.position < e.on.position
            ? [['pit.undercut', { who: whoFill(e.by), whom: whoFill(e.on) }]] : null), { about: [e.by, e.on] });
        return;
      case 'overcut':
        this.add(4 + Math.max(this.interest(e.by), this.interest(e.on)), 10, () => (
          in_(e.by) && in_(e.on) && e.by.position < e.on.position
            ? [['overcut', { who: whoFill(e.by), whom: whoFill(e.on) }]] : null), { about: [e.by, e.on] });
        return;
      case 'fastest':
        if (e.car !== this.player && (this.since('fastest') < 110 || engine.lapsRemaining < 1 || engine.standings[0].lap < 4)) return;
        this.mark('fastest');
        this.add(e.car === this.player ? 6 : 4, 25, () => (in_(e.car) && engine.fastestLap()?.car === e.car
          ? [...(e.again ? [['fast.again', { who: whoFill(e.car) }] as const] : []), ['fastest', { who: whoFill(e.car) }]] : null), { about: [e.car] });
        return;

      case 'off': case 'spin': {
        const i = this.interest(e.car);
        if (i === 0 && this.since('off') < 60) return;
        this.crashes++;
        this.add(3 + i + (e.kind === 'spin' ? 1 : 0), 5, () => {
          if (!in_(e.car)) return null;
          this.mark('off');
          const who = { who: whoFill(e.car) };
          const corner = e.kind === 'off' ? cornerFill(e.corner) : null;
          return e.kind === 'spin' ? [['spin', who]] : [['off', { ...who, ...(corner ? { corner } : {}) }], ['off~', who]];
        }, { about: [e.car] });
        return;
      }
      case 'crash': {
        this.crashes++;
        this.mark('crash' + e.car.index);
        const corner = cornerFill(e.corner);
        const who = { who: whoFill(e.car) };
        this.add(9, 6, () => (corner && this.random() < 0.5 ? [['crash.at', { ...who, corner }], ['crash', who]] : [['crash', who], ['crash.at', { ...who, ...(corner ? { corner } : {}) }]]), { about: [e.car] });
        this.add(5, 20, () => [['crash.after']], { wait: 3 });
        return;
      }
      case 'contact': {
        this.crashes++;
        const i = Math.max(this.interest(e.a), this.interest(e.b));
        if (i === 0 && this.since('contact') < 90 || watch.since0 < 12) return;
        this.mark('contact');
        this.add(4 + i, 4, () => (in_(e.a) && in_(e.b) ? [['contact', { who: whoFill(e.a), whom: whoFill(e.b) }]] : null), { about: [e.a, e.b] });
        return;
      }
      case 'out':
        // After a crash it goes without saying for a while, and then it is news again.
        this.add(e.car === this.player ? 7 : 5, 30, () => [[e.car === this.player ? 'out.player' : 'out', { who: whoFill(e.car) }]],
          { wait: this.since('crash' + e.car.index) < 8 ? 9 : 0 });
        return;

      case 'flag':
        if (e.to === 'safety-car') this.add(9, 10, () => (engine.raceControl.neutralisation === 'safety-car' ? [['sc']] : null));
        else if (e.to === 'vsc') this.add(7, 10, () => (engine.raceControl.neutralisation === 'vsc' ? [['vsc']] : null));
        else if (e.to === 'red') this.add(12, 12, () => (engine.raceControl.sessionFlag === 'red' ? [['red']] : null));
        else if (e.to === 'grid') { const a = at(0); if (a) this.add(9, 4, () => (engine.started ? null : [['red.grid', { who: whoFill(a) }]])); }
        else if (e.to === 'in') this.add(8, 15, () => [['sc.in']]);
        else if (!engine.over && watch.since0 > 20 && this.since('restart') > 30) {
          this.mark('restart');
          this.add(9, 6, () => [['restart']]);
        }
        return;
      case 'penalty': {
        const drive = e.penalty.kind === 'drive-through' || e.penalty.kind === 'stop-go-10s';
        if (!drive && e.penalty.timeS <= 0) return;
        const i = this.interest(e.car);
        if (/JUMP START/.test(e.penalty.reason)) {
          this.mark('penalty');
          this.add(6 + i, 20, () => [['jump', { who: whoFill(e.car) }]], { about: [e.car], wait: 6 });
          return;
        }
        if (i === 0 && this.since('penalty') < 60) return;
        this.add(3 + i, 25, () => {
          if (!in_(e.car)) return null;
          this.mark('penalty');
          return [[drive ? 'penalty.drive' : 'penalty', { who: whoFill(e.car), n: fill.n(e.penalty.timeS), why: offenceFill(e.penalty.reason) }]];
        }, { about: [e.car] });
        return;
      }
      case 'rain': this.add(7, 45, () => [['rain.start', this.circuit]]); return;
      case 'drying': this.add(4, 30, () => (engine.weather.rainRate < 0.05 ? [['rain.drying']] : null)); return;

      case 'lap': this.lap(e.lap, e.left); return;
      case 'finish': this.finish(e.car, e.place); return;
      case 'clock':
        if (engine.config.kind === 'qualifying' && !engine.over) this.add(4, 12, () => (e.left > 0 ? [['q.late']] : this.qualifying.timeUp()));
        return;
      case 'over': this.over(); return;
    }
  }

  /** A quarter of a minute in: who came out of the start well, and who did not. */
  private settled(): void {
    const { engine, watch } = this;
    const [a, b, c] = engine.standings;
    if (a && b && c) this.add(5, 12, () => [['start.order', { who: whoFill(engine.standings[0]), whom: whoFill(engine.standings[1]), third: whoFill(engine.standings[2]) }]], { about: [a, b, c] });
    if (this.crashes === 0) this.add(3, 8, () => (this.crashes === 0 ? [['start.clean']] : null));
    const gained = (car: CarEntry): number => watch.grid.indexOf(car.index) + 1 - car.position;
    const me = this.player;
    const movers = engine.standings.filter((x) => watch.running(x)).sort((x, y) => Math.abs(gained(y)) - Math.abs(gained(x)));
    const say = me && Math.abs(gained(me)) >= 2 ? me : movers[0];
    if (!say || Math.abs(gained(say)) < 3 && say !== me) return;
    this.startGain = gained(say);
    this.add(say === me ? 6 : 4, 20, () => (watch.running(say) && Math.sign(gained(say)) === Math.sign(this.startGain)
      ? [[gained(say) > 0 ? 'start.up' : 'start.down', { who: whoFill(say), place: fill.place(say.position) }]] : null), { about: [say] });
  }

  private lap(lap: number, left: number): void {
    const { engine } = this;
    const total = lap + left - 1;
    const [a, b] = engine.standings;
    if (!a || !b) return;
    const f = (): Fills => ({ who: whoFill(engine.standings[0]), whom: whoFill(engine.standings[1]), ...this.circuit });
    if (left === 1) {
      const close = b.interval < 1.3 && !b.lapsDown;
      this.add(9, 20, () => [...(close ? [['laps.last.close', f()] as const] : []), ['laps.last', f()]], { about: close ? [a, b] : [a] });
      // And whoever else still has something to win on it.
      const f2 = this.watch.fights.filter((x) => x.front.position > 1 && this.interest(x.back) > 0).sort((x, y) => this.worth(y) - this.worth(x))[0];
      if (f2) {
        this.add(6, 40, () => (this.watch.running(f2.front) && this.watch.running(f2.back) && f2.back.position === f2.front.position + 1 && f2.back.interval < 1.6
          ? [['fight.last', { who: whoFill(f2.back), whom: whoFill(f2.front), gap: fill.dec(f2.back.interval) }]] : null), { about: [f2.front, f2.back], wait: 6 });
      }
    } else if ((left === 3 || left === 2) && total >= 6) {
      this.add(7, 20, () => {
        const [x, y] = engine.standings;
        if (!this.watch.running(x) || !this.watch.running(y) || y.lapsDown || y.inPitLane) return null;
        const f3 = { ...f(), gap: fill.dec(y.interval), laps: fill.n(left) };
        return y.interval < 2.2 ? [['laps.few', f3]] : left === 3 ? [['laps.few.clear', f3]] : null;
      }, { about: [a, b] });
    } else if (left === 5 && total >= 9) this.add(7, 20, () => [['laps.five', f()]], { about: [a] });
    else if (left === 10 && total >= 18) this.add(6, 25, () => [['laps.ten']]);
    else if (lap === Math.floor(total / 2) + 1 && total >= 6) this.add(6, 25, () => [['half', f()]], { about: [a, b] });
  }

  /** A penalty that has not been served is added at the end, so the place is not the place yet. */
  private settledPlace(c: CarEntry): boolean {
    return this.engine.standings.every((o) => o.position > c.position + 1 || o.penaltySeconds <= 0);
  }

  private finish(car: CarEntry, place: number): void {
    const { engine } = this;
    const who = { who: whoFill(car), place: fill.place(place), ...this.circuit };
    if (place === 1) {
      const second = engine.standings[1];
      const close = second && !second.lapsDown && second.interval < 1 ? second.interval : 0;
      // The one who was first across the line had a penalty, and it has just been added.
      if (this.waiting) {
        this.waiting = null;
        this.add(9, 25, () => [[car === this.player ? 'win.player' : 'win.after', who]], { about: [car] });
        return;
      }
      this.calls.length = 0;
      if (car.penaltySeconds > 0) {
        this.waiting = car;
        this.add(4, 60, () => {
          if (this.waiting !== car || engine.standings[0] !== car || !this.settledPlace(car)) return null;
          this.waiting = null;
          return [['win.still', who]];
        }, { wait: 14 });
      }
      this.add(BIG, 20, () => (car.penaltySeconds > 0 ? [['win.wait', who]]
        : car === this.player ? [['win.player', who]]
          : close ? [['win.close', { ...who, gap: fill.dec(close) }], ['win', who]] : [['win', who]]), { about: [car] });
      if (this.waiting) return;
      const team = { team: teamFill(car.team.shortName) };
      this.add(4, 30, () => {
        const next = engine.standings[1];
        if (!this.settledPlace(car)) return null;
        return next?.finished && next.team.id === car.team.id && this.settledPlace(next) ? [['one.two.win', team]] : [['win.team', team]];
      });
      return;
    }
    if (place === 3) {
      this.add(6, 40, () => (this.settledPlace(engine.standings[1]) && this.settledPlace(engine.standings[2]) ? this.others() : null));
    }
    if (car !== this.player) return;
    this.add(9, 40, () => (!this.settledPlace(car) ? null
      : place <= 3 ? [['player.podium', who]] : place <= 10 ? [['player.scored', who]] : [['player.finish', who]]), { about: [car] });
  }

  /** The driver the player talked about, when they are in this race. */
  private get toldOf(): CarEntry | undefined { return this.told?.about ? this.engine.cars.find((c) => c.driver.id === this.told!.about) : undefined; }

  /** The race has answered what the player said. Once every place is final. */
  private answered(): void {
    const { told, player: me, engine } = this;
    if (!told || !me) return;
    const place = (c: CarEntry): number => (c.retired || c.disqualified ? 0 : engine.standings.indexOf(c) + 1);
    const other = this.toldOf;
    const key = flagKey(told, { place: place(me), ...(other ? { other: place(other) } : {}) });
    if (key) this.add(4, 60, () => [[key, { who: whoFill(me), ...(other ? { whom: whoFill(other) } : {}) }]], { about: [me] });
  }

  /** Second and third, unless one of them is the player, who gets a sentence of their own. */
  private others(): readonly Try[] | null {
    const [, b, c] = this.engine.standings;
    if (this.podium || !b || !c || b === this.player || c === this.player) return null;
    this.podium = true;
    return [['podium', { who: whoFill(b), whom: whoFill(c) }]];
  }

  private over(): void {
    const { engine, watch } = this;
    if (watch.racing) {
      // Every penalty has been added by now, so what was left open can be closed.
      const first = this.waiting;
      const winner = engine.standings[0];
      this.waiting = null;
      if (first && winner) {
        const who = { who: whoFill(winner), ...this.circuit };
        this.add(9, 60, () => [[winner === first ? 'win.still' : winner === this.player ? 'win.player' : 'win.after', who]], { about: [winner] });
      }
      this.add(6, 60, () => this.others());
      this.answered();
      this.add(3, 60, () => [['goodbye', this.circuit]], { wait: 2 });
      return;
    }
    if (engine.config.kind === 'qualifying') this.qualifying.over();
  }

  /** Why a pass worked, from things that can be read off the two cars. */
  private why(by: CarEntry, on: CarEntry, corner: boolean): string {
    const older = (c: CarEntry): number => 1 - Math.min(c.physics.frontTires.wear, c.physics.rearTires.wear);
    if (older(on) > older(by) + 0.15) return 'why.tyres';
    return !corner && by.physics.drsOpen ? 'why.straight' : corner ? 'why.brakes' : 'why.straight';
  }

  // --- When nothing has happened -----------------------------------------------------------

  private fillSilence(): void {
    const { engine, watch } = this;
    if (engine.over) return;
    if (!watch.racing) { this.quietQualifying(); return; }
    if (watch.since0 < 25) return;
    const [topics, topic] = this.asking();
    const [a, b, c] = engine.standings;
    if (!a || !b || !c) return;
    const lap = a.lap;
    const total = engine.config.laps || engine.track.def.raceLaps;
    const rc = engine.raceControl;

    if (rc.neutralisation === 'safety-car') {
      topic('sc.talk', 32, 5, () => ({ lines: () => [['sc.talk', { who: whoFill(a) }]] }));
    } else if (rc.neutralisation === 'none') {
      const fights = watch.fights.filter((f) => this.since('fight' + f.back.index + '/' + f.front.index) > 75)
        .sort((x, y) => this.worth(y) - this.worth(x));
      const f = fights[0];
      if (f) {
        topic('fight', 25, 1.5 + this.worth(f) / 3, () => {
          const pair = 'fight' + f.back.index + '/' + f.front.index;
          const again = this.since(pair) < 400;
          this.mark(pair);
          const why = this.stories.facts(f);
          return {
            lines: () => this.fightLines(f, why, again), about: [f.front, f.back],
            then: (key) => this.stories.then(key, f),
          };
        });
      }
      // Somebody who is catching somebody.
      const hunter = engine.standings.find((x) => x.position > 1 && watch.running(x) && !x.inPitLane
        && x.interval > 1.1 && x.interval < 4 && (watch.closing[x.index] ?? 0) < -0.12 && this.interest(x) > 0 && this.since('hunt' + x.index) > 200);
      const hunted = hunter ? engine.standings[hunter.position - 2] : undefined;
      if (hunter && hunted && this.since('fight' + hunter.index + '/' + hunted.index) > 60 && watch.running(hunted) && !hunted.inPitLane) {
        topic('hunt', 60, 2 + this.interest(hunter) / 2, () => {
          this.mark('hunt' + hunter.index);
          this.mark('fight' + hunter.index + '/' + hunted.index);
          return {
            lines: () => [[hunted.position === 1 ? 'leader.close' : 'battle', {
              who: whoFill(hunted.position === 1 ? hunted : hunter), whom: whoFill(hunted.position === 1 ? hunter : hunted),
              gap: fill.dec(hunter.interval), place: fill.place(hunted.position),
            }]],
            about: [hunter, hunted],
          };
        });
      }
      this.stories.topics(topic);
      // Nobody leads a race that has been won.
      if (!a.finished && !a.inPitLane && !b.inPitLane && watch.running(b) && b.interval > 1.4 && lap > 2) {
        topic('leader', 150, 2, () => ({
          lines: () => {
            const f2 = { who: whoFill(a), whom: whoFill(b), gap: fill.dec(b.interval) };
            return b.interval > 5 && (watch.closing[b.index] ?? 0) >= 0 && this.random() < 0.6 ? [['leader.away', f2], ['leader', f2]] : [['leader', f2]];
          },
          about: [a, b],
        }));
      }
      if (lap > 1 && !a.finished) topic('top', 260, 1.4, () => ({ lines: () => [['top.three', { who: whoFill(a), whom: whoFill(b), third: whoFill(c) }]], about: [a, b, c] }));
      if (lap > 4 && a.team.id === b.team.id) topic('one.two', 1e6, 2, () => ({ lines: () => [['one.two', { team: teamFill(a.team.shortName) }]] }));
      const stayer = engine.standings.slice(0, 6).find((x) => x.pitStops === 0 && !x.pitRequested && watch.running(x));
      if (stayer && lap > total * 0.4 && lap < total - 3 && engine.standings.slice(0, 10).filter((x) => x.pitStops > 0).length >= 6) {
        topic('stay', 1e6, 2.5, () => ({ lines: () => [['pit.stay', { who: whoFill(stayer) }]], about: [stayer] }));
      }
    }
    const me = this.player;
    if (me && watch.running(me) && !me.inPitLane && lap > 1 && me.position > 1) {
      const gain = watch.grid.indexOf(me.index) + 1 - me.position;
      const ago = this.clock - (this.mentioned[me.index] ?? 0);
      topic('player', 100, 1 + Math.min(2.5, ago / 80), () => ({
        lines: () => {
          const f = { who: whoFill(me), place: fill.place(me.position), n: fill.n(gain) };
          if (gain >= 3 && this.since('player.up') > 500) {
            this.mark('player.up');
            return [...(watch.grid.indexOf(me.index) >= 11 ? [['player.up.far', f] as const] : []), ['player.up', f], ['player.where', f]];
          }
          return [['player.where', f]];
        },
        about: [me],
      }));
    }
    // What was said to the press waits for a lap with nothing in it.
    const { told } = this;
    if (told && me && watch.running(me) && !me.inPitLane && rc.neutralisation === 'none' && lap > 1 && engine.lapsRemaining > 1) {
      topic('told', 1e6, 3.2, () => {
        const other = this.toldOf;
        const f = { who: whoFill(me), ...(other && watch.running(other) ? { whom: whoFill(other) } : {}) };
        return { lines: () => quietKeys(told).map((k) => [k, f] as const), about: [me] };
      });
    }
    const sky = engine.weather;
    const rain = sky.forecast.reading;
    if (rain?.worsening && rain.confidence > 0.55 && rain.etaS > 60 && rain.etaS < 900 && sky.wetness < 0.15) {
      topic('rain.coming', 1e6, 3.5, () => ({ lines: () => [['rain.coming', { n: fill.n(Math.max(2, Math.round(rain.etaS / 60))) }]] }));
    }
    // Behind the safety car there is all the time in the world.
    if (rc.neutralisation !== 'vsc' && !a.finished) {
      topic('booth', 1e6, lap === 1 ? 1.5 : 2.6, () => ({ lines: () => [['booth']] }));
      if (lap > 1) topic('circuit', 1e6, 2.2, () => ({ lines: () => [['at.' + engine.track.def.id]] }));
      if (lap > 1) topic('sky', 1e6, 1.8, () => ({ lines: () => (sky.wetness > 0.3 ? [['weather.wet']] : sky.rainRate < 0.02 && !sky.hasRained ? [['weather.dry']] : null) }));
      const spread = engine.standings.slice(1, 10).filter((x) => x.interval > 1.5).length >= 7;
      if (lap > 2 && spread && rc.neutralisation === 'none') topic('spread', 1e6, 1.5, () => ({ lines: () => [['talk.spread']] }));
      const slow = rc.neutralisation === 'safety-car';
      if (slow ? lap > 1 : lap > 2 && engine.lapsRemaining > 2) topic('talk', slow ? 28 : 75, 1.6, () => ({ lines: () => [['talk']] }));
    }
    this.sayBest(topics);
  }

  /** A list of what there is to say, and what puts something on it. */
  private asking(): [[score: number, name: string, call: () => Said1 | null][], Topic] {
    const topics: [score: number, name: string, call: () => Said1 | null][] = [];
    return [topics, (name, every, score, call) => {
      const since = Math.min(this.since(name), every * 3);
      if (since >= every && score > 0) topics.push([score * (0.6 + 0.4 * since / every) + this.random() * 0.5, name, call]);
    }];
  }

  private sayBest(topics: [score: number, name: string, call: () => Said1 | null][]): void {
    topics.sort((x, y) => y[0] - x[0]);
    for (const [, name, call] of topics) {
      const c2 = call();
      const told = !!c2 && this.tell({ weight: 1, until: 0, ...c2 });
      this.mark(name);
      if (told) return;
    }
  }

  private fightLines(f: Fight, facts: readonly Try[], again: boolean): readonly Try[] | null {
    if (!this.watch.running(f.front) || !this.watch.running(f.back) || f.back.position !== f.front.position + 1) return null;
    const fills = {
      who: whoFill(f.back), whom: whoFill(f.front), gap: fill.dec(f.back.interval), place: fill.place(f.front.position), laps: fill.n(f.laps),
    };
    const { fights } = this.watch;
    const long = f.laps >= 3;
    // Three or more nose to tail behind the same car.
    let head = f.front;
    for (let g; (g = fights.find((x) => x.back === head));) head = g.front;
    let queue = 0;
    for (let g, c = head; (g = fights.find((x) => x.front === c)); c = g.back) queue++;
    // On the first lap they are all in one. It is worth saying once.
    const train = queue >= 3 && this.since('train') > 200;
    if (train) this.mark('train');
    const close = f.back.interval < 0.7;
    // The people everybody is watching, or the end of the race.
    const hot = f.back.interval < 0.55 && (this.heat > 0.6 || Math.max(this.interest(f.front), this.interest(f.back)) >= 3);
    return [
      ...(train ? [['battle.train', { whom: whoFill(head) }] as const] : []),
      // The second time there is a reason, and not only the two names again.
      ...(again || !close || this.random() < 0.4 ? facts : []),
      ...(hot && this.random() < 0.7 ? [['fight.hot', fills] as const] : []),
      ...facts,
      ...(again && !close && this.random() < 0.5 ? [['fight.still', fills] as const] : []),
      ...(long && this.random() < 0.6 ? [['battle.long', fills] as const] : []),
      ...(close ? [['battle.close', fills] as const] : []),
      ...(!close && (this.watch.closing[f.back.index] ?? 0) < 0
        ? [[f.back.physics.spec.rules === 'junior' && this.random() < 0.12 ? 'battle.drs' : 'battle', fills] as const] : []),
      ['battle.close', fills], ...(long ? [['battle.long', fills] as const] : []),
    ];
  }

  private quietQualifying(): void {
    const { engine } = this;
    if (engine.config.kind !== 'qualifying') return;
    if (!this.greeted) { void this.welcome(); return; }
    const [topics, topic] = this.asking();
    this.qualifying.topics((name, every, score, lines, about) => { topic(name, every, score, () => ({ lines, ...(about ? { about } : {}) })); });
    if (engine.time > 60) {
      topic('talk', 130, 1.6, () => ({ lines: () => [['talk']] }));
      topic('circuit', 1e6, 2, () => ({ lines: () => [['at.' + engine.track.def.id]] }));
      if (engine.weather.wetness > 0.3) topic('sky', 1e6, 2, () => ({ lines: () => [['weather.wet']] }));
    }
    this.sayBest(topics);
  }
}
