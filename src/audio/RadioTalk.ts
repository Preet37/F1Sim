import type { RaceEvent, RaceWatch } from '../commentary/RaceWatch';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import { tyreHeat } from '../race/WheelData';
import { whoFill } from './people';
import { fill, type Fills } from './phrases';
import { playerFills, radio, radioOnce, type AlertTone, type RadioTurn } from './radioLines';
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

  constructor(
    private readonly engine: RaceEngine, private readonly watch: RaceWatch, private readonly out: RadioOutlet,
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
    if (me.retired || me.finished || me.disqualified) { this.wants.length = 0; return; }
    if (this.engine.config.kind === 'race' && this.engine.started) this.sense(me, dt);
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
      case 'pit-out': if (e.car === me) this.rejoining = 0; return;
      case 'flag': if (e.to === 'green') this.last.set('tyres.cold', this.clock); return;
      default:
    }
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

    this.pits(me);
    this.rejoin(me, dt);
    if (me.lap !== this.lap) { this.lap = me.lap; this.newLap(me); }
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
      const top = this.wants[0];
      // A yellow flag does not wait for a story to end. The card decides who gives way.
      if (this.quietFor < (top.weight >= 8 ? 0 : top.weight >= 6 ? 1.5 : SPACE_S) && top.tone !== 'urgent') return;
      this.wants.shift();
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
