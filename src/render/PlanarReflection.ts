import * as THREE from 'three';

/**
 * The world seen from underneath a wet road.
 *
 * The scene is drawn a second time from the camera's mirror image in the plane
 * of the road at the car, cut off at that plane. Unlike the screen-space walk
 * in `SceneFx`, it knows the underside of a wing and whatever is out of frame.
 * It is only true where the road is that plane, so `SceneFx` fades from this to
 * the walk where the road climbs, falls or banks away from it.
 */
export class PlanarReflection {
  readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  /** World position to a place in `target`. */
  readonly matrix = new THREE.Matrix4();
  readonly point = new THREE.Vector3();
  readonly normal = new THREE.Vector3(0, 1, 0);
  /** False when the camera is under the road and there is nothing to mirror. */
  valid = false;

  private readonly cam = new THREE.PerspectiveCamera();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private readonly clear = new THREE.Color();

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  update(scene: THREE.Scene, eye: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[]): void {
    const r = this.renderer;
    const n = this.normal;
    const height = this.a.copy(eye.position).sub(this.point).dot(n);
    this.valid = height > 0.05;
    if (!this.valid) return;

    r.getDrawingBufferSize(this.size);
    const w = Math.max(1, Math.round(this.size.x / 2));
    const h = Math.max(1, Math.round(this.size.y / 2));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    const c = this.cam;
    c.position.copy(eye.position).addScaledVector(n, -2 * height);
    this.b.set(0, 0, -1).applyQuaternion(eye.quaternion);
    this.b.addScaledVector(n, -2 * this.b.dot(n)).add(c.position);
    c.up.set(0, 1, 0).applyQuaternion(eye.quaternion).reflect(n);
    c.lookAt(this.b);
    c.near = eye.near;
    c.far = eye.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(eye.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    // Lean the near plane onto the road, so nothing under it is drawn (Lengyel).
    this.plane.setFromNormalAndCoplanarPoint(n, this.point).applyMatrix4(c.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = c.projectionMatrix.elements;
    this.q.set((Math.sign(this.clip.x) + p[8]) / p[0], (Math.sign(this.clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    p[2] = this.clip.x; p[6] = this.clip.y; p[10] = this.clip.z + 1 - 0.003; p[14] = this.clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const old = r.getRenderTarget();
    const shadows = r.shadowMap.autoUpdate;
    const tone = r.toneMapping;
    const alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    const back = scene.background;
    const after = scene.onAfterRender;
    // Sky is left out: the water already mirrors it. Clear means "no object".
    scene.background = null;
    scene.onAfterRender = () => {};
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, c);
    r.setRenderTarget(old);
    r.setClearColor(this.clear, alpha);
    r.toneMapping = tone;
    r.shadowMap.autoUpdate = shadows;
    scene.background = back;
    scene.onAfterRender = after;
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  dispose(): void { this.target.dispose(); }
}
