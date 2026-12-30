import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Body } from './body';

/** The intercom that Mara comes straight out of the rig wearing.
 * Measurements in mm, from the midpoint of her eyes in the driver kit. */
export function fitVenn(body: Body, intercom: boolean): () => void {
  const kit = new THREE.Group();
  kit.name = 'Venn';
  kit.position.lerpVectors(body.standing('eyeL'), body.standing('eyeR'), 0.5).sub(body.standing('head'));
  kit.scale.setScalar(0.001);
  body.bones[body.at.head].add(kit);

  const acetate: THREE.BufferGeometry[] = [], brass: THREE.BufferGeometry[] = [], rubber: THREE.BufferGeometry[] = [];
  const tube = (points: number[][], r: number, n: number, loop = false): THREE.TubeGeometry =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), loop), n, r, 6, loop);
  const oval = (x: number, y: number, z: number, w: number, h: number, d: number): THREE.BufferGeometry =>
    new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).translate(x, y, z);

  if (intercom) for (const s of [-1, 1]) {
    rubber.push(oval(88*s, -13, -60, 25, 57, 44));
    acetate.push(oval(105*s, -13, -60, 26, 50, 40), oval(124*s, -13, -60, 10, 32, 25));
    brass.push(tube([[116*s, 34, -58], [125*s, 4, -28], [127*s, -19, -32]], 2, 12),
      new THREE.TorusGeometry(13, 1.6, 6, 20).rotateY(Math.PI / 2).translate(133*s, -13, -60));
  }
  if (intercom) {
    rubber.push(tube([[-116, 12, -62], [-108, 75, -61], [-70, 117, -60], [0, 134, -60],
      [70, 117, -60], [108, 75, -61], [116, 12, -62]], 9, 36),
      tube([[109, -35, -36], [100, -42, 13], [60, -57, 56], [29, -59, 63]], 3.1, 20),
      oval(26, -59, 63, 16, 9, 10));
  }
  const parts: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  function add(all: THREE.BufferGeometry[], color: number, roughness: number, metalness: number): void {
    if (!all.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(all), new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    kit.add(mesh);
    parts.push(mesh);
  }
  add(acetate, 0x092d42, 0.27, 0.18);
  add(brass, 0xffc274, 0.32, 0.48);
  add(rubber, 0x171c22, 0.84, 0);
  return () => {
    for (const mesh of parts) { mesh.geometry.dispose(); mesh.material.dispose(); }
  };
}
