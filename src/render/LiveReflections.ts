import * as THREE from 'three';

/**
 * What the player's car is actually standing next to, reflected in its paint.
 *
 * The scene is drawn into a small cube around the car, one face a frame, and
 * filtered into the same form as the sky probe every seventh. The barrier, the
 * stand and the car alongside then slide down the bodywork.
 */

const SIZE = 192;
const FAR_M = 4200;

export class LiveReflections {
  private readonly cube: THREE.WebGLCubeRenderTarget;
  private readonly cam: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private filtered: THREE.WebGLRenderTarget | null = null;
  private face = 0;
  private bound = new Set<THREE.MeshStandardMaterial>();

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.cube = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType });
    this.cam = new THREE.CubeCamera(0.3, FAR_M, this.cube);
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  /** `hide` is taken out of its own reflection. */
  update(
    scene: THREE.Scene, at: THREE.Vector3, hide: readonly THREE.Object3D[],
    paint: readonly THREE.MeshStandardMaterial[],
  ): void {
    const r = this.renderer;
    if (this.face < 6) {
      this.cam.position.set(at.x, at.y + 0.75, at.z);
      if (this.cam.coordinateSystem !== r.coordinateSystem) {
        this.cam.coordinateSystem = r.coordinateSystem;
        this.cam.updateCoordinateSystem();
      }
      this.cam.updateMatrixWorld(true);
      const was = hide.map((o) => o.visible);
      for (const o of hide) o.visible = false;
      const old = r.getRenderTarget();
      const shadows = r.shadowMap.autoUpdate;
      const tone = r.toneMapping;
      const after = scene.onAfterRender;
      scene.onAfterRender = () => {};
      r.shadowMap.autoUpdate = false;
      r.toneMapping = THREE.NoToneMapping;
      r.setRenderTarget(this.cube, this.face);
      r.clear();
      r.render(scene, this.cam.children[this.face] as THREE.Camera);
      r.setRenderTarget(old);
      r.toneMapping = tone;
      r.shadowMap.autoUpdate = shadows;
      scene.onAfterRender = after;
      hide.forEach((o, i) => { o.visible = was[i]; });
      this.face++;
      return;
    }
    this.face = 0;
    this.filtered = this.pmrem.fromCubemap(this.cube.texture, this.filtered);
    for (const m of paint) {
      if (this.bound.has(m)) continue;
      this.bound.add(m);
      m.envMap = this.filtered.texture;
      m.needsUpdate = true;
    }
  }

  /** Hands the paint back to the sky. */
  release(): void {
    for (const m of this.bound) { m.envMap = null; m.needsUpdate = true; }
    this.bound.clear();
    this.face = 0;
  }

  dispose(): void {
    this.release();
    this.cube.dispose();
    this.filtered?.dispose();
    this.pmrem.dispose();
  }
}
