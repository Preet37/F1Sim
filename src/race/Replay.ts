import { lerp, wrapAngle } from '../core/MathUtils';
import type { CarEntry } from './CarEntry';
import type { RaceEngine } from './RaceEngine';

/** How much of the race is kept, and how often it is written down. */
export const REPLAY_S = 30;
const REPLAY_HZ = 30;
const FRAMES = REPLAY_S * REPLAY_HZ;
/** Further than any car goes between two frames: it was put there. */
const PLACED_M = 25;

type How = 'number' | 'angle' | 'lap' | 'state';
/** What a picture or a sound of a car is made from, and which part of the car holds it. */
const FIELDS: readonly (readonly [part: string, key: string, how: How])[] = [
  ['physics.position', 'x', 'number'], ['physics.position', 'y', 'number'],
  ['physics', 'heading', 'angle'], ['', 's', 'lap'], ['', 'lateral', 'number'],
  ['physics.velocity', 'x', 'number'], ['physics.velocity', 'y', 'number'],
  ['physics', 'localVelX', 'number'], ['physics', 'localVelY', 'number'],
  ['physics', 'lateralG', 'number'], ['physics', 'longitudinalG', 'number'],
  ['physics', 'vibration', 'number'], ['physics', 'rpm', 'number'], ['physics', 'gear', 'state'],
  ['physics', 'steerAngleRad', 'number'], ['physics', 'drsOpen', 'state'], ['physics', 'inReverse', 'state'],
  ['physics', 'ersHarvestW', 'number'], ['physics', 'surface', 'state'],
  ['physics', 'ersDeployW', 'number'], ['physics', 'batteryJ', 'number'], ['physics', 'overrideExtraJ', 'number'],
  ['physics', 'overrideReady', 'state'], ['physics', 'overrideActive', 'state'],
  ['physics', 'frontLockup', 'number'], ['physics', 'rearLockup', 'number'], ['physics', 'wheelSpin', 'number'],
  ['physics', 'frontSlipSpeed', 'number'], ['physics', 'rearSlipSpeed', 'number'],
  ['physics', 'frontPlankLoad', 'number'], ['physics', 'rearPlankLoad', 'number'],
  ['physics.wheelRateRadS', '0', 'number'], ['physics.wheelRateRadS', '1', 'number'],
  ['physics.wheelRateRadS', '2', 'number'], ['physics.wheelRateRadS', '3', 'number'],
  ['physics.frontTires', 'aquaplaning', 'number'], ['physics.rearTires', 'aquaplaning', 'number'],
  ['appliedControls', 'throttle', 'number'], ['appliedControls', 'brake', 'number'],
  ['appliedControls', 'steer', 'number'], ['appliedControls', 'ersMode', 'state'],
  ['', 'compound', 'state'], ['', 'inPitBox', 'state'], ['', 'inPitLane', 'state'],
  ['', 'retired', 'state'], ['', 'recovered', 'state'], ['', 'cleared', 'state'], ['', 'offTrackNow', 'state'],
  ['', 'totalDistance', 'number'], ['', 'position', 'state'],
  ['perception', 'pitBoxAheadM', 'number'],
  ...(['frontWingL', 'frontWingR', 'rearWing', 'floor', 'sidepodL', 'sidepodR', 'suspFL', 'suspFR', 'suspRL', 'suspRR', 'engine', 'gearbox']
    .map((k) => ['damage.health', k, 'number'] as const)),
];
const N = FIELDS.length;
const AT = { x: 0, z: 1 } as const;

type Bag = Record<string, unknown>;
type Stop = ReturnType<RaceEngine['pitStopOf']>;
/** All the way down: the race writes over the same one, corner by corner, all through the stop. */
const copyStop = (v: Stop): Stop => ({ ...v, progress: structuredClone(v.progress) });

/** What race control and the start lights were showing, and who was being serviced. */
interface Moment {
  stops: Map<number, Stop> | null;
  control: Pick<RaceEngine['raceControl'], 'sessionFlag' | 'neutralisation' | 'sectorFlags'>;
  lit: number;
  started: boolean;
}

/** `path` inside a car, as in `physics.position`. */
function part(car: Bag, path: string): Bag {
  let o = car;
  if (path) for (const k of path.split('.')) o = o[k] as Bag;
  return o;
}

/**
 * The last half minute of a race, kept as it goes.
 *
 * Playing it back never touches the race. `view` is a second engine that looks
 * through to the real one for everything that stands still, and has cars of its
 * own that are put where the real ones were.
 */
export class Replay {
  private readonly n: number;
  private readonly data: Float32Array;
  private readonly times = new Float64Array(FRAMES);
  private readonly car: Float32Array;
  private readonly moments: Moment[] = [];
  private readonly hits: { t: number; carIndex: number; severity: number }[] = [];
  /** Words and yes-or-no, each kept as its number in this list. */
  private readonly words: unknown[] = [];
  private readonly wordAt = new Map<unknown, number>();
  private readonly parts: Bag[][];
  private written = 0;

  constructor(private readonly engine: RaceEngine) {
    this.n = engine.cars.length;
    this.data = new Float32Array(FRAMES * this.n * N);
    this.car = new Float32Array(FRAMES * 3);
    this.parts = engine.cars.map((c) => FIELDS.map(([p]) => part(c as unknown as Bag, p)));
  }

  get frames(): number { return Math.min(this.written, FRAMES); }
  private slot(i: number): number { return (this.written - this.frames + i) % FRAMES; }
  /** Race time at the first and the last thing kept. */
  get from(): number { return this.frames ? this.times[this.slot(0)] : 0; }
  get to(): number { return this.frames ? this.times[this.slot(this.frames - 1)] : 0; }

  /** Once a drawn frame, after the race has moved and before it is drawn. */
  record(): void {
    const { engine } = this;
    for (const h of engine.impacts) this.hits.push({ t: engine.time, carIndex: h.carIndex, severity: h.severity });
    if (this.written && engine.time - this.to < 0.95 / REPLAY_HZ) return;
    const f = this.written % FRAMES;
    this.times[f] = engine.time;
    let o = f * this.n * N;
    let stops: Map<number, Stop> | null = null;
    for (let c = 0; c < this.n; c++) {
      const from = this.parts[c];
      for (let i = 0; i < N; i++) {
        const v = from[i][FIELDS[i][1]];
        this.data[o++] = FIELDS[i][2] === 'state' ? this.word(v) : v as number;
      }
      if (engine.cars[c].inPitBox) (stops ??= new Map()).set(c, copyStop(engine.pitStopOf(engine.cars[c])));
    }
    const { safetyCar: sc, sessionFlag, neutralisation, sectorFlags } = engine.raceControl;
    this.moments[f] = {
      stops, control: { sessionFlag, neutralisation, sectorFlags: sectorFlags.slice() },
      lit: engine.startLightsLit, started: engine.started,
    };
    this.car[f * 3] = sc.visible ? 1 : 0;
    this.car[f * 3 + 1] = sc.s;
    this.car[f * 3 + 2] = sc.lateral;
    this.written++;
    while (this.hits.length && this.hits[0].t < this.from) this.hits.shift();
  }

  private word(v: unknown): number {
    let i = this.wordAt.get(v);
    if (i === undefined) { i = this.words.length; this.words.push(v); this.wordAt.set(v, i); }
    return i;
  }

  /** A race to hand to whatever draws and sounds one. Good for as long as the race stands still. */
  play(): { view: RaceEngine; seek: (t: number, was: number) => void } {
    const { engine } = this;
    const own = (of: object, set: Bag): Bag => {
      const o = Object.create(of) as Bag;
      for (const k in set) Object.defineProperty(o, k, { value: set[k], writable: true, enumerable: true, configurable: true });
      return o;
    };
    const cars = engine.cars.map((c) => {
      const p = c.physics;
      return own(c, {
        physics: own(p, {
          position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, wheelRateRadS: new Float64Array(4),
          frontTires: own(p.frontTires, {}), rearTires: own(p.rearTires, {}),
        }),
        appliedControls: { ...c.appliedControls },
        perception: own(c.perception, {}),
        damage: own(c.damage, { health: { ...c.damage.health } }),
      });
    });
    const at = cars.map((c) => FIELDS.map(([p]) => part(c, p)));
    // Laid over whatever the real car works out for itself.
    for (const c of at) {
      FIELDS.forEach(([, key], i) => {
        Object.defineProperty(c[i], key, { value: 0, writable: true, enumerable: true, configurable: true });
      });
    }
    const safetyCar = own(engine.raceControl.safetyCar, { visible: false, s: 0, prevS: 0, lateral: 0, prevLateral: 0 });
    let stops: Map<number, Stop> | null = null;
    const impacts: { carIndex: number; severity: number }[] = [];
    const shadow = (c: CarEntry): Bag => cars[engine.cars.indexOf(c)];
    const raceControl = own(engine.raceControl, { safetyCar, sessionFlag: 'green', neutralisation: 'none', sectorFlags: [] });
    const view = own(engine, {
      cars, impacts, raceControl, time: 0, over: false, startLightsLit: 0, started: true,
      standings: engine.standings.map(shadow),
      playerCar: engine.playerCar ? shadow(engine.playerCar) : null,
      debris: { spawned: [], removed: [], piles: engine.debris.piles },
      pitStopOf: (c: CarEntry) => stops?.get(c.index) ?? { ...engine.pitStopOf(engine.cars[c.index]), active: false },
    });
    const len = engine.track.length;

    const seek = (t: number, was: number): void => {
      let i = 0;
      for (let lo = 0, hi = this.frames - 1; lo <= hi;) {
        const mid = (lo + hi) >> 1;
        if (this.times[this.slot(mid)] <= t) { i = mid; lo = mid + 1; } else hi = mid - 1;
      }
      const a = this.slot(i), b = this.slot(Math.min(i + 1, this.frames - 1));
      const span = this.times[b] - this.times[a];
      const u = span > 0 ? Math.min(1, Math.max(0, (t - this.times[a]) / span)) : 0;
      for (let c = 0; c < this.n; c++) {
        const oa = (a * this.n + c) * N, ob = (b * this.n + c) * N;
        const { data } = this;
        const placed = Math.hypot(data[ob + AT.x] - data[oa + AT.x], data[ob + AT.z] - data[oa + AT.z]) > PLACED_M;
        const k = placed ? 0 : u;
        for (let f = 0; f < N; f++) {
          const [, key, how] = FIELDS[f];
          const va = data[oa + f], vb = data[ob + f];
          let v: unknown;
          if (how === 'state') v = this.words[va];
          else if (how === 'angle') v = va + wrapAngle(vb - va) * k;
          else if (how === 'lap') {
            const d = vb - va;
            v = (va + (d > len / 2 ? d - len : d < -len / 2 ? d + len : d) * k + len) % len;
          } else v = lerp(va, vb, k);
          at[c][f][key] = v;
        }
        // Drawn exactly here, wherever between two steps the clock has stopped.
        const car = cars[c] as unknown as CarEntry;
        const { position, heading } = car.physics;
        Object.assign(car, { prevX: position.x, prevZ: position.y, prevHeading: heading, prevS: car.s, prevLateral: car.lateral });
      }
      const near = Math.abs(this.car[b * 3 + 1] - this.car[a * 3 + 1]) < PLACED_M ? u : 0;
      safetyCar.visible = this.car[a * 3] > 0;
      safetyCar.s = safetyCar.prevS = lerp(this.car[a * 3 + 1], this.car[b * 3 + 1], near);
      safetyCar.lateral = safetyCar.prevLateral = lerp(this.car[a * 3 + 2], this.car[b * 3 + 2], near);
      const now = this.moments[a];
      stops = now.stops;
      Object.assign(raceControl, now.control);
      view.startLightsLit = now.lit;
      view.started = now.started;
      view.time = t;
      impacts.length = 0;
      if (t > was) for (const h of this.hits) if (h.t > was && h.t <= t) impacts.push(h);
    };
    return { view: view as unknown as RaceEngine, seek };
  }
}
