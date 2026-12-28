import * as THREE from 'three';
import type { BoneRow } from './body';

/**
 * How far out somebody's clothes come, so that their own arms stay outside.
 *
 * A body is not a shape one can ask quickly how deep a point is in it. So it is
 * measured once, with its arms down: at every height, and all the way round, how
 * far it is from the middle to the cloth. The same for each thigh, along the
 * bone. A hand is then outside when it is further from the middle than that.
 */

type V = THREE.Vector3; type Q = THREE.Quaternion;
const ROUND = 48, STEP = 0.016;
/** A bare forearm, at the same three places. */
const BARE = [0.043, 0.038, 0.030];

/** One piece: round a line, from `lo` to `hi` along it. */
class Round {
  private readonly far: Float32Array; private readonly mid: Float32Array; private readonly rows: number; readonly lo: number;
  /** `tri` are corners, three to a triangle, with the line along y. */
  constructor(tri: Float32Array, lo: number, hi: number, centred: boolean) {
    const rows = this.rows = Math.max(2, Math.ceil((hi - lo) / STEP) + 1); this.lo = lo; this.far = new Float32Array(rows * ROUND); this.mid = new Float32Array(rows);
    const cuts: number[][] = Array.from({ length: rows }, () => []);
    for (let t = 0; t < tri.length; t += 9) {
      const y = [tri[t + 1], tri[t + 4], tri[t + 7]], from = Math.max(0, Math.ceil((Math.min(...y) - lo) / STEP)), to = Math.min(rows - 1, Math.floor((Math.max(...y) - lo) / STEP));
      for (let r = from; r <= to; r++) { const at = lo + r * STEP, cut: number[] = []; for (let k = 0; k < 3; k++) { const a = t + k * 3, b = t + ((k + 1) % 3) * 3, p = tri[a + 1] - at, q = tri[b + 1] - at; if ((p <= 0) !== (q <= 0)) { const f = p / (p - q); cut.push(tri[a] + (tri[b] - tri[a]) * f, tri[a + 2] + (tri[b + 2] - tri[a + 2]) * f); } } if (cut.length === 4) cuts[r].push(...cut); }
    }
    cuts.forEach((c, r) => {
      let near = Infinity, back = -Infinity; for (let i = 1; i < c.length; i += 2) { near = Math.min(near, c[i]); back = Math.max(back, c[i]); } const mz = this.mid[r] = centred && c.length > 0 ? (near + back) / 2 : 0;
      for (let i = 0; i < c.length; i += 4) {
        const x1 = c[i], z1 = c[i + 1] - mz, x2 = c[i + 2], z2 = c[i + 3] - mz, a1 = Math.atan2(x1, z1); let d = Math.atan2(x2, z2) - a1; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / ROUND))); for (let k = 0; k <= n; k++) { const f = k / n, x = x1 + (x2 - x1) * f, z = z1 + (z2 - z1) * f, j = r * ROUND + (Math.round((Math.atan2(x, z) / (2 * Math.PI) + 1) * ROUND) % ROUND); this.far[j] = Math.max(this.far[j], Math.hypot(x, z)); }
      }
    });
    // Where nothing was found, what is beside it.
    for (let turn = 0; turn < 4; turn++) for (let r = 0; r < rows; r++) for (let k = 0; k < ROUND; k++) { const j = r * ROUND + k; if (this.far[j] === 0) this.far[j] = Math.max(this.far[r * ROUND + (k + 1) % ROUND], this.far[r * ROUND + (k + ROUND - 1) % ROUND]) * 0.98; }
    for (let r = 1; r < rows; r++) if (cuts[r].length === 0) this.mid[r] = this.mid[r - 1];
  }
  get hi(): number { return this.lo + (this.rows - 1) * STEP; }
  /** Metres inside, and which way is out, for whoever is less than `thick` off it. */
  depth(x: number, y: number, z: number, thick: number, out: V): number {
    const v = Math.min(this.rows - 1.001, Math.max(0, (y - this.lo) / STEP)), r = Math.floor(v), f = v - r, zc = this.mid[r] * (1 - f) + this.mid[r + 1] * f, dz = z - zc, d = Math.hypot(x, dz) || 1e-4;
    const u = (Math.atan2(x, dz) / (2 * Math.PI) + 1) * ROUND, k = Math.floor(u), g = u - k, j = r * ROUND, a = k % ROUND, b = (k + 1) % ROUND, F = this.far;
    const a0 = F[j + a], b0 = F[j + b], a1 = F[j + ROUND + a], b1 = F[j + ROUND + b], under = a0 * (1 - g) + b0 * g, over = a1 * (1 - g) + b1 * g, reach = under * (1 - f) + over * f; if (d - reach > thick) return reach - d;
    // Out is along the slope of the cloth, and not only away from the middle.
    const round = ((b0 - a0) * (1 - f) + (b1 - a1) * f) * ROUND / (2 * Math.PI) / reach, up = (over - under) / STEP, sx = x / d, sz = dz / d;
    out.set(sx - sz * round, -Math.max(-0.7, Math.min(0.7, up)), sz + sx * round).normalize(); return (reach - d) * Math.max(0.5, out.x * sx + out.z * sz);
  }
}

const TRUNK = ['hips', 'spine', 'chest', 'upper'] as const;
interface Leg { round: Round; into: Q; at: V; long: number }

export class Clothes {
  private static readonly had = new WeakMap<THREE.BufferGeometry, Clothes>();
  /** Everything somebody wears, and for a bare neck nothing: measured the first time. */
  static of(wear: THREE.BufferGeometry, rows: readonly BoneRow[]): Clothes { let c = this.had.get(wear); if (!c) this.had.set(wear, c = new Clothes(wear, rows)); return c; }

  private readonly trunk: Round; private readonly legs: Leg[]; private readonly bone: number[]; private readonly rest: V[]; private readonly low: number;
  private constructor(g: THREE.BufferGeometry, rows: readonly BoneRow[]) {
    const at = (n: string): number => rows.findIndex((r) => r[0] === n), R = (n: string): V => { const r = rows[at(n)]; return new THREE.Vector3(r[2], r[3], r[4]); }, pos = g.getAttribute('position'), skin = g.getAttribute('skinIndex'), share = g.getAttribute('skinWeight'), index = g.index!;
    const main = new Uint8Array(pos.count); for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (share.getComponent(i, k) > w) { w = share.getComponent(i, k); main[i] = skin.getComponent(i, k); } }
    const body = new Set(rows.flatMap((r, i) => /^(hips|spine|chest|upper|neck|clavicle|thigh)/.test(r[0]) ? [i] : [])), pick = (good: (bone: number) => boolean, to: (v: V) => V): Float32Array => { const out: number[] = [], v = new THREE.Vector3(); for (let t = 0; t < index.count; t += 3) { const c = [0, 1, 2].map((k) => index.getX(t + k)); if (c.every((i) => good(main[i]))) for (const i of c) out.push(...to(v.fromBufferAttribute(pos, i)).toArray()); } return Float32Array.from(out); };
    this.bone = TRUNK.map(at); this.rest = TRUNK.map(R); this.low = R('thighL').y - 0.05;
    this.trunk = new Round(pick((b) => body.has(b), (v) => v), this.low - 0.06, R('armL').y + 0.02, true);
    this.legs = ['L', 'R'].map((s) => {
      const hip = R('thigh' + s), knee = R('shin' + s), long = hip.distanceTo(knee), into = new THREE.Quaternion().setFromUnitVectors(knee.clone().sub(hip).normalize(), new THREE.Vector3(0, -1, 0)), own = new Set([at('thigh' + s), at('shin' + s), at('hips')]);
      return { round: new Round(pick((b) => own.has(b), (v) => v.sub(hip).applyQuaternion(into)), -long * 1.12, -0.03, false), into, at: hip, long };
    });
    this.thigh = [at('thighL'), at('thighR')];
    // A jacket has thicker sleeves than a shirt: how thick, a quarter, half and three quarters of the way to the wrist.
    const from = R('foreR'), way = R('handR').sub(from), long = way.length(), sleeve = new Set([at('foreR'), at('twistR')]), wide: number[][] = [[], [], []], v = new THREE.Vector3(); way.divideScalar(long);
    for (let i = 0; i < pos.count; i++) if (sleeve.has(main[i])) { const u = v.fromBufferAttribute(pos, i).sub(from).dot(way), k = Math.round(u / long * 4) - 1; if (k >= 0 && k < 3 && Math.abs(u / long - (k + 1) / 4) < 0.09) wide[k].push(v.addScaledVector(way, -u).length()); }
    this.sleeve = wide.map((w, k) => { w.sort((a, c) => a - c); return Math.max(BARE[k], w[Math.floor(w.length * 0.85)] ?? 0); });
  }
  private readonly thigh: number[];
  /** Metres from the bone to the outside of the sleeve, or the skin of a bare arm. */
  readonly sleeve: readonly number[];

  private readonly back = Array.from({ length: 6 }, () => new THREE.Quaternion()); private p!: readonly V[]; private q!: readonly Q[];
  /** How the actor stands now, before anything is asked. */
  pose(p: readonly V[], q: readonly Q[]): void { this.p = p; this.q = q; this.bone.forEach((b, k) => this.back[k].copy(q[b]).conjugate()); for (const k of [0, 1]) this.back[4 + k].copy(q[this.thigh[k]]).conjugate().premultiply(this.legs[k].into); }

  /** Where a point would be with that bone as it was when they were measured. */
  private rested(k: number, point: V, out: V): void { out.copy(point).sub(this.p[this.bone[k]]).applyQuaternion(this.back[k]).add(this.rest[k]); }
  /** How deep a point is in them, and which way is out, as long as it is less than `thick` off them. */
  depth(point: V, thick: number, out: V): number {
    const { p, q } = this; let i = 0, blend = 0; this.rested(0, point, va); for (; i < 3; i++) { const over = va.y - this.rest[i + 1].y; if (over < -0.04) break; this.rested(i + 1, point, vb); if (over < 0.04) { blend = (over + 0.04) / 0.08; break; } va.copy(vb); }
    if (blend > 0) va.lerp(vb, blend);
    let deep = -1;
    if (va.y > this.low && va.y < this.trunk.hi) { deep = this.trunk.depth(va.x, va.y, va.z, thick, out); if (deep > -thick) out.applyQuaternion(q[this.bone[Math.min(3, blend > 0.5 ? i + 1 : i)]]); }
    for (const k of [0, 1]) {
      const l = this.legs[k], b = this.thigh[k]; vc.copy(point).sub(p[b]).applyQuaternion(this.back[4 + k]); if (vc.y > -0.05 || vc.y < l.round.lo) continue;
      const d = l.round.depth(vc.x, vc.y, vc.z, thick, vd); if (d > deep) { deep = d; if (d > -thick) out.copy(vd).applyQuaternion(qa.copy(this.back[4 + k]).conjugate()); }
    }
    return deep;
  }
}
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3(), qa = new THREE.Quaternion();
