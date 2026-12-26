import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RIPPLE, RIPPLE_TEX } from './Ripples';

/**
 * Everything that needs the finished frame and its depth: volumetric smoke,
 * wet-road reflections and light shafts, each at reduced resolution, plus the
 * numbers the grade pass needs for heat haze and per-object motion blur.
 */

/** Cars given their own motion blur, nearest first. */
export const BLUR_CARS = 6;
export const HEAT_PLUMES = 4;

export interface FxFrame {
  camera: THREE.PerspectiveCamera;
  /** Toward the sun, world space. */
  sun: THREE.Vector3;
  sunColor: THREE.Color;
  /** 0 with no visible sun: night, or a rain deck. */
  shafts: number;
  wetness: number;
  /** Whether wet-road reflections are worth their cost on this machine. */
  reflections: boolean;
}

export const FX_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Depth helpers. Needs tDepth, uNear, uFar and uTan = (tan(fovx/2), tan(fovy/2)). */
export const FX_DEPTH = /* glsl */`
  float fxDepth(vec2 uv) {
    float d = min(texture2D(tDepth, uv).x, 0.9999999);
    return (uNear * uFar) / (uFar - d * (uFar - uNear));
  }
  vec3 fxView(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
`;

/** A tiling block of cloud, for smoke to be made of. */
function makeNoise3D(n = 32): THREE.Data3DTexture {
  const lattice = (cells: number, seed: number): ((x: number, y: number, z: number) => number) => {
    const v = new Float32Array(cells ** 3);
    let s = seed;
    for (let i = 0; i < v.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[i] = s / 4294967296; }
    const at = (x: number, y: number, z: number): number =>
      v[((z % cells) * cells + (y % cells)) * cells + (x % cells)];
    const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
    return (x, y, z) => {
      const X = x * cells, Y = y * cells, Z = z * cells;
      const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
      const f = (t: number): number => t * t * (3 - 2 * t);
      const u = f(X - xi), w = f(Y - yi), q = f(Z - zi);
      const plane = (k: number): number => mix(
        mix(at(xi, yi, k), at(xi + 1, yi, k), u), mix(at(xi, yi + 1, k), at(xi + 1, yi + 1, k), u), w);
      return mix(plane(zi), plane(zi + 1), q);
    };
  };
  const octaves = [lattice(4, 11), lattice(8, 29), lattice(16, 47)];
  const data = new Uint8Array(n ** 3);
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const p = [x / n, y / n, z / n] as const;
    data[i] = 255 * (octaves[0](...p) * 0.55 + octaves[1](...p) * 0.3 + octaves[2](...p) * 0.15);
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RedFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/**
 * Smoke, dust and spray as volumes. Each puff is a ball of cloud the ray is
 * walked through, stopped by whatever solid thing is inside it and lit from the
 * sun's side, so it has a bright edge, a dark belly and no hard line where it
 * meets the road. Takes the vertex stage of the flat version (`ParticleSystem`).
 */
export const SMOKE_FRAG = /* glsl */`
  precision highp float;
  precision highp sampler3D;
  uniform sampler2D tDepth;
  uniform sampler3D uNoise;
  uniform float uNear;
  uniform float uFar;
  uniform vec2 uTan;
  uniform vec2 uRes;
  uniform vec3 uSunView;
  uniform vec3 uSunColor;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vAge;
  varying vec3 vCentre;
  varying float vRadius;
  ${FX_DEPTH}

  float puff(vec3 q) {
    float shape = 1.0 - dot(q, q);
    if (shape <= 0.0) return 0.0;
    vec3 p = q * 0.42 + vec3(vSeed * 7.0, vSeed * 3.0 - vAge * 0.35, vSeed * 5.0);
    float n = texture(uNoise, p).r * 0.65 + texture(uNoise, p * 2.7 + 0.3).r * 0.35;
    n = smoothstep(0.28, 0.72, n);
    return clamp(shape * 1.35 - (1.0 - n) * (1.0 + vAge * 0.35), 0.0, 1.0);
  }

  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 uv = gl_FragCoord.xy / uRes;
    vec3 ray = normalize(fxView(uv, 1.0));
    float b = dot(ray, vCentre);
    float disc = b * b - dot(vCentre, vCentre) + vRadius * vRadius;
    if (disc <= 0.0) discard;
    float h = sqrt(disc);
    float t0 = max(b - h, 0.05);
    float t1 = min(b + h, fxDepth(uv) / max(-ray.z, 0.05));
    if (t1 <= t0) discard;

    const int STEPS = 6;
    float dt = (t1 - t0) / float(STEPS);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + vSeed);
    float through = 1.0;
    vec3 light = vec3(0.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 q = (ray * (t0 + (float(i) + jitter) * dt) - vCentre) / vRadius;
      float d = puff(q);
      if (d <= 0.0) continue;
      float a = 1.0 - exp(-d * vAlpha * 7.0 * dt / vRadius);
      float shade = exp(-(puff(q + uSunView * 0.35) * 1.6 + puff(q + uSunView * 0.75)) * 1.1);
      light += through * a * (0.62 + uSunColor * shade);
      through *= 1.0 - a;
    }
    float alpha = 1.0 - through;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(vColor * light, alpha);
  }
`;

const REFLECT_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform sampler2D uRippleTex;
  uniform vec4 uRipple;
  uniform float uNear;
  uniform float uFar;
  uniform vec2 uTan;
  uniform mat4 uView;
  uniform mat4 uWorld;
  varying vec2 vUv;
  ${FX_DEPTH}

  void main() {
    gl_FragColor = vec4(0.0);
    // The road marks how much water is on it in the frame's alpha.
    float water = clamp((1.0 - texture2D(tDiffuse, vUv).a) * 2.0, 0.0, 1.0);
    if (water < 0.02) return;
    float z = fxDepth(vUv);
    vec3 P = fxView(vUv, z);
    vec3 world = (uWorld * vec4(P, 1.0)).xyz;

    vec3 n = vec3(0.0, 1.0, 0.0);
    float near = 1.0 - smoothstep(8.0, 30.0, z);
    if (uRipple.x > 0.01 && near > 0.0) {
      vec2 ru = world.xz * uRipple.y;
      float hx = texture2D(uRippleTex, ru + vec2(uRipple.z, 0.0)).x - texture2D(uRippleTex, ru - vec2(uRipple.z, 0.0)).x;
      float hz = texture2D(uRippleTex, ru + vec2(0.0, uRipple.z)).x - texture2D(uRippleTex, ru - vec2(0.0, uRipple.z)).x;
      n = normalize(vec3(-hx * 0.35 * near, 1.0, -hz * 0.35 * near));
    }
    vec3 N = normalize((uView * vec4(n, 0.0)).xyz);
    vec3 I = normalize(P);
    vec3 R = reflect(I, N);
    float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(-I, N), 0.0, 1.0), 4.0);

    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = 0.15 + z * 0.01;
    float grow = 0.12 + z * 0.012;
    float last = 0.0;
    vec2 hit = vec2(-1.0);
    for (int i = 0; i < 28; i++) {
      vec3 Q = P + R * (t + grow * jitter);
      if (Q.z > -uNear) break;
      vec2 q = (Q.xy / (-Q.z * uTan)) * 0.5 + 0.5;
      if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break;
      float behind = -Q.z - fxDepth(q);
      if (behind > 0.0 && behind < grow * 2.0 + 0.6) {
        float lo = last, hi = t + grow * jitter;
        for (int k = 0; k < 5; k++) {
          float mid = (lo + hi) * 0.5;
          vec3 M = P + R * mid;
          vec2 m = (M.xy / (-M.z * uTan)) * 0.5 + 0.5;
          if (-M.z > fxDepth(m)) { hi = mid; q = m; } else lo = mid;
        }
        // Landed on a surface, not in the gap behind one.
        if (abs(fxDepth(q) + (P + R * hi).z) < 0.4 + hi * 0.02) hit = q;
        last = hi;
        break;
      }
      last = t + grow * jitter;
      t += grow;
      grow *= 1.17;
    }
    if (hit.x < 0.0) return;
    vec4 s = texture2D(tDiffuse, hit);
    if (s.a < 0.98) return;                    // the road does not reflect the road
    vec2 e = smoothstep(vec2(0.0), vec2(0.08), hit) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - hit);
    gl_FragColor = vec4(min(s.rgb, vec3(12.0)), clamp(fres * 1.25, 0.0, 0.95) * water * e.x * e.y
      // Far things are a few steps wide and come back as confetti.
      * (1.0 - smoothstep(18.0, 45.0, last)) * (1.0 - smoothstep(22.0, 50.0, z)));
  }
`;

const SHAFT_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tDepth;
  uniform vec2 uSunUv;
  uniform float uAspect;
  uniform float uPower;
  varying vec2 vUv;
  void main() {
    // Walk from the pixel to the sun, counting how much open sky is on the way.
    vec2 d = (uSunUv - vUv) / 40.0;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 p = vUv + d * jitter;
    float sum = 0.0;
    float w = 1.0;
    for (int i = 0; i < 40; i++) {
      vec2 c = clamp(p, vec2(0.001), vec2(0.999));
      vec2 off = (p - uSunUv) * vec2(uAspect, 1.0);
      sum += step(0.99999, texture2D(tDepth, c).x) * exp(-dot(off, off) * 7.0) * w;
      w *= 0.975;
      p += d;
    }
    vec2 r = (vUv - uSunUv) * vec2(uAspect, 1.0);
    gl_FragColor = vec4(vec3(sum / 26.0 * uPower * exp(-length(r) * 1.5)), 1.0);
  }
`;

const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: FX_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export class SceneFxPass extends Pass {
  /** Puffs live here instead of in the main scene while this pass exists. */
  readonly smokeScene = new THREE.Scene();
  readonly smokeUniforms = {
    tDepth: { value: null as THREE.Texture | null },
    uNoise: { value: makeNoise3D() },
    uNear: { value: 0.1 }, uFar: { value: 1000 },
    uTan: { value: new THREE.Vector2(1, 1) },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSunView: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
  };

  private readonly rt = { type: THREE.HalfFloatType, depthBuffer: false } as const;
  readonly smoke = new THREE.WebGLRenderTarget(1, 1, this.rt);
  readonly mirror = new THREE.WebGLRenderTarget(1, 1, this.rt);
  readonly shafts = new THREE.WebGLRenderTarget(1, 1, this.rt);
  /** What was actually drawn this frame, for the grade to read or skip. */
  mirrorOn = false;
  shaftsOn = false;

  private readonly quad = new FullScreenQuad();
  private readonly mirrorMat = shader(REFLECT_FRAG, {
    tDiffuse: { value: null }, tDepth: { value: null },
    uRippleTex: RIPPLE_TEX, uRipple: RIPPLE,
    uNear: this.smokeUniforms.uNear, uFar: this.smokeUniforms.uFar, uTan: this.smokeUniforms.uTan,
    uView: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() },
  });
  private readonly shaftMat = shader(SHAFT_FRAG, {
    tDepth: { value: null }, uSunUv: { value: new THREE.Vector2() },
    uAspect: { value: 1 }, uPower: { value: 0 },
  });
  private frame: FxFrame | null = null;
  private readonly v = new THREE.Vector3();

  constructor(width: number, height: number, depth: THREE.Texture) {
    super();
    this.needsSwap = false;
    this.smokeUniforms.tDepth.value = depth;
    this.mirrorMat.uniforms.tDepth.value = depth;
    this.shaftMat.uniforms.tDepth.value = depth;
    this.setSize(width, height);
  }

  override setSize(w: number, h: number): void {
    const d = (t: THREE.WebGLRenderTarget, k: number): void =>
      t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    d(this.smoke, 2); d(this.mirror, 2); d(this.shafts, 4);
    this.smokeUniforms.uRes.value.set(this.smoke.width, this.smoke.height);
  }

  setFrame(f: FxFrame): void {
    this.frame = f;
    const cam = f.camera;
    const u = this.smokeUniforms;
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    u.uTan.value.set(ty * cam.aspect, ty);
    u.uSunView.value.copy(f.sun).transformDirection(cam.matrixWorldInverse);
    u.uSunColor.value.copy(f.sunColor);

    (this.mirrorMat.uniforms.uView.value as THREE.Matrix4).copy(cam.matrixWorldInverse);
    (this.mirrorMat.uniforms.uWorld.value as THREE.Matrix4).copy(cam.matrixWorld);
    this.mirrorOn = f.reflections && f.wetness > 0.04;

    const facing = -u.uSunView.value.z;
    this.v.copy(f.sun).multiplyScalar(1000).add(cam.position).project(cam);
    const off = Math.max(Math.abs(this.v.x), Math.abs(this.v.y));
    const power = f.shafts * THREE.MathUtils.smoothstep(facing, 0.05, 0.45)
      * (1 - THREE.MathUtils.smoothstep(off, 1.2, 2.4));
    this.shaftsOn = power > 0.01;
    this.shaftMat.uniforms.uPower.value = power;
    this.shaftMat.uniforms.uAspect.value = cam.aspect;
    (this.shaftMat.uniforms.uSunUv.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
  }

  override render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    if (!this.frame) return;
    const old = r.getRenderTarget();
    const autoClear = r.autoClear;
    const colour = r.getClearColor(new THREE.Color());
    const alpha = r.getClearAlpha();
    r.autoClear = false;
    r.setClearColor(0x000000, 0);

    r.setRenderTarget(this.smoke);
    r.clear(true, false, false);
    r.render(this.smokeScene, this.frame.camera);

    if (this.mirrorOn) {
      this.mirrorMat.uniforms.tDiffuse.value = read.texture;
      this.quad.material = this.mirrorMat;
      r.setRenderTarget(this.mirror);
      this.quad.render(r);
    }
    if (this.shaftsOn) {
      this.quad.material = this.shaftMat;
      r.setRenderTarget(this.shafts);
      this.quad.render(r);
    }
    r.setClearColor(colour, alpha);
    r.autoClear = autoClear;
    r.setRenderTarget(old);
  }

  override dispose(): void {
    this.smoke.dispose(); this.mirror.dispose(); this.shafts.dispose();
    this.mirrorMat.dispose(); this.shaftMat.dispose(); this.quad.dispose();
    this.smokeUniforms.uNoise.value.dispose();
  }
}
