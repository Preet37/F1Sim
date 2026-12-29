import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RIPPLE, RIPPLE_TEX } from './Ripples';
import type { PlanarReflection } from './PlanarReflection';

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
  /** The mirrored view of the road's own plane, when one was drawn. */
  planar: PlanarReflection | null;
  /** The sun's cascades, for its light to be seen in the air. Null without shadows. */
  cascades: readonly THREE.DirectionalLight[] | null;
  /** Floodlight decks and their aim, six numbers each. Empty by day. */
  beams: readonly number[];
  /** How much there is in the air to catch light, per metre. */
  mist: number;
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
  uniform sampler2D tPlanar;
  uniform mat4 uPlanarMat;
  uniform vec4 uPlane;
  uniform float uPlanar;
  varying vec2 vUv;
  ${FX_DEPTH}

  /** The mirrored view, smeared up and down the way rough water smears it. */
  vec4 planar(vec3 onPlane, vec3 n, float jitter) {
    vec4 c = uPlanarMat * vec4(onPlane, 1.0);
    vec2 uv = c.xy / c.w + n.xz * 0.25;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      vec4 s = texture2D(tPlanar, uv + vec2(0.0, (float(i) + jitter - 2.0) * 0.004));
      sum += vec4(min(s.rgb, vec3(12.0)), 1.0) * s.a;
    }
    return sum * 0.25;
  }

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

    float off = dot(uPlane.xyz, world) + uPlane.w;
    float flatness = uPlanar * (1.0 - smoothstep(0.06, 0.3, abs(off))) * (1.0 - smoothstep(60.0, 130.0, z));
    vec4 flatHit = vec4(0.0);
    if (flatness > 0.0) {
      flatHit = planar(world - uPlane.xyz * off, n, jitter);
      if (flatHit.a > 0.0) flatHit.rgb /= flatHit.a;
      flatHit.a *= clamp(fres * 1.25, 0.0, 0.95) * water;
      if (flatness > 0.99) { gl_FragColor = flatHit; return; }
      gl_FragColor = vec4(flatHit.rgb, flatHit.a * flatness);
    }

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
    float a = clamp(fres * 1.25, 0.0, 0.95) * water * e.x * e.y
      // Far things are a few steps wide and come back as confetti.
      * (1.0 - smoothstep(18.0, 45.0, last)) * (1.0 - smoothstep(22.0, 50.0, z));
    float both = mix(a, flatHit.a, flatness);
    gl_FragColor = vec4(mix(min(s.rgb, vec3(12.0)) * a, flatHit.rgb * flatHit.a, flatness) / max(both, 1e-4), both);
  }
`;

/** Floodlights drawn as beams, nearest first. */
const BEAMS = 6;

/**
 * Stands in for the sun's shadow maps when there are none, which is every night
 * race with the shadows off. With nothing bound the card refuses the whole draw,
 * and the floodlight beams it also carries never appeared.
 */
function noShadowMap(): THREE.DepthTexture {
  const t = new THREE.DepthTexture(1, 1);
  t.compareFunction = THREE.LessEqualCompare;
  t.needsUpdate = true;
  return t;
}

/**
 * Light seen in the air. Three parts: the sun's own light walked through its
 * shadow maps, so a tree or a stand leaves a dark lane in the haze; floodlight
 * beams at night; and the glow streaming past whatever is in front of the sun.
 */
const SHAFT_FRAG = /* glsl */`
  precision highp float;
  precision highp sampler2DShadow;
  uniform sampler2D tDepth;
  uniform float uNear;
  uniform float uFar;
  uniform vec2 uTan;
  uniform mat4 uWorld;
  uniform vec3 uSun;
  uniform vec3 uSunColor;
  uniform float uMist;
  uniform float uSunAir;
  uniform sampler2DShadow uMap1;
  uniform sampler2DShadow uMap2;
  uniform mat4 uMat1;
  uniform mat4 uMat2;
  uniform vec4 uBeam[${BEAMS}];
  uniform vec3 uAim[${BEAMS}];
  uniform int uBeams;
  uniform vec2 uSunUv;
  uniform float uAspect;
  uniform float uPower;
  varying vec2 vUv;
  ${FX_DEPTH}

  float sunAt(vec3 p) {
    vec3 c = (uMat1 * vec4(p, 1.0)).xyz;
    if (max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.49) return texture(uMap1, c);
    c = (uMat2 * vec4(p, 1.0)).xyz;
    if (max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.49) return texture(uMap2, c);
    return 1.0;
  }

  vec3 air(float jitter) {
    vec3 eye = uWorld[3].xyz;
    vec3 ray = mat3(uWorld) * fxView(vUv, 1.0);
    float stretch = length(ray);
    ray /= stretch;
    float end = fxDepth(vUv) * stretch;
    vec3 sum = vec3(0.0);

    if (uSunAir > 0.0) {
      float far = min(end, 150.0);
      float lit = 0.0;
      const int STEPS = 14;
      for (int i = 0; i < STEPS; i++) {
        // Closer together near the eye, where a lane is widest on the screen.
        float a = (float(i) + jitter) / float(STEPS);
        float t = far * a * a;
        lit += sunAt(eye + ray * t) * 2.0 * a * exp(-t * uMist);
      }
      float c = dot(ray, uSun);
      float phase = 0.0597 / pow(1.25 - c, 1.5);
      sum += uSunColor * lit / float(STEPS) * far * uMist * phase * uSunAir;
    }

    for (int b = 0; b < ${BEAMS}; b++) {
      if (b >= uBeams) break;
      vec3 lamp = uBeam[b].xyz;
      vec3 aim = uAim[b];
      // Only the part of the ray near the beam is worth walking.
      vec3 mid = lamp + aim * 20.0 - eye;
      float along = dot(mid, ray);
      float disc = along * along - dot(mid, mid) + 26.0 * 26.0;
      if (disc <= 0.0) continue;
      float t0 = max(along - sqrt(disc), 0.0);
      float t1 = min(along + sqrt(disc), end);
      // And of that only what is inside the cone. Walked across the whole sphere the
      // few steps mostly missed it, and a beam came out as a pattern of dots.
      vec3 o = eye - lamp;
      float da = dot(ray, aim), oa = dot(o, aim);
      const float EDGE = 0.84 * 0.84;
      float qa = da * da - EDGE, qb = oa * da - EDGE * dot(o, ray), qc = oa * oa - EDGE * dot(o, o);
      float root = qb * qb - qa * qc;
      if (qa < 0.0) {
        if (root <= 0.0) continue;
        root = sqrt(root);
        float in_ = (-qb + root) / qa, out_ = (-qb - root) / qa;
        if (oa + da * 0.5 * (in_ + out_) < 0.0) continue;
        t0 = max(t0, in_);
        t1 = min(t1, out_);
      } else if (da > 0.0) t0 = max(t0, (-qb + sqrt(max(root, 0.0))) / qa);
      else t1 = min(t1, (-qb - sqrt(max(root, 0.0))) / qa);
      if (t1 <= t0) continue;
      float dt = (t1 - t0) / 7.0;
      float glow = 0.0;
      for (int i = 0; i < 7; i++) {
        vec3 v = eye + ray * (t0 + (float(i) + jitter) * dt) - lamp;
        float d = length(v) + 0.01;
        glow += smoothstep(0.84, 0.97, dot(v, aim) / d) / (1.0 + d * d * 0.012) * (1.0 - smoothstep(30.0, 44.0, d));
      }
      sum += vec3(1.0, 0.96, 0.85) * glow * dt * uMist * uBeam[b].w * 5.5;
    }
    return sum;
  }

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
    gl_FragColor = vec4(uSunColor * sum / 26.0 * uPower * exp(-length(r) * 1.5) + air(jitter), 1.0);
  }
`;

const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: FX_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });


/** Where things touch, or nearly. Half the size, and averaged by whoever reads it. */
const CONTACT_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform float uNear, uFar;
  uniform vec2 uTan;
  /** The full picture, in pixels. */
  uniform vec2 uFull;
  ${FX_DEPTH}

  /**
   * Screen-space ambient occlusion from depth alone.
   *
   * The naive version of this — "count how many neighbours are nearer than I
   * am" — does not work, and it is worth saying why, because it is the
   * version everybody writes first and it is what the first attempt here did.
   * A flat panel seen at a grazing angle has an enormous depth gradient
   * across it: at 30 degrees, neighbours half a metre away in screen space
   * are a quarter of a metre nearer the camera. The naive test calls that
   * occlusion, so every flank of the car acquires a grey wash that swims
   * about as the camera moves, and the actual creases are lost inside it.
   *
   * The fix is to measure depth against the LOCAL SURFACE PLANE rather than
   * against the centre depth. Two derivatives give the plane's slope in
   * screen space for free — no normal buffer, no second geometry pass — and
   * the test becomes "is this neighbour in front of the plane I am lying on?"
   * A flat panel then reports exactly zero occlusion at any angle, and only
   * genuine geometry sticking out above the surface darkens anything.
   *
   * The far rejection is the other essential term: a neighbour several metres
   * nearer is a different object, not a crease, and counting it draws a dark
   * halo around every car against the sky.
   */
  float contact(vec2 uv, vec2 at, float centre) {
    // The plane fit is done in INVERSE depth, and that is not a detail.
    //
    // For a planar surface under a perspective projection, 1/z is an exactly
    // linear function of screen position; z itself is not. Fitting a plane to
    // z and extrapolating it a few hundred pixels — which is what a
    // half-metre radius amounts to in the near field — therefore misses by a
    // margin that grows with the offset, and the miss is read as occlusion.
    // Since the screen radius shrinks with distance, that error shrinks too,
    // so the road picked up a wash of false occlusion nearby which faded out
    // further away: a perfectly straight horizontal band across the middle of
    // every chase and onboard shot. In 1/z the fit is exact at any angle and
    // any distance, and a flat road reports zero.
    float invC = 1.0 / centre;
    // To the pixel of the full picture, which is what the depth was drawn at.
    float didx = dFdx(invC) / dFdx(at.x);
    float didy = dFdy(invC) / dFdy(at.y);
    // Derivatives explode across a silhouette. Clamp to a slope no real
    // surface plausibly has, so a pixel on the edge of the car predicts a
    // sane plane instead of a wall.
    //
    // The limit is a CONSTANT in inverse-depth space, and that matters. For a
    // plane, d(1/z) per pixel is the same number everywhere on it — that is
    // the property this whole approach rests on — so a limit that scales with
    // 1/z inevitably drops below the road's own constant gradient at some
    // depth, starts clamping, and produces false occlusion from there to the
    // horizon. The boundary lands at one particular depth, which draws a
    // perfectly straight horizontal line across the image: the same seam the
    // linear-depth fit produced, moved rather than removed. A fixed limit has
    // no such crossover, and it still rejects silhouettes easily, because a
    // silhouette jumps 1/z by two orders of magnitude more than this in a
    // single pixel.
    const float LIM = 0.02;
    didx = clamp(didx, -LIM, LIM);
    didy = clamp(didy, -LIM, LIM);

    // Twelve taps on a spiral, turned a quarter from each pixel to the next in a block of
    // four. The four are averaged when this is read, so it is forty-eight, and what is left
    // is smooth. Read one by one, which it used to be, it was a grid of dots on everything.
    const int TAPS = 12;
    vec2 pix = floor(gl_FragCoord.xy);
    float ord = mod(pix.x, 2.0) + 2.0 * mod(pix.y, 2.0);
    float rot = ord * 1.5707963;
    float ca = cos(rot), sa = sin(rot);

    // World radius to screen radius. Beyond this depth the footprint is
    // sub-pixel and the taps just read the centre back, so it is faded out.
    float rUv = 0.5 * 0.5 / uTan.y / max(centre, 0.35);
    float occ = 0.0;

    for (int i = 0; i < TAPS; i++) {
      float fi = float(i);
      float a = fi * 2.399963;                 // golden angle
      float r = sqrt((fi + 0.5) / float(TAPS)); // uniform disc coverage
      vec2 o = vec2(cos(a), sin(a)) * r;
      o = vec2(o.x * ca - o.y * sa, o.x * sa + o.y * ca) * rUv;
      o.x *= uTan.y / uTan.x;

      // Where the local plane says this neighbour should be.
      // Whole pixels: the depth read is one pixel's, and on ground seen edge-on
      // half a row is a metre, which drew dotted rows across every flat surface.
      vec2 dp = floor(o * uFull + 0.5);
      float predictedInv = invC + didx * dp.x + didy * dp.y;
      float predicted = 1.0 / max(predictedInv, 1e-4);

      float d = fxDepth(uv + dp / uFull);
      float diff = predicted - d;
      // Ramp in from 30mm, so shading noise and depth precision do not
      // register, and out again past 0.9m, beyond which it is another object.
      //
      // 30mm rather than 15mm, and this is a measured change. Twelve taps is
      // a coarse estimator: the per-pixel variance in the result is large, and
      // the 2x2 rotation below turns that variance into a fixed fine pattern
      // rather than removing it. On a surface that should report exactly zero
      // — a flat road — the estimate still wanders, because the road is a
      // tessellated sweep and the plane fit is only exact WITHIN a triangle,
      // not across an edge. With the ramp opening at 15mm those sub-centimetre
      // facet steps cleared it, and the asphalt picked up a fine crawling
      // texture worth about 0.7 of a display level. Nothing that is genuinely
      // a crevice is under 30mm deep.
      occ += smoothstep(0.030, 0.15, diff) * (1.0 - smoothstep(0.35, 0.9, diff));
    }

    occ /= float(TAPS);
    // Fade the whole effect out with distance: at 65m a half-metre radius is
    // a couple of pixels and all it contributes is noise. It used to run to
    // 90m, which is well past the range at which the footprint stops
    // resolving, so the last forty metres of every straight was paying for
    // noise and getting no occlusion.
    occ *= 1.0 - smoothstep(30.0, 65.0, centre);
    return clamp(occ, 0.0, 1.0);
  }


  void main() {
    // The middle of this pixel is a corner between four of the full picture. Take one.
    vec2 at = floor(vUv * uFull + 0.25) + 0.5;
    vec2 uv = at / uFull;
    float z = fxDepth(uv);
    gl_FragColor = vec4(z > 65.0 ? 0.0 : contact(uv, at, z), 0.0, 0.0, 1.0);
  }
`;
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
  readonly contact = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  /** What was actually drawn this frame, for the grade to read or skip. */
  mirrorOn = false;
  shaftsOn = false;

  private readonly quad = new FullScreenQuad();
  private readonly mirrorMat = shader(REFLECT_FRAG, {
    tDiffuse: { value: null }, tDepth: { value: null },
    uRippleTex: RIPPLE_TEX, uRipple: RIPPLE,
    uNear: this.smokeUniforms.uNear, uFar: this.smokeUniforms.uFar, uTan: this.smokeUniforms.uTan,
    uView: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() },
    tPlanar: { value: null }, uPlanarMat: { value: new THREE.Matrix4() },
    uPlane: { value: new THREE.Vector4(0, 1, 0, 0) }, uPlanar: { value: 0 },
  });
  private readonly shaftMat = shader(SHAFT_FRAG, {
    tDepth: { value: null }, uSunUv: { value: new THREE.Vector2() },
    uAspect: { value: 1 }, uPower: { value: 0 },
    uNear: this.smokeUniforms.uNear, uFar: this.smokeUniforms.uFar, uTan: this.smokeUniforms.uTan,
    uWorld: this.mirrorMat.uniforms.uWorld, uSunColor: this.smokeUniforms.uSunColor,
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uMist: { value: 0 }, uSunAir: { value: 0 },
    uMap1: { value: noShadowMap() }, uMap2: { value: noShadowMap() },
    uMat1: { value: new THREE.Matrix4() }, uMat2: { value: new THREE.Matrix4() },
    uBeam: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) },
    uAim: { value: Array.from({ length: BEAMS }, () => new THREE.Vector3()) },
    uBeams: { value: 0 },
  });
  private readonly contactMat = shader(CONTACT_FRAG, {
    tDepth: { value: null }, uFull: { value: new THREE.Vector2(1, 1) },
    uNear: this.smokeUniforms.uNear, uFar: this.smokeUniforms.uFar, uTan: this.smokeUniforms.uTan,
  });
  private frame: FxFrame | null = null;
  private readonly v = new THREE.Vector3();

  constructor(width: number, height: number, depth: THREE.Texture) {
    super();
    this.needsSwap = false;
    this.smokeUniforms.tDepth.value = depth;
    this.mirrorMat.uniforms.tDepth.value = depth;
    this.shaftMat.uniforms.tDepth.value = depth;
    this.contactMat.uniforms.tDepth.value = depth;
    this.setSize(width, height);
  }

  override setSize(w: number, h: number): void {
    const d = (t: THREE.WebGLRenderTarget, k: number): void =>
      t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    d(this.smoke, 2); d(this.contact, 2); d(this.mirror, 2); d(this.shafts, 4);
    this.contactMat.uniforms.uFull.value.set(w, h);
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
    const m = this.mirrorMat.uniforms;
    const pl = f.planar?.valid ? f.planar : null;
    m.uPlanar.value = pl ? 1 : 0;
    if (pl) {
      m.tPlanar.value = pl.target.texture;
      m.uPlanarMat.value = pl.matrix;
      (m.uPlane.value as THREE.Vector4).set(pl.normal.x, pl.normal.y, pl.normal.z, -pl.normal.dot(pl.point));
    }

    const facing = -u.uSunView.value.z;
    this.v.copy(f.sun).multiplyScalar(1000).add(cam.position).project(cam);
    const off = Math.max(Math.abs(this.v.x), Math.abs(this.v.y));
    const power = f.shafts * THREE.MathUtils.smoothstep(facing, 0.05, 0.45)
      * (1 - THREE.MathUtils.smoothstep(off, 1.2, 2.4));
    const s = this.shaftMat.uniforms;
    const near = f.cascades?.[1].shadow, wide = f.cascades?.[2].shadow;
    const maps = near?.map?.depthTexture && wide?.map?.depthTexture;
    // Bound even when unused: a shadow sampler with no map is a rejected draw.
    if (maps) {
      s.uMap1.value = near!.map!.depthTexture;
      s.uMap2.value = wide!.map!.depthTexture;
      s.uMat1.value = near!.matrix;
      s.uMat2.value = wide!.matrix;
    }
    s.uSunAir.value = maps ? f.shafts * 5 : 0;
    s.uMist.value = f.mist;
    (s.uSun.value as THREE.Vector3).copy(f.sun).normalize();
    s.uBeams.value = this.pickBeams(f.beams, cam.position);
    this.shaftsOn = power > 0.01 || s.uSunAir.value > 0.01 || s.uBeams.value > 0;
    this.shaftMat.uniforms.uPower.value = power;
    this.shaftMat.uniforms.uAspect.value = cam.aspect;
    (this.shaftMat.uniforms.uSunUv.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
  }

  private readonly order: { i: number; d: number }[] = [];

  private pickBeams(beams: readonly number[], eye: THREE.Vector3): number {
    this.order.length = 0;
    for (let i = 0; i < beams.length; i += 6) {
      const d = Math.hypot(beams[i] - eye.x, beams[i + 2] - eye.z);
      if (d < 420) this.order.push({ i, d });
    }
    this.order.sort((a, b) => a.d - b.d);
    const n = Math.min(BEAMS, this.order.length);
    // The last one in is always faint, so none of them pops.
    const last = this.order.length > BEAMS ? this.order[BEAMS].d : 420;
    for (let k = 0; k < n; k++) {
      const { i, d } = this.order[k];
      (this.shaftMat.uniforms.uBeam.value as THREE.Vector4[])[k].set(
        beams[i], beams[i + 1], beams[i + 2], 1 - THREE.MathUtils.smoothstep(d, last * 0.7, last));
      (this.shaftMat.uniforms.uAim.value as THREE.Vector3[])[k].set(beams[i + 3], beams[i + 4], beams[i + 5]);
    }
    return n;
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

    this.quad.material = this.contactMat;
    r.setRenderTarget(this.contact);
    this.quad.render(r);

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
    this.smoke.dispose(); this.contact.dispose(); this.mirror.dispose(); this.shafts.dispose();
    this.mirrorMat.dispose(); this.shaftMat.dispose(); this.contactMat.dispose(); this.quad.dispose();
    this.smokeUniforms.uNoise.value.dispose();
  }
}
