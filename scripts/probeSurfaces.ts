/**
 * SURFACES: is a tyre on what it looks as if it is on?
 *
 * The physics asks `SurfaceMap` what is under each wheel. The player sees what
 * the circuit mesh draws. This drops a ray on the drawn circuit at 500 points a
 * lap, across the road and well beyond both edges, reads the colour of the
 * triangle it lands on, and asks whether the two answers agree.
 *
 * It then drives the physics over each surface and prints what it costs:
 * coasting off at 180 km/h for a second, and with two wheels off.
 *
 * Run: npm run probe:surfaces
 */
import * as THREE from 'three';
import { installCanvasStub } from './lib/domStub';

installCanvasStub();

const { CIRCUITS } = await import('../src/data/tracks/circuits');
const { TrackSpline } = await import('../src/track/TrackSpline');
const { buildWorldModel } = await import('../src/track/WorldObstacles');
const { pitLaneGeometry } = await import('../src/track/PitGeometry');
const { buildTrackMeshes, bankHeight } = await import('../src/render/TrackMesh');
const { lookOf } = await import('../src/data/tracks/looks');
const { SurfaceMap } = await import('../src/race/SurfaceMap');
const { VehiclePhysics } = await import('../src/physics/VehiclePhysics');
const { BASE_F1_SPEC } = await import('../src/physics/VehicleSpec');
const { Rng } = await import('../src/core/MathUtils');
type WheelSurface = import('../src/physics/VehiclePhysics').WheelSurface;

const POINTS = 500;
/** How far past each white line to look, metres. */
const BEYOND_M = 12;
/** A sample this close to an edge between two surfaces proves nothing. */
const EDGE_M = 0.3;
/** Kerbs start and stop on the mesh's own rows, which are this far apart. */
const ROW_M = 6.5;
const SAME_GROUND_M = 3;

/** Drawn colours that are the same everywhere: asphalt, and the paint laid on it. */
const TARMAC = [
  0x33363c, 0x4a4d54, 0x44464b, 0x3b3d42, 0x5a5d61,
  0xd8dade, 0x1d4fa0, 0x1b7a42, 0xd8c23a, 0xd9dcdf, 0x1fb6c9,
];
/** What the physics calls it, in the same words. */
const DRAWN_AS: Record<WheelSurface, string> = {
  track: 'tarmac', runoff: 'tarmac', pitlane: 'tarmac',
  curb: 'curb', astroturf: 'astroturf', grass: 'grass', gravel: 'gravel',
};

/** Every circuit has its own kerbs, matting, gravel and grass, and the grass varies from place to place. */
let palette: { c: THREE.Color; is: string }[] = [];
const verge = new THREE.Color();
const base = new THREE.Color(), dry = new THREE.Color();
function paletteFor(id: string, scenery: string): void {
  const look = lookOf(id);
  const street = scenery === 'street';
  base.set(look.ground.base); dry.set(look.ground.dry);
  const of = (hex: number | string, is: string) => ({ c: new THREE.Color(hex), is });
  palette = [
    ...look.kerb.map((k) => of(k, 'curb')), of(look.mat, 'astroturf'), of(look.runoff, street ? 'tarmac' : 'gravel'),
    ...TARMAC.map((h) => of(h, 'tarmac')), { c: verge, is: scenery === 'desert' ? 'gravel' : 'grass' },
  ];
}
function vergeShare(r: number, g: number, b: number): number {
  const x = dry.r - base.r, y = dry.g - base.g, z = dry.b - base.b;
  const d = x * x + y * y + z * z;
  return d < 1e-9 ? 0 : Math.min(1, Math.max(0, ((r - base.r) * x + (g - base.g) * y + (b - base.b) * z) / d));
}
function nameOf(r: number, g: number, b: number, want = ''): string {
  let best = '?', d = Infinity;
  // The ground is somewhere between its green and its dry colour.
  verge.copy(base).lerp(dry, vergeShare(r, g, b));
  for (const { c, is } of palette) {
    const e = (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2;
    // Sand beside gravel is nearly one colour. Either name will do for it.
    if (is === want && e < 0.004) return want;
    if (e < d) { d = e; best = is; }
  }
  return d < 0.004 ? best : '?';
}

const failures: string[] = [];
console.log('SURFACES: drawn against driven, ' + POINTS + ' points a circuit\n');
console.log('circuit         tested   agree   differ   on an edge   nothing drawn');

for (const def of CIRCUITS) {
  const track = new TrackSpline(def);
  const world = buildWorldModel(track);
  paletteFor(def.id, def.scenery);
  const map = new SurfaceMap(track, world, pitLaneGeometry(def, track.length));
  const meshes = buildTrackMeshes(track, 'high', world);
  meshes.root.updateMatrixWorld(true);
  const ground: THREE.Mesh[] = [];
  meshes.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh
      && m.geometry.getAttribute('color')) ground.push(m);
  });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const rng = new Rng(77);
  let agree = 0, differ = 0, edge = 0, empty = 0, buried = 0;
  const examples: string[] = [];

  for (let n = 0; n < POINTS; n++) {
    const s = rng.next() * track.length;
    const half = track.widthAt(s) * 0.5;
    const side = rng.next() < 0.5 ? -1 : 1;
    const i = track.indexAt(s);
    // As far out as the game lets a car go, wall or no wall.
    const wall = (side > 0 ? world.containment.left : world.containment.right)[i];
    const reach = Math.min(BEYOND_M, wall > 0 ? wall - 0.5 : BEYOND_M);
    // Half the samples on the first four metres beyond the line, where it matters.
    const out = rng.next() < 0.5 ? -1.5 + rng.next() * 5.5 : rng.next() * reach;
    const lateral = side * (half + Math.min(out, reach));

    const mine = map.at(s, lateral);
    const near = [
      map.at(s, lateral + EDGE_M), map.at(s, lateral - EDGE_M),
      map.at(s + ROW_M, lateral), map.at(s - ROW_M, lateral),
    ];
    if (near.some((k) => DRAWN_AS[k] !== DRAWN_AS[mine])) { edge++; continue; }

    const nodeM = track.length / track.count;
    const f = s / nodeM, a = Math.floor(f) % track.count, b = (a + 1) % track.count, t = f - Math.floor(f);
    const x = (track.px[a] + track.nx[a] * lateral) * (1 - t) + (track.px[b] + track.nx[b] * lateral) * t;
    const z = (track.pz[a] + track.nz[a] * lateral) * (1 - t) + (track.pz[b] + track.nz[b] * lateral) * t;
    const y0 = track.elevationAt(s) + bankHeight(track.bankingAt(s), lateral, half);
    ray.set(new THREE.Vector3(x, y0 + SAME_GROUND_M, z), down);
    ray.far = SAME_GROUND_M * 2;
    let top: THREE.Intersection | null = null;
    let topY = -Infinity;
    const under = new Set<string>();
    for (const h of ray.intersectObjects(ground, false)) {
      // Walls, fences and posts stand up; the ground lies down.
      if (!h.face || Math.abs(h.face.normal.y) < 0.8) continue;
      if (h.point.y > y0 + 0.6) continue;
      const hc = (h.object as THREE.Mesh).geometry.getAttribute('color') as THREE.BufferAttribute;
      if (h.point.y > y0 - 0.6) under.add(nameOf(hc.getX(h.face.a), hc.getY(h.face.a), hc.getZ(h.face.a)));
      // Kerbs and paint are drawn over whatever they lie within a hair of.
      const y = h.point.y - ((h.object as THREE.Mesh).material as THREE.Material).polygonOffsetFactor * 0.004;
      if (!top || y > topY + 0.0005) { top = h; topY = y; }
    }
    if (!top || !top.face) { empty++; continue; }
    const col = (top.object as THREE.Mesh).geometry.getAttribute('color') as THREE.BufferAttribute;
    // The top of the pit wall, which no tyre stands on.
    if (new THREE.Color(col.getX(top.face.a), col.getY(top.face.a), col.getZ(top.face.a)).getHex() === 0xb6bbc1) { edge++; continue; }
    const drawn = nameOf(col.getX(top.face.a), col.getY(top.face.a), col.getZ(top.face.a), DRAWN_AS[mine]);
    // The pit road's edge stripes are painted flat in kerb white, and at Monaco
    // the matting of the kerb beside it is laid across the way out.
    if (drawn === DRAWN_AS[mine] || (mine === 'pitlane' && (drawn === 'curb' || drawn === 'astroturf'))) agree++;
    else if (under.has(DRAWN_AS[mine])) {
      // There, but the strip beside it is drawn a few centimetres too high.
      buried++;
      console.log(`    ${def.id} s=${s.toFixed(0)}: the ${mine} is drawn under the ${drawn}`);
    } else {
      differ++;
      if (examples.length < 4) {
        examples.push(`s=${s.toFixed(0)} ${(Math.abs(lateral) - half).toFixed(1)}m past the ${side > 0 ? 'left' : 'right'} line: drawn ${drawn}, driven ${mine}`);
      }
    }
  }
  meshes.dispose();
  const tested = agree + differ + buried;
  console.log(def.id.padEnd(14) + String(tested).padStart(8) + String(agree).padStart(8)
    + String(differ).padStart(9) + String(edge).padStart(13) + String(empty).padStart(16));
  for (const e of examples) console.log('    ' + e);
  if (differ > 0) failures.push(`${def.id}: ${differ} of ${tested} points are drawn as one thing and driven as another`);
  if (tested < POINTS * 0.5) failures.push(`${def.id}: only ${tested} points could be tested`);
}

// --- What each surface costs ------------------------------------------------

const env = { trackTempC: 35, airTempC: 22, wetness: 0, surfaceGrip: 1, airDensityRatio: 1, abrasion: 1 };
function coast(left: WheelSurface, right: WheelSurface, wetness = 0): { kph: number; sideM: number; mu: number } {
  const p = new VehiclePhysics(BASE_F1_SPEC, 'medium');
  p.placeAt(0, 0, 0, 50);
  p.setWheels(left, right, left, right);
  const c = {
    throttle: 0, brake: 0, steer: 0, drsRequested: false, ersMode: 'balanced' as const,
    gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false,
  };
  let mu = 0;
  for (let i = 0; i < 120; i++) { p.step(1 / 120, c, { ...env, wetness }); mu = p.surfaceGripNow; }
  return { kph: p.speedKph, sideM: p.position.x, mu };
}

console.log('\nOne second off the throttle from 180 km/h');
const rows: [string, WheelSurface, WheelSurface, number][] = [
  ['tarmac', 'track', 'track', 0], ['kerb', 'curb', 'curb', 0], ['matting', 'astroturf', 'astroturf', 0],
  ['matting, wet', 'astroturf', 'astroturf', 1], ['grass', 'grass', 'grass', 0],
  ['grass, wet', 'grass', 'grass', 1], ['gravel', 'gravel', 'gravel', 0],
  ['left wheels in gravel', 'gravel', 'track', 0], ['right wheels on grass', 'track', 'grass', 0],
];
const got = new Map<string, { kph: number; sideM: number; mu: number }>();
for (const [name, l, r, w] of rows) {
  const g = coast(l, r, w);
  got.set(name, g);
  console.log('  ' + name.padEnd(24) + g.kph.toFixed(0).padStart(4) + ' km/h   grip ' + g.mu.toFixed(2)
    + '   pulled ' + Math.abs(g.sideM).toFixed(2) + ' m ' + (g.sideM > 0.02 ? 'left' : g.sideM < -0.02 ? 'right' : ''));
}
const lost = got.get('tarmac')!.kph - got.get('gravel')!.kph;
if (lost < 20) failures.push(`gravel takes only ${lost.toFixed(0)} km/h more than tarmac in a second`);
if (got.get('left wheels in gravel')!.sideM < 0.3) failures.push('two wheels in the gravel do not pull the car towards it');
if (got.get('grass, wet')!.mu > got.get('grass')!.mu * 0.7) failures.push('wet grass is no more slippery than dry');

console.log(failures.length ? '\nFAILURES:\n  ' + failures.join('\n  ') : '\nPASS: every wheel is on what is drawn under it.');
if (failures.length) process.exitCode = 1;
