import * as THREE from 'three';
import { byNeighbourhood } from './Neighbourhoods';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TrackSpline } from '../track/TrackSpline';
import { footprintOf, type SceneryItem, type WorldModel } from '../track/WorldObstacles';
import { lookOf, type CircuitLook } from '../data/tracks/looks';
import { hash, insideShore, lumps } from './Relief';
import type { Planting } from './Planting';

/**
 * The country the circuit stands in: woods, tree lines and, round a street
 * circuit, the rest of the town.
 *
 * Drawn only. Everything here stands well behind the barriers, where no car can
 * reach it, so none of it is in the list the simulation collides against.
 */

/** How far out trees stop, metres. */
const FAR_M = 420;
const MAX_TREES = { low: 7600, high: 15000 };
/** Past this a tree is two plain cards. */
const NEAR_TREE_M = { low: 55, high: 120 };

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

/** Metres into the sea, or from it if negative. */
export function toWater(look: CircuitLook, x: number, z: number): number {
  let best = -Infinity;
  for (const w of look.water ?? []) best = Math.max(best, insideShore(w, x, z));
  return best;
}

/** The rest of the town, for a street circuit. Fed to the same renderer as the near blocks. */
export function townBehind(track: TrackSpline, world: WorldModel): SceneryItem[] {
  if (track.def.scenery !== 'street') return [];
  const out: SceneryItem[] = [];
  const far = new Distance(track);
  const near = world.scenery.map(footprintOf);
  const look = lookOf(track.def.id);
  const b = track.bounds();
  const step = 27, pad = 260;
  for (let x = b.minX - pad; x < b.maxX + pad; x += step) {
    for (let z = b.minZ - pad; z < b.maxZ + pad; z += step) {
      const h = hash(x, z, 2), h2 = hash(x, z, 3);
      if (h2 < 0.14) continue;
      const px = x + (h - 0.5) * 7, pz = z + (h2 - 0.5) * 7;
      const d = far.to(px, pz, pad);
      if (d < 48 || d >= pad) continue;
      const w = 15 + h * 8, l = 15 + h2 * 8;
      if (toWater(look, px, pz) > -24) continue;
      if (near.some((f) => Math.hypot(f.x - px, f.z - pz) < Math.max(f.halfX, f.halfZ) + 15)) continue;
      out.push({
        kind: 'building', x: px, y: 0, z: pz,
        // Towns are laid out in quarters that share a grid.
        yaw: Math.floor(lumps(x, z, 190) * 5) * 0.31,
        spanX: w, spanZ: l, height: 14 + h * 16 + lumps(x, z, 120) * 22, h, h2,
      });
    }
  }
  return out;
}

export interface Backdrop {
  meshes: THREE.InstancedMesh[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

/** A tree the circuit itself placed, to be drawn here as a conifer. */
export interface PlacedTree { x: number; z: number; h: number; h2: number }

/** Woods and tree lines, as thick and as dark as the place has them. */
export function buildBackdrop(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high',
  groundAt: (x: number, z: number) => number,
  cutout: (canvas: HTMLCanvasElement) => THREE.Texture,
  town: readonly SceneryItem[] = [], placed: readonly PlacedTree[] = [], planting: Planting | null = null,
): Backdrop | null {
  const look = lookOf(track.def.id), woods = look.trees;
  const far = new Distance(track);
  const blocks = [...world.scenery, ...town].filter((i) => i.kind !== 'tree').map(footprintOf);
  const b = track.bounds();
  const spots: { x: number; z: number; d: number; h: number; h2: number; fir: boolean }[] =
    placed.map((t) => ({ x: t.x, z: t.z, d: 0, h: t.h * 0.6, h2: t.h2, fir: true }));
  const step = 11;
  if (woods.cover > 0) for (let x = b.minX - FAR_M; x < b.maxX + FAR_M; x += step) {
    for (let z = b.minZ - FAR_M; z < b.maxZ + FAR_M; z += step) {
      const h = hash(x, z, 4), h2 = hash(x, z, 5);
      const wood = lumps(x, z, woods.grain) * 0.7 + lumps(x, z, woods.grain * 0.36) * 0.3;
      // Most of a wood is dense; outside it, the odd tree in a field.
      if (wood < 1 - (woods.cover * 0.72 + 0.12) ? h2 > 0.035 + woods.cover * 0.06 : h2 > 0.86) continue;
      const px = x + (h - 0.5) * 9, pz = z + (h2 * 7 % 1 - 0.5) * 9;
      const d = far.to(px, pz, FAR_M);
      if (d < woods.near || d >= FAR_M) continue;
      // Only the front of a deep wood can be seen, so the back is thinned.
      if (d > 130 && hash(x, z, 6) > 130 / d) continue;
      if (!world.keepOut.clearOfBox(px, pz, 1, 0, 3, 3, 15)) continue;
      if (toWater(look, px, pz) > -9) continue;
      if (blocks.some((f) => Math.abs(f.x - px) < 48 && Math.abs(f.z - pz) < 48
        && Math.hypot(f.x - px, f.z - pz) < Math.hypot(f.halfX, f.halfZ) + 4)) continue;
      const fir = lumps(x + 900, z, 130) * 0.8 + h * 0.2 < woods.conifer * 0.86 + 0.04 && woods.conifer > 0;
      spots.push({ x: px, z: pz, d, h, h2: hash(x, z, 7), fir });
    }
  }
  if (planting) undergrowth(track, world, quality, look, far, blocks, planting, groundAt);
  if (spots.length === 0) return null;
  // The nearest are the ones that matter, if there are too many.
  spots.sort((p, q) => p.d - q.d);
  spots.length = Math.min(spots.length, MAX_TREES[quality]);

  if (planting) {
    const drawn = spots.filter((t) => !planting.put(t.fir ? 'fir' : 'broad', t.x, groundAt(t.x, t.z) - 0.15, t.z,
      woods.tall[t.fir ? 1 : 0] * (0.68 + t.h * 0.64), t.h, t.h2));
    if (drawn.length === 0) return null;
    spots.splice(0, spots.length, ...drawn);
  }
  const out: Backdrop = { meshes: [], geometries: [], materials: [], textures: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const fir of [false, true]) {
    if (!spots.some((t) => t.fir === fir)) continue;
    const tex = cutout(fir ? drawFir() : drawBroadleaf());
    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, metalness: 0, vertexColors: true,
    });
    // A tree is lit as one round mass, not as three boards. A board seen from
    // its edge is a dark line down the middle of the crown, and is left out.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>',
        `vec3 board = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        if (abs(dot(board, normalize(vViewPosition))) < 0.2) discard;
        #include <alphatest_fragment>`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => 'backdrop-tree';
    out.materials.push(mat); out.textures.push(tex);
    for (const close of [true, false]) {
    const mine = spots.filter((t) => t.fir === fir && t.d < NEAR_TREE_M[quality] === close);
    if (mine.length === 0) continue;
    const geo = crossed(fir ? 0.42 : 0.92, close ? 3 : 2, close && quality === 'high' ? 3 : close ? 2 : 1);
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach((t, i) => {
      const tall = woods.tall[fir ? 1 : 0] * (0.68 + t.h * 0.64);
      p.set(t.x, groundAt(t.x, t.z) - 0.4, t.z);
      q.setFromAxisAngle(up, t.h2 * 6.283);
      s.set(tall * (0.9 + t.h2 * 0.25), tall, tall * (0.9 + t.h2 * 0.25));
      mesh.setMatrixAt(i, m.compose(p, q, s));
      const [hue, sat, light, wander] = fir ? woods.fir : woods.broad;
      if (!fir && woods.blossom && t.h2 < woods.blossom.share) c.setHex(woods.blossom.colour).multiplyScalar(2.2);
      else c.setHSL(hue + (t.h - 0.5) * wander * 2, sat, light * (0.84 + t.h2 * 0.34));
      mesh.setColorAt(i, c);
    });
    mesh.name = 'backdrop-trees';
    out.meshes.push(...byNeighbourhood(mesh, close ? 420 : 600)); out.geometries.push(geo);
    }
  }
  return out;
}

/** Whether a field boundary runs here: hedges, and a change of crop on either side of them. */
export function hedgeAt(x: number, z: number): number {
  // The line between two lumps of slow noise, wandering a little on the way.
  const v = lumps(x + lumps(z, x, 90) * 26, z, 240) - 0.5;
  return Math.abs(v);
}

/** Bushes at the feet of the trees, in clumps in the open, and along the hedges. */
function undergrowth(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high', look: CircuitLook, far: Distance,
  blocks: readonly ReturnType<typeof footprintOf>[], planting: Planting, groundAt: (x: number, z: number) => number,
): void {
  if (track.def.scenery === 'street') return;
  const woods = look.trees, desert = track.def.scenery === 'desert';
  const b = track.bounds(), step = 4.6, reach = quality === 'low' ? 70 : 170;
  const hedged = HEDGED.has(track.def.id);
  let left = quality === 'low' ? 1800 : 6500;
  for (let x = b.minX - reach; x < b.maxX + reach; x += step) for (let z = b.minZ - reach; z < b.maxZ + reach; z += step) {
    const h = hash(x, z, 14), h2 = hash(x, z, 15);
    const wood = lumps(x, z, woods.grain) * 0.7 + lumps(x, z, woods.grain * 0.36) * 0.3, edge = 1 - (woods.cover * 0.72 + 0.12);
    const hedge = hedged && hedgeAt(x, z) < 0.009;
    const clump = lumps(x + 700, z, 34) * 0.75 + lumps(x, z - 300, 11) * 0.25;
    const p = desert ? (clump > 0.6 ? 0.16 : 0.015) : hedge ? 0.95 : woods.cover > 0 && wood > edge - 0.05 ? 0.3 : clump > 0.68 ? 0.4 : 0.012;
    if (h > p) continue;
    const px = x + (h2 - 0.5) * (hedge ? 1.5 : 4), pz = z + (h2 * 13 % 1 - 0.5) * (hedge ? 1.5 : 4);
    const d = far.to(px, pz, reach);
    if (d < Math.max(20, woods.near - 4) || d >= reach) continue;
    if (!world.keepOut.clearOfBox(px, pz, 1, 0, 1.5, 1.5, 13) || toWater(look, px, pz) > -5) continue;
    if (blocks.some((f) => Math.abs(f.x - px) < 40 && Math.abs(f.z - pz) < 40 && Math.hypot(f.x - px, f.z - pz) < Math.hypot(f.halfX, f.halfZ) + 1.5)) continue;
    const tall = desert ? 0.5 + h2 * 0.9 : hedge ? 2 + h2 * 1.1 : 0.9 + h2 * h2 * 2.6;
    planting.put('bush', px, groundAt(px, pz) - 0.12, pz, tall, h2, hash(x, z, 16));
    if (--left <= 0) return;
  }
}
/** Countries whose fields have hedges round them. */
const HEDGED = new Set(['silverstone', 'spa', 'zandvoort']);

/** Upright cards through one trunk, one unit tall. */
function crossed(wide: number, cards: number, bands: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < cards; k++) {
    const g = new THREE.PlaneGeometry(wide, 1, bands > 1 ? 2 : 1, bands);
    g.translate(0, 0.5, 0);
    g.rotateY((k * Math.PI) / cards);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = new THREE.Vector3(x / wide * 1.5, (y - 0.35) * 1.4 + 0.35, z / wide * 1.5).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
      col.fill(0.5 + 0.5 * y, i * 3, i * 3 + 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  return merged;
}

function sheet(): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; rnd: () => number } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  let seed = 7;
  return {
    canvas, g: canvas.getContext('2d')!,
    rnd: () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; },
  };
}

function drawBroadleaf(): HTMLCanvasElement {
  const { canvas, g, rnd } = sheet();
  g.strokeStyle = '#4b3d2c'; g.lineCap = 'round';
  g.lineWidth = 17; g.beginPath(); g.moveTo(256, 512); g.lineTo(254, 300); g.stroke();
  g.lineWidth = 8;
  for (const [x, y] of [[150, 230], [360, 220], [230, 140], [300, 150]]) {
    g.beginPath(); g.moveTo(255, 375); g.quadraticCurveTo(255, 300, x, y); g.stroke();
  }
  // Boughs, back to front and dark to light, each lit from above.
  const boughs: [number, number, number][] = [];
  for (let i = 0; i < 34; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd());
    boughs.push([256 + Math.cos(a) * r * 172, 212 + Math.sin(a) * r * 146, 34 + rnd() * 32]);
  }
  boughs.forEach(([bx, by, br], k) => {
    for (let i = 0; i < 230; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * br * (0.85 + rnd() * 0.35);
      const x = bx + Math.cos(a) * r, y = by + Math.sin(a) * r * 0.82;
      const lit = 0.5 - (y - by) / br * 0.5;
      g.fillStyle = `hsl(${84 + rnd() * 24}, ${32 + rnd() * 12}%, ${13 + (k / boughs.length) * 8 + lit * 17 + rnd() * 6}%)`;
      g.beginPath(); g.ellipse(x, y, 4 + rnd() * 5, 2.5 + rnd() * 3, rnd() * 3.14, 0, 6.283); g.fill();
    }
  });
  return canvas;
}

function drawFir(): HTMLCanvasElement {
  const { canvas, g, rnd } = sheet();
  g.fillStyle = '#3e3226'; g.fillRect(247, 60, 18, 452);
  const tiers = 26;
  for (let t = tiers; t >= 0; t--) {
    const y = 14 + (t / tiers) * 436, half = 14 + (t / tiers) * 212 * (0.86 + rnd() * 0.24);
    for (let i = 0; i < 150; i++) {
      const u = (rnd() * 2 - 1), x = 256 + u * half;
      // Branches droop toward the tip.
      const yy = y + Math.abs(u) * (20 + t) + rnd() * 20;
      g.strokeStyle = `hsl(${112 + rnd() * 26}, ${30 + rnd() * 12}%, ${15 + (1 - Math.abs(u)) * 4 + rnd() * 17}%)`;
      g.lineWidth = 2 + rnd() * 3;
      g.beginPath(); g.moveTo(x, yy); g.lineTo(x + u * 16, yy + 5 + rnd() * 9); g.stroke();
    }
  }
  return canvas;
}
