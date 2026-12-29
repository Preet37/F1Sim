/**
 * TRACKSIDE: does everything beside the road stand where it could stand?
 *
 * Builds what the renderer builds at every circuit and measures it. Nothing is
 * looked up in a layout list that a mesh could disagree with, except where the
 * list is the thing the mesh is made from.
 *
 *  1. FURNITURE. Nothing a car could reach is stood in front of the barrier: no
 *     marshal's platform, light mast, board or gantry leg on the gravel, the
 *     grass or the run-off.
 *  2. STANDS. No grandstand runs into another, into the barrier, a light mast, a
 *     marshal's post or a tree, and no ground comes up through its seats.
 *  3. PEOPLE. Those along the fence stand on their feet (there is no chair out
 *     there to sit on), and not inside one another.
 *  4. SIGNS. Nothing written is mirrored, upside down or stretched, a brand has
 *     a real length of barrier to itself, and a braking board is large enough
 *     and high enough to be read.
 *
 * Run: npm run probe:trackside   (WHERE=1 lists each thing it finds in front of a barrier)
 */
import * as THREE from 'three';
import { installCanvasStub } from './lib/domStub';
import type { Footprint, WorldModel } from '../src/track/WorldObstacles';
import type { TrackSpline as Track } from '../src/track/TrackSpline';

installCanvasStub();

const { CIRCUITS } = await import('../src/data/tracks/circuits');
const { TrackSpline } = await import('../src/track/TrackSpline');
const { buildWorldModel, footprintOf } = await import('../src/track/WorldObstacles');
const { pitLaneGeometry } = await import('../src/track/PitGeometry');
const { SurfaceMap } = await import('../src/race/SurfaceMap');
const { buildTrackMeshes } = await import('../src/render/TrackMesh');
const { standFloor } = await import('../src/render/Terraces');
const { FRONT_ROW_M, grandstandPreset } = await import('../src/render/Grandstands');
const { alongTheFence } = await import('../src/render/Crowd');
const { MarshalPosts } = await import('../src/render/MarshalPost');
const { FloodlightTowers } = await import('../src/render/FloodlightTowers');
const { buildStartGantry } = await import('../src/render/StartGantry');
const { RaceControlManager } = await import('../src/race/RaceControlManager');
const { lookOf } = await import('../src/data/tracks/looks');

/** Up to here a car, a wheel or a wing can hit it, metres over the ground it is on. */
const CAR_TALL_M = 1.4;
/** Millimetres of a post's own thickness are not a fault. */
const SLACK_M = 0.06;
/** People whose shoulders are nearer than this are inside one another. */
const SHOULDERS_M = 0.5;
/** A brand gets at least this much barrier before the next one, metres. */
const RUN_M = 24;
const STRETCH = 1.2;

const failures: string[] = [];

/** Two rectangles on the ground, by separating axes. */
function clash(a: Footprint, b: Footprint, gap = 0): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  const axes = (f: Footprint): [number, number][] => [[f.cos, -f.sin], [f.sin, f.cos]];
  for (const [ux, uz] of [...axes(a), ...axes(b)]) {
    const half = (f: Footprint): number => {
      const [p, q] = axes(f);
      return f.halfX * Math.abs(p[0] * ux + p[1] * uz) + f.halfZ * Math.abs(q[0] * ux + q[1] * uz);
    };
    if (Math.abs(dx * ux + dz * uz) > half(a) + half(b) + gap) return false;
  }
  return true;
}
const box = (x: number, z: number, half: number): Footprint => ({ x, z, cos: 1, sin: 0, halfX: half, halfZ: half });

/** Is a point on the road's side of the barrier of any stretch of road at that height? */
class Inside {
  private readonly bins = new Map<string, number[]>();
  /** Where the last find was. */
  why = '';
  constructor(private readonly track: Track, private readonly world: WorldModel, private readonly surface: InstanceType<typeof SurfaceMap>) {
    for (let i = 0; i < track.count; i++) {
      for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) {
        const k = `${Math.floor(track.px[i] / 30) + gx},${Math.floor(track.pz[i] / 30) + gz}`;
        const list = this.bins.get(k);
        if (list) list.push(i); else this.bins.set(k, [i]);
      }
    }
  }
  /** Is a point in plan on the road's side of a barrier? Whatever stands there stands on the run-off, or under it. */
  under(x: number, z: number): boolean {
    const t = this.track, half = (t.length / t.count) * 0.55;
    return (this.bins.get(`${Math.floor(x / 30)},${Math.floor(z / 30)}`) ?? []).some((i) => {
      const dx = x - t.px[i], dz = z - t.pz[i], lat = dx * t.nx[i] + dz * t.nz[i];
      const wall = (lat > 0 ? this.world.barrierOffsets.left : this.world.barrierOffsets.right)[i];
      return Math.abs(dx * t.tx[i] + dz * t.tz[i]) < half && wall > 0 && Math.abs(lat) < t.width[i] * 0.5 + wall;
    });
  }
  /** What is under a point that it stands on, or null if it is behind the barriers. */
  at(x: number, y: number, z: number): string | null {
    const t = this.track, half = (t.length / t.count) * 0.55;
    for (const i of this.bins.get(`${Math.floor(x / 30)},${Math.floor(z / 30)}`) ?? []) {
      const dx = x - t.px[i], dz = z - t.pz[i];
      if (Math.abs(dx * t.tx[i] + dz * t.tz[i]) > half) continue;
      const up = y - t.elevation[i];
      if (up > CAR_TALL_M + 0.6 || up < -0.3) continue;
      const lat = dx * t.nx[i] + dz * t.nz[i], off = Math.abs(lat) - t.width[i] * 0.5;
      const wall = (lat > 0 ? this.world.barrierOffsets.left : this.world.barrierOffsets.right)[i];
      if (wall > 0 ? off >= wall - SLACK_M : off > 9 || this.surface.at(t.dist[i], lat) !== 'gravel') continue;
      this.why = `s ${t.dist[i].toFixed(0)}, ${off.toFixed(2)} m off, barrier at ${wall.toFixed(2)}, ${up.toFixed(1)} up`;
      return this.surface.at(t.dist[i], lat);
    }
    return null;
  }
}

/** Every vertex of a mesh in the world, instance by instance. */
function each(mesh: THREE.Mesh, fn: (x: number, y: number, z: number, instance: number) => void): void {
  mesh.updateWorldMatrix(true, false);
  const pos = mesh.geometry.getAttribute('position'), v = new THREE.Vector3(), m = new THREE.Matrix4();
  const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
  for (let k = 0; k < (inst ? inst.count : 1); k++) {
    if (inst) { inst.getMatrixAt(k, m); m.premultiply(mesh.matrixWorld); } else m.copy(mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); fn(v.x, v.y, v.z, k); }
  }
}

/** Standing in front of the barrier: one entry for each object, found by the square metres it is in. */
function reachable(root: THREE.Object3D, inside: Inside, wanted: (m: THREE.Mesh) => boolean): Map<string, number> {
  const seen = new Set<string>(), out = new Map<string, number>();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !wanted(mesh)) return;
    each(mesh, (x, y, z, k) => {
      const on = inside.at(x, y, z);
      if (!on) return;
      const key = `${k}:${Math.round(x / 4)},${Math.round(z / 4)}`;
      if (process.env.WHERE && !seen.has(`${k}:near`)) console.log(`    ${mesh.name || 'mesh'} ${k} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}: ${inside.why}`);
      if (seen.has(key) || seen.has(`${k}:near`)) return;
      seen.add(key);
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) seen.add(`${k}:near`);
      out.set(on, (out.get(on) ?? 0) + 1);
    });
  });
  return out;
}

interface Written { mirrored: number; upended: number; stretched: number; worst: number; tall: number; low: number }

/** How a picture lies on a mesh: which way round, which way up, and pulled out of shape by how much. */
function reads(mesh: THREE.Mesh): Written | null {
  const mat = mesh.material as THREE.MeshStandardMaterial, img = mat.map?.image as { width?: number; height?: number } | undefined;
  const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv');
  if (!img?.width || !img.height || !uv || !mat.map) return null;
  const nor = mesh.geometry.getAttribute('normal'), idx = mesh.geometry.index, n = idx ? idx.count : pos.count;
  const out: Written = { mirrored: 0, upended: 0, stretched: 0, worst: 1, tall: 0, low: Infinity };
  mesh.updateWorldMatrix(true, false);
  const p = [0, 1, 2].map(() => new THREE.Vector3()), N = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i + 2 < n; i += 3) {
    const v = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
    v.forEach((q, k) => p[k].fromBufferAttribute(pos, q).applyMatrix4(mesh.matrixWorld));
    N.fromBufferAttribute(nor, v[0]).transformDirection(mesh.matrixWorld);
    // Only what faces the road: a lid or an edge has nothing on it to read.
    if (Math.abs(N.y) > 0.5) continue;
    right.crossVectors(up, N).normalize();
    const a = p.map((q) => [q.dot(right), q.y]), u = v.map((q) => [uv.getX(q) * mat.map!.repeat.x * img.width!, uv.getY(q) * mat.map!.repeat.y * img.height!]);
    const x1 = a[1][0] - a[0][0], y1 = a[1][1] - a[0][1], x2 = a[2][0] - a[0][0], y2 = a[2][1] - a[0][1], det = x1 * y2 - x2 * y1;
    if (Math.abs(det) < 0.004) continue;
    const d = (c: number, along: boolean): number => {
      const g1 = u[1][c] - u[0][c], g2 = u[2][c] - u[0][c];
      return along ? (g1 * y2 - g2 * y1) / det : (g2 * x1 - g1 * x2) / det;
    };
    const across = d(0, true), high = d(1, false);
    // A blank edge takes one colour from the picture.
    if (Math.abs(across) < 1e-3 || Math.abs(high) < 1e-3) continue;
    if (across < 0) out.mirrored++;
    if (high < 0) out.upended++;
    const pull = Math.max(Math.abs(across / high), Math.abs(high / across));
    out.worst = Math.max(out.worst, pull);
    if (pull > STRETCH) out.stretched++;
    out.tall = Math.max(out.tall, Math.max(...a.map((q) => q[1])) - Math.min(...a.map((q) => q[1])));
  }
  return out;
}

/**
 * The shortest length of barrier a brand has, where another brand follows it
 * without a gap. Every brand is a band of its own in the picture, so which one a
 * board has is how high up in it the board looks.
 */
function brandRun(root: THREE.Object3D): number {
  const mesh = root.getObjectByName('hoardings') as THREE.Mesh | undefined;
  // Two boards of 2.8 metres, before the boards had a name to be found by.
  if (!mesh) return 5.6;
  const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv');
  let least = Infinity, gone = 0, band = -1;
  let end: [number, number] = [NaN, NaN];
  for (let i = 0; i < pos.count; i += 6) {
    let lo = Infinity;
    for (let k = 0; k < 6; k++) lo = Math.min(lo, uv.getY(i + k));
    // The two ends of a length, whichever way round it was laid down.
    const a: [number, number] = [pos.getX(i), pos.getZ(i)], b: [number, number] = [pos.getX(i + 1), pos.getZ(i + 1)];
    const joined = Math.hypot(a[0] - end[0], a[1] - end[1]) < 0.3, row = Math.round(lo * 1e4);
    if (row !== band) {
      if (joined) least = Math.min(least, gone);
      gone = 0;
    }
    gone += Math.hypot(b[0] - a[0], b[1] - a[1]);
    band = row;
    end = b;
  }
  return least;
}

console.log('TRACKSIDE: what stands beside the road, and what is written on it\n');
console.log('circuit       in front of the barrier          stands  into:  stand wall post tree ground   sitting on nothing  overlapping   people, plants on run-off   brand run m');

for (const def of CIRCUITS) {
  const track = new TrackSpline(def), world = buildWorldModel(track), pit = pitLaneGeometry(def, track.length);
  const inside = new Inside(track, world, new SurfaceMap(track, world, pit));
  const fail = (what: string): void => { failures.push(`${def.id}: ${what}`); };

  const posts = new MarshalPosts(track, new RaceControlManager(track).marshalSectorCount, false, world);
  const masts = def.ambience === 'night' ? new FloodlightTowers(track, world) : null;
  const circuit = buildTrackMeshes(track, 'high', world), lights = buildStartGantry(track, world);

  // ----- 1. In front of the barrier ------------------------------------------
  const plain = (m: THREE.Mesh): boolean => {
    // What is put up beside the road has no colours of its own; the ground, the
    // walls and the scenery do. The fence and the boards hung on the wall are the wall.
    const g = m.geometry, mat = m.material as THREE.MeshStandardMaterial;
    return !g.getAttribute('color') && !g.getAttribute('aAlong') && !mat.transparent && !mat.vertexColors && m.name !== 'terrain-ground'
      && !(m as THREE.InstancedMesh).isInstancedMesh;
  };
  const front: string[] = [];
  let reach = 0;
  for (const [name, root, wanted] of [
    ['posts', posts.root, (m: THREE.Mesh) => m === posts.root.children[1]],
    ['masts', masts?.root, (m: THREE.Mesh) => m === masts!.root.children[0]],
    ['boards and gantry', circuit.root, plain], ['lights', lights.root, plain],
  ] as const) {
    if (!root) continue;
    const found = reachable(root, inside, wanted), n = [...found.values()].reduce((a, b) => a + b, 0);
    if (n === 0) continue;
    reach += n;
    front.push(`${n} ${name}`);
    fail(`${n} ${name} in front of the barrier (${[...found].map(([k, v]) => `${v} on ${k}`).join(', ')})`);
  }

  // ----- 2. Stands ------------------------------------------------------------
  const stands = world.scenery.filter((i) => i.kind === 'grandstand' || i.kind === 'mainstand'), feet = stands.map(footprintOf);
  const others = world.scenery.filter((i) => i.kind === 'building').map(footprintOf);
  let intoStand = 0, intoWall = 0, intoPost = 0, intoTree = 0, buried = 0;
  const at = (mesh: THREE.InstancedMesh): Footprint[] => {
    const m = new THREE.Matrix4();
    return Array.from({ length: mesh.count }, (_, k) => { mesh.getMatrixAt(k, m); return box(m.elements[12], m.elements[14], 1.05); });
  };
  const posted = [...at(posts.root.children[1] as THREE.InstancedMesh), ...(masts ? at(masts.root.children[0] as THREE.InstancedMesh) : [])];
  const trunks: { f: Footprint; crown: number }[] = world.scenery.filter((i) => i.kind === 'tree').map((i) => ({ f: footprintOf(i), crown: i.spanX / 2 }));
  circuit.root.traverse((o) => {
    if (o.name !== 'backdrop-trees') return;
    for (const f of at(o as THREE.InstancedMesh)) trunks.push({ f, crown: 1.5 });
  });
  feet.forEach((f, a) => {
    if (feet.some((g, b) => b > a && clash(f, g)) || others.some((g) => clash(f, g))) intoStand++;
    if (world.barrier.some((s) => clash(f, {
      x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2, ...((d) => ({ cos: (s.bz - s.az) / d, sin: (s.bx - s.ax) / d, halfX: 0.2, halfZ: d / 2 }))(Math.hypot(s.bx - s.ax, s.bz - s.az) || 1),
    }))) intoWall++;
    if (posted.some((g) => clash(f, g))) intoPost++;
    if (trunks.some((t) => clash(f, { ...t.f, halfX: 0.4, halfZ: 0.4 }, t.crown))) intoTree++;
    // Earth above a tread is earth above somebody's knees.
    const spec = grandstandPreset(stands[a].kind === 'mainstand' ? 'main' : 'trackside', 'high', 1), { floor } = standFloor(stands[a], circuit.groundAt);
    let up = false;
    for (let r = 0; r < spec.rows; r += 2) for (const w of [-0.48, -0.24, 0, 0.24, 0.48]) {
      const lx = r * spec.tread, lz = w * spec.width, s = stands[a];
      if (circuit.groundAt(s.x + f.cos * lx + f.sin * lz, s.z - f.sin * lx + f.cos * lz) > floor + FRONT_ROW_M + (r + 1) * spec.rise + 0.02) up = true;
    }
    if (up) buried++;
  });
  for (const [n, what] of [[intoStand, 'other stands or buildings'], [intoWall, 'the barrier'], [intoPost, 'a post or a mast'], [intoTree, 'a tree'], [buried, 'the ground']] as const) {
    if (n > 0) fail(`${n} of ${stands.length} stands run into ${what}`);
  }

  // ----- 3. People and plants --------------------------------------------------------------
  let sitting = 0, crowded = 0, astray = 0, plants = 0;
  circuit.root.traverse((o) => {
    if (/tree|palm|bush|shrub/.test(o.name) && (o as THREE.InstancedMesh).isInstancedMesh) for (const f of at(o as THREE.InstancedMesh)) if (inside.under(f.x, f.z)) plants++;
  });
  if (plants > 0) fail(`${plants} plants grow in front of a barrier`);
  if (def.scenery !== 'street') {
    const people = alongTheFence(track, world, circuit.groundAt, (x, z) => world.keepOut.clearOfBox(x, z, 1, 0, 0.5, 0.5, 6)
      && !feet.some((f) => clash(f, box(x, z, 1.5))), lookOf(def.id).stands.fans, def.scenery === 'desert' ? 0 : 0.5);
    sitting = people.filter((p) => !p.standing).length;
    const order = [...people].sort((p, q) => p.x - q.x);
    for (let i = 0; i < order.length; i++) for (let k = i + 1; k < order.length && order[k].x - order[i].x < SHOULDERS_M; k++) {
      if (Math.hypot(order[k].x - order[i].x, order[k].z - order[i].z) < SHOULDERS_M) { crowded++; break; }
    }
    const strays = people.filter((p) => inside.under(p.x, p.z)).length;
    astray += strays;
    if (strays > 0) fail(`${strays} of ${people.length} people along the fence stand in front of a barrier`);
    if (sitting > 0) fail(`${sitting} of ${people.length} people along the fence sit on nothing`);
    if (crowded > 0) fail(`${crowded} of ${people.length} people along the fence stand inside somebody else`);
  }

  // ----- 4. Signs -----------------------------------------------------------------
  let legible = 0;
  circuit.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!(mat.map as THREE.CanvasTexture | null)?.isCanvasTexture || mat.transparent || mat.alphaTest > 0 || !mesh.geometry.getAttribute('uv')) return;
    // Mapped by the world and not by hand: the houses and the ground.
    if (mesh.geometry.getAttribute('color')) return;
    const r = reads(mesh), name = mesh.name || `a sign ${r?.tall.toFixed(1)} m high`;
    if (!r) return;
    if (r.mirrored) fail(`${name}: ${r.mirrored} faces read backwards`);
    if (r.upended) fail(`${name}: ${r.upended} faces are upside down`);
    if (r.stretched) fail(`${name}: ${r.stretched} faces stretched, the worst ${r.worst.toFixed(2)} to 1`);
    if (mesh.name === 'brake-boards') legible = r.tall;
  });
  const slow = (def.corners ?? []).some((c) => track.targetSpeed[track.indexAt(c.s)] <= 52);
  if (slow && legible < 1.3) fail(`braking boards are ${legible ? legible.toFixed(2) : 'about 1.00'} m high`);
  const run = brandRun(circuit.root);
  if (run < RUN_M) fail(`a brand has only ${run.toFixed(1)} m of barrier before the next`);

  console.log(`${def.id.padEnd(13)} ${(front.join(', ') || (reach ? '' : 'nothing')).padEnd(33)}${String(stands.length).padStart(5)} ${String(intoStand).padStart(13)}${String(intoWall).padStart(5)}${String(intoPost).padStart(5)}${String(intoTree).padStart(5)}${String(buried).padStart(7)}${String(sitting).padStart(20)}${String(crowded).padStart(13)}${`${astray}, ${plants}`.padStart(27)}${run.toFixed(1).padStart(14)}`);
  posts.dispose(); masts?.dispose(); circuit.dispose(); lights.dispose();
}

if (failures.length) {
  console.log('\nFAILURES:');
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log('\nPASS: everything beside the road stands behind the barrier, clear of everything else, and can be read');
