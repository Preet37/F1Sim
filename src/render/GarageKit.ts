import * as THREE from 'three';

/**
 * What stands at the back of a garage and is not square: a car under a dust
 * sheet, and a nose waiting on its stand. Position and normal only, like
 * everything that goes in a `PartsBin`.
 */

/** A skin over a row of rings of points, closed at both ends. */
function skin(rings: THREE.Vector3[][]): THREE.BufferGeometry {
  const n = rings[0].length, points = rings.flat(), index: number[] = [];
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i + 1 < n; i++) {
      const a = r * n + i, b = a + n;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry().setFromPoints(points);
  g.setIndex(index);
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

/** How high the car under the sheet is and how wide, from its nose back, metres. */
const CAR: readonly [z: number, high: number, wide: number][] = [
  [2.72, 0.30, 0.50], [2.66, 0.42, 0.62], [2.2, 0.50, 0.66], [1.72, 0.66, 0.92], [1.3, 0.72, 0.95], [0.9, 0.74, 0.80], [0.5, 0.92, 0.80],
  [0.1, 1.02, 0.86], [-0.3, 1.06, 0.88], [-0.8, 0.90, 0.86], [-1.3, 0.78, 0.95], [-1.75, 0.76, 0.98], [-2.15, 0.90, 0.80], [-2.45, 0.92, 0.60], [-2.52, 0.78, 0.56],
];

/** A car under a sheet that reaches the floor: soft over the wheels and the roll hoop, and in folds along the hem. */
export function coveredCar(): THREE.BufferGeometry {
  const around = 18;
  return skin(CAR.map(([z, high, wide], r) => Array.from({ length: around + 1 }, (_, i) => {
    const a = Math.PI * (1 - i / around), c = Math.cos(a), s = Math.sin(a);
    // Nearly square over the top, straight down the sides, and out a little at the floor.
    const x = Math.sign(c) * Math.abs(c) ** 0.55 * wide, y = s ** 0.42 * high;
    const loose = Math.max(0, 1 - y / 0.35), fold = Math.sin(i * 1.7 + r * 2.6) * 0.018 * loose;
    return new THREE.Vector3(x * (1 + 0.06 * loose) + Math.sign(c) * fold, y, z * (1 + 0.02 * loose) + fold * 0.6);
  })));
}

/** A nose with nothing on it, 1.3 m long, its point towards +z. */
export function noseCone(): THREE.BufferGeometry {
  const around = 14;
  return skin([[0, 0.17, 0.21, 0], [0.35, 0.15, 0.19, -0.02], [0.8, 0.115, 0.15, -0.06], [1.12, 0.075, 0.11, -0.10], [1.26, 0.045, 0.07, -0.12], [1.30, 0.004, 0.004, -0.125]]
    .map(([z, high, wide, drop]) => Array.from({ length: around + 1 }, (_, i) => {
      const a = Math.PI * 2 * i / around, c = Math.cos(a), s = Math.sin(a);
      return new THREE.Vector3(Math.sign(c) * Math.abs(c) ** 0.75 * wide, Math.sign(s) * Math.abs(s) ** 0.75 * high + drop, z);
    })));
}
