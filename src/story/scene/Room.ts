import * as THREE from 'three';
import type { Place } from '../sets';

/**
 * What a camera would run into, as a coarse box of cells around the people.
 *
 * Asking a hundred thousand triangles whether a lens fits between two of them
 * takes longer than a frame. Filling this in takes a moment while the scene is
 * being fetched, and asking it takes nothing.
 */
const CELL = 0.1;
const REACH = 5.5;
const HIGH = 2.8;

export class Room {
  private readonly n = Math.ceil((REACH * 2) / CELL);
  private readonly up = Math.ceil(HIGH / CELL);
  private readonly full = new Uint8Array(this.n * this.n * this.up);
  private readonly x0: number;
  private readonly z0: number;

  constructor(place: Place) {
    const { a, driver } = place.marks;
    this.x0 = (a.x + driver.x) / 2 - REACH;
    this.z0 = (a.z + driver.z) / 2 - REACH;
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const m of place.solid) {
      const at = m.geometry.getAttribute('position'), index = m.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(at, index.getX(i + k));
        this.triangle(p[0], p[1], p[2]);
      }
    }
  }

  private triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const x1 = this.x0 + REACH * 2, z1 = this.z0 + REACH * 2;
    if (Math.min(a.y, b.y, c.y) > HIGH || Math.max(a.y, b.y, c.y) < 0.06) return;
    if (Math.min(a.x, b.x, c.x) > x1 || Math.max(a.x, b.x, c.x) < this.x0 || Math.min(a.z, b.z, c.z) > z1 || Math.max(a.z, b.z, c.z) < this.z0) return;
    const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const steps = Math.min(240, Math.ceil(long / (CELL * 0.8)));
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = steps ? i / steps : 0, v = steps ? j / steps : 0, w = 1 - u - v;
        this.mark(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v);
      }
    }
  }

  private cell(x: number, y: number, z: number): number {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL), k = Math.floor(y / CELL);
    return i < 0 || j < 0 || k < 0 || i >= this.n || j >= this.n || k >= this.up ? -1 : (k * this.n + j) * this.n + i;
  }

  private mark(x: number, y: number, z: number): void {
    const c = this.cell(x, y, z);
    if (c >= 0) this.full[c] = 1;
  }

  /** Whether a lens fits here. */
  fits(p: THREE.Vector3): boolean {
    if (p.y < 0.25) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const c = this.cell(p.x + i * CELL, p.y + k * CELL, p.z + j * CELL);
      if (c >= 0 && this.full[c]) return false;
    }
    return true;
  }

  /** Metres that can be seen from `from` towards `to`, leaving out the first and last `skip`. */
  sees(from: THREE.Vector3, to: THREE.Vector3, skip = 0.3): boolean {
    const far = from.distanceTo(to);
    for (let d = skip; d < far - skip; d += CELL * 0.6) {
      const t = d / far;
      const c = this.cell(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t);
      if (c >= 0 && this.full[c]) return false;
    }
    return true;
  }
}
