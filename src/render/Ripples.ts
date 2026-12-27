import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Rain on standing water, simulated rather than painted.
 *
 * A square of water a few metres across, its height field stepped by the wave
 * equation on the graphics card: drops land, rings spread, cross and die out.
 * It tiles, so one patch covers the circuit. The road shader reads the slope.
 */

const N = 256;
/** Metres covered by one tile. */
export const RIPPLE_TILE_M = 1.5;
const STEP_S = 1 / 60;
const DROPS = 8;

/** Shared with every road material: `value` is the live height field. */
export const RIPPLE_TEX: { value: THREE.Texture | null } = { value: null };
/** x: strength, y: 1 / tile size, z: one texel in tile units. */
export const RIPPLE = { value: new THREE.Vector4(0, 1 / RIPPLE_TILE_M, 1 / N, 0) };

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Ripples {
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private readonly quad: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;
  private owed = 0;
  private started = false;

  constructor() {
    const make = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(N, N, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    this.a = make();
    this.b = make();
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tPrev: { value: null },
        uTexel: { value: 1 / N },
        uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform sampler2D tPrev;
        uniform float uTexel;
        uniform vec4 uDrops[${DROPS}];
        varying vec2 vUv;
        void main() {
          vec2 h = texture2D(tPrev, vUv).xy;       // x: height now, y: height last step
          float n = texture2D(tPrev, vUv + vec2(uTexel, 0.0)).x
                  + texture2D(tPrev, vUv - vec2(uTexel, 0.0)).x
                  + texture2D(tPrev, vUv + vec2(0.0, uTexel)).x
                  + texture2D(tPrev, vUv - vec2(0.0, uTexel)).x;
          float next = h.x + (h.x - h.y) * 0.985 + 0.24 * (n - 4.0 * h.x);
          next *= 0.975;
          for (int i = 0; i < ${DROPS}; i++) {
            vec2 d = fract(vUv - uDrops[i].xy + 0.5) - 0.5;
            float r = length(d) / uDrops[i].z;
            next -= uDrops[i].w * exp(-r * r);
          }
          gl_FragColor = vec4(clamp(next, -1.0, 1.0), h.x, 0.0, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
    RIPPLE_TEX.value = this.a.texture;
  }

  /** `rain` 0..1. Costs nothing on a dry day. */
  update(renderer: THREE.WebGLRenderer, dt: number, rain: number): void {
    RIPPLE.value.x = rain;
    if (rain < 0.01 && !this.started) return;
    const old = renderer.getRenderTarget();
    if (!this.started) {
      this.started = true;
      const c = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      for (const t of [this.a, this.b]) { renderer.setRenderTarget(t); renderer.clear(); }
      renderer.setClearColor(c, alpha);
    }
    this.owed = Math.min(this.owed + dt, STEP_S * 4);
    while (this.owed >= STEP_S) {
      this.owed -= STEP_S;
      for (const d of this.mat.uniforms.uDrops.value as THREE.Vector4[]) {
        const lands = Math.random() < rain * 0.55;
        d.set(Math.random(), Math.random(), 0.006 + Math.random() * 0.007,
          lands ? 0.16 + Math.random() * 0.22 : 0);
      }
      this.mat.uniforms.tPrev.value = this.a.texture;
      renderer.setRenderTarget(this.b);
      this.quad.render(renderer);
      [this.a, this.b] = [this.b, this.a];
    }
    RIPPLE_TEX.value = this.a.texture;
    renderer.setRenderTarget(old);
  }

  dispose(): void {
    this.a.dispose();
    this.b.dispose();
    this.mat.dispose();
    this.quad.dispose();
    RIPPLE.value.x = 0;
  }
}
