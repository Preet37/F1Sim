import * as THREE from 'three';
import { download, loadTexture } from './PhotoMaterials';
import { TREE_KINDS } from './Planting';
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

/** The scan of this kind of tree, if it has arrived. */
export function treeSheet(kind: TreeKind): TreeSheet | null { return ready.get(kind) ?? null; }

export async function prepareWorld(circuitId: string, low: boolean, anisotropy: number): Promise<void> {
  if (builtLow !== low) { for (const k of [...trees.keys()]) drop(k); builtLow = low; }
  const want = new Set<TreeKind>(TREE_KINDS(circuitId));
  for (const k of [...trees.keys()]) if (!want.has(k)) drop(k);
  await Promise.all([...want].map(async (kind) => {
    let going = trees.get(kind);
    if (!going) { going = fetchTree(kind, low, anisotropy); trees.set(kind, going); }
    const sheet = await going;
    if (sheet && trees.get(kind) === going) ready.set(kind, sheet);
  }));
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
