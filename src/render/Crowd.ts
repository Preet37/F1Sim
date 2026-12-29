import * as THREE from 'three';
import { matte } from './Finish';
import type { GrandstandOptions } from './Grandstands';
import { byNeighbourhood } from './Neighbourhoods';
import { hash, lumps } from './Relief';
import type { Ledge } from './Town';
import type { TrackSpline } from '../track/TrackSpline';
import type { WorldModel } from '../track/WorldObstacles';
import { frontOfBarrier } from '../track/Berths';

/**
 * The people watching.
 *
 * Twelve people, sitting and standing, photographed from the front, the side and
 * behind (`tools/world/people.py`). Everybody in a stand is one card that turns
 * to the eye and shows the side of them the eye is on, so a stand is as full of
 * people from the air and from behind as from the road. Tops and caps are grey in
 * the pictures and get their colour here, which with twelve figures, mirrored and
 * of different heights, is enough that nobody sees the same person twice.
 *
 * They shift in their seats, and those on their feet bounce a little. That is
 * done where the card is placed and costs nothing.
 *
 * Two triangles each, against the six of the cut-out figures they replace.
 */

export interface CrowdSheet { figures: THREE.Texture; tops: THREE.Texture }

export interface Spectator {
  x: number; y: number; z: number;
  /** Where they look, as a direction on the ground. */
  fx: number; fz: number;
  standing: boolean;
  /** Under a roof, or behind a crowd: 1 is out in the open. */
  light: number;
  top: THREE.Color;
}

/** Cells of the sheet, in pixels: wide, high, how many to a row, first row. */
const SHEET_W = 1872, SHEET_H = 1076;
const SIT = [104, 160, 18, 0], STAND = [138, 252, 12, 320];
const PX_PER_M = 112;

/**
 * What people wear. Mostly dark and dull, with a scatter of white and a few loud
 * ones: that, and not an even spread of colours, is what a full stand looks like.
 */
const TOPS = [
  0x6d747f, 0x8b929c, 0x5a616b, 0x4c525c, 0x9aa1aa, 0x3a4049, 0x2b3038, 0x23262c, 0x1d2026, 0x2f3a4a, 0x5a4a3e, 0x4a5a48, 0x46596b,
  0x2a2f38, 0x31363f, 0x3c3a3a, 0x54483c, 0xb9bec6, 0xdfe3e8, 0xe8eaed, 0xd6cfc2, 0xf0f0ee, 0x7b8fa8, 0x8d7a64, 0x35506e, 0x274060, 0x5b6f86,
  0x9c2630, 0x24407f, 0xc08a2c, 0x2f6b4c, 0xb0522c, 0x5d4470, 0x357f7f, 0xc8b450,
];

export class Wardrobe {
  private n: number;
  constructor(seed: number, private readonly fans: readonly number[] | undefined, private readonly loyalty = 0) { this.n = seed * 977; }
  next(): number { return hash(this.n++, 17.3, 5.1); }
  top(): THREE.Color {
    const list = this.fans?.length && this.next() < this.loyalty ? this.fans : TOPS;
    const c = new THREE.Color(list[Math.floor(this.next() * list.length * 0.9999)]);
    return c.lerp(new THREE.Color(0.18, 0.18, 0.18), 0.12).multiplyScalar(0.6 + this.next() * 0.42);
  }
}

/** Everybody in one stand, in its own frame (see `Grandstands.ts`). */
export function seated(o: GrandstandOptions, front: number, quality: 'low' | 'high'): Spectator[] {
  const out: Spectator[] = [], w = new Wardrobe(o.seed, o.fans, o.loyalty);
  const spacing = quality === 'low' ? 0.82 : 0.58, n = Math.floor((o.width - 0.5) / spacing);
  for (let r = 0; r < o.rows; r++) {
    const light = 1 - (o.roof ? 0.3 : 0.08) * (r / Math.max(1, o.rows - 1));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      let aisle = false;
      for (let a = 0; a < o.aisles; a++) if (Math.abs(f - (a + 1) / (o.aisles + 1)) * o.width < 0.72) aisle = true;
      // Friends sit together, and the ends fill up last.
      const block = hash(Math.floor(i / 5), r, o.seed + 40);
      if (aisle || w.next() > 0.985 - Math.abs(f - 0.5) * 0.12 - (block < 0.12 ? 0.55 : 0)) continue;
      const standing = w.next() < 0.13, z = (f - 0.5) * (o.width - 0.5) + (w.next() - 0.5) * spacing * 0.35, turn = (w.next() - 0.5) * 0.9;
      out.push({
        x: r * o.tread + o.tread * 0.36 + (w.next() - 0.5) * 0.1, y: front + (r + 1) * o.rise, z,
        fx: -Math.cos(turn), fz: Math.sin(turn), standing, light, top: w.top(),
      });
    }
  }
  return out;
}

/** One card for each of them. */
export function crowdGeometry(people: readonly Spectator[]): THREE.BufferGeometry {
  const n = people.length;
  const at = new Float32Array(n * 12), corner = new Float32Array(n * 8), who = new Float32Array(n * 16), face = new Float32Array(n * 8), tint = new Float32Array(n * 16);
  const index = new Uint32Array(n * 6);
  people.forEach((p, i) => {
    const a = hash(p.x * 3.1, p.z * 7.7, 51), b = hash(p.z * 5.3, p.x * 1.9, 52), size = 0.93 + hash(p.x, p.z, 53) * 0.13;
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k;
      at.set([p.x, p.y, p.z], v * 3);
      corner.set([k === 1 || k === 2 ? 0.5 : -0.5, k > 1 ? 1 : 0], v * 2);
      who.set([Math.floor(a * 11.999), p.standing ? 1 : 0, size, b], v * 4);
      face.set([p.fx, p.fz], v * 2);
      tint.set([p.top.r * p.light, p.top.g * p.light, p.top.b * p.light, p.light], v * 4);
    }
    index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aWho', new THREE.BufferAttribute(who, 4));
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 2));
  g.setAttribute('aTop', new THREE.BufferAttribute(tint, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 2;
  return g;
}

const clock = { value: 0 };

const cell = (c: readonly number[]): string => `vec4(${c.map((v) => v.toFixed(1)).join(', ')})`;

export function crowdMaterial(sheet: CrowdSheet, quality: 'low' | 'high', night: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(night ? 0.6 : 0.88), roughness: 1, metalness: 0, alphaTest: 0.5, alphaToCoverage: quality === 'high' });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFigures = { value: sheet.figures };
    s.uniforms.uTops = { value: sheet.tops };
    s.uniforms.uClock = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aCorner, aFace; attribute vec4 aWho; attribute vec4 aTop; uniform float uClock;
        varying vec2 vSheet; varying vec4 vTop; varying vec3 vCap, vUpright;`)
      .replace('#include <begin_vertex>', /* glsl */`
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        vec3 foot = (place * vec4(position, 1.0)).xyz, look = normalize(mat3(place) * vec3(aFace.x, 0.0, aFace.y));
        vec3 eye = isOrthographic ? vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]) : cameraPosition - foot;
        eye.y = 0.0; eye = normalize(eye + vec3(1e-4, 0.0, 0.0));
        // Which of the pictures, and whether it has to be turned round.
        float toward = dot(look, eye), left = look.z * eye.x - look.x * eye.z;
        float side = toward > 0.86 ? 0.0 : (toward > -0.4 ? 1.0 : 2.0);
        float flip = side == 1.0 ? (left > 0.0 ? 1.0 : -1.0) : (aWho.w > 0.5 ? 1.0 : -1.0);
        // The same stand somewhere else is full of other people.
        float person = mod(aWho.x + floor(fract(dot(place[3].xz, vec2(0.137, 0.291))) * 12.0), 12.0), index = person * 3.0 + side;
        vec4 cell = aWho.y > 0.5 ? ${cell(STAND)} : ${cell(SIT)};
        vec2 at = vec2(mod(index, cell.z), floor((index + 0.01) / cell.z));
        vSheet = vec2((at.x + 0.5 + aCorner.x * flip) * cell.x, ${SHEET_H.toFixed(1)} - (cell.w + (at.y + 1.0 - aCorner.y) * cell.y)) / vec2(${SHEET_W.toFixed(1)}, ${SHEET_H.toFixed(1)});
        vTop = aTop;
        // A cap is white, or black, or goes with the shirt.
        vCap = aWho.w < 0.3 ? vec3(0.75 * aTop.w) : aWho.w < 0.55 ? vec3(0.035 * aTop.w) : aTop.rgb;
        vec3 right = vec3(eye.z, 0.0, -eye.x);
        float beat = uClock * (1.1 + aWho.w) + aWho.w * 41.0, keen = aWho.y * step(0.45, fract(aWho.w * 7.3));
        vec2 sway = vec2(sin(beat) * 0.022 + sin(beat * 0.37) * 0.02, abs(sin(uClock * 4.6 + aWho.w * 9.0)) * 0.055 * keen);
        vec3 stood = foot + (right * (aCorner.x * cell.x) + vec3(0.0, aCorner.y * cell.y, 0.0)) * (aWho.z / ${PX_PER_M.toFixed(1)}) + (right * sway.x + vec3(0.0, sway.y, 0.0)) * aCorner.y;
        vUpright = mat3(viewMatrix) * normalize(look * 0.45 + eye * 0.35 + vec3(0.0, 0.75, 0.0) + right * aCorner.x * 0.8);
        vec3 transformed = position;`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(stood, 1.0);\ngl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vec4(stood, 1.0);
      #endif`);
    s.fragmentShader = matte(s.fragmentShader)
      .replace('#include <common>', '#include <common>\nuniform sampler2D uFigures, uTops; varying vec2 vSheet; varying vec4 vTop; varying vec3 vCap, vUpright;')
      .replace('#include <color_fragment>', /* glsl */`
        vec4 figure = texture2D(uFigures, vSheet, -0.6);
        vec2 worn = texture2D(uTops, vSheet, -0.6).rg;
        // Far off a figure averages to less than the cut-off: keep the stand as full as it was.
        vec2 texel = fwidth(vSheet) * vec2(${SHEET_W.toFixed(1)}, ${SHEET_H.toFixed(1)});
        figure.a *= 1.0 + max(0.0, log2(max(texel.x, texel.y))) * 0.22;
        vec3 dyed = figure.rgb * mix(vec3(vTop.a), vTop.rgb * 1.5, worn.r);
        diffuseColor = vec4(diffuse * mix(dyed, figure.rgb * vCap * 1.5, worn.g), figure.a);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(vUpright);${quality === 'high' ? /* glsl */`
        // A body is round: near its outline it faces away to that side. The outline is
        // the edge of the picture, blurred by reading it a few sizes smaller.
        if (max(texel.x, texel.y) < 5.0) {
          vec2 step2 = vec2(5.0) / vec2(${SHEET_W.toFixed(1)}, ${SHEET_H.toFixed(1)});
          vec2 slope = vec2(
            texture2D(uFigures, vSheet + vec2(step2.x, 0.0), 2.0).a - texture2D(uFigures, vSheet - vec2(step2.x, 0.0), 2.0).a,
            texture2D(uFigures, vSheet + vec2(0.0, step2.y), 2.0).a - texture2D(uFigures, vSheet - vec2(0.0, step2.y), 2.0).a);
          slope.x *= dFdx(vSheet.x) < 0.0 ? -1.0 : 1.0;
          normal = normalize(normal - vec3(slope * 1.5, 0.0));
        }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'crowd' + quality;
  return mat;
}

/** Sets the time everybody moves by. */
function stir(mesh: THREE.Mesh): void {
  mesh.onBeforeRender = () => { clock.value = (performance.now() / 1000) % 3600; };
}

/** The people for a set of stands that are all alike, standing where the stands do. */
export function fill(stands: THREE.InstancedMesh, geometry: THREE.BufferGeometry, material: THREE.Material, squareM: number): THREE.InstancedMesh[] {
  const all = new THREE.InstancedMesh(geometry, material, Math.max(1, stands.count)), m = new THREE.Matrix4();
  all.count = stands.count;
  for (let i = 0; i < stands.count; i++) { stands.getMatrixAt(i, m); all.setMatrixAt(i, m); }
  all.name = 'crowd';
  all.receiveShadow = true;
  const parts = byNeighbourhood(all, squareM);
  parts.forEach(stir);
  return parts;
}

/** Is there nothing built here? */
export type Free = (x: number, z: number) => boolean;

/** People on the balconies that look down on the road. */
export function onBalconies(ledges: readonly Ledge[], road: (x: number, z: number) => number, quality: 'low' | 'high', fans: readonly number[]): Spectator[] {
  const out: Spectator[] = [], w = new Wardrobe(71, fans, 0.4);
  for (const l of ledges) {
    const d = road(l.x, l.z);
    // From the far side of the house there is nothing to see.
    if (d > 75 || road(l.x + l.fx * 6, l.z + l.fz * 6) > d - 2 || w.next() > (quality === 'low' ? 0.35 : 0.72)) continue;
    const n = Math.min(quality === 'low' ? 2 : 6, Math.max(1, Math.floor((l.wide / 0.62) * w.next())));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.3 + w.next() * 0.4) / n - 0.5) * l.wide, turn = (w.next() - 0.5) * 1.1, c = Math.cos(turn), s = Math.sin(turn);
      out.push({ x: l.x - l.fz * a, y: l.y, z: l.z + l.fx * a, fx: l.fx * c - l.fz * s, fz: l.fz * c + l.fx * s, standing: true, light: 0.86, top: w.top() });
    }
  }
  return out;
}

/** Nearer than this and two cards cut through each other as they turn to the eye, metres. */
const ELBOW_M = 0.62;

/** Those without a seat: along the fence, in knots, where the bank is open to anybody. */
export function alongTheFence(
  track: TrackSpline, world: WorldModel, groundAt: (x: number, z: number) => number,
  free: Free, fans: readonly number[], often: number,
): Spectator[] {
  const out: Spectator[] = [], w = new Wardrobe(83, fans, 0.45), step = 1.1;
  const walls = world.barrierOffsets, onRunoff = frontOfBarrier(track, world);
  /** Who is in each square of a metre, so that nobody stands inside anybody else. */
  const squares = new Map<string, Spectator[]>();
  const room = (x: number, z: number): boolean => {
    const gx = Math.floor(x), gz = Math.floor(z);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      if (squares.get(`${gx + i},${gz + k}`)?.some((p) => Math.hypot(p.x - x, p.z - z) < ELBOW_M)) return false;
    }
    return true;
  };
  for (const side of [1, -1]) {
    for (let s = 0; s < track.length; s += step) {
      const crowdOf = lumps(s, side * 400, 46) * 0.7 + lumps(s, side * 900, 13) * 0.3;
      if (crowdOf < 0.66 - often * 0.2 || w.next() > (crowdOf - 0.3) * 2.2) continue;
      const i = track.indexAt(s), back = 4 + w.next() ** 1.6 * 11, wall = (side > 0 ? walls.left : walls.right)[i];
      if (wall <= 0) continue;
      const lat = side * (track.width[i] * 0.5 + wall + back);
      const x = track.px[i] + track.nx[i] * lat + (w.next() - 0.5), z = track.pz[i] + track.nz[i] * lat + (w.next() - 0.5);
      if (!room(x, z) || onRunoff(x, z, 1.5) || !free(x, z)) continue;
      const turn = (w.next() - 0.5) * 1.4, c = Math.cos(turn), sn = Math.sin(turn), fx = -track.nx[i] * side, fz = -track.nz[i] * side;
      // On their feet: the seated figures sit on a seat, and out here there is none.
      const p: Spectator = { x, y: groundAt(x, z) - 0.03, z, fx: fx * c - fz * sn, fz: fz * c + fx * sn, standing: true, light: 1, top: w.top() };
      const key = `${Math.floor(x)},${Math.floor(z)}`, list = squares.get(key);
      if (list) list.push(p); else squares.set(key, [p]);
      out.push(p);
    }
  }
  return out;
}

/** Everybody who is not in a stand, by the square of ground. */
export function scattered(people: readonly Spectator[], material: THREE.Material, squareM = 240): THREE.Mesh[] {
  const squares = new Map<string, Spectator[]>();
  for (const p of people) {
    const key = `${Math.floor(p.x / squareM)},${Math.floor(p.z / squareM)}`, list = squares.get(key);
    if (list) list.push(p); else squares.set(key, [p]);
  }
  return [...squares.values()].map((list) => {
    const mesh = new THREE.Mesh(crowdGeometry(list), material);
    mesh.name = 'crowd';
    stir(mesh);
    return mesh;
  });
}
