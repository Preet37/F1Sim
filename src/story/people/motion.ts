/** Small numbers that move well. */

export const clamp = (x: number, a: number, b: number): number => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const ease = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Starts and ends at rest, and at no acceleration either. */
export const glide = (x: number): number => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
export const wrap = (a: number): number => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
/** Share of the way to go in `dt` at `rate` a second. */
export const toward = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export type Random = () => number;
export function seeded(text: string): Random {
  let s = 2166136261;
  for (const c of text) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Something that follows without passing: a critically damped spring. */
export class Follow {
  v = 0;
  constructor(public x = 0) {}
  step(to: number, rate: number, dt: number): number {
    const d = this.x - to, k = Math.exp(-rate * dt), j = this.v + rate * d;
    this.x = to + (d + j * dt) * k;
    this.v = (this.v - rate * j * dt) * k;
    return this.x;
  }
  set(x: number): void { this.x = x; this.v = 0; }
}

/** Slow drifting that never repeats: -1 to 1, about one change of mind every `1 / f` seconds. */
export class Drift {
  private readonly at: number;
  constructor(r: Random) { this.at = r() * 1000; }
  value(t: number, f: number): number {
    const x = this.at + t * f, i = Math.floor(x), u = x - i, h = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
    // Gradient noise, so it is as often moving as resting.
    return (h(i) * u * (1 - glide(u)) + h(i + 1) * (u - 1) * glide(u)) * 2;
  }
}
