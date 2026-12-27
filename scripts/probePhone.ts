/**
 * Steering by tilting a phone, and the two pedals under a thumb.
 *
 * A phone is held in one of four ways round and at any lean, then turned like a
 * steering wheel by a known angle. What a browser reports for that is worked out
 * here from the rotation itself, and the game has to read the same angle back.
 *
 *   npm run probe:phone
 */
import * as THREE from 'three';
import type { VehicleControls } from '../src/physics/VehiclePhysics';
import { InputController, phoneTurnDeg } from '../src/input/InputController';

let failed = 0;
function check(ok: boolean, line: string): void {
  console.log((ok ? '  ok    ' : '  WRONG ') + line);
  if (!ok) failed++;
}

const DEG = Math.PI / 180;

/** The browser's beta and gamma for a phone whose axes are the columns of `m`: R = Rz(alpha) Rx(beta) Ry(gamma). */
function reported(m: THREE.Matrix4): { beta: number; gamma: number } {
  // World up along the phone's own axes is the bottom row.
  const x = m.elements[2], y = m.elements[6], z = m.elements[10];
  if (Math.abs(z) < 1e-9 && Math.abs(x) < 1e-9) return { beta: y > 0 ? 90 : -90, gamma: 0 };
  // Gamma stays inside a quarter turn, so a phone facing down is a beta past ninety.
  const s = z < 0 ? -1 : 1;
  return { beta: Math.atan2(y, s * Math.hypot(x, z)) / DEG, gamma: Math.atan(-x / z) / DEG };
}

/** Held with the screen `way` degrees round, leaning back `lean` from upright, turned `turn` clockwise. */
function held(way: number, lean: number, turn: number): { beta: number; gamma: number } {
  // The player looks along +y. The screen faces them; leaning lays it back towards flat.
  const m = new THREE.Matrix4()
    .multiply(new THREE.Matrix4().makeRotationX((90 - lean) * DEG))
    .multiply(new THREE.Matrix4().makeRotationZ((way - turn) * DEG));
  return reported(m);
}

console.log('Turning the phone like a wheel');
for (const way of [0, 90, 270]) {
  for (const lean of [0, 25, 50, 70]) {
    let worst = 0, wrongWay = 0;
    for (const turn of [-40, -25, -10, -3, 0, 3, 10, 25, 40]) {
      const { beta, gamma } = held(way, lean, turn);
      const got = phoneTurnDeg(beta, gamma, way);
      // Lying back, part of the turn is about the vertical and nothing can feel it.
      const want = Math.asin(Math.sin(turn * DEG) * Math.cos(lean * DEG)) / DEG;
      worst = Math.max(worst, Math.abs(got - want));
      if (turn !== 0 && Math.sign(got) !== Math.sign(turn)) wrongWay++;
    }
    check(worst < 0.01 && wrongWay === 0,
      `${way === 0 ? 'upright' : way === 90 ? 'on its left side' : 'on its right side'}, leaning back ${lean}: within ${worst.toFixed(3)} degrees`);
  }
}
{
  const rock = [0, 20, 40, 60].map((lean) => { const h = held(90, lean, 0); return phoneTurnDeg(h.beta, h.gamma, 90); });
  check(Math.max(...rock.map(Math.abs)) < 0.01, 'leaning it back and forth does not steer');
}

console.log('\nThe pedals');
{
  const c = new InputController();
  const out = { throttle: 0, brake: 0, steer: 0 } as unknown as VehicleControls;
  const priv = c as unknown as { touches: Map<number, object> };
  const pedal = (role: string, slide: number): number => {
    priv.touches.clear();
    priv.touches.set(1, { id: 1, role, startX: 700, startY: 300, x: 700, y: 300 + slide });
    for (let i = 0; i < 120; i++) c.update(1 / 60, out, 30, 1, 1);
    return role === 'brake' ? c.targetBrake : c.targetThrottle;
  };
  for (const role of ['throttle', 'brake']) {
    const at = [-60, 0, 10, 40, 59, 80, 120].map((d) => pedal(role, d));
    check(at[0] === 1 && at[1] === 1 && at[2] === 1, `${role}: pressing it is all of it, wherever the thumb lands`);
    check(at[2] > at[3] && at[3] > at[4] && at[4] > at[5] && at[6] === 0 && Math.abs(at[4] - 0.5) < 0.01,
      `${role}: sliding down lets it off (${at.map((v) => v.toFixed(2)).join(' ')})`);
  }
}

console.log(failed ? `\n${failed} WRONG` : '\nPHONE OK');
process.exit(failed ? 1 : 0);
