import * as THREE from 'three';

/**
 * What a driver sees of their own helmet: the edge of the eyeport, far too near to be in
 * focus, the visor's slight tint, and a little of the light behind them on the inside of it.
 *
 * One rectangle over the whole picture, drawn last. It is on a layer of its own so that only
 * the driver's camera has it, and the mirrors, which look at the same scene, do not.
 */
const LAYER = 5;

const VERTEX = /* glsl */`
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = /* glsl */`
uniform vec3 uLight;
uniform float uSide;
uniform float uGlass;
varying vec2 vAt;
void main() {
  float x = vAt.x, y = vAt.y, ax = abs(x);
  // How far outside the port: brow above, chin bar below, both dropping away to the sides.
  float brow = y - (0.985 - 0.10 * ax * ax * ax * ax);
  float chin = -y - (1.02 - 0.17 * ax * ax * ax);
  float side = ax - (1.045 - 0.05 * y * y);
  // With no tint there is no blur behind it either, and the same edge looks wider.
  float d = max(max(brow, chin), side) - 0.045 * (1.0 - uGlass);
  // The brow is nearer the eye than the chin bar, so it is softer.
  float edge = smoothstep(-0.085, 0.06, d);
  float dark = edge * 0.985;
  // A grey tint, a little stronger towards the top, where a visor is.
  float tint = uGlass * (0.045 + 0.05 * smoothstep(0.1, 1.0, y));
  float a = dark + (1.0 - dark) * tint;
  // The light from behind, on the curve of the glass: a wide faint band low down, on the sunny side.
  float curve = y + 0.60 - 0.16 * x * x;
  float band = exp(-curve * curve * 55.0) * (0.35 + 0.65 * smoothstep(-1.0, 1.0, x * uSide));
  // And a thin line where the glass meets its seal.
  float lip = exp(-pow((d + 0.095) * 30.0, 2.0));
  vec3 add = uLight * uGlass * (band * 0.010 + lip * 0.016) * (1.0 - dark);
  gl_FragColor = vec4(add, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class HelmetView {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(glass: boolean) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: { uLight: { value: new THREE.Color(1, 1, 1) }, uSide: { value: 0 }, uGlass: { value: glass ? 1 : 0 } },
      transparent: true, depthTest: false, depthWrite: false,
      // What is there, dimmed, with the reflection added on top.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.name = 'visor';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10000;
    this.mesh.layers.set(LAYER);
    this.mesh.visible = false;
  }

  /** `sun` points at the sun; `strength` is how bright the day is, 0..1. */
  update(on: boolean, camera: THREE.Camera, sun: THREE.Vector3, strength: number): void {
    this.mesh.visible = on;
    if (!on) return;
    camera.layers.enable(LAYER);
    const e = camera.matrixWorld.elements;
    // Which side the sun is on, and whether it is behind.
    const right = sun.x * e[0] + sun.y * e[1] + sun.z * e[2], behind = sun.x * e[8] + sun.y * e[9] + sun.z * e[10];
    this.material.uniforms.uSide.value = THREE.MathUtils.clamp(right * 2, -1, 1);
    const lit = strength * (0.35 + 0.65 * THREE.MathUtils.clamp(behind + 0.4, 0, 1));
    (this.material.uniforms.uLight.value as THREE.Color).setRGB(lit, lit * 0.98, lit * 0.94);
  }

  dispose(): void { this.mesh.geometry.dispose(); this.material.dispose(); }
}
