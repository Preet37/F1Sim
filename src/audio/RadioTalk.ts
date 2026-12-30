import type { LapEnd, Split } from '../commentary/LapWatch';
import type { RaceEvent, RaceWatch } from '../commentary/RaceWatch';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import { getCompound } from '../data/tires';
import { tyreHeat } from '../race/WheelData';
import { whoFill } from './people';
import { fill, type Fills } from './phrases';
import { playerFills, radio, radioOnce, radioReady, type AlertTone, type RadioTurn } from './radioLines';
import { cornerFill } from './said';
import { RADIO } from './script/radio';

/**
 * Everything the engineer and the driver say to each other that is not news from the
 * race engine: the grid, a chase, a lock-up, a quiet lap, and
 * the answer when the driver asks.
 *
 * `RaceEngineer` reports what changed. This is the rest of the conversation, and it is
 * the part that makes the two of them people. It says little: one thing at a time, never
 * within `SPACE_S` of the last, and small talk only after a long quiet.
 *
 * It reads the race and never touches it.
 */

/** Where the lines go: the radio card, which also has the voice. */
export interface RadioOutlet {
  readonly radioQuiet: boolean;
  sayRadio(player: CarEntry, turns: RadioTurn[], tone?: AlertTone, now?: boolean): void;
}

interface Want {
  /** Not before this, and not while the commentators are talking. */
  polite?: number;
  /** Chosen when it is said, if it depends on how things are by then. */
  key: string | (() => string);
  /** Read when it is said. Null when it is no longer true. */
  fills: () => Fills | null;
  weight: number;
  until: number;
  tone: AlertTone;
  once: boolean;
}

const SPACE_S = 7;
/** How long nobody has said anything before somebody makes conversation. */
const LONELY_S = 62;
const ATTACK_S = 1;

export class RadioTalk {
  private clock = 0;
  private quietFor = 0;
  private readonly wants: Want[] = [];
  private readonly last = new Map<string, number>();
  /** How long a thing has been true for. */
  private readonly held = new Map<string, number>();
  private lap = 0;
  private strikes = 0;
  private boxed = false;
  /** Seconds since coming out of the pits after a stop, until the place has been said. */
  private rejoining = -1;
  private approached = false;
  /** The lap out of the pits that he has already talked about. */
  private outLap = -1;

  constructor(
    private readonly engine: RaceEngine, private readonly watch: RaceWatch, private readonly out: RadioOutlet,
    /** What the commentators are doing, or null when there are none. */
    private readonly booth: () => 'talking' | 'quiet' | null = () => null,
  ) {
    this.lap = engine.playerCar?.lap ?? 0;
    this.strikes = engine.playerCar?.trackLimitStrikes ?? 0;
  }

  update(events: readonly RaceEvent[], dt: number): void {
    const me = this.engine.playerCar;
    if (!me) return;
    this.clock += dt;
    this.quietFor = this.out.radioQuiet ? this.quietFor + dt : 0;
    for (const e of events) this.hear(e, me);
    // Over the line for the last time in qualifying there is still something to hear.
    const done = me.finished && this.engine.config.kind !== 'qualifying';
    if (me.retired || done || me.disqualified) { this.wants.length = 0; return; }
    if (this.engine.config.kind === 'race' && this.engine.started) this.sense(me, dt);
    if (this.engine.config.kind === 'qualifying') this.goingOut(me);
    this.speak(me);
  }

  /** The driver presses the button and asks. */
  ask(): void {
    const me = this.engine.playerCar;
    if (!me || me.retired || me.finished || this.engine.over) return;
    this.out.sayRadio(me, [...radio('ask'), ...this.answer(me)], 'info', true);
    this.quietFor = 0;
  }

  /** Where they are, who is near, and how the tyres are. Three facts and no more. */
  private answer(me: CarEntry): RadioTurn[] {
    const { engine } = this;
    const race = engine.config.kind === 'race';
    if (me.inPitLane) return radio('say.busy');
    const pos = { pos: fill.pos(me.position) };
    if (!race) return radio('say.place.quali', pos);
    const laps = (engine.config.laps || engine.track.def.raceLaps) - me.lap;
    const parts = [radio(laps > 1 ? 'say.place' : laps === 1 ? 'say.place.one' : 'say.place.last', { ...pos, laps: fill.n(laps) })];
    const ahead = engine.standings[me.position - 2];
    const behind = engine.standings[me.position];
    if (!ahead) parts.push(radio('say.leading'));
    else if (me.interval > 0) parts.push(radio('say.ahead', { who: whoFill(ahead), gap: fill.dec(me.interval) }));
    if (behind && !behind.retired && behind.interval > 0 && behind.interval < 12) {
      parts.push(radio('say.behind', { who: whoFill(behind), gap: fill.dec(behind.interval) }));
    } else if (ahead) parts.push(radio('say.alone'));
    parts.push(this.tyres(me, laps));
    return joined(parts.flat());
  }

  private tyres(me: CarEntry, laps: number): RadioTurn[] {
    const worst = Math.min(me.physics.frontTires.wear, me.physics.rearTires.wear);
    const each = me.wearPerLapEstimate();
    const left = each > 0 ? Math.floor(worst / each) : 99;
    if (worst > 0.93) return radio('say.tyres.new');
    if (left > laps) return radio('say.tyres.home');
    return left <= 1 ? radio('say.tyres.gone') : radio('say.tyres.laps', { laps: fill.n(left) });
  }

  // --- Things that happened ------------------------------------------------------

  private hear(e: RaceEvent, me: CarEntry): void {
    const { engine } = this;
    const pos = (): Fills => ({ ...playerFills(), pos: fill.pos(me.position) });
    switch (e.kind) {
      case 'lights': {
        const key = engine.weather.wetness > 0.3 ? 'grid.wet' : me.position === 1 ? 'grid.pole'
          : me.position >= engine.cars.length ? 'grid.last' : 'grid';
        this.want(key, 9, 4, pos);
        return;
      }
      case 'settled': {
        const gain = this.watch.grid.indexOf(me.index) + 1 - me.position;
        this.want(gain > 0 ? 'start.good' : gain < 0 ? 'start.bad' : 'start.same', 7, 15, pos);
        return;
      }
      case 'spin': if (e.car === me) this.want('spin', 9, 4, () => ({})); return;
      case 'contact':
        // Only while the car really is all right: a broken one gets its own message.
        if ((e.a === me || e.b === me) && this.ago('contact') > 60) {
          this.want('contact', 8, 5, () => (me.damage.worst().health > 0.9 ? {} : null));
        }
        return;
      case 'fastest': if (e.car === me) this.want('fastest.you', 7, 10, playerFills); return;
      case 'rain': this.want('rain.first', 7, 15, () => ({})); return;
      case 'undercut': if (e.by === me) this.want('undercut.won', 8, 12, () => ({ who: whoFill(e.on) })); return;
      case 'lap-on': if (e.car === me && this.lastTry(me)) this.live('lap.final', 7, 5, playerFills(), 'warn'); return;
      case 'split': if (e.car === me) this.sector(e.sector, e.split); return;
      case 'lap-end': if (e.car === me) this.lapDone(me, e.end); return;
      case 'lap-lost': if (e.car === me && e.why === 'deleted' && !this.lastTry(me)) this.live('lap.gone', 7, 12, {}, 'warn'); return;
      case 'bumped':
        if (e.car === me && engine.config.durationS - engine.time < 240 && !this.lastTry(me) && !this.watch.laps.flying(me)) this.live('lap.pushed', 8, 12, pos(), 'warn');
        return;
      case 'pit-out': if (e.car === me) this.rejoining = 0; return;
      case 'flag': if (e.to === 'green') this.last.set('tyres.cold', this.clock); return;
      default:
    }
  }

  // --- A lap against the clock ------------------------------------------------------

  /** Something that is only said once somebody has recorded it. The words are in `script/live.ts`. */
  private live(key: string, weight: number, seconds: number, fills: Fills | (() => Fills), tone: AlertTone = 'info', so: () => boolean = () => true): boolean {
    // Worked out again when it is said, because a gap does not wait for somebody to stop talking.
    const now = typeof fills === 'function' ? fills : () => fills;
    if (!radioReady(key, now())) return false;
    this.want(key, weight, seconds, () => (so() ? now() : null), tone);
    return true;
  }

  /**
   * The same about a lap in qualifying, with the commentators first. What they shout is for
   * the line itself, and he is the one who says the rest of it afterwards.
   */
  private after(...a: Parameters<RadioTalk['live']>): void {
    if (this.live(...a)) this.wants[this.wants.length - 1].polite = this.clock + (this.booth() ? 1 : 0);
  }

  /** There is no time for another lap after the next one. */
  private lastTry(me: CarEntry): boolean {
    const { engine } = this;
    return engine.time + (me.bestLapTime || engine.track.referenceLapTime) > engine.config.durationS;
  }

  /** What this one is for, somewhere on the way round to the start of it. */
  private goingOut(me: CarEntry): void {
    const { engine } = this;
    const { cut } = this.watch.laps;
    if (!me.onOutLap || me.inPitLane || me.lap === this.outLap || me.physics.speedMs < 20) return;
    if (me.s < engine.track.length * 0.25 || me.s > engine.track.length * 0.7) return;
    this.outLap = me.lap;
    const top = engine.standings[0];
    const safe = engine.standings[cut - 1];
    const f = { ...playerFills(), pos: fill.pos(me.position), who: whoFill(top) };
    if (cut && me.bestLapTime > 0 && me.position > cut && safe?.bestLapTime > 0) {
      this.live('lap.out.cut', 6, 10, { ...f, gap: fill.dec(me.bestLapTime - safe.bestLapTime) }, 'warn');
    } else if (me.bestLapTime > 0 && top === me) this.live('lap.out.pole', 6, 10, f);
    else if (me.bestLapTime > 0 && me.bestLapTime - top.bestLapTime < 1.5) this.live('lap.out.target', 6, 10, { ...f, gap: fill.dec(me.bestLapTime - top.bestLapTime) });
    else this.live('lap.out', 6, 10, f);
  }

  /** At the line of a sector. Nobody wants to be told in the last one that it is not going well. */
  private sector(sector: 1 | 2, { delta, to }: Split): void {
    const me = this.engine.playerCar;
    if (delta === null || !to || to === me) return;
    const f = { ...playerFills(), who: whoFill(to), gap: fill.dec(Math.abs(delta)) };
    const level = Math.abs(delta) < 0.05;
    const still = (): boolean => me!.currentSectorIndex === sector && !me!.currentLapInvalidated;
    if (sector === 1) {
      if (delta < 0.6) this.after(level ? 'lap.one.level' : delta < 0 ? 'lap.one.up' : 'lap.one.down', 6, 11, f, delta < 0 ? 'go' : 'info', still);
    } else if (delta < 0.2) this.after(level || delta > 0 ? 'lap.two.close' : 'lap.two.up', 7, 10, f, 'go', still);
  }

  private lapDone(me: CarEntry, e: LapEnd): void {
    const { laps } = this.watch;
    // The flag has words of its own for a lap that changes nothing.
    if (this.engine.over || laps.settled && !(e.improved && me.position === 1)) return;
    const pos = me.position;
    // Read off the board when he says it: the others come round a few seconds later.
    const f = (): Fills => {
      const { standings } = this.engine;
      const o = standings[pos === 1 ? 1 : 0];
      return { ...playerFills(), pos: fill.pos(pos), ...(o?.bestLapTime > 0 && o !== me ? { who: whoFill(o), gap: fill.dec(Math.abs(me.bestLapTime - o.bestLapTime)) } : {}) };
    };
    const same = (): boolean => me.position === pos;
    // Nobody is told to go again when there is no again.
    const last = this.engine.clockOut || me.finished;
    if (last && (!e.improved || pos !== 1 && !e.through)) {
      if (e.improved && e.gap !== null) this.after('lap.up.last', 7, 14, f, 'go', same);
      return;
    }
    if (!e.improved) { this.after(pos === 1 ? 'lap.none.top' : 'lap.none', 7, 14, f, 'info', same); return; }
    if (pos === 1) { this.after(laps.settled && !laps.cut ? 'lap.pole.sure' : 'lap.best', 9, 17, f, 'go', same); return; }
    if (e.through && this.engine.config.durationS - this.engine.time < 260) this.after('lap.through', 7, 14, f, 'go', same);
    else this.after(e.gap !== null && e.gap < 0.15 && pos <= 4 ? 'lap.near' : 'lap.up', 7, 14, f, 'go', same);
  }

  // --- Things that are simply so ----------------------------------------------------

  private sense(me: CarEntry, dt: number): void {
    const { engine, watch } = this;
    const { physics } = me;
    // Out of the pits, where they are comes before who is next.
    const racing = engine.raceControl.neutralisation === 'none' && !me.inPitLane && watch.since0 > 30 && this.rejoining < 0;
    const hold = (what: string, so: boolean): number => {
      const t = so ? (this.held.get(what) ?? 0) + dt : 0;
      this.held.set(what, t);
      return t;
    };
    const ahead = me.position > 1 ? engine.standings[me.position - 2] : undefined;
    const behind = engine.standings[me.position];
    const near = (c: CarEntry | undefined): c is CarEntry => !!c && watch.running(c) && !c.inPitLane;

    // A chase. The name is said again only if it is somebody else.
    if (hold('attack', racing && near(ahead) && me.interval < ATTACK_S) > 4 && ahead && this.ago('fight') > 55) {
      const older = Math.min(ahead.physics.frontTires.wear, ahead.physics.rearTires.wear)
        < Math.min(physics.frontTires.wear, physics.rearTires.wear) - 0.12;
      this.want(older && this.ago('attack.tyres') > 200 ? 'attack.tyres' : this.ago('drs') > 200 && me.drsEligible ? 'drs'
        // Said as soon as somebody has written and recorded it: see `RADIO`.
        : physics.overrideReady && RADIO.has('override') && this.ago('override') > 200 ? 'override' : 'attack', 5, 5,
        () => (me.interval < ATTACK_S * 1.3 && near(ahead) ? { ...playerFills(), who: whoFill(ahead), gap: fill.dec(me.interval) } : null), 'warn');
      this.last.set('fight', this.clock);
    }
    if (hold('defend', racing && near(behind) && behind.interval < ATTACK_S && behind.interval > 0) > 4 && behind && this.ago('fight') > 55) {
      this.want('defend', 5, 5, () => (behind.interval < ATTACK_S * 1.3 && near(behind) ? { who: whoFill(behind), gap: fill.dec(behind.interval) } : null), 'warn');
      this.last.set('fight', this.clock);
    }

    // The car.
    const charge = physics.ersChargePercent;
    if (hold('full', racing && charge > 0.95) > 5 && this.ago('battery') > 320) this.want('battery.full', 3, 6, playerFills, 'info', 'battery');
    if (hold('empty', racing && charge < 0.07) > 2 && this.ago('battery') > 320 && engine.lapsRemaining > 1) this.want('battery.low', 4, 6, () => ({}), 'info', 'battery');
    const heat = [tyreHeat(physics.frontTires), tyreHeat(physics.rearTires)];
    if (hold('hot', racing && heat.includes('hot')) > 9 && this.ago('heat') > 160) {
      this.want(heat[1] === 'hot' && this.ago('tyres.blister') > 1e4 ? 'tyres.blister' : 'tyres.hot', 5, 8, () => ({}), 'warn', 'heat');
    }
    if (hold('cold', racing && engine.lapsRemaining > 1 && heat.includes('cold') && physics.speedMs > 30) > 7 && this.ago('heat') > 160) {
      this.want('tyres.cold', 4, 8, () => ({}), 'info', 'heat');
    }
    if (hold('locked', physics.wheelsLocked && physics.speedMs > 22 && !me.inPitLane) > 0.3 && this.ago('lockup') > 100) {
      const flat = Math.max(physics.frontTires.flatSpotDepth, physics.rearTires.flatSpotDepth);
      if (flat < 0.18) this.want('lockup', 6, 5, () => ({}));
    }

    // Somebody else's trouble, and somebody a lap down.
    const { track } = engine;
    const yellow = racing && engine.raceControl.yellowLevelAt((me.s + 500) % track.length) > 0;
    if (hold('yellow', yellow) > 0.3 && this.ago('yellow') > 45) {
      const corner = cornerFill(watch.corner((me.s + 500) % track.length));
      if (corner) this.want('yellow', 8, 4, () => ({ corner }), 'urgent');
    }
    const front = me.perception.ahead;
    const slow = front ? engine.cars[front.index] : undefined;
    if (hold('traffic', racing && !!slow && watch.running(slow) && front!.gapS < 1 && slow.lapsDown > me.lapsDown) > 3 && this.ago('blue.them') > 120) {
      this.want('blue.them', 5, 4, () => ({}));
    }

    if (me.trackLimitStrikes > this.strikes) {
      const n = me.trackLimitStrikes;
      this.want(n === 1 ? 'limits.one' : n === 2 ? 'limits.two' : n === 3 ? 'limits.last' : '', 7, 12, playerFills, n >= 3 ? 'urgent' : 'warn');
    }
    this.strikes = me.trackLimitStrikes;

    if (racing) this.long(me, ahead, behind);
    this.pits(me);
    this.rejoin(me, dt);
    if (me.lap !== this.lap) { this.lap = me.lap; this.newLap(me); }
  }

  /**
   * What takes some laps: how old whose tyres are, how it is going, and what is there to be
   * won at the end. One of these at a time, and then nothing like it for a while.
   */
  private long(me: CarEntry, ahead: CarEntry | undefined, behind: CarEntry | undefined): void {
    const { engine, watch } = this;
    if (this.ago('long') < 55 || this.quietFor < SPACE_S || me.pitRequested || me.lap < 3
      || engine.raceControl.neutralisation !== 'none') return;
    const left = (engine.config.laps || engine.track.def.raceLaps) - me.lap + 1;
    const near = (c: CarEntry | undefined, gap: number, most: number): c is CarEntry => !!c && watch.running(c) && !c.inPitLane
      && gap > 0.15 && gap < most && c.lapsDown === me.lapsDown;
    const fore = near(ahead, me.interval, 3) ? ahead : null;
    const back = near(behind, behind?.interval ?? 0, 3) ? behind : null;
    const age = (c: CarEntry): number => c.physics.rearTires.lapsOnSet;
    const f = (c: CarEntry, gap: number): Fills => ({
      ...playerFills(), who: whoFill(c), gap: fill.dec(gap), laps: fill.n(left), tyres: fill.tyre(getCompound(c.compound).name), n: fill.n(Math.abs(age(me) - age(c))),
    });
    const say = (key: string, every: number, so: boolean, fills: () => Fills, weight = 4, tone: AlertTone = 'info', still: () => boolean = () => true): boolean => {
      if (!so || this.ago(key) < every || !this.live(key, weight, 6, fills, tone, still)) return false;
      this.last.set('long', this.clock);
      return true;
    };
    const with_ = (c: CarEntry | null, front: boolean) => (): boolean => !!c && watch.running(c) && c.position === me.position + (front ? -1 : 1);
    const dry = engine.weather.wetness < 0.1;
    const late = left <= 6 && left >= 2;
    const gain = watch.grid.indexOf(me.index) + 1 - me.position;
    // What there is to win or to lose, once there are few laps left to do it in.
    if (say('lead.press', 150, left <= 4 && late && me.position === 1 && !!back, () => f(back!, behind!.interval), 5, 'warn', with_(back, false))
      || say('push.podium', 150, late && me.position === 4 && !!fore, () => f(fore!, me.interval), 5, 'go', with_(fore, true))
      || say('push.points', 150, late && me.position === 11 && !!fore && !engine.config.sprint, () => f(fore!, me.interval), 5, 'go', with_(fore, true))
      || say('hold.podium', 1e4, late && me.position <= 3 && me.position > 1 && !!back && !(fore && me.interval < behind!.interval), () => f(back!, behind!.interval), 5, 'warn', with_(back, false))
      || say('push.late', 380, late && !!fore, () => f(fore!, me.interval), 5, 'go', with_(fore, true))) return;
    if (say('tyres.theirs', 400, dry && !!fore && age(fore) - age(me) >= 3, () => f(fore!, me.interval), 4, 'go', with_(fore, true))
      || say('tyres.newer', 400, dry && !!back && age(me) - age(back) >= 3, () => f(back!, behind!.interval), 4, 'warn', with_(back, false))) return;
    if (say('lead.gap', 260, me.position === 1 && !!behind && watch.running(behind) && !behind.inPitLane && behind.interval > 1.5 && behind.interval < 40, () => f(behind!, behind!.interval))) return;
    if (say('places.up', 1e5, gain >= 4 && watch.since0 > 150, () => ({ ...playerFills(), n: fill.n(gain) }), 4, 'go')) return;
    const away = me.targetPitLap - me.lap;
    say('plan.option', 1e5, dry && me.targetPitLap > 0 && away >= 3 && away <= 5 && me.lap > 5 && Math.min(me.physics.frontTires.wear, me.physics.rearTires.wear) > 0.5,
      () => ({ lap: fill.n(me.targetPitLap) }));
  }

  private pits(me: CarEntry): void {
    const { engine } = this;
    if (me.inPitBox && !this.boxed) this.want('box.in', 9, 2, () => ({}), 'urgent');
    this.boxed = me.inPitBox;
    if (!me.pitRequested || me.inPitLane) { this.approached = false; return; }
    const to = (engine.track.def.pitLane.entryS - me.s + engine.track.length) % engine.track.length;
    if (to > 700 || to < 250 || this.approached) return;
    this.approached = true;
    this.want('pit.approach', 9, 3, () => ({}), 'urgent');
  }

  /** Where the stop has put them, once the car is up to speed and nobody else is streaming past. */
  private rejoin(me: CarEntry, dt: number): void {
    if (this.rejoining < 0) return;
    this.rejoining += dt;
    if (me.inPitLane || (me.physics.speedMs < 50 && this.rejoining < 4)) return;
    this.rejoining = -1;
    const { engine } = this;
    const near = (): CarEntry | null => {
      const c = engine.standings[me.position - 2];
      return c && this.watch.running(c) && !c.inPitLane && me.interval > 0 && me.interval < 8 ? c : null;
    };
    const left = (): number => (engine.config.laps || engine.track.def.raceLaps) - me.lap;
    this.want(() => (near() ? 'stop.rejoin.behind' : 'stop.rejoin'), 7, 14, () => {
      const c = near();
      return left() < 1 ? null : { pos: fill.pos(me.position), laps: fill.n(left()), ...(c ? { who: whoFill(c), gap: fill.dec(me.interval) } : {}) };
    }, 'go', 'rejoin');
  }

  private newLap(me: CarEntry): void {
    const { engine } = this;
    const total = engine.config.laps || engine.track.def.raceLaps;
    // Counting the one that has just begun.
    const left = total - me.lap + 1;
    const f = (): Fills => ({ ...playerFills(), pos: fill.pos(me.position) });
    if (me.lapsDown > 0) return;
    if (left === 1) this.want('laps.last', 9, 12, f, 'go');
    else if (left === 5 && total >= 10) this.want('laps.five', 7, 15, f);
    else if (me.lap === Math.floor(total / 2) + 1 && total >= 8) this.want('half', 6, 20, f);
    else if (me.lap === 2 && total > 4) this.want('lap1.done', 3, 10, () => ({}));
  }

  /** Nothing has been said for a minute. */
  private chat(me: CarEntry): void {
    const { engine, watch } = this;
    const ahead = engine.standings[me.position - 2];
    const behind = engine.standings[me.position];
    const steady = Math.abs(watch.closing[me.index] ?? 1) < 0.12;
    const wear = (c: CarEntry): number => Math.min(c.physics.frontTires.wear, c.physics.rearTires.wear);
    const f = { ...playerFills(), pos: fill.pos(me.position) };
    const options: [string, boolean, Fills?][] = [
      ['gap.both', !!ahead && watch.running(ahead) && steady && me.interval > 1.5 && me.interval < 15 && !(behind?.interval < 3) && this.ago('gap.both') > 200,
        ahead ? { who: whoFill(ahead), gap: fill.dec(me.interval) } : undefined],
      ['tyres.better', this.ago('tyres.better') > 1e4 && me.lap > 4 && wear(me) < 0.8
        && [ahead, behind].every((c) => c && wear(c) < wear(me) - 0.05 && c.pitStops === me.pitStops)],
      ['quiet.steady', even(me.lapHistory.slice(-4))],
      ['tyres.good', this.ago('tyres.good') > 1e4 && me.lap > 3 && wear(me) > 0.55 && wear(me) < 0.9],
      ['quiet', true, f],
    ];
    for (const [key, so, fills] of options) {
      if (!so) continue;
      const turns = key === 'gap.both' ? radio(key, fills) : radioOnce(key, fills ?? {});
      if (turns.length === 0) continue;
      this.last.set(key, this.clock);
      this.out.sayRadio(me, turns);
      return;
    }
  }

  // --- When ----------------------------------------------------------------------------

  private ago(what: string): number { return this.clock - (this.last.get(what) ?? -1e5); }

  private want(
    key: Want['key'], weight: number, seconds: number, fills: Want['fills'], tone: AlertTone = 'info', mark = String(key),
  ): void {
    if (!key) return;
    this.last.set(mark, this.clock);
    this.wants.push({ key, weight, until: this.clock + seconds, fills, tone, once: false });
  }

  private speak(me: CarEntry): void {
    for (let i = this.wants.length - 1; i >= 0; i--) if (this.wants[i].until < this.clock) this.wants.splice(i, 1);
    if (this.wants.length > 0) {
      this.wants.sort((a, b) => b.weight - a.weight);
      const booth = this.booth();
      const top = this.wants.find((w) => w.polite === undefined || this.clock >= w.polite && booth !== 'talking');
      if (!top) return;
      // A yellow flag does not wait for a story to end. The card decides who gives way.
      if (this.quietFor < (top.weight >= 8 ? 0 : top.weight >= 6 ? 1.5 : SPACE_S) && top.tone !== 'urgent') return;
      this.wants.splice(this.wants.indexOf(top), 1);
      const fills = top.fills();
      const turns = fills ? radio(typeof top.key === 'string' ? top.key : top.key(), fills) : [];
      if (turns.length === 0) return;
      this.out.sayRadio(me, this.fits(turns), top.tone);
      this.quietFor = 0;
      return;
    }
    const { engine, watch } = this;
    if (engine.config.kind !== 'race' || !engine.started || this.quietFor < LONELY_S || me.inPitLane || me.pitRequested) return;
    // Nobody makes conversation with somebody who is busy.
    const behind = engine.standings[me.position];
    const busy = me.interval > 0 && me.interval < 1.2 || (behind?.interval ?? 9) < 1.2 && !behind.retired
      || engine.raceControl.neutralisation !== 'none' || engine.lapsRemaining < 2 || watch.since0 < 80;
    if (busy) { this.quietFor -= 8; return; }
    this.quietFor = 0;
    this.chat(me);
  }

  /** On the grid there are seconds. The driver's answer goes if the lights will not wait. */
  private fits(turns: RadioTurn[]): RadioTurn[] {
    if (this.engine.started || this.engine.config.kind !== 'race') return turns;
    let left = this.engine.startLights - 1;
    return turns.filter((t, i) => (left -= t.line.length / 14 + 1) > 0 || i === 0);
  }
}

/** One man saying three things is one turn, not three keys of the radio. */
function joined(turns: RadioTurn[]): RadioTurn[] {
  const line = turns.map((t) => t.line).join(' ');
  const said = turns.map((t) => t.said);
  if (turns.length < 2 || said.some((s) => !s)) return turns;
  const parts = said.flatMap((s, i) => s!.parts.map((p, j) => ({
    ...p,
    pause: i > 0 && j === 0 ? 0.22 : p.pause,
    text: j === s!.parts.length - 1 && i < said.length - 1 ? p.text + ' ' : p.text,
  })));
  return [{ who: 'wall', line, said: { ...said[0]!, text: line, parts } }];
}

/** Four laps within half a second of each other. */
function even(laps: readonly number[]): boolean {
  return laps.length >= 4 && Math.max(...laps) - Math.min(...laps) < 0.6;
}
