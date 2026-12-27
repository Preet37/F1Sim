import * as THREE from 'three';

/**
 * Splits one instanced mesh spread round a whole circuit into one per square of
 * ground, sharing its geometry and material, so that the squares behind the
 * camera, and outside a shadow map, are not drawn.
 */
export function byNeighbourhood(all: THREE.InstancedMesh, squareM: number): THREE.InstancedMesh[] {
  const squares = new Map<string, number[]>();
  const m = new THREE.Matrix4();
  for (let i = 0; i < all.count; i++) {
    all.getMatrixAt(i, m);
    const key = Math.floor(m.elements[12] / squareM) + ',' + Math.floor(m.elements[14] / squareM);
    const list = squares.get(key);
    if (list) list.push(i); else squares.set(key, [i]);
  }
  const c = new THREE.Color();
  const out = [...squares.values()].map((mine) => {
    const part = new THREE.InstancedMesh(all.geometry, all.material, mine.length);
    mine.forEach((from, to) => {
      all.getMatrixAt(from, m);
      part.setMatrixAt(to, m);
      if (all.instanceColor) { all.getColorAt(from, c); part.setColorAt(to, c); }
    });
    part.name = all.name;
    part.castShadow = all.castShadow;
    part.receiveShadow = all.receiveShadow;
    part.computeBoundingSphere();
    return part;
  });
  all.dispose();
  return out;
}
