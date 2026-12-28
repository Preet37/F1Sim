import * as THREE from 'three';
import { carSilhouette } from './CarMesh';
import type { CarLevel } from './CarModel';

/** Metres from the camera out to which each shape is used. */
const LEVELS: readonly [CarLevel, number][] = [['l1', 14], ['l2', 70], ['l3', Infinity]];

/**
 * The shadows of every undamaged car, in one draw for each level of detail.
 *
 * A car is twenty-odd meshes, and each of them used to be drawn into every
 * shadow map: with a field of twenty that was half of everything the game drew.
 * What falls on the road is one shape, so one shape is drawn. A car that has lost
 * a wing or folded a wheel casts its own, part by part.
 *
 * The meshes stand in the scene with nothing to draw, and are only given their
 * cars while a shadow map is being made.
 */
export class CarShadows {
  private readonly sets: { mesh: THREE.InstancedMesh; n: number }[];

  constructor(private readonly scene: THREE.Scene, max: number) {
    this.sets = LEVELS.map(([level]) => {
      const mesh = new THREE.InstancedMesh(carSilhouette(level), new THREE.MeshBasicMaterial(), max);
      mesh.name = `car-shadows-${level}`;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial();
      const set = { mesh, n: 0 };
      mesh.onBeforeShadow = () => { mesh.count = set.n; };
      mesh.onAfterShadow = () => { mesh.count = 0; };
      scene.add(mesh);
      return set;
    });
  }

  begin(): void {
    for (const s of this.sets) s.n = 0;
  }

  add(root: THREE.Object3D, away: number): void {
    const s = this.sets[LEVELS.findIndex(([, to]) => away < to)];
    root.updateMatrix();
    s.mesh.setMatrixAt(s.n++, root.matrix);
  }

  end(): void {
    for (const s of this.sets) s.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const { mesh } of this.sets) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.customDepthMaterial?.dispose();
      mesh.dispose();
    }
  }
}
