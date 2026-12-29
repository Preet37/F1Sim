import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HELMET_RECT, viewUV, type ViewName } from './CarSheet';
import { swatchUV, type SwatchName } from './Livery';
import { wheelSwatchUV, type WheelSwatch } from './TyreTexture';

/**
 * The car's shape, off disk.
 *
 * It is sculpted by `film/src/car_shape.py`, cut and thinned by `tools/car`, and
 * shipped as `car/car.bin`: four levels of detail, each a set of buckets (the
 * shell, both wings, both sidepods, the flaps, the wheel hardware) that the game
 * moves or removes on its own. See `tools/car/README.md` to change it.
 *
 * The file is fetched while this module loads, so by the time anything can ask
 * for a car the shape is here and building one stays synchronous.
 */

/** Nearest first. */
export type CarLevel = 'l0' | 'l1' | 'l2' | 'l3';

export type Bucket =
  | 'core' | 'sidepodL' | 'sidepodR' | 'bare' | 'onboardHidden'
  | 'frontWing' | 'frontFlap' | 'rearWing' | 'flap'
  | 'wheelF' | 'wheelR' | 'uprightF' | 'uprightR';

interface Stream { at: number; bytes: number }
interface Header {
  scale: number;
  /** [what it is, what it is painted with] */
  pieces: [string, string][];
  levels: Record<CarLevel, Partial<Record<Bucket, { vertices: number; indices: number; v: Stream; i: Stream }>>>;
}

async function load(): Promise<Uint8Array> {
  const url = new URL('./car/car.bin', import.meta.url);
  if (url.protocol === 'file:') {
    // Probes run the same code under Node, where fetch does not open files.
    const fs = 'node:fs';
    const { readFileSync } = await import(/* @vite-ignore */ fs) as { readFileSync(u: URL): Uint8Array };
    return readFileSync(url);
  }
  // One dropped request on a train should not cost the player the game.
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`car.bin: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}

const [file] = await Promise.all([load(), MeshoptDecoder.ready]);
const jsonBytes = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
const header = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + jsonBytes))) as Header;
const body = file.subarray(4 + jsonBytes);

const VIEWS: readonly string[] = ['sideL', 'sideR', 'top', 'rearWing'];
const WHEEL_PAINT: Record<string, WheelSwatch> = {
  rimLip: 'rimSpoke', rimFace: 'rimFace', rimBand: 'rimLip', hub: 'hub',
};

/** Where on the livery sheet, or on the wheel's, a baked vertex samples. */
function sheetUV(tag: string, a: number, b: number, across: number, up: number): [number, number] {
  if (VIEWS.includes(tag)) return viewUV(tag as ViewName, a, b);
  if (tag === 'helmet') {
    const r = HELMET_RECT;
    return [r.u0 + a * (r.u1 - r.u0), r.v0 + b * (r.v1 - r.v0)];
  }
  // Spread over the swatch rather than pinned to its middle: a relief map takes
  // its tangents from how the UVs change, and from a constant it gets noise.
  if (tag in WHEEL_PAINT) return wheelSwatchUV(WHEEL_PAINT[tag], across, up);
  return swatchUV(tag as SwatchName);
}

/** Decodes one bucket into a geometry of its own, in the game's frame: x left, y up, z forward. */
export function carBucket(level: CarLevel, bucket: Bucket): THREE.BufferGeometry {
  return decode(level, bucket).geometry;
}

/** Everything that gets out of the car with the driver. */
const DRIVER = new Set(['helmet', 'visor', 'visor seal', 'visor strip', 'visor pivots', 'neck collar', 'collar straps',
  'shoulders', 'gloves', 'arms', 'legs', 'harness', 'harness buckle']);
/** Everything round the driver's own eye. The chest is a hand's width under it, and a hard nod would cut into it. */
const ROUND_THE_EYE = new Set(['helmet', 'visor', 'visor seal', 'visor strip', 'neck collar', 'collar straps', 'Headrest',
  'shoulders', 'harness', 'harness buckle']);

/** The triangles of a bucket with nobody in the seat, for a car that is parked. */
export function emptySeat(level: CarLevel, bucket: Bucket): number[] {
  return leavingOut(level, bucket, DRIVER);
}

/** The triangles of the shell as seen from inside the helmet. */
export function fromInside(level: CarLevel): number[] {
  return leavingOut(level, 'core', ROUND_THE_EYE);
}

function leavingOut(level: CarLevel, bucket: Bucket, names: ReadonlySet<string>): number[] {
  const { geometry, piece } = decode(level, bucket);
  const index = geometry.index!.array;
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    if (!names.has(header.pieces[piece[index[i]]]?.[0])) out.push(index[i], index[i + 1], index[i + 2]);
  }
  return out;
}

/** The names of the pieces in a bucket, each as its own geometry. For probes. */
export function carPieces(level: CarLevel, bucket: Bucket): { name: string; geometry: THREE.BufferGeometry }[] {
  const { geometry, piece } = decode(level, bucket);
  const index = geometry.index!.array;
  const sets = new Map<string, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const name = header.pieces[piece[index[i]]][0];
    let s = sets.get(name);
    if (!s) sets.set(name, s = []);
    s.push(index[i], index[i + 1], index[i + 2]);
  }
  return [...sets].map(([name, idx]) => {
    const g = geometry.clone();
    g.setIndex(idx);
    return { name, geometry: g.toNonIndexed() };
  });
}

function decode(level: CarLevel, bucket: Bucket): { geometry: THREE.BufferGeometry; piece: Int16Array } {
  const b = header.levels[level][bucket];
  const geometry = new THREE.BufferGeometry();
  if (!b) {
    // Too small to be worth drawing at this level.
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(0), n));
    }
    geometry.setIndex([]);
    return { geometry, piece: new Int16Array(0) };
  }
  const bytes = (s: Stream): Uint8Array => body.subarray(s.at, s.at + s.bytes);
  const raw = new Uint8Array(b.vertices * 16);
  MeshoptDecoder.decodeVertexBuffer(raw, b.vertices, 16, bytes(b.v));
  const v = new Int16Array(raw.buffer);
  const index = new Uint32Array(b.indices);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), b.indices, 4, bytes(b.i));

  const k = 1 / header.scale;
  const position = new Float32Array(b.vertices * 3);
  const normal = new Float32Array(b.vertices * 3);
  const uv = new Float32Array(b.vertices * 2);
  const piece = new Int16Array(b.vertices);
  for (let i = 0; i < b.vertices; i++) {
    const o = i * 8;
    position[i * 3] = v[o + 1] * k;
    position[i * 3 + 1] = v[o + 2] * k;
    position[i * 3 + 2] = v[o] * k;
    piece[i] = v[o + 3];
    const [name, tag] = header.pieces[v[o + 3]];
    // The flap's underside is the face the car behind sees, and the team writes its name on it.
    const [s, t] = name === 'DRS flap' && tag === 'carbon'
      ? viewUV('wingBack', v[o + 1] * k, v[o + 2] * k)
      : sheetUV(tag, v[o + 4] * k, v[o + 5] * k, v[o] * k, v[o + 2] * k);
    uv[i * 2] = s;
    uv[i * 2 + 1] = t;
    // Octahedral normal.
    let x = v[o + 6] / 2047;
    let y = v[o + 7] / 2047;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) {
      const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
      y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
      x = q;
    }
    const len = Math.hypot(x, y, z) || 1;
    normal[i * 3] = y / len;
    normal[i * 3 + 1] = z / len;
    normal[i * 3 + 2] = x / len;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(b.vertices < 65536 ? new Uint16Array(index) : index, 1));
  return { geometry, piece };
}
