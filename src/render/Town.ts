import * as THREE from 'three';
import { dull, fine, matte } from './Finish';
import { hash } from './Relief';

/**
 * Houses, blocks and towers.
 *
 * A building here is a real shape: a ground floor with shops or a lobby, storeys
 * of whole bays, a cornice, a parapet or a tiled roof, balconies and awnings
 * where the road is near, tanks and stair heads on top. Its walls are bays from
 * a sheet of house fronts modelled a few centimetres deep and lit by the sky
 * (`tools/world/facades.page.js`), one layer of a texture array to a bay. The
 * shader picks the layer for each window from a row of four, so one house has
 * shutters open, shut and half shut and no two streets are the same.
 *
 * Behind the glass is a room, worked out by following the eye into it: walls,
 * a ceiling, curtains, somebody's lamp. Far away, where a window is a pixel or
 * two, the room gives way to its own average, so nothing sparkles.
 *
 * Everything is merged by neighbourhood: one mesh of walls and one of railings
 * for each square of ground.
 */

export const BAY_M = 3.4, STOREY_M = 3.2;
const SQUARE_M = 260;

export interface FacadeSheet {
  bays: readonly string[];
  /** Alpha says what a texel is: 0 glass, a half something with its own colour, 1 painted wall. */
  colour: THREE.DataArrayTexture;
  /** Normals, on the better tiers. */
  bump: THREE.DataArrayTexture | null;
}

/** Four bays each; the shader takes one of them for every window. */
const ROWS: Record<string, readonly [string, string, string, string]> = {
  wall: ['blank', 'blank', 'blank', 'blank'],
  deck: ['deck', 'deck', 'deck', 'deck'],
  stone: ['stone', 'stone', 'stone', 'stone'],
  // On the Mediterranean and in the villages.
  tiles: ['tiles', 'tiles', 'tiles', 'tiles'],
  house: ['open', 'closed', 'open', 'ajar'],
  cottage: ['open', 'closed', 'ajar', 'small'],
  back: ['small', 'open', 'blank', 'small'],
  tall: ['door', 'door', 'open', 'door'],
  grand: ['ornate', 'ornate', 'ornate', 'ornate'],
  street: ['shop', 'cafe', 'portal', 'shop'],
  foot: ['rustic', 'portal', 'rustic', 'rustic'],
  glazed: ['glazed', 'glazed', 'glazed', 'glazed'],
  flats: ['loggia', 'loggia', 'glazed', 'loggia'],
  // Gulf and modern.
  punched: ['single', 'single', 'blank', 'single'],
  hood: ['hood', 'hood', 'hood', 'single'],
  lattice: ['lattice', 'single', 'lattice', 'arches'],
  arches: ['arches', 'arches', 'arches', 'arches'],
  loggia: ['loggia', 'loggia', 'loggia', 'loggia'],
  curtain: ['curtain', 'curtain', 'curtain', 'curtain'],
  louvres: ['louvres', 'louvres', 'louvres', 'louvres'],
  ribbon: ['ribbon', 'ribbon', 'ribbon', 'ribbon'],
  mall: ['shop', 'roller', 'shop', 'lobby'],
  lobby: ['lobby', 'panels', 'lobby', 'lobby'],
  panels: ['panels', 'panels', 'panels', 'panels'],
  entrance: ['lobby', 'lobby', 'curtain', 'lobby'],
};
const ROW_NAMES = Object.keys(ROWS);
/** The number a wall made elsewhere writes in `aFace.x` to be drawn with these bays. */
export const rowOf = (name: string): number => ROW_NAMES.indexOf(name);

type Roof = 'flat' | 'hip' | 'gable';
export interface Design {
  ground: string; body: string; top?: string; roof: Roof;
  /** sRGB. */
  paint: number; trim: number; tiles?: number;
  balconies?: 'iron' | 'rail' | 'solid';
  /** Which bays have one, 0..1. */
  often?: number;
  awnings?: readonly number[];
  /** Whole storeys at the top that stand back from the front. */
  setback?: number;
  tanks?: boolean;
  pitch?: number;
}
export interface Plot {
  x: number; z: number; yaw: number;
  /** Along the building's own x and z. */
  w: number; d: number;
  /** Lowest ground under it, the level its ground floor stands at, and how high it goes above that. */
  foot: number; level: number; h: number;
  a: number; b: number;
  /** Close enough to the road for its small parts to be seen. */
  near: boolean;
  /** Room for a pavement round it. */
  pave?: boolean;
  /** How much light reaches it, for the night. */
  shade: number;
  design: Design;
}

interface Heap { pos: number[]; nor: number[]; uv: number[]; face: number[]; tint: number[]; idx: number[] }
const heap = (): Heap => ({ pos: [], nor: [], uv: [], face: [], tint: [], idx: [] });
type V3 = readonly [number, number, number];
const lin = (hex: number, k = 1): V3 => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };

const pick = <T>(list: readonly T[], t: number): T => list[Math.min(list.length - 1, Math.floor(Math.max(0, t) * list.length))];
const AWNINGS = [0x8c2f2a, 0xd8c9a4, 0x2f5a46, 0x35507a, 0xe6e0d2, 0xb8862f];

/** A house on the Mediterranean: plaster, shutters, iron balconies, and now and then a block from the seventies. */
export function riviera(a: number, b: number, h: number): Design {
  const paint = pick([0xf1e3c4, 0xe8cd9c, 0xecc3a2, 0xe2b3a0, 0xf2ece0, 0xd9c6ab, 0xefd9ae, 0xe0a883, 0xe9d8c6], b), trim = pick([0xf4efe4, 0xe9e0cc, 0xfaf7f0], a * 7 % 1);
  const which = (a * 13.7 + b * 3.1) % 1;
  if (h > 26 ? which < 0.62 : which < 0.12) {
    return { ground: a < 0.5 ? 'street' : 'glazed', body: 'flats', top: 'glazed', roof: 'flat', paint: pick([0xf1ece0, 0xe6dac6, 0xefe3cd], b), trim, balconies: b < 0.6 ? 'solid' : 'rail', often: 0.8, setback: 1 + Math.floor(a * 2.4), awnings: AWNINGS };
  }
  return {
    ground: a < 0.62 ? 'street' : 'foot', body: which < 0.62 ? 'house' : 'tall', top: which > 0.8 ? 'grand' : 'house', roof: h > 21 && b > 0.62 ? 'flat' : 'hip',
    paint, trim, tiles: pick([0xb4735a, 0xa8674e, 0xbd8468, 0x9f6450], a * 5 % 1), balconies: 'iron', often: 0.28 + b * 0.4, awnings: AWNINGS, setback: b > 0.8 ? 1 : 0, pitch: 0.36,
  };
}

/** A block in a city on the Gulf. */
export function gulf(a: number, b: number, h: number): Design {
  const paint = pick([0xe9dcc4, 0xd9c5a2, 0xf0e9db, 0xcdb592, 0xe3d2b8, 0xf4f1ea, 0xc9b9a3], b), trim = pick([0xf2ecdf, 0xd6c6a8, 0xb9a98f], a * 7 % 1);
  const which = (a * 11.3 + b * 5.7) % 1;
  if (h > 24 && which < 0.5) {
    return { ground: 'lobby', body: which < 0.2 ? 'curtain' : which < 0.36 ? 'ribbon' : 'louvres', roof: 'flat', paint: pick([0xf2f0ea, 0xdcd8cf, 0xe8dcc6], b), trim: 0x8f9499, setback: Math.floor(a * 3.2) };
  }
  return {
    ground: a < 0.78 ? 'mall' : 'lobby', body: which < 0.62 ? 'punched' : which < 0.74 ? 'hood' : which < 0.88 ? 'lattice' : 'loggia', top: b > 0.6 ? 'arches' : undefined, roof: 'flat',
    paint, trim, tanks: true, balconies: b < 0.35 ? 'solid' : b < 0.7 ? 'rail' : undefined, often: 0.35 + a * 0.3, awnings: a < 0.5 ? AWNINGS : undefined, setback: a > 0.75 ? 1 : 0,
  };
}

/** Offices, hospitality and the other plain blocks that stand at a circuit out of town. */
export function campus(a: number, b: number): Design {
  return {
    ground: a < 0.5 ? 'lobby' : 'panels', body: pick(['ribbon', 'curtain', 'louvres', 'hood'], b), roof: 'flat',
    paint: pick([0xf0ece2, 0xd9cdb6, 0xe6e6e4, 0xc9c4ba], a), trim: pick([0xffffff, 0x9aa0a6, 0xd8cdb8], b * 3 % 1), setback: a > 0.7 ? 1 : 0,
  };
}

const SIDE = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** What one building is drawn with: its own axes, walls by side, plain blocks, mouldings and railings. */
interface Pen {
  wall: Heap; rails(): Heap; seed: number; fine: boolean;
  at(x: number, y: number, z: number): V3;
  sheet(to: Heap, q: readonly V3[], uv: readonly number[], row: number, tint: V3, k?: number): void;
  on(side: number, out: number, along: number, y: number): V3;
  wallOn(side: number, out: number, a0: number, a1: number, y0: number, y1: number, uv: readonly [number, number, number, number], row: number, tint: V3, k?: number, to?: Heap): void;
  plain(side: number, out: number, a0: number, a1: number, y0: number, y1: number, row: number, tint: V3, k?: number): void;
  block(cx: number, cz: number, hx: number, hz: number, y0: number, y1: number, row: number, tint: V3, under?: boolean): void;
  band(hx: number, hz: number, y0: number, y1: number, out: number, tint: V3): void;
  railing(side: number, out: number, a0: number, a1: number, y: number, kind: number): void;
}

/** Somewhere people could stand and look down on the road: middle, facing, width. */
export interface Ledge { x: number; y: number; z: number; fx: number; fz: number; wide: number }

export class Town {
  readonly ledges: Ledge[] = [];
  count = 0;
  private readonly walls = new Map<string, Heap>();
  private readonly rails = new Map<string, Heap>();

  constructor(private readonly quality: 'low' | 'high') {}

  /** A level terrace held up by walls, for a house on a slope. */
  shelf(x: number, z: number, yaw: number, hx: number, hz: number, foot: number, top: number, tone: number, shade: number, near: boolean): void {
    const k = this.pen({ x, z, yaw, level: top, shade, a: tone, b: tone, near, w: 0, d: 0, foot, h: 0 });
    const stone = lin(pick([0xd9cfba, 0xc9bda6, 0xe2dccc, 0xbfb5a2], tone));
    for (let i = 0; i < 4; i++) { const nx = SIDE[i][0], h = nx ? hz : hx; k.plain(i, nx ? hx : hz, -h, h, foot, top, rowOf('stone'), stone); }
    k.sheet(k.wall, [k.at(-hx, top, hz), k.at(hx, top, hz), k.at(hx, top, -hz), k.at(-hx, top, -hz)], [0, 0, (hx * 2) / BAY_M, 0, (hx * 2) / BAY_M, (hz * 2) / STOREY_M, 0, (hz * 2) / STOREY_M], rowOf('deck'), [1, 1, 1]);
    if (!near) return;
    k.band(hx, hz, top - 0.16, top + 0.04, 0.1, lin(0xe6dfd0));
    if (top - foot > 2 && k.fine) for (let i = 0; i < 4; i++) { const nx = SIDE[i][0], h = nx ? hz : hx; k.railing(i, (nx ? hx : hz) - 0.12, -h + 0.12, h - 0.12, top + 0.04, 0); }
  }

  private pen(p: Omit<Plot, 'design'>): Pen {
    const key = `${Math.floor(p.x / SQUARE_M)},${Math.floor(p.z / SQUARE_M)}`;
    const of = (m: Map<string, Heap>): Heap => { let h = m.get(key); if (!h) m.set(key, h = heap()); return h; };
    const wall = of(this.walls);
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const seed = Math.floor(p.a * 977) + Math.floor(p.b * 31) * 0.01;
    const fine = p.near && this.quality === 'high';
    const at = (x: number, y: number, z: number): V3 => [p.x + c * x + s * z, y, p.z - s * x + c * z];
    const sheet = (to: Heap, q: readonly V3[], uv: readonly number[], row: number, tint: V3, k = 1): void => {
      const [A, B, C] = q, n = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2])
        .cross(new THREE.Vector3(C[0] - A[0], C[1] - A[1], C[2] - A[2])).normalize();
      const b = to.pos.length / 3;
      q.forEach((v, i) => {
        to.pos.push(v[0], v[1], v[2]); to.nor.push(n.x, n.y, n.z); to.uv.push(uv[i * 2], uv[i * 2 + 1]);
        to.face.push(row, seed, p.shade * k, v[1] - p.level); to.tint.push(tint[0], tint[1], tint[2]);
      });
      for (let i = 2; i < q.length; i++) to.idx.push(b, b + i - 1, b + i);
    };
    /** A flat piece of wall. `side` 0..3 is +z, +x, -z, -x; `out` how far its plane is from the middle. */
    const on = (side: number, out: number, along: number, y: number): V3 => {
      const [nx, nz] = SIDE[side];
      return at(nx * out + nz * along, y, nz * out - nx * along);
    };
    const wallOn = (side: number, out: number, a0: number, a1: number, y0: number, y1: number, uv: readonly [number, number, number, number], row: number, tint: V3, k = 1, to = wall): void =>
      sheet(to, [on(side, out, a0, y0), on(side, out, a1, y0), on(side, out, a1, y1), on(side, out, a0, y1)], [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]], row, tint, k);
    const plain = (side: number, out: number, a0: number, a1: number, y0: number, y1: number, row: number, tint: V3, k = 1): void =>
      wallOn(side, out, a0, a1, y0, y1, [a0 / BAY_M, y0 / STOREY_M, a1 / BAY_M, y1 / STOREY_M], row, tint, k);
    /** A plain block off the middle by (cx, cz). */
    const block = (cx: number, cz: number, hx: number, hz: number, y0: number, y1: number, row: number, tint: V3, under = false): void => {
      for (let i = 0; i < 4; i++) {
        const [nx, nz] = SIDE[i], out = nx * cx + nz * cz + (nx ? hx : hz), mid = nz * cx - nx * cz, half = nx ? hz : hx;
        plain(i, out, mid - half, mid + half, y0, y1, row, tint);
      }
      const lid = (y: number, up: boolean): void => {
        const q = [at(cx - hx, y, cz + hz), at(cx + hx, y, cz + hz), at(cx + hx, y, cz - hz), at(cx - hx, y, cz - hz)];
        const uv = [0, 0, (hx * 2) / BAY_M, 0, (hx * 2) / BAY_M, (hz * 2) / STOREY_M, 0, (hz * 2) / STOREY_M];
        if (up) sheet(wall, q, uv, row, tint); else sheet(wall, [q[1], q[0], q[3], q[2]], uv, row, tint, 0.6);
      };
      lid(y1, true);
      if (under) lid(y0, false);
    };
    /** A moulding all the way round a block of this half size. */
    const band = (hx: number, hz: number, y0: number, y1: number, out: number, tint: V3): void => {
      const row = rowOf('wall');
      for (let i = 0; i < 4; i++) {
        const nx = SIDE[i][0], o = nx ? hx : hz, h = nx ? hz : hx;
        plain(i, o + out, -h - out, h + out, y0, y1, row, tint);
        sheet(wall, [on(i, o + out, -h - out, y1), on(i, o + out, h + out, y1), on(i, o, h, y1), on(i, o, -h, y1)], [0, 0, 4, 0, 4, 0.1, 0, 0.1], row, tint);
        if (fine) sheet(wall, [on(i, o, -h, y0), on(i, o, h, y0), on(i, o + out, h + out, y0), on(i, o + out, -h - out, y0)], [0, 0, 4, 0, 4, 0.1, 0, 0.1], row, tint, 0.5);
      }
    };
    const railing = (side: number, out: number, a0: number, a1: number, y: number, kind: number): void => {
      const to = of(this.rails), u = (a1 - a0) / 1.6;
      wallOn(side, out, a0, a1, y, y + 1.02, [0, kind * 0.5 + 0.004, u, kind * 0.5 + 0.496], 0, kind === 0 ? lin(0x1d1f22) : lin(0xc9ccd0), 1, to);
    };
    return { wall, rails: () => of(this.rails), seed, fine, at, sheet, on, wallOn, plain, block, band, railing };
  }

  raise(p: Plot): void {
    this.count++;
    const D = p.design, { wall, rails, seed, fine, at, sheet, on, wallOn, plain, block, band, railing } = this.pen(p);
    const paint = lin(D.paint), trim = lin(D.trim), grey = lin(0xb4b0a8);
    let hx = p.w / 2, hz = p.d / 2, y = p.level;
    const top = p.level + p.h;
    // What it stands on, down to the lowest ground.
    if (p.level - p.foot > 0.15) for (let i = 0; i < 4; i++) { const nx = SIDE[i][0], h = nx ? hz : hx; plain(i, (nx ? hx : hz) + 0.04, -h - 0.04, h + 0.04, p.foot, p.level + 0.05, rowOf(D.roof === 'flat' && D.tanks ? 'panels' : 'stone'), grey); }
    if (fine && p.pave && p.level - p.foot < 0.9) {
      // A pavement round it.
      const e = 1.7, row = rowOf('deck');
      for (let i = 0; i < 4; i++) {
        const nx = SIDE[i][0], o = nx ? hx : hz, h = nx ? hz : hx;
        sheet(wall, [on(i, o + e, -h - e, p.level + 0.02), on(i, o + e, h + e, p.level + 0.02), on(i, o, h, p.level + 0.05), on(i, o, -h, p.level + 0.05)],
          [0, 0, (h * 2) / BAY_M, 0, (h * 2) / BAY_M, 0.5, 0, 0.5], row, [1, 1, 1]);
        plain(i, o + e, -h - e, h + e, p.foot - 0.2, p.level + 0.02, row, [0.8, 0.8, 0.8]);
      }
    }
    const tiled = D.roof !== 'flat';
    const parapet = tiled ? 0 : 0.95;
    const groundH = Math.min(3.9, p.h - parapet);
    const floors = Math.max(0, Math.round((p.h - parapet - groundH) / STOREY_M));
    const storey = floors > 0 ? (p.h - parapet - groundH) / floors : 0;
    const back = floors > 3 ? Math.min(floors - 2, D.setback ?? 0) : 0;
    const bays = (len: number): number => Math.max(1, Math.round(len / BAY_M));
    const u0 = Math.floor(p.b * 40);

    const storeys = (from: number, n: number, high: number, row: string, first = 0): void => {
      for (let i = 0; i < 4; i++) {
        const nx = SIDE[i][0], out = nx ? hx : hz, half = nx ? hz : hx, k = bays(half * 2), b0 = u0 + i * 37;
        wallOn(i, out, -half, half, from, from + n * high, [b0, first, b0 + k, first + n], rowOf(row), paint);
      }
    };
    storeys(y, 1, groundH, D.ground);
    y += groundH;
    if (fine || p.near) band(hx, hz, y - 0.16, y + 0.1, 0.14, trim);
    const body = floors - back;
    if (body > 0) {
      const last = D.top && body > 1 ? 1 : 0;
      if (body - last > 0) storeys(y, body - last, storey, D.body, 1);
      if (last) storeys(y + (body - 1) * storey, 1, storey, D.top!, 40);
      if (fine && D.balconies) for (let i = 0; i < 4; i++) {
        const nx = SIDE[i][0], out = nx ? hx : hz, half = nx ? hz : hx, k = bays(half * 2), w = (half * 2) / k;
        for (let f = 0; f < body; f++) for (let q = 0; q < k; q++) {
          // Whole columns of them, with a gap now and then.
          if (hash(q + i * 9, seed, 41) > (D.often ?? 0.5) || hash(q * 3 + f, seed + i, 42) > 0.9) continue;
          let q1 = q;
          // Neighbours join into one long balcony.
          while (D.balconies !== 'iron' && q1 + 1 < k && hash(q1 + 1 + i * 9, seed, 41) <= (D.often ?? 0.5)) q1++;
          const deep = D.balconies === 'iron' ? 0.85 : 1.35, inset = D.balconies === 'iron' ? 0.32 : 0.1;
          const a0 = -half + q * w + inset, a1 = -half + (q1 + 1) * w - inset, by = y + f * storey + 0.02;
          const row = rowOf('wall'), t = D.balconies === 'iron' ? trim : paint;
          plain(i, out + deep, a0, a1, by - 0.17, by, row, t);
          sheet(wall, [on(i, out + deep, a0, by), on(i, out + deep, a1, by), on(i, out, a1, by), on(i, out, a0, by)], [0, 0, 1, 0, 1, 0.3, 0, 0.3], row, grey);
          sheet(wall, [on(i, out, a0, by - 0.17), on(i, out, a1, by - 0.17), on(i, out + deep, a1, by - 0.17), on(i, out + deep, a0, by - 0.17)], [0, 0, 1, 0, 1, 0.3, 0, 0.3], row, t, 0.55);
          const j = (i + 1) % 4, l = (i + 3) % 4;
          // Ends: the plane of side j stands at the end of side i.
          const end = (side: number, a: number, to: Heap | null, y0: number, y1: number): void => {
            const n = side === j ? -a : a; void n;
            const P = (o: number, yy: number): V3 => on(i, o, a, yy);
            const q4 = side === j ? [P(out + deep, y0), P(out, y0), P(out, y1), P(out + deep, y1)] : [P(out, y0), P(out + deep, y0), P(out + deep, y1), P(out, y1)];
            if (to) sheet(to, q4, [0, kindV + 0.004, deep / 1.6, kindV + 0.004, deep / 1.6, kindV + 0.496, 0, kindV + 0.496], 0, D.balconies === 'iron' ? lin(0x1d1f22) : lin(0xc9ccd0));
            else sheet(wall, q4, [0, 0, deep / BAY_M, 0, deep / BAY_M, (y1 - y0) / STOREY_M, 0, (y1 - y0) / STOREY_M], row, t);
          };
          const kindV = D.balconies === 'iron' ? 0 : 0.5;
          end(j, a1, null, by - 0.17, by); end(l, a0, null, by - 0.17, by);
          if (D.balconies === 'solid') {
            plain(i, out + deep, a0, a1, by, by + 0.95, row, paint);
            sheet(wall, [on(i, out + deep - 0.12, a1, by), on(i, out + deep - 0.12, a0, by), on(i, out + deep - 0.12, a0, by + 0.95), on(i, out + deep - 0.12, a1, by + 0.95)], [0, 0, 1, 0, 1, 0.3, 0, 0.3], row, paint, 0.7);
            sheet(wall, [on(i, out + deep, a0, by + 0.95), on(i, out + deep, a1, by + 0.95), on(i, out + deep - 0.12, a1, by + 0.95), on(i, out + deep - 0.12, a0, by + 0.95)], [0, 0, 1, 0, 1, 0.05, 0, 0.05], row, trim);
            end(j, a1, null, by, by + 0.95); end(l, a0, null, by, by + 0.95);
          } else {
            railing(i, out + deep - 0.03, a0, a1, by, D.balconies === 'iron' ? 0 : 1);
            end(j, a1 - 0.02, rails(), by, by + 1.02); end(l, a0 + 0.02, rails(), by, by + 1.02);
          }
          if (f < 5) { const m = on(i, out + deep * 0.6, (a0 + a1) / 2, by), o = on(i, out + deep * 0.6 + 1, (a0 + a1) / 2, by); this.ledges.push({ x: m[0], y: by, z: m[2], fx: o[0] - m[0], fz: o[2] - m[2], wide: a1 - a0 - 0.4 }); }
          q = q1;
        }
      }
      y += body * storey;
    }
    if (fine && D.awnings) for (let i = 0; i < 4; i++) {
      const nx = SIDE[i][0], out = nx ? hx : hz, half = nx ? hz : hx, k = bays(half * 2), w = (half * 2) / k;
      for (let q = 0; q < k; q++) {
        if (hash(q + i * 5, seed, 44) > 0.55) continue;
        const a0 = -half + q * w + 0.15, a1 = a0 + w - 0.3, hy = p.level + 2.95, ly = p.level + 2.35, o = out + 1.25;
        const cloth = lin(D.awnings[Math.floor(hash(i, seed, 45) * D.awnings.length)]), row = rowOf('wall');
        const uv = [0, 0, 1, 0, 1, 0.4, 0, 0.4];
        sheet(wall, [on(i, o, a0, ly), on(i, o, a1, ly), on(i, out + 0.1, a1, hy), on(i, out + 0.1, a0, hy)], uv, row, cloth);
        sheet(wall, [on(i, out + 0.1, a0, hy), on(i, out + 0.1, a1, hy), on(i, o, a1, ly), on(i, o, a0, ly)], uv, row, cloth, 0.6);
        plain(i, o, a0, a1, ly - 0.22, ly, row, cloth, 0.92);
      }
    }
    if (back > 0) {
      const [px, pz] = [hx, hz], in1 = Math.min(2.6, hx * 0.3, hz * 0.3);
      band(px, pz, y - 0.12, y + 0.14, 0.22, trim);
      sheet(wall, [at(-px, y + 0.14, pz), at(px, y + 0.14, pz), at(px, y + 0.14, -pz), at(-px, y + 0.14, -pz)], [0, 0, (px * 2) / BAY_M, 0, (px * 2) / BAY_M, (pz * 2) / STOREY_M, 0, (pz * 2) / STOREY_M], rowOf('deck'), [1, 1, 1]);
      if (fine) for (let i = 0; i < 4; i++) { const nx = SIDE[i][0], h = nx ? pz : px; railing(i, (nx ? px : pz) - 0.15, -h + 0.15, h - 0.15, y + 0.14, D.balconies === 'iron' ? 0 : 1); }
      hx -= in1; hz -= in1;
      storeys(y, back, storey, D.top ?? D.body, 60);
      y += back * storey;
    }
    if (tiled) {
      const e = 0.55, rise = Math.min(hx, hz) * (D.pitch ?? 0.45), tile = lin(D.tiles ?? 0xb4613f), row = rowOf('tiles');
      band(hx, hz, y - 0.3, y, 0.2, trim);
      const [ex, ez] = [hx + e, hz + e], long = hz >= hx;
      // The ridge runs along the longer side; on a gable it goes to the end walls.
      const r = D.roof === 'gable' ? (long ? ez : ex) : Math.abs(ez - ex);
      const P = (x: number, yy: number, z: number): V3 => (long ? at(x, yy, z) : at(z, yy, -x));
      const [a, b] = long ? [ex, ez] : [ez, ex], slope = Math.hypot(a, rise), yy = y - 0.05;
      const U = (m: number): number => m / BAY_M, W = slope / STOREY_M;
      sheet(wall, [P(a, yy, b), P(a, yy, -b), P(0, yy + rise, -r), P(0, yy + rise, r)], [U(-b), 0, U(b), 0, U(r), W, U(-r), W], row, tile);
      sheet(wall, [P(-a, yy, -b), P(-a, yy, b), P(0, yy + rise, r), P(0, yy + rise, -r)], [U(-b), 0, U(b), 0, U(r), W, U(-r), W], row, tile);
      if (D.roof === 'hip') {
        sheet(wall, [P(-a, yy, b), P(a, yy, b), P(0, yy + rise, r)], [U(-a), 0, U(a), 0, 0, W], row, tile);
        sheet(wall, [P(a, yy, -b), P(-a, yy, -b), P(0, yy + rise, -r)], [U(-a), 0, U(a), 0, 0, W], row, tile);
      } else {
        const g = b - e;
        sheet(wall, [P(-a + e, yy, g), P(a - e, yy, g), P(0, yy + rise * (1 - 0.02), g)], [U(-a), 0, U(a), 0, 0, W], rowOf('wall'), paint);
        sheet(wall, [P(a - e, yy, -g), P(-a + e, yy, -g), P(0, yy + rise * (1 - 0.02), -g)], [U(-a), 0, U(a), 0, 0, W], rowOf('wall'), paint);
      }
      // The underside of the eaves, which is what a car in the street sees.
      sheet(wall, [at(-ex, yy, -ez), at(ex, yy, -ez), at(ex, yy, ez), at(-ex, yy, ez)], [0, 0, 1, 0, 1, 1, 0, 1], rowOf('wall'), trim, 0.5);
      const stacks = p.near ? 1 + Math.floor(p.a * 2.9) : 1;
      for (let k = 0; k < stacks; k++) {
        const x = (hash(k, seed, 46) - 0.5) * hx, z = (hash(k, seed, 47) - 0.5) * hz * 1.2;
        block(x, z, 0.38, 0.5, y, y + rise * 0.8 + 1.1, rowOf('wall'), paint);
      }
    } else {
      band(hx, hz, y - 0.22, y + 0.06, D.tanks ? 0.1 : 0.32, trim);
      for (let i = 0; i < 4; i++) {
        const nx = SIDE[i][0], out = nx ? hx : hz, half = nx ? hz : hx;
        plain(i, out, -half, half, y, y + parapet, rowOf('wall'), paint);
        if (p.near) sheet(wall, [on(i, out - 0.25, half - 0.25, y), on(i, out - 0.25, -half + 0.25, y), on(i, out - 0.25, -half + 0.25, y + parapet), on(i, out - 0.25, half - 0.25, y + parapet)], [0, 0, 3, 0, 3, 0.3, 0, 0.3], rowOf('wall'), paint, 0.85);
        sheet(wall, [on(i, out, -half, y + parapet), on(i, out, half, y + parapet), on(i, out - 0.25, half - 0.25, y + parapet), on(i, out - 0.25, -half + 0.25, y + parapet)], [0, 0, 3, 0, 3, 0.1, 0, 0.1], rowOf('wall'), trim);
      }
      const ry = y + 0.12;
      sheet(wall, [at(-hx, ry, hz), at(hx, ry, hz), at(hx, ry, -hz), at(-hx, ry, -hz)], [0, 0, (hx * 2) / BAY_M, 0, (hx * 2) / BAY_M, (hz * 2) / STOREY_M, 0, (hz * 2) / STOREY_M], rowOf('deck'), [1, 1, 1]);
      // The stair head and lift house, then what keeps the building going.
      const sx = Math.min(hx * 0.4, 2.8), sz = Math.min(hz * 0.4, 3.4), ox = (p.a - 0.5) * (hx - sx) * 1.2, oz = (p.b - 0.5) * (hz - sz) * 1.2;
      block(ox, oz, sx, sz, ry, ry + 2.7, rowOf('wall'), paint);
      band0(ox, oz, sx, sz, ry + 2.7);
      const things = p.near ? 5 : 2;
      for (let k = 0; k < things; k++) {
        const x = (hash(k, seed, 48) - 0.5) * (hx * 2 - 3), z = (hash(k, seed, 49) - 0.5) * (hz * 2 - 3);
        if (Math.abs(x - ox) < sx + 1.2 && Math.abs(z - oz) < sz + 1.2) continue;
        if (D.tanks && k % 2 === 0) block(x, z, 0.85, 0.85, ry + 0.5, ry + 2.3, rowOf('wall'), lin(0xe8e6e0), true);
        else block(x, z, 1.1, 0.7, ry + 0.25, ry + 1.35, rowOf('wall'), lin(0xa9adb0), true);
      }
      if (p.near || p.a > 0.6) block(ox + sx * 0.5, oz, 0.05, 0.05, ry + 2.7, ry + 6 + p.b * 4, rowOf('wall'), lin(0x9a9da0));
    }
    void top;

    function band0(cx: number, cz: number, ax: number, az: number, yy: number): void {
      block(cx, cz, ax + 0.25, az + 0.25, yy, yy + 0.22, rowOf('wall'), trim, true);
    }
  }

  /** One mesh of walls and one of railings to a square of ground. */
  build(sheet: FacadeSheet, night: boolean): { meshes: THREE.Mesh[]; materials: THREE.Material[]; textures: THREE.Texture[] } {
    const mat = wallMaterial(sheet, night, this.quality === 'high'), rail = railMaterial();
    const meshes: THREE.Mesh[] = [];
    for (const [heaps, m, name] of [[this.walls, mat, 'town'], [this.rails, rail.material, 'town-rails']] as const) {
      for (const h of heaps.values()) {
        if (h.idx.length === 0) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(h.nor, (v) => Math.round(v * 127)), 3, true));
        g.setAttribute(name === 'town' ? 'aBay' : 'uv', new THREE.Float32BufferAttribute(h.uv, 2));
        if (name === 'town') {
          g.setAttribute('aFace', new THREE.Float32BufferAttribute(h.face, 4));
          g.setAttribute('aTint', new THREE.Float32BufferAttribute(h.tint, 3));
        } else g.setAttribute('color', new THREE.Float32BufferAttribute(h.tint.map((v, i) => v * h.face[Math.floor(i / 3) * 4 + 2]), 3));
        g.setIndex(h.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(h.idx, 1) : new THREE.Uint16BufferAttribute(h.idx, 1));
        const mesh = new THREE.Mesh(g, m);
        mesh.name = name;
        mesh.castShadow = name === 'town'; mesh.receiveShadow = true;
        meshes.push(mesh);
      }
      heaps.clear();
    }
    return { meshes, materials: [mat, rail.material], textures: [rail.map] };
  }
}

/** `lit`: how much brighter the lamps are, for a town seen before it is quite dark. */
export function wallMaterial(sheet: FacadeSheet, night: boolean, rooms: boolean, lit = 1): THREE.MeshStandardMaterial {
  const layers = new Float32Array(ROW_NAMES.length * 4);
  ROW_NAMES.forEach((r, i) => ROWS[r].forEach((bay, k) => {
    const at = sheet.bays.indexOf(bay);
    layers[i * 4 + k] = at < 0 ? 0 : at;
  }));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  mat.defines = { ...mat.defines, ...(night ? { NIGHT: '' } : {}), ...(rooms ? { ROOMS: '' } : {}), ...(sheet.bump ? { BUMP: '' } : {}) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWall = { value: sheet.colour };
    if (sheet.bump) s.uniforms.uBump = { value: sheet.bump };
    s.uniforms.uKit = { value: layers };
    s.uniforms.uFine = fine;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aBay; attribute vec4 aFace; attribute vec3 aTint;
        varying vec2 vBay; varying vec4 vFace; varying vec3 vTint, vPlace, vOut;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBay = aBay; vFace = aFace; vTint = aTint; vPlace = position; vOut = normal;');
    s.fragmentShader = matte(s.fragmentShader, 'gPane > 0.02')
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uWall; uniform float uFine;
        #ifdef BUMP
          uniform sampler2DArray uBump;
        #endif
        uniform float uKit[${layers.length}];
        varying vec2 vBay; varying vec4 vFace; varying vec3 vTint, vPlace, vOut;
        float gPane = 0.0, gKind = 1.0; vec3 gGlow = vec3(0.0), gBump = vec3(0.0, 0.0, 1.0);
        float dice(vec2 p, float k) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + k * 3.917) * 43758.5453); }
        /** What is seen through a pane: x and y in metres across the bay, going in along d. */
        vec3 room(vec2 at, vec3 d, vec2 cell, float seed, out float lampy) {
          float deep = 2.6 + dice(cell, seed + 1.0) * 2.6;
          vec3 inv = 1.0 / max(abs(d), vec3(1e-4));
          float tx = (d.x > 0.0 ? ${BAY_M.toFixed(1)} - at.x : at.x) * inv.x, ty = (d.y > 0.0 ? 2.75 - at.y : at.y) * inv.y, tz = deep * inv.z;
          float t = min(min(tx, ty), tz);
          vec3 hit = vec3(at, 0.0) + d * t;
          float tone = dice(cell, seed + 2.0);
          vec3 paper = mix(vec3(0.62, 0.55, 0.45), mix(vec3(0.5, 0.56, 0.6), vec3(0.7, 0.66, 0.6), tone), step(0.35, tone));
          vec3 c = paper;
          if (t == ty) c = d.y > 0.0 ? vec3(0.8, 0.78, 0.74) : vec3(0.26, 0.2, 0.15);
          else if (t == tz) {
            // Something along the back wall, and a picture over it.
            float shelf = step(hit.y, 0.9 + 0.5 * dice(cell, seed + 3.0)) * step(0.35, dice(floor(hit.xx * 1.1), seed + cell.y));
            c = mix(paper * 0.9, vec3(0.2, 0.15, 0.12), shelf);
          }
          vec3 lamp = vec3(0.8 + 1.8 * dice(cell, seed + 4.0), 2.35, -deep * 0.5);
          lampy = 1.0 / (0.7 + dot(hit * vec3(1.0, 1.0, -1.0) - lamp, hit * vec3(1.0, 1.0, -1.0) - lamp) * 0.55);
          return c;
        }`)
      .replace('#include <color_fragment>', `
        vec2 cell = floor(vBay), in2 = vBay - cell, gx = dFdx(vBay), gy = dFdy(vBay);
        float seed = floor(vFace.y + 0.5), px = max(length(gx), length(gy));
        int pick = int(min(3.0, floor(dice(cell, seed) * 4.0)));
        float layer = uKit[int(vFace.x + 0.5) * 4 + pick];
        vec4 texel = textureGrad(uWall, vec3(in2, layer), gx, gy);
        vec3 wall = texel.rgb;
        gKind = texel.a;
        #ifdef BUMP
          if (uFine > 0.5) gBump.xy = textureGrad(uBump, vec3(in2, layer), gx, gy).xy * 2.0 - 1.0;
        #endif
        gPane = 1.0 - smoothstep(0.1, 0.42, gKind);
        // Paint is the building's own colour; shutters and shop fronts are a colour somebody chose for it.
        wall *= mix(vec3(1.0), vTint * 1.55, smoothstep(0.58, 0.92, gKind));
        float leafy = smoothstep(0.012, 0.05, wall.g - max(wall.r, wall.b) * 1.12) * (1.0 - gPane);
        float whim = fract(seed * 0.618034);
        vec3 chosen = whim < 0.4 ? vec3(0.33, 1.0, 0.62) : whim < 0.6 ? vec3(0.5, 0.78, 1.05) : whim < 0.76 ? vec3(1.15, 0.72, 0.42) : whim < 0.9 ? vec3(1.9, 1.85, 1.7) : vec3(0.95, 0.34, 0.28);
        wall = mix(wall, wall.ggg * chosen, leafy * step(0.4, whim));
        // Rain and years: darker low down and in long soft streaks.
        float worn = dice(floor(vPlace.xz * 0.37), 5.0) * 0.06 + 0.5 * (sin(vPlace.x * 0.7 + vPlace.z * 0.9) * sin(vPlace.y * 0.31 + seed)) * 0.09;
        wall *= 1.0 - worn - 0.16 * exp(-max(vFace.w, 0.0) * 1.3);
        #ifdef ROOMS
        if (uFine < 0.5) {
          // No looking in: a blind here and there, a lamp here and there.
          if (gPane > 0.02) {
            float drawn = step(dice(cell, seed + 7.0), 0.3), lit = step(0.58, dice(cell, seed + 5.0));
            #ifdef NIGHT
              gGlow = mix(vec3(1.0, 0.68, 0.38), vec3(0.95, 0.92, 0.84), step(0.6, dice(cell, seed + 6.0))) * lit * (0.34 + 0.4 * drawn) * (0.6 + 0.6 * in2.y) * gPane;
              wall = mix(wall, vec3(0.02), gPane);
            #else
              wall = mix(wall, mix(vec3(0.07, 0.08, 0.09), vec3(0.4, 0.38, 0.33), drawn * 0.8), gPane);
            #endif
          }
        } else if (gPane > 0.02 && abs(vOut.y) < 0.5) {
          vec3 away = normalize(vPlace - cameraPosition), side = vec3(vOut.z, 0.0, -vOut.x);
          vec3 d = vec3(dot(away, side), away.y, dot(away, vOut));
          vec2 at = in2 * vec2(${BAY_M.toFixed(1)}, ${STOREY_M.toFixed(1)});
          float lampy, far = smoothstep(0.1, 0.34, px);
          vec3 seen = room(at, vec3(d.xy, min(d.z, -0.02)), cell, seed, lampy);
          float shop = step(vBay.y, 1.0) * step(0.0, vBay.y);
          // Curtains hang at the sides, or right across.
          float drawn = dice(cell, seed + 7.0), edge = abs(in2.x - 0.5) * 2.0;
          float cloth = (1.0 - shop) * (drawn < 0.22 ? 1.0 : smoothstep(0.02, 0.0, 0.42 - edge - (drawn - 0.6) * 0.5) * step(0.4, drawn));
          vec3 linen = mix(vec3(0.7, 0.66, 0.58), mix(vec3(0.55, 0.36, 0.3), vec3(0.45, 0.52, 0.56), step(0.5, dice(cell, seed + 8.0))), step(0.55, dice(cell, seed + 9.0)));
          linen *= 0.72 + 0.28 * sin(at.x * 34.0);
          vec3 inside = mix(seen * (0.35 + lampy * 0.4), linen, cloth);
          #ifdef NIGHT
            // Whole floors of offices are lit together; homes one by one.
            float some = 0.36 + 0.3 * step(0.7, dice(vec2(cell.y, 3.0), seed));
            float lit = max(step(1.0 - some, dice(cell, seed + 5.0)), shop * step(0.22, dice(cell, seed + 5.0)));
            vec3 bulb = mix(vec3(1.0, 0.63, 0.32), mix(vec3(1.0, 0.84, 0.62), vec3(0.8, 0.92, 1.0), step(0.72, dice(cell, seed + 6.0))), step(0.45, dice(cell, seed + 6.0)));
            vec3 glow = mix(seen * lampy * 1.7, linen * 0.62, cloth) * bulb * (0.55 + 0.75 * dice(cell, seed + 10.0)) * (1.0 + shop * 0.9);
            gGlow = mix(glow * lit, bulb * vec3(0.2, 0.18, 0.15) * (some + shop * 0.5), far) * gPane * 1.25;
            wall = mix(wall, inside * 0.08, gPane);
          #else
            wall = mix(wall, mix(inside * 0.5, vec3(0.1, 0.115, 0.13), far * 0.8), gPane);
          #endif
        }
        #else
          #ifdef NIGHT
            gGlow = vec3(1.0, 0.76, 0.46) * step(0.62, dice(cell, seed + 5.0)) * 0.5 * gPane;
          #endif
        #endif
        #ifdef NIGHT
          // Shop light on the pavement and up the wall.
          gGlow += wall * vec3(1.0, 0.72, 0.42) * 0.22 * exp(-abs(vFace.w - 2.0) * 0.55) * step(0.0, vFace.w) * (1.0 - gPane);
        #endif
        diffuseColor.rgb = wall * vFace.z;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gKind > 0.7 ? 0.9 : 0.62, 0.07, gPane);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      // Double glazing sends back more of the sky than bare glass would.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColorBlended = mix(material.specularColorBlended, vec3(0.24, 0.25, 0.26), gPane);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 face = normalize(vOut), across = abs(face.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(face.z, 0.0, -face.x));
          vec3 up = cross(face, across);
          gBump.z = sqrt(max(0.05, 1.0 - dot(gBump.xy, gBump.xy)));
          float still = 1.0 - gPane;
          // No two windows are hung quite the same way, so the sun catches a few of
          // them at a time and not the whole front of a building at once.
          vec2 hung = (vec2(dice(floor(vBay), 11.0 + floor(vFace.y + 0.5)), dice(floor(vBay), 12.0 + floor(vFace.y + 0.5))) - 0.5) * 0.09 * gPane;
          normal = normalize(mat3(viewMatrix) * (across * (gBump.x * still + hung.x) + up * (gBump.y * still + hung.y) + face * gBump.z));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow * ${lit.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `town-${night ? 'night' : 'day'}-${rooms}-${sheet.bump ? 1 : 0}-${lit}`;
  return mat;
}

/** Wrought iron in the lower half of the picture, a modern rail in the upper. */
function railMaterial(): { material: THREE.MeshStandardMaterial; map: THREE.CanvasTexture } {
  const S = 256, canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d')!;
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const line = (w: number, pts: readonly (readonly [number, number])[]): void => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  // Canvas y runs down; the lower half of the texture is the lower half of the canvas.
  g.fillRect(0, 130, S, 9); g.fillRect(0, 158, S, 4); g.fillRect(0, 240, S, 6);
  for (let i = 0; i < 16; i++) {
    const x = i * 16 + 8;
    line(3.4, [[x, 134], [x, 250]]);
    g.lineWidth = 2.6; g.beginPath(); g.arc(x, 149, 5, 0, 7); g.stroke();
    if (i % 2) { g.beginPath(); g.ellipse(x, 200, 6, 16, 0, 0, 7); g.stroke(); }
  }
  g.fillRect(0, 2, S, 8);
  for (let k = 0; k < 7; k++) g.fillRect(0, 22 + k * 15, S, 4);
  for (let i = 0; i < 3; i++) g.fillRect(i * 85 + 40, 2, 7, 126);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4;
  const material = dull(new THREE.MeshStandardMaterial({
    alphaMap: map, vertexColors: true, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3, transparent: true, depthWrite: false,
  }));
  return { material, map };
}
