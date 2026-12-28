import * as THREE from 'three';
import { BAY_M, STOREY_M, rowOf } from '../Town';
import { PartsBin, chamferBox, chamferCylinder } from '../ChamferKit';

/**
 * What the buildings of a team's factory are put together from.
 *
 * Every building is drawn in its own metres with a `Pen` that knows where it
 * stands, and goes into a handful of heaps, one to a material, so a whole site
 * is about ten draw calls however large the team has grown.
 */

/** A point on the ground, metres: right, and toward the front. */
export type Pt = readonly [number, number];

/** Lists a floor plan front-left first and round by the right, which is what makes its walls face out. */
function outward(plan: readonly Pt[]): Pt[] {
  let area = 0;
  plan.forEach(([x, z], i) => { const [u, v] = plan[(i + 1) % plan.length]; area += x * v - u * z; });
  return area < 0 ? [...plan] : [...plan].reverse();
}

/** The same plan with every wall moved out by so many metres, or in when negative. */
export function grow(plan: readonly Pt[], by: number): Pt[] {
  const p = outward(plan), n = p.length;
  const out = (i: number): Pt => {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % n], l = Math.hypot(bx - ax, bz - az) || 1;
    return [-(bz - az) / l, (bx - ax) / l];
  };
  return p.map(([x, z], i) => {
    const a = out((i + n - 1) % n), b = out(i), k = by / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k];
  });
}

export const rect = (x: number, z: number, w: number, d: number): Pt[] =>
  [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];

/** A long building whose front swells and whose back is hollow, in steps of one bay. */
export function crescent(x: number, z: number, w: number, d: number, front: number, back: number): Pt[] {
  const n = Math.max(2, Math.round(w / BAY_M)), plan: Pt[] = [];
  const bow = (t: number): number => 1 - (2 * t - 1) ** 2;
  for (let i = 0; i <= n; i++) plan.push([x + (i / n - 0.5) * w, z + d / 2 - front / 2 + front * bow(i / n)]);
  for (let i = n; i >= 0; i--) plan.push([x + (i / n - 0.5) * w, z - d / 2 - front / 2 + back * bow(i / n)]);
  return plan;
}

const lin = (hex: number): [number, number, number] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** Walls made of photographed bays. The attributes are the ones `Town` gives its houses. */
class Walls {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly bay: number[] = [];
  private readonly face: number[] = [];
  private readonly tint: number[] = [];

  quad(a: THREE.Vector3, b: THREE.Vector3, high: number, na: THREE.Vector3, nb: THREE.Vector3,
    uv: readonly [number, number, number, number], row: number, seed: number, foot: number, tint: readonly [number, number, number]): void {
    const at = (v: THREE.Vector3, up: number, n: THREE.Vector3, u: number, w: number): void => {
      this.pos.push(v.x, v.y + up, v.z); this.nor.push(n.x, n.y, n.z); this.bay.push(u, w);
      this.face.push(row, seed, 1, v.y + up - foot); this.tint.push(...tint);
    };
    at(a, 0, na, uv[0], uv[1]); at(b, 0, nb, uv[2], uv[1]); at(b, high, nb, uv[2], uv[3]);
    at(a, 0, na, uv[0], uv[1]); at(b, high, nb, uv[2], uv[3]); at(a, high, na, uv[0], uv[3]);
  }

  geometry(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['aBay', this.bay, 2], ['aFace', this.face, 4], ['aTint', this.tint, 3]] as const) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    }
    return g;
  }
}

/** Stands in for a heap and only remembers how far everything reached. */
class Tape extends PartsBin {
  constructor(private readonly far: THREE.Box3) { super(); }
  private read(geo: THREE.BufferGeometry, m?: THREE.Matrix4): void {
    geo.computeBoundingBox();
    const b = geo.boundingBox!.clone();
    if (m) b.applyMatrix4(m);
    this.far.union(b);
  }
  override addAt(geo: THREE.BufferGeometry, _c: THREE.ColorRepresentation, m: THREE.Matrix4): void { this.read(geo, m); }
  override addRaw(geo: THREE.BufferGeometry): void { this.read(geo); geo.dispose(); }
}

export type Heap = 'solid' | 'metal' | 'gloss' | 'glass' | 'glow';

/** All the heaps of one site, and the few things that are objects of their own. */
export class Yard {
  readonly walls = new Walls();
  readonly bins: Record<Heap, PartsBin> = {
    solid: new PartsBin(), metal: new PartsBin(), gloss: new PartsBin(), glass: new PartsBin(), glow: new PartsBin(),
  };
  /** Names and marks: their own pictures, so their own meshes. */
  readonly signs: { text: string; mark: boolean; at: THREE.Matrix4; high: number; ground: number | null; ink: number }[] = [];
  /** Lamps that throw a pool of light: x, z, metres across. */
  readonly pools: [number, number, number][] = [];
  constructor(readonly evening: boolean) {}
}

/** How much room something takes, by drawing it once on nothing. */
export function measure(draw: (p: Pen) => void): THREE.Box3 {
  const far = new THREE.Box3(), yard = new Yard(false);
  for (const k of Object.keys(yard.bins) as Heap[]) yard.bins[k] = new Tape(far);
  draw(new Pen(yard, 0, 0));
  return far;
}

export interface Colours { team: number; accent: number; trim: number }

/** The one of the team's colours that can be read on a pale wall. */
export function inkOf(c: Colours): number {
  const dark = (n: number): boolean => { const { r, g, b } = new THREE.Color(n); return 0.21 * r + 0.72 * g + 0.07 * b < 0.16; };
  return dark(c.team) ? c.team : dark(c.accent) ? c.accent : 0x20262c;
}

/** A flat colour made lighter or darker, for the second tone of a paint. */
export const shade = (hex: number, k: number): number => new THREE.Color(hex).multiplyScalar(k).getHex();

export class Pen {
  private readonly m: THREE.Matrix4;
  private readonly turnOnly: THREE.Matrix4;
  constructor(readonly yard: Yard, readonly ox: number, readonly oz: number, readonly yaw = 0, readonly oy = 0) {
    this.turnOnly = new THREE.Matrix4().makeRotationY(yaw);
    this.m = this.turnOnly.clone().setPosition(ox, oy, oz);
  }

  /** The same pen moved within its own building. */
  moved(x: number, z: number, yaw = 0, y = 0): Pen {
    const v = this.world(x, y, z);
    return new Pen(this.yard, v.x, v.z, this.yaw + yaw, v.y);
  }

  world(x: number, y: number, z: number): THREE.Vector3 { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }

  put(heap: Heap, geo: THREE.BufferGeometry, colour: number, local: THREE.Matrix4): void {
    this.yard.bins[heap].addAt(geo, colour, new THREE.Matrix4().multiplyMatrices(this.m, local));
    geo.dispose();
  }

  /** A box standing on `y`. */
  box(heap: Heap, w: number, h: number, d: number, colour: number, x: number, y: number, z: number, bevel = 0.06, turn?: THREE.Euler): void {
    const local = turn ? new THREE.Matrix4().makeRotationFromEuler(turn) : new THREE.Matrix4();
    this.put(heap, chamferBox(w, h, d, bevel), colour, local.setPosition(x, y + h / 2, z));
  }

  /** A round thing standing on `y`, or lying along x or z with its middle at `y`. */
  round(heap: Heap, r: number, h: number, colour: number, x: number, y: number, z: number, along: 'x' | 'y' | 'z' = 'y', sides = 18): void {
    const local = new THREE.Matrix4();
    if (along === 'x') local.makeRotationZ(Math.PI / 2); else if (along === 'z') local.makeRotationX(Math.PI / 2);
    this.put(heap, chamferCylinder(r, h, sides, Math.min(0.08, h * 0.2)), colour, local.setPosition(x, along === 'y' ? y + h / 2 : y, z));
  }

  /** A solid with this floor plan, its upper edge cut so it catches the light. */
  slab(heap: Heap, plan: readonly Pt[], y0: number, y1: number, colour: number): void {
    const p = outward(plan), cut = Math.min(0.07, (y1 - y0) * 0.35), q = grow(p, -cut), pos: number[] = [];
    const tri = (...v: number[]): void => { pos.push(...v); };
    const side = (a: readonly Pt[], ya: number, b: readonly Pt[], yb: number): void => a.forEach((_, i) => {
      const j = (i + 1) % a.length;
      tri(a[i][0], ya, a[i][1], a[j][0], ya, a[j][1], b[j][0], yb, b[j][1]);
      tri(a[i][0], ya, a[i][1], b[j][0], yb, b[j][1], b[i][0], yb, b[i][1]);
    });
    side(p, y0, p, y1 - cut);
    side(p, y1 - cut, q, y1);
    const flat = q.map(([x, z]) => new THREE.Vector2(x, -z));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
      tri(q[a][0], y1, q[a][1], q[b][0], y1, q[b][1], q[c][0], y1, q[c][1]);
      tri(p[a][0], y0, p[a][1], p[c][0], y0, p[c][1], p[b][0], y0, p[b][1]);
    }
    this.raw(heap, pos, colour);
  }

  /** A wall all the way round, so thick, with a flat top: a parapet, a pool's edge. */
  ring(heap: Heap, plan: readonly Pt[], thick: number, y0: number, y1: number, colour: number): void {
    const p = outward(plan), q = grow(p, -thick), pos: number[] = [];
    p.forEach((_, i) => {
      const j = (i + 1) % p.length;
      const quad = (a: Pt, ya: number, b: Pt, yb: number, c: Pt, yc: number, d: Pt, yd: number): void => {
        pos.push(a[0], ya, a[1], b[0], yb, b[1], c[0], yc, c[1], a[0], ya, a[1], c[0], yc, c[1], d[0], yd, d[1]);
      };
      quad(p[i], y0, p[j], y0, p[j], y1, p[i], y1);
      quad(q[j], y0, q[i], y0, q[i], y1, q[j], y1);
      quad(p[i], y1, p[j], y1, q[j], y1, q[i], y1);
    });
    this.raw(heap, pos, colour);
  }

  private raw(heap: Heap, pos: number[], colour: number): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.applyMatrix4(this.m);
    this.yard.bins[heap].addRaw(g, colour);
  }

  /** Storeys of photographed bays round a floor plan. `first` counts storeys from the ground, which is 0. */
  wall(plan: readonly Pt[], y: number, high: number, storeys: number, row: string, first: number, paint: number, seed: number, sides?: (i: number, n: number) => boolean): void {
    const p = outward(plan), n = p.length, id = rowOf(row), tint = lin(paint);
    const dir = p.map(([x, z], i) => { const [u, v] = p[(i + 1) % n], l = Math.hypot(u - x, v - z) || 1; return [-(v - z) / l, (u - x) / l] as const; });
    let u = Math.floor(seed * 13) % 60;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, long = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]);
      const bays = Math.max(1, Math.round(long / BAY_M));
      if (long > 0.2 && (!sides || sides(i, n))) {
        // Two walls that meet almost in line are one curve, and are lit as one.
        const soft = (k: number): THREE.Vector3 => {
          const a = dir[k], b = dir[i], d = a[0] * b[0] + a[1] * b[1];
          return new THREE.Vector3(d > 0.9 ? a[0] + b[0] : b[0], 0, d > 0.9 ? a[1] + b[1] : b[1]).normalize().transformDirection(this.turnOnly);
        };
        const a = this.world(p[i][0], y, p[i][1]), b = this.world(p[j][0], y, p[j][1]);
        this.yard.walls.quad(a, b, high * storeys, soft((i + n - 1) % n), soft(j), [u, first, u + bays, first + storeys], id, Math.floor(seed) % 97, this.oy, tint);
      }
      u += bays;
    }
  }

  /** A pipe along a path, as wide as it says at each point. */
  tube(heap: Heap, path: readonly THREE.Vector3[], wide: (t: number) => number, colour: number, closed = false, sides = 20): void {
    const n = path.length, last = closed ? n : n - 1, pos: number[] = [], nor: number[] = [];
    const rings = path.map((c, i) => {
      const ahead = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], behind = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
      const t = new THREE.Vector3().subVectors(ahead, behind).normalize();
      const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, t);
      const r = wide(i / last);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const a = (k / sides) * Math.PI * 2, d = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        return { p: c.clone().addScaledVector(d, r), d };
      });
    });
    for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [rings[i][k], rings[(i + 1) % n][k], rings[(i + 1) % n][k + 1], rings[i][k + 1]];
      for (const v of [a, b, c, a, c, d]) { pos.push(v.p.x, v.p.y, v.p.z); nor.push(v.d.x, v.d.y, v.d.z); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.put(heap, g, colour, new THREE.Matrix4());
  }

  /** A band round a pipe where two lengths of it are bolted together. */
  hoop(heap: Heap, at: THREE.Vector3, toward: THREE.Vector3, r: number, thick: number, colour: number): void {
    const g = new THREE.TorusGeometry(r, thick, 6, 24);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toward.clone().normalize());
    this.put(heap, bare(g), colour, new THREE.Matrix4().makeRotationFromQuaternion(turn).setPosition(at));
  }

  /** The team's name or its mark, facing the front of this pen, standing on `y`. */
  sign(text: string, x: number, y: number, z: number, high: number, o: { mark?: boolean; ground?: number | null; ink?: number; flat?: boolean; turn?: number } = {}): void {
    const local = new THREE.Matrix4().makeRotationY(o.turn ?? 0);
    if (o.flat) local.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    local.setPosition(x, o.flat ? y : y + high / 2, z);
    this.yard.signs.push({ text, mark: o.mark ?? false, high, ground: o.ground ?? null, ink: o.ink ?? 0xffffff, at: new THREE.Matrix4().multiplyMatrices(this.m, local) });
  }

  /** Light that shows. By day a lamp is only a pale thing. */
  lamp(w: number, h: number, d: number, x: number, y: number, z: number, colour = 0xffd9a0, turn?: THREE.Euler): void {
    this.box(this.yard.evening ? 'glow' : 'solid', w, h, d, this.yard.evening ? colour : 0xd8dcdf, x, y, z, 0, turn);
  }

  pool(x: number, z: number, wide: number): void {
    const v = this.world(x, 0, z);
    this.yard.pools.push([v.x, v.z, wide]);
  }

  // --- Bigger pieces --------------------------------------------------------

  /** Floors of offices with a thin white line at every storey. Returns the height of the roof. */
  office(plan: readonly Pt[], o: {
    floors: number; ground: string; body: string; back?: string; paint: number; slab: number;
    y?: number; high?: number; over?: number; seed: number; deck?: number;
  }): number {
    const high = o.high ?? STOREY_M + 0.35, over = o.over ?? 0.45;
    let y = o.y ?? 0;
    this.slab('solid', grow(plan, 0.5), y - 0.4, y + 0.12, 0xb9b6ae);
    for (let f = 0; f < o.floors; f++) {
      const row = f === 0 ? o.ground : o.body;
      // Glass at the front and the ends, plainer behind.
      const front = (i: number, n: number): boolean => i < n / 2 || !o.back || f === 0;
      // Every storey is told it is the lowest: people hang no curtains at work.
      this.wall(plan, y, high, 1, row, 0, o.paint, o.seed + f * 7, front);
      if (o.back && f > 0) this.wall(plan, y, high, 1, o.back, 0, o.paint, o.seed + f * 7 + 3, (i, n) => !front(i, n));
      y += high;
      this.slab('solid', grow(plan, over), y - 0.22, y + 0.12, o.slab);
    }
    this.ring('solid', grow(plan, over - 0.05), 0.35, y + 0.1, y + 0.95, o.slab);
    this.slab('solid', grow(plan, over - 0.45), y + 0.1, y + 0.2, o.deck ?? 0x6a6e72);
    return y + 0.2;
  }

  /** A workshop: a steel frame in ribbed sheet, with a band in the team's colour. */
  hall(x: number, z: number, w: number, d: number, h: number, o: {
    clad: number; band?: number; roof?: 'flat' | 'saw' | 'ridge'; lights?: boolean; trim?: number;
  }): void {
    const trim = o.trim ?? 0xe4e6e8, night = this.yard.evening;
    this.box('solid', w + 0.5, 0.7, d + 0.5, 0x9c9a95, x, -0.35, z, 0.05);
    this.box('metal', w, h, d, o.clad, x, 0, z, 0.05);
    if (o.band !== undefined) this.box('gloss', w + 0.12, 0.8, d + 0.12, o.band, x, h - 1.6, z, 0.03);
    this.ring('solid', rect(x, z, w + 0.5, d + 0.5), 0.45, h - 0.25, h + 0.42, trim);
    if (o.roof === 'saw') {
      // North lights: a steep pane and a long slope, over and over.
      const n = Math.max(2, Math.round(w / 5.4)), step = (w - 1) / n;
      for (let i = 0; i < n; i++) {
        const x0 = x - w / 2 + 0.5 + i * step, rise = 2, plan = (y: number, a: number, b: number): void => {
          const g = new THREE.BufferGeometry(), half = d / 2 - 0.5;
          const v = [[a, y, half], [b, y + rise, half], [b, y + rise, -half], [a, y, half], [b, y + rise, -half], [a, y, -half]];
          g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals();
          if (g.getAttribute('normal').getY(0) < 0) { for (const k of [0, 3]) { const t = v[k + 1]; v[k + 1] = v[k + 2]; v[k + 2] = t; } g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals(); }
          this.put('metal', g, 0xb9bfc4, new THREE.Matrix4());
        };
        plan(h + 0.1, x0, x0 + step * 0.82);
        const lean = Math.atan2(step * 0.18, 2);
        this.box(night ? 'glow' : 'glass', 0.08, 2.03, d - 1.1, night ? 0xffd7a0 : 0x24343d, x0 + step * 0.91, h + 0.1, z, 0, new THREE.Euler(0, 0, lean));
        for (const s of [-1, 1]) {
          const g = new THREE.BufferGeometry(), zz = z + s * (d / 2 - 0.5);
          const v = [[x0, h + 0.1, zz], [x0 + step, h + 0.1, zz], [x0 + step * 0.82, h + 2.1, zz]];
          if (s < 0) v.reverse();
          g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals();
          this.put('metal', g, o.clad, new THREE.Matrix4());
        }
      }
      return;
    }
    this.box('metal', w - 0.6, 0.12, d - 0.6, 0xb4babf, x, h - 0.04, z, 0);
    if (o.lights === false) return;
    // Roof lights in rows, with a gap for the plant.
    const n = Math.max(1, Math.floor((w - 3) / 5)), m = Math.max(1, Math.floor((d - 3) / 6));
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      const lx = x + (i - (n - 1) / 2) * 5, lz = z + (k - (m - 1) / 2) * 6;
      this.box('solid', 1.9, 0.34, 3.4, 0xe9ebec, lx, h + 0.06, lz, 0.04);
      this.box(night ? 'glow' : 'glass', 1.6, 0.1, 3.1, night ? 0xffd9a6 : 0x4a5d66, lx, h + 0.36, lz, 0);
    }
  }

  /** What keeps a building going, on its roof. */
  plant(x: number, y: number, z: number, n: number, seed: number): void {
    for (let i = 0; i < n; i++) {
      const w = 1.7 + ((seed + i * 3) % 4) * 0.35, px = x + (i - (n - 1) / 2) * 3.1;
      this.box('metal', w, 1.15, 1.6, 0xa9afb3, px, y + 0.18, z, 0.05);
      this.round('solid', 0.52, 0.12, 0x33383c, px, y + 1.33, z, 'y', 14);
      this.box('solid', w + 0.2, 0.18, 1.8, 0x6b7073, px, y, z, 0);
    }
    this.box('gloss', 0.42, 0.42, n * 3.1, 0xc6cbce, x + n * 1.5 + 0.6, y + 0.3, z, 0.04, new THREE.Euler(0, Math.PI / 2, 0));
  }

  /** Rows of solar panels. */
  panels(x: number, y: number, z: number, w: number, rows: number): void {
    for (let i = 0; i < rows; i++) {
      const pz = z + (i - (rows - 1) / 2) * 2.3, lean = new THREE.Euler(0.24, 0, 0);
      this.box('glass', w, 0.07, 1.65, 0x16233c, x, y + 0.42, pz, 0, lean);
      for (let k = 0; k <= Math.round(w / 1.7); k++) this.box('solid', 0.05, 0.09, 1.66, 0x9aa4ad, x - w / 2 + (k * w) / Math.round(w / 1.7), y + 0.42, pz, 0, lean);
    }
  }

  /** A roller door, or the light and the floor inside an open one. */
  door(x: number, z: number, w: number, h: number, colour: number, open = false): void {
    this.box('solid', w + 0.5, h + 0.35, 0.3, 0xe4e6e8, x, 0, z - 0.06, 0.03);
    if (!open) { this.box('metal', w, h, 0.18, colour, x, 0, z + 0.06, 0); return; }
    this.box('solid', w, h, 0.05, 0x15181b, x, 0, z + 0.1, 0);
    if (this.yard.evening) this.box('glow', w * 0.94, h * 0.86, 0.04, 0xffcf96, x, 0.1, z + 0.12, 0);
  }
}

/** A three.js shape stripped to what the heaps hold. */
export function bare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  if (flat !== g) g.dispose();
  return flat;
}
