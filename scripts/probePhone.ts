/**
 * Playing on a phone: steering by turning it, the two pedals under the thumbs,
 * and the brake that becomes reverse.
 *
 * A phone is held in one of four ways round and at any lean, then turned like a
 * steering wheel by a known angle. What a browser reports for that is worked out
 * here from the rotation itself, and the game has to read the same angle back.
 *
 * The rest goes through the real listeners: a stand-in window hands the controller
 * the touches, keys and sensor readings a browser would, and a real race engine
 * says when the brake may back the car up.
 *
 *   npm run probe:phone
 */
import * as THREE from 'three';
import { PHYSICS_DT } from '../src/core/SimClock';
import { CIRCUITS } from '../src/data/tracks/circuits';
import { AID_PRESETS } from '../src/physics/DriverAids';
import type { VehicleControls } from '../src/physics/VehiclePhysics';
import { InputController, phoneTurnDeg } from '../src/input/InputController';
import { touchPads, touchRole, type TouchSteering } from '../src/input/TouchPads';
import { RaceEngine } from '../src/race/RaceEngine';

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

// ---------------------------------------------------------------------------
// A phone, as far as the controller can tell
// ---------------------------------------------------------------------------

type Listener = (e: unknown) => void;
type Permission = 'none needed' | 'not asked' | 'granted' | 'denied';

let pads: unknown[] = [];

/** One phone and the controller that is reading it. */
class Phone {
  readonly input = new InputController();
  readonly out = {
    throttle: 0, brake: 0, steer: 0, drsRequested: false, ersMode: 'balanced',
    gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false,
  } as VehicleControls;
  private readonly onWindow = new Map<string, Set<Listener>>();
  private readonly onGlass = new Map<string, Listener>();
  private fingers = 0;

  constructor(readonly w = 844, readonly h = 390, public permission: Permission = 'none needed', private readonly way = 90) {
    const g = globalThis as Record<string, unknown>;
    pads = [];
    const asks = permission === 'none needed' ? {} : {
      // An iPhone: throws outside a tap until its owner has answered.
      requestPermission: async (): Promise<string> => {
        if (this.permission === 'not asked') throw new Error('needs a tap');
        return this.permission;
      },
    };
    g.window = {
      innerWidth: w, innerHeight: h, ontouchstart: null, DeviceOrientationEvent: asks,
      screen: { orientation: { angle: way } },
      matchMedia: () => ({ matches: true }),
      addEventListener: (type: string, fn: Listener) => {
        this.onWindow.set(type, (this.onWindow.get(type) ?? new Set()).add(fn));
      },
      removeEventListener: (type: string, fn: Listener) => { this.onWindow.get(type)?.delete(fn); },
    };
    Object.defineProperty(g, 'navigator', { value: { maxTouchPoints: 5, getGamepads: () => pads }, configurable: true });
    this.input.attach({
      clientWidth: w, clientHeight: h,
      addEventListener: (type: string, fn: Listener) => { this.onGlass.set(type, fn); },
      removeEventListener: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    } as unknown as HTMLElement);
  }

  fire(type: string, e: object): void { for (const fn of this.onWindow.get(type) ?? []) fn(e); }
  /** A sensor reading for the phone turned this far, or an empty one. */
  turn(deg: number | null): void {
    this.fire('deviceorientation', deg === null ? { alpha: null, beta: null, gamma: null } : held(this.way, 30, deg));
  }
  key(type: 'keydown' | 'keyup', key: string): void {
    this.fire(type, { key, code: key, timeStamp: 0, target: { tagName: 'DIV' }, preventDefault: () => {} });
  }
  /** A thumb goes down, and the function that lifts it again. */
  press(x: number, y: number): () => void {
    const e = { preventDefault: () => {}, changedTouches: [{ identifier: ++this.fingers, clientX: x, clientY: y }] };
    this.fire('pointerdown', { pointerType: 'touch' });
    this.onGlass.get('touchstart')!(e);
    return () => this.onGlass.get('touchend')!(e);
  }
  pedal(which: 'brake' | 'throttle'): () => void {
    const r = this.input.pads[which];
    return this.press(r.x + r.w / 2, r.y + r.h / 2);
  }
  run(seconds: number, speedMs = 30): void {
    for (let t = 0; t < seconds; t += 1 / 60) this.input.update(1 / 60, this.out, speedMs, 1, 1);
  }
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** A standard pad with its left trigger pressed this far. */
function padBraking(brake: number): unknown {
  return {
    id: 'Standard pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 6 ? brake : 0, pressed: i === 6 && brake > 0.5, touched: false })),
  };
}

async function sensor(): Promise<void> {
  console.log('\nWho is steering');
  let p = new Phone();
  await settle();
  check(p.input.touchSteering === 'turn' && !p.input.tiltEnabled && p.input.pads.stick !== null,
    'turning the phone is what it wants, and the thumb stick is what it has until the phone answers');
  p.turn(null);
  check(!p.input.tiltEnabled, 'an empty reading is not a sensor');
  p.turn(15);
  check(p.input.tiltEnabled && p.input.lastSource === 'tilt' && p.input.pads.stick === null, 'a real reading is');
  p.turn(0); p.run(0.1);
  check(Math.abs(p.out.steer) < 1e-6, 'level is straight ahead, however it was held at the first reading');
  p.turn(15); p.run(0.1);
  const right = p.out.steer;
  p.turn(-15); p.run(0.1);
  check(right > 0.1 && Math.abs(p.out.steer + right) < 0.01, `turned right it steers right, and left the same (${right.toFixed(2)}, ${p.out.steer.toFixed(2)})`);

  p.key('keydown', 'ArrowUp'); p.turn(-25); p.key('keyup', 'ArrowUp'); p.turn(-25); p.run(1);
  check(p.input.lastSource === 'keyboard' && !p.input.showTouchOverlay && p.out.steer === 0,
    'with a keyboard in use the sensor does not steer, or bring the pads back');
  p.fire('gamepadconnected', {});
  p.turn(-25); p.run(1);
  check(p.input.lastSource === 'gamepad' && p.out.steer === 0, 'nor with a pad');
  p.pedal('throttle')(); p.turn(-25); p.run(0.1);
  check(p.input.lastSource === 'tilt' && p.out.steer < -0.5, 'and a thumb on the glass gives the phone the wheel again');

  p.input.touchSteering = 'stick';
  p.turn(-25); p.run(1);
  check(p.input.lastSource === 'touch' && p.out.steer === 0 && p.input.pads.stick !== null, 'choosing the thumb stick stops it');

  p = new Phone();
  await settle();
  const lift = p.pedal('throttle');
  p.turn(5);
  check(!p.input.tiltEnabled, 'the pedals do not move from under a thumb that is on one');
  lift(); p.turn(5);
  check(p.input.tiltEnabled, 'they do once it has gone');

  p = new Phone(844, 390, 'not asked');
  await settle();
  p.turn(20);
  check(p.input.tiltNeedsAsking && !p.input.tiltEnabled, 'a phone that wants its owner asked is not listened to before');
  p.permission = 'granted';
  const yes = await p.input.askForTilt();
  p.turn(20);
  check(yes && !p.input.tiltNeedsAsking && p.input.tiltEnabled, 'and is after a yes');
  p = new Phone(844, 390, 'not asked');
  await settle();
  p.permission = 'denied';
  const no = await p.input.askForTilt();
  p.turn(20);
  const off = p.press(60, 300);
  (p as unknown as { onGlass: Map<string, Listener> }).onGlass.get('touchmove')!(
    { preventDefault: () => {}, changedTouches: [{ identifier: 1, clientX: 160, clientY: 300 }] });
  p.run(1);
  check(!no && !p.input.tiltEnabled && p.out.steer > 0.8, 'after a no the thumb stick steers, with nothing to set');
  off();
}

function zones(): void {
  console.log('\nThe pads answer where they are drawn');
  const screens = [[844, 390], [667, 375], [932, 430], [568, 320], [640, 360], [667, 331], [390, 844], [360, 640], [320, 568], [1024, 768], [820, 1180]] as const;
  for (const steering of ['turn', 'stick'] as TouchSteering[]) {
    let wrong = 0, overlap = 0, inTheWay = 0, points = 0;
    for (const [w, h] of screens) {
      // A notch is on the short side of a phone, and no phone this narrow has one.
      const notch = h > w ? { l: 0, r: 0, t: 47, b: 34 } : { l: 47, r: 47, t: 0, b: 21 };
      for (const safe of [{ l: 0, r: 0, t: 0, b: 0 }, ...(Math.max(w, h) >= 640 ? [notch] : [])]) {
        const pads = touchPads(steering, w, h, safe);
        const drawn = [['brake', pads.brake], ['throttle', pads.throttle], ...(pads.stick ? [['steer', pads.stick] as const] : [])] as const;
        for (const [role, r] of drawn) {
          for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) {
            points++;
            if (touchRole(pads, r.x + r.w * a / 10, r.y + r.h * b / 10, w, h) !== role) wrong++;
          }
          if (r.x < safe.l || r.y < safe.t || r.x + r.w > w - safe.r || r.y + r.h > h - safe.b) wrong++;
          for (const [, o] of drawn) if (o !== r && r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h) overlap++;
          // The car in the chase view is a quarter of the picture's height either side of the middle.
          if (w > h && r.x < w / 2 + h * 0.26 && r.x + r.w > w / 2 - h * 0.26) inTheWay++;
        }
        // The edge of the glass beside a pedal is that pedal.
        if (touchRole(pads, w - 1, h - 1, w, h) !== 'throttle') wrong++;
        if (touchRole(pads, 1, h - 1, w, h) !== (steering === 'turn' ? 'brake' : 'steer')) wrong++;
        if (touchRole(pads, w / 2, h * 0.3, w, h) !== 'none') wrong++;
      }
    }
    check(wrong === 0, `${steering}: ${points} points on ${screens.length} screens, with and without a notch`);
    check(overlap === 0, `${steering}: no pad on another`);
    check(inTheWay === 0, `${steering}: none in front of the car on a phone held sideways`);
  }
  const p = new Phone();
  p.turn(0);
  check(p.input.pads.brake.x < 844 / 2 && p.input.pads.throttle.x > 844 / 2, 'turning the phone: brake on the left, throttle on the right');
  p.input.touchSteering = 'stick';
  check(p.input.pads.brake.x > 844 / 2 && p.input.pads.throttle.x > p.input.pads.brake.x, 'thumb stick: both on the right, throttle outside');
}

/** A car alone on the road, driven through the glass. */
function race(kind: 'race' | 'practice', standingStart: boolean, pitLaneStart: boolean): { e: RaceEngine; p: Phone; go: (s: number) => void; along: () => number } {
  const e = new RaceEngine(CIRCUITS.find((c) => c.id === 'silverstone')!, {
    kind, name: 'Phone probe', durationS: kind === 'race' ? 0 : 3600, laps: kind === 'race' ? 20 : 0,
    playerIndex: 0, standingStart, pitLaneStart, seed: 24601,
  });
  for (const car of e.cars) if (car !== e.playerCar) car.eliminated = true;
  e.playerAids = AID_PRESETS.rookie.aids;
  const p = new Phone();
  p.turn(0);
  const car = e.playerCar!;
  const go = (s: number): void => {
    for (let t = 0; t < s; t += 1 / 60) {
      p.input.mayReverse = e.playerMayReverse;
      p.input.update(1 / 60, e.playerControls, car.physics.speedMs, 1, 1);
      for (let k = 0; k < Math.round(1 / 60 / PHYSICS_DT); k++) e.step();
    }
  };
  return { e, p, go, along: () => car.physics.localVelX };
}

function reverse(): void {
  console.log('\nThe brake, held once the car has stopped');
  {
    const { e, p, go, along } = race('race', true, false);
    const car = e.playerCar!;
    const s0 = car.s;
    let lift = p.pedal('brake');
    let asked = 0;
    for (let i = 0; i < 40 && !e.started; i++) { go(0.5); if (e.playerControls.reverse) asked++; }
    check(e.started && asked === 0 && Math.abs(car.s - s0) < 0.01, 'on the grid it does nothing');
    go(2);
    check(Math.abs(car.s - s0) < 0.2 && !e.playerControls.reverse, 'and nothing when the lights go out over a brake that is still down');
    lift(); go(0.1);
    lift = p.pedal('brake'); go(1.5);
    check(e.playerControls.reverse && along() < -1, `pressed again it backs the car up (${along().toFixed(1)} m/s)`);
    lift(); go(0.1);
    check(!e.playerControls.reverse, 'until it is let go');

    lift = p.pedal('throttle'); go(4); lift();
    const fast = car.physics.speedMs;
    lift = p.pedal('brake');
    let t = 0;
    while (car.physics.speedMs > 0.5 && t < 8) { go(1 / 60); t += 1 / 60; if (e.playerControls.reverse) asked++; }
    const stop = car.s;
    go(0.3);
    check(fast > 20 && asked === 0 && !e.playerControls.reverse && Math.abs(car.s - stop) < 0.3,
      `braked from ${(fast * 3.6).toFixed(0)} km/h, the car stands still first`);
    let wait = 0.3;
    while (!e.playerControls.reverse && wait < 2) { go(1 / 60); wait += 1 / 60; }
    check(wait > 0.35 && wait < 0.7, `and reverses after ${wait.toFixed(2)} s`);
    go(1.5);
    const back = along();
    go(1.5);
    check(back < -1.5 && along() < back, `it keeps going, and does not brake itself (${back.toFixed(1)}, then ${along().toFixed(1)} m/s)`);
    const go2 = p.pedal('throttle'); go(0.1);
    check(!e.playerControls.reverse, 'touching the throttle ends it');
    go2(); lift(); go(0.1);
    const rolling = along();
    lift = p.pedal('brake'); go(0.35);
    check(rolling < -4 && along() > rolling + 2, `the brake stops a car that is rolling back (${rolling.toFixed(1)}, then ${along().toFixed(1)} m/s)`);
    lift(); go(2);

    p.key('keydown', 'ArrowDown'); go(3);
    const keyed = along();
    p.key('keyup', 'ArrowDown'); go(3);
    check(keyed < -4, `the Down key backs it up as steadily (${keyed.toFixed(1)} m/s)`);

    // Brief stop: lifted within the moment, nothing happens.
    lift = p.pedal('throttle'); go(3); lift();
    lift = p.pedal('brake');
    while (car.physics.speedMs > 0.5) go(1 / 60);
    go(0.2); lift(); go(0.5);
    check(!e.playerControls.reverse && along() > -0.2, 'an ordinary stop does not roll back');

    // Something else has the car.
    car.inPitBox = true;
    p.input.mayReverse = e.playerMayReverse;
    const crew = p.pedal('brake'); p.run(1, 0);
    const inBox = p.out.reverse;
    car.inPitBox = false;
    p.input.mayReverse = e.playerMayReverse;
    p.run(1, 0);
    check(!inBox && !p.out.reverse, 'in the pit box it does nothing, nor after it for the same press');
    crew();
    car.retired = true;
    check(!e.playerMayReverse, 'nor for a car that is out of the race');
    car.retired = false;
  }
  {
    const { e, p, go } = race('practice', false, true);
    p.pedal('brake');
    go(3);
    check(!e.playerControls.reverse && e.playerCar!.physics.speedMs < 0.05, 'nor for a car waiting in the garage');
  }
  {
    const p = new Phone();
    const pad = (brake: number, s: number): boolean => { pads = [padBraking(brake)]; p.run(s, 0); return p.out.reverse; };
    pad(0, 0.1);
    check(!pad(1, 0.3) && pad(1, 0.3), "a pad's own brake does the same");
    check(!pad(0, 0.1) && !pad(0.4, 1), 'and not when it is only rested on');
  }
}

await sensor();
zones();
reverse();

console.log(failed ? `\n${failed} WRONG` : '\nPHONE OK');
process.exit(failed ? 1 : 0);
