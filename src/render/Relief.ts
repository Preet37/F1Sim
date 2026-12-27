import type { TrackSpline } from '../track/TrackSpline';
import { lookOf, type CircuitLook, type Water } from '../data/tracks/looks';

/**
 * The shape of the country away from the road: dunes, hills, valley sides and
 * the sea.
 *
 * Nothing here reaches the circuit. Every height is faded in from a few metres
 * beyond the ground the circuit itself lies on, and climbs from there no
 * steeper than a bank can stand.
 */

/** Metres past the circuit's own ground before the land may move at all. */
const CLEAR_M = 13;
/** Steepest the land may climb away from the circuit. */
const BANK = 0.5;
/** Past this far from the middle of the circuit the hills run out, metres. */
const HILLS_END_M = 2300;

export function hash(x: number, z: number, k: number): number {
  const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Smooth noise in 0..1, one lump per `size` metres. */
export function lumps(x: number, z: number, size: number): number {
  const gx = Math.floor(x / size), gz = Math.floor(z / size);
  const fx = x / size - gx, fz = z / size - gz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(gx, gz, 1), b = hash(gx + 1, gz, 1), c = hash(gx, gz + 1, 1), d = hash(gx + 1, gz + 1, 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

export function smooth(t: number): number {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return u * u * (3 - 2 * u);
}

/** Metres inside a shoreline; negative outside it. */
export function insideShore(water: Water, x: number, z: number): number {
  const p = water.shore;
  let best = Infinity, inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], bx = p[i][0], bz = p[i][1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
    if (d < best) best = d;
    if ((az > z) !== (bz > z) && x < (dx * (z - az)) / dz + ax) inside = !inside;
  }
  return inside ? Math.sqrt(best) : -Math.sqrt(best);
}

/** Metres of shore over which the land goes under. */
const SHELF = { quay: 7, bank: 14, beach: 70 };

export class Relief {
  readonly look: CircuitLook;
  readonly any: boolean;
  private readonly cx: number;
  private readonly cz: number;
  private readonly halfX: number;
  private readonly halfZ: number;

  constructor(private readonly track: TrackSpline) {
    this.look = lookOf(track.def.id);
    const r = this.look.relief;
    this.any = !!(r.swell || r.hills || r.rise || this.look.water);
    const b = track.bounds();
    this.cx = (b.minX + b.maxX) / 2; this.cz = (b.minZ + b.maxZ) / 2;
    this.halfX = (b.maxX - b.minX) / 2; this.halfZ = (b.maxZ - b.minZ) / 2;
  }

  /** Metres to the middle of the nearest road, to the nearest few. */
  toRoad(x: number, z: number): number {
    const t = this.track;
    let best = Infinity;
    for (let i = 0; i < t.count; i += 8) {
      const d = (t.px[i] - x) ** 2 + (t.pz[i] - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /** Height to add, `e` metres beyond the ground the circuit lies on. */
  private raise(x: number, z: number, e: number): number {
    const r = this.look.relief;
    let h = 0;
    const out = Math.max(0, Math.abs(x - this.cx) - this.halfX, Math.abs(z - this.cz) - this.halfZ);
    for (const s of r.swell ?? []) {
      let n = lumps(x, z, s.size) * 0.72 + lumps(x + 311, z - 97, s.size * 0.47) * 0.28;
      if (s.sharp) { n = 1 - Math.abs(2 * n - 1); n *= n; }
      // Past the fine part of the ground mesh a small wave would only alias.
      h += s.amp * (n + (0.4 - n) * smooth((out - 140) / 260));
    }
    for (const [hx, hz, radius, height] of r.hills ?? []) {
      h += height * smooth(1 - Math.hypot(x - hx, z - hz) / radius);
    }
    let slope = 0;
    for (const s of r.rise ?? []) {
      const a = (s.az * Math.PI) / 180;
      const p = (x - this.cx) * Math.sin(a) - (z - this.cz) * Math.cos(a) - s.from;
      if (p <= 0) continue;
      const ragged = 0.7 + 0.6 * lumps(x, z, 210);
      slope = Math.max(slope, s.max * (1 - Math.exp((-p * s.grade * ragged) / s.max)));
    }
    h += slope;
    if (h === 0) return 0;
    h *= 1 - smooth((Math.hypot(x - this.cx, z - this.cz) - HILLS_END_M) / 900);
    return Math.min(h, BANK * e) * smooth(e / 45);
  }

  /** The ground's height here, given what the circuit alone would make it. */
  shape(x: number, z: number, h: number, beyond: number): number {
    const e = beyond - CLEAR_M;
    if (!this.any || e <= 0) return h;
    let y = h + this.raise(x, z, e);
    for (const w of this.look.water ?? []) {
      const d = insideShore(w, x, z);
      const shelf = SHELF[w.edge];
      if (d < -shelf * 2) continue;
      // Down to the water's edge, then under it.
      const t = smooth((d + shelf) / (shelf * 1.6)) * smooth(e / 12);
      y += (Math.min(y, w.level - 3.5) - y) * t;
    }
    return y;
  }
}

/** Distance from a point to the circuit's centreline, on a coarse grid. */
export class Distance {
  private readonly bins = new Map<number, number[]>();
  constructor(private readonly track: TrackSpline) {
    for (let i = 0; i < track.count; i += 3) {
      const key = this.key(Math.floor(track.px[i] / 60), Math.floor(track.pz[i] / 60));
      const bin = this.bins.get(key);
      if (bin) bin.push(i); else this.bins.set(key, [i]);
    }
  }
  private key(x: number, z: number): number { return x * 100003 + z; }
  to(x: number, z: number, cap: number): number {
    const r = Math.ceil(cap / 60), gx = Math.floor(x / 60), gz = Math.floor(z / 60);
    let best = cap * cap;
    for (let i = gx - r; i <= gx + r; i++) for (let j = gz - r; j <= gz + r; j++) {
      for (const n of this.bins.get(this.key(i, j)) ?? []) {
        const d = (this.track.px[n] - x) ** 2 + (this.track.pz[n] - z) ** 2;
        if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  }
}
