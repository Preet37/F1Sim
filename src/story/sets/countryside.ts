import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadTexture } from '../../render/PhotoMaterials';
import { Trees, type Plant, type TreeKind } from '../../render/Trees';
import { treeSheet, wantTrees } from '../../render/WorldAssets';
import { seeded } from '../people/motion';

/**
 * What goes past the windows of Jet's van, and the two places it stops at.
 *
 * The trees, the ground and the walls are the scans the circuits are built with.
 * Daylight is worked into the colours here, because the lamps of a scene reach
 * no further than the people in it. Anything that did not arrive is left plain.
 */

/** Metres after which the country begins again. */
export const LOOP = 220;
/** The van keeps to the right, so the middle of the road is here. */
const MID = 1.75, EDGE = 3.6;

/** Colours a shape by the sun, which is up on the left and a little ahead, and the sky. `flat`: as it is, for what is lit from inside. */
export const paint = (g: THREE.BufferGeometry, colour: number, flat = 0, uv = false): THREE.BufferGeometry => {
  const c = new THREE.Color(colour), n = g.getAttribute('normal'), out = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const sun = Math.max(0, n.getX(i) * 0.50 + n.getY(i) * 0.74 + n.getZ(i) * 0.45), sky = 0.5 + 0.5 * n.getY(i), k = flat ? 1 : 0.30 + 0.28 * sky + 0.72 * sun;
    out[i * 3] = c.r * k * (flat ? 1 : 1.04); out[i * 3 + 1] = c.g * k; out[i * 3 + 2] = c.b * (flat ? 1 : k * 0.94 + 0.03);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); if (!uv) g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

/** The bays used here, in the order they lie in the sheet of house fronts, and where each goes. Four across, two down. */
const BAYS = { blank: 0, open: 1, small: 13, portal: 7, rustic: 9, stone: 14, tiles: 12, glazed: 10 } as const;
type Bay = keyof typeof BAYS;
const CELLS = Object.keys(BAYS) as Bay[];
const BAY = 3.4, STOREY = 3.0;

/** One quad, or a row of them, of a wall. `uv` runs over the cell of a bay. */
class Sheet {
  private readonly at: number[] = []; private readonly n: number[] = []; private readonly c: number[] = []; private readonly uv: number[] = [];
  /** Four corners, from the lower left as seen from outside, against the clock. */
  quad(p: readonly THREE.Vector3[], bay: Bay, colour: number, flat = false, part: readonly number[] = [0, 0, 1, 1]): void {
    const normal = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[3].clone().sub(p[0])).normalize();
    const i = CELLS.indexOf(bay), in_ = 0.012, u = (k: number): number => (i % 4 + in_ + k * (1 - 2 * in_)) / 4, v = (k: number): number => (1 - Math.floor(i / 4) + in_ + k * (1 - 2 * in_)) / 2;
    const c = new THREE.Color(colour), sun = Math.max(0, normal.x * 0.50 + normal.y * 0.74 + normal.z * 0.45), k = flat ? 1.6 : (0.30 + 0.28 * (0.5 + 0.5 * normal.y) + 0.72 * sun) * 1.7;
    const uvs = [[part[0], part[1]], [part[2], part[1]], [part[2], part[3]], [part[0], part[3]]];
    for (const j of [0, 1, 2, 0, 2, 3]) {
      this.at.push(p[j].x, p[j].y, p[j].z); this.n.push(normal.x, normal.y, normal.z); this.uv.push(u(uvs[j][0]), v(uvs[j][1]));
      // Darker at the foot of a wall, where it is damp and the ground takes the sky away.
      const low = flat ? 1 : 0.80 + 0.20 * Math.min(1, p[j].y / 1.6); this.c.push(c.r * k * low, c.g * k * low, c.b * k * low);
    }
  }
  /** A wall from a to b, seen with a on the left. */
  wall(a: readonly number[], b: readonly number[], from: number, to: number, bays: (i: number, floor: number, n: number) => Bay, colour: number): void {
    const A = new THREE.Vector3(a[0], 0, a[1]), B = new THREE.Vector3(b[0], 0, b[1]), n = Math.max(1, Math.round(A.distanceTo(B) / BAY)), floors = Math.max(1, Math.round((to - from) / STOREY));
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const l = A.clone().lerp(B, i / n), r = A.clone().lerp(B, (i + 1) / n), y0 = from + (to - from) * f / floors, y1 = from + (to - from) * (f + 1) / floors;
      this.quad([l.clone().setY(y0), r.clone().setY(y0), r.setY(y1), l.setY(y1)], bays(i, f, n), colour);
    }
  }
  /** A sloping roof of tiles, cut into squares so that the tiles keep their size. */
  roof(p: readonly THREE.Vector3[], colour: number, size = 3): void {
    const n = Math.max(1, Math.round(p[0].distanceTo(p[1]) / size)), m = Math.max(1, Math.round(p[0].distanceTo(p[3]) / size));
    const at = (s: number, t: number): THREE.Vector3 => p[0].clone().lerp(p[1], s).lerp(p[3].clone().lerp(p[2], s), t);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) this.quad([at(i / n, j / m), at((i + 1) / n, j / m), at((i + 1) / n, (j + 1) / m), at(i / n, (j + 1) / m)], 'tiles', colour);
  }
  mesh(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return new THREE.Mesh(g, m);
  }
}
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A house with a pitched roof. The ridge runs along z when `along`. */
function house(s: Sheet, plain: THREE.BufferGeometry[], x: number, z: number, w: number, d: number, floors: number, wall: number, roof: number, along: boolean, seed: number, brick = false): void {
  const h = floors * STOREY + 0.3, a = w / 2, b = d / 2, r = seeded('house' + seed), blank: Bay = brick ? 'stone' : 'blank', window: Bay = brick ? 'rustic' : r() > 0.5 ? 'open' : 'small';
  const bays = (i: number, f: number, n: number): Bay => (f === 0 && i === Math.floor(n / 2) ? (n > 1 ? 'portal' : window) : (i * 7 + f * 3 + seed) % 4 === 0 ? blank : window);
  s.wall([x + a, z - b], [x - a, z - b], 0, h, bays, wall); s.wall([x - a, z + b], [x + a, z + b], 0, h, bays, wall);
  s.wall([x - a, z - b], [x - a, z + b], 0, h, bays, wall); s.wall([x + a, z + b], [x + a, z - b], 0, h, bays, wall);
  const o = 0.45, up = (along ? a : b) * 0.86, top = h + up, low = h - o * 0.86;
  if (along) {
    s.roof([V(x - a - o, low, z - b - o), V(x - a - o, low, z + b + o), V(x, top, z + b + o), V(x, top, z - b - o)], roof); s.roof([V(x + a + o, low, z + b + o), V(x + a + o, low, z - b - o), V(x, top, z - b - o), V(x, top, z + b + o)], roof);
  } else {
    s.roof([V(x + a + o, low, z - b - o), V(x - a - o, low, z - b - o), V(x - a - o, top, z), V(x + a + o, top, z)], roof); s.roof([V(x - a - o, low, z + b + o), V(x + a + o, low, z + b + o), V(x + a + o, top, z), V(x - a - o, top, z)], roof);
  }
  // The two ends under the roof, a gutter, and a chimney.
  for (const e of [-1, 1]) {
    const g = new THREE.BufferGeometry(), p = along ? [[x + e * a, h, z + e * b], [x, top - 0.05, z + e * b], [x - e * a, h, z + e * b]] : [[x + e * a, h, z - e * b], [x + e * a, top - 0.05, z], [x + e * a, h, z + e * b]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.computeVertexNormals(); plain.push(paint(g, wall));
    plain.push(paint(along ? box(0.12, 0.12, d + 0.9, x + e * (a + o), low + 0.02, z) : box(w + 0.9, 0.12, 0.12, x, low + 0.02, z + e * (b + o)), 0x5b5f60));
  }
  const cx = along ? x + a * 0.35 : x + a * 0.6, cz = along ? z + b * 0.5 : z + b * 0.3;
  plain.push(paint(box(0.75, 1.9, 0.75, cx, top - 0.35, cz), brick ? 0x8c5b45 : 0xa7988a), paint(box(0.92, 0.12, 0.92, cx, top + 0.6, cz), 0x6e6258), paint(new THREE.CylinderGeometry(0.13, 0.16, 0.42, 9).translate(cx, top + 0.85, cz), 0xa35a3c));
}

function church(s: Sheet, plain: THREE.BufferGeometry[], x: number, z: number, k: number, wall: number): void {
  const w = 13.6 * k, d = 7.6 * k, h = 5.4 * k, t = 2.1 * k, tall = 14 * k, tx = x - w / 2 - t * 0.6, none = (): Bay => 'stone';
  for (const [a, b] of [[[x + w / 2, z - d / 2], [x - w / 2, z - d / 2]], [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2]], [[x - w / 2, z - d / 2], [x - w / 2, z + d / 2]], [[x + w / 2, z + d / 2], [x + w / 2, z - d / 2]]]) s.wall(a, b, 0, h, none, wall);
  for (const [a, b] of [[[tx + t, z - t], [tx - t, z - t]], [[tx - t, z + t], [tx + t, z + t]], [[tx - t, z - t], [tx - t, z + t]], [[tx + t, z + t], [tx + t, z - t]]]) s.wall(a, b, 0, tall, none, wall);
  const top = h + d * 0.62;
  s.roof([V(x + w / 2 + 0.3, h - 0.3, z - d / 2 - 0.4), V(x - w / 2, h - 0.3, z - d / 2 - 0.4), V(x - w / 2, top, z), V(x + w / 2 + 0.3, top, z)], 0x5d6470); s.roof([V(x - w / 2, h - 0.3, z + d / 2 + 0.4), V(x + w / 2 + 0.3, h - 0.3, z + d / 2 + 0.4), V(x + w / 2 + 0.3, top, z), V(x - w / 2, top, z)], 0x5d6470);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x + w / 2, h, z - d / 2, x + w / 2, top - 0.05, z, x + w / 2, h, z + d / 2], 3)); g.computeVertexNormals(); plain.push(paint(g, wall));
  // Tall windows with round heads between buttresses, the openings the bells are behind, a clock, and the spire.
  const slit = (px: number, py: number, pz: number, W: number, H: number, side: number): void => { plain.push(paint(box(W + 0.24, H + 0.2, 0.1, px, py, pz), 0xb9b09b), paint(new THREE.CylinderGeometry(W / 2 + 0.12, W / 2 + 0.12, 0.1, 18).rotateX(Math.PI / 2).translate(px, py + H / 2, pz), 0xb9b09b), paint(box(W, H, 0.14, px, py, pz + side * 0.01), 0x262c33, 1), paint(new THREE.CylinderGeometry(W / 2, W / 2, 0.14, 18).rotateX(Math.PI / 2).translate(px, py + H / 2, pz + side * 0.01), 0x262c33, 1)); };
  for (const e of [-1, 1]) {
    for (let i = 0; i < 4; i++) slit(x - w / 2 + w * (i + 0.6) / 4.2, h * 0.52, z + e * d / 2, 0.8 * k, h * 0.42, e);
    for (let i = 0; i <= 4; i++) plain.push(paint(box(0.45 * k, h * 0.8, 0.5 * k, x - w / 2 + w * (i + 0.06) / 4.2, h * 0.4, z + e * (d / 2 + 0.2 * k)), 0xb5aa92));
    slit(tx, tall - 2.2 * k, z + e * t, 0.9 * k, 1.8 * k, e);
    plain.push(paint(new THREE.CylinderGeometry(0.72 * k, 0.72 * k, 0.1, 24).rotateX(Math.PI / 2).translate(tx, tall - 5.2 * k, z + e * (t + 0.02)), 0xece6d2), paint(box(0.06 * k, 0.55 * k, 0.12, tx, tall - 5.0 * k, z + e * (t + 0.04)), 0x20242a), paint(box(0.4 * k, 0.06 * k, 0.12, tx + 0.17 * k, tall - 5.2 * k, z + e * (t + 0.04)), 0x20242a));
  }
  plain.push(paint(box(2 * t + 0.5, 0.3, 2 * t + 0.5, tx, tall, z), 0xb5aa92), paint(new THREE.CylinderGeometry(0.02, t * 1.36, 8.5 * k, 8).toNonIndexed().translate(tx, tall + 4.35 * k, z), 0x5a6570), paint(box(0.08, 1.2 * k, 0.08, tx, tall + 9 * k, z), 0xc9a13e), paint(box(0.6 * k, 0.08, 0.08, tx, tall + 9.1 * k, z), 0xc9a13e));
}

// ---------------------------------------------------------------------------
// The ground
// ---------------------------------------------------------------------------

const noise = (x: number, z: number): number => { const h = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, X = Math.floor(x), Z = Math.floor(z), u = x - X, v = z - Z, f = (t: number): number => t * t * (3 - 2 * t); return (h(X, Z) * (1 - f(u)) + h(X + 1, Z) * f(u)) * (1 - f(v)) + (h(X, Z + 1) * (1 - f(u)) + h(X + 1, Z + 1) * f(u)) * f(v); };

/** Ground between two lines along the road. `colour` is asked for every corner. */
function strip(xs: readonly number[], step: number, size: number, y: number, z0: number, z1: number, colour: (x: number, z: number, out: THREE.Color) => void): THREE.BufferGeometry {
  const at: number[] = [], c: number[] = [], uv: number[] = [], index: number[] = [], k = new THREE.Color(), n = Math.round((z1 - z0) / step);
  for (let j = 0; j <= n; j++) for (const x of xs) { const z = z0 + j * step; at.push(x, y, z); uv.push(x / size, z / size); colour(x, z, k); c.push(k.r, k.g, k.b); }
  for (let j = 0; j < n; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + xs.length; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(index); return g;
}

/** Grass long enough to be seen as blades, along both sides of the road. */
function tufts(m: THREE.Material, spots: readonly (readonly [x: number, z: number, k: number, dry: number])[]): THREE.InstancedMesh {
  const at: number[] = [], c: number[] = [], r = seeded('blades');
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.3, x = Math.cos(a) * r() * 0.12, z = Math.sin(a) * r() * 0.12, h = 0.14 + r() * 0.2, w = 0.011, lean = 0.05 + r() * 0.12, b = r() * 6.3, cx = Math.cos(b) * w, cz = Math.sin(b) * w;
    at.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean); for (const k of [0.45, 0.45, 1.25]) c.push(k, k, k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const mesh = new THREE.InstancedMesh(g, m, spots.length), p = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), green = new THREE.Color(0x6f8a3c), straw = new THREE.Color(0xb7a765);
  spots.forEach(([x, z, k, dry], i) => { mesh.setMatrixAt(i, p.compose(V(x, -0.02, z), q.setFromAxisAngle(up, i * 2.4), V(k, k, k))); mesh.setColorAt(i, green.clone().lerp(straw, dry)); });
  mesh.frustumCulled = false; return mesh;
}

// ---------------------------------------------------------------------------

export interface Countryside {
  /** One length of road and what stands beside it, three times over. */
  readonly strips: THREE.Group[];
  readonly stop: THREE.Group;
  readonly hospital: THREE.Group;
  readonly carpark: THREE.Group;
  readonly heron: THREE.Group;
  readonly lorry: THREE.Mesh;
  /** The trees take turns: the ones near the camera are drawn with their leaves. */
  update(dt: number): void;
  dispose(): void;
}

/** Has the pictures fetched, once, for as long as the scene lasts. */
export async function countrySheets(anisotropy: number): Promise<{ lawn: THREE.Texture | null; road: THREE.Texture | null; walls: THREE.Texture | null; paving: THREE.Texture | null }> {
  const base = `${(import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}assets/`;
  const kinds: TreeKind[] = ['ash', 'oak', 'bush'];
  const [lawn, road, paving, fronts] = await Promise.all([
    loadTexture(base + 'world/land/lawn.webp', true, anisotropy), loadTexture(base + 'materials/packed/asphalt-color.webp', true, anisotropy), loadTexture(base + 'materials/packed/concrete-color.webp', true, anisotropy),
    fetch(base + 'world/town/riviera-colour.webp').then(async (r) => (r.ok ? createImageBitmap(await r.blob()) : null)).catch(() => null), wantTrees(kinds, false, anisotropy).catch(() => {}),
  ]);
  let walls: THREE.Texture | null = null;
  if (fronts) {
    const c = document.createElement('canvas'), size = fronts.width; c.width = size * 4; c.height = size * 2; const g = c.getContext('2d')!;
    // The sheet lies on its head.
    CELLS.forEach((b, i) => { g.save(); g.translate(i % 4 * size, (Math.floor(i / 4) + 1) * size); g.scale(1, -1); g.drawImage(fronts, 0, BAYS[b] * size, size, size, 0, 0, size, size); g.restore(); });
    walls = new THREE.CanvasTexture(c); walls.colorSpace = THREE.SRGBColorSpace; walls.anisotropy = anisotropy; fronts.close();
  }
  return { lawn, road, walls, paving };
}

/** `only` one of the places beside the road, for a scene that never leaves it. */
export function countryside(sheets: Awaited<ReturnType<typeof countrySheets>>, day: THREE.Color, only?: 'stop' | 'carpark'): Countryside {
  const made: { dispose(): void }[] = [], near = new THREE.Vector3(0, 1.6, 0);
  const mat = (map: THREE.Texture | null, mean: number, more: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, map, ...more }); m.color.copy(day).multiplyScalar(map ? 1 / mean : 1); made.push(m); if (map) made.push(map); return m; };
  const plainMat = mat(null, 1), lawn = mat(sheets.lawn, 0.215), tar = mat(sheets.road, 0.0475), walls = mat(sheets.walls, 1), paving = mat(sheets.paving, 0.222), blade = mat(null, 1, { side: THREE.DoubleSide });
  // The tar was photographed in evening sun.
  if (sheets.road) { tar.color.r *= 0.80; tar.color.b *= 1.28; }
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { made.push(g); const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };
  const merged = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts)!; for (const p of parts) p.dispose(); return g; };
  const forests: { trees: Trees; root: THREE.Object3D }[] = [];
  const wood = (plants: Plant[], root: THREE.Object3D): void => {
    const trees = new Trees(plants, treeSheet, 'high'); trees.root.traverse((o) => { o.castShadow = false; }); root.add(trees.root); forests.push({ trees, root }); made.push(trees);
  };
  const sprig = (kind: TreeKind, x: number, z: number, tall: number, wide: number, r: () => number): Plant => ({ kind, x, y: -0.05, z, tall, wide, turn: r() * 6.28, tint: new THREE.Color().setRGB(0.92 + r() * 0.30, 1.0 + r() * 0.16, 0.72 + r() * 0.2).multiplyScalar(0.95 + r() * 0.35) });

  // The road and its fields.
  const r = seeded('two roads'), L = LOOP, field = (x: number, z: number, out: THREE.Color): void => {
    const s = x > MID ? 2 : 0, from = Math.abs(x - MID), i = Math.floor((((z % L) + L) % L) / (L / 6) - 0.001), crop = [0x6f8f45, 0x86994d, 0xc0a963, 0x66863f, 0x8c9f55, 0x5f7f3f][(i + s) % 6];
    out.setHex(from < 8.5 ? 0x71863f : crop).multiplyScalar(0.72 + 0.42 * noise(x * 0.21, z * 0.21) + 0.22 * noise(x * 0.05 + 9, z * 0.05)); if (from < EDGE + 0.7) out.lerp(new THREE.Color(0x8a7f62), 0.55);
  };
  const side = [0, 0.6, 1.4, 2.6, 4.2, 5.4, 6.6, 9, 12, 16, 22, 30, 42, 60, 85, 125];
  const ground = [strip(side.map((d) => MID - EDGE - d).reverse(), 4, 3.2, -0.03, 0, L, field), strip(side.map((d) => MID + EDGE + d), 4, 3.2, -0.03, 0, L, field)];
  // Tar, darker where the wheels run, with old repairs in it.
  const across = Array.from({ length: 17 }, (_, i) => MID - EDGE + i * EDGE / 8), road = strip(across, 2, 2.6, -0.005, 0, L, (x, z, out) => { const lane = Math.abs(Math.abs(x - MID) - 1.75), wheel = Math.max(0, 1 - Math.abs(lane - 0.75) / 0.45); out.setHex(0x5f6163).multiplyScalar(0.86 + 0.26 * noise(x * 0.6, z * 0.16) - 0.12 * wheel - (Math.abs(x - MID) > EDGE - 0.3 ? 0.1 : 0)); });
  const s = new Sheet(), plain: THREE.BufferGeometry[] = [];
  for (const x of [MID - 3.3, MID + 3.3]) for (let z = 0; z < L; z += 10) plain.push(paint(box(0.11, 0.01, 10, x, 0.0, z + 5), 0xb9bab4));
  for (let z = 0; z < L; z += 8) plain.push(paint(box(0.12, 0.01, 3.2, MID, 0.0, z + 2), 0xc4c4bd));
  for (let z = 6; z < L; z += 27.5) for (const e of [-1, 1]) plain.push(paint(box(0.11, 0.95, 0.09, MID + e * 4.2, 0.45, z), 0xe4e4de), paint(box(0.115, 0.16, 0.095, MID + e * 4.2, 0.76, z), 0x24282c), paint(box(0.05, 0.10, 0.1, MID + e * 4.2, 0.76, z), 0xc7461f, 1));
  // Poles with wires that sag, on her side.
  const pole = L / 5, px = MID + 8.1;
  for (let z = 0; z < L; z += pole) {
    plain.push(paint(new THREE.CylinderGeometry(0.09, 0.13, 7.4, 10).translate(px, 3.7, z), 0x6b5a48), paint(box(1.7, 0.11, 0.11, px, 6.7, z), 0x5d4e3f));
    for (const e of [-0.75, 0, 0.75]) { plain.push(paint(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 8).translate(px + e, 6.84, z), 0xb9c2c4)); const wire = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => V(px + e, 6.92 - 0.75 * (1 - (i / 3 - 1) ** 2), z + pole * i / 6))); plain.push(paint(new THREE.TubeGeometry(wire, 12, 0.012, 4), 0x2c2e30)); }
  }
  // A fence of posts and two wires where there are sheep.
  for (let z = 18; z < 52; z += 2.8) plain.push(paint(box(0.09, 1.15, 0.09, MID + 9.4, 0.52, z), 0x7a6a55));
  for (const y of [0.5, 0.95]) plain.push(paint(box(0.015, 0.015, 34, MID + 9.4, y, 35), 0x8b8f90));
  for (let i = 0; i < 15; i++) plain.push(...sheep(MID + 11 + r() * 13, 20 + r() * 30, r() * 6.3, r));
  church(s, plain, MID + 30, 80, 1, 0xd8cdb4); church(s, plain, MID + 44, 126, 1.6, 0xcfc6b6);
  house(s, plain, MID - 19, 60, 10.2, 7, 2, 0xe6dcc6, 0xa65f45, false, 1); house(s, plain, MID - 23, 76, 6.8, 10.2, 2, 0xc9785a, 0x6b6e74, true, 2, true); house(s, plain, MID - 27, 152, 13.6, 7.6, 2, 0xe9e2d2, 0xa8583c, false, 3); house(s, plain, MID + 22, 188, 10.2, 7, 1, 0xdcc39c, 0x8f5140, true, 4);
  // A barn, with its doors, and bales in the stubble.
  s.wall([MID - 34, 118], [MID - 34, 132], 0, 4.6, () => 'stone', 0xb98d6c); s.wall([MID - 24, 132], [MID - 24, 118], 0, 4.6, () => 'stone', 0xb98d6c); s.wall([MID - 24, 118], [MID - 34, 118], 0, 4.6, () => 'stone', 0xb98d6c); s.wall([MID - 34, 132], [MID - 24, 132], 0, 4.6, () => 'stone', 0xb98d6c);
  s.roof([V(MID - 34.6, 4.3, 117.5), V(MID - 34.6, 4.3, 132.5), V(MID - 29, 8.6, 132.5), V(MID - 29, 8.6, 117.5)], 0x8d5a48); s.roof([V(MID - 23.4, 4.3, 132.5), V(MID - 23.4, 4.3, 117.5), V(MID - 29, 8.6, 117.5), V(MID - 29, 8.6, 132.5)], 0x8d5a48);
  plain.push(paint(box(0.1, 3.4, 3.8, MID - 23.95, 1.7, 125), 0x5e3b2c), paint(box(0.12, 3.4, 0.08, MID - 23.94, 1.7, 125), 0x3a251c));
  for (let i = 0; i < 9; i++) plain.push(paint(new THREE.CylinderGeometry(0.72, 0.72, 1.25, 20).rotateZ(Math.PI / 2).rotateY(r() * 3).translate(MID - 14 - r() * 40, 0.68, L / 3 + 4 + r() * 28), 0xc9ad62));
  const spots: [number, number, number, number][] = [];
  // Nothing grows where the bus stop goes.
  const paved = (e: number, z: number): boolean => e < 0 && z > 4 && z < 42;
  for (let i = 0; i < 4200; i++) { const e = i % 2 ? 1 : -1, d = r() ** 1.5 * 5.2, z = r() * L; if (paved(e, z)) continue; spots.push([MID + e * (EDGE + 0.28 + d), z, 0.7 + r() * 0.9 + d * 0.1, r() * r() * 0.9]); }
  const plants: Plant[] = [];
  // Hedges close enough to go by quickly, with gaps to see through.
  for (const e of [-1, 1]) for (let z = 0; z < L; z += 1.55) { if (paved(e, z) || Math.sin(z * 0.114 + e) > (e > 0 ? 0.1 : 0.55)) continue; plants.push(sprig('bush', MID + e * (e > 0 ? 7.3 : 7.0) + (r() - 0.5) * 0.7, z + r(), 1.35 + r() * 0.7, 1.05 + r() * 0.4, r)); }
  for (let i = 0; i < 74; i++) { const e = i % 2 ? 1 : -1, x = MID + e * (10.5 + r() * r() * 70), z = r() * L; if (e > 0 && x < MID + 28 && z > 16 && z < 54) continue; if (paved(e, z) && x > MID - 30) continue; plants.push(sprig(r() > 0.45 ? 'oak' : 'ash', x, z, 6 + r() * 6, 0.95 + r() * 0.3, r)); }
  // Where one field ends and the next begins.
  for (const e of [-1, 1]) for (let k = 0; k < 6; k++) for (let x = 14; x < 100; x += 4.5 + r() * 4) if (!(e < 0 && k === 1 && x < 30)) plants.push(sprig(r() > 0.72 ? 'oak' : 'bush', MID + e * x, k * L / 6 + (r() - 0.5) * 2, r() > 0.72 ? 6 + r() * 3 : 2 + r() * 1.6, 1.1, r));
  const land = merged(ground), wall = s.mesh(walls), bits = merged(plain); made.push(land, road, wall.geometry, bits);
  const strips = [-1, 0, 1].map(() => {
    const g = new THREE.Group(), grass = tufts(blade, spots), house = new THREE.Mesh(wall.geometry, walls); house.frustumCulled = false; made.push(grass, grass.geometry);
    g.add(mesh(land, lawn), mesh(road, tar), house, mesh(bits, plainMat), grass); wood(plants, g); return g;
  });
  strips[1].children[0].onBeforeRender = (_r, _s, camera): void => { near.setFromMatrixPosition(camera.matrixWorld); };

  // The stop: paving, a wall with a garden behind it, a shelter, and a sign.
  const stop = new THREE.Group(), carpark = new THREE.Group();
  if (only !== 'carpark') {
    const w = new Sheet(), g: THREE.BufferGeometry[] = [], x = -3.9, seedy = seeded('garden'), garden: Plant[] = [];
    const pave = strip(Array.from({ length: 8 }, (_, i) => -5.85 + i * 0.6), 2, 1.8, 0.11, -18, 18, (a, b, out) => out.setHex(0xaaa69c).multiplyScalar(0.8 + 0.3 * noise(a, b * 0.7)));
    w.wall([-5.85, 18], [-5.85, -18], 0, 2.3, () => 'stone', 0xc9ae8b); g.push(paint(box(0.45, 0.13, 36, -5.98, 2.34, 0), 0x9a8b76), paint(box(0.2, 0.15, 36, -1.55, 0.055, 0), 0xb7b4ab));
    for (let z = -17; z < 18; z += 1.2) g.push(paint(box(0.205, 0.155, 0.015, -1.55, 0.056, z), 0x77756f));
    for (const z of [1.2, 4.2]) for (const dx of [0, -1.3]) g.push(paint(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 10).translate(x + dx, 1.3, z), 0x39434c));
    g.push(paint(box(1.75, 0.07, 3.5, x - 0.6, 2.53, 2.7), 0x39434c), paint(box(1.78, 0.03, 3.53, x - 0.6, 2.58, 2.7), 0x59646d), paint(box(0.03, 0.05, 3.0, x - 1.3, 0.42, 2.7), 0x39434c), paint(box(0.03, 0.05, 3.0, x - 1.3, 2.2, 2.7), 0x39434c));
    for (const dx of [-1.14, -1.0, -0.86]) g.push(paint(box(0.11, 0.035, 2.4, x + dx, 0.58, 2.7), 0x9b6b3e)); for (const z of [1.8, 3.6]) g.push(paint(box(0.36, 0.05, 0.05, x - 1.0, 0.53, z), 0x39434c), paint(box(0.05, 0.42, 0.05, x - 1.0, 0.33, z), 0x39434c));
    g.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 12).translate(-2.15, 1.5, 5.4), 0x5a636b), paint(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 32).rotateX(Math.PI / 2).translate(-2.15, 2.8, 5.4), 0xd9b32c), paint(box(0.30, 0.42, 0.03, -2.15, 1.62, 5.4), 0xe9e6dd), paint(box(0.24, 0.05, 0.035, -2.15, 1.76, 5.4), 0x2b5f86));
    for (let z = -17; z < 18; z += 1.7) garden.push(sprig('bush', -9.2 + seedy() * 0.5, z, 2.9 + seedy() * 0.8, 0.85, seedy)); for (const z of [-13, -4.5, 8.5, 15]) garden.push(sprig(z > 0 ? 'ash' : 'oak', -10.5 - seedy() * 3, z, 8 + seedy() * 3, 1.05, seedy));
    house(w, g, -17, 1, 6.8, 13.6, 2, 0xe4d6bd, 0xa65f45, true, 9);
    // What the poster is of.
    const c = document.createElement('canvas'); c.width = 256; c.height = 384; const t = c.getContext('2d')!; t.fillStyle = '#e8c95a'; t.fillRect(0, 0, 256, 384); t.fillStyle = '#c8432c'; t.beginPath(); t.arc(128, 150, 78, 0, 7); t.fill(); t.fillStyle = '#20262c'; t.fillRect(0, 215, 256, 26); t.font = "800 44px Archivo, sans-serif"; t.textAlign = 'center'; t.fillText('RACE', 128, 300); t.fillText('WEEKEND', 128, 346);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const poster = mesh(new THREE.PlaneGeometry(1.0, 1.5).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: day.clone().multiplyScalar(0.62) })); poster.position.set(-5.83, 1.3, -0.2); made.push(map, poster.material as THREE.Material);
    const wall2 = w.mesh(walls); wall2.frustumCulled = false; made.push(wall2.geometry);
    stop.add(mesh(pave, paving), wall2, mesh(merged(g), plainMat), poster); wood(garden, stop);
  }

  // A heron, by its ditch. They stand like that all day.
  const heron = new THREE.Group();
  if (!only) {
    const g = heronBody(), k = seeded('ditch'), reeds: THREE.BufferGeometry[] = [], spots2: [number, number, number, number][] = [];
    for (let i = 0; i < 260; i++) { const e = k() > 0.35 ? 1 : -1, x = 0.15 + e * (0.62 + k() * 0.5), z = (k() - 0.5) * 9, h = 0.5 + k() * 0.85; if (e < 0 && Math.abs(z) < 0.9) continue; reeds.push(paint(new THREE.ConeGeometry(0.012, h, 4, 2).translate(0, h / 2, 0).rotateZ((k() - 0.5) * 0.45).rotateX((k() - 0.5) * 0.45).translate(x, -0.05, z), [0x7d9446, 0x93a04e, 0x68803a, 0xb3a25e][i % 4])); }
    for (let i = 0; i < 26; i++) { const z = (k() - 0.5) * 8, x = 0.9 + k() * 0.4, h = 1.0 + k() * 0.5; reeds.push(paint(new THREE.CylinderGeometry(0.005, 0.007, h, 5).translate(x, h / 2, z), 0x8b8a4a), paint(new THREE.CapsuleGeometry(0.018, 0.13, 3, 8).translate(x, h, z), 0x5a3a22)); }
    for (let i = 0; i < 700; i++) { const e = i % 2 ? 1 : -1; spots2.push([0.15 + e * (0.72 + k() * 1.6), (k() - 0.5) * 10, 0.8 + k() * 1.1, k() * 0.6]); }
    // Water that has the sky in it, darker toward the bank.
    const water = strip([-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.75, 0.9], 0.2, 1, 0.012, -5, 5, (x, z, out) => out.setHex(0x7f949b).lerp(new THREE.Color(0x4d5a3a), Math.min(1, 0.25 + Math.abs(x - 0.15) * 0.8 + 0.7 * noise(x * 4, z * 1.7)))); const grass = tufts(blade, spots2); made.push(grass, grass.geometry);
    heron.add(mesh(merged([...g, ...reeds]), plainMat), mesh(water, plainMat), grass);
  }

  const lorry = mesh(lorryBody(), plainMat);
  const hospital = new THREE.Group();
  if (!only) {
    const g: THREE.BufferGeometry[] = [], k = seeded('beds'), beds: Plant[] = [], front = 10, door = -1.6;
    // White panels with the joints showing, ribbons of glass between them, and a strip of blue.
    const face = (x0: number, x1: number, y0: number, y1: number, colour: number, z = front): void => { for (let x = x0; x < x1 - 0.01; x += 3) g.push(paint(box(Math.min(3, x1 - x) - 0.02, y1 - y0 - 0.02, 0.2, x + Math.min(3, x1 - x) / 2, (y0 + y1) / 2, z + 0.1), colour)); };
    const lit = (x: number, y: number): number => { const q = noise(x * 3.7 + 11, y * 5.1); return q > 0.74 ? 0xffe2ab : q > 0.67 ? 0xc9d8da : q > 0.36 ? 0x4c5f6a : 0x3d4d57; };
    g.push(paint(box(48, 10.2, 7.6, 4, 8.1, 14.1), 0x59646a), paint(box(16.1, 3.1, 7.6, -11.95, 1.5, 14.1), 0x59646a), paint(box(27.3, 3.1, 7.6, 14.35, 1.5, 14.1), 0x59646a), paint(box(49, 0.35, 8.8, 4, 13.3, 13.9), 0xc7ccca), paint(box(12, 2.4, 5, 10, 14.6, 14.5), 0xb8bdbb));
    for (let f = 0; f < 4; f++) {
      const y = f * 3.3;
      if (f) face(-20, 28, y - 0.55, y + 0.75, f === 1 ? 0x2f6f8f : 0xe7e5dd); else { face(-20, door - 2.6, 0, 0.75, 0xd6d3c9); face(door + 2.6, 28, 0, 0.75, 0xd6d3c9); }
      for (let x = -20; x < 28; x += 1.5) {
        if (!f && x > door - 4 && x < door + 2.6) continue;
        const c = lit(x, f); g.push(paint(box(1.44, 1.98, 0.04, x + 0.75, y + 1.74, front + 0.14), c, 1), paint(box(0.06, 2.0, 0.12, x, y + 1.74, front + 0.06), 0xdfe2e0)); if (c > 0xd00000 && k() > 0.4) g.push(paint(box(1.4, 0.5 + k() * 0.9, 0.03, x + 0.75, y + 2.4, front + 0.11), 0xd9d3c2)); 
      }
    }
    // The way in: a passage with the lights on, the first doors, and the second at the end of it.
    const deep = 5.2, back = front + deep, in0 = door - 2.3, in1 = door + 2.3;
    const inside = new THREE.Group(), i: THREE.BufferGeometry[] = [paint(box(4.6, 0.02, deep, door, 0.02, front + deep / 2), 0xa9b6b3, 1), paint(box(4.6, 0.04, deep, door, 2.86, front + deep / 2), 0xe3e8e6, 1), paint(box(0.04, 2.85, deep, in0, 1.42, front + deep / 2), 0xc9d6d4, 1), paint(box(0.04, 2.85, deep, in1, 1.42, front + deep / 2), 0xbccbc9, 1), paint(box(4.6, 2.85, 0.04, door, 1.42, back), 0xd3dedc, 1)];
    for (let z = 0.8; z < deep; z += 1.5) i.push(paint(box(1.5, 0.03, 0.5, door, 2.83, front + z), 0xffffff, 1), paint(box(1.2, 0.005, 0.7, door, 0.035, front + z), 0xd4dfdc, 1));
    for (const e of [-1, 1]) i.push(paint(box(0.05, 0.14, deep, door + e * 2.26, 0.95, front + deep / 2), 0x4d8aa6, 1), paint(box(0.88, 2.2, 0.05, door + e * 0.46, 1.12, back - 0.05), 0x6e98a8, 1), paint(box(0.36, 0.62, 0.06, door + e * 0.42, 1.62, back - 0.06), 0xf4fbf9, 1), paint(box(0.7, 0.22, 0.06, door + e * 0.46, 0.35, back - 0.06), 0xaab4b6, 1), paint(box(0.05, 0.3, 0.09, door + e * 0.08, 1.1, back - 0.09), 0xdfe5e5, 1));
    i.push(paint(box(0.03, 2.2, 0.06, door, 1.12, back - 0.05), 0x24343c, 1), paint(box(2.0, 0.1, 0.08, door, 2.27, back - 0.05), 0x47616d, 1), paint(box(0.5, 0.5, 1.1, in0 + 0.4, 0.55, front + 3.4), 0x8d6f5a, 1), paint(box(0.45, 0.9, 0.5, in1 - 0.35, 0.47, front + 4.2), 0xe9ece9, 1), paint(box(0.7, 0.5, 0.03, in1 - 0.03, 1.7, front + 2), 0xf0e6c0, 1));
    inside.add(mesh(merged(i), plainMat));
    // The dark round it, and the first doors: glass, half open, with a rail on each.
    g.push(paint(box(0.5, 3.1, 0.5, in0 - 0.25, 1.5, front), 0xe7e5dd), paint(box(0.5, 3.1, 0.5, in1 + 0.25, 1.5, front), 0xe7e5dd), paint(box(5.6, 0.36, 0.5, door, 3.02, front), 0xe7e5dd));
    for (const e of [-1, 1]) for (const at of [0.28, 1.36]) g.push(paint(box(0.05, 2.75, 0.06, door + e * at, 1.4, front - 0.05), 0x46525a), paint(box(0.05, 2.75, 0.06, door + e * (at + 0.95), 1.4, front - 0.05), 0x46525a), ...[0.06, 1.05, 2.75].map((y) => paint(box(0.95, y === 1.05 ? 0.09 : 0.07, 0.06, door + e * (at + 0.475), y, front - 0.05), y === 1.05 ? 0xc9d2d4 : 0x46525a)));
    const pane = mesh(merged([-1, 1].flatMap((e) => [0.28, 1.36].map((at) => paint(box(0.95, 2.7, 0.01, door + e * (at + 0.475), 1.4, front - 0.05), 0xcfe4ea, 1)))), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false })); made.push(pane.material as THREE.Material);
    // The roof an ambulance stops under, on round columns, with lamps in it.
    g.push(paint(box(9.4, 0.42, 6.8, door, 3.62, 6.8), 0xe9e8e2), paint(box(9.44, 0.16, 6.84, door, 3.5, 6.8), 0x2f6f8f), paint(box(9.0, 0.02, 6.4, door, 3.405, 6.8), 0x9aa3a5, 1)); for (const x of [door - 4.2, door + 4.2]) for (const z of [4.1, 8.6]) g.push(paint(new THREE.CylinderGeometry(0.15, 0.15, 3.4, 20).translate(x, 1.7, z), 0xdfe1de), paint(new THREE.CylinderGeometry(0.155, 0.155, 0.35, 20).translate(x, 0.8, z), 0xe0b32c));
    for (const x of [-3, 0, 3]) for (const z of [5, 8]) g.push(paint(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20).translate(door + x, 3.39, z), 0xffffff, 1));
    // Kerbs, bollards, and yellow on the ground.
    for (const [a, b] of [[-20, door - 4.6], [door + 4.6, 28]]) g.push(paint(box(b - a, 0.15, 4.2, (a + b) / 2, 0.06, 7.95), 0xb9b6ac), paint(box(b - a, 0.17, 0.18, (a + b) / 2, 0.06, 5.8), 0xd0cec6));
    for (const x of [-4.7, -3.2, 3.2, 4.7]) g.push(paint(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 14).translate(door + x * 0.98, 0.5, 9.35), 0x3b444a), paint(new THREE.CylinderGeometry(0.073, 0.073, 0.12, 14).translate(door + x * 0.98, 0.85, 9.35), 0xe9e6dd));
    for (let x = -3.6; x < 4; x += 0.9) g.push(paint(box(0.14, 0.006, 2.4, door + x, 0.012, 5.4, 0.6), 0xd2a52e)); for (const z of [4.05, 6.75]) g.push(paint(box(8.2, 0.006, 0.12, door, 0.012, z), 0xd2a52e));
    for (const x of [-16, -11, 8, 13, 18, 23]) g.push(paint(new THREE.CylinderGeometry(0.05, 0.07, 5, 12).translate(x, 2.5, 6.4), 0x59646b), paint(box(0.5, 0.08, 0.2, x, 5, 6.2), 0xe9edeb, 1));
    for (const [a, b] of [[-19, -9], [6, 27]]) { g.push(paint(box(b - a, 0.35, 1.5, (a + b) / 2, 0.2, 9.1), 0x9c968a)); for (let x = a + 0.6; x < b; x += 1.0) beds.push(sprig('bush', x, 9.1, 0.95 + k() * 0.4, 1.1, k)); }
    for (const [x, z] of [[-14, 1.5], [-20, -4], [15, 2], [21, 1], [27, -3], [-27, 6], [34, 5]]) beds.push(sprig(k() > 0.5 ? 'oak' : 'ash', x, z, 7 + k() * 3, 1, k));
    const yard = strip(Array.from({ length: 31 }, (_, j) => -45 + j * 3), 2, 2.6, -0.012, -26, 34, (x, z, out) => out.setHex(0x6a6c6e).multiplyScalar(0.84 + 0.3 * noise(x * 0.4, z * 0.4)));
    const board = (text: string, back2: string, wide: number, high: number, x: number, y: number, z: number): THREE.Mesh => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * high / wide); const t = c.getContext('2d')!; t.fillStyle = back2; t.fillRect(0, 0, c.width, c.height); t.fillStyle = '#fff'; t.font = `800 ${Math.round(c.height * 0.64)}px Archivo, sans-serif`; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText(text, 512, c.height * 0.54);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = mesh(new THREE.PlaneGeometry(wide, high).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map })); m.position.set(x, y, z); made.push(map, m.material as THREE.Material); return m;
    };
    hospital.add(mesh(yard, tar), mesh(merged(g), plainMat), inside, pane, board('HOSPITAL', '#1d5f86', 7.2, 0.95, door, 4.4, 3.42), board('EMERGENCY', '#b8261c', 2.6, 0.36, door, 3.05, 9.72), board('1', '#1d5f86', 0.5, 0.5, door - 3.0, 2.3, 9.7));
    wood(beds, hospital);
  }
  // Where everybody who works at the track leaves their car: bays in two rows, a hedge all round, and a board.
  if (only === 'carpark') {
    const g: THREE.BufferGeometry[] = [], k = seeded('car park'), green: Plant[] = [];
    const yard = strip(Array.from({ length: 28 }, (_, j) => -29 + j * 0.95), 1, 2.6, 0.0, -18, 18, (x, z, out) => { const bay = Math.floor((x + 14.55) / 2.5), oil = Math.max(0, 1 - Math.hypot(x + 14.55 - (bay + 0.5) * 2.5, z - 1.4) / 0.9); out.setHex(0x67696b).multiplyScalar(0.80 + 0.34 * noise(x * 0.5, z * 0.5) - 0.2 * oil); });
    for (let x = -28.3; x < -4; x += 2.5) for (const z of [-0.7, -11.4, 11.3]) g.push(paint(box(0.10, 0.008, 5, x + 1.25, 0.006, z), 0xd9d9d2));
    for (const z of [-17.9, 17.9]) g.push(paint(box(26, 0.16, 0.18, -16.2, 0.05, z), 0xb9b6ac)); g.push(paint(box(0.18, 0.16, 36, -29.1, 0.05, 0), 0xb9b6ac));
    for (const [x, z] of [[-8.6, -4.6], [-21, -4.6], [-14.5, 6.6]]) g.push(paint(new THREE.CylinderGeometry(0.055, 0.075, 5.2, 12).translate(x, 2.6, z), 0x59646b), paint(box(0.24, 0.08, 0.6, x, 5.2, z + 0.22), 0xe9edeb), paint(new THREE.CylinderGeometry(0.2, 0.22, 0.28, 14).translate(x, 0.12, z), 0xa9a69e));
    for (let z = -18; z <= 18; z += 1.35) green.push(sprig('bush', -30.4 + k() * 0.4, z, 2.1 + k() * 0.6, 1.0, k)); for (let x = -29; x < -5; x += 1.35) for (const z of [-19.2, 19.2]) green.push(sprig('bush', x, z + k() * 0.4, 1.9 + k() * 0.6, 1.0, k));
    for (const [x, z] of [[-27, -23], [-19, -24.5], [-10, -22.5], [-33, -11], [-34, 2], [-33, 13], [-24, 24], [-12, 23]]) green.push(sprig(k() > 0.5 ? 'oak' : 'ash', x, z, 8 + k() * 4, 1, k));
    // The board says whose spaces they are.
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const t = c.getContext('2d')!; t.fillStyle = '#1d5f86'; t.fillRect(0, 0, 768, 384); t.fillStyle = '#fff'; t.fillRect(28, 28, 150, 150); t.fillStyle = '#1d5f86'; t.font = "800 140px Archivo, sans-serif"; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText('P', 103, 112); t.fillStyle = '#fff'; t.textAlign = 'left'; t.font = "800 84px Archivo, sans-serif"; t.fillText('TEAMS ONLY', 208, 106); t.font = "600 52px Archivo, sans-serif"; t.fillText('One car. One space.', 34, 280);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const board = mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map, color: day.clone().multiplyScalar(0.7) })); board.position.set(-16.9, 1.75, -4.0); made.push(map, board.material as THREE.Material);
    g.push(paint(box(1.56, 0.81, 0.04, -16.9, 1.75, -4.03), 0x59646b)); for (const e of [-0.6, 0.6]) g.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 10).translate(-16.9 + e, 1.05, -4.07), 0x59646b));
    carpark.add(mesh(yard, tar), mesh(merged(g), plainMat), board); wood(green, carpark);
  }
  const eye = new THREE.Vector3();
  return {
    strips, stop, hospital, carpark, heron, lorry,
    update: (dt) => { for (const { trees, root } of forests) trees.update(dt, root.worldToLocal(eye.copy(near)), 38); },
    dispose: () => { for (const m of made) m.dispose(); },
  };
}

function sheep(x: number, z: number, a: number, r: () => number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [], wool = new THREE.IcosahedronGeometry(0.4, 3), p = wool.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.07 * Math.sin(p.getX(i) * 31) * Math.sin(p.getY(i) * 29) * Math.sin(p.getZ(i) * 33); p.setXYZ(i, p.getX(i) * k * 0.72, p.getY(i) * k * 0.78, p.getZ(i) * k * 1.22); }
  wool.computeVertexNormals(); parts.push(paint(wool.translate(0, 0.66, 0), 0xe2dccb));
  const down = r() > 0.4, head = new THREE.SphereGeometry(0.11, 10, 8).scale(0.8, 0.9, 1.5).rotateX(down ? 0.9 : 0.35).translate(0, down ? 0.22 : 0.9, 0.62); parts.push(paint(head, 0x2f2a27), paint(new THREE.CylinderGeometry(0.09, 0.14, 0.42, 8).rotateX(down ? 2.3 : 0.9).translate(0, down ? 0.45 : 0.82, 0.48), 0x3a3430));
  for (const e of [-1, 1]) { parts.push(paint(new THREE.SphereGeometry(0.05, 6, 5).scale(1.7, 0.5, 0.8).translate(e * 0.13, down ? 0.3 : 0.96, 0.54), 0x2f2a27)); for (const q of [-0.27, 0.27]) parts.push(paint(new THREE.CylinderGeometry(0.03, 0.026, 0.42, 6).translate(e * 0.13, 0.2, q), 0x2f2a27)); }
  return parts.map((g) => { g.rotateY(a); g.translate(x, -0.03, z); return g; });
}

/** Grey, with a neck like an S, a black stripe over the eye, and one leg up. */
function heronBody(): THREE.BufferGeometry[] {
  const tube = (p: number[][], r0: number, r1: number, colour: number, n = 26): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(p.map(([x, y, z]) => V(x, y, z))), g = new THREE.TubeGeometry(curve, n, 1, 10), at = g.getAttribute('position'), c = V(0, 0, 0);
    for (let i = 0; i < at.count; i++) { const t = Math.floor(i / 11) / n; curve.getPointAt(Math.min(1, t), c); const r = r0 + (r1 - r0) * t; at.setXYZ(i, c.x + (at.getX(i) - c.x) * r, c.y + (at.getY(i) - c.y) * r, c.z + (at.getZ(i) - c.z) * r); }
    g.computeVertexNormals(); return paint(g, colour);
  };
  const body = new THREE.SphereGeometry(0.17, 22, 16), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / 0.17, thin = z < 0 ? 1 - 0.55 * z * z : 1; p.setXYZ(i, p.getX(i) * 0.70 * thin, p.getY(i) * 0.86 * thin, p.getZ(i) * (z < 0 ? 2.1 : 1.15)); }
  body.computeVertexNormals(); body.rotateX(0.62 - Math.PI * 0.32).translate(0, 0.90, 0);
  const out = [paint(body, 0x8d98a1), tube([[0, 0.98, 0.10], [0, 1.10, 0.21], [0, 1.22, 0.17], [0, 1.33, 0.09], [0, 1.45, 0.09], [0, 1.53, 0.16]], 0.058, 0.030, 0xd3d5d2), tube([[0, 1.0, 0.16], [0, 1.10, 0.245], [0, 1.20, 0.215]], 0.018, 0.010, 0x2a2f35, 10),
    paint(new THREE.SphereGeometry(0.042, 14, 10).scale(0.8, 0.85, 1.35).translate(0, 1.545, 0.18), 0xe5e6e3), paint(new THREE.ConeGeometry(0.0165, 0.21, 10).rotateX(Math.PI / 2 + 0.10).translate(0, 1.532, 0.325), 0xc9943f), tube([[0, 1.565, 0.20], [0, 1.575, 0.14], [0, 1.53, 0.03], [0, 1.48, -0.05]], 0.013, 0.002, 0x20262c, 12)];
  for (const e of [-1, 1]) {
    // Folded wings, longer and darker toward the tail, with two plumes over them.
    for (const [k, c] of [[0, 0x828d97], [1, 0x6f7a84], [2, 0x444d56]] as const) { const w = new THREE.SphereGeometry(0.12, 14, 10).scale(0.20, 0.62 - k * 0.12, 1.75 - k * 0.1).rotateX(-0.42).translate(e * (0.107 - k * 0.012), 0.915 - k * 0.055, -0.07 - k * 0.085); out.push(paint(w, c)); }
    out.push(tube([[e * 0.09, 1.0, 0.08], [e * 0.115, 0.92, -0.08], [e * 0.09, 0.80, -0.27]], 0.012, 0.002, 0xb9c1c6, 12), tube([[e * 0.03, 1.558, 0.21], [e * 0.034, 1.562, 0.17], [e * 0.02, 1.565, 0.12]], 0.007, 0.004, 0x20262c, 6), paint(new THREE.SphereGeometry(0.0075, 8, 6).translate(e * 0.031, 1.553, 0.215), 0xe8c23a, 1));
  }
  out.push(tube([[0.035, 0.82, -0.01], [0.04, 0.62, 0.0], [0.04, 0.43, -0.03]], 0.024, 0.010, 0x77705a, 10), tube([[0.04, 0.43, -0.03], [0.04, 0.2, 0.0], [0.04, 0.0, 0.01]], 0.010, 0.009, 0x77705a, 8), tube([[-0.035, 0.82, -0.01], [-0.04, 0.66, 0.05], [-0.04, 0.55, 0.12]], 0.024, 0.011, 0x77705a, 10), tube([[-0.04, 0.55, 0.12], [-0.04, 0.52, -0.02], [-0.04, 0.47, -0.10]], 0.010, 0.006, 0x77705a, 8));
  return out;
}

/** What comes the other way. */
function lorryBody(): THREE.BufferGeometry {
  const g = [paint(box(2.45, 2.7, 7.4, 0, 2.2, 1), 0xd7d9d6), paint(box(2.47, 0.45, 7.42, 0, 1.55, 1), 0xa8432b), paint(box(2.3, 2.0, 1.9, 0, 1.75, -4.0), 0xa8432b), paint(box(2.1, 0.5, 1.6, 0, 2.95, -3.75), 0xa8432b), paint(box(2.12, 0.85, 0.05, 0, 2.25, -4.96), 0x1e262d), paint(box(2.34, 0.6, 0.8, 0, 2.3, -4.3), 0x1e262d), paint(box(1.7, 0.5, 0.05, 0, 1.35, -4.97), 0x22262a), paint(box(2.36, 0.4, 0.3, 0, 0.72, -4.9), 0x34383c), paint(box(2.2, 0.3, 9.4, 0, 0.7, 0), 0x2c2f33), paint(box(0.05, 0.5, 4.2, 1.2, 0.65, 0.2), 0x5b6064), paint(box(0.05, 0.5, 4.2, -1.2, 0.65, 0.2), 0x5b6064)];
  for (const x of [-0.85, 0.85]) g.push(paint(box(0.42, 0.18, 0.05, x, 0.95, -5.0), 0xfff6df, 1), paint(box(0.12, 0.5, 0.2, x * 1.55, 2.3, -4.85), 0x1b1d20));
  for (let z = -2.2; z < 4.8; z += 0.7) for (const e of [-1, 1]) g.push(paint(box(0.02, 2.6, 0.03, e * 1.235, 2.2, z), 0xb4b7b4));
  for (const z of [-3.9, 2.3, 3.5]) for (const x of [-1.05, 1.05]) g.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.32, 24).rotateZ(Math.PI / 2).translate(x, 0.5, z), 0x1b1c1e), paint(new THREE.CylinderGeometry(0.27, 0.27, 0.34, 18).rotateZ(Math.PI / 2).translate(x, 0.5, z), 0x9a9fa1));
  return mergeGeometries(g)!;
}
