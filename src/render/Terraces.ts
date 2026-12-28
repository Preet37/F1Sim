import * as THREE from 'three';
import type { TrackSpline } from '../track/TrackSpline';
import { footprintOf, type SceneryItem } from '../track/WorldObstacles';
import type { PlacedTree } from './Backdrop';
import { byNeighbourhood } from './Neighbourhoods';
import { Distance, hash } from './Relief';
import type { Town } from './Town';
import { matte } from './Finish';

/**
 * Stone terraces under the houses of a hillside town.
 *
 * A tower set straight into a slope meets it along a slanted line, with no wall,
 * step or path, and from the road below reads as hanging in the air. A town on a
 * hill is built on level shelves held up by walls, so each house here gets one,
 * with cypresses in front of the tallest walls.
 */

/** Ground that falls less than this under a house needs no shelf, metres. */
const FLAT_ENOUGH_M = 1.1;
/** Level ground round the house, metres, where the road leaves room for it. */
const SHELF_M = 4.2;
/** Nothing is built closer to the centreline than this, metres. */
const ROAD_CLEAR_M = 17;
/** Trees keep further off, as they do everywhere else. */
const TREE_CLEAR_M = 27;
/** How far a stand's roof reaches in front of its first row, metres. */
const OVERHANG_M = 2.8;

interface Block { m: THREE.Matrix4; c: THREE.Color }

export interface Stonework {
  meshes: THREE.InstancedMesh[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}
export interface Terraces { stone: Stonework | null; planting: PlacedTree[] }

/**
 * Where a grandstand's floor goes, and the lowest ground under it.
 *
 * The layout knows the height of the nearest road, and where a circuit climbs
 * over or past itself that is not the height of the ground a stand is on: at
 * Suzuka stands hung eleven metres up, and others were buried in a hill.
 */
export function standFloor(
  item: SceneryItem, groundAt: (x: number, z: number) => number,
): { floor: number; low: number } {
  const f = footprintOf(item);
  let low = Infinity, high = -Infinity, front = -Infinity;
  for (const u of [-1, 0, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) {
    const lx = u * f.halfX, lz = v * f.halfZ;
    const y = groundAt(f.x + f.cos * lx + f.sin * lz, f.z - f.sin * lx + f.cos * lz);
    low = Math.min(low, y); high = Math.max(high, y);
    if (u < 0) front = Math.max(front, y);
  }
  return { floor: Math.max(front, Math.min(item.y, high)), low };
}

/** Concrete under every stand whose floor is above some of its ground. */
export function buildPlinths(
  stands: readonly SceneryItem[], groundAt: (x: number, z: number) => number,
  shade: (x: number, z: number) => number,
): Stonework | null {
  const blocks: Block[] = [];
  const quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const it of stands) {
    const { floor, low } = standFloor(it, groundAt);
    if (floor - low < 0.25) continue;
    // The roof overhangs the front row, and the ground under it is left open.
    const f = footprintOf(it), back = f.halfX - OVERHANG_M / 2;
    const x = f.x + f.cos * (OVERHANG_M / 2), z = f.z - f.sin * (OVERHANG_M / 2);
    quat.setFromAxisAngle(up, it.yaw);
    blocks.push({
      m: new THREE.Matrix4().compose(new THREE.Vector3(x, (floor + low - 0.4) / 2, z), quat,
        new THREE.Vector3(back * 2, floor - low + 0.4, f.halfZ * 2)),
      c: new THREE.Color(0.42, 0.43, 0.44).multiplyScalar(shade(it.x, it.z)),
    });
  }
  return stonework(blocks);
}

export function buildTerraces(
  track: TrackSpline, houses: readonly SceneryItem[],
  groundAt: (x: number, z: number) => number,
  shade: (x: number, z: number) => number, town: Town | null = null,
): Terraces | null {
  const far = new Distance(track);
  const made: Block[] = [];
  const planting: PlacedTree[] = [];
  const quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const it of houses) {
    const c = Math.cos(it.yaw), sn = Math.sin(it.yaw);
    const at = (lx: number, lz: number): [number, number] => [it.x + c * lx + sn * lz, it.z - sn * lx + c * lz];
    const reach = (hx: number, hz: number): [number, number] => {
      let low = Infinity, high = -Infinity;
      for (const [u, v] of CORNERS) {
        const y = groundAt(...at(u * hx, v * hz));
        low = Math.min(low, y); high = Math.max(high, y);
      }
      return [low, high];
    };
    const [low, high] = reach(it.spanX / 2, it.spanZ / 2);
    if (high - low < FLAT_ENOUGH_M) continue;
    const d = far.to(it.x, it.z, 90);
    const room = d - ROAD_CLEAR_M - Math.hypot(it.spanX, it.spanZ) / 2;
    const margin = Math.min(SHELF_M, Math.max(0.5, room));
    const hx = it.spanX / 2 + margin, hz = it.spanZ / 2 + margin;
    const foot = reach(hx, hz)[0] - 0.4, top = high + 0.35;
    quat.setFromAxisAngle(up, it.yaw);
    const tint = 0.8 + it.h2 * 0.3;
    if (town) town.shelf(it.x, it.z, it.yaw, hx, hz, foot, top, it.h2, shade(it.x, it.z), d < 90);
    else made.push({
      m: new THREE.Matrix4().compose(
        new THREE.Vector3(it.x, (foot + top) / 2, it.z), quat, new THREE.Vector3(hx * 2, top - foot, hz * 2)),
      c: new THREE.Color(0.62 * tint, 0.58 * tint, 0.5 * tint).multiplyScalar(shade(it.x, it.z)),
    });
    // In front of the walls that stand highest above the ground they rise from.
    for (const [u, v] of CORNERS) for (const along of [0.45, 0.85]) {
      for (const [x, z] of [at(u * hx * along, v * (hz + 1.7)), at(u * (hx + 1.7), v * hz * along)]) {
        const h = hash(x, z, 11);
        if (top - groundAt(x, z) < 3 || h > 0.42) continue;
        if (far.to(x, z, 60) < TREE_CLEAR_M) continue;
        planting.push({ x, z, h: 0.25 + h * 1.4, h2: hash(x, z, 12) });
      }
    }
  }
  const stone = stonework(made);
  return stone || planting.length > 0 ? { stone, planting } : null;
}

function stonework(made: readonly Block[]): Stonework | null {
  if (made.length === 0) return null;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone; varying float vTop; varying vec3 vFace;')
      .replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vStone = (transformed + 0.5) * size + instanceMatrix[3].x;
        vTop = (0.5 - transformed.y) * size.y;
        vFace = objectNormal;`);
    shader.fragmentShader = matte(shader.fragmentShader)
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone; varying float vTop; varying vec3 vFace;')
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        if (vFace.y > 0.5) diffuseColor.rgb *= vec3(0.86, 0.86, 0.88);
        else {
          // Courses of cut stone, gone by the time they would shimmer.
          vec2 st = vec2(abs(vFace.x) > 0.5 ? vStone.z : vStone.x, vStone.y) / vec2(1.3, 0.55);
          float row = floor(st.y);
          st.x += fract(row * 0.5) + fract(sin(row * 12.99) * 43.7) * 0.3;
          float w = max(fwidth(st.x), fwidth(st.y));
          float near = 1.0 - smoothstep(0.12, 0.5, w);
          vec2 e = min(fract(st), 1.0 - fract(st)) * vec2(1.3, 0.55);
          float joint = 1.0 - smoothstep(0.012, 0.05, min(e.x, e.y));
          float tone = fract(sin(dot(vec2(floor(st.x), row), vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb *= 1.0 + near * ((tone - 0.5) * 0.24 - joint * 0.35);
          // Damp and dark toward the foot, with a pale coping along the top.
          diffuseColor.rgb *= mix(1.0, 0.72, smoothstep(1.0, 9.0, vTop));
          diffuseColor.rgb *= mix(1.28, 1.0, step(0.38, vTop));
        }`);
  };
  material.customProgramCacheKey = () => 'terrace';
  const all = new THREE.InstancedMesh(geometry, material, made.length);
  made.forEach((t, i) => { all.setMatrixAt(i, t.m); all.setColorAt(i, t.c); });
  all.castShadow = true;
  all.receiveShadow = true;
  return { meshes: byNeighbourhood(all, 320), geometry, material };
}

const CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
