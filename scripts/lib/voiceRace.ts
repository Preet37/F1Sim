import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { AudioEngine } from '../../src/audio/AudioEngine';
import { AIVehicleController, type AIPerception } from '../../src/ai/AIVehicleController';
import { PACKS } from '../../src/audio/packs';
import type { Said } from '../../src/audio/phrases';
import { TeamRadio } from '../../src/audio/TeamRadio';
import { VoiceBank } from '../../src/audio/VoiceBank';
import { RaceVoices } from '../../src/commentary/RaceVoices';
import type { Told } from '../../src/commentary/Told';
import { loopDelta } from '../../src/core/MathUtils';
import { PHYSICS_DT } from '../../src/core/SimClock';
import { getCircuit } from '../../src/data/tracks/circuits';
import type { CarEntry } from '../../src/race/CarEntry';
import type { TeamNote } from '../../src/race/RaceControlManager';
import { RaceEngine, type SessionConfig } from '../../src/race/RaceEngine';
import { Hud } from '../../src/ui/Hud';

/**
 * A race with everybody talking, and nobody there to hear it.
 *
 * The real engine, the real radio card, the real queue and the real commentary, on a clock
 * that this file turns. Only two things are stand-ins: the page, which is made of elements
 * that do nothing, and the commentary box, which waits as long as the line lasts instead
 * of playing it. Lengths come from the recordings when they are there.
 */
export interface Line {
  /** Seconds since the session began. */
  at: number;
  lap: number;
  who: 'engineer' | 'driver' | 'lead' | 'colour';
  text: string;
  seconds: number;
  /** Which line of the script it came from. */
  key: string;
  clips: string[];
  /** Cut off by something that could not wait, after this many seconds. */
  cut?: number;
  /** Where everybody was when it was said. */
  places: Map<string, number>;
  out: Set<string>;
}

export interface VoiceRace {
  engine: RaceEngine;
  lines: Line[];
  /** The result, to the last bit. */
  result: string;
  /** What the engine told the player's pit wall, and when. */
  notes: { at: number; note: TeamNote }[];
}

// --- A page that does nothing ------------------------------------------------------

let ms = 0;
let timerId = 1;
/** When the engine's clock starts. */
let zero = 0;
const timers = new Map<number, { at: number; every: number; fn: () => void }>();

class El {
  style: Record<string, unknown> = { setProperty() {}, removeProperty() {} };
  classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  dataset = {};
  children: El[] = [];
  textContent = ''; className = ''; innerHTML = ''; offsetHeight = 0; offsetWidth = 0; offsetTop = 0;
  clientHeight = 0; clientWidth = 0; scrollHeight = 0; width = 0; height = 0;
  appendChild(e: El): El { this.children.push(e); return e; }
  append(): void {} remove(): void {} setAttribute(): void {} addEventListener(): void {} removeEventListener(): void {}
  insertBefore(e: El): El { return e; }
  getBoundingClientRect(): object { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  getContext(): unknown { return new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true }); }
  querySelector(): null { return null; }
}

const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
const set = (name: string, value: unknown): void => { Object.defineProperty(g, name, { value, configurable: true, writable: true }); };
const page = {
  setTimeout: (fn: () => void, wait = 0) => { timers.set(timerId, { at: ms + wait, every: 0, fn }); return timerId++; },
  setInterval: (fn: () => void, every: number) => { timers.set(timerId, { at: ms + every, every, fn }); return timerId++; },
  clearTimeout: (id: number) => { timers.delete(id); },
  clearInterval: (id: number) => { timers.delete(id); },
  requestAnimationFrame: (fn: () => void) => page.setTimeout(fn, 16),
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
};
set('window', page);
set('document', {
  hidden: false, createElement: () => new El(), createElementNS: () => new El(), addEventListener() {}, removeEventListener() {},
  body: new El(), documentElement: new El(),
});
set('getComputedStyle', () => ({ getPropertyValue: () => '' }));
set('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
set('performance', { now: () => ms });

function tick(dt: number): void {
  const to = ms + dt * 1000;
  for (;;) {
    let next: [number, { at: number; every: number; fn: () => void }] | null = null;
    for (const t of timers) if (t[1].at <= to && (!next || t[1].at < next[1].at)) next = t;
    if (!next) break;
    const [id, t] = next;
    ms = Math.max(ms, t.at);
    if (t.every) t.at += t.every; else timers.delete(id);
    t.fn();
  }
  ms = to;
}

/** Whether every pack that is listed is really on the disk. */
export const recorded = Object.keys(PACKS).length > 0;
const dir = new URL('../../public/assets/voice/', import.meta.url);

/** The recordings off the disk, or, before there are any, a bank that says it has them all. */
export function diskBank(): VoiceBank {
  const bank = new VoiceBank();
  const files = new Map<string, Promise<boolean>>();
  if (recorded) {
    bank.load = (name) => {
      if (!files.has(name)) {
        files.set(name, Promise.resolve().then(() => {
          if (!PACKS[name]) return false;
          const f = readFileSync(new URL(name + '.bin', dir));
          return bank.addPack(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer) !== null;
        }));
      }
      return files.get(name)!;
    };
    return bank;
  }
  Object.assign(bank, {
    has: () => true, load: async () => true, choose: async () => true,
    secondsOf: (parts: { text: string; pause: number }[]) => parts.reduce((s, p) => s + p.pause + p.text.length / 15.5, 0),
  });
  return bank;
}

/** Everything somebody is still going to record, as `tools/voice/lines.ts` lists it. */
export interface Planned { pack: string; voice: string; style: string; parts: { text: string; clip?: string }[] }
export const planned = (): Planned[] => (JSON.parse(execFileSync('npx', ['tsx', 'tools/voice/lines.ts'], { maxBuffer: 1 << 28, encoding: 'utf8' })) as { jobs: Planned[] }).jobs;

/** The recordings off the disk, and the ones that are written and not recorded yet, as long as they are likely to be. */
export function finishedBank(): VoiceBank {
  const disk = diskBank();
  if (!recorded) return disk;
  const clips = new Set(planned().flatMap((j) => j.parts.flatMap((p) => p.clip ?? [])));
  const bank = Object.create(disk) as VoiceBank;
  const has = disk.has.bind(disk);
  Object.assign(bank, {
    // A driver is one of two people, and `lines.ts` lists the recordings of both.
    has: (clip: string) => has(clip) || clips.has(clip), load: (n: string) => disk.load(n), choose: (n: string) => disk.choose(n as never),
    secondsOf: (parts: { clip: string; text: string; pause: number }[]) => parts.reduce((s, p) => s + (has(p.clip) ? disk.secondsOf([p]) : p.pause + p.text.length / 15.5), 0),
  });
  return bank;
}

// --- The commentary box -----------------------------------------------------------------

class QuietBooth {
  enabled = false;
  ready = true;
  speaking = false;
  holdOff: ((big: boolean) => boolean) | null = null;
  free(big = false): boolean { return !this.holdOff?.(big); }
  onSubtitle: ((s: null) => void) | null = null;
  onLine: ((said: Said, seconds: number) => void) | null = null;
  onCut: (() => void) | null = null;
  private turns: Said[] = [];
  private timer = 0;
  constructor(private readonly bank: VoiceBank) {}
  say(turns: readonly Said[], big = false): void {
    this.stop();
    this.turns = [...turns];
    this.speaking = true;
    this.next(big);
  }
  private next(big = false): void {
    const said = this.turns.shift();
    if (!said || !this.free(big)) { this.speaking = false; return; }
    const seconds = this.bank.secondsOf(said.parts);
    this.onLine?.(said, seconds);
    this.timer = page.setTimeout(() => { this.timer = 0; this.next(); }, (seconds + 0.16) * 1000);
  }
  stop(): void {
    if (this.timer) this.onCut?.();
    page.clearTimeout(this.timer);
    this.timer = 0;
    this.speaking = false;
  }
  async started(): Promise<void> { /* at once */ }
}

// --- Somebody to drive ----------------------------------------------------------------------

/** The game's own driver in the player's seat, for as many stops as the race has. */
class Stand {
  private readonly ai: AIVehicleController;
  private readonly view: AIPerception;
  private inLane = false;

  constructor(private readonly engine: RaceEngine, private readonly car: CarEntry) {
    this.ai = new AIVehicleController(car.driver, engine.track, 991, 'hard');
    this.view = { ...car.perception };
  }

  drive(): void {
    const { car, engine } = this;
    if (car.inPitLane !== this.inLane) {
      this.inLane = car.inPitLane;
      if (this.inLane) this.ai.onPitStopComplete(); else this.ai.onRejoinTrack();
    }
    Object.assign(this.view, car.perception);
    this.view.pitThisLap = false;
    const c = this.ai.update(PHYSICS_DT, car.physics, car.s, car.lateral, this.view);
    const out = engine.playerControls;
    out.throttle = c.throttle;
    out.brake = c.brake;
    out.steer = c.steer;
    out.reverse = c.reverse;
    out.gearRequest = c.gearRequest;
    out.ersMode = c.ersMode;
    out.drsRequested = c.drsRequested;
    out.pitLimiter = false;

    // Over to the pit side on the way in. See `ProbeDriver`.
    const pit = engine.track.def.pitLane;
    const len = engine.track.length;
    const toEntry = loopDelta(car.s, pit.entryS, len);
    if (car.pitRequested && !car.inPitLane && toEntry >= 0 && toEntry < 300) {
      const want = (Math.sign(pit.lateralOffsetM) || -1) * engine.track.halfWidthAt(car.s) * 0.5;
      const push = Math.max(-1, Math.min(1, (want - car.lateral) * 0.05));
      out.steer = Math.max(-1, Math.min(1, out.steer - push));
      car.physics.slipSteerRad -= push * 0.12;
    }
    // And on to the marks.
    if (!car.inPitLane || car.servicedThisVisit) return;
    const raw = loopDelta(car.s, car.pitBoxS, len);
    const left = raw > len * 0.5 ? raw - len : raw;
    const aim = Math.sqrt(2 * 7 * Math.max(0, left));
    out.throttle = left > 0 && car.physics.speedMs < Math.min(aim, 21) ? 0.5 : 0;
    out.brake = left <= 0 || car.physics.speedMs > aim ? 1 : 0;
  }
}

export interface VoiceRaceOptions {
  circuit: string;
  laps: number;
  seed: number;
  kind?: SessionConfig['kind'];
  durationS?: number;
  /** Which car the player is in. */
  player?: number;
  wet?: number;
  rainAt?: number;
  /** False for the same race in silence. */
  talk?: boolean;
  /** Asks the engineer every so many seconds. */
  askEvery?: number;
  surname?: string;
  bank?: VoiceBank;
  /** What the player told the press before it. */
  told?: Told;
  /** Which part of qualifying, and how many go through. The first one when left out. */
  phase?: 1 | 2 | 3;
  advancing?: number;
  /** Everything said, as it is said, with the race as it is then. */
  heard?: (l: Line, engine: RaceEngine) => void;
  /** Makes something happen: called before every step, talking or not. */
  stage?: (engine: RaceEngine, me: CarEntry) => void;
}

export async function voiceRace(o: VoiceRaceOptions): Promise<VoiceRace> {
  const kind = o.kind ?? 'race';
  const engine = new RaceEngine(getCircuit(o.circuit), {
    kind, name: kind, durationS: o.durationS ?? 0, laps: o.laps, playerIndex: o.player ?? 9,
    standingStart: kind === 'race', pitLaneStart: kind !== 'race', seed: o.seed, qualifyingPhase: kind === 'qualifying' ? o.phase ?? 1 : undefined, advancing: o.advancing,
  });
  if (o.wet) engine.weather.forceRain(o.wet, true);
  engine.fitStartingTyres();
  const me = engine.playerCar!;
  if (o.surname) Object.assign(me.driver, { lastName: o.surname });
  const driver = new Stand(engine, me);
  const lines: Line[] = [];
  const spoken = (who: Line['who'], text: string, seconds: number, key: string, clips: string[]): void => {
    lines.push({
      at: engine.time || (ms - zero) / 1000, lap: Math.max(0, engine.standings[0]?.lap ?? 0), who, text, seconds, key, clips,
      places: new Map(engine.standings.map((c) => [c.driver.lastName, c.position])),
      out: new Set(engine.cars.filter((c) => c.retired).map((c) => c.driver.lastName)),
    });
    o.heard?.(lines.at(-1)!, engine);
  };

  const bank = o.bank ?? diskBank();
  const radio = new TeamRadio();
  const booth = new QuietBooth(bank);
  // Everything in `attach` that is not about sound. There is no sound here.
  Object.assign(radio, { bank });
  const hud = new Hud(new El() as unknown as HTMLElement, radio);
  const card = hud as unknown as {
    lastEngine: RaceEngine; keepCaps: Set<string>;
    updateAlerts(e: RaceEngine, p: CarEntry): void; updateRadioCard(e: RaceEngine, p: CarEntry): void;
  };
  card.lastEngine = engine;
  card.keepCaps = new Set(engine.cars.map((c) => c.driver.code));
  const voices = new RaceVoices({ radio, booth, voices: bank } as unknown as AudioEngine, hud);
  voices.set({ radio: true, driver: 'man', commentary: true, captions: true, called: 'name' });

  const { speak } = radio;
  const about = new Map<number, Said | undefined>();
  radio.speak = (text, opts = {}) => {
    const id = speak.call(radio, text, opts);
    if (id !== null) about.set(id, opts.said);
    return id;
  };
  radio.addListener((e) => {
    if (e.type === 'speech') {
      const said = about.get(e.transmission.id);
      spoken(e.transmission.speaker, e.transmission.text, e.transmission.estimatedMs / 1000, said?.id ?? '', said?.parts.map((p) => p.clip) ?? []);
    } else if (e.type === 'end' && e.reason === 'cancelled') cut(['engineer', 'driver']);
  });
  const cut = (who: Line['who'][]): void => {
    const l = [...lines].reverse().find((x) => who.includes(x.who));
    if (l && l.cut === undefined && engine.time - l.at < l.seconds) l.cut = engine.time - l.at;
  };
  booth.onLine = (said, seconds) => spoken(said.voice, said.text, seconds, said.id, said.parts.map((p) => p.clip));
  booth.onCut = () => cut(['lead', 'colour']);

  const notes: VoiceRace['notes'] = [];
  const { log } = engine.raceControl;
  engine.raceControl.log = (...a) => {
    if (a[4]?.team && a[3] === me.index) notes.push({ at: engine.time, note: a[4].team });
    return log.apply(engine.raceControl, a);
  };

  const talk = o.talk !== false;
  // The welcome is said while the circuit is being built, before there is a clock.
  zero = ms + 2000;
  if (talk) await Promise.all([voices.begin(engine, false, o.told ?? null), (async () => { for (let i = 0; i < 40; i++) { await Promise.resolve(); tick(0.05); } })()]);

  const FRAME = 2;
  let sheet = 0;
  let asked = o.askEvery ?? 0;
  let answerAt = 0;
  const limit = kind === 'race' ? 3 * 3600 : (o.durationS ?? 0) + 400;
  for (let i = 0; !engine.over && engine.time < limit; i++) {
    driver.drive();
    o.stage?.(engine, me);
    engine.step();
    if (o.rainAt && i === Math.round(o.rainAt / PHYSICS_DT)) engine.weather.forceRain(0.5);
    if (kind === 'race' && !me.pitRequested && !me.inPitLane && i % 120 === 0) {
      const why = engine.pitAdvice(me);
      if (why && !why.startsWith('TYRES WORN')) engine.requestPit(me, true);
    }
    if (i % FRAME) continue;
    if (talk) {
      tick(PHYSICS_DT * FRAME);
      voices.update(PHYSICS_DT * FRAME);
      if (i % (FRAME * 3) === 0) {
        card.updateAlerts(engine, me);
        card.updateRadioCard(engine, me);
        // The tyre sheet is up for a few seconds once a stop is asked for.
        sheet = me.pitRequested && !me.inPitLane ? sheet + PHYSICS_DT * FRAME * 3 : 0;
        hud.setPitSheetOpen(sheet > 0.2 && sheet < 4);
        if (!hud.asked) answerAt = engine.time + 5;
        else if (engine.time > answerAt) hud.answerRadio(i % 5 < 3);
      }
      if (asked && engine.time > asked) { asked += o.askEvery!; voices.ask(); }
    }
    engine.impacts.length = 0;
  }
  if (talk) {
    const end = engine.time;
    voices.over();
    for (let i = 0; i < 400; i++) { engine.time += 0.05; tick(0.05); }
    voices.leave();
    engine.time = end;
  }
  timers.clear();
  // Stopped before anybody could hear it.
  const heard = lines.filter((l) => l.cut === undefined || l.cut > 0.1);
  const result = engine.standings.map((c) => [c.driver.code, c.finishTime, c.totalDistance, c.bestLapTime, c.pitStops, c.retired].join(' ')).join('|');
  return { engine, lines: heard, result, notes };
}

/** As somebody listening would write it down. */
export function transcript(r: VoiceRace): string {
  const name = { engineer: 'OWEN  ', driver: 'DRIVER', lead: '  Miles', colour: '  Dex  ' };
  let lap = -1;
  const out: string[] = [];
  for (const l of r.lines) {
    if (l.lap !== lap) { lap = l.lap; out.push('', `--- lap ${lap} ---`); }
    const s = Math.max(0, Math.floor(l.at));
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    out.push(`${t.padStart(6)}  ${name[l.who]}  ${l.text}${l.cut !== undefined ? `  [cut off after ${l.cut.toFixed(1)} s]` : ''}`);
  }
  return out.join('\n');
}
