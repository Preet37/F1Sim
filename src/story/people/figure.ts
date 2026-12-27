import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { HairLook } from './skin';
import type { TeamCloth } from './team';

/**
 * A person as `tools/people/cast.py` packs them: bones that all start square to
 * the world, a few skinned pieces, and the shapes a face can make.
 */

type Range = [at: number, bytes: number];
interface PartHeader {
  name: string; verts: number; tris: number;
  index: Range; position: Range; normal: Range; uv: Range; joints: Range; weights: Range; extra?: Range;
  shapes?: Record<string, Range>;
}
interface Header {
  half: number; mid: [number, number, number];
  bones: [name: string, parent: number, x: number, y: number, z: number][];
  parts: PartHeader[];
  /** Degrees the jaw has turned when the `open` shape is at one. */
  jaw: number;
  /** Size of an eyeball, and how high its two lids are over the middle of it at rest. */
  eyes: { r: number; lids: [upper: number, lower: number][] };
  /** Its two colours, and how much it shines. */
  hair?: HairLook;
  /** Clothes that change with the team. */
  team?: TeamCloth;
}

export interface Figure {
  header: Header;
  parts: Map<string, { geometry: THREE.BufferGeometry; shapes: string[]; tris: number }>;
  bytes: number;
}

const inNode = typeof document === 'undefined';

export function assetUrl(file: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return base + 'assets/story/people/' + file;
}

async function read(file: string): Promise<Uint8Array> {
  if (inNode) {
    const fs = 'node:fs';
    const { readFileSync } = await import(/* @vite-ignore */ fs) as { readFileSync(u: URL): Uint8Array };
    return readFileSync(new URL('../../../public/assets/story/people/' + file, import.meta.url));
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(assetUrl(file));
      if (!res.ok) throw new Error(`${file}: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}

export async function loadFigure(file: string): Promise<Figure> {
  const [raw] = await Promise.all([read(file + '.bin'), MeshoptDecoder.ready]);
  const jsonBytes = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + jsonBytes))) as Header;
  const body = raw.subarray(4 + jsonBytes);
  const parts: Figure['parts'] = new Map();
  for (const p of header.parts) {
    const stream = (r: Range, stride: number): Uint8Array => {
      const out = new Uint8Array(p.verts * stride);
      MeshoptDecoder.decodeVertexBuffer(out, p.verts, stride, body.subarray(r[0], r[0] + r[1]));
      return out;
    };
    /** Sixteen-bit places back to metres. */
    const metres = (r: Range, at: readonly number[]): Float32Array => {
      const q = new Int16Array(stream(r, 8).buffer);
      const out = new Float32Array(p.verts * 3);
      const k = header.half / 32767;
      for (let i = 0; i < p.verts; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = q[i * 4 + c] * k + at[c];
      return out;
    };
    const index = new Uint32Array(p.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), p.tris * 3, 4, body.subarray(p.index[0], p.index[0] + p.index[1]));
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(p.verts < 65536 ? new Uint16Array(index) : index, 1));
    g.setAttribute('position', new THREE.BufferAttribute(metres(p.position, header.mid), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(stream(p.normal, 4).buffer), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(stream(p.uv, 4).buffer), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(stream(p.joints, 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(stream(p.weights, 4), 4, true));
    if (p.extra) g.setAttribute('extra', new THREE.BufferAttribute(stream(p.extra, 4), 4, true));
    const shapes = Object.keys(p.shapes ?? {});
    if (shapes.length > 0) {
      const moved = shapes.map((n) => metres(p.shapes![n], [0, 0, 0]));
      g.morphAttributes.position = moved.map((a) => new THREE.BufferAttribute(a, 3));
      g.morphAttributes.normal = morphNormals(g, moved);
      g.morphTargetsRelative = true;
    }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    parts.set(p.name, { geometry: g, shapes, tris: p.tris });
  }
  return { header, parts, bytes: raw.byteLength };
}

/** How each shape turns the surface. Worked out here rather than carried in the file. */
function morphNormals(g: THREE.BufferGeometry, moved: Float32Array[]): THREE.BufferAttribute[] {
  const pos = g.getAttribute('position').array as Float32Array;
  const idx = g.index!.array;
  const n = pos.length / 3;
  // Vertices split by the picture's seams still belong to one surface.
  const seen = new Map<string, number>();
  const same = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(pos[i * 3] * 3e4)},${Math.round(pos[i * 3 + 1] * 3e4)},${Math.round(pos[i * 3 + 2] * 3e4)}`;
    const at = seen.get(key);
    if (at === undefined) { seen.set(key, i); same[i] = i; } else same[i] = at;
  }
  const normals = (p: Float32Array): Float32Array => {
    const out = new Float32Array(pos.length);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const i of [idx[t], idx[t + 1], idx[t + 2]]) { const k = same[i] * 3; out[k] += x; out[k + 1] += y; out[k + 2] += z; }
    }
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const s = same[i] * 3;
      if (s !== k) { out[k] = out[s]; out[k + 1] = out[s + 1]; out[k + 2] = out[s + 2]; continue; }
      const l = Math.hypot(out[k], out[k + 1], out[k + 2]) || 1;
      out[k] /= l; out[k + 1] /= l; out[k + 2] /= l;
    }
    return out;
  };
  const base = normals(pos);
  const p = new Float32Array(pos.length);
  return moved.map((d) => {
    let any = false;
    for (let i = 0; i < p.length; i++) { p[i] = pos[i] + d[i]; any ||= d[i] !== 0; }
    const out = any ? normals(p) : new Float32Array(pos.length);
    if (any) for (let i = 0; i < out.length; i++) out[i] -= base[i];
    return new THREE.BufferAttribute(out, 3);
  });
}

const pictures = new Map<string, Promise<THREE.Texture>>();

/** A picture, shared by everybody who wears it. Blank in Node. */
export function loadPicture(file: string, colour: boolean, tile = false): Promise<THREE.Texture> {
  if (inNode) return Promise.resolve(new THREE.Texture());
  let p = pictures.get(file);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(assetUrl(file)).then((t) => {
      t.flipY = false;
      t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
    p.catch(() => pictures.delete(file));
    pictures.set(file, p);
  }
  return p;
}
