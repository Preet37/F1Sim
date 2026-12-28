import * as THREE from 'three';
import { dull } from './Finish';
import { wear } from './Wear';
import type { TrackSpline } from '../track/TrackSpline';
import type { SceneryItem, WorldModel } from '../track/WorldObstacles';
import { lookOf, type CircuitLook } from '../data/tracks/looks';
import { crowdGeometry, crowdMaterial, fill, seated } from './Crowd';
import { buildGrandstandGeometry, FRONT_ROW_M, grandstandPreset } from './Grandstands';
import { byNeighbourhood } from './Neighbourhoods';
import { buildHorizon, FOLLOW } from './Horizon';
import { buildRanges } from './Ranges';
import { crowdSheet, hillSheet } from './WorldAssets';
import { buildWater } from './Water';
import { LANDMARKS, PALM_AVENUES, PALM_ROWS, type Site } from './Landmarks';
import { drawFrond, makePalmGeometry } from './Palms';
import { Model } from './Model';
import { hash } from './Relief';
import { toWater } from './Backdrop';
import type { Planting } from './Planting';
import type { Town } from './Town';

/**
 * Everything round a circuit that makes it that circuit: its skyline, its
 * water, its landmarks and, in a city, the stands and balconies along the wall.
 *
 * Drawn only, and all of it behind the barriers.
 */
export interface Surroundings {
  root: THREE.Group;
  /** True where one of these stands on the ground, so that nothing else does. */
  taken(x: number, z: number, r: number): boolean;
  /** Footprints that trees keep out of. */
  houses: SceneryItem[];
  dispose(): void;
}

interface Spot { x: number; z: number; r: number }

export function buildSurroundings(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high', groundAt: (x: number, z: number) => number,
  cutout: (canvas: HTMLCanvasElement) => THREE.Texture, planting: Planting | null = null, town: Town | null = null,
): Surroundings {
  const look = lookOf(track.def.id);
  const night = track.def.ambience === 'night';
  const root = new THREE.Group();
  root.name = 'surroundings';
  const spots: Spot[] = [];
  const b = track.bounds();
  const centre = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);

  const hills = hillSheet(), ranges = hills ? buildRanges(look, hills, quality, centre, night, FOLLOW) : null;
  if (ranges) root.add(ranges);
  const horizon = buildHorizon(look, quality, centre, night, !ranges);
  if (horizon) root.add(horizon);
  for (const sheet of buildWater(look.water ?? [], night)) root.add(sheet);

  const lit = dull(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 }));
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const place = (name: string, make: (m: Model) => void): void => {
    const model = new Model(quality === 'low' ? 8 : 16);
    make(model);
    for (const mesh of model.build(name, lit, glow)) {
      mesh.castShadow = quality === 'high' && mesh.material === lit;
      mesh.receiveShadow = mesh.material === lit;
      root.add(mesh);
    }
  };
  const site: Site = {
    track, look, night, town, low: quality === 'low', groundAt, place,
    reserve: (x, z, r) => { spots.push({ x, z, r }); },
    turning: (name, x, y, z, yaw, seconds, make) => {
      const model = new Model(quality === 'low' ? 8 : 14);
      make(model);
      for (const mesh of model.build(name, lit, glow)) {
        mesh.position.set(x, y, z);
        mesh.rotation.y = yaw;
        const set = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), spin = new THREE.Matrix4();
        mesh.onBeforeRender = () => {
          mesh.matrixWorld.copy(set).multiply(spin.makeRotationZ((performance.now() / 1000 / seconds) * 6.2832));
        };
        root.add(mesh);
      }
    },
  };
  for (const [from, to, side] of look.open ?? []) {
    for (let s = from; s <= to; s += 22) {
      const i = track.indexAt(s);
      for (const out of [24, 54]) {
        const lat = side * (track.width[i] * 0.5 + out);
        spots.push({ x: track.px[i] + track.nx[i] * lat, z: track.pz[i] + track.nz[i] * lat, r: 15 });
      }
    }
  }
  LANDMARKS[track.def.id]?.(site);
  if (look.water?.some((w) => w.edge === 'quay')) place('quay', (m) => quay(m, look, site));
  const rows = [...(PALM_ROWS[track.def.id] ?? [])];
  for (const [from, to, side, off, every] of PALM_AVENUES[track.def.id] ?? []) {
    for (let s0 = from; s0 < to; s0 += every) {
      const i = track.indexAt(s0), lat = side * (track.width[i] * 0.5 + off);
      const x = track.px[i] + track.nx[i] * lat, z = track.pz[i] + track.nz[i] * lat;
      if (toWater(look, x, z) < -4) rows.push([x, z, x + 1, z, 1]);
    }
  }
  const fronds = rows.length > 0 ? cutout(drawFrond()) : null;
  if (fronds) for (const m of palms(rows, world, quality, groundAt, fronds, planting)) root.add(m);
  if (track.def.scenery === 'street') {
    streetStands(track, world, quality, look, root, spots);
    if (!night && !town) balconies(track, world, quality, look, root, spots, groundAt);
  }

  return {
    root,
    taken: (x, z, r) => spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + r) ** 2),
    houses: spots.map((s) => ({
      kind: 'building', x: s.x, y: 0, z: s.z, yaw: 0, spanX: s.r * 1.42, spanZ: s.r * 1.42, height: 1, h: 0, h2: 0,
    })),
    dispose(): void {
      const mats = new Set<THREE.Material>([lit, glow]);
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mats.add(m);
        (mesh as THREE.InstancedMesh).isInstancedMesh && (mesh as THREE.InstancedMesh).dispose();
      });
      for (const m of mats) m.dispose();
      fronds?.dispose();
      root.clear();
    },
  };
}

/** Planted rows of date palms. */
function palms(
  rows: readonly (readonly [number, number, number, number, number])[], world: WorldModel, quality: 'low' | 'high',
  groundAt: (x: number, z: number) => number, map: THREE.Texture, planting: Planting | null,
): THREE.InstancedMesh[] {
  const at: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [ax, az, bx, bz, every] of rows) {
    const n = Math.floor(Math.hypot(bx - ax, bz - az) / every);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = ax + (bx - ax) * t + (hash(k, ax, 1) - 0.5) * 2, z = az + (bz - az) * t + (hash(k, az, 2) - 0.5) * 2;
      if (!world.keepOut.clearOfBox(x, z, 1, 0, 1.5, 1.5, 3)) continue;
      const tall = 8.5 + hash(k, ax, 3) * 4.5, wide = 9.5 + hash(k, az, 4) * 2.5;
      if (planting?.put('palm', x, groundAt(x, z) - 0.1, z, tall, hash(k, ax, 3), hash(k, az, 4))) continue;
      at.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - 0.1, z),
        new THREE.Quaternion().setFromAxisAngle(up, k * 2.4), new THREE.Vector3(wide, tall, wide)));
    }
  }
  if (at.length === 0) return [];
  const mat = dull(new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true }));
  const mesh = new THREE.InstancedMesh(makePalmGeometry(quality), mat, at.length);
  const c = new THREE.Color();
  at.forEach((m, k) => { mesh.setMatrixAt(k, m); mesh.setColorAt(k, c.setHSL(0.2, 0.12, 0.62 + hash(k, 5, 5) * 0.14)); });
  mesh.name = 'palms';
  return byNeighbourhood(mesh, 420);
}

/** The harbour wall, its walkway and, after dark, its lamps. */
function quay(m: Model, look: CircuitLook, site: Site): void {
  for (const w of look.water ?? []) {
    if (w.edge !== 'quay') continue;
    let since = 0;
    for (let i = 0; i < w.shore.length; i++) {
      const [ax, az] = w.shore[i], [bx, bz] = w.shore[(i + 1) % w.shore.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 900) continue;
      const steps = Math.max(1, Math.round(len / 14));
      // Which side is water: shorelines are given either way round.
      let nx = (bz - az) / len, nz = -(bx - ax) / len;
      if (toWater(look, (ax + bx) / 2 + nx * 2, (az + bz) / 2 + nz * 2) < 0) { nx = -nx; nz = -nz; }
      for (let k = 0; k < steps; k++) {
        const p = (t: number, off: number, y: number): number[] => [ax + (bx - ax) * t + nx * off, y, az + (bz - az) * t + nz * off];
        const t0 = k / steps, t1 = (k + 1) / steps;
        const inland = p((t0 + t1) / 2, -13, 0);
        // Where the land stands high above the water it is a rock face, not a quay.
        const top = w.level + 1.9, land = site.groundAt(inland[0], inland[2]);
        const wall = 0xb6ab97, deck = 0xc9bfac;
        m.sheet(p(t0, 1.5, w.level - 3), p(t1, 1.5, w.level - 3), p(t1, 1.5, top), p(t0, 1.5, top), wall);
        m.sheet(p(t0, 1.5, top), p(t1, 1.5, top), p(t1, -7, top), p(t0, -7, top), deck);
        m.sheet(p(t0, -7, top), p(t1, -7, top), p(t1, -13, Math.max(top - 0.2, land)), p(t0, -13, Math.max(top - 0.2, land)), deck);
        since += len / steps;
        if (site.night && since > 26) {
          since = 0;
          const q = p(t0, -1, top);
          m.box(q[0], q[1], q[2], 0.16, 6.4, 0.16, 0x4a4f57);
          m.glowing(() => m.ball(q[0], q[1] + 6.6, q[2], 0.42, 0xffd9a0, 1, 5));
        }
      }
    }
  }
}

/** Open stands on scaffolding, set up along the wall for the weekend. */
function streetStands(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high', look: CircuitLook, root: THREE.Group, spots: Spot[],
): void {
  const WIDTH = 17, low = quality === 'low';
  const spec = {
    ...grandstandPreset('trackside', quality, 5, look.stands),
    width: WIDTH, rows: low ? 7 : 9, tread: 0.78, rise: 0.5, roof: false, crowdSpacing: low ? 1.15 : 0.62, aisles: 1,
  };
  const depth = spec.rows * spec.tread + 1.6;
  const at: THREE.Matrix4[] = [];
  for (const [from, to, side] of look.streetStands ?? []) {
    for (let s = from + WIDTH / 2; s <= to - WIDTH / 2; s += WIDTH + 1.2) {
      const i = track.indexAt(s);
      const wall = (side > 0 ? world.barrierOffsets.left : world.barrierOffsets.right)[i] || 3;
      const yaw = Math.atan2(-track.nz[i] * side, track.nx[i] * side);
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      for (let back = 1.4; back < 9; back += 1.5) {
        const lat = side * (track.width[i] * 0.5 + wall + back);
        const x = track.px[i] + track.nx[i] * lat, z = track.pz[i] + track.nz[i] * lat;
        const mx = x + c * (depth / 2), mz = z - sn * (depth / 2);
        if (!world.keepOut.clearOfBox(mx, mz, c, sn, depth / 2, WIDTH / 2, 1.2)) continue;
        if (at.some((p) => Math.hypot(p.elements[12] - x, p.elements[14] - z) < WIDTH * 0.9)) break;
        at.push(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, track.elevation[i], z));
        spots.push({ x: mx, z: mz, r: 9.5 });
        break;
      }
    }
  }
  if (at.length === 0) return;
  const mat = wear(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 }), quality, { top: 'ribs', seats: spec.seatColour });
  const watching = crowdSheet();
  const stand = new THREE.InstancedMesh(buildGrandstandGeometry(spec, !watching), mat, at.length);
  // What it stands on, down past the lowest ground behind the wall.
  const base = new THREE.BoxGeometry(depth + 0.2, 7, WIDTH);
  base.translate(depth / 2, -3.45, 0);
  base.setAttribute('color', new THREE.BufferAttribute(new Float32Array(base.getAttribute('position').count * 3).fill(0.32), 3));
  const plinth = new THREE.InstancedMesh(base, mat, at.length);
  at.forEach((m, k) => { stand.setMatrixAt(k, m); plinth.setMatrixAt(k, m); });
  stand.castShadow = plinth.castShadow = true;
  stand.receiveShadow = plinth.receiveShadow = true;
  stand.name = plinth.name = 'street-stand';
  if (watching) root.add(...fill(stand, crowdGeometry(seated(spec, FRONT_ROW_M, quality)), crowdMaterial(watching, quality, track.def.ambience === 'night'), 200));
  root.add(...byNeighbourhood(stand, 200), ...byNeighbourhood(plinth, 200));
}

/** People and flags on the balconies of the houses that look down on the road. */
function balconies(
  track: TrackSpline, world: WorldModel, quality: 'low' | 'high', look: CircuitLook, root: THREE.Group, spots: Spot[],
  groundAt: (x: number, z: number) => number,
): void {
  const at: THREE.Matrix4[] = [];
  for (const item of world.scenery) {
    if (item.kind !== 'building' || spots.some((s) => Math.hypot(s.x - item.x, s.z - item.z) < s.r + item.spanX / 2)) continue;
    if (toWater(look, item.x, item.z) > -12) continue;
    const c = Math.cos(item.yaw), sn = Math.sin(item.yaw);
    // The face that looks at the road is the nearer of the two along local x.
    let best = Infinity, side = 1, road = 0;
    for (let i = 0; i < track.count; i += 4) {
      for (const f of [-1, 1]) {
        const d = Math.hypot(item.x + c * f * item.spanX / 2 - track.px[i], item.z - sn * f * item.spanX / 2 - track.pz[i]);
        if (d < best) { best = d; side = f; road = track.elevation[i]; }
      }
    }
    if (best > 34) continue;
    const foot = Math.max(road, groundAt(item.x, item.z));
    const across = Math.max(1, Math.floor(item.spanZ / 8.5));
    const floors = quality === 'low' ? 1 : 3;
    for (let k = 0; k < across; k++) for (let f = 0; f < floors; f++) {
      const y = foot + 4.1 + f * 3.4;
      if (y + 3 > item.y + item.height || hash(item.x + k, item.z, 20 + f) > 0.72) continue;
      const along = ((k + 0.5) / across - 0.5) * item.spanZ, out = side * item.spanX / 2;
      const x = item.x + c * out + sn * along, z = item.z - sn * out + c * along;
      at.push(new THREE.Matrix4().makeRotationY(item.yaw + (side < 0 ? Math.PI : 0)).setPosition(x, y, z));
    }
  }
  if (at.length === 0) return;
  const m = new Model(6);
  m.box(0.65, -0.18, 0, 1.4, 0.18, 6.4, 0xe9e2d3);
  m.box(1.3, 0.92, 0, 0.06, 0.07, 6.4, 0x2b2f36);
  for (let k = 0; k <= 12; k++) m.box(1.3, 0, (k / 12 - 0.5) * 6.3, 0.035, 0.92, 0.035, 0x2b2f36);
  const wear = [...look.stands.fans, 0x3d5a8a, 0x8b929c, 0xdfe3e8, 0x5a4a3e, 0xe8a01c];
  for (let k = 0; k < 9; k++) {
    const z = (k / 8 - 0.5) * 5.6 + (hash(k, 1, 2) - 0.5) * 0.4, x = 0.75 + hash(k, 2, 2) * 0.4, tall = 0.95 + hash(k, 3, 2) * 0.2;
    m.box(x, 0, z, 0.26, tall, 0.46, wear[k % wear.length]);
    m.box(x, tall + 0.04, z, 0.2, 0.24, 0.2, [0xd9a273, 0xa9744c, 0x4a3a2c, 0xf0c8a0][k % 4]);
  }
  // A flag over the rail, in the colours of the place.
  m.box(1.36, 0.05, -1.4, 0.03, 0.42, 1.7, look.stands.trim);
  m.box(1.36, 0.47, -1.4, 0.03, 0.42, 1.7, 0xf4f1ea);
  const mat = dull(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  const [mesh] = m.build('balcony', mat, mat);
  const all = new THREE.InstancedMesh(mesh.geometry, mat, at.length);
  at.forEach((q, k) => all.setMatrixAt(k, q));
  all.name = 'balcony';
  root.add(...byNeighbourhood(all, 200));
}
