/**
 * CONTACT: does a hit depend on where you were hit, and on nothing else?
 *
 * Two cars are run into each other in a handful of ways, each at eight compass
 * headings. Seen from inside either car the result has to be the same every
 * time. Then the shape of it: a tap behind the middle turns a car, a square one
 * does not, and left mirrors right.
 *
 * Run: npm run probe:contact
 */
import { VehiclePhysics } from '../src/physics/VehiclePhysics';
import { BASE_F1_SPEC } from '../src/physics/VehicleSpec';
import { makeCarContactHit, resolveCarContact } from '../src/physics/CarContact';

interface Case {
  name: string;
  /** Second car, in the first car's own frame: metres ahead, metres left, angle. */
  ahead: number; left: number; turn: number;
  /** Speeds along each car's own nose, and the second car's slide to its left. */
  va: number; vb: number; slideB: number;
}
const CASES: Case[] = [
  { name: 'square into the back', ahead: 5.5, left: 0, turn: 0, va: 60, vb: 54, slideB: 0 },
  { name: 'back right corner', ahead: 5.2, left: 1.0, turn: 0, va: 60, vb: 54, slideB: 0 },
  { name: 'back left corner', ahead: 5.2, left: -1.0, turn: 0, va: 60, vb: 54, slideB: 0 },
  { name: 'side by side, leaning', ahead: 0, left: 1.95, turn: 0, va: 60, vb: 60, slideB: -2 },
  { name: 'T-bone behind the middle', ahead: 2.0, left: 2.2, turn: -Math.PI / 2, va: 30, vb: 8, slideB: 0 },
];

interface Felt { yawA: number; yawB: number; fwdA: number; fwdB: number; sideA: number; sideB: number; sev: number }

function hit(c: Case, heading: number): Felt {
  const a = new VehiclePhysics(BASE_F1_SPEC, 'medium');
  const b = new VehiclePhysics(BASE_F1_SPEC, 'medium');
  const sin = Math.sin(heading), cos = Math.cos(heading);
  a.placeAt(100, 200, heading, c.va);
  // Forward is (sin, cos) and left is (cos, -sin).
  b.placeAt(100 + sin * c.ahead + cos * c.left, 200 + cos * c.ahead - sin * c.left, heading + c.turn, c.vb);
  const hb = heading + c.turn;
  b.velocity.x += Math.cos(hb) * c.slideB;
  b.velocity.y -= Math.sin(hb) * c.slideB;
  b.syncLocalVelocity();
  const h = makeCarContactHit();
  const touched = resolveCarContact(a, b, false, false, h);
  if (!touched) throw new Error(c.name + ': the cars never touched');
  return {
    yawA: a.yawRate, yawB: b.yawRate, fwdA: a.localVelX, fwdB: b.localVelX,
    sideA: a.localVelY, sideB: b.localVelY, sev: h.severity,
  };
}

const failures: string[] = [];
console.log('CONTACT: one hit, eight headings, as felt inside each car\n');
console.log('hit                          hitter turns   struck turns   struck speed   severity   spread');
const felt = new Map<string, Felt>();
for (const c of CASES) {
  const all: Felt[] = [];
  for (let k = 0; k < 8; k++) all.push(hit(c, (k / 8) * Math.PI * 2 + 0.2));
  let spread = 0;
  for (const key of Object.keys(all[0]) as (keyof Felt)[]) {
    const v = all.map((f) => f[key]);
    spread = Math.max(spread, Math.max(...v) - Math.min(...v));
  }
  const f = all[0];
  felt.set(c.name, f);
  const deg = (r: number): string => (r * 57.296).toFixed(1).padStart(9) + ' deg/s';
  console.log(c.name.padEnd(27) + deg(f.yawA) + deg(f.yawB) + (f.fwdB * 3.6).toFixed(0).padStart(10) + ' km/h'
    + f.sev.toFixed(2).padStart(10) + spread.toExponential(1).padStart(10));
  if (spread > 1e-6) failures.push(`${c.name}: the result changes with the compass by ${spread.toExponential(1)}`);
}

const sq = felt.get('square into the back')!;
if (Math.abs(sq.yawB) > 1e-9) failures.push('a square hit from behind turns the car');
const l = felt.get('back left corner')!, r = felt.get('back right corner')!;
if (Math.abs(l.yawB + r.yawB) > 1e-9) failures.push('left and right are not mirror images');
if (Math.abs(l.yawB) < 0.05) failures.push('a hit on a rear corner does not turn the car');
if (Math.abs(felt.get('side by side, leaning')!.yawB) > 1e-9) failures.push('leaning wheel to wheel turns a car');

console.log(failures.length ? '\nFAILURES:\n  ' + failures.join('\n  ') : '\nPASS: a hit is felt the same whichever way the road points.');
if (failures.length) process.exitCode = 1;
