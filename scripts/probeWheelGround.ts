/**
 * WHEELS ON THE GROUND: does any tyre or any part of the floor go into the road?
 *
 * Places a car every few metres of every circuit, across the road, on both
 * kerbs and on both verges, exactly as the renderer places it. Then it measures
 * the lowest line of each tyre, and the underside of the floor, against the
 * triangles that are drawn there.
 *
 *   RIGID   the four wheels and the floor fixed to the flat plate the car is on
 *   SPRUNG  each wheel, and the body, moved by `wheelGround` as springs move them
 *
 * A tyre rests on the highest thing under its tread, so what is measured is the
 * gap at that point: below zero it is in the ground, above zero it hangs.
 *
 * Run: npm run probe:wheelground
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from './lib/domStub';
import { RoadTriangles } from './lib/roadTriangles';

installCanvasStub();

const { CIRCUITS } = await import('../src/data/tracks/circuits');
const { TrackSpline } = await import('../src/track/TrackSpline');
const { buildWorldModel } = await import('../src/track/WorldObstacles');
const { pitLaneGeometry } = await import('../src/track/PitGeometry');
const { buildTrackMeshes, bankedCarGroundY, roadPoseUnderCar } = await import('../src/render/TrackMesh');
const { newSurfacePose } = await import('../src/render/CarAttitude');
const { carPartsForProbe } = await import('../src/render/CarMesh');
const { SurfaceMap } = await import('../src/race/SurfaceMap');
const { newWheelGround, wheelGround } = await import('../src/race/WheelGround');
const { Vec2 } = await import('../src/core/MathUtils');

/** The most a tyre may be in the ground, and over it. */
const UNDER_M = 0.005;
const OVER_M = 0.010;
const STEP_M = 6.1;
/**
 * On the grass and the gravel, and where a kerb folds inside a hairpin, one wheel
 * in this many may miss: strips of ground meet there at heights no rule describes.
 * On the road itself, none may.
 */
const STRAY = 200;
/** Hub distance, axle position and half a tyre: `WHEEL_FL`..`WHEEL_RR`, left = the driver's. */
const WHEELS = [[0.8, 1.8, 0.1625], [-0.8, 1.8, 0.1625], [0.78, -1.8, 0.2125], [-0.78, -1.8, 0.2125]];

const only = process.argv.slice(2);
const failures: string[] = [];
const strays: string[] = [];

/** The underside of the car, wheels left out: its lowest point in each 20 cm square. */
function underside(): [number, number, number][] {
  const low = new Map<string, [number, number, number]>();
  for (const part of carPartsForProbe('high')) {
    const pos = part.geometry.getAttribute('position');
    if (/wheel|tyre|band|disc|upright|shadow/i.test(part.name)) continue;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y > 0.07) continue;
      const key = Math.round(x * 5) + ',' + Math.round(z * 5);
      const have = low.get(key);
      if (!have || y < have[1]) low.set(key, [x, y, z]);
    }
  }
  return [...low.values()];
}
const under = underside();
const lowest = under.reduce((m, p) => Math.min(m, p[1]), 1);
console.log(`the underside of the car: ${under.length} points, lowest ${(lowest * 1000).toFixed(0)}mm over the plate\n`);

console.log('                             cars   RIGID in / over / floor in   SPRUNG in / over / floor in');
for (const def of CIRCUITS) {
  if (only.length && !only.includes(def.id)) continue;
  const track = new TrackSpline(def);
  const world = buildWorldModel(track);
  const pit = pitLaneGeometry(def, track.length);
  const map = new SurfaceMap(track, world, pit);
  const meshes = buildTrackMeshes(track, 'high', world);
  meshes.root.updateMatrixWorld(true);
  const ground: RoadTriangles[] = [];
  /** Hills and scenery, which have no business on the road at all. */
  const scenery: RoadTriangles[] = [];
  const around = meshes.root.children.filter((c) => c.name === 'surroundings');
  const isScenery = (o: THREE.Object3D): boolean => {
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (around.includes(q)) return true;
    return false;
  };
  meshes.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return;
    if (!m.geometry.getAttribute('color')) return;
    // The hills on the skyline go along with the camera and are never this near.
    if (m.name === 'horizon') return;
    // Paint is a skin on the road, not something a tyre climbs.
    if ((m.material as THREE.Material).polygonOffsetFactor === -2) return;
    (isScenery(m) ? scenery : ground).push(new RoadTriangles(m));
  });

  const pose = newSurfacePose();
  const travel = newWheelGround();
  const at = new Vec2();
  const hits: number[] = [];
  const euler = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  const roadY = (s: number, l: number): number => bankedCarGroundY(track, s, l);

  /** Height of the drawn ground at a point, or null where nothing or two roads are drawn. */
  const drawnAt = (x: number, z: number, near: number): number | null => {
    let top: number | null = null;
    for (const g of ground) {
      for (const y of g.heightsAt(x, z, hits)) {
        if (Math.abs(y - near) > 0.25) continue;
        if (top === null || y > top) top = y;
      }
    }
    return top;
  };

  for (const place of ['road', 'kerb', 'verge'] as const) {
    let cars = 0;
    const worst = { rigidIn: 0, rigidOver: 0, rigidFloor: 0, in: 0, over: 0, floor: 0 };
    let where = '', floorAt = '', bad = 0, scraped = 0, inTheWay = 0, wayAt = '';
    for (let s = 1.3; s < track.length; s += STEP_M) {
      const half = track.widthAt(s) * 0.5;
      const i = track.indexAt(s);
      for (const side of [-1, 1]) {
        // As far out as the game lets a car go. The barriers of the plan have a gap where one road crosses another.
        const wall = (side > 0 ? world.containment.left : world.containment.right)[i];
        const offsets = place === 'road' ? [0.15, 0.55, 0.8] : place === 'kerb' ? [-0.8, -0.3, 0.2] : [1.5, 4];
        for (const o of offsets) {
          const lateral = side * (place === 'road' ? o * (half - 1.1) : half + o);
          if (place !== 'road' && wall > 0 && Math.abs(lateral) - half > wall - 1.4) continue;
          if (place === 'kerb' && map.at(s, side * (half + 0.4)) !== 'curb') continue;
          // The pit road is laid over whatever is beside the lap.
          if (place !== 'road' && lateral * pit.sign > 0 && pit.covers(s)) continue;
          // A car is rarely quite square to the road.
          const heading = track.headingAt(s) + side * 0.04;
          track.toWorld(s, lateral, at);
          const x0 = at.x, z0 = at.y;
          roadPoseUnderCar(track, s, lateral, heading, pose);
          const y0 = bankedCarGroundY(track, s, lateral) + pose.lift;
          wheelGround(track, map, roadY, s, lateral, heading,
            { y: y0, pitch: pose.pitch, roll: pose.roll }, travel);
          matrix.makeRotationFromEuler(euler.set(pose.pitch, heading, pose.roll, 'YXZ'));
          const m = matrix.elements;
          cars++;
          if (place === 'road' && scenery.some((g) => g.heightsAt(x0, z0, hits).some((y) => y > y0 + 0.02 && y < y0 + 2))) {
            inTheWay++;
            wayAt ||= `s=${s.toFixed(0)} ${lateral.toFixed(1)}`;
          }
          for (let w = 0; w < 4; w++) {
            const [hub, z, tread] = WHEELS[w];
            let gap = Infinity;
            for (let k = 0; k <= 12; k++) {
              const lx = hub + tread * (k / 6 - 1);
              const wx = x0 + m[0] * lx + m[8] * z;
              const wy = y0 + m[1] * lx + m[9] * z;
              const wz = z0 + m[2] * lx + m[10] * z;
              const y = drawnAt(wx, wz, wy);
              if (y !== null) gap = Math.min(gap, wy - y);
            }
            if (gap === Infinity) continue;
            const sprung = gap + travel.travelM[w] * m[5];
            worst.rigidIn = Math.max(worst.rigidIn, -gap);
            worst.rigidOver = Math.max(worst.rigidOver, gap);
            if (sprung < -UNDER_M || sprung > OVER_M) bad++;
            if (-sprung > worst.in || sprung > worst.over) where = `s=${s.toFixed(0)} ${lateral.toFixed(1)} w${w}`;
            worst.in = Math.max(worst.in, -sprung);
            worst.over = Math.max(worst.over, sprung);
          }
          const sunk = (heave: number): number => {
            let deep = 0;
            for (const [lx, ly, lz] of under) {
              const y1 = m[1] * lx + m[5] * ly + m[9] * lz;
              const y = drawnAt(x0 + m[0] * lx + m[4] * ly + m[8] * lz, z0 + m[2] * lx + m[6] * ly + m[10] * lz, y0 + y1);
              if (y !== null) deep = Math.max(deep, y - y0 - y1 - heave);
            }
            return deep;
          };
          worst.rigidFloor = Math.max(worst.rigidFloor, sunk(0));
          matrix.makeRotationFromEuler(euler.set(pose.pitch + travel.pitchRad, heading, pose.roll + travel.rollRad, 'YXZ'));
          const floorIn = sunk(travel.heaveM);
          if (floorIn > UNDER_M) scraped++;
          if (floorIn > worst.floor) { worst.floor = floorIn; floorAt = `s=${s.toFixed(0)} ${lateral.toFixed(1)}`; }
        }
      }
    }
    const mm = (v: number): string => (v * 1000).toFixed(0).padStart(4) + 'mm';
    console.log(def.id.padEnd(14) + place.padEnd(7) + String(cars).padStart(12) + '    ' +
      mm(worst.rigidIn) + mm(worst.rigidOver).padStart(8) + mm(worst.rigidFloor).padStart(8) + '         ' +
      mm(worst.in) + mm(worst.over).padStart(8) + mm(worst.floor).padStart(8));
    const allowed = place === 'road' ? 0 : Math.ceil(cars * 4 / STRAY);
    if (bad) (bad > allowed ? failures : strays).push(`${def.id} ${place}: ${bad} of ${cars * 4} wheels off the ground, worst ${mm(worst.in).trim()} in, ${mm(worst.over).trim()} over (${where})`);
    if (inTheWay) failures.push(`${def.id} ${place}: a hill or other scenery is drawn over the road at ${inTheWay} places, first ${wayAt}`);
    if (scraped) (scraped > allowed / 4 ? failures : strays).push(`${def.id} ${place}: the floor is in the ground ${scraped} times of ${cars}, worst ${mm(worst.floor).trim()} (${floorAt})`);
  }
}

// The numbers are worth nothing until the picture is drawn from them.
if (!/wheelGround\(/.test(readFileSync(new URL('../src/render/Renderer.ts', import.meta.url), 'utf8'))) {
  failures.push('the renderer still draws the wheels RIGID: it does not call wheelGround');
}

if (strays.length) console.log('\nstrays\n  ' + strays.join('\n  '));
console.log(failures.length ? '\nFAIL\n  ' + failures.join('\n  ') : '\nPASS');
process.exit(failures.length ? 1 : 0);
