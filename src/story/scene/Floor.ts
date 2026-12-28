import * as THREE from 'three';

/**
 * Where on the floor somebody can walk, and the way from here to there.
 *
 * What stands in the room is drawn on two maps, as seen from above: what the
 * legs would run into, and what the hips and the shoulders would. A way is
 * found on them, and then pulled into a curve that somebody who knows the
 * room would walk. The same question always has the same answer.
 */

export interface Spot { x: number; z: number }
/** Something to stay clear of, as people do of each other. */
export interface Ring extends Spot { r: number }

const CELL = 0.05;
/** Metres over the floor. Under the first is a cable; over the last, a lamp. */
const SHIN = 0.08, HIP = 0.72, TOP = 1.9;
/** Half the width of a walking person, down there and up here. */
const LEGS = 0.16, SHOULDERS = 0.23;
/** With this much air at each side nobody thinks about it. */
const EASY = 0.22;
/** And with less than this they would be in it, however carefully they got up. */
const TIGHT = -0.14;
/** How far apart the points of a way are. */
const STEP = 0.1;

export class Floor {
  private readonly x0: number; private readonly z0: number;
  private readonly nx: number; private readonly nz: number;
  /** Metres of air beside somebody in the middle of each cell. */
  private readonly air: Float32Array;

  /** `in_` is everything there is, `marks` the places that have to be on the map. */
  constructor(in_: readonly THREE.Object3D[], marks: readonly Spot[]) {
    const edge = 1.6, xs = marks.map((m) => m.x), zs = marks.map((m) => m.z);
    this.x0 = Math.min(...xs) - edge; this.z0 = Math.min(...zs) - edge;
    this.nx = Math.ceil((Math.max(...xs) + edge - this.x0) / CELL); this.nz = Math.ceil((Math.max(...zs) + edge - this.z0) / CELL);
    const low = new Uint8Array(this.nx * this.nz), high = new Uint8Array(this.nx * this.nz);
    for (const o of in_) { o.updateWorldMatrix(true, true); o.traverseVisible((m) => { if ((m as THREE.Mesh).isMesh) this.draw(m as THREE.Mesh, low, high); }); }
    const a = this.away(low), b = this.away(high);
    this.air = a.map((d, i) => Math.min(d - LEGS, b[i] - SHOULDERS));
  }

  private draw(m: THREE.Mesh, low: Uint8Array, high: Uint8Array): void {
    const at = m.geometry.getAttribute('position'), index = m.geometry.index, e = m.matrixWorld.elements, { nx, nz, x0, z0 } = this, n = at.count;
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(at, i); X[i] = (e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12] - x0) / CELL; Y[i] = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13]; Z[i] = (e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14] - z0) / CELL; }
    const put = (x: number, y: number, z: number): void => { if (y < SHIN || y > TOP || x < 0 || z < 0 || x >= nx || z >= nz) return; (y < HIP ? low : high)[(z | 0) * nx + (x | 0)] = 1; };
    const count = index ? index.count : n;
    for (let i = 0; i + 2 < count; i += 3) {
      const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
      if (Math.min(Y[a], Y[b], Y[c]) > TOP || Math.max(Y[a], Y[b], Y[c]) < SHIN || Math.min(X[a], X[b], X[c]) >= nx || Math.max(X[a], X[b], X[c]) < 0 || Math.min(Z[a], Z[b], Z[c]) >= nz || Math.max(Z[a], Z[b], Z[c]) < 0) continue;
      // Points close enough together that no cell is missed.
      if (Math.abs(X[a] - X[b]) + Math.abs(X[a] - X[c]) + Math.abs(Z[a] - Z[b]) + Math.abs(Z[a] - Z[c]) < 0.8 && Math.abs(Y[a] - Y[b]) + Math.abs(Y[a] - Y[c]) < 0.04) { put(X[a], Y[a], Z[a]); continue; }
      const long = Math.max(Math.hypot(X[a] - X[b], Z[a] - Z[b], (Y[a] - Y[b]) / CELL), Math.hypot(X[b] - X[c], Z[b] - Z[c], (Y[b] - Y[c]) / CELL), Math.hypot(X[c] - X[a], Z[c] - Z[a], (Y[c] - Y[a]) / CELL)), k = Math.ceil(long / 0.9) || 1;
      for (let p = 0; p <= k; p++) for (let q = 0; q <= k - p; q++) { const u = p / k, w = q / k, s = 1 - u - w; put(X[a] * s + X[b] * u + X[c] * w, Y[a] * s + Y[b] * u + Y[c] * w, Z[a] * s + Z[b] * u + Z[c] * w); }
    }
  }

  /** Metres from each cell to the nearest one that is taken. */
  private away(full: Uint8Array): Float32Array {
    const { nx, nz } = this, d = new Float32Array(nx * nz), FAR = 1e9;
    for (let i = 0; i < d.length; i++) d[i] = full[i] ? 0 : FAR;
    // The lowest of many parabolas, once along and once across.
    const line = (from: number, step: number, n: number): void => {
      const f = new Float64Array(n), at = new Int32Array(n), z = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) f[i] = d[from + i * step];
      let k = 0; at[0] = 0; z[0] = -FAR; z[1] = FAR;
      for (let q = 1; q < n; q++) {
        let s = (f[q] + q * q - f[at[k]] - at[k] * at[k]) / (2 * (q - at[k]));
        while (s <= z[k]) { k--; s = (f[q] + q * q - f[at[k]] - at[k] * at[k]) / (2 * (q - at[k])); }
        k++; at[k] = q; z[k] = s; z[k + 1] = FAR;
      }
      k = 0;
      for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[from + q * step] = (q - at[k]) ** 2 + f[at[k]]; }
    };
    for (let i = 0; i < nx; i++) line(i, nx, nz);
    for (let j = 0; j < nz; j++) line(j * nx, 1, nx);
    // From the edge of the cell and not from its middle.
    return d.map((q) => Math.max(0, Math.sqrt(q) * CELL - CELL / 2));
  }

  /** Metres of air at both sides of somebody here, below nothing when they are in something. */
  room(x: number, z: number): number {
    const u = (x - this.x0) / CELL - 0.5, v = (z - this.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    if (i < 0 || j < 0 || i + 1 >= this.nx || j + 1 >= this.nz) return -1;
    const A = this.air, k = j * this.nx + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + this.nx] * (1 - a) + A[k + this.nx + 1] * a) * b;
  }

  /**
   * The way from one place to another, as points a hand apart. It goes round
   * furniture always, and round people for as long as there is any way round
   * them. Null when there is none at all.
   */
  way(from: Spot, to: Spot, rings: readonly Ring[] = []): Spot[] | null {
    const found = this.search(from, to, rings);
    return found && this.pull(even(found, STEP), rings);
  }

  /** The dearest way through each cell because of somebody: nothing outside their ring, more the closer to them. */
  private crowd(rings: readonly Ring[]): Float32Array {
    const { nx, nz, x0, z0 } = this, out = new Float32Array(nx * nz);
    for (const r of rings) {
      const i0 = Math.max(0, Math.floor((r.x - r.r - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((r.x + r.r - x0) / CELL)), j0 = Math.max(0, Math.floor((r.z - r.r - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((r.z + r.r - z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = x0 + (i + 0.5) * CELL - r.x, dz = z0 + (j + 0.5) * CELL - r.z, in_ = r.r - Math.sqrt(dx * dx + dz * dz), c = j * nx + i;
        if (in_ > 0) out[c] = Math.max(out[c], 5 + in_ * 10);
      }
    }
    return out;
  }

  private search(from: Spot, to: Spot, rings: readonly Ring[]): Spot[] | null {
    const { nx, nz, x0, z0, air: A } = this, n = nx * nz, cell = (p: Spot): number => Math.min(nz - 1, Math.max(0, Math.floor((p.z - z0) / CELL))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((p.x - x0) / CELL)));
    const start = cell(from), goal = cell(to), sx = start % nx, sz = Math.floor(start / nx), gx = goal % nx, gz = Math.floor(goal / nx), cost = new Float32Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), shut = new Uint8Array(n), people = this.crowd(rings);
    // Getting up from a table, or sitting down at one, is closer to it than walking past.
    const NEAR = (0.55 / CELL) ** 2, near = (i: number, j: number): boolean => (i - sx) ** 2 + (j - sz) ** 2 < NEAR || (i - gx) ** 2 + (j - gz) ** 2 < NEAR;
    // A heap, the cheapest on top.
    const heap = new Int32Array(n * 8), key = new Float32Array(n * 8); let many = 0;
    const push = (c: number, k: number): void => {
      let i = many++;
      while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; }
      heap[i] = c; key[i] = k;
    };
    const pop = (): number => {
      const top = heap[0], c = heap[--many], k = key[many];
      let i = 0;
      for (;;) { let m = 2 * i + 1; if (m >= many) break; if (m + 1 < many && key[m + 1] < key[m]) m++; if (key[m] >= k) break; heap[i] = heap[m]; key[i] = key[m]; i = m; }
      heap[i] = c; key[i] = k;
      return top;
    };
    cost[start] = 0; push(start, 0);
    while (many > 0) {
      const c = pop();
      if (c === goal) break;
      if (shut[c]) continue;
      shut[c] = 1;
      const i = c % nx, j = (c - i) / nx, was = cost[c];
      for (let m = 0; m < 8; m++) {
        const a = i + DI[m], b = j + DJ[m];
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const d = b * nx + a, air = A[d];
        if (shut[d] || (air < 0 && (air < TIGHT || !near(a, b)))) continue;
        const g = was + (m < 4 ? 1 : Math.SQRT2) * (1 + (air < 0 ? 6 - air * 60 : air < EASY ? 1.2 * (1 - air / EASY) ** 2 : 0) + people[d]);
        if (g < cost[d]) { cost[d] = g; back[d] = c; push(d, g + Math.sqrt((a - gx) ** 2 + (b - gz) ** 2)); }
      }
    }
    if (start !== goal && back[goal] < 0) return null;
    const out: Spot[] = [to];
    for (let c = back[goal]; c >= 0 && c !== start; c = back[c]) out.push({ x: x0 + (c % nx + 0.5) * CELL, z: z0 + (Math.floor(c / nx) + 0.5) * CELL });
    out.push(from);
    return out.reverse();
  }

  /** Pulls a way tight, as if it were elastic, with furniture and people pushing back. */
  private pull(p: Spot[], rings: readonly Ring[]): Spot[] {
    const n = p.length, H = CELL;
    for (let round = 0, moved = 1; round < 240 && moved > 0.0005; round++) {
      moved = 0;
      for (let k = 1; k < n - 1; k++) {
        const a = p[k - 1], b = p[k + 1], q = p[k];
        let x = q.x + ((a.x + b.x) / 2 - q.x) * 0.5, z = q.z + ((a.z + b.z) / 2 - q.z) * 0.5;
        for (const r of rings) { const dx = x - r.x, dz = z - r.z, q2 = dx * dx + dz * dz; if (q2 < r.r * r.r) { const d = Math.sqrt(q2) || 1, by = Math.min(0.04, (r.r - d) * 0.5) / d; x += dx * by; z += dz * by; } }
        // Furniture has the last word. Close to its ends a way may be as narrow as the place it comes from.
        const loose = Math.min(1, Math.min(k, n - 1 - k) * STEP / 0.5), want = EASY * 0.55 * loose, air = this.room(x, z);
        if (air < want) { const dx = this.room(x + H, z) - this.room(x - H, z), dz = this.room(x, z + H) - this.room(x, z - H), l = Math.hypot(dx, dz); if (l > 1e-4) { const by = Math.min(0.06, (want - air) * 0.8) / l; x += dx * by; z += dz * by; } }
        moved = Math.max(moved, Math.abs(x - q.x), Math.abs(z - q.z)); q.x = x; q.z = z;
      }
      if (round % 40 === 39) { const e = even(p, STEP); if (e.length === n) for (let k = 0; k < n; k++) p[k] = e[k]; }
    }
    return even(p, STEP);
  }
}

/** To the eight cells round this one, the straight ones first. */
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

export const longOf = (p: readonly Spot[]): number => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; };

/** The same way with its points evenly spread. The ends stay. */
export function even(p: readonly Spot[], step: number): Spot[] {
  const long = longOf(p), n = Math.max(2, Math.round(long / step)), out: Spot[] = [{ ...p[0] }];
  let i = 1, gone = 0;
  for (let k = 1; k < n; k++) {
    const s = long * k / n;
    for (;;) { const d = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (gone + d >= s || i === p.length - 1) { const u = d > 0 ? (s - gone) / d : 0; out.push({ x: p[i - 1].x + (p[i].x - p[i - 1].x) * u, z: p[i - 1].z + (p[i].z - p[i - 1].z) * u }); break; } gone += d; i++; }
  }
  out.push({ ...p[p.length - 1] });
  return out;
}

/** The last few metres of a way. */
export function lastOf(p: readonly Spot[], metres: number): Spot[] {
  let i = p.length - 1, s = 0;
  while (i > 0 && s < metres) { s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); i--; }
  return p.slice(i);
}
