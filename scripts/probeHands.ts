import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { carPieces } from '../src/render/CarModel';
import { RACK_RATIO, WHEEL } from '../src/render/CockpitMesh';
import { ARM_BONES, armsGeometry, poseArms, reachFor, type Pressed, type Reach } from '../src/render/DriverArms';
import { buildWheelShapes } from '../src/render/SteeringWheel';
import { WHEEL_TILT, WHEEL_X, WHEEL_Y, WHEEL_Z } from '../src/render/CockpitMesh';
import { BUTTONS, PADDLE_HINGE } from '../src/render/WheelLayout';

/**
 * Do the driver's hands and arms pass through anything?
 *
 * Turns the wheel from full lock to full lock with the arms the game draws, and at every
 * step looks for points of the wheel, the tub, the legs and the other arm that are inside an
 * arm, and says how deep. It also checks that the gloves are holding the grips at all: a
 * hand that floats beside the wheel passes through nothing.
 *
 *   npm run probe:hands
 */

const LOCK = 0.42 * RACK_RATIO;
const STEPS = 11;
const CELL = 0.012;

interface Skin { p: Float32Array; n: Float32Array; seat: Uint8Array; left: Uint8Array; glove: Uint8Array }
const geometry = armsGeometry('high');
const rest = {
  p: geometry.attributes.position.array as Float32Array, n: geometry.attributes.normal.array as Float32Array,
  uv: geometry.attributes.uv.array as Float32Array,
  bone: geometry.attributes.skinIndex.array as Uint8Array, share: geometry.attributes.skinWeight.array as Uint8Array,
};
const COUNT = rest.p.length / 3, HALF = ARM_BONES / 2;
const matrices = Array.from({ length: ARM_BONES }, () => new THREE.Matrix4());

function pose(angle: number, pull: number, thumb: Reach | null = null): Skin {
  poseArms(matrices, WHEEL, angle, pull, pull, 0, thumb, thumb);
  const p = new Float32Array(COUNT * 3), n = new Float32Array(COUNT * 3);
  const seat = new Uint8Array(COUNT), left = new Uint8Array(COUNT), glove = new Uint8Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const x = rest.p[i * 3], y = rest.p[i * 3 + 1], z = rest.p[i * 3 + 2];
    const a = rest.n[i * 3], b = rest.n[i * 3 + 1], c = rest.n[i * 3 + 2];
    for (let k = 0; k < 4; k++) {
      const w = rest.share[i * 4 + k] / 255;
      if (!w) continue;
      const e = matrices[rest.bone[i * 4 + k]].elements;
      p[i * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
      p[i * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
      p[i * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      n[i * 3] += w * (e[0] * a + e[4] * b + e[8] * c);
      n[i * 3 + 1] += w * (e[1] * a + e[5] * b + e[9] * c);
      n[i * 3 + 2] += w * (e[2] * a + e[6] * b + e[10] * c);
    }
    seat[i] = rest.bone[i * 4] % HALF === HALF - 1 ? 1 : 0;
    left[i] = i >= COUNT / 2 ? 1 : 0;
    glove[i] = rest.uv[i * 2] < 0.5705 ? 1 : 0;
  }
  return { p, n, seat, left, glove };
}

/** Which of an arm's points are near a place. */
class Near {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly s: Skin, keep: (i: number) => boolean) {
    for (let i = 0; i < COUNT; i++) {
      if (!keep(i)) continue;
      const k = this.key(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]);
      const c = this.cells.get(k);
      if (c) c.push(i); else this.cells.set(k, [i]);
    }
  }
  private key(x: number, y: number, z: number, i = 0, j = 0, k = 0): number {
    return (Math.floor(x / CELL) + i + 512) * 1048576 + (Math.floor(y / CELL) + j + 512) * 1024 + Math.floor(z / CELL) + k + 512;
  }
  /** How far a point is under the surface: positive inside. -1 where the arm is nowhere near. */
  depth(x: number, y: number, z: number): number {
    const { p, n } = this.s;
    const found: [number, number][] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      for (const v of this.cells.get(this.key(x, y, z, i, j, k)) ?? []) {
        const dx = x - p[v * 3], dy = y - p[v * 3 + 1], dz = z - p[v * 3 + 2], d = dx * dx + dy * dy + dz * dz;
        found.push([d, -(dx * n[v * 3] + dy * n[v * 3 + 1] + dz * n[v * 3 + 2])]);
      }
    }
    if (found.length < 3) return -1;
    // Inside means inside by the three nearest: one alone may be round a corner.
    found.sort((a, b) => a[0] - b[0]);
    return Math.min(found[0][1], found[1][1], found[2][1]);
  }
}

function sampled(g: THREE.BufferGeometry, n: number): { at: THREE.Vector3; out: THREE.Vector3 }[] {
  let seed = 7;
  const s = new MeshSurfaceSampler(new THREE.Mesh(g));
  (s as unknown as { setRandomGenerator(f: () => number): void }).setRandomGenerator(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  s.build();
  return Array.from({ length: n }, () => { const at = new THREE.Vector3(), out = new THREE.Vector3(); s.sample(at, out); return { at, out }; });
}
const sample = (g: THREE.BufferGeometry, n: number): THREE.Vector3[] => sampled(g, n).map((s) => s.at);

const shapes = buildWheelShapes('high');
const onWheel = sample(shapes.body, 60000);
shapes.paddles.forEach((g, i) => onWheel.push(...sample(g, 4000).map((v) => v.add(new THREE.Vector3((i ? -1 : 1) * PADDLE_HINGE.x / 1000, PADDLE_HINGE.y / 1000, -PADDLE_HINGE.z / 1000)))));
const place = (angle: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(WHEEL_X, WHEEL_Y, WHEEL_Z)
  .multiply(new THREE.Matrix4().makeRotationX(WHEEL_TILT)).multiply(new THREE.Matrix4().makeRotationZ(angle));

const core = carPieces('l0', 'core');
const tub = ['bodywork', 'inlets and cockpit', 'Headrest'].flatMap((name) => {
  const g = core.find((c) => c.name === name);
  if (!g) throw new Error(`no ${name}`);
  // Only what is round the driver: the rest is two hundred thousand points of nothing.
  const p = g.geometry.attributes.position as THREE.BufferAttribute, keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    if ([0, 1, 2].some((k) => Math.abs(p.getX(i + k)) < 0.36 && p.getZ(i + k) > 0.1 && p.getZ(i + k) < 1.15 && p.getY(i + k) > 0.3)) {
      for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
    }
  }
  const near = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  return sample(near, name === 'Headrest' ? 12000 : 50000);
}).filter((v) => Math.abs(v.x) < 0.30 && v.z > 0.12 && v.z < 1.1);

let failed = 0;
const fail = (s: string): void => { failed++; console.log('  FAIL ' + s); };
const mm = (v: number): string => (v * 1000).toFixed(1).padStart(6);

console.log('How deep, in millimetres, each thing goes into the driver\'s arms\n');
console.log('  wheel at    wheel    tub  other arm   legs');
const LIMIT = { wheel: 0.0030, tub: 0.0060, other: 0.0040, legs: 0.0060 };
for (let i = -STEPS; i <= STEPS; i++) {
  const angle = LOCK * i / STEPS, s = pose(angle, 0), at = place(angle), v = new THREE.Vector3();
  const arms = new Near(s, (k) => !s.seat[k]);
  const right = new Near(s, (k) => !s.seat[k] && !s.left[k]);
  const worst = { wheel: [0, ''], tub: [0, ''], other: [0, ''], legs: [0, ''] } as Record<keyof typeof LIMIT, [number, string]>;
  const note = (k: keyof typeof LIMIT, d: number, x: number, y: number, z: number): void => {
    if (d > worst[k][0]) worst[k] = [d, `${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}`];
  };
  for (const w of onWheel) { v.copy(w).applyMatrix4(at); note('wheel', arms.depth(v.x, v.y, v.z), v.x, v.y, v.z); }
  for (const t of tub) note('tub', arms.depth(t.x, t.y, t.z), t.x, t.y, t.z);
  for (let k = 0; k < COUNT; k++) {
    const x = s.p[k * 3], y = s.p[k * 3 + 1], z = s.p[k * 3 + 2];
    if (s.seat[k]) note('legs', arms.depth(x, y, z), x, y, z);
    else if (s.left[k]) note('other', right.depth(x, y, z), x, y, z);
  }
  console.log(`  ${(angle * 180 / Math.PI).toFixed(0).padStart(5)} deg ${mm(worst.wheel[0])} ${mm(worst.tub[0])}     ${mm(worst.other[0])} ${mm(worst.legs[0])}`);
  for (const k of Object.keys(LIMIT) as (keyof typeof LIMIT)[]) {
    if (worst[k][0] > LIMIT[k]) fail(`${k}: ${mm(worst[k][0]).trim()}mm inside an arm at ${worst[k][1]}, wheel at ${(angle * 180 / Math.PI).toFixed(0)} degrees`);
  }
}

// ---- and they are holding it
{
  const s = pose(0, 0), v = new THREE.Vector3(), at = place(0);
  // The rubber where a hand goes: outside the plate, between the thumb and the little finger.
  const grip = sampled(shapes.body, 60000).filter((w) => Math.abs(w.at.x) > 0.112 && w.at.y > -0.045 && w.at.y < 0.045);
  // Glove over the rubber: from the grip outwards, is there a glove within a hand's thickness?
  const index = geometry.index!.array, tri: number[] = [];
  for (let k = 0; k < index.length; k += 3) if (s.glove[index[k]]) tri.push(index[k], index[k + 1], index[k + 2]);
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let covered = 0;
  const some = grip.filter((_, k) => k % Math.ceil(grip.length / 1500) === 0);
  for (const w of some) {
    ray.origin.copy(w.at).applyMatrix4(at); ray.direction.copy(w.out).transformDirection(at);
    for (let k = 0; k < tri.length; k += 3) {
      a.fromArray(s.p, tri[k] * 3);
      if (a.distanceToSquared(ray.origin) > 0.0025) continue;
      if (!ray.intersectTriangle(a, b.fromArray(s.p, tri[k + 1] * 3), c.fromArray(s.p, tri[k + 2] * 3), false, hit)) continue;
      if (hit.distanceTo(ray.origin) < 0.040) { covered++; break; }
    }
  }
  const share = covered / some.length;
  console.log(`\n  the gloves are round ${(share * 100).toFixed(0)}% of the grips`);
  if (share < 0.5) fail('the hands are not holding the wheel');

  // A pulled paddle: the finger goes with it, and not into the wheel.
  const pulled = pose(0, 1), arms = new Near(pulled, (k) => !pulled.seat[k]);
  let deep = 0, moved = 0;
  for (const w of onWheel.slice(0, 60000)) { v.copy(w).applyMatrix4(at); deep = Math.max(deep, arms.depth(v.x, v.y, v.z)); }
  for (let k = 0; k < COUNT; k++) moved = Math.max(moved, Math.hypot(pulled.p[k * 3] - s.p[k * 3], pulled.p[k * 3 + 1] - s.p[k * 3 + 1], pulled.p[k * 3 + 2] - s.p[k * 3 + 2]));
  console.log(`  a fingertip travels ${mm(moved).trim()}mm on the paddle and is ${mm(Math.max(0, deep)).trim()}mm into the wheel`);
  if (moved < 0.005) fail('no finger pulls the paddle');
  if (deep > 0.004) fail('a pulling finger goes into the wheel');
}
// ---- a thumb on every button it presses: on the cap, and not through the wheel on the way
console.log('\n  button   over the cap   on the cap   into the wheel   hand rolls');
{
  const back = place(0).invert(), v = new THREE.Vector3(), nearCap = 0.0035;
  for (const word of ['ERS', 'OT', 'R', 'PIT', '+1', '−1', 'BOX', 'OK', 'X·Z'] as Pressed[]) {
    const b = BUTTONS.find((x) => x.word === word)!, gap: number[] = [];
    let deep = 0;
    const down = reachFor(WHEEL, word, true);
    for (const t of [reachFor(WHEEL, word, false), down]) {
      const s = pose(0, 0, t);
      // The lowest glove over the middle of the cap, against the top of it.
      let low = Infinity;
      for (let k = 0; k < COUNT; k++) {
        if (!s.glove[k]) continue;
        v.set(s.p[k * 3], s.p[k * 3 + 1], s.p[k * 3 + 2]).applyMatrix4(back);
        // The wheel's own frame has the driver's left on +x and looks away from the driver.
        if (Math.hypot(-v.x - b.x / 1000, v.y - b.y / 1000) < nearCap) low = Math.min(low, -v.z - 0.006);
      }
      gap.push(low);
      const arms = new Near(s, (k) => !s.seat[k]);
      for (const w of onWheel) {
        // The cap goes in under the thumb: that is what a button is.
        if (Math.hypot(-w.x - b.x / 1000, w.y - b.y / 1000) < b.r / 1000 + 0.003) continue;
        deep = Math.max(deep, arms.depth(...v.copy(w).applyMatrix4(place(0)).toArray()));
      }
    }
    console.log(`  ${word.padEnd(6)} ${mm(gap[0])}       ${mm(gap[1])}        ${mm(deep)}          ${(Math.abs(down.roll) * 180 / Math.PI).toFixed(0)} deg`);
    if (!(gap[0] > 0.002)) fail(`${word}: the thumb is not over it before it presses`);
    if (!(gap[1] < 0.0015 && gap[1] > -0.004)) fail(`${word}: the thumb is ${mm(gap[1]).trim()}mm from the cap when it presses`);
    if (deep > 0.004) fail(`${word}: the hand goes ${mm(deep).trim()}mm into the wheel`);
  }
}
console.log(failed ? `\n${failed} failure(s)` : '\nNothing passes through anything.');
process.exit(failed ? 1 : 0);
