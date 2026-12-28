import * as THREE from 'three';
import type { TrackSpline } from '../track/TrackSpline';
import type { CircuitLook } from '../data/tracks/looks';
import { Distance, lumps, smooth } from './Relief';
import { fine, matte } from './Finish';
import { surfaceWet } from './SurfaceDetail';

/**
 * What the ground beyond the barriers is made of.
 *
 * The height field gives each vertex a colour. This puts four photographs of
 * ground over it (`tools/world/land.py`): the open ground, its dry patches, what
 * lies under trees and what a steep bank is made of. Each is used at the size it
 * was taken and again seven times larger and turned, handing over with distance,
 * so that neither the grain nor its repeat ever shows as a grid. In farming
 * country the land beyond the circuit is cut into fields, and the hedges that
 * `Backdrop` plants stand on the same lines.
 */

export interface LandSheet { name: string; layers: THREE.DataArrayTexture }

interface Land {
  /** Open ground, dry patches, under trees, steep banks. */
  layers: readonly [string, string, string, string];
  /** What lies under trees, sRGB. */
  litter: number;
  /** Crops, if there are fields. */
  fields?: readonly [number, number, number, number];
  /** On a street circuit, metres from the middle of the road that are paved. */
  paved?: number;
}

const MEADOW = ['lawn', 'straw', 'litter', 'rock'] as const;
const LANDS: Record<string, Land> = {
  monaco: { layers: ['turf', 'lawn', 'flags', 'cliff'], litter: 0x9a938a, paved: 21 },
  jeddah: { layers: ['sand', 'lawn', 'flags', 'stones'], litter: 0x98948c, paved: 19 },
  bahrain: { layers: ['sand', 'stones', 'dune', 'rock'], litter: 0xa08a64 },
  silverstone: { layers: MEADOW, litter: 0x3a3a24, fields: [0x6a7a3c, 0xa8955c, 0x55692f, 0x8a7a56] },
  redbullring: { layers: ['turf', 'lawn', 'litter', 'rock'], litter: 0x35331f, fields: [0x5f7a38, 0x708442, 0x54702f, 0x7f8a4c] },
  spa: { layers: ['turf', 'lawn', 'litter', 'rock'], litter: 0x2c2a1a, fields: [0x506a30, 0x6b7a3e, 0x47602b, 0x7c7a4a] },
  zandvoort: { layers: ['dune', 'lawn', 'litter', 'sand'], litter: 0x5a5636 },
  monza: { layers: MEADOW, litter: 0x3b3a22, fields: [0x667a3a, 0x9c8f56, 0x566c30, 0x86784e] },
  suzuka: { layers: MEADOW, litter: 0x35341f, fields: [0x5e7a38, 0x7d8a44, 0x4f6a30, 0x85764c] },
  cota: { layers: ['straw', 'lawn', 'litter', 'stones'], litter: 0x4a4028, fields: [0x8a8450, 0xa3925e, 0x747a44, 0x967f58] },
  interlagos: { layers: ['turf', 'lawn', 'litter', 'stones'], litter: 0x3f3a24 },
};
const landOf = (id: string): Land => LANDS[id] ?? { layers: MEADOW, litter: 0x3a3a24 };
export const landLayers = (id: string): readonly string[] => landOf(id).layers;
export const hasFields = (id: string): boolean => landOf(id).fields !== undefined;

/** Metres across which each photograph was taken. */
const METRES: Record<string, number> = { lawn: 3.4, straw: 4, litter: 5, rock: 16, cliff: 12, sand: 6, dune: 11, stones: 8, flags: 3.6, turf: 12 };

/** Closer to the road than this there are no fields, metres. */
export const FIELDS_FROM_M = 66;
const FIELD_LONG = 236, FIELD_WIDE = 148, TURN = 0.38;

/** Metres to the nearest edge of a field. The shader works out the same lines. */
export function toFieldEdge(x: number, z: number): number {
  const wx = x + 22 * Math.sin(z / 131) + 9 * Math.sin(z / 47 + 1.3), wz = z + 22 * Math.sin(x / 149 + 0.7);
  const c = Math.cos(TURN), s = Math.sin(TURN);
  let u = (c * wx + s * wz) / FIELD_LONG;
  const v = (-s * wx + c * wz) / FIELD_WIDE, row = Math.floor(v);
  u += row * 0.37;
  const fu = u - Math.floor(u), fv = v - row;
  return Math.min(Math.min(fu, 1 - fu) * FIELD_LONG, Math.min(fv, 1 - fv) * FIELD_WIDE);
}

/** How deep in a wood a place is, 0 to 1. The same noise the trees are planted by. */
export function woodAt(look: CircuitLook, x: number, z: number): number {
  const w = look.trees;
  if (w.cover <= 0) return 0;
  const n = lumps(x, z, w.grain) * 0.7 + lumps(x, z, w.grain * 0.36) * 0.3;
  return smooth((n - (1 - (w.cover * 0.72 + 0.12)) + 0.04) / 0.1);
}

/** Which ground each vertex has, for the material to read. */
export function layLand(geometry: THREE.BufferGeometry, track: TrackSpline, look: CircuitLook, verge = false): void {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const far = new Distance(track), land = landOf(track.def.id);
  const out = new Float32Array(p.count * 4), road = new Float32Array(p.count);
  const size = look.ground.patchM;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), up = n.getY(i);
    const d = far.to(x, z, 170), slope = Math.sqrt(Math.max(0, 1 - up * up)) / Math.max(0.05, up);
    const bank = verge ? 0 : smooth((slope - 0.36) / 0.3), wood = woodAt(look, x, z) * smooth((d - look.trees.near + 6) / 10);
    const dry = smooth((lumps(x, z, size) * 0.65 + lumps(x + 77, z + 13, size * 0.31) * 0.35 - 0.36) / 0.34);
    out[i * 4] = dry; out[i * 4 + 1] = wood; out[i * 4 + 2] = bank;
    out[i * 4 + 3] = land.fields ? smooth((d - FIELDS_FROM_M) / 14) * (1 - bank) * (1 - wood) : 0;
    road[i] = d;
  }
  geometry.setAttribute('aLand', new THREE.BufferAttribute(out, 4));
  geometry.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
}

const v3 = (hex: number): THREE.Vector3 => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

export function landMaterial(sheet: LandSheet, id: string): THREE.MeshStandardMaterial {
  const land = landOf(id);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  mat.defines = { ...mat.defines, ...(land.fields ? { FIELDS: '' } : {}), ...(land.paved ? { PAVED: '' } : {}) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uLand = { value: sheet.layers };
    s.uniforms.uMetres = { value: new THREE.Vector4(...land.layers.map((l) => METRES[l] ?? 6)) };
    s.uniforms.uLitter = { value: v3(land.litter) };
    s.uniforms.uCrops = { value: (land.fields ?? [0, 0, 0, 0]).map(v3) };
    s.uniforms.uPaved = { value: land.paved ?? 0 };
    s.uniforms.uWet = surfaceWet;
    s.uniforms.uFine = fine;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLand; attribute float aRoad; varying vec4 vLand; varying vec3 vPlace; varying float vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = aLand; vRoad = aRoad; vPlace = position;');
    s.fragmentShader = matte(s.fragmentShader, 'gSoak > 0.05')
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uLand; uniform vec4 uMetres, uWet; uniform vec3 uLitter, uCrops[4]; uniform float uPaved, uFine;
        varying vec4 vLand; varying vec3 vPlace; varying float vRoad;
        float gSoak = 0.0;
        vec3 ground(int k, vec2 p, vec2 gx, vec2 gy, float away) {
          // Close by the small pattern, far off the large one, and only on the way both.
          float m = uMetres[k]; vec3 a = vec3(0.5);
          if (away < 0.98) a = textureGrad(uLand, vec3(p / m, float(k)), gx / m, gy / m).rgb;
          if (uFine < 0.5 && away < 0.02) return a * a * 4.0;
          m *= 7.3; vec2 q = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8), qx = vec2(gx.x * 0.8 - gx.y * 0.6, gx.x * 0.6 + gx.y * 0.8), qy = vec2(gy.x * 0.8 - gy.y * 0.6, gy.x * 0.6 + gy.y * 0.8);
          vec3 b = textureGrad(uLand, vec3(q / m, float(k)), qx / m, qy / m).rgb;
          a *= a * 4.0; b *= b * 4.0;
          return mix(a * mix(vec3(1.0), b, 0.45 * uFine), b, away);
        }
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 at = vPlace.xz, gx = dFdx(at), gy = dFdy(at);
        float reach = length(vPlace - cameraPosition), away = smoothstep(18.0, 130.0, reach);
        // Broad light and dark, from the same photographs a hundred times too large.
        float big = textureGrad(uLand, vec3(at / 173.0, 0.0), gx / 173.0, gy / 173.0).g, mid = textureGrad(uLand, vec3(at.yx / 47.0, 1.0), gx.yx / 47.0, gy.yx / 47.0).g;
        float patchy = (big - 0.5) * 1.5 + (mid - 0.5) * 1.1;
        vec4 w = vec4(1.0, smoothstep(0.25, 0.75, vLand.x + patchy * 0.8), smoothstep(0.3, 0.7, vLand.y + patchy * 0.7), smoothstep(0.3, 0.7, vLand.z + patchy * 0.6));
        #ifdef PAVED
          // The foot of the wall, a service road and a kerb; paving again wherever there is a square between houses.
          float inch = fwidth(vRoad) + 0.02;
          float paved = 1.0 - smoothstep(uPaved - inch, uPaved + inch, vRoad);
          float kerb = (1.0 - smoothstep(0.16, 0.16 + inch, abs(vRoad - uPaved))) * (1.0 - vLand.z);
          w.z = paved * (1.0 - w.w);
        #endif
        w.x *= (1.0 - w.y) * (1.0 - w.z) * (1.0 - w.w); w.y *= (1.0 - w.z) * (1.0 - w.w); w.z *= 1.0 - w.w;
        // The two that matter here, the lighter grain of one standing through the other at the join.
        int i = 0, j = 1; float wi = -1.0, wj = -1.0;
        for (int k = 0; k < 4; k++) { if (w[k] > wi) { wj = wi; j = i; wi = w[k]; i = k; } else if (w[k] > wj) { wj = w[k]; j = k; } }
        vec3 grain = ground(i, at, gx, gy, away);
        float share = wj / (wi + wj);
        if (share > mix(0.2, 0.04, uFine)) {
          vec3 other = ground(j, at, gx, gy, away);
          share = smoothstep(0.0, 1.0, clamp((share - 0.5) * 2.6 + 0.5 + (other.g - grain.g) * 0.35 * (1.0 - away), 0.0, 1.0));
          grain = mix(grain, other, share);
        }
        float dim = min(1.0, max(vColor.r, max(vColor.g, vColor.b)) * 3.0);
        diffuseColor.rgb *= 1.0 + patchy * vec3(0.52, 0.42, 0.3);
        #ifdef PAVED
          diffuseColor.rgb = mix(diffuseColor.rgb, uLitter * dim, w.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5) * dim, kerb);
        #else
          diffuseColor.rgb = mix(diffuseColor.rgb, uLitter * dim * (1.0 + patchy * 0.6), w.z * 0.85);
        #endif
        #ifdef FIELDS
          float field = vLand.w * (1.0 - w.z);
          if (field > 0.01) {
            vec2 warp = at + vec2(22.0 * sin(at.y / 131.0) + 9.0 * sin(at.y / 47.0 + 1.3), 22.0 * sin(at.x / 149.0 + 0.7));
            vec2 q = vec2(${Math.cos(TURN).toFixed(6)} * warp.x + ${Math.sin(TURN).toFixed(6)} * warp.y, ${(-Math.sin(TURN)).toFixed(6)} * warp.x + ${Math.cos(TURN).toFixed(6)} * warp.y);
            vec2 f = q / vec2(${FIELD_LONG.toFixed(1)}, ${FIELD_WIDE.toFixed(1)});
            float row = floor(f.y); f.x += row * 0.37;
            vec2 id = vec2(floor(f.x), row), e = min(fract(f), 1.0 - fract(f)) * vec2(${FIELD_LONG.toFixed(1)}, ${FIELD_WIDE.toFixed(1)});
            float edge = min(e.x, e.y), px = length(vec2(length(gx), length(gy)));
            float die = dice(id), tone = 0.86 + 0.28 * dice(id + 7.0);
            vec3 crop = uCrops[int(die * 3.999)] * tone;
            // The lines a tractor leaves, one way in each field.
            float along = dice(id + 3.0) < 0.5 ? q.x : q.y;
            float line = abs(fract(along / 18.0) - 0.5) * 18.0;
            crop *= 1.0 - 0.28 * (1.0 - smoothstep(0.5, 0.9 + px, line)) * (1.0 - smoothstep(1.0, 5.0, px)) * step(0.35, die);
            crop *= 1.0 + 0.1 * sin(along * 6.2832 / 1.4) * (1.0 - smoothstep(0.1, 0.5, px));
            // Rough grass along the hedge.
            crop = mix(uCrops[2] * 0.72, crop, smoothstep(1.5, 4.5 + px, edge));
            diffuseColor.rgb = mix(diffuseColor.rgb, crop * dim * (1.0 + patchy * 0.4), field);
          }
        #endif
        diffuseColor.rgb *= grain;
        if (uWet.x > 0.002) {
          gSoak = clamp(uWet.x * (0.75 + 0.9 * clamp(0.5 - patchy, 0.0, 1.0)), 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - 0.38 * gSoak;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.96, 0.55, gSoak * (0.4 + 0.6 * w.z));');
  };
  mat.customProgramCacheKey = () => `land-${land.fields ? 1 : 0}${land.paved ? 1 : 0}`;
  return mat;
}
