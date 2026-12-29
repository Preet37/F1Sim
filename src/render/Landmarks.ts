import * as THREE from 'three';
import type { TrackSpline } from '../track/TrackSpline';
import type { CircuitLook } from '../data/tracks/looks';
import type { Model } from './Model';
import { hash } from './Relief';
import { toWater } from './Backdrop';
import type { Design, Town } from './Town';

/**
 * The few things at each circuit that a viewer knows it by.
 *
 * All of them original shapes: the kind of thing that stands there, and never a
 * copy of a design or a name.
 */

export interface Site {
  track: TrackSpline;
  look: CircuitLook;
  night: boolean;
  low: boolean;
  /** Where houses go when there are fronts for them; without, they are drawn as plain blocks. */
  town: Town | null;
  groundAt(x: number, z: number): number;
  /** Builds one landmark, which is drawn, or left out of shot, as a whole. */
  place(name: string, make: (m: Model) => void): void;
  /** One that turns about its own z, once in so many seconds. */
  turning(name: string, x: number, y: number, z: number, yaw: number, seconds: number, make: (m: Model) => void): void;
  /** Keeps trees and houses out of a circle. */
  reserve(x: number, z: number, r: number): void;
}

/** A house or block in the round, if there are fronts for it. */
function raise(site: Site, x: number, z: number, yaw: number, w: number, d: number, h: number, design: Design, near = false): boolean {
  if (!site.town) return false;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let low = Infinity, high = -Infinity;
  for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const y = site.groundAt(x + (c * u * w + s * v * d) / 2, z + (-s * u * w + c * v * d) / 2);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  site.town.raise({ x, z, yaw, w, d, foot: low - 0.4, level: high + 0.06, h, a: hash(x, z, 51), b: hash(x, z, 52), near, shade: site.night ? 0.09 : 1, design });
  return true;
}

const pick = <T>(list: readonly T[], t: number): T => list[Math.min(list.length - 1, Math.floor(t * list.length))];

interface HouseStyle {
  walls: readonly number[]; roofs: readonly number[];
  size: readonly [number, number]; height: readonly [number, number]; pitch: number; flat?: boolean;
}

/** A knot of houses on whatever ground is there. */
function houses(site: Site, name: string, cx: number, cz: number, r: number, n: number, style: HouseStyle): void {
  site.place(name, (m) => {
    const put: { x: number; z: number; r: number }[] = [];
    for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
      const a = hash(tries, cx, 1) * 6.283, d = Math.sqrt(hash(tries, cz, 2)) * r;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const w = style.size[0] + hash(tries, 3, cx) * (style.size[1] - style.size[0]), l = w * (1.1 + hash(tries, 4, cx) * 0.6);
      if (put.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + l * 0.62)) continue;
      if (toWater(site.look, x, z) > -12) continue;
      put.push({ x, z, r: l * 0.62 });
      site.reserve(x, z, l * 0.62);
      k++;
      const h = style.height[0] + hash(tries, 5, cx) * (style.height[1] - style.height[0]);
      const yaw = Math.floor(hash(Math.floor(x / 70), Math.floor(z / 70), 6) * 4) * 0.4 + hash(tries, 7, cx) * 0.16;
      const y = Math.min(site.groundAt(x - w / 2, z - l / 2), site.groundAt(x + w / 2, z + l / 2), site.groundAt(x, z)) - 1.2;
      const wall = pick(style.walls, hash(tries, 8, cx)), roof = pick(style.roofs, hash(tries, 9, cx));
      if (raise(site, x, z, yaw, w, l, h, {
        ground: hash(tries, 6, cx) < 0.3 ? 'foot' : 'cottage', body: 'house', roof: style.flat ? 'flat' : 'gable', paint: wall, trim: 0xe9e3d4, tiles: roof,
        pitch: style.pitch * 2, tanks: style.flat,
      })) continue;
      if (style.flat) {
        m.box(x, y, z, w, h + 1.2, l, wall, yaw);
        m.box(x, y + h + 1.2, z, w * 0.5, 1.4, w * 0.4, roof, yaw);
      } else m.hall(x, y, z, w, h + 1.2, l, w * style.pitch, wall, roof, yaw);
      m.at(x, y, z, yaw, () => {
        for (let f = 0; f < Math.max(1, Math.floor(h / 2.9)); f++) for (const s of [-1, 1]) {
          for (let q = 0; q < 3; q++) {
            const zz = ((q + 0.5) / 3 - 0.5) * l * 0.9;
            m.box((s * w) / 2, 2.2 + f * 2.9, zz, 0.12, 1.3, 1, 0x2e3741);
          }
          m.box(0, 2.2 + f * 2.9, (s * l) / 2, w * 0.34, 1.3, 0.12, 0x2e3741);
        }
      });
    }
  });
}

/** Motor yachts, stern to the quay. */
function yacht(m: Model, x: number, y: number, z: number, yaw: number, len: number, k: number): void {
  const hull = pick([0xf4f5f6, 0xf4f5f6, 0xeef0f2, 0x22324e, 0xe9e4da], hash(k, 1, 31));
  m.at(x, y, z, yaw, () => {
    const w = len * 0.24, h = len * 0.12;
    // Bow toward +z, sides flared, tapering to a stem.
    const ring = (t: number, up: number): number[][] => {
      const half = (w / 2) * (t < 0.55 ? 1 : 1 - ((t - 0.55) / 0.45) ** 1.7) * (0.72 + 0.28 * up);
      const zz = (t - 0.35) * len + (t > 0.9 ? up * len * 0.05 : 0);
      return [[-half, up * h * (1 + t * 0.35) - 0.4, zz], [half, up * h * (1 + t * 0.35) - 0.4, zz]];
    };
    const T = [0, 0.3, 0.6, 0.82, 1];
    for (let i = 0; i < T.length - 1; i++) {
      const a0 = ring(T[i], 0), a1 = ring(T[i], 1), b0 = ring(T[i + 1], 0), b1 = ring(T[i + 1], 1);
      m.sheet(a0[1], b0[1], b1[1], a1[1], hull);
      m.sheet(b0[0], a0[0], a1[0], b1[0], hull);
      m.sheet(a1[0], a1[1], b1[1], b1[0], i < 1 ? 0xb08a5c : 0xeae6dc);
    }
    const s0 = ring(0, 0), s1 = ring(0, 1);
    m.sheet(s0[0], s0[1], s1[1], s1[0], hull);
    const deck = h - 0.4;
    let base = deck, long = len * 0.52, wide = w * 0.8, at = -len * 0.06;
    const decks = len > 34 ? 3 : len > 20 ? 2 : 1;
    for (let d = 0; d < decks; d++) {
      const tall = 1.9 + len * 0.012;
      m.box(0, base, at, wide, tall, long, 0xf7f7f5);
      m.box(0, base + tall * 0.38, at, wide + 0.08, tall * 0.36, long * 0.94, 0x1c2733);
      m.box(0, base + tall, at - long * 0.04, wide * 1.06, 0.16, long * 1.05, 0xffffff);
      base += tall + 0.16; long *= 0.68; wide *= 0.84; at -= len * 0.02;
    }
    m.bar([0, base, at], [0, base + len * 0.1, at - 0.4], 0.16, 0xd9dcdf);
  });
}

/** An open-sided gallery over the road: a wall on one hand, columns and the sea on the other. */
function gallery(site: Site, from: number, to: number, open: 1 | -1): void {
  const t = site.track, H = 6.6;
  site.place('gallery', (m) => {
    const at = (s: number, lat: number, y: number): number[] => {
      const i = t.indexAt(s);
      return [t.px[i] + t.nx[i] * lat, t.elevation[i] + y, t.pz[i] + t.nz[i] * lat];
    };
    const half = (s: number): number => t.width[t.indexAt(s)] / 2 + 4.2;
    const STEP = 6;
    for (let s = from; s < to; s += STEP) {
      const e = Math.min(to, s + STEP), a = half(s), b = half(e);
      // Seen from below only, so that a camera above can still see the cars.
      const under = [at(s, -a - 1, H), at(e, -b - 1, H), at(e, b + 1, H), at(s, a + 1, H)];
      const g = new THREE.BufferGeometry();
      const [p, q, r, u] = under;
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, ...r, ...p, ...r, ...u], 3));
      g.computeVertexNormals();
      if (g.getAttribute('normal').getY(0) > 0) {
        g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...r, ...q, ...p, ...u, ...r], 3));
        g.computeVertexNormals();
      }
      m.add(g, 0x8f8a80);
      m.sheet(at(s, -open * a, -1), at(e, -open * b, -1), at(e, -open * b, 2.4), at(s, -open * a, 2.4), 0x8a8478);
      m.sheet(at(s, -open * a, 2.4), at(e, -open * b, 2.4), at(e, -open * b, H), at(s, -open * a, H), 0x5d594f);
      m.sheet(at(s, open * a, H), at(e, open * b, H), at(e, open * b, H - 1.2), at(s, open * a, H - 1.2), 0xd8d0c0);
      m.sheet(at(s, open * (a + 1), H), at(e, open * (b + 1), H), at(e, open * (b + 1), H + 1), at(s, open * (a + 1), H + 1), 0xe6dfd0);
      const i = t.indexAt(s), turn = Math.atan2(t.tx[i], t.tz[i]);
      const c = at(s, open * a, -3);
      m.box(c[0], c[1], c[2], 0.9, H + 3, 0.9, 0xcfc6b4, turn);
      m.glowing(() => {
        for (const lat of [-a * 0.55, a * 0.55]) {
          const l = at(s + 1.5, lat, H - 0.12);
          m.box(l[0], l[1], l[2], 0.34, 0.06, 2.6, 0xffe2b0, turn, 3.2);
        }
      });
      const mid = at(s, -open * (a + 4), 0);
      site.reserve(mid[0], mid[2], 7);
    }
  });
}

/** A big wheel: the frame stands still and the rim goes round. */
function bigWheel(site: Site, x: number, z: number, yaw: number, r: number, cars: readonly number[], lights: boolean): void {
  const y = Math.max(site.groundAt(x, z), (site.look.water?.[0]?.level ?? -99) + 1.4), hub = y + r + 5;
  site.reserve(x, z, r * 0.8);
  site.place('wheel-legs', (m) => m.at(x, y, z, yaw, () => {
    for (const s of [-1, 1]) for (const f of [-1, 1]) m.bar([f * r * 0.42, -1, s * 5], [0, r + 5, s * 1.6], 1, 0xe8ebee, 6);
    m.bar([0, r + 5, -2.4], [0, r + 5, 2.4], 1.8, 0xd2d6da, 10);
    m.box(0, -0.5, 0, r * 0.9, 1.6, 12, 0xc9ccd0);
  }));
  site.turning('wheel', x, hub, z, yaw, 90, (m) => {
    const N = site.low ? 24 : 48, spokes = 16;
    const on = (k: number, n: number, rr: number, zz: number): number[] => [Math.cos((k / n) * 6.2832) * rr, Math.sin((k / n) * 6.2832) * rr, zz];
    for (const s of [-1.3, 1.3]) {
      for (let k = 0; k < N; k++) {
        m.bar(on(k, N, r, s), on(k + 1, N, r, s), 0.42, 0xf2f4f6, 4);
        if (!site.low) m.bar(on(k, N, r * 0.86, s), on(k + 1, N, r * 0.86, s), 0.24, 0xf2f4f6, 4);
      }
      for (let k = 0; k < spokes; k++) m.bar([0, 0, s], on(k, spokes, r, s), 0.2, 0xf2f4f6, 3);
    }
    for (let k = 0; k < spokes; k++) {
      const p = on(k + 0.5, spokes, r + 0.4, 0);
      m.ball(p[0], p[1], p[2], 1.5, cars[k % cars.length], 1.05);
    }
    if (lights) m.glowing(() => {
      for (let k = 0; k < spokes; k++) for (let q = 2; q <= 8; q++) {
        const p = on(k, spokes, (r * q) / 8, 1.55);
        m.box(p[0], p[1], p[2], 0.5, 0.5, 0.2, q % 2 ? 0x37f0c8 : 0xffffff, 0, 3.4);
      }
      for (let k = 0; k < N; k++) m.bar(on(k, N, r + 0.1, 1.6), on(k + 1, N, r + 0.1, 1.6), 0.3, 0x2fe0b8, 3, 3.2);
    });
  });
}

/** Tents and camper vans in a field. */
function camp(site: Site, cx: number, cz: number, wide: number, deep: number, n: number, yaw: number): void {
  site.reserve(cx, cz, Math.max(wide, deep) * 0.55);
  site.place('camp', (m) => {
    const cols = Math.ceil(Math.sqrt((n * wide) / deep));
    for (let k = 0; k < n; k++) {
      if (hash(k, cx, 5) < 0.16) continue;
      const u = ((k % cols) / cols - 0.5) * wide + (hash(k, cx, 1) - 0.5) * 4, v = (Math.floor(k / cols) / (n / cols) - 0.5) * deep + (hash(k, cx, 2) - 0.5) * 3;
      const x = cx + Math.cos(yaw) * u + Math.sin(yaw) * v, z = cz - Math.sin(yaw) * u + Math.cos(yaw) * v;
      const y = site.groundAt(x, z), a = yaw + (hash(k, cx, 3) - 0.5) * 0.8;
      const colour = pick([0x2f6fae, 0xc8443a, 0x3f8f5a, 0xe0a030, 0x7a5ca8, 0xd7dadd, 0x3aa0a8, 0xe07a30], hash(k, cx, 4));
      if (hash(k, cx, 6) < 0.34) {
        m.box(x, y + 0.45, z, 2.3, 2.3, 6, 0xeeefef, a);
        m.box(x, y + 1.55, z, 2.36, 0.7, 4.4, 0x39434e, a);
      } else m.hall(x, y - 0.1, z, 3, 0.25, 3.6, 1.75, colour, colour, a, 0.15);
    }
  });
}

/** Palms in a row, from one point to another. */
export const PALM_ROWS: Record<string, readonly (readonly [number, number, number, number, number])[]> = {
  // From x, z to x, z, and metres between trees.
  bahrain: [[-300, -60, -300, 400, 24], [-420, -420, -452, 560, 30], [-236, -420, -120, -420, 17]],
};

/** The same beside the road: from, to, side, metres off it, and metres between trees. */
export const PALM_AVENUES: Record<string, readonly (readonly [number, number, 1 | -1, number, number])[]> = {
  jeddah: [[2560, 5400, -1, 25, 15], [600, 2230, -1, 25, 15]],
  monaco: [[2220, 2960, 1, 17, 13]],
};

const SLATE: HouseStyle = { walls: [0xe9e4d8, 0xd8cdb8, 0xb9a48a, 0xf0ede4], roofs: [0x4a4f57, 0x3f444c, 0x5a5650], size: [8, 12], height: [5, 7], pitch: 0.5 };
const CHALET: HouseStyle = { walls: [0xf1ece0, 0xe6dcc6, 0xb58a5c, 0xf4efe6], roofs: [0x6b4a34, 0x7a3f30, 0x59483c], size: [9, 14], height: [5, 7.5], pitch: 0.36 };
const HILL_TOWN: HouseStyle = { walls: [0xc97a52, 0xe0b05a, 0x5f9fb5, 0xd9d2c4, 0xb8604a, 0x7fae7a, 0xe6d6a8, 0xc58aa0], roofs: [0x9a9488, 0xb06a4a, 0x7d7f82], size: [6, 9], height: [5.5, 9.5], pitch: 0.3, flat: true };
const SEASIDE: HouseStyle = { walls: [0xe6ddcc, 0xd6c9b0, 0xb0694c, 0xf0ece2], roofs: [0xa85238, 0x8a4632, 0x55504c], size: [8, 12], height: [5, 9], pitch: 0.55 };
const JAPAN: HouseStyle = { walls: [0xe8e4da, 0xd9d2c4, 0xc7c2b8], roofs: [0x46505c, 0x5c6470, 0x3b4048], size: [8, 12], height: [4.5, 6.5], pitch: 0.34 };

export const LANDMARKS: Record<string, (site: Site) => void> = {
  monaco(site) {
    gallery(site, 1610, 1910, 1);
    const level = site.look.water![0].level;
    // Berths along the harbour wall, and a few boats lying off.
    site.place('yachts-north', (m) => {
      const row = [[-196, 71], [-43, 48], [68, 54], [176, 39]];
      let k = 0;
      for (let i = 0; i < 3; i++) {
        const [ax, az] = row[i], [bx, bz] = row[i + 1], len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az) - Math.PI / 2;
        for (let d = 0; d < len; d += 11.5) {
          const size = 20 + hash(k, 3, 3) * 22, t = d / len;
          yacht(m, ax + (bx - ax) * t + Math.sin(yaw) * size * 0.4, level, az + (bz - az) * t + Math.cos(yaw) * size * 0.4, yaw, size, k++);
        }
      }
    });
    site.place('yachts-west', (m) => {
      const row = [[-247, 166], [-212, 252], [-203, 306], [-212, 384]];
      let k = 60;
      for (let i = 0; i < 3; i++) {
        const [ax, az] = row[i], [bx, bz] = row[i + 1], len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
        for (let d = 4; d < len; d += 11) {
          const size = 17 + hash(k, 3, 3) * 17, t = d / len;
          yacht(m, ax + (bx - ax) * t + Math.sin(yaw) * size * 0.4, level, az + (bz - az) * t + Math.cos(yaw) * size * 0.4, yaw, size, k++);
        }
      }
    });
    site.place('yachts-sea', (m) => {
      const lie = [[120, 330, 44], [330, 210, 62], [20, 480, 38], [520, 90, 74], [640, -210, 52], [260, 640, 58], [800, -520, 66], [60, 210, 30], [200, 170, 26]];
      lie.forEach(([x, z, len], k) => yacht(m, x, level, z, 0.7 + hash(k, 8, 8) * 0.8, len, k + 120));
    });
    // The rock above the harbour, with the old palace on it.
    const px = -545, pz = 300, py = site.groundAt(px, pz) - 6;
    site.reserve(px, pz, 58);
    site.place('palace', (m) => m.at(px, py, pz, 0.5, () => {
      const stone = 0xe9d9b8, tiles = 0xb0603f;
      m.box(0, 0, 0, 30, 20, 72, stone);
      m.box(0, 20, 0, 31.5, 1.2, 73.5, 0xd8c59e);
      for (let k = 0; k < 18; k++) m.box(15.4, 21.2, (k / 17 - 0.5) * 71, 0.9, 1.6, 2.2, stone);
      for (const [x, z, h] of [[13, -34, 32], [13, 34, 28], [-12, -10, 36], [13, 6, 26]]) {
        m.box(x, 0, z, 9, h, 9, stone);
        m.box(x, h, z, 10.4, 1.4, 10.4, 0xd8c59e);
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]) m.box(x + u * 4.6, h + 1.4, z + v * 4.6, 1.3, 1.6, 1.3, stone);
      }
      for (let f = 0; f < 3; f++) for (let k = 0; k < 13; k++) m.box(15.1, 4 + f * 5.2, (k / 12 - 0.5) * 62, 0.3, 2.6, 1.5, 0x4a4438);
      m.hall(-14, 0, 24, 18, 15, 34, 5, stone, tiles);
      m.bar([-12, 36, -10], [-12, 47, -10], 0.3, 0xe8e8e8);
      m.box(-12, 43.4, -8.2, 0.1, 1.5, 3.4, 0xc8102e);
      m.box(-12, 41.9, -8.2, 0.1, 1.5, 3.4, 0xffffff);
    }));
    // The grand old gaming house: twin turrets and copper roofs.
    const cx = 292, cz = -262, cy = site.groundAt(cx, cz) - 1.5;
    site.reserve(cx, cz, 30);
    site.place('belle-epoque', (m) => m.at(cx, cy, cz, -0.75, () => {
      const wall = 0xf0dfb8, trim = 0xfff6e0, copper = 0x5f9c86;
      m.box(0, 0, 0, 22, 15, 52, wall);
      m.box(0, 15, 0, 23.4, 1.1, 53.4, trim);
      m.add(new THREE.CylinderGeometry(6, 11.6, 7, 4, 1), copper, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, 19.6, 0));
      for (const s of [-1, 1]) {
        m.box(9, 0, s * 15, 8, 24, 8, wall);
        m.box(9, 24, s * 15, 9.2, 1, 9.2, trim);
        m.drum(9, 25, s * 15, 3.6, 3.2, 3.2, trim, 8);
        m.ball(9, 28.2, s * 15, 3.7, copper, 1.25);
        m.bar([9, 32, s * 15], [9, 37, s * 15], 0.35, 0xd8b04a);
        m.box(-3, 15, s * 21, 14, 5, 9, copper);
      }
      for (let k = 0; k < 9; k++) for (let f = 0; f < 2; f++) m.box(11.1, 2 + f * 6.4, (k / 8 - 0.5) * 46, 0.3, 4.2, 2.2, 0x3d4650);
      for (let k = 0; k < 6; k++) m.drum(12.6, 0, (k / 5 - 0.5) * 18, 0.6, 0.5, 7, trim, 8);
      m.box(12.4, 7, 0, 3, 0.9, 21, trim);
    }));
    // Apartment towers up the hillside.
    site.place('towers', (m) => {
      const spots: [number, number, number, number][] = [[60, -260, 58, 0.2], [-40, -190, 46, 0.6], [-180, -170, 64, 0.1], [130, -470, 70, 0.5], [-330, -120, 52, 0.3], [260, -560, 60, 0.9], [430, -560, 44, 0.4]];
      for (const [x, z, h, yaw] of spots) {
        site.reserve(x, z, 19);
        const y = site.groundAt(x, z) - 5;
        if (raise(site, x, z, yaw, 18, 26, h - 6, {
          ground: 'glazed', body: 'flats', top: 'glazed', roof: 'flat', paint: pick([0xece6d8, 0xe2d5bd, 0xf2efe8], hash(x, z, 1)), trim: 0xfaf7ee, balconies: 'solid', often: 0.85, setback: 2,
        }, true)) continue;
        m.box(x, y, z, 18, h, 26, pick([0xece6d8, 0xe2d5bd, 0xf2efe8], hash(x, z, 1)), yaw);
        for (let f = 4; f < h - 3; f += 3.4) m.box(x, y + f, z, 20.4, 0.9, 28.4, 0xfaf7ee, yaw);
        for (let f = 5.2; f < h - 3; f += 3.4) m.box(x, y + f, z, 18.3, 1.8, 26.3, 0x55636f, yaw);
      }
    });
  },

  jeddah(site) {
    bigWheel(site, -52, 660, 0.3, 33, [0xf2f4f6, 0x35d8b4], true);
    // The jet: a column of lit water standing out of the sea.
    site.place('water-jet', (m) => m.glowing(() => {
      const x = -470, z = 330;
      for (let k = 0; k < 9; k++) {
        const t = k / 9;
        m.drum(x + t * t * 16, 170 * t - 2, z, 1.6 + t * 7, 1.6 + (t + 0.11) * 8, 19.5, 0xbfd6ea, 9, 1.5 * (1 - t * 0.8));
      }
    }));
    const mx = -262, mz = 20, level = site.look.water![0].level;
    // A white mosque on piles over the water.
    site.place('mosque', (m) => m.at(mx, level, mz, 0.35, () => {
      const white = 0xf2efe6;
      for (const u of [-14, 0, 14]) for (const v of [-14, 0, 14]) m.drum(u, -3, v, 1, 1, 6, 0xd8d3c6, 6);
      m.box(0, 3, 0, 40, 1.4, 40, 0xdcd7ca);
      m.box(0, 4.4, 0, 27, 9, 27, white);
      m.box(0, 13.4, 0, 28.4, 0.9, 28.4, 0xffffff);
      m.drum(0, 14.3, 0, 8.6, 8.2, 3, white, 16);
      m.ball(0, 17.2, 0, 8.2, 0xe6ebe8, 1.05);
      for (const [u, v] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) m.ball(u, 14.2, v, 3, 0xe6ebe8, 1.1);
      m.drum(17, 4.4, -17, 2.1, 1.5, 34, white, 8);
      m.drum(17, 26, -17, 2.9, 2.9, 0.9, 0xffffff, 8);
      m.drum(17, 38.4, -17, 1.6, 0.1, 6.5, 0xe6ebe8, 8);
      m.glowing(() => {
        for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
          m.box(s * 13.6, 5.6, (k / 5 - 0.5) * 21, 0.2, 5.4, 1.7, 0xffc878, 0, 1.7);
          m.box((k / 5 - 0.5) * 21, 5.6, s * 13.6, 1.7, 5.4, 0.2, 0xffc878, 0, 1.7);
        }
        m.drum(17, 25.2, -17, 2.4, 2.4, 0.7, 0x7dffd2, 8, 2.6);
        m.drum(0, 14.4, 0, 8.9, 8.9, 0.35, 0xffd89a, 16, 2.4);
      });
    }));
    // Tall towers across the lagoon, each lit its own way.
    site.place('towers', (m) => {
      const list: [number, number, number, number, number][] = [[430, -930, 118, 0x2bd4ff, 0], [470, -420, 96, 0xffc070, 1], [560, -180, 150, 0xffffff, 2], [430, 470, 88, 0x9dff9a, 0], [610, 250, 112, 0xff9a5a, 1], [360, -1420, 76, 0xffffff, 2]];
      for (const [x, z, h, lamp, kind] of list) {
        site.reserve(x, z, 24);
        const y = site.groundAt(x, z) - 2, seg = site.low ? 8 : 18, floors = Math.floor(h / 4);
        for (let f = 0; f < floors; f++) {
          const t = f / floors, w = kind === 0 ? 14 - t * 7 : kind === 1 ? 11 + Math.sin(t * 3.1) * 4 : 12 - t * t * 9;
          const g = new THREE.CylinderGeometry(w, w, 2.6, kind === 1 ? seg : 4);
          m.add(g, 0x1f2a36, new THREE.Matrix4().makeRotationY(kind === 2 ? t * 1.2 : 0.4).setPosition(x, y + f * 4 + 1.3, z));
          m.glowing(() => m.add(new THREE.CylinderGeometry(w * 1.01, w * 1.01, 1.2, kind === 1 ? seg : 4, 1, true), hash(f, x, 3) > 0.25 ? 0xffd9a8 : 0x4a5560,
            new THREE.Matrix4().makeRotationY(kind === 2 ? t * 1.2 : 0.4).setPosition(x, y + f * 4 + 3.2, z), 0.75));
        }
        m.glowing(() => { m.drum(x, y + h, z, 1.4, 0.3, h * 0.12, lamp, 6, 2.4); m.box(x, y + h * 1.12, z, 1, 1, 1, 0xff3020, 0, 4); });
      }
    });
    site.place('boats', (m) => [[-250, 620, 40], [-330, 760, 28], [-230, 430, 34], [-390, -160, 46], [220, -480, 24], [260, -160, 30], [300, -760, 26]]
      .forEach(([x, z, len], k) => yacht(m, x, level, z, 0.4 + k, len, k + 200)));
  },

  bahrain(site) {
    // The round tower at the end of the straight, wider at the top than the foot.
    const x = -262, z = -372, y = site.groundAt(x, z) - 0.6;
    site.reserve(x, z, 24);
    site.place('tower', (m) => m.at(x, y, z, 0, () => {
      const S = site.low ? 14 : 28, sand = 0xe7d9bd;
      m.drum(0, 0, 0, 17, 16, 5.2, sand, S);
      for (let f = 0; f < 8; f++) {
        const r = 8.6 + f * f * 0.11 + f * 0.28, yy = 5.2 + f * 3.7;
        m.drum(0, yy, 0, r, r + 0.3, 1.5, sand, S);
        m.drum(0, yy + 1.5, 0, r - 0.5, r - 0.2, 2.2, 0x24323e, S);
        m.glowing(() => m.add(new THREE.CylinderGeometry(r - 0.1, r - 0.4, 1.5, S, 1, true), 0xffd49a, new THREE.Matrix4().makeTranslation(0, yy + 2.6, 0), f % 3 === 1 ? 0.9 : 0.5));
      }
      m.drum(0, 34.8, 0, 17.6, 18.4, 1.1, sand, S);
      m.drum(0, 35.9, 0, 12, 1.2, 7.5, 0xf2ead8, S);
      m.bar([0, 43, 0], [0, 56, 0], 0.5, 0xd9d9d9);
      m.glowing(() => { m.drum(0, 34.5, 0, 18, 18, 0.4, 0xff4a3a, S, 2.6); m.box(0, 56, 0, 0.9, 0.9, 0.9, 0xff3020, 0, 5); });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 6.283;
        m.bar([Math.cos(a) * 16.6, 5, Math.sin(a) * 16.6], [Math.cos(a) * 17.6, 35, Math.sin(a) * 17.6], 0.55, 0xf2ead8, 5);
      }
    }));
    // Tents of the fan village, lit from inside.
    site.place('fan-tents', (m) => {
      for (let k = 0; k < 14; k++) {
        const tx = 88 + (k % 7) * 19, tz = 284 + Math.floor(k / 7) * 24, ty = site.groundAt(tx, tz);
        m.add(new THREE.ConeGeometry(9.4, 6.4, 4), 0xf0e6d0, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(tx, ty + 7, tz));
        m.glowing(() => m.box(tx, ty + 0.2, tz, 10.5, 3.7, 10.5, 0xffb868, 0, 0.75));
      }
      site.reserve(146, 296, 72);
    });
    // Flares burning off gas, far out in the desert.
    site.place('flares', (m) => {
      for (const [fx, fz, h] of [[980, -420, 44], [1040, -300, 36], [760, 1050, 40], [-1050, 520, 42]]) {
        const fy = site.groundAt(fx, fz);
        m.bar([fx, fy, fz], [fx, fy + h, fz], 1.6, 0x4a4238, 6);
        m.glowing(() => { m.ball(fx + 1.5, fy + h + 4, fz, 3.6, 0xff8a30, 2.1, 4.5); m.ball(fx + 3, fy + h + 9, fz, 2.2, 0xffc060, 2, 4); });
      }
    });
  },

  silverstone(site) {
    // An old airfield: what is left of its runway, its hangars and a wind sock.
    site.place('runway', (m) => {
      const lay = (ax: number, az: number, bx: number, bz: number, half: number): void => {
        const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 9), nx = -(bz - az) / len, nz = (bx - ax) / len;
        const p = (t: number, s: number): number[] => {
          const x = ax + (bx - ax) * t + nx * s, z = az + (bz - az) * t + nz * s;
          return [x, site.groundAt(x, z) + 0.12, z];
        };
        const grey = [0x8d8d86, 0x84857f, 0x95948c];
        for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) {
          const s0 = (c / 4 - 0.5) * 2 * half, s1 = ((c + 1) / 4 - 0.5) * 2 * half;
          m.sheet(p(k / n, s0), p((k + 1) / n, s0), p((k + 1) / n, s1), p(k / n, s1), grey[Math.floor(hash(k, c, ax) * 3)]);
        }
        for (let k = 1; k < n; k += 4) m.sheet(p(k / n, -0.6), p((k + 2) / n, -0.6), p((k + 2) / n, 0.6), p(k / n, 0.6), 0xe4e4dd);
        for (let k = 0; k <= 8; k++) site.reserve(ax + ((bx - ax) * k) / 8, az + ((bz - az) * k) / 8, half + 14);
      };
      lay(-330, 380, 210, 215, 19);
      lay(-120, 180, 20, 640, 13);
    });
    site.place('hangars', (m) => {
      for (const [x, z, yaw] of [[-40, -300, 0.3], [6, -286, 0.3], [52, -272, 0.3], [98, -258, 0.3]]) {
        const y = site.groundAt(x, z) - 0.5;
        site.reserve(x, z, 28);
        m.at(x, y, z, yaw, () => {
          const roof = new THREE.CylinderGeometry(19, 19, 44, 14, 1, false, 0, Math.PI);
          m.add(roof, 0x7f8c80, new THREE.Matrix4().makeScale(1, 0.62, 1).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).setPosition(0, 3.5, 0));
          m.box(0, 0, 0, 37.6, 3.8, 43.6, 0x9aa296);
          for (let k = 0; k < 6; k++) m.box((k - 2.5) * 5, 0, 22, 4.7, 7.6 - Math.abs(k - 2.5) * 0.7, 0.5, k % 2 ? 0x4f6a86 : 0x5b7690);
        });
      }
      const sx = -92, sz = -240, sy = site.groundAt(sx, sz);
      m.bar([sx, sy, sz], [sx, sy + 9, sz], 0.22, 0xf0f0f0);
      for (let k = 0; k < 4; k++) m.bar([sx + k * 1.1, sy + 8.8 - k * 0.14, sz], [sx + (k + 1) * 1.1, sy + 8.66 - k * 0.14, sz], 1.05 - k * 0.16, k % 2 ? 0xffffff : 0xe8641a, 8);
    });
    camp(site, 640, 330, 190, 240, 260, 0.2);
    camp(site, -700, 40, 170, 220, 220, 0.4);
    camp(site, 150, -930, 260, 110, 190, 0.05);
    houses(site, 'village', -640, -640, 110, 30, { ...SLATE, walls: [0xc9b48a, 0xb8794f, 0xd8c9a4, 0xa9643f] });
    church(site, -600, -600, 0xc4b189, 0x5a5f66, 34, false);
    // Wind turbines on the skyline.
    for (const [k, [x, z]] of [[980, -620], [1120, -420], [1060, 20], [1180, 330], [-1120, 620]].entries()) turbine(site, x, z, 66, 9 + k);
  },

  redbullring(site) {
    // A pair of great horns in rusted steel, meeting over the meadow.
    const x = 250, z = 215, y = site.groundAt(x, z) - 1;
    site.reserve(x, z, 34);
    site.place('horns', (m) => m.at(x, y, z, 0.35, () => {
      const N = site.low ? 9 : 16;
      for (const s of [-1, 1]) {
        const p = (t: number): number[] => [s * (24 - 23 * t ** 1.35), 26 * Math.sin(t * 1.57) ** 0.8, Math.sin(t * 3.1) * 3 * s];
        for (let k = 0; k < N; k++) m.bar(p(k / N), p((k + 1) / N), 4.8 * (1 - (k / N) * 0.8), k % 2 ? 0x8a4a2c : 0x9c5835, site.low ? 6 : 10);
        m.drum(s * 24, -1, 0, 5, 4, 2.4, 0xa9a7a0, 12);
      }
      m.ball(0, 27, 0, 2.2, 0xe0a83a);
    }));
    houses(site, 'chalets-north', -120, -560, 150, 26, CHALET);
    houses(site, 'chalets-west', -640, 130, 120, 18, CHALET);
    houses(site, 'chalets-south', 420, 700, 150, 28, CHALET);
    church(site, 380, 640, 0xf2ede2, 0x6d8f7c, 36, true);
    // Hay, cut and rolled.
    site.place('hay', (m) => {
      for (let k = 0; k < 46; k++) {
        const hx = 60 + hash(k, 1, 2) * 440, hz = 90 + hash(k, 2, 2) * 180;
        if (Math.hypot(hx - x, hz - z) < 30) continue;
        m.add(new THREE.CylinderGeometry(0.85, 0.85, 1.4, 10), 0xc9b06a, new THREE.Matrix4().makeRotationZ(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationX(k)).setPosition(hx, site.groundAt(hx, hz) + 0.8, hz));
      }
    });
    // A cable car up the mountain.
    site.place('cable-car', (m) => {
      const a = [-470, -470], b = [-980, -1040], top = (t: number): number[] => {
        const cx = a[0] + (b[0] - a[0]) * t, cz = a[1] + (b[1] - a[1]) * t;
        return [cx, site.groundAt(cx, cz) + 24, cz];
      };
      for (let k = 0; k < 7; k++) {
        const p = top(k / 7), q = top((k + 1) / 7);
        m.bar([p[0], p[1] - 26, p[2]], p, 1, 0x8f979e, 5);
        m.bar(p, q, 0.28, 0x3a3f45, 3);
        const g = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 3.6, (p[2] + q[2]) / 2];
        m.box(g[0], g[1], g[2], 2.8, 2.6, 2.8, 0xd42a2f);
      }
    });
  },

  spa(site) {
    houses(site, 'village-valley', 330, -960, 120, 30, SLATE);
    houses(site, 'village-west', -430, -330, 110, 26, SLATE);
    houses(site, 'hamlet', -560, -1330, 70, 12, SLATE);
    church(site, 300, -930, 0xb8a88c, 0x3f444c, 38, false);
    // An old timbered inn on the way down the hill.
    const x = -250, z = -1370, y = site.groundAt(x, z) - 1;
    site.reserve(x, z, 24);
    site.place('inn', (m) => m.at(x, y, z, 0.6, () => {
      m.hall(0, 0, 0, 15, 11, 34, 8, 0xf2ede0, 0x3f444c);
      for (const s of [-1, 1]) for (let k = 0; k <= 9; k++) m.box(s * 7.6, 4, (k / 9 - 0.5) * 33.4, 0.25, 7, 0.5, 0x4a3626);
      for (const s of [-1, 1]) for (const h of [4, 7.4, 10.8]) m.box(s * 7.6, h, 0, 0.25, 0.45, 33.8, 0x4a3626);
      for (const s of [-1, 1]) for (let f = 0; f < 3; f++) for (let k = 0; k < 8; k++) m.box(s * 7.55, 1.2 + f * 3.4, ((k + 0.5) / 8 - 0.5) * 32, 0.2, 1.7, 1.3, 0x3a4652);
      m.box(2, 17, 9, 1.6, 4, 1.6, 0x9a5a44);
    }));
    // The stream at the bottom of the hill.
    site.place('stream', (m) => {
      const run: [number, number][] = [[-20, -1010], [-60, -960], [-120, -930], [-190, -880], [-250, -800], [-300, -700]];
      for (let i = 0; i < run.length - 1; i++) for (let k = 0; k < 8; k++) {
        const p = (t: number, s: number): number[] => {
          const px = run[i][0] + (run[i + 1][0] - run[i][0]) * t, pz = run[i][1] + (run[i + 1][1] - run[i][1]) * t + s;
          return [px, site.groundAt(px, pz) + 0.14, pz];
        };
        m.sheet(p(k / 8, -2.4), p((k + 1) / 8, -2.4), p((k + 1) / 8, 2.4), p(k / 8, 2.4), 0x3d5560);
      }
    });
  },

  zandvoort(site) {
    houses(site, 'town', -230, 700, 190, 64, SEASIDE);
    houses(site, 'town-east', 120, 620, 120, 30, SEASIDE);
    // Flats along the front.
    site.place('flats', (m) => {
      for (const [x, z, h, yaw] of [[-560, 420, 30, 0.1], [-590, 520, 38, 0.1], [-600, 640, 26, 0.1], [-520, 760, 44, 0.3]]) {
        site.reserve(x, z, 30);
        const y = site.groundAt(x, z) - 4;
        if (raise(site, x, z, yaw, 15, 52, h - 4, { ground: 'glazed', body: 'flats', roof: 'flat', paint: 0xe9e5da, trim: 0xfaf8f2, balconies: 'solid', often: 0.9 })) continue;
        m.box(x, y, z, 15, h, 52, 0xe9e5da, yaw);
        for (let f = 5; f < h - 1; f += 3.2) { m.box(x, y + f, z, 16.6, 0.8, 52.6, 0xfaf8f2, yaw); m.box(x, y + f + 1, z, 15.3, 1.7, 50, 0x5d6f7d, yaw); }
      }
    });
    lighthouse(site, -600, 250, 40);
    // A windmill on the inland side.
    const x = 610, z = -330, y = site.groundAt(x, z) - 0.8;
    site.reserve(x, z, 20);
    site.place('mill', (m) => m.at(x, y, z, 0, () => {
      m.drum(0, 0, 0, 6.6, 5.6, 7, 0x9c5a40, 8);
      m.drum(0, 7, 0, 8.2, 8.2, 0.5, 0x5a4432, 8);
      for (let k = 0; k < 16; k++) m.box(Math.cos(k * 0.3927) * 7.9, 7.5, Math.sin(k * 0.3927) * 7.9, 0.14, 1, 0.14, 0xeeeade);
      m.drum(0, 7.4, 0, 5.4, 3.5, 11.5, 0x4c5a48, 8);
      m.ball(0, 19, 0, 3.9, 0x6a5a48, 0.95);
      m.bar([0, 20, 0], [-5.4, 20, -3], 0.7, 0x4a3a2c, 6);
    }));
    site.turning('mill-sails', x - 5.4, y + 20, z - 3, -2.08, 14, (m) => {
      for (let k = 0; k < 4; k++) m.add(new THREE.BoxGeometry(0.4, 13, 0.4), 0x5a3a28, new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2).multiply(new THREE.Matrix4().makeTranslation(0, 6.5, 0)))
        .add(new THREE.BoxGeometry(2.3, 10.4, 0.12), 0xe9e2d0, new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2).multiply(new THREE.Matrix4().makeTranslation(1.2, 7.4, 0)));
    });
    // A row of beach huts, and turbines out at sea.
    site.place('beach-huts', (m) => {
      for (let k = 0; k < 34; k++) {
        const hz = -420 + k * 9, hx = -716 + Math.sin(k * 0.4) * 4;
        m.hall(hx, site.groundAt(hx, hz) - 0.2, hz, 3.4, 2.4, 3, 1.2, pick([0xf4f4f0, 0x3f7fae, 0xd9503a, 0xf0c84a], hash(k, 4, 4)), 0xe9e6de, Math.PI / 2, 0.2);
      }
    });
    for (let k = 0; k < 6; k++) turbine(site, -1560 - (k % 2) * 130, -760 + k * 230, 74, 8 + k);
  },

  monza(site) {
    oldBanking(site);
    // A long pale villa in the park.
    const x = 330, z = 640, y = site.groundAt(x, z) - 0.6;
    site.reserve(x, z, 60);
    site.place('villa', (m) => m.at(x, y, z, 1.2, () => {
      const wall = 0xe8d5a8, trim = 0xf4ead0;
      m.box(0, 0, 0, 22, 17, 46, wall);
      m.box(0, 17, 0, 23.4, 1, 47.4, trim);
      m.box(0, 18, 0, 14, 4.4, 20, wall);
      for (const s of [-1, 1]) { m.box(-8, 0, s * 50, 16, 11, 56, wall); m.box(-8, 11, s * 50, 17, 0.8, 57, trim); }
      for (let f = 0; f < 3; f++) for (let k = 0; k < 9; k++) m.box(-11.1, 2 + f * 5.2, (k / 8 - 0.5) * 40, 0.3, 3, 1.6, 0x4a4a44);
    }));
    houses(site, 'cascina', 420, 160, 60, 9, { ...SEASIDE, walls: [0xd9b27a, 0xc98f5a, 0xe4cfa0], size: [10, 15] });
  },

  suzuka(site) {
    bigWheel(site, 398, -322, 0.5, 27, [0xe23b4a, 0xf5c518, 0x2f7fd0, 0x3aa86a, 0xf08a2a, 0x8a5cc0], false);
    // A white wooden coaster beside it.
    site.reserve(610, -300, 70);
    site.reserve(520, -360, 50);
    site.place('coaster', (m) => {
      const N = site.low ? 64 : 120;
      const p = (k: number): number[] => {
        const a = (k / N) * 6.2832, cx = 575 + Math.cos(a) * 82, cz = -330 + Math.sin(a) * 38 + Math.cos(a * 2) * 9;
        return [cx, site.groundAt(cx, cz) + 11 + 10 * Math.sin(a * 3 + 0.7) + 3.5 * Math.sin(a * 5), cz];
      };
      for (let k = 0; k < N; k++) {
        const a = p(k), b = p(k + 1);
        for (const s of [-0.8, 0.8]) m.bar([a[0], a[1] + 0.1, a[2] + s], [b[0], b[1] + 0.1, b[2] + s], 0.34, 0xd8323a, 4);
        if (k % 2) continue;
        const g = site.groundAt(a[0], a[2]);
        for (const s of [-1.6, 1.6]) m.bar([a[0], g - 0.5, a[2] + s * 1.5], [a[0], a[1], a[2] + s * 0.6], 0.26, 0xf2f2ee, 3);
        const q = p(k + 2);
        m.bar([a[0], g, a[2]], [q[0], q[1], q[2]], 0.18, 0xf2f2ee, 3);
      }
    });
    houses(site, 'town', 330, 640, 170, 40, JAPAN);
    houses(site, 'farms', -760, 250, 150, 20, JAPAN);
    // Glass houses and rice in the flat ground.
    site.place('fields', (m) => {
      for (let k = 0; k < 10; k++) {
        const x = -330 + (k % 5) * 34, z = 330 + Math.floor(k / 5) * 62, y = site.groundAt(x, z);
        const roof = new THREE.CylinderGeometry(4.4, 4.4, 46, 10, 1, false, 0, Math.PI);
        m.add(roof, 0xdfe8ea, new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).setPosition(x, y, z));
      }
      site.reserve(-262, 360, 100);
    });
  },

  cota(site) {
    // The observation tower: a stair, a round deck, and a veil of red tubes.
    const x = -352, z = 34, y = site.groundAt(x, z) - 0.6;
    site.reserve(x, z, 30);
    site.place('tower', (m) => m.at(x, y, z, 2.4, () => {
      const red = 0xd0252c, H = 68;
      for (const [u, v] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) m.bar([u, 0, v], [u, H, v], 0.8, 0xeef0f2, 6);
      m.box(0, 0, 0, 4, H, 4, 0xc8ccd0);
      for (let h = 0; h < H - 4; h += 4.25) {
        m.bar([-3.4, h, -3.4], [3.4, h + 2.1, -3.4], 0.35, 0xeef0f2, 4);
        m.bar([3.4, h + 2.1, 3.4], [-3.4, h + 4.2, 3.4], 0.35, 0xeef0f2, 4);
        m.box(0, h, 0, 7.4, 0.25, 7.4, 0xb4b9be);
      }
      const S = site.low ? 14 : 28;
      m.drum(0, H, 0, 9.6, 10.6, 1.5, 0xf4f5f6, S);
      m.drum(0, H + 1.5, 0, 10.4, 10.4, 1.3, 0x8fa3b2, S);
      m.drum(0, H + 8, 0, 11.2, 9, 1.2, 0xf4f5f6, S);
      m.bar([0, H + 1, 0], [0, H + 8, 0], 3, 0xeef0f2, 8);
      // The veil: over the roof, down the back, and spread out along the ground.
      const n = site.low ? 11 : 19;
      for (let k = 0; k < n; k++) {
        const s = (k / (n - 1) - 0.5) * 2;
        const pts = [[10.4, H + 7.4 - Math.abs(s) * 2, s * 6.4], [2, H + 11.5 - Math.abs(s) * 3, s * 7.6], [-9.5, H + 6.5, s * 7.2], [-10.6, H * 0.62, s * 6], [-10.4, H * 0.3, s * 7.4], [-15, 9, s * 15], [-24 + Math.abs(s) * 6, -0.5, s * 26]];
        for (let q = 0; q < pts.length - 1; q++) m.bar(pts[q], pts[q + 1], 0.55, red, 5);
      }
    }));
    // The open-air theatre at its foot.
    site.place('amphitheatre', (m) => {
      const ax = -300, az = 60;
      const ay = site.groundAt(ax, az);
      m.hall(ax, ay, az, 22, 12, 14, 3, 0x39424c, 0xe9ecef, 0.9);
      site.reserve(ax, az, 20);
    });
    waterTower(site, 560, 60, 38);
    waterTower(site, -640, 640, 34);
    houses(site, 'ranch', 330, 380, 80, 8, { walls: [0xa23a2e, 0xe6e0d2, 0x9a4a3a], roofs: [0x9aa0a4, 0x6d7276], size: [10, 16], height: [5, 7], pitch: 0.42 });
    houses(site, 'estate', -900, 560, 150, 24, { walls: [0xd9c3a0, 0xc9a98a, 0xe6dcc8], roofs: [0x7a6a5c, 0x5f5a55], size: [11, 15], height: [4, 6], pitch: 0.4 });
    // One very large flag, in the colours of the place but nobody's flag.
    site.place('mast', (m) => {
      const fx = -470, fz = 470, fy = site.groundAt(fx, fz);
      m.bar([fx, fy, fz], [fx, fy + 46, fz], 0.7, 0xeef0f2, 8);
      m.box(fx + 3.2, fy + 32, fz, 6, 13, 0.12, 0x203f86);
      for (let k = 0; k < 4; k++) for (let q = 0; q < 2; q++) {
        const u = 6.4 + k * 3.4, wave = Math.sin(k * 1.1) * 0.7, next = Math.sin((k + 1) * 1.1) * 0.7;
        m.sheet([fx + u, fy + 32 + q * 6.5, fz + wave], [fx + u + 3.4, fy + 32 + q * 6.5, fz + next], [fx + u + 3.4, fy + 38.5 + q * 6.5, fz + next], [fx + u, fy + 38.5 + q * 6.5, fz + wave], q ? 0xf4f4f2 : 0xc22433);
      }
    });
  },

  interlagos(site) {
    houses(site, 'hill-west', -560, 250, 170, 120, HILL_TOWN);
    houses(site, 'hill-north', -430, -520, 170, 110, HILL_TOWN);
    houses(site, 'hill-east', 640, 260, 150, 90, HILL_TOWN);
    houses(site, 'hill-south', 60, 900, 170, 100, HILL_TOWN);
    // Blocks of flats over the rooftops.
    site.place('flats', (m) => {
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * 6.283 + hash(k, 1, 9) * 0.2, r = 720 + hash(k, 2, 9) * 210;
        const x = 77 + Math.sin(a) * r, z = 83 - Math.cos(a) * r * 1.08, h = 34 + hash(k, 3, 9) * 40, yaw = hash(k, 4, 9) * 3;
        const y = site.groundAt(x, z) - 3, w = 13 + hash(k, 5, 9) * 6;
        site.reserve(x, z, w);
        const paint = pick([0xe6ded0, 0xd4c4aa, 0xc9d0d2, 0xe9e4da, 0xb98f78], hash(k, 6, 9));
        if (raise(site, x, z, yaw, w, w * 1.3, h - 3, { ground: 'street', body: k % 3 ? 'flats' : 'glazed', roof: 'flat', paint, trim: 0xf2eee4, tanks: true })) continue;
        m.box(x, y, z, w, h, w * 1.3, pick([0xe6ded0, 0xd4c4aa, 0xc9d0d2, 0xe9e4da, 0xb98f78], hash(k, 6, 9)), yaw);
        for (let f = 4; f < h - 2; f += 3.3) m.box(x, y + f, z, w + 0.2, 1.4, w * 1.18, 0x5b6771, yaw);
      }
    });
    // Radio masts, red and white.
    site.place('masts', (m) => {
      for (const [x, z, h] of [[-470, 330, 74], [-520, -420, 60], [590, 330, 66]]) {
        const y = site.groundAt(x, z);
        for (let k = 0; k < 9; k++) for (const [u, v] of [[-1, -1], [1, -1], [0, 1.2]]) {
          const t0 = k / 9, t1 = (k + 1) / 9, s0 = 3 * (1 - t0) + 0.4, s1 = 3 * (1 - t1) + 0.4;
          m.bar([x + u * s0, y + h * t0, z + v * s0], [x + u * s1, y + h * t1, z + v * s1], 0.4, k % 2 ? 0xf2f2f0 : 0xd2322a, 4);
          m.bar([x + u * s0, y + h * t0, z + v * s0], [x - u * s1, y + h * t1, z + v * s1], 0.2, k % 2 ? 0xf2f2f0 : 0xd2322a, 3);
        }
      }
    });
  },
};

function church(site: Site, x: number, z: number, wall: number, roof: number, h: number, onion: boolean): void {
  const y = site.groundAt(x, z) - 1;
  site.reserve(x, z, 22);
  site.place('church', (m) => m.at(x, y, z, 0.4, () => {
    m.hall(0, 0, 0, 11, 10, 26, 7, wall, roof);
    m.box(0, 0, 16, 6.4, h * 0.6, 6.4, wall);
    for (const s of [-1, 1]) { m.box(s * 3.2, h * 0.44, 16, 0.2, 3, 1.6, 0x3a3a3a); m.box(0, h * 0.44, 16 + s * 3.2, 1.6, 3, 0.2, 0x3a3a3a); }
    if (onion) {
      m.drum(0, h * 0.6, 16, 3.4, 2.4, 1.6, roof, 8);
      m.ball(0, h * 0.6 + 3.6, 16, 3.3, roof, 0.95);
      m.drum(0, h * 0.6 + 6, 16, 1.4, 0.1, 5, roof, 8);
    } else m.add(new THREE.CylinderGeometry(0.05, 4.7, h * 0.42, 4), roof, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, h * 0.81, 16));
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) m.box(s * 5.55, 3, (k / 4 - 0.5) * 20, 0.2, 4.4, 1.3, 0x46505a);
  }));
}

function lighthouse(site: Site, x: number, z: number, h: number): void {
  const y = site.groundAt(x, z) - 1;
  site.reserve(x, z, 14);
  site.place('lighthouse', (m) => m.at(x, y, z, 0, () => {
    for (let k = 0; k < 6; k++) m.drum(0, (h * k) / 6, 0, 4 - k * 0.3, 3.7 - k * 0.3, h / 6, k % 2 ? 0xf6f4ee : 0xc8322c, 14);
    m.drum(0, h, 0, 3.3, 3.3, 0.6, 0x2f3338, 14);
    m.drum(0, h + 0.6, 0, 1.7, 1.7, 3, 0xbfd6de, 10);
    m.drum(0, h + 3.6, 0, 2.3, 0.2, 2, 0xc8322c, 14);
    m.box(8, 0, 2, 9, 5, 7, 0xf2efe6);
  }));
}

function waterTower(site: Site, x: number, z: number, h: number): void {
  const y = site.groundAt(x, z) - 1;
  site.reserve(x, z, 16);
  site.place('water-tower', (m) => m.at(x, y, z, 0, () => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.283;
      m.bar([Math.cos(a) * 8, 0, Math.sin(a) * 8], [Math.cos(a) * 6.4, h * 0.72, Math.sin(a) * 6.4], 0.7, 0xdfe5e4, 5);
      const b = ((k + 1) / 6) * 6.283;
      m.bar([Math.cos(a) * 7.4, h * 0.3, Math.sin(a) * 7.4], [Math.cos(b) * 7.4, h * 0.3, Math.sin(b) * 7.4], 0.3, 0xdfe5e4, 4);
    }
    m.drum(0, 0, 0, 1.4, 1.4, h * 0.7, 0xdfe5e4, 8);
    m.ball(0, h * 0.78, 0, 8.6, 0xe9efee, 0.42);
    m.drum(0, h * 0.78, 0, 8.6, 8.6, h * 0.17, 0xe9efee, 18);
    m.drum(0, h * 0.8, 0, 8.7, 8.7, 1.3, 0xc22433, 18);
    m.drum(0, h * 0.95, 0, 9, 0.4, 4.2, 0xd3dada, 18);
  }));
}

function turbine(site: Site, x: number, z: number, h: number, seconds: number): void {
  const ground = Math.max(site.groundAt(x, z), site.look.water?.[0]?.level ?? -99);
  site.place('turbine', (m) => m.drum(x, ground - 2, z, 2.3, 1.3, h + 2, 0xf4f6f7, 8).box(x, ground + h - 1, z, 3, 3, 8, 0xeef1f2, 0.6));
  site.turning('rotor', x + 2.6, ground + h + 0.4, z + 3.8, 0.6, seconds, (m) => {
    m.ball(0, 0, 0, 1.7, 0xf4f6f7);
    for (let k = 0; k < 3; k++) m.add(new THREE.BoxGeometry(1.5, h * 0.52, 0.35), 0xf4f6f7,
      new THREE.Matrix4().makeRotationZ((k * 2 * Math.PI) / 3).multiply(new THREE.Matrix4().makeTranslation(0, h * 0.27, 0)));
  });
}

/** The old high-speed oval: broken concrete, banked, passing over the road on a bridge. */
function oldBanking(site: Site): void {
  const t = site.track, i = t.indexAt(3100);
  const cx = t.px[i], cz = t.pz[i], road = t.elevation[i];
  // Straight over the road, then round to the right on a steep bank.
  const path: { x: number; z: number; h: number; bank: number }[] = [];
  let ax = 0, az = 0;
  const dir0 = Math.atan2(t.tx[i], t.tz[i]) + 1.15;
  for (let k = -15; k <= 0; k++) path.push({ x: cx + Math.sin(dir0) * k * 12, z: cz + Math.cos(dir0) * k * 12, h: 7.6 * Math.min(1, (k + 15) / 8), bank: 0 });
  ax = cx; az = cz;
  let dir = dir0;
  for (let k = 1; k <= 52; k++) {
    if (k > 6) dir -= 12 / 230;
    ax += Math.sin(dir) * 12; az += Math.cos(dir) * 12;
    path.push({ x: ax, z: az, h: k < 7 ? 7.6 : 7.6 * Math.max(0.12, 1 - (k - 7) / 9), bank: Math.min(1, Math.max(0, (k - 7) / 10)) * 0.62 });
  }
  const HALF = 5.5, grey = [0xa7a296, 0x9c978b, 0xb2ad9f, 0x928e80];
  const edge = (k: number, s: number): number[] => {
    const p = path[k], q = path[Math.min(path.length - 1, k + 1)], o = path[Math.max(0, k - 1)];
    const len = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = (q.z - o.z) / len, nz = -(q.x - o.x) / len;
    const base = Math.max(site.groundAt(p.x, p.z), p.h > 5 ? road : -99);
    // The outside of the curve is the high side.
    const up = (s + 1) * HALF * Math.sin(p.bank), out = s * HALF * Math.cos(p.bank);
    return [p.x + nx * out, base + p.h + up + 0.1, p.z + nz * out];
  };
  site.place('old-banking', (m) => {
    for (let k = 0; k < path.length - 1; k++) {
      for (let c = 0; c < 4; c++) {
        const s0 = c / 2 - 1, s1 = (c + 1) / 2 - 1;
        m.sheet(edge(k, s0), edge(k + 1, s0), edge(k + 1, s1), edge(k, s1), grey[Math.floor(hash(k, c, 2) * 4)]);
      }
      for (const s of [-1, 1]) {
        const a = edge(k, s), b = edge(k + 1, s);
        // Down to the ground, except over the road.
        const clear = Math.hypot(path[k].x - cx, path[k].z - cz) < 30;
        const drop = (p: number[]): number => (clear ? p[1] - 1.5 : site.groundAt(p[0], p[2]) - 1);
        m.sheet([a[0], drop(a), a[2]], [b[0], drop(b), b[2]], b, a, 0x8d887a);
        m.bar([a[0], a[1] + 0.9, a[2]], [b[0], b[1] + 0.9, b[2]], 0.26, 0xb9b4a6, 4);
        m.box(a[0], a[1], a[2], 0.3, 0.95, 0.3, 0xb9b4a6);
      }
      if (k % 2 === 0) site.reserve(path[k].x, path[k].z, 13);
    }
    // The two piers either side of the road.
    for (const s of [-1, 1]) {
      const px = cx + Math.sin(dir0) * s * 31, pz = cz + Math.cos(dir0) * s * 31;
      m.box(px, site.groundAt(px, pz) - 1, pz, 11, road + 7.4 - site.groundAt(px, pz), 2.4, 0x9c978b, dir0);
    }
  });
}
