import * as THREE from 'three';
import { byNeighbourhood } from './Neighbourhoods';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TrackSpline } from '../track/TrackSpline';
import { footprintOf, type SceneryItem, type WorldModel } from '../track/WorldObstacles';

/**
 * The country the circuit stands in: woods, tree lines and, round a street
 * circuit, the rest of the town.
 *
 * Drawn only. Everything here stands well behind the barriers, where no car can
 * reach it, so none of it is in the list the simulation collides against.
 */

interface Woods {
  /** Share of the ground under trees, 0 to 1. */
  cover: number;
  /** Share of the trees that are conifers. */
  conifer: number;
  /** Size of a wood, metres. */
  grain: number;
}

const WOODS: Record<string, Woods | undefined> = {
  forest: { cover: 0.78, conifer: 0.55, grain: 150 },
  parkland: { cover: 0.42, conifer: 0.14, grain: 110 },
  stadium: { cover: 0.42, conifer: 0.1, grain: 110 },
  coastal: { cover: 0.3, conifer: 0.6, grain: 90 },
};

/** Metres from the circuit: where trees start, and where they stop. */
const NEAR_M = 26;
const FAR_M = 420;
const MAX_TREES = { low: 2600, high: 7500 };

function hash(x: number, z: number, k: number): number {
  const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Smooth noise in 0..1, one lump per `size` metres. */
function lumps(x: number, z: number, size: number): number {
  const gx = Math.floor(x / size), gz = Math.floor(z / size);
  const fx = x / size - gx, fz = z / size - gz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(gx, gz, 1), b = hash(gx + 1, gz, 1), c = hash(gx, gz + 1, 1), d = hash(gx + 1, gz + 1, 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** Distance from a point to the circuit's centreline, on a coarse grid. */
class Distance {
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

/** The rest of the town, for a street circuit. Fed to the same renderer as the near blocks. */
export function townBehind(track: TrackSpline, world: WorldModel): SceneryItem[] {
  if (track.def.scenery !== 'street') return [];
  const out: SceneryItem[] = [];
  const far = new Distance(track);
  const near = world.scenery.map(footprintOf);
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
      if (near.some((f) => Math.hypot(f.x - px, f.z - pz) < Math.max(f.halfX, f.halfZ) + 15)) continue;
      out.push({
        kind: 'building', x: px, y: track.elevation[0] - 6, z: pz,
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

/** Woods and tree lines round a permanent circuit. */
export function buildBackdrop(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high',
  groundAt: (x: number, z: number) => number,
  cutout: (canvas: HTMLCanvasElement) => THREE.Texture,
): Backdrop | null {
  const woods = WOODS[track.def.scenery];
  if (!woods) return null;
  const far = new Distance(track);
  const blocks = world.scenery.filter((i) => i.kind !== 'tree').map(footprintOf);
  const b = track.bounds();
  const spots: { x: number; z: number; d: number; h: number; h2: number; fir: boolean }[] = [];
  const step = 11;
  for (let x = b.minX - FAR_M; x < b.maxX + FAR_M; x += step) {
    for (let z = b.minZ - FAR_M; z < b.maxZ + FAR_M; z += step) {
      const h = hash(x, z, 4), h2 = hash(x, z, 5);
      const wood = lumps(x, z, woods.grain) * 0.7 + lumps(x, z, woods.grain * 0.36) * 0.3;
      // Most of a wood is dense; outside it, the odd tree in a field.
      if (wood > woods.cover * 0.62 + 0.16 ? h2 > 0.02 : h2 > 0.86) continue;
      const px = x + (h - 0.5) * 9, pz = z + (h2 - 0.5) * 9;
      const d = far.to(px, pz, FAR_M);
      if (d < NEAR_M || d >= FAR_M) continue;
      // Only the front of a deep wood can be seen, so the back is thinned.
      if (d > 130 && hash(x, z, 6) > 130 / d) continue;
      if (!world.keepOut.clearOfBox(px, pz, 1, 0, 3, 3, 15)) continue;
      if (blocks.some((f) => Math.abs(f.x - px) < 48 && Math.abs(f.z - pz) < 48
        && Math.hypot(f.x - px, f.z - pz) < Math.hypot(f.halfX, f.halfZ) + 4)) continue;
      const fir = lumps(x + 900, z, 130) * 0.8 + h * 0.2 < woods.conifer;
      spots.push({ x: px, z: pz, d, h, h2: hash(x, z, 7), fir });
    }
  }
  // The nearest are the ones that matter, if there are too many.
  spots.sort((p, q) => p.d - q.d);
  spots.length = Math.min(spots.length, MAX_TREES[quality]);

  const out: Backdrop = { meshes: [], geometries: [], materials: [], textures: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const fir of [false, true]) {
    const mine = spots.filter((t) => t.fir === fir);
    if (mine.length === 0) continue;
    const tex = cutout(fir ? drawFir() : drawBroadleaf());
    const geo = crossed(fir ? 0.42 : 0.92);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, metalness: 0, vertexColors: true,
    });
    // A tree is lit as one round mass, not as three boards.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => 'backdrop-tree';
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach((t, i) => {
      const tall = fir ? 11 + t.h * 11 : 8 + t.h * 8;
      p.set(t.x, groundAt(t.x, t.z) - 0.4, t.z);
      q.setFromAxisAngle(up, t.h2 * 6.283);
      s.set(tall * (0.9 + t.h2 * 0.25), tall, tall * (0.9 + t.h2 * 0.25));
      mesh.setMatrixAt(i, m.compose(p, q, s));
      if (fir) c.setHSL(0.27 + t.h * 0.06, 0.3, 0.86 + t.h2 * 0.14);
      else c.setHSL(0.19 + t.h * 0.12, 0.24, 0.66 + t.h2 * 0.28);
      mesh.setColorAt(i, c);
    });
    mesh.name = 'backdrop-trees';
    out.meshes.push(...byNeighbourhood(mesh, 420)); out.geometries.push(geo); out.materials.push(mat); out.textures.push(tex);
  }
  return out;
}

/** Three upright cards through one trunk, one unit tall. */
function crossed(wide: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(wide, 1, 2, 3);
    g.translate(0, 0.5, 0);
    g.rotateY((k * Math.PI) / 3);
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
