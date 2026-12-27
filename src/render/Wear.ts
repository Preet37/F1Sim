import * as THREE from 'three';
import { fine, matte } from './Finish';
import { surfaceWet } from './SurfaceDetail';

/**
 * What weather and use do to things people build.
 *
 * Stands, pit buildings, gantries and walls are made of plain coloured boxes.
 * This puts on them what tells the eye how large they are: the joints between
 * panels, sheets that differ a little, rain streaks below every edge, dust at
 * the foot, ribs on a metal roof, single seats in a row. All of it is worked out
 * from where a point lies on the object, so it needs no unwrapping, and from
 * one small picture of noise drawn here, so it needs no download.
 */

const SIZE = 256;
let noise: THREE.DataTexture | null = null;

/** R clouds, G streaks that run down, B grain, A blots. All of it tiles. */
export function wearNoise(): THREE.DataTexture {
  if (noise) return noise;
  const lattice = (k: number): Float32Array => {
    const out = new Float32Array(SIZE * SIZE);
    let s = 7919 * (k + 1);
    for (let i = 0; i < out.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; out[i] = ((s >>> 8) & 0xffff) / 0xffff; }
    return out;
  };
  const rnd = [0, 1, 2, 3].map(lattice), ease = (t: number): number => t * t * (3 - 2 * t);
  /** Smooth noise with so many cells across the picture, each way. */
  const at = (k: number, x: number, y: number, nx: number, ny: number): number => {
    const u = (x / SIZE) * nx, v = (y / SIZE) * ny, i = Math.floor(u), j = Math.floor(v), f = ease(u - i), g = ease(v - j);
    const r = (a: number, b: number): number => rnd[k][(b % ny) * SIZE + (a % nx)];
    return (r(i, j) * (1 - f) + r(i + 1, j) * f) * (1 - g) + (r(i, j + 1) * (1 - f) + r(i + 1, j + 1) * f) * g;
  };
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cloud = at(0, x, y, 4, 4) * 0.5 + at(1, x, y, 9, 9) * 0.28 + at(2, x, y, 23, 23) * 0.22;
      const run = at(1, x, y, 64, 3) * 0.55 + at(2, x, y, 29, 2) * 0.45;
      const grain = at(3, x, y, 128, 128) * 0.6 + rnd[0][y * SIZE + x] * 0.4;
      const blot = at(3, x, y, 13, 13) * 0.6 + at(0, x, y, 37, 37) * 0.4;
      data.set([cloud, run, grain, blot].map((v) => Math.round(v * 255)), (y * SIZE + x) * 4);
    }
  }
  noise = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.anisotropy = 1;
  noise.needsUpdate = true;
  return noise;
}

/** A joint in the pattern, as wide as it is and never thinner than a pixel, gone when it is too fine to see. */
export const JOINT = /* glsl */ `
  float joint(float x, float every, float wide) {
    float w = fwidth(x), d = abs(fract(x / every + 0.5) - 0.5) * every;
    return (1.0 - smoothstep(wide, wide + w * 1.2, d)) * clamp(wide * 2.0 / max(w, 1e-4), 0.0, 1.0);
  }`;

/** Rain on something man-made: darker, and shiny where it lies flat. */
const SOAK = /* glsl */ `
  { float soak = clamp(uWet.x * 1.3, 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.28 * soak; gGloss = soak * (0.35 + 0.65 * smoothstep(0.5, 0.95, wearN.y)); }`;
const GLOSS = '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, gGloss);';

export interface WearOptions {
  /** What a flat top is: ribbed metal, or slabs. */
  top: 'ribs' | 'slabs';
  /** Panels on the sides, metres across and up. */
  panel?: readonly [number, number];
  /** The colour whose boxes are rows of seats. */
  seats?: number;
}

/** Adds all that to a material of vertex colours. Does nothing on the lowest detail. */
export function wear(mat: THREE.MeshStandardMaterial, quality: 'low' | 'high', o: WearOptions): THREE.MeshStandardMaterial {
  if (quality === 'low') return mat;
  const [pw, ph] = o.panel ?? [2.4, 1.2], seat = new THREE.Color(o.seats ?? 0), ribs = o.top === 'ribs';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWear = { value: wearNoise() };
    s.uniforms.uWet = surfaceWet;
    s.uniforms.uFine = fine;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWearP, vWearN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWearP = position; vWearN = normal;');
    s.fragmentShader = matte(s.fragmentShader, 'gGloss > 0.02 || (uFine > 0.5 && roughnessFactor < 0.6)')
      .replace('#include <common>', `#include <common>\nuniform sampler2D uWear; uniform vec4 uWet; uniform float uFine; varying vec3 vWearP, vWearN; float gGloss = 0.0, gRib = 0.0;${JOINT}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 wearN = normalize(vWearN);
        if (abs(wearN.y) > 0.7) {
          vec2 q = vWearP.xz; vec4 t = texture2D(uWear, q / 11.0), f = uFine > 0.5 ? texture2D(uWear, q.yx / 2.7) : vec4(0.5);
          diffuseColor.rgb *= mix(0.72, 1.0, t.r) * mix(0.93, 1.05, f.b);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.6, 0.56), smoothstep(0.52, 0.8, t.a) * 0.45);
          ${ribs ? `float fine = 1.0 - smoothstep(0.1, 0.3, fwidth(q.y));
          gRib = sin(q.y * 6.2832 / 0.6) * fine * step(0.0, wearN.y);
          diffuseColor.rgb *= 1.0 - 0.3 * joint(q.y, 0.6, 0.02) - 0.25 * joint(q.x, 6.0, 0.03);`
    : 'diffuseColor.rgb *= 1.0 - 0.3 * joint(q.y, 3.0, 0.012) - 0.3 * joint(q.x, 3.0, 0.012);'}
        } else {
          vec2 a = normalize(vec2(wearN.z, -wearN.x) + 1e-5), q = vec2(dot(vWearP.xz, a), vWearP.y);
          vec4 t = texture2D(uWear, q / vec2(9.0, 21.0)), f = uFine > 0.5 ? texture2D(uWear, q / 1.9) : vec4(0.5);
          ${o.seats === undefined ? '' : `if (distance(vColor.rgb, vec3(${seat.r.toFixed(4)}, ${seat.g.toFixed(4)}, ${seat.b.toFixed(4)})) < 0.012) {
            diffuseColor.rgb *= 1.0 - 0.75 * joint(q.x, 0.5, 0.035);
          } else`} {
            float one = texture2D(uWear, floor(q / vec2(${pw.toFixed(2)}, ${ph.toFixed(2)})) * vec2(0.37, 0.61) + 0.13).b;
            diffuseColor.rgb *= 0.95 + 0.1 * one;
            diffuseColor.rgb *= 1.0 - 0.38 * max(joint(q.x, ${pw.toFixed(2)}, 0.012), joint(q.y, ${ph.toFixed(2)}, 0.012));
          }
          diffuseColor.rgb *= mix(1.06, 0.72, smoothstep(0.42, 0.82, t.g) * (0.5 + 0.5 * t.r)) * mix(0.95, 1.04, f.b);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.15), (1.0 - smoothstep(0.0, 0.9, vWearP.y + t.r * 0.4)) * step(-1.0, vWearP.y) * 0.3);
        }
        ${SOAK}`)
      .replace('#include <roughnessmap_fragment>', GLOSS)
      .replace('#include <normal_fragment_maps>', ribs ? '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(0.0, 0.0, gRib * 0.16, 0.0)).xyz);' : '#include <normal_fragment_maps>');
  };
  mat.customProgramCacheKey = () => `wear-${o.top}-${pw}-${ph}-${o.seats ?? ''}`;
  return mat;
}

/**
 * The same for the long things beside the road, that know how far along they
 * are: `uv` is metres from the line and metres above the ground.
 */
export function wearAlong(mat: THREE.MeshStandardMaterial, quality: 'low' | 'high', kind: 'concrete' | 'steel' | 'boards', every: number): THREE.MeshStandardMaterial {
  if (quality === 'low') return mat;
  const boards = kind === 'boards';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWear = { value: wearNoise() };
    s.uniforms.uWet = surfaceWet;
    s.uniforms.uFine = fine;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aAlong; varying vec2 vAlong; varying vec3 vWearN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = aAlong; vWearN = normal;');
    s.fragmentShader = matte(s.fragmentShader, 'gGloss > 0.02 || (uFine > 0.5 && roughnessFactor < 0.6)')
      .replace('#include <common>', `#include <common>\nuniform sampler2D uWear; uniform vec4 uWet; uniform float uFine; varying vec2 vAlong; varying vec3 vWearN; float gGloss = 0.0;${JOINT}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 wearN = normalize(vWearN);
        {
          vec2 q = vAlong; vec4 t = texture2D(uWear, q / vec2(13.0, 7.0)), f = uFine > 0.5 ? texture2D(uWear, q / 1.6) : vec4(0.5);
          float one = texture2D(uWear, vec2(floor(q.x / ${every.toFixed(3)}) * 0.173, 0.4)).b;
          ${boards ? `diffuseColor.rgb *= 0.9 + 0.14 * one;
          diffuseColor.rgb *= 1.0 - 0.55 * joint(q.x, ${every.toFixed(3)}, 0.012);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.145, 0.125), clamp((1.0 - smoothstep(0.02, 0.42, q.y + (t.a - 0.5) * 0.35)) * 0.55 + smoothstep(0.55, 0.85, t.g) * 0.2, 0.0, 0.7));`
    : `diffuseColor.rgb *= 0.86 + 0.24 * one;
          diffuseColor.rgb *= mix(1.05, 0.62, smoothstep(0.4, 0.85, t.g) * ${kind === 'steel' ? '0.45' : '0.9'}) * mix(0.88, 1.08, f.b) * mix(0.86, 1.08, t.r);
          diffuseColor.rgb *= 1.0 - 0.7 * joint(q.x, ${every.toFixed(3)}, 0.016);`}
        }
        ${SOAK}`)
      .replace('#include <roughnessmap_fragment>', GLOSS);
  };
  mat.customProgramCacheKey = () => `along-${kind}-${every}`;
  return mat;
}
