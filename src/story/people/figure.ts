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
/** Hair: lines with a width, `sheets` of [points in a line, lines]. */
interface HairHeader { name: string; verts: number; tris: number; sheets: [number, number][]; wide: number; line: Range; side: Range; each: Range }
interface Header {
  half: number; mid: [number, number, number];
  bones: [name: string, parent: number, x: number, y: number, z: number][];
  parts: (PartHeader | HairHeader)[];
  /** Degrees the jaw has turned when the `open` shape is at one. */
  jaw: number;
  /** Size of an eyeball, and how high its two lids are over the middle of it at rest. */
  eyes: { r: number; lids: [upper: number, lower: number][] };
  /** Its two colours, and how much it shines. */
  hair?: HairLook;
  /** For the player's driver: what the skin of the hands is multiplied by, and how much of a beard is shaved off. */
  driver?: { skin: [number, number, number]; stubble: number };
  /** Clothes that change with the team. */
  team?: TeamCloth;
}

export interface Figure {
  header: Header;
  parts: Map<string, { geometry: THREE.BufferGeometry; shapes: string[]; tris: number }>;
  bytes: number;
  /** How high the line between the lips is, at rest. */
  lips: number;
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

/** Ribbons along the lines of the hair, lit as if they were round, and each turned to look away from the head. */
function ribbons(p: HairHeader, header: Header, body: Uint8Array): THREE.BufferGeometry {
  const read8 = (r: Range, n: number): Uint8Array => { const out = new Uint8Array(n * 8); MeshoptDecoder.decodeVertexBuffer(out, n, 8, body.subarray(r[0], r[0] + r[1])); return out; };
  const rows = p.verts / 2, line = read8(p.line, rows), side = read8(p.side, rows), each = read8(p.each, p.sheets.reduce((a, [, n]) => a + n, 0));
  const at16 = new Int16Array(line.buffer), s8 = new Int8Array(side.buffer), u16 = new Uint16Array(each.buffer), k = header.half / 32767, w = p.wide / 127, bone = (name: string): number => header.bones.findIndex((b) => b[0] === name), head = bone('head'), neck = bone('neck');
  const pos = new Float32Array(p.verts * 3), nor = new Int8Array(p.verts * 4), uv = new Uint16Array(p.verts * 2), extra = new Uint8Array(p.verts * 4), along = new Int8Array(p.verts * 4), joint = new Uint8Array(p.verts * 4), weight = new Uint8Array(p.verts * 4), index = p.verts < 65536 ? new Uint16Array(p.tris * 3) : new Uint32Array(p.tris * 3);
  let row = 0, strand = 0, t = 0; const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), face = (a: number, b: number, c: number): void => {
    e1.set(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]); e2.set(pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]); e1.cross(e2);
    const out = e1.x * nor[a * 4] + e1.y * nor[a * 4 + 1] + e1.z * nor[a * 4 + 2] >= 0; index[t++] = a; index[t++] = out ? b : c; index[t++] = out ? c : b;
  };
  for (const [m, n] of p.sheets) for (let j = 0; j < n; j++, strand++) {
    for (let i = 0; i < m; i++, row++) for (let e = 0; e < 2; e++) {
      const v = row * 2 + e, s = e * 2 - 1, hx = s8[row * 8], hy = s8[row * 8 + 1], hz = s8[row * 8 + 2], h = 0.30 * s / Math.max(1, Math.hypot(hx, hy, hz)), low = side[row * 8 + 3];
      const nx = s8[row * 8 + 4] / 127 + hx * h, ny = s8[row * 8 + 5] / 127 + hy * h, nz = s8[row * 8 + 6] / 127 + hz * h, l = 127 / Math.max(1e-3, Math.hypot(nx, ny, nz));
      pos.set([at16[row * 4] * k + header.mid[0] + hx * w * s, at16[row * 4 + 1] * k + header.mid[1] + hy * w * s, at16[row * 4 + 2] * k + header.mid[2] + hz * w * s], v * 3); nor.set([nx * l, ny * l, nz * l], v * 4);
      uv[v * 2] = u16[strand * 4 + e]; uv[v * 2 + 1] = line[row * 8 + 7] * 257; extra.set([each[strand * 8 + 4], each[strand * 8 + 5], 0, line[row * 8 + 6]], v * 4); joint.set([head, neck, 0, 0], v * 4); weight.set([255 - low, low, 0, 0], v * 4);
    }
    // Which way the hair runs, row by row and not triangle by triangle: a highlight follows it, and would jump at every bend.
    for (let i = 0; i < m; i++) {
      const at = row - m + i, a = Math.max(at - 1, row - m) * 4, b = Math.min(at + 1, row - 1) * 4, x = at16[b] - at16[a], y = at16[b + 1] - at16[a + 1], z = at16[b + 2] - at16[a + 2], l = 127 / Math.max(1e-3, Math.hypot(x, y, z));
      for (let e = 0; e < 2; e++) along.set([x * l, y * l, z * l], (at * 2 + e) * 4);
    }
    for (let i = 0; i + 1 < m; i++) { const a = (row - m + i) * 2; face(a, a + 2, a + 1); face(a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(), put = (name: string, a: THREE.TypedArray, size: number, unit = false): void => { g.setAttribute(name, new THREE.BufferAttribute(a, size, unit)); };
  g.setIndex(new THREE.BufferAttribute(index, 1)); put('position', pos, 3); put('normal', nor, 4, true); put('uv', uv, 2, true); put('skinIndex', joint, 4); put('skinWeight', weight, 4, true); put('extra', extra, 4, true); put('along', along, 4, true);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); return g;
}

/**
 * A head without the last scrap of its first mouth. The dark behind the teeth is made anew, and of the
 * old one a loose flap was left inside the lips, where it hung beside the teeth like a sweet. It has a
 * corner of the picture to itself, the same one in every head.
 */
function withoutFlap(index: Uint32Array<ArrayBuffer>, uv: Uint16Array): Uint32Array<ArrayBuffer> {
  const flap = (i: number): boolean => { const u = uv[i * 2] / 65535, v = uv[i * 2 + 1] / 65535; return u > 0.7 && u < 0.764 && v > 0.89 && v < 0.917; };
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (!(flap(index[i]) && flap(index[i + 1]) && flap(index[i + 2]))) kept.push(index[i], index[i + 1], index[i + 2]);
  return new Uint32Array(kept);
}

/**
 * Light reaches the front teeth and little of the back ones: lit like the front, those are grey stumps in the corner
 * of the mouth. How much is left goes into the fourth number. And the upper row comes down a little, or a mouth seen
 * from the height of its eyes has no teeth at all.
 */
function setTeeth(extra: Uint8Array, at: Float32Array, joints: Uint8Array, jaw: number): void {
  let front = -Infinity;
  for (let i = 2; i < at.length; i += 3) front = Math.max(front, at[i]);
  for (let i = 0; i < extra.length / 4; i++) {
    const upper = joints[i * 4] !== jaw, back = Math.min(1, Math.max(0, (front - at[i * 3 + 2] - (upper ? 0.009 : 0.006)) / (upper ? 0.016 : 0.011)));
    extra[i * 4 + 3] = Math.round(255 * (1 - 0.92 * back * back * (3 - 2 * back)));
    if (upper && extra[i * 4 + 1] > 0.31 * extra[i * 4]) at[i * 3 + 1] -= 0.0015;
  }
}

/** Where one lip lies on the other: what is under the line goes down with the jaw, and what is over it stays. Some have it a centimetre higher than others. */
function betweenLips(g: THREE.BufferGeometry, open: number, header: Header): number {
  const eye = header.bones.find((b) => b[0] === 'eyeL'), moved = g.morphAttributes.position?.[open]?.array, at = g.getAttribute('position').array;
  if (!eye || !moved) return 0;
  let low = -Infinity, high = Infinity;
  for (let i = 0; i < at.length; i += 3) {
    const y = at[i + 1], under = eye[3] - y;
    if (Math.abs(at[i]) > 0.008 || under < 0.045 || under > 0.095 || at[i + 2] < eye[4]) continue;
    if (moved[i + 1] < -0.008) low = Math.max(low, y); else if (moved[i + 1] > -0.004) high = Math.min(high, y);
  }
  return Number.isFinite(low + high) ? (low + high) / 2 : 0;
}

export async function loadFigure(file: string): Promise<Figure> {
  const [raw] = await Promise.all([read(file + '.bin'), MeshoptDecoder.ready]);
  const jsonBytes = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + jsonBytes))) as Header;
  const body = raw.subarray(4 + jsonBytes);
  const parts: Figure['parts'] = new Map();
  let lips = 0;
  for (const p of header.parts) {
    if ('sheets' in p) { parts.set(p.name, { geometry: ribbons(p, header, body), shapes: [], tris: p.tris }); continue; }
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
    let index = new Uint32Array(p.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), p.tris * 3, 4, body.subarray(p.index[0], p.index[0] + p.index[1]));
    const uv = new Uint16Array(stream(p.uv, 4).buffer);
    if (p.name === 'head') index = withoutFlap(index, uv);
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(p.verts < 65536 ? new Uint16Array(index) : index, 1));
    g.setAttribute('position', new THREE.BufferAttribute(metres(p.position, header.mid), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(stream(p.normal, 4).buffer), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(stream(p.joints, 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(stream(p.weights, 4), 4, true));
    if (p.extra) {
      const extra = stream(p.extra, 4);
      if (p.name === 'mouth') setTeeth(extra, g.getAttribute('position').array as Float32Array, g.getAttribute('skinIndex').array as Uint8Array, header.bones.findIndex((b) => b[0] === 'jaw'));
      g.setAttribute('extra', new THREE.BufferAttribute(extra, 4, true));
    }
    const shapes = Object.keys(p.shapes ?? {});
    if (shapes.length > 0) {
      const moved = shapes.map((n) => metres(p.shapes![n], [0, 0, 0]));
      g.morphAttributes.position = moved.map((a) => new THREE.BufferAttribute(a, 3));
      g.morphAttributes.normal = morphNormals(g, moved);
      g.morphTargetsRelative = true;
    }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    if (p.name === 'head') lips = betweenLips(g, shapes.indexOf('open'), header);
    parts.set(p.name, { geometry: g, shapes, tris: p.tris });
  }
  return { header, parts, lips, bytes: raw.byteLength };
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

/**
 * Lets a renderer that is going away be forgotten. Every one that showed these pictures left a note on them,
 * and the note kept all of it. The pictures themselves stay for the next scene.
 */
export function releasePictures(): void { for (const p of pictures.values()) void p.then((t) => t.dispose(), () => {}); }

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
