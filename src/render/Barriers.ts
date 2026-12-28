import * as THREE from 'three';
import { wearAlong } from './Wear';

/**
 * The wall along the road: cast concrete on a street circuit, steel rails on
 * posts elsewhere.
 *
 * Its face stands exactly on the line where the race engine stops a car, and
 * everything else about it is behind that line. It used to be that line and
 * nothing else, a sheet with no thickness, which showed wherever a camera looked
 * along the top of it.
 */

/** A point of the section: metres behind the face, metres up, and the colour of what follows. */
type Step = readonly [number, number, number];

export const WALL_TOP_M = 1.5;
/** How deep the concrete is. The fence stands in the middle of it. */
export const WALL_DEEP_M = 0.4;

const CONCRETE = 0x9a9d9f, COPING = 0xc9ccce, STEEL = 0xaab1b8, SHADE = 0x4b5056, FOOT = 0x7b7f83;

const CAST: readonly Step[] = [
  [0, 0, CONCRETE], [0, 1.41, COPING], [0.045, WALL_TOP_M, COPING], [WALL_DEEP_M - 0.045, WALL_TOP_M, COPING], [WALL_DEEP_M, 1.41, CONCRETE], [WALL_DEEP_M, -0.7, CONCRETE],
];
/** Two rails and the beam the fence is bolted to, each with the fold down its middle. */
const RAILS: readonly Step[] = [
  [0, 0, FOOT], [0, 1.04, STEEL], [0, 1.1, STEEL], [0.05, 1.2, SHADE], [0.05, 1.26, STEEL], [0, 1.36, STEEL], [0, 1.44, STEEL], [0.04, WALL_TOP_M, STEEL],
  [0.12, WALL_TOP_M, STEEL], [0.12, 1.04, SHADE], [0.05, 1.03, SHADE], [0.05, 0.92, STEEL], [0.13, 0.86, STEEL], [0.13, 0.52, STEEL], [0.05, 0.46, SHADE], [0.05, 0.3, FOOT], [0.16, 0.28, FOOT], [0.16, -0.5, FOOT],
];

export interface Line {
  count: number;
  step: number;
  /** Metres from the start line to a node, and once round. */
  dist: ArrayLike<number>;
  length: number;
  /** Metres from the middle of the road to the wall, 0 where there is none. */
  wall(node: number, side: -1 | 1): number;
  /** Where that much to the side of a node is. */
  at(node: number, lateral: number): [number, number, number];
}

export function buildBarriers(line: Line, street: boolean, quality: 'low' | 'high'): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } | null {
  const full = street ? CAST : RAILS;
  // From far too low a tier to see the fold, only the outline.
  const steps = quality === 'low' && !street ? [RAILS[0], RAILS[1], RAILS[7], RAILS[8], RAILS[9], RAILS[12], RAILS[13], RAILS[17]] : full;
  const position: number[] = [], normal: number[] = [], colour: number[] = [], along: number[] = [];
  const c = new THREE.Color(), every = line.length / line.count;
  for (let a = 0; a < line.count; a += line.step) {
    const b = (a + line.step) % line.count, u0 = line.dist[a], u1 = u0 + Math.min(line.step, line.count - a) * every;
    for (const side of [-1, 1] as const) {
      const wa = line.wall(a, side), wb = line.wall(b, side);
      if (wa <= 0 || wb <= 0) continue;
      const fa = line.at(a, side * wa), fb = line.at(b, side * wb);
      const ga = line.at(a, side * (wa + 1)), gb = line.at(b, side * (wb + 1));
      // The section stands upright, whatever the bank of the road.
      const out = (p: number[], q: number[]): [number, number] => { const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; return [(q[0] - p[0]) / l, (q[2] - p[2]) / l]; };
      const [ax, az] = out(fa, ga), [bx, bz] = out(fb, gb);
      const put = (first: boolean, s: Step, ny: number, nd: number): void => {
        const f = first ? fa : fb, ox = first ? ax : bx, oz = first ? az : bz;
        position.push(f[0] + ox * s[0], f[1] + s[1], f[2] + oz * s[0]);
        normal.push(ox * nd, ny, oz * nd);
        colour.push(c.r, c.g, c.b);
        along.push(first ? u0 : u1, s[1] + s[0]);
      };
      for (let k = 0; k + 1 < steps.length; k++) {
        const p = steps[k], q = steps[k + 1], dd = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dd, dy) || 1;
        c.setHex(q[2]);
        const ny = dd / l, nd = -dy / l;
        const tri = side > 0
          ? [[true, p], [false, p], [false, q], [true, p], [false, q], [true, q]] as const
          : [[true, p], [false, q], [false, p], [true, p], [true, q], [false, q]] as const;
        for (const [first, s] of tri) put(first, s, ny, nd);
      }
    }
  }
  if (position.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 2));
  geometry.computeBoundingSphere();
  const material = wearAlong(new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: street ? 0.86 : 0.5, metalness: street ? 0 : 0.45,
  }), quality, street ? 'concrete' : 'steel', 4);
  return { geometry, material };
}
