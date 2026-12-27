import * as THREE from 'three';
import { download, loadTexture } from './PhotoMaterials';
import { TREE_KINDS } from './Planting';
import type { FacadeSheet } from './Town';
import type { TreeKind, TreeSheet } from './Trees';

/**
 * The pictures and shapes the country round a circuit is made of.
 *
 * Fetched during the loading screen, only what this circuit uses, and let go of
 * when another circuit needs something else. Every one of them can be missing:
 * a getter then says null and the builder draws what it drew before there were
 * any. `tools/world/` makes them all.
 */

const root = (): string => `${(import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}assets/world/`;

const trees = new Map<TreeKind, Promise<TreeSheet | null>>();
const ready = new Map<TreeKind, TreeSheet>();
let builtLow: boolean | null = null;
let fronts: { name: string; going: Promise<FacadeSheet | null>; sheet: FacadeSheet | null } | null = null;

/** Which house fronts a circuit is built with. */
const FRONTS: Record<string, string> = { jeddah: 'gulf', bahrain: 'gulf' };

/** The scan of this kind of tree, if it has arrived. */
export function treeSheet(kind: TreeKind): TreeSheet | null { return ready.get(kind) ?? null; }

/** The house fronts of this circuit, if they have arrived. */
export function facadeSheet(): FacadeSheet | null { return fronts?.sheet ?? null; }

export async function prepareWorld(circuitId: string, low: boolean, anisotropy: number): Promise<void> {
  if (builtLow !== low) { for (const k of [...trees.keys()]) drop(k); dropFronts(); builtLow = low; }
  const name = FRONTS[circuitId] ?? 'riviera';
  if (fronts?.name !== name) { dropFronts(); fronts = { name, going: fetchFronts(name, low, anisotropy), sheet: null }; }
  const mine = fronts!, building = mine.going.then((s) => { if (fronts === mine) mine.sheet = s; });
  const want = new Set<TreeKind>(TREE_KINDS(circuitId));
  for (const k of [...trees.keys()]) if (!want.has(k)) drop(k);
  await Promise.all([building, ...[...want].map(async (kind) => {
    let going = trees.get(kind);
    if (!going) { going = fetchTree(kind, low, anisotropy); trees.set(kind, going); }
    const sheet = await going;
    if (sheet && trees.get(kind) === going) ready.set(kind, sheet);
  })]);
}

function dropFronts(): void {
  fronts?.sheet?.colour.dispose(); fronts?.sheet?.bump?.dispose();
  fronts = null;
}

/** The pixels of a picture, at this width. */
async function pixels(url: string, w: number, layers: number): Promise<Uint8ClampedArray | null> {
  const blob = await download(url);
  if (!blob) return null;
  const image = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = w * layers;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return g.getImageData(0, 0, canvas.width, canvas.height).data;
}

async function fetchFronts(name: string, low: boolean, anisotropy: number): Promise<FacadeSheet | null> {
  const at = `${root()}town/${name}`;
  try {
    const list = await download(`${at}.json`, 'application/json');
    if (!list) return null;
    const { size, bays } = JSON.parse(await list.text()) as { size: number; bays: string[] };
    const w = low ? size / 2 : size, n = w * w * bays.length;
    const [c, p] = await Promise.all([pixels(`${at}-colour.webp`, w, bays.length), pixels(`${at}-pack.webp`, w, bays.length)]);
    if (!c || !p) return null;
    const rgba = new Uint8Array(c.buffer, c.byteOffset, n * 4), bumps = low ? null : new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
      rgba[i * 4 + 3] = p[i * 4 + 2];
      if (bumps) { bumps[i * 2] = p[i * 4]; bumps[i * 2 + 1] = p[i * 4 + 1]; }
    }
    const make = (data: Uint8Array<ArrayBuffer>, format: THREE.PixelFormat): THREE.DataArrayTexture => {
      const t = new THREE.DataArrayTexture(data, w, w, bays.length);
      t.format = format; t.type = THREE.UnsignedByteType;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = true; t.unpackAlignment = 1; t.anisotropy = low ? 1 : Math.min(anisotropy, 8);
      t.needsUpdate = true;
      return t;
    };
    const colour = make(rgba as Uint8Array<ArrayBuffer>, THREE.RGBAFormat);
    colour.colorSpace = THREE.SRGBColorSpace;
    return { bays, colour, bump: bumps ? make(bumps, THREE.RGFormat) : null };
  } catch {
    return null;
  }
}

function drop(kind: TreeKind): void {
  trees.delete(kind);
  const s = ready.get(kind);
  ready.delete(kind);
  if (!s) return;
  s.far.dispose(); s.normal?.dispose(); s.near?.map.dispose(); s.near?.geometry.dispose();
}

async function fetchTree(kind: TreeKind, low: boolean, anisotropy: number): Promise<TreeSheet | null> {
  const at = `${root()}trees/${kind}`;
  const [bin, far, normal, map] = await Promise.all([
    download(`${at}.bin`, 'application/octet-stream').then((b) => b?.arrayBuffer() ?? null),
    loadTexture(`${at}-far.webp`, true, 1),
    loadTexture(`${at}-far-n.webp`, false, 1),
    low ? null : loadTexture(`${at}-near.webp`, true, Math.min(anisotropy, 4)),
  ]);
  if (!bin || !far) return null;
  for (const t of [far, normal, map]) if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  try {
    const size = new DataView(bin).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, size))) as {
      height: number; frames: [number, number][]; lo: number[]; hi: number[]; verts: number; index: number;
    };
    let o = 4 + size;
    const take = <T>(make: (b: ArrayBuffer, o: number, n: number) => T, n: number, bytes: number): T => { const a = make(bin, o, n); o += n * bytes; return a; };
    const n = head.verts;
    const pos = take((b, p, c) => new Uint16Array(b, p, c), n * 3, 2), uv = take((b, p, c) => new Uint16Array(b, p, c), n * 2, 2);
    const index = take((b, p, c) => new Uint16Array(b, p, c), head.index, 2);
    const nor = take((b, p, c) => new Int8Array(b, p, c), n * 3, 1), shade = take((b, p, c) => new Uint8Array(b, p, c), n, 1);
    const sheet: TreeSheet = { kind, height: head.height, frames: head.frames, far, normal, near: null };
    if (map) {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(n * 3), c = new Float32Array(n * 3), m = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) {
        p[i] = head.lo[i % 3] + (pos[i] / 65535) * (head.hi[i % 3] - head.lo[i % 3]);
        m[i] = nor[i] / 127;
        c[i] = shade[Math.floor(i / 3)] / 255;
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(m, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.setIndex(new THREE.BufferAttribute(index.slice(), 1));
      sheet.near = { map, geometry: g };
    }
    return sheet;
  } catch {
    return null;
  }
}
