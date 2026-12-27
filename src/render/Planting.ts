import * as THREE from 'three';
import type { CircuitLook } from '../data/tracks/looks';
import { hash } from './Relief';
import type { Plant, TreeKind } from './Trees';

/**
 * What grows at each circuit, and the list of everything planted there.
 *
 * The builders that place trees say what sort of thing they want at a spot; the
 * circuit decides the species. When the scans have not arrived `put` says no and
 * the builder draws its own tree, as it did before there were any.
 */

export type Role = 'broad' | 'fir' | 'palm' | 'bush';

interface Flora { broad: readonly TreeKind[]; fir: readonly TreeKind[]; palm?: readonly TreeKind[]; bush: readonly TreeKind[] }

const NORTH: Flora = { broad: ['ash', 'oak'], fir: ['spruce'], bush: ['bush'] };
const FLORA: Record<string, Flora> = {
  silverstone: { ...NORTH, fir: ['pine'] },
  redbullring: NORTH,
  spa: { ...NORTH, fir: ['spruce', 'spruce', 'spruce', 'pine'] },
  monza: { ...NORTH, fir: [] },
  zandvoort: { broad: ['oak', 'bush'], fir: ['pine'], bush: ['bush'] },
  suzuka: { broad: ['ash', 'oak'], fir: ['spruce', 'pine'], bush: ['bush'] },
  cota: { broad: ['olive', 'oak'], fir: ['cypress'], bush: ['bush'] },
  interlagos: { broad: ['ash', 'umbrella'], fir: [], palm: ['palm'], bush: ['bush'] },
  monaco: { broad: ['olive', 'umbrella'], fir: ['cypress', 'umbrella'], palm: ['palm'], bush: ['bush'] },
  jeddah: { broad: ['olive'], fir: [], palm: ['palm'], bush: ['bush'] },
  bahrain: { broad: ['palm'], fir: [], palm: ['palm'], bush: ['bush'] },
};
export const floraOf = (id: string): Flora => FLORA[id] ?? NORTH;
export const TREE_KINDS = (id: string): TreeKind[] => {
  const f = floraOf(id);
  return [...new Set([...f.broad, ...f.fir, ...(f.palm ?? []), ...f.bush])];
};

/** The mean colour of the leaves in the scans, linear. */
const LEAF = [0.07, 0.09, 0.035];

export class Planting {
  readonly plants: Plant[] = [];
  constructor(private readonly id: string, private readonly look: CircuitLook, private readonly has: (k: TreeKind) => boolean,
    /** Where nothing may stand, whatever a builder asks for. */
    private readonly paved: (x: number, z: number) => boolean = () => false) {}

  /** True if it was planted. `tall` in metres; `a` and `b` are the spot's own random numbers. */
  put(role: Role, x: number, y: number, z: number, tall: number, a: number, b: number): boolean {
    const kinds = (floraOf(this.id)[role] ?? []).filter(this.has);
    if (kinds.length === 0) return false;
    if (this.paved(x, z)) return true;
    const c = hash(x, z, 31);
    // Trees of a kind stand together.
    const stand = hash(Math.floor(x / 70), Math.floor(z / 70), 32);
    const kind = kinds[Math.floor((stand * 0.6 + c * 0.4) * kinds.length * 0.9999)];
    const tint = new THREE.Color();
    const { broad, fir, blossom } = this.look.trees;
    if (role === 'broad' && blossom && b < blossom.share) {
      tint.setHex(blossom.colour);
      tint.setRGB(tint.r / LEAF[0], tint.g / LEAF[1], tint.b / LEAF[2]).multiplyScalar(0.62);
    } else {
      const [hue, sat, , wander] = role === 'fir' ? fir : broad;
      // The place's own green, kept to a cast: the scan has the colour already.
      tint.setHSL(role === 'palm' ? 0.2 : hue + (a - 0.5) * wander * 2.4, role === 'palm' ? 0.12 : sat * (role === 'fir' ? 0.3 : 0.5), 0.5);
      tint.multiplyScalar((0.78 + c * 0.5) / Math.max(0.05, tint.r * 0.3 + tint.g * 0.6 + tint.b * 0.1));
    }
    this.plants.push({ kind, x, y, z, tall, wide: 0.9 + b * 0.24, turn: c * 6.283, tint });
    return true;
  }
}
