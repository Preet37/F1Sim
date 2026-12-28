import * as THREE from 'three';

/**
 * How deep a ball is in the furniture.
 *
 * The air of the room is filled from the middle, cell by cell. What the air
 * does not reach is the inside of something. Near a surface the distance is to
 * the triangles themselves, so it is good to a millimetre or so.
 */

const CELL = 0.025, LOW = 0.04, HIGH = 1.95, BIN = 0.1;
const AIR = 1, SKIN = 2;

export class RoomSolids {
  private readonly tris: Float32Array;
  private readonly nx: number; private readonly ny: number; private readonly nz: number;
  private readonly cells: Uint8Array;
  /** Cells to the nearest skin, and from inside to the nearest air; both less one. */
  private readonly near: Uint8Array;
  private readonly bx: number; private readonly by: number; private readonly bz: number;
  private readonly start: Uint32Array; private readonly list: Uint32Array;

  /** `air` is a point where somebody's head is. Nothing under four centimetres counts: that is floor. */
  constructor(meshes: readonly THREE.Mesh[], private readonly lo: THREE.Vector2, hi: THREE.Vector2, air: THREE.Vector3) {
    const found: number[] = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const at = m.geometry.getAttribute('position'), index = m.geometry.index, n = index ? index.count : at.count;
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
        const [a, b, c] = v;
        if (Math.max(a.y, b.y, c.y) < LOW || Math.min(a.y, b.y, c.y) > HIGH) continue;
        if (Math.max(a.x, b.x, c.x) < lo.x || Math.min(a.x, b.x, c.x) > hi.x || Math.max(a.z, b.z, c.z) < lo.y || Math.min(a.z, b.z, c.z) > hi.y) continue;
        found.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
    }
    this.tris = new Float32Array(found);
    this.nx = Math.ceil((hi.x - lo.x) / CELL); this.ny = Math.ceil((HIGH - LOW) / CELL); this.nz = Math.ceil((hi.y - lo.y) / CELL);
    this.cells = new Uint8Array(this.nx * this.ny * this.nz);
    this.skin();
    this.fill(air);
    this.near = this.distances();
    [this.bx, this.by, this.bz, this.start, this.list] = this.bins();
  }

  private index(x: number, y: number, z: number): number {
    const i = Math.floor((x - this.lo.x) / CELL), j = Math.floor((y - LOW) / CELL), k = Math.floor((z - this.lo.y) / CELL);
    return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : (k * this.ny + j) * this.nx + i;
  }

  private skin(): void {
    const T = this.tris;
    for (let t = 0; t < T.length; t += 9) {
      const long = Math.max(Math.hypot(T[t] - T[t + 3], T[t + 1] - T[t + 4], T[t + 2] - T[t + 5]), Math.hypot(T[t + 3] - T[t + 6], T[t + 4] - T[t + 7], T[t + 5] - T[t + 8]), Math.hypot(T[t] - T[t + 6], T[t + 1] - T[t + 7], T[t + 2] - T[t + 8]));
      const n = Math.max(1, Math.ceil(long / (CELL * 0.6)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, w = j / n, q = 1 - u - w, c = this.index(T[t] * q + T[t + 3] * u + T[t + 6] * w, T[t + 1] * q + T[t + 4] * u + T[t + 7] * w, T[t + 2] * q + T[t + 5] * u + T[t + 8] * w);
        if (c >= 0) this.cells[c] = SKIN;
      }
    }
  }

  private fill(air: THREE.Vector3): void {
    const from = this.index(air.x, air.y, air.z), C = this.cells, { nx, ny, nz } = this, row = nx, slab = nx * ny, todo = [from];
    if (from < 0 || C[from] === SKIN) throw new Error('nobody can stand here');
    C[from] = AIR;
    while (todo.length > 0) {
      const c = todo.pop()!, i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / slab);
      const go = (d: number): void => { if (C[d] === 0) { C[d] = AIR; todo.push(d); } };
      if (i > 0) go(c - 1); if (i < nx - 1) go(c + 1); if (j > 0) go(c - row); if (j < ny - 1) go(c + row); if (k > 0) go(c - slab); if (k < nz - 1) go(c + slab);
    }
  }

  /** In cells, up to twenty: out in the air to the nearest skin, and inside to the nearest air. */
  private distances(): Uint8Array {
    const { nx, ny, nz, cells: C } = this, n = C.length, slab = nx * ny, out = new Uint8Array(n).fill(255);
    const spread = (from: number, into: (c: number) => boolean): void => {
      let edge: number[] = [];
      for (let c = 0; c < n; c++) if (C[c] === from) {
        const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / slab);
        if ((i > 0 && into(c - 1)) || (i < nx - 1 && into(c + 1)) || (j > 0 && into(c - nx)) || (j < ny - 1 && into(c + nx)) || (k > 0 && into(c - slab)) || (k < nz - 1 && into(c + slab))) edge.push(c);
      }
      for (let d = 0; d < 20 && edge.length > 0; d++) {
        const next: number[] = [], go = (c: number): void => { if (into(c) && out[c] === 255) { out[c] = d; next.push(c); } };
        for (const c of edge) { const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / slab); if (i > 0) go(c - 1); if (i < nx - 1) go(c + 1); if (j > 0) go(c - nx); if (j < ny - 1) go(c + nx); if (k > 0) go(c - slab); if (k < nz - 1) go(c + slab); }
        edge = next;
      }
    };
    spread(SKIN, (c) => C[c] === AIR);
    spread(SKIN, (c) => C[c] === 0);
    return out;
  }

  private bins(): [number, number, number, Uint32Array, Uint32Array] {
    const T = this.tris, bx = Math.ceil(this.nx * CELL / BIN) + 1, by = Math.ceil(this.ny * CELL / BIN) + 1, bz = Math.ceil(this.nz * CELL / BIN) + 1, start = new Uint32Array(bx * by * bz + 1);
    const each = (f: (bin: number, t: number) => void): void => {
      const at = (x: number, o: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((x - o) / BIN)));
      for (let t = 0; t < T.length; t += 9) {
        const x0 = at(Math.min(T[t], T[t + 3], T[t + 6]), this.lo.x, bx), x1 = at(Math.max(T[t], T[t + 3], T[t + 6]), this.lo.x, bx), y0 = at(Math.min(T[t + 1], T[t + 4], T[t + 7]), LOW, by), y1 = at(Math.max(T[t + 1], T[t + 4], T[t + 7]), LOW, by), z0 = at(Math.min(T[t + 2], T[t + 5], T[t + 8]), this.lo.y, bz), z1 = at(Math.max(T[t + 2], T[t + 5], T[t + 8]), this.lo.y, bz);
        for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) f((k * by + j) * bx + i, t);
      }
    };
    each((b) => { start[b + 1]++; });
    for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
    const list = new Uint32Array(start[start.length - 1]), put = start.slice();
    each((b, t) => { list[put[b]++] = t; });
    return [bx, by, bz, start, list];
  }

  /** How far a ball reaches into something, in metres. Zero or less when it does not. */
  depth(p: THREE.Vector3, r: number): number {
    const c = this.index(p.x, p.y, p.z);
    if (c < 0) return 0;
    const kind = this.cells[c];
    // Steps along the axes are never shorter than the straight way.
    if (kind === AIR && this.near[c] * CELL / 1.75 > r + CELL) return 0;
    const reach = kind === AIR ? r : kind === SKIN ? r + CELL * 2 : (Math.min(20, this.near[c] + 2)) * CELL;
    const [d, out] = this.nearest(p, reach);
    if (kind === 0) return r + Math.min(d, reach);
    return d > reach ? 0 : out || kind === AIR ? r - d : r + d;
  }

  /** The nearest triangle, and whether the point is on the side it faces. */
  private nearest(p: THREE.Vector3, reach: number): [number, boolean] {
    const T = this.tris, at = (x: number, o: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((x - o) / BIN)));
    let best = Infinity, out = true;
    for (let k = at(p.z - reach, this.lo.y, this.bz); k <= at(p.z + reach, this.lo.y, this.bz); k++) for (let j = at(p.y - reach, LOW, this.by); j <= at(p.y + reach, LOW, this.by); j++) for (let i = at(p.x - reach, this.lo.x, this.bx); i <= at(p.x + reach, this.lo.x, this.bx); i++) {
      const b = (k * this.by + j) * this.bx + i;
      for (let q = this.start[b]; q < this.start[b + 1]; q++) {
        const t = this.list[q];
        tri.a.fromArray(T, t); tri.b.fromArray(T, t + 3); tri.c.fromArray(T, t + 6);
        const d = tri.closestPointToPoint(p, on).distanceToSquared(p);
        if (d < best) { best = d; out = tri.getNormal(face).dot(on.sub(p)) <= 0; }
      }
    }
    return [Math.sqrt(best), out];
  }

  /** From above, for looking at: what is in each column between two heights. */
  plan(): { nx: number; nz: number; full: Uint8Array } {
    const full = new Uint8Array(this.nx * this.nz);
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) for (let j = 1; j < this.ny; j++) if (this.cells[(k * this.ny + j) * this.nx + i] !== AIR) full[k * this.nx + i] = 1;
    return { nx: this.nx, nz: this.nz, full };
  }
}

const tri = new THREE.Triangle(), on = new THREE.Vector3(), face = new THREE.Vector3();
