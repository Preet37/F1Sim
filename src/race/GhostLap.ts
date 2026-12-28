import type { CarEntry } from './CarEntry';
import type { RaceEngine } from './RaceEngine';

/**
 * Your best lap, as somebody to race.
 *
 * Ten samples a second, taken on the clock of the lap itself and joined with a
 * curve through them. It is kept along the road rather than on the map, so it is
 * on the road wherever it is drawn, and it is over the line at the lap time.
 *
 * Reading only: a race is the same race with one or without.
 */

const HZ = 10;
export interface GhostPose { s: number; lateral: number; /** Turned out of the direction of the road. */ slip: number; steer: number }

export class GhostLap {
  /** `s` runs on past the end of the lap, and may begin a little before the line. */
  constructor(readonly time: number, readonly length: number, private readonly s: Float64Array, private readonly lateral: Float32Array, private readonly slip: Float32Array, private readonly steer: Float32Array) {}

  /** Where it was `t` seconds into the lap. */
  at(t: number, out: GhostPose): GhostPose {
    const x = Math.min(Math.max(t, 0) * HZ, this.s.length - 1.001), i = Math.floor(x), f = x - i;
    out.s = curve(this.s, i, f); out.lateral = curve(this.lateral, i, f); out.slip = curve(this.slip, i, f); out.steer = curve(this.steer, i, f);
    return out;
  }

  /** When it was at this place on the lap. */
  timeAt(s: number): number {
    const a = this.s;
    let low = 0, high = a.length - 1;
    if (s <= a[0]) return 0;
    if (s >= a[high]) return this.time;
    while (high - low > 1) { const mid = (low + high) >> 1; if (a[mid] <= s) low = mid; else high = mid; }
    // On the curve, and not on the straight between two samples.
    let f0 = 0, f1 = 1;
    for (let k = 0; k < 18; k++) { const f = (f0 + f1) / 2; if (curve(a, low, f) <= s) f0 = f; else f1 = f; }
    return (low + f0) / HZ;
  }

  /** Nine bytes a sample: millimetres along and across the road, and the two angles. */
  pack(): string {
    const n = this.s.length, bytes = new Uint8Array(20 + n * 9), v = new DataView(bytes.buffer);
    v.setFloat64(0, this.time); v.setFloat64(8, this.length); v.setUint32(16, n);
    for (let i = 0, at = 20; i < n; i++, at += 9) {
      v.setInt32(at, Math.round(this.s[i] * 1000)); v.setInt16(at + 4, clamp(this.lateral[i] * 1000, 32767));
      v.setInt16(at + 6, clamp(this.slip[i] * 10000, 32767)); v.setInt8(at + 8, clamp(this.steer[i] * 200, 127));
    }
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text);
  }

  static unpack(text: string): GhostLap | null {
    try {
      const raw = atob(text), bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)), v = new DataView(bytes.buffer), n = v.getUint32(16);
      if (n < 3 || bytes.length !== 20 + n * 9) return null;
      const s = new Float64Array(n), lateral = new Float32Array(n), slip = new Float32Array(n), steer = new Float32Array(n);
      for (let i = 0, at = 20; i < n; i++, at += 9) { s[i] = v.getInt32(at) / 1000; lateral[i] = v.getInt16(at + 4) / 1000; slip[i] = v.getInt16(at + 6) / 10000; steer[i] = v.getInt8(at + 8) / 200; }
      const time = v.getFloat64(0);
      return time > 5 && time < 3600 ? new GhostLap(time, v.getFloat64(8), s, lateral, slip, steer) : null;
    } catch { return null; }
  }
}

const clamp = (x: number, most: number): number => Math.max(-most, Math.min(most, Math.round(x)));

/** Through the samples, with the slope they have between their neighbours. */
function curve(a: ArrayLike<number>, i: number, f: number): number {
  const n = a.length - 1, p1 = a[i], p2 = a[Math.min(i + 1, n)], p0 = i > 0 ? a[i - 1] : 2 * p1 - p2, p3 = i + 2 <= n ? a[i + 2] : 2 * p2 - p1;
  const m1 = (p2 - p0) / 2, m2 = (p3 - p1) / 2, f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * p1 + (f3 - 2 * f2 + f) * m1 + (3 * f2 - 2 * f3) * p2 + (f3 - f2) * m2;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Whose best lap is being kept. The display reads the gap from here. */
export const ghostOf = new WeakMap<CarEntry, GhostRun>();

/** Writes down the lap a car is on, and races it against the best one there is. */
export class GhostRun {
  private start: number;
  private s: number[] = []; private lateral: number[] = []; private slip: number[] = []; private steer: number[] = [];
  private before: { t: number; s: number; lateral: number; slip: number; steer: number } | null = null;
  private clean = false;

  constructor(private readonly engine: RaceEngine, private readonly car: CarEntry, public best: GhostLap | null, private readonly onBest: (lap: GhostLap) => void) {
    this.start = car.lapStartTime;
    ghostOf.set(car, this);
    if (best && Math.abs(best.length - engine.track.length) > 0.5) this.best = null;
  }

  /** After every step of the race. */
  after(): void {
    const { car, engine } = this, L = engine.track.length;
    if (car.lapStartTime !== this.start) { this.finish(car.lapStartTime - this.start); this.start = car.lapStartTime; this.begin(); }
    if (car.inPitLane || car.retired) this.clean = false;
    if (!this.clean) return;
    const t = engine.time - this.start;
    let s = car.s;
    // Round the corner of the lap, whichever side of it the car is.
    const last = this.before?.s ?? 0;
    while (s - last > L / 2) s -= L;
    while (last - s > L / 2) s += L;
    const now = { t, s, lateral: car.lateral, slip: wrap(car.physics.heading - engine.track.headingAt(car.s)), steer: car.physics.steerAngleRad };
    const was = this.before ?? now;
    for (let due = this.s.length / HZ; due <= t; due = this.s.length / HZ) this.put(was, now, now.t > was.t ? (due - was.t) / (now.t - was.t) : 0);
    this.before = now;
  }

  private put(a: NonNullable<GhostRun['before']>, b: NonNullable<GhostRun['before']>, f: number): void {
    this.s.push(a.s + (b.s - a.s) * f); this.lateral.push(a.lateral + (b.lateral - a.lateral) * f); this.slip.push(a.slip + (b.slip - a.slip) * f); this.steer.push(a.steer + (b.steer - a.steer) * f);
  }

  private begin(): void { this.s = []; this.lateral = []; this.slip = []; this.steer = []; this.before = null; this.clean = true; }

  private finish(seconds: number): void {
    const { car } = this, n = this.s.length, L = this.engine.track.length;
    // A lap that counted, driven from line to line, and quicker than anything before it.
    if (!this.clean || n < 40 || !this.before || car.bestLapTime !== car.lastLapTime || Math.abs(car.lastLapTime - seconds) > 1e-6) return;
    if (this.best && this.best.time <= seconds) return;
    // On past the line at the speed it crossed it, for the curve to have something to run into.
    // The step that ends a lap ends it a little way beyond.
    const a = this.before, b = { ...a, t: seconds, s: L + (car.s < L / 2 ? car.s : 0), lateral: car.lateral };
    if (b.t <= a.t) b.t = a.t + 1 / 120;
    for (let k = 0; k < 3; k++) this.put(a, b, (this.s.length / HZ - a.t) / (b.t - a.t));
    this.best = new GhostLap(seconds, L, Float64Array.from(this.s), Float32Array.from(this.lateral), Float32Array.from(this.slip), Float32Array.from(this.steer));
    this.onBest(this.best);
  }

  /** On a lap that is being timed, and there is somebody to race. */
  get racing(): boolean { const { car } = this; return !!this.best && car.lap > 0 && !car.onOutLap && !car.inPitLane && !car.retired; }

  /** The ghost now, `late` seconds ago: where the cars are drawn. */
  pose(out: GhostPose, late = 0): GhostPose | null {
    const t = this.engine.time - this.car.lapStartTime - late;
    return this.racing && t >= 0 && t <= this.best!.time ? this.best!.at(t, out) : null;
  }

  /** Seconds behind it, where you are now. Less than nothing is in front. */
  gap(): number | null { return this.racing ? this.engine.time - this.car.lapStartTime - this.best!.timeAt(this.car.s) : null; }
}

// ---------------------------------------------------------------------------
// Kept from one day to the next
// ---------------------------------------------------------------------------

const KEY = 'f1sim.ghost.';
export function loadGhost(circuitId: string, tier: string): GhostLap | null {
  try { const text = window.localStorage.getItem(`${KEY}${tier}.${circuitId}`); return text ? GhostLap.unpack(text) : null; } catch { return null; }
}
export function saveGhost(circuitId: string, tier: string, lap: GhostLap): void {
  // No room for it is no reason to disturb anybody.
  try { window.localStorage.setItem(`${KEY}${tier}.${circuitId}`, lap.pack()); } catch { /* It lasts as long as the page. */ }
}
