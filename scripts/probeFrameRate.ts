/**
 * Is the player's car frame-rate dependent?
 *
 * The physics is fixed-step at 120Hz, so the SOLVER cannot be frame-rate
 * dependent. But the player's controls are not: `main.ts` samples input ONCE
 * PER FRAME and then holds that one value constant across however many 120Hz
 * steps the frame was worth. The keyboard's digital input is ramped inside
 * `InputController.update` using the REAL FRAME TIME as its dt. So there are
 * three places frame rate can leak into how the car behaves, and this probe
 * measures all three against each other rather than reasoning about them:
 *
 *   1. THE RAMP. `moveToward(current, target, rate * dt)` — a first-order hold
 *      whose per-frame delta scales with dt. Summed over a fixed wall-clock
 *      window the total travel is rate * T at any frame rate, so this SHOULD
 *      cancel. Whether it actually does is measured, not assumed.
 *
 *   2. THE ZERO-ORDER HOLD. Whatever steer the frame produced is fed to 1..8
 *      physics steps unchanged. The continuous ramp the player is "really"
 *      commanding reaches the tyres as a staircase whose tread width is the
 *      frame period — 8.3ms at 120fps, 52.6ms at 19fps. A staircase and a ramp
 *      are not the same input, and the difference is a lag of about half a
 *      frame plus a quantisation of the command itself.
 *
 *   3. EVENT EDGE QUANTISATION. A keydown/keyup lands whenever the player's
 *      finger lands, but is not OBSERVED until the next frame. A press shorter
 *      than one frame period can be entirely invisible. This probe reproduces
 *      the browser's actual ordering: every event whose timestamp has passed is
 *      dispatched before the frame's `input.update`, exactly as the event loop
 *      drains its queue before running the rAF callback.
 *
 * And one thing that is not about input at all:
 *
 *   4. STEP-CEILING SATURATION. `SimClock` runs at most `MAX_STEPS_PER_FRAME`
 *      = 8 steps per frame and DISCARDS the rest of the accumulator when it
 *      hits that ceiling. Past that point the simulation is running in slow
 *      motion — the car is genuinely doing less per second of the player's
 *      life — which makes it easier to drive for reasons that have nothing to
 *      do with the vehicle model. If that was happening before and is not
 *      happening now, the car got faster without anyone changing the physics.
 *
 * METHOD. Every manoeuvre is written in WALL-CLOCK TIME, never in frames, and
 * replayed at each frame rate through the REAL `InputController` (driven by
 * synthetic keydown/keyup events through a stub `window`, so the real event
 * handlers, the real key set and the real ramping all run) and the REAL
 * `VehiclePhysics`. The frame loop is a transcription of `main.ts`'s: advance
 * the clock, update input once with `clock.frameDt`, then run that many fixed
 * steps holding the input constant.
 *
 * MEASUREMENT ONLY. Nothing here proposes or applies a fix.
 */

// ===========================================================================
// DOM stub — enough for InputController.attach() and its event handlers
// ===========================================================================
//
// `scripts/lib/domStub.ts` covers `document`; it deliberately does not cover
// `window`, because nothing before this needed it. The stub below is the same
// idea applied to the surface `InputController.attach` touches: listener
// registration, viewport size for the joystick radius, and a `navigator` that
// reports no touch and no gamepads. Listeners are kept so the probe can fire
// real KeyboardEvent-shaped objects at the real handlers.

type Listener = (e: unknown) => void;

const windowListeners = new Map<string, Listener[]>();

function addListener(map: Map<string, Listener[]>, type: string, fn: Listener): void {
  const list = map.get(type) ?? [];
  list.push(fn);
  map.set(type, list);
}

function installWindowStub(): void {
  const g = globalThis as Record<string, unknown>;
  if (g.window) return;
  g.window = {
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener: (type: string, fn: Listener) => addListener(windowListeners, type, fn),
    removeEventListener: (type: string, fn: Listener) => {
      const list = windowListeners.get(type);
      if (list) windowListeners.set(type, list.filter((f) => f !== fn));
    },
  };
  Object.defineProperty(g, 'navigator', { value: { maxTouchPoints: 0, getGamepads: () => [] }, configurable: true });
}

/** A canvas-shaped element that accepts touch listeners and has a rect. */
function stubElement(): HTMLElement {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener: (type: string, fn: Listener) => addListener(listeners, type, fn),
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  } as unknown as HTMLElement;
}

/** Fires a keyboard event at whatever `InputController.attach` registered. */
function fireKey(type: 'keydown' | 'keyup', key: string, timeStamp = 0): void {
  // `timeStamp` is the time the event was CREATED, which in a browser is the
  // moment the key moved — not the moment a busy main thread got round to
  // dispatching it. Carrying it is what lets the controller charge a press for
  // the time it was actually down rather than for the frames that saw it.
  const evt = { key, code: key, timeStamp, preventDefault: () => {} };
  for (const fn of windowListeners.get(type) ?? []) fn(evt);
}

installWindowStub();

import { PHYSICS_DT, SimClock } from '../src/core/SimClock';
import { InputController } from '../src/input/InputController';
import { applySteeringFeel, DEFAULT_STEERING_FEEL, steeringFeel } from '../src/input/SteeringFeel';
import { VehiclePhysics, type EnvironmentState, type VehicleControls } from '../src/physics/VehiclePhysics';
import { BASE_F1_SPEC } from '../src/physics/VehicleSpec';
// The last section drives a real race on real geometry through the real camera
// rig. See "WORLD SMOOTHNESS" at the foot of this file.
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';
import { CameraDirector, type CameraMode } from '../src/render/CameraDirector';
import { updateRenderPoses } from '../src/render/RenderPose';
import { CIRCUITS } from '../src/data/tracks/circuits';
import { TrackSpline } from '../src/track/TrackSpline';

/** The ceiling `SimClock` enforces. Not exported, so restated here. */
const MAX_STEPS_PER_FRAME = 8;

/**
 * Which keyboard steering feel this run measures (issue #46).
 *
 * The whole question this file exists to answer — does the same press buy the
 * same lock at every frame rate — is a property of the input path, and issue
 * #46 gave the input path a switch. So the switch has to reach here too, or the
 * probe would silently measure one configuration while the game ran another.
 * `STEER_FEEL=classic npm run probe:framerate` re-measures the old feel.
 */
const FEEL_ID = process.env.STEER_FEEL ?? DEFAULT_STEERING_FEEL;
const FEEL = steeringFeel(FEEL_ID);

/**
 * A controller configured for the feel under test.
 *
 * Every construction site in this file goes through it, so a run cannot end up
 * half on one feel and half on another.
 */
function newInput(): InputController {
  const input = new InputController();
  applySteeringFeel(input.config, FEEL.id);
  return input;
}

const ENV: EnvironmentState = {
  trackTempC: 40, airTempC: 25, wetness: 0, surfaceGrip: 1, airDensityRatio: 1, abrasion: 1,
};

function freshControls(): VehicleControls {
  return {
    throttle: 0, brake: 0, steer: 0, drsRequested: false, ersMode: 'balanced',
    gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false,
  };
}

// ===========================================================================
// Frame-rate cases
// ===========================================================================

interface RateCase {
  label: string;
  /** Frame periods in ms, cycled. A single entry is a perfectly steady rate. */
  periodsMs: number[];
  /** Nominal fps, for sorting and for the reference lookup. */
  fps: number;
}

const RATE_CASES: RateCase[] = [
  { label: '15fps', fps: 15, periodsMs: [1000 / 15] },
  { label: '19fps', fps: 19, periodsMs: [1000 / 19] },
  { label: '24fps', fps: 24, periodsMs: [1000 / 24] },
  { label: '30fps', fps: 30, periodsMs: [1000 / 30] },
  { label: '45fps', fps: 45, periodsMs: [1000 / 45] },
  { label: '60fps', fps: 60, periodsMs: [1000 / 60] },
  { label: '90fps', fps: 90, periodsMs: [1000 / 90] },
  { label: '120fps', fps: 120, periodsMs: [1000 / 120] },
  { label: '144fps', fps: 144, periodsMs: [1000 / 144] },
  // Jitter: a browser does not deliver frames on a metronome. Both of these
  // average out to a round number while no individual frame is near it, which
  // is the shape a real rAF trace has when the compositor is under load.
  { label: 'jitter~24', fps: 24, periodsMs: [20.8, 62.5, 33.3, 50.0] },
  { label: 'jitter~60', fps: 60, periodsMs: [8.3, 25.0, 12.5, 20.9] },
  // Three good frames and a stall. Averages ~23fps, which is what a struggling
  // browser reports, but one frame in four is past the step ceiling — so the
  // AVERAGE frame rate is not what decides whether the sim keeps up.
  { label: 'hitchy~23', fps: 23, periodsMs: [16.7, 16.7, 16.7, 120.0] },
];

const REFERENCE_LABEL = '120fps';

// ===========================================================================
// Manoeuvres, written in wall-clock seconds
// ===========================================================================

interface KeyEvent { t: number; type: 'keydown' | 'keyup'; key: string }

interface Manoeuvre {
  name: string;
  blurb: string;
  /** Entry speed, km/h. */
  entryKph: number;
  /** Wall-clock duration to simulate. */
  durationS: number;
  events: KeyEvent[];
  /** Optional yaw disturbance injected at t=0, rad/s. */
  yawDisturbance?: number;
}

function hold(key: string, from: number, to: number): KeyEvent[] {
  return [{ t: from, type: 'keydown', key }, { t: to, type: 'keyup', key }];
}

/**
 * Alternating left/right at `hz` full cycles per second.
 *
 * `pulseS` is how long each key is actually held; the rest of the half-cycle is
 * spent with nothing held, which is when the centring ramp runs. Holding for the
 * whole half-cycle (`pulseS` >= 0.5/hz) is the case where the steer never gets
 * back to centre and simply saturates at full lock.
 */
function slalom(startS: number, cycles: number, hz: number, pulseS = 0.5 / hz): KeyEvent[] {
  const half = 0.5 / hz;
  const out: KeyEvent[] = [];
  for (let i = 0; i < cycles * 2; i++) {
    const key = i % 2 === 0 ? 'd' : 'a';
    out.push(...hold(key, startS + i * half, startS + i * half + Math.min(pulseS, half)));
  }
  return out;
}

/** Throttle held throughout, so every case is compared at a similar speed. */
const THROTTLE = (durationS: number): KeyEvent[] => hold('w', 0, durationS);

/**
 * The set below is deliberately split into LINEAR and SATURATING cases.
 *
 * A keyboard ramps steer at 3.4/s, so any hold of 300ms or more is already at
 * full lock, and full lock at 150 km/h puts an F1 car past the front tyre's
 * peak and spins it. That makes the manoeuvres a player would describe as
 * "swerving" chaotic — two runs that differ by a millisecond of input timing
 * end up pointing in different directions — and a chaotic system's spread
 * across frame rates says nothing about the size of the underlying input
 * difference, only that it was non-zero. So each aggressive manoeuvre is
 * paired with a short-pulse version that stays inside the tyre's linear range,
 * where the difference measured IS the difference caused.
 */
const MANOEUVRES: Manoeuvre[] = [
  {
    name: 'step 150ms @150',
    blurb: 'hold d 150ms (steer -> 0.51) — inside the tyre, response is repeatable',
    entryKph: 150,
    durationS: 2.5,
    events: [...THROTTLE(2.5), ...hold('d', 0.5, 0.65)],
  },
  {
    name: 'step 500ms @150',
    blurb: 'hold d 500ms — that is FULL LOCK from a keyboard, and it spins the car',
    entryKph: 150,
    durationS: 3.0,
    events: [...THROTTLE(3.0), ...hold('d', 0.5, 1.0)],
  },
  {
    name: 'tap 80ms @150',
    blurb: 'a single 80ms flick of d — shorter than one frame at 15fps',
    entryKph: 150,
    durationS: 1.5,
    events: [...THROTTLE(1.5), ...hold('d', 0.5, 0.58)],
  },
  {
    name: 'slalom 1Hz pulsed @150',
    blurb: '150ms pulse each side, 1Hz — linear range',
    entryKph: 150,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 4, 1, 0.15)],
  },
  {
    name: 'slalom 2Hz pulsed @150',
    blurb: '100ms pulse each side, 2Hz — linear range, the honest "swerve" test',
    entryKph: 150,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 7, 2, 0.10)],
  },
  {
    name: 'slalom 2Hz pulsed @220',
    blurb: 'the same at a speed where the rear is closer to its limit',
    entryKph: 220,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 7, 2, 0.10)],
  },
  {
    name: 'slalom 1Hz held @150',
    blurb: 'key held the whole half-cycle — saturates at full lock',
    entryKph: 150,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 4, 1)],
  },
  {
    name: 'slalom 2Hz held @150',
    blurb: 'held 250ms each side — saturating, chaotic',
    entryKph: 150,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 7, 2)],
  },
  {
    name: 'slalom 2Hz held @220',
    blurb: 'saturating at 220 km/h',
    entryKph: 220,
    durationS: 4.0,
    events: [...THROTTLE(4.0), ...slalom(0.4, 7, 2)],
  },
  {
    name: 'catch gentle @150',
    blurb: '0.35 rad/s disturbance, 200ms of opposite lock',
    entryKph: 150,
    durationS: 2.5,
    yawDisturbance: 0.35,
    events: [...THROTTLE(2.5), ...hold('a', 0.0, 0.2)],
  },
  {
    name: 'catch full @150',
    blurb: '0.35 rad/s disturbance, 600ms of opposite lock — full lock again',
    entryKph: 150,
    durationS: 2.5,
    yawDisturbance: 0.35,
    events: [...THROTTLE(2.5), ...hold('a', 0.0, 0.6)],
  },
];

// ===========================================================================
// The loop under test — a transcription of main.ts's `loop`
// ===========================================================================

interface Sample {
  yawRate: number;
  x: number;
  z: number;
  heading: number;
  steer: number;
  speedMs: number;
}

interface RunResult {
  label: string;
  frames: number;
  steps: number;
  /** Wall-clock seconds the run covered. */
  wallS: number;
  saturatedFrames: number;
  maxStepsInAFrame: number;
  /** Simulated seconds per wall-clock second. 1.000 = realtime. */
  realtimeFactor: number;
  peakSteerInput: number;
  peakYawRate: number;
  samples: Sample[];
  finalSpeedKph: number;
  /** Largest slip angle reached on each axle, degrees. */
  peakFrontSlipDeg: number;
  peakRearSlipDeg: number;
}

/**
 * Did the run leave the repeatable part of the tyre curve?
 *
 * `sin(C * atan(B * a))` peaks at `B * a = 1.978`, so each axle has an exact
 * slip angle beyond which asking for more produces LESS force. Past that point
 * the car is no longer tracking its input and two runs separated by a
 * millisecond of input timing diverge on their own — so a difference measured
 * there is real (the player really does lose the car) but its SIZE is a
 * property of the divergence, not of the frame rate. Rows are flagged rather
 * than dropped, and the verdict buckets them separately.
 */
const FRONT_PEAK_SLIP_DEG = (1.978 / BASE_F1_SPEC.corneringStiffnessFront) * (180 / Math.PI);
const REAR_PEAK_SLIP_DEG = (1.978 / BASE_F1_SPEC.corneringStiffnessRear) * (180 / Math.PI);

function pastPeak(r: { peakFrontSlipDeg: number; peakRearSlipDeg: number }): boolean {
  return r.peakFrontSlipDeg > FRONT_PEAK_SLIP_DEG || r.peakRearSlipDeg > REAR_PEAK_SLIP_DEG;
}

function runCase(rate: RateCase, mv: Manoeuvre): RunResult {
  // A fresh controller per run: `targetSteer` is persistent state and a run
  // that inherited it would be measuring the previous manoeuvre.
  windowListeners.clear();
  const input = newInput();
  input.attach(stubElement());

  const physics = new VehiclePhysics(BASE_F1_SPEC, 'medium');
  physics.frontTires.fit('medium', 95);
  physics.rearTires.fit('medium', 95);
  physics.placeAt(0, 0, 0, mv.entryKph / 3.6);
  if (mv.yawDisturbance) physics.yawRate = mv.yawDisturbance;

  const clock = new SimClock();
  const controls = freshControls();
  const samples: Sample[] = [];

  const events = [...mv.events].sort((a, b) => a.t - b.t);
  let nextEvent = 0;

  let nowMs = 0;
  // The controller reads the clock to close off each frame's held time. Point it
  // at the simulated one so the run is repeatable and independent of how long
  // the probe itself takes to execute.
  input.timeSourceMs = () => nowMs;
  let frames = 0;
  let steps = 0;
  let saturatedFrames = 0;
  let maxSteps = 0;
  let peakSteer = 0;
  let peakYaw = 0;
  let peakSlipR = 0;
  let peakSlipF = 0;

  const endMs = mv.durationS * 1000;
  let periodIdx = 0;

  // First call to advance() only latches the clock's origin, exactly as the
  // first rAF of a session does.
  clock.advance(0);

  while (nowMs < endMs - 1e-9) {
    nowMs += rate.periodsMs[periodIdx % rate.periodsMs.length];
    periodIdx++;
    if (nowMs > endMs) nowMs = endMs;
    frames++;

    // Drain the event queue up to this frame's timestamp, as the event loop
    // does before it runs the rAF callback. A press and release that both fall
    // inside one frame interval therefore leave no trace in the key set — which
    // is exactly what a browser does with a flick shorter than a frame.
    while (nextEvent < events.length && events[nextEvent].t * 1000 <= nowMs + 1e-9) {
      const e = events[nextEvent++];
      fireKey(e.type, e.key, e.t * 1000);
    }

    const stepsThisFrame = clock.advance(nowMs);
    if (clock.saturated) saturatedFrames++;
    if (stepsThisFrame > maxSteps) maxSteps = stepsThisFrame;

    input.update(
      clock.frameDt,
      controls,
      physics.speedMs,
      physics.brakeLimitFraction,
      physics.tractionLimitFraction,
    );
    if (Math.abs(controls.steer) > peakSteer) peakSteer = Math.abs(controls.steer);

    for (let i = 0; i < stepsThisFrame; i++) {
      physics.step(PHYSICS_DT, controls, ENV);
      steps++;
      if (Math.abs(physics.yawRate) > peakYaw) peakYaw = Math.abs(physics.yawRate);
      const rearDeg = Math.abs(physics.rearTires.slipAngle) * (180 / Math.PI);
      if (rearDeg > peakSlipR) peakSlipR = rearDeg;
      const frontDeg = Math.abs(physics.frontTires.slipAngle) * (180 / Math.PI);
      if (frontDeg > peakSlipF) peakSlipF = frontDeg;
      samples.push({
        yawRate: physics.yawRate,
        x: physics.position.x,
        z: physics.position.y,
        heading: physics.heading,
        steer: controls.steer,
        speedMs: physics.speedMs,
      });
    }

    input.endFrame();
  }

  input.detach();

  return {
    label: rate.label,
    frames,
    steps,
    wallS: nowMs / 1000,
    saturatedFrames,
    maxStepsInAFrame: maxSteps,
    realtimeFactor: (steps * PHYSICS_DT) / (nowMs / 1000),
    peakSteerInput: peakSteer,
    peakYawRate: peakYaw,
    samples,
    finalSpeedKph: physics.speedKph,
    peakFrontSlipDeg: peakSlipF,
    peakRearSlipDeg: peakSlipR,
  };
}

// ===========================================================================
// Comparison against the reference run
// ===========================================================================

interface Comparison {
  yawRms: number;
  maxLateralDev: number;
  finalLateralDev: number;
  finalPosErr: number;
  finalHeadingErrDeg: number;
}

/**
 * Compares two runs step-for-step in SIMULATED time.
 *
 * Aligning on physics step index rather than on wall-clock is the honest
 * comparison for the input question: both runs were handed the same manoeuvre
 * over the same wall-clock window, so if the input path were frame-rate
 * independent, step N of one would be step N of the other. Where the two runs
 * have different step counts — which only happens when the step ceiling has
 * discarded time — the overlap is compared and the shortfall is reported
 * separately as the realtime factor.
 *
 * Lateral deviation is measured across the REFERENCE car's own lateral axis
 * (cos h, -sin h in this file's frame), so it is "how far off line", not "how
 * far behind", which is what a driver would notice.
 */
function compare(run: RunResult, ref: RunResult): Comparison {
  const n = Math.min(run.samples.length, ref.samples.length);
  if (n === 0) {
    return { yawRms: 0, maxLateralDev: 0, finalLateralDev: 0, finalPosErr: 0, finalHeadingErrDeg: 0 };
  }
  let sq = 0;
  let maxLat = 0;
  let lastLat = 0;
  for (let i = 0; i < n; i++) {
    const a = run.samples[i];
    const r = ref.samples[i];
    const dyaw = a.yawRate - r.yawRate;
    sq += dyaw * dyaw;
    const dx = a.x - r.x;
    const dz = a.z - r.z;
    // Lateral axis of the reference car at this instant.
    const lat = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
    lastLat = Math.abs(lat);
    if (lastLat > maxLat) maxLat = lastLat;
  }
  const a = run.samples[n - 1];
  const r = ref.samples[n - 1];
  const dx = a.x - r.x;
  const dz = a.z - r.z;
  return {
    yawRms: Math.sqrt(sq / n),
    maxLateralDev: maxLat,
    finalLateralDev: lastLat,
    finalPosErr: Math.sqrt(dx * dx + dz * dz),
    finalHeadingErrDeg: (a.heading - r.heading) * (180 / Math.PI),
  };
}

// ===========================================================================
// Output
// ===========================================================================

function pad(s: string, w: number): string { return s.padStart(w); }
function padr(s: string, w: number): string { return s.padEnd(w); }

console.log('\n' + '='.repeat(96));
console.log('FRAME-RATE DEPENDENCE OF PLAYER HANDLING');
console.log('='.repeat(96));
console.log(`physics: fixed ${(1 / PHYSICS_DT).toFixed(0)}Hz, ceiling ${MAX_STEPS_PER_FRAME} steps/frame`);
console.log('input:   sampled once per frame, held constant across that frame\'s physics steps');
console.log(`reference for all deltas: ${REFERENCE_LABEL}`);
console.log(`tyre force peaks at ${FRONT_PEAK_SLIP_DEG.toFixed(1)} deg front / ` +
  `${REAR_PEAK_SLIP_DEG.toFixed(1)} deg rear of slip; rows past that are marked !`);

const allResults = new Map<string, Map<string, RunResult>>();

for (const mv of MANOEUVRES) {
  const byRate = new Map<string, RunResult>();
  for (const rate of RATE_CASES) byRate.set(rate.label, runCase(rate, mv));
  allResults.set(mv.name, byRate);

  const ref = byRate.get(REFERENCE_LABEL)!;

  console.log('\n' + '-'.repeat(96));
  console.log(`${mv.name}   —   ${mv.blurb}`);
  console.log('-'.repeat(96));
  const anySpun = RATE_CASES.some((rc) => pastPeak(byRate.get(rc.label)!));
  if (anySpun) {
    console.log('  [!] at least one rate takes a tyre past its force peak — the metres between');
    console.log('      these rows are divergence, not a measurement of the frame-rate effect');
  }

  console.log(
    padr('rate', 11) + pad('frames', 7) + pad('steps', 7) + pad('rt', 7) +
    pad('sat', 5) + pad('peakSteer', 10) + pad('peakYaw', 9) + pad('fSlip', 7) + pad('rSlip', 8) +
    pad('yawRMS', 9) + pad('maxLat', 9) + pad('endLat', 9) + pad('endHdg', 9) + pad('endKph', 8),
  );
  console.log(
    padr('', 11) + pad('', 7) + pad('', 7) + pad('x', 7) +
    pad('', 5) + pad('(input)', 10) + pad('rad/s', 9) + pad('deg', 7) + pad('deg', 8) +
    pad('rad/s', 9) + pad('m', 9) + pad('m', 9) + pad('deg', 9) + pad('', 8),
  );

  for (const rate of RATE_CASES) {
    const r = byRate.get(rate.label)!;
    const c = compare(r, ref);
    const isRef = rate.label === REFERENCE_LABEL;
    console.log(
      padr(rate.label + (isRef ? ' *' : ''), 11) +
      pad(String(r.frames), 7) +
      pad(String(r.steps), 7) +
      pad(r.realtimeFactor.toFixed(3), 7) +
      pad(r.saturatedFrames > 0 ? String(r.saturatedFrames) : '-', 5) +
      pad(r.peakSteerInput.toFixed(4), 10) +
      pad(r.peakYawRate.toFixed(4), 9) +
      pad(r.peakFrontSlipDeg.toFixed(1) +
        (r.peakFrontSlipDeg > FRONT_PEAK_SLIP_DEG ? '!' : ' '), 7) +
      pad(r.peakRearSlipDeg.toFixed(1) +
        (r.peakRearSlipDeg > REAR_PEAK_SLIP_DEG ? '!' : ' '), 8) +
      pad(isRef ? '-' : c.yawRms.toFixed(5), 9) +
      pad(isRef ? '-' : c.maxLateralDev.toFixed(3), 9) +
      pad(isRef ? '-' : c.finalLateralDev.toFixed(3), 9) +
      pad(isRef ? '-' : c.finalHeadingErrDeg.toFixed(3), 9) +
      pad(r.finalSpeedKph.toFixed(1), 8),
    );
  }

  // Spread across the whole family, which is the number that says whether the
  // car is the same car at every frame rate.
  const peaks = RATE_CASES.map((rc) => byRate.get(rc.label)!.peakYawRate);
  const steerPeaks = RATE_CASES.map((rc) => byRate.get(rc.label)!.peakSteerInput);
  const lats = RATE_CASES.filter((rc) => rc.label !== REFERENCE_LABEL)
    .map((rc) => compare(byRate.get(rc.label)!, ref).maxLateralDev);
  const spread = (a: number[]): string => {
    const lo = Math.min(...a), hi = Math.max(...a);
    const rel = lo > 1e-9 ? ((hi - lo) / lo) * 100 : Infinity;
    return `${lo.toFixed(4)} .. ${hi.toFixed(4)}  (${Number.isFinite(rel) ? rel.toFixed(1) + '%' : 'unbounded'} spread)`;
  };
  console.log(`  peak steer input across rates: ${spread(steerPeaks)}`);
  console.log(`  peak yaw rate  across rates:   ${spread(peaks)}`);
  console.log(`  worst off-line deviation vs ${REFERENCE_LABEL}: ${Math.max(...lats).toFixed(3)} m` +
    (anySpun ? '   (chaotic — see flag above)' : ''));
}

// ===========================================================================
// Step-ceiling saturation: where does the sim stop running in realtime?
// ===========================================================================

console.log('\n' + '='.repeat(96));
console.log(`STEP-CEILING SATURATION  (MAX_STEPS_PER_FRAME = ${MAX_STEPS_PER_FRAME})`);
console.log('='.repeat(96));
console.log('A frame worth more than the ceiling has its accumulator ZEROED, so the discarded');
console.log('time is never simulated: the car lives in slow motion and is correspondingly easier');
console.log('to drive. Straight-line, throttle held, 4s of wall clock.');
console.log(
  '\n' + padr('fps', 10) + pad('frameMs', 9) + pad('stepsWanted', 13) + pad('stepsRun', 10) +
  pad('satFrames', 11) + pad('realtime', 10) + pad('lostS', 8),
);

const satMv: Manoeuvre = {
  name: 'straight', blurb: '', entryKph: 150, durationS: 4.0, events: THROTTLE(4.0),
};

const satRates = [8, 10, 11, 12, 13, 14, 14.5, 14.9, 15, 15.1, 16, 18, 19, 20, 24, 30, 60];
let firstClean = -1;
for (const fps of satRates) {
  const r = runCase({ label: `${fps}fps`, fps, periodsMs: [1000 / fps] }, satMv);
  const wanted = Math.round(satMv.durationS / PHYSICS_DT);
  if (r.saturatedFrames === 0 && firstClean < 0) firstClean = fps;
  console.log(
    padr(String(fps), 10) +
    pad((1000 / fps).toFixed(2), 9) +
    pad(String(wanted), 13) +
    pad(String(r.steps), 10) +
    pad(r.saturatedFrames > 0 ? `${r.saturatedFrames}/${r.frames}` : '-', 11) +
    pad(r.realtimeFactor.toFixed(3), 10) +
    pad(((wanted - r.steps) * PHYSICS_DT).toFixed(3), 8),
  );
}
console.log(`\n  ceiling frame period = ${MAX_STEPS_PER_FRAME} x ${(PHYSICS_DT * 1000).toFixed(3)}ms = ` +
  `${(MAX_STEPS_PER_FRAME * PHYSICS_DT * 1000).toFixed(2)}ms  ->  ` +
  `${(1 / (MAX_STEPS_PER_FRAME * PHYSICS_DT)).toFixed(2)} fps`);
console.log(`  lowest tested rate with zero saturated frames: ${firstClean} fps`);

// Jitter matters here too: a run that AVERAGES a safe rate can still stall.
// An AVERAGE frame rate well clear of the ceiling proves nothing: the ceiling
// is applied per frame, so one stalled frame in a fast stream still discards
// time. This is the difference between "I get 24fps" and "I get 24fps".
console.log('\n  irregular frame delivery at a safe AVERAGE rate:');
for (const rate of RATE_CASES.filter((r) => r.periodsMs.length > 1)) {
  const r = runCase(rate, satMv);
  const wanted = Math.round(satMv.durationS / PHYSICS_DT);
  const meanFps = 1000 / (rate.periodsMs.reduce((a, b) => a + b, 0) / rate.periodsMs.length);
  console.log(
    `    ${padr(rate.label, 12)} periods ${rate.periodsMs.map((p) => p.toFixed(1)).join('/')}ms  ` +
    `(mean ${meanFps.toFixed(1)}fps)  sat ${r.saturatedFrames}/${r.frames}  ` +
    `realtime x${r.realtimeFactor.toFixed(3)}  lost ${((wanted - r.steps) * PHYSICS_DT).toFixed(3)}s`,
  );
}

// ===========================================================================
// Mechanism isolation
// ===========================================================================
//
// The tables above say WHETHER the car differs. These three checks say WHICH of
// the four candidate mechanisms is responsible, by testing each in isolation.

console.log('\n' + '='.repeat(96));
console.log('MECHANISM ISOLATION');
console.log('='.repeat(96));

// (1) The ramp itself. Run InputController alone — no physics, no clock — for a
// fixed wall-clock hold at each frame rate and read targetSteer.
console.log('\n1. RAMP  — is moveToward(cur, target, rate*dt) dt-invariant over a fixed hold?');
console.log('   InputController driven alone, d held for exactly 0.200s of wall clock.');
console.log('   ' + padr('rate', 10) + pad('targetSteer', 14) + pad('out.steer', 12));
for (const rate of RATE_CASES) {
  windowListeners.clear();
  const input = newInput();
  input.attach(stubElement());
  const c = freshControls();
  const holdS = 0.2;
  let t = 0;
  let i = 0;
  input.timeSourceMs = () => t * 1000;
  fireKey('keydown', 'd', 0);
  while (t < holdS - 1e-9) {
    let dt = rate.periodsMs[i++ % rate.periodsMs.length] / 1000;
    if (t + dt > holdS) dt = holdS - t;
    t += dt;
    input.update(dt, c, 150 / 3.6, 1, 1);
  }
  console.log('   ' + padr(rate.label, 10) + pad(input.targetSteer.toFixed(9), 14) + pad(c.steer.toFixed(9), 12));
  fireKey('keyup', 'd', t * 1000);
  input.detach();
}
console.log('   (0.200s x 3.4/s = 0.680 expected if the ramp is dt-invariant)');

// (2) The zero-order hold. Feed the SAME ramped steer signal to the physics,
// once continuously (recomputed every 120Hz step) and once held per frame.
console.log('\n2. ZERO-ORDER HOLD — same commanded ramp, sampled per frame vs per physics step.');
console.log('   Ideal = steer recomputed every 120Hz step from the same wall-clock ramp, so the');
console.log('   ONLY difference is how coarsely the staircase approximates it. No key events, no');
console.log('   ramping code: this isolates the hold and nothing else. 150ms hold, linear range.');
console.log('   ' + padr('rate', 11) + pad('peakYaw', 10) + pad('yawRMS', 10) + pad('maxLat', 10) +
  pad('meanSteerErr', 14) + pad('maxSteerErr', 13));

/**
 * The continuous command the ramp is approximating: 3.4/s toward +1 while the
 * key is held over [0.5, 0.65], then 5.5/s back to centre. Deliberately a
 * 150ms hold, so the peak is 0.51 and the car stays inside the tyre.
 */
function commandedSteer(t: number): number {
  const rate = 3.4, centre = 5.5;
  const holdFrom = 0.5, holdTo = 0.65;
  if (t < holdFrom) return 0;
  if (t < holdTo) return Math.min(1, (t - holdFrom) * rate);
  const peak = Math.min(1, (holdTo - holdFrom) * rate);
  return Math.max(0, peak - (t - holdTo) * centre);
}

interface HeldRun {
  yaw: number[]; x: number[]; z: number[]; h: number[];
  /** Commanded steer at each physics step, as the step actually saw it. */
  steer: number[];
  /** The ideal continuous command at each step's own sim time. */
  ideal: number[];
}

function runHeld(periodsMs: number[]): HeldRun {
  const p = new VehiclePhysics(BASE_F1_SPEC, 'medium');
  p.frontTires.fit('medium', 95);
  p.rearTires.fit('medium', 95);
  p.placeAt(0, 0, 0, 150 / 3.6);
  const c = freshControls();
  c.throttle = 0.35;
  const clock = new SimClock();
  const yaw: number[] = [], x: number[] = [], z: number[] = [], h: number[] = [];
  const steer: number[] = [], ideal: number[] = [];
  let nowMs = 0, i = 0;
  let simS = 0;
  clock.advance(0);
  while (nowMs < 3000 - 1e-9) {
    nowMs += periodsMs[i++ % periodsMs.length];
    if (nowMs > 3000) nowMs = 3000;
    const steps = clock.advance(nowMs);
    // Speed-sensitive steering, applied exactly as InputController does.
    const speedMs = p.speedMs;
    const scale = 1 - Math.min(1, Math.max(0, (speedMs - 30) / 100)) * 0.12;
    c.steer = commandedSteer(nowMs / 1000) * scale;
    for (let s = 0; s < steps; s++) {
      p.step(PHYSICS_DT, c, ENV);
      simS += PHYSICS_DT;
      yaw.push(p.yawRate); x.push(p.position.x); z.push(p.position.y); h.push(p.heading);
      steer.push(c.steer);
      ideal.push(commandedSteer(simS) * scale);
    }
  }
  return { yaw, x, z, h, steer, ideal };
}

const idealRun = runHeld([PHYSICS_DT * 1000]);
for (const rate of RATE_CASES) {
  const got = runHeld(rate.periodsMs);
  const n = Math.min(got.yaw.length, idealRun.yaw.length);
  let sq = 0, maxLat = 0, steerAbs = 0, maxSteerErr = 0;
  for (let i = 0; i < n; i++) {
    const d = got.yaw[i] - idealRun.yaw[i];
    sq += d * d;
    const lat = Math.abs(
      (got.x[i] - idealRun.x[i]) * Math.cos(idealRun.h[i]) -
      (got.z[i] - idealRun.z[i]) * Math.sin(idealRun.h[i]),
    );
    if (lat > maxLat) maxLat = lat;
    // How far the staircase the tyres were handed sits from the command the
    // player's finger was actually describing at that instant.
    const se = Math.abs(got.steer[i] - got.ideal[i]);
    steerAbs += se;
    if (se > maxSteerErr) maxSteerErr = se;
  }
  const yawPeak = Math.max(...got.yaw.map(Math.abs));
  console.log(
    '   ' + padr(rate.label, 11) + pad(yawPeak.toFixed(4), 10) +
    pad(Math.sqrt(sq / n).toFixed(5), 10) + pad(maxLat.toFixed(3), 10) +
    pad((steerAbs / n).toFixed(5), 14) + pad(maxSteerErr.toFixed(4), 13),
  );
}

// (3) Edge quantisation. How much of a short press reaches the steering?
console.log('\n3. EDGE QUANTISATION — how much of a short press reaches the steering?');
console.log('   A press of length L lands at an arbitrary point inside a frame. This drives the');
console.log('   REAL InputController through 400 start phases per rate and reports the steering');
console.log('   the press actually bought, as a percentage of rate x L — what it would buy if');
console.log('   the press were timed rather than counted in frames. 100% at every rate is the');
console.log('   property being asserted; the SPREAD is what a player feels, because their finger');
console.log('   has no idea where in the frame it landed.');
console.log('   ' + padr('rate', 11) + pad('frameMs', 9) +
  '   ' + padr('40ms press', 22) + padr('80ms press', 22) + padr('250ms press', 22));
console.log('   ' + padr('', 11) + pad('', 9) +
  '   ' + padr('min..max of ideal lost', 22) + padr('min..max of ideal lost', 22) +
  padr('min..max of ideal lost', 22));

/** Worst spread seen in this section, for the verdict. */
let edgeWorstSpreadPct = 0;
let edgeWorstName = '';
let edgeAnyLost = false;

for (const rate of RATE_CASES) {
  const period = rate.periodsMs.reduce((a, b) => a + b, 0) / rate.periodsMs.length;
  const cells: string[] = [];
  for (const pressMs of [40, 80, 250]) {
    let lo = Infinity, hi = 0, lost = 0;
    const trials = 400;
    // What a perfectly timed press would buy. moveToward is linear until it
    // saturates at 1, and these presses are all well short of that.
    // Read from the FEEL under test, not from the shipped default, or a
    // `STEER_FEEL=heavy` run would be scored against a rack it is not using.
    const ideal = FEEL.keyboardSteerRate * (pressMs / 1000);

    for (let k = 0; k < trials; k++) {
      const t0 = (k / trials) * period;
      windowListeners.clear();
      const input = newInput();
      input.attach(stubElement());
      const c = freshControls();
      let tMs = 0;
      input.timeSourceMs = () => tMs;

      let downFired = false;
      let upFired = false;
      let peak = 0;
      // Run well past the press so the frame that observes the release is
      // included, but read the PEAK: that is what the car ever saw.
      const endMs = t0 + pressMs + period * 3;
      let i = 0;
      while (tMs < endMs) {
        const next = tMs + rate.periodsMs[i++ % rate.periodsMs.length];
        // The event loop delivers everything stamped at or before this frame.
        if (!downFired && t0 <= next) { fireKey('keydown', 'd', t0); downFired = true; }
        if (!upFired && t0 + pressMs <= next) {
          fireKey('keyup', 'd', t0 + pressMs); upFired = true;
        }
        const dt = (next - tMs) / 1000;
        tMs = next;
        input.update(dt, c, 150 / 3.6, 1, 1);
        if (input.targetSteer > peak) peak = input.targetSteer;
      }
      input.detach();

      const frac = peak / ideal;
      if (frac < lo) lo = frac;
      if (frac > hi) hi = frac;
      if (peak <= 1e-9) lost++;
    }

    const spread = lo > 1e-9 ? (hi / lo - 1) * 100 : Infinity;
    if (Number.isFinite(spread) && spread > edgeWorstSpreadPct) {
      edgeWorstSpreadPct = spread;
      edgeWorstName = `${pressMs}ms @ ${rate.label}`;
    }
    if (lost > 0) edgeAnyLost = true;
    cells.push(
      `${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}%` +
      `  ${lost > 0 ? (lost / trials * 100).toFixed(0) + '%' : '-'}`,
    );
  }
  console.log('   ' + padr(rate.label, 11) + pad(period.toFixed(2), 9) +
    '   ' + padr(cells[0], 22) + padr(cells[1], 22) + padr(cells[2], 22));
}
console.log('   "lost" = fraction of start phases at which the press produces NO steering at all.');
console.log('   Jitter rows use the MEAN period, so they understate a genuinely irregular stream.');
console.log(`   worst spread in this section: ${edgeWorstSpreadPct.toFixed(1)}%  (${edgeWorstName})` +
  (edgeAnyLost ? '   — AND SOME PRESSES ARE STILL LOST' : '   — no press is ever lost'));

// ===========================================================================
// Verdict
// ===========================================================================

// ===========================================================================
// RENDER SMOOTHNESS — is a car DRAWN where it is, or where it last stepped?
// ===========================================================================
//
// Everything above measures whether the car BEHAVES the same at every frame
// rate. This section measures something different and, to a viewer, louder:
// whether it is DRAWN smoothly. Those are independent. A perfectly frame-rate
// independent simulation still judders on screen if the renderer draws the last
// completed physics step, because the accumulator hands out WHOLE steps and a
// frame is almost never worth a whole number of them.
//
// At 50fps against 120Hz a frame is worth 2.4 steps, delivered as 2,2,3,2,3...
// At 80 m/s a step is 0.667m, so the car is drawn 1.33m further on one frame
// and 2.00m further on the next — a 50% swing in apparent speed at constant
// true speed, every frame, forever.
//
// THE METRIC is the per-frame positional delta of a car travelling at constant
// speed in a straight line: if the drawing is smooth, every frame at a steady
// rate moves the car by exactly the same distance and the spread is zero. What
// it measures is a RENDERER property, so it runs the two placement rules
// directly rather than instantiating WebGL:
//
//   stepped      what `syncCars` did: draw physics.position
//   interpolated what it does now:    lerp(prev, current, clock.interpolationAlpha)
//
// This is the rival car in the report. The player's own car is excluded from
// the complaint for a reason the numbers below cannot show: the chase camera is
// anchored to it and inherits the identical stagger, so the error cancels in
// screen space for that one car and for nothing else in the frame.

console.log('\n' + '='.repeat(96));
console.log('RENDER SMOOTHNESS — per-frame drawn movement of a rival car');
console.log('='.repeat(96));
console.log('A car held at a constant 80.0 m/s in a straight line for 4s of wall clock.');
console.log('Perfectly smooth drawing = every frame advances it by speed x frame period,');
console.log('so "spread" (max-min drawn step, as a % of the mean) is 0 and "worst jump" is 1.00x.');
console.log('Anything above that is a car visibly changing speed while its speed is constant.');

interface SmoothResult {
  label: string;
  meanM: number;
  minM: number;
  maxM: number;
  spreadPct: number;
  /** Largest ratio between two CONSECUTIVE drawn steps — the visible stutter. */
  worstJump: number;
  /** RMS of (drawn step - ideal step), metres. */
  rmsErrM: number;
}

function runSmoothness(periodsMs: number[], interpolate: boolean): SmoothResult {
  const SPEED = 80;
  const clock = new SimClock();
  // The car, reduced to what the placement rule reads: a position advanced one
  // fixed step at a time, and the pose at the top of the step it is in.
  let x = 0;
  let prevX = 0;
  let drawnPrev = 0;
  let first = true;

  const deltas: number[] = [];
  const idealDeltas: number[] = [];
  let nowMs = 0;
  let i = 0;
  clock.advance(0);

  // NOT clamped to the window. Truncating the last frame to land exactly on 4s
  // manufactures one short frame, and a short frame legitimately draws a short
  // step — which showed up as a spurious 31x "jump" and made the jittery rows
  // unreadable. The loop simply stops on the first frame past the window.
  while (nowMs < 4000 - 1e-9) {
    const period = periodsMs[i++ % periodsMs.length];
    nowMs += period;

    const steps = clock.advance(nowMs);
    for (let s = 0; s < steps; s++) {
      prevX = x;
      x += SPEED * PHYSICS_DT;
    }

    // The two placement rules, verbatim.
    const drawn = interpolate
      ? prevX + (x - prevX) * clock.interpolationAlpha
      : x;

    if (!first) {
      deltas.push(drawn - drawnPrev);
      idealDeltas.push(SPEED * (period / 1000));
    }
    drawnPrev = drawn;
    first = false;
  }

  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const min = Math.min(...deltas);
  const max = Math.max(...deltas);
  let worstJump = 1;
  for (let k = 1; k < deltas.length; k++) {
    const a = deltas[k - 1], b = deltas[k];
    if (a > 1e-9 && b > 1e-9) {
      const r = Math.max(a / b, b / a);
      if (r > worstJump) worstJump = r;
    }
  }
  let sq = 0;
  for (let k = 0; k < deltas.length; k++) {
    const d = deltas[k] - idealDeltas[k];
    sq += d * d;
  }
  return {
    label: '',
    meanM: mean, minM: min, maxM: max,
    spreadPct: mean > 1e-9 ? ((max - min) / mean) * 100 : 0,
    worstJump,
    rmsErrM: Math.sqrt(sq / deltas.length),
  };
}

console.log(
  '\n' + padr('rate', 12) +
  '  ' + padr('STEPPED (drawn at last physics step)', 46) +
  '  ' + padr('INTERPOLATED (drawn at alpha)', 46),
);
console.log(
  padr('', 12) +
  '  ' + pad('min m', 9) + pad('max m', 9) + pad('spread', 9) + pad('jump', 9) + pad('rmsErr', 10) +
  '  ' + pad('min m', 9) + pad('max m', 9) + pad('spread', 9) + pad('jump', 9) + pad('rmsErr', 10),
);

// Spread is only meaningful at a STEADY rate: on a jittery stream a frame that
// really did take three times as long really should move the car three times as
// far, so a large spread there is correct behaviour rather than a defect.
// `rmsErr` is the metric that holds for both, because it compares each frame
// against speed x THAT frame's own period.
let worstSteppedSpread = 0, worstSteppedName = '';
let worstInterpSpread = 0, worstInterpName = '';
let worstSteppedJump = 1, worstInterpJump = 1;
let worstSteppedRms = 0, worstSteppedRmsName = '';
let worstInterpRms = 0, worstInterpRmsName = '';

// Every rate above, plus the rate the game actually holds. "~50fps at 72-90% of
// native with 22 cars" is the measured operating point, and 50 is the worst
// possible case against 120Hz: 2.4 steps a frame is the furthest a frame can
// sit from a whole number of steps.
const SMOOTH_RATES: RateCase[] = [
  ...RATE_CASES,
  { label: '50fps', fps: 50, periodsMs: [1000 / 50] },
  { label: '75fps', fps: 75, periodsMs: [1000 / 75] },
  { label: '100fps', fps: 100, periodsMs: [1000 / 100] },
];
SMOOTH_RATES.sort((a, b) => a.fps - b.fps);

for (const rate of SMOOTH_RATES) {
  const off = runSmoothness(rate.periodsMs, false);
  const on = runSmoothness(rate.periodsMs, true);
  const steadyRate = rate.periodsMs.length === 1;
  if (steadyRate) {
    if (off.spreadPct > worstSteppedSpread) { worstSteppedSpread = off.spreadPct; worstSteppedName = rate.label; }
    if (on.spreadPct > worstInterpSpread) { worstInterpSpread = on.spreadPct; worstInterpName = rate.label; }
    if (off.worstJump > worstSteppedJump) worstSteppedJump = off.worstJump;
    if (on.worstJump > worstInterpJump) worstInterpJump = on.worstJump;
  }
  if (off.rmsErrM > worstSteppedRms) { worstSteppedRms = off.rmsErrM; worstSteppedRmsName = rate.label; }
  if (on.rmsErrM > worstInterpRms) { worstInterpRms = on.rmsErrM; worstInterpRmsName = rate.label; }
  const cell = (r: SmoothResult): string =>
    pad(r.minM.toFixed(3), 9) + pad(r.maxM.toFixed(3), 9) +
    pad(r.spreadPct.toFixed(1) + '%', 9) + pad(r.worstJump.toFixed(2) + 'x', 9) +
    pad(r.rmsErrM.toFixed(4), 10);
  console.log(padr(rate.label, 12) + '  ' + padr(cell(off), 46) + '  ' + padr(cell(on), 46));
}

console.log('\n  At STEADY frame rates (spread is only meaningful there — see below):');
console.log(`    worst spread, stepped:      ${worstSteppedSpread.toFixed(1)}%  (${worstSteppedName})`);
console.log(`    worst spread, interpolated: ${worstInterpSpread.toFixed(1)}%  (${worstInterpName})`);
console.log(`    worst consecutive-frame jump: stepped ${worstSteppedJump.toFixed(2)}x, ` +
  `interpolated ${worstInterpJump.toFixed(2)}x`);
console.log('\n  Across ALL rates including jitter, against each frame\'s OWN period:');
console.log(`    worst rmsErr, stepped:      ${worstSteppedRms.toFixed(4)} m  (${worstSteppedRmsName})`);
console.log(`    worst rmsErr, interpolated: ${worstInterpRms.toFixed(4)} m  (${worstInterpRmsName})`);
console.log('\n  WHY SPREAD IS THE WRONG METRIC ON A JITTERY STREAM. A frame that really did take');
console.log('  three times as long really should move the car three times as far, so the jitter');
console.log('  rows show a large spread when they are behaving perfectly. `rmsErr` is the metric');
console.log('  that holds for both: it compares each frame against speed x THAT frame\'s period,');
console.log('  so honest variation cancels and only drawing error is left. The jitter rows drop');
console.log('  to a centimetre or two of residue, which is the accumulator\'s own rounding.');
console.log('\n  NOTE THAT NO STEADY RATE IS CLEAN WHEN STEPPED, not even ones that divide 120.');
console.log('  60fps is 100% spread and 120fps is 200% — the accumulator is floating point, so');
console.log('  a period of 16.666...ms drifts and periodically yields 1 or 3 steps instead of 2.');
console.log('  A rate that divides 120 exactly in arithmetic does not divide it exactly in a');
console.log('  double, which is why "120Hz is comfortably above display rate" was never true');
console.log('  even in the one case it was supposed to cover.');
console.log('  hitchy~23 stays bad under both rules and correctly so: one frame in four is past');
console.log('  the step ceiling, the accumulator is ZEROED, and the sim genuinely stops for');
console.log('  100ms. Interpolation draws a stall smoothly; it cannot un-stall the simulation.');
console.log('\n  THE TWO INTERPOLATED ROWS THAT ARE NOT ZERO were each traced to a single frame,');
console.log('  not to a standing error, and neither is a drawing defect:');
console.log('    144fps  1 frame of 576 — frame 2, the first frame with a step in it. The clock');
console.log('            latches its origin on the first advance, so the very first interval has');
console.log('            no previous state to interpolate from. 0.111m, once, at session start.');
console.log('    15fps   1 frame of 60 — frame 18, with `saturated` set. 15fps is exactly the');
console.log('            8-step ceiling, so rounding tips one frame to 9 steps, the accumulator');
console.log('            is discarded and 8.3ms of simulation never happens. That is mechanism C');
console.log('            below, measured here as the 0.667m of ground the car never covered.');

// ===========================================================================
// WORLD SMOOTHNESS — is the camera's HEIGHT a continuous function of time?
// ===========================================================================
//
// The section above measures the drawn pose in PLAN. This one measures the
// half of the same pose that issue #9 did not carry: height.
//
// "also not sure if you see this jittering happening for the track like there
// are lags or something" — the user, on a screen recording, saying the TRACK
// judders rather than the cars. That distinction is the whole diagnosis. Every
// height in the scene is `bankedCarGroundY(track, s, lateral)` — the car's own
// wheels, the tyre smoke, the shadow frustum, and THE CAMERA'S OWN EYE — and
// `s`/`lateral` were raw 120Hz solver state. So the scene was a continuous
// function of wall-clock time horizontally and a staircase vertically, and
// because the staircase was applied to the VIEWPOINT it did not cancel in
// screen space the way the plan error did for the car being followed. The
// world bobs; the car does not.
//
// THE METRIC is the second difference of the camera's world Y between drawn
// frames: |y[k+1] - 2 y[k] + y[k-1]|. It is chosen because the two hypotheses
// separate by MECHANISM rather than by magnitude:
//
//   a genuinely continuous height gives d2 ~ y''(t) dt^2, which SHRINKS with
//   the frame period — the road's own vertical acceleration under a car is a
//   few tens of m/s^2 at worst, so at 50fps that is millimetres;
//
//   a staircase gives d2 of order one physics step's worth of elevation change
//   — 0.67m of ground at 80 m/s times the local gradient — every time the
//   accumulator hands out 3 steps instead of 2, INDEPENDENT of the frame
//   period. At Eau Rouge, a 17% gradient, that is 0.11m per frame of pure
//   invention.
//
// So the bound below is derived from the road rather than tuned to the output:
// see WORLD_D2_BOUND_M.
//
// THE FRAME RATES ARE 50 AND 85 and neither divides 120, deliberately. 50fps
// is the measured operating point (`probe:renderperf`: ~50fps at 72-90% of
// native with 22 cars) and is the furthest a frame can sit from a whole number
// of steps; 85fps shares no factor with 120, so its stagger pattern is long and
// irregular rather than a clean alternation.
//
// THE CONTROL RUNS IN THE SAME PASS. `updateRenderPoses(cars, length, 1)` is
// what the renderer did before any interpolation existed — an alpha of 1 is the
// last completed step — so the "stepped" column is the real rule called with
// the real argument rather than a restatement of it, and both columns are
// driven by the same cars on the same lap in the same engine. If the fix is
// ever reverted the two columns become identical again, which is exactly what
// this probe reported on the build the bug was filed against.
//
// NOTHING HERE RESTATES THE HEIGHT RULE. The number measured is
// `CameraDirector.camera.position.y` after a real `CameraDirector.update`,
// driven by a real `RaceEngine` on real surveyed geometry. A probe that
// computed `bankedCarGroundY` itself would pass with every call site in the
// renderer still reading the stepped pose — which is the failure mode PROJECT
// §3.2 exists to prevent, and the one `probe:banking` was caught in.

console.log('\n' + '='.repeat(96));
console.log("WORLD SMOOTHNESS — per-frame second difference of the CAMERA'S HEIGHT");
console.log('='.repeat(96));
console.log('All eleven circuits, a FULL LAP each, at two frame rates that do not divide 120.');
console.log('A camera riding a car over a continuous road accelerates vertically at a few tens of');
console.log('m/s^2, so |d2| is millimetres. A staircase invents one physics step of climb on the');
console.log('frames that get an extra step: centimetres, and it does not shrink with the period.');

/**
 * Bound on the per-frame second difference of the camera's height, metres.
 *
 * DERIVED FROM THE WORLD MODEL, not tuned to the output. The floor under this
 * measurement is not the physics and it is not the drawing — it is the fact
 * that the circuit is stored as a POLYLINE. Elevation, banking and the
 * centreline's own normal are all held per node, 3.00m apart on every circuit
 * (printed in the table below), and interpolated linearly between them. So the
 * drawn road has a crease at every node: the gradient steps there, and a camera
 * crossing one gets a genuine step in its vertical velocity. That is in the
 * WORLD — the road mesh is built from the same arrays — and no amount of
 * interpolating the pose can or should remove it.
 *
 * Sized from the circuits themselves, all measured by this probe:
 *
 *   ELEVATION. Worst node kink on the calendar is 0.0057 of gradient (Spa, at
 *   the foot of Eau Rouge, which is also the steepest road on the calendar at
 *   18.7%). A car at 80 m/s covers 1.6m in a 50fps frame, so crossing it is
 *   worth 0.0057 * 1.6 = 9.2mm.
 *
 *   BANKING against the projection's own lateral. Zandvoort holds 18 degrees
 *   through Hugenholtz, where tan(bank) = 0.32 multiplies every kink in the
 *   car's cross-track position — and the cross-track position is measured
 *   against a normal that rotates 6.9 degrees per node in a corner that tight.
 *   Measured worst: 12.3mm.
 *
 * 0.020m covers both with margin. For scale, the artefact this section exists
 * to detect — one 120Hz step of climb handed to the wrong frame — measures
 * 124mm at Spa, 93mm at COTA and 47mm at Monaco: two and a half to six times
 * the bound. The two hypotheses are nowhere near each other.
 *
 * ONE BOUND AT BOTH FRAME RATES, and it is the 50fps figure. Every honest term
 * above scales with the frame period and the staircase does not, so at 85fps
 * the bound is generous — deliberately, because a bound a genuinely smooth
 * camera fails is worse than no bound.
 *
 * WHAT THIS CANNOT SEE. On a flat circuit the staircase is small in absolute
 * terms — Bahrain's stepped column is 4mm, a quarter of this bound — because
 * there is no gradient for it to be a staircase OF. That is not a gap in the
 * bound, it is the reason the issue says not to verify at Bahrain: there is
 * nothing to see there, and a circuit with nothing to see passing proves
 * nothing. See WORLD_MUST_SEE.
 */
const WORLD_D2_BOUND_M = 0.020;

/**
 * Modes measured.
 *
 * 'driver' is the driver's eye: rigidly bolted to the chassis, no damping
 * between the road's height and the lens, so it is the worst case and it is
 * what a player looking out of the car sees. 'chase' is the default following
 * camera and damps toward its target, which ATTENUATES a staircase without
 * removing it — included so the report says what this looks like through a
 * filter as well as without one.
 */
const WORLD_MODES: CameraMode[] = ['driver', 'chase'];

/** Frame rates, neither a divisor of 120. */
const WORLD_RATES = [50, 85];

/** Seconds of racing before anything is measured, so the cars are up to speed. */
const WORLD_WARMUP_S = 12;
/**
 * Each run watches a FULL LAP, not a fixed slice of one.
 *
 * A 30-second window at Spa covers about a fifth of the lap and the first draft
 * of this section drew its Spa numbers from a stretch that does not include Eau
 * Rouge — the single steepest piece of road on the calendar and the reason the
 * issue names Spa at all. That is PROJECT §3.5 ("check all eleven circuits")
 * repeating one circuit down: a slice is not a circuit. The cap is a backstop
 * for a car that gets stuck rather than a window.
 */
const WORLD_LAP_CAP_S = 170;
/** Frames discarded at the start of each run while the rig settles onto the car. */
const WORLD_SETTLE_FRAMES = 120;

/**
 * Circuits the CONTROL must fail on for this section to mean anything.
 *
 * The size of the artefact is one physics step of climb, which is the local
 * GRADIENT times 0.67m of ground at 80 m/s — so the circuits that can see it
 * are the steep ones, and which those are is measured rather than assumed. The
 * table this section prints ranks every circuit by the steepest gradient in
 * its stored profile: Spa 18.7%, COTA 15.6%, Monaco 13.7%, then a gap to the
 * Red Bull Ring at 9.4%. Those three are the list.
 *
 * If the stepped column is inside the bound on any of them, this measurement
 * has gone blind and a green interpolated column proves nothing — so that is
 * itself a failure. Bahrain (0.8% gradient) is deliberately NOT on the list: it
 * is flat, it has concealed a road-surface bug in this project before (PROJECT
 * §6, the black seams), and a flat circuit passing is not evidence.
 */
const WORLD_MUST_SEE = ['spa', 'cota', 'monaco'];

const WORLD_CONFIG: SessionConfig = {
  kind: 'race',
  name: 'world smoothness',
  durationS: 0,
  laps: 20,
  playerIndex: -1,
  standingStart: false,
  pitLaneStart: false,
  seed: 54,
};

interface WorldResult {
  /** Worst |second difference| of camera height, metres. */
  maxD2: number;
  /** RMS second difference, metres. */
  rmsD2: number;
  /** Where the worst one happened, metres round the lap. */
  atS: number;
  /** Frames that contributed to the metric. */
  samples: number;
}

/**
 * One circuit at one frame rate: every mode, both placement rules, one engine.
 *
 * All the directors see the identical engine on the identical frame; the only
 * difference between the two rules is the alpha the render pose was built with.
 * Sharing the engine is not just cheaper — it means the two columns cannot be
 * compared across two different races.
 */
function runWorldSmoothness(
  def: (typeof CIRCUITS)[number], fps: number,
): {
  rows: Map<CameraMode, { interp: WorldResult; stepped: WorldResult }>;
  shakeFrames: number; jumpFrames: number; worstJump: number; worstJumpS: number;
  /** Of `jumpFrames`, how many the node ruler alone accounts for — see below. */
  rulerFrames: number;
  /** Of `jumpFrames`, how many the ENVELOPE's own instrument error accounts for. */
  envFrames: number;
  /** Of `jumpFrames`, how many survive both allowances. */
  unexplainedFrames: number;
  /** Of `jumpFrames`, how many are `s` moving TOO FAR rather than too slowly. */
  overFrames: number;
  /** Of the UNDERSHOOT frames, how many the car's own sideways slip accounts for. */
  slipFrames: number;
  /** `uniform / |p[j] - p[i]|` at the worst jump: what `s` claims per metre driven. */
  worstJumpRuler: number;
  geometry: { spacingM: number; maxSlope: number; maxKink: number };
} {
  const engine = new RaceEngine(def, WORLD_CONFIG);
  for (let i = 0; i < Math.round(WORLD_WARMUP_S / PHYSICS_DT); i++) engine.step();

  const car = engine.cars[0];
  const track = engine.track;
  const dirs = WORLD_MODES.map((mode) => {
    const interp = new CameraDirector(16 / 9);
    const stepped = new CameraDirector(16 / 9);
    interp.setMode(mode);
    stepped.setMode(mode);
    return { mode, interp, stepped, yI: [] as number[], yS: [] as number[] };
  });

  const clock = new SimClock();
  clock.advance(0);
  const periodMs = 1000 / fps;
  const dt = periodMs / 1000;

  const sAt: number[] = [];
  // The camera shakes ON PURPOSE when the car is over a kerb or has locked a
  // wheel (`p.vibration`, a 55 rad/s oscillator added to the lens position).
  // That is an effect, not judder, and at 50fps it lands in the same band as
  // the artefact being measured — so frames with any vibration on them are
  // excluded from the metric rather than being allowed to set the bound.
  const quiet: boolean[] = [];

  let nowMs = 0;
  let shakeFrames = 0;
  let jumpFrames = 0;
  let worstJumpS = 0;
  let worstJump = 0;
  let rulerFrames = 0;
  let envFrames = 0;
  let unexplainedFrames = 0;
  let overFrames = 0;
  let slipFrames = 0;
  let worstJumpRuler = 1;
  /**
   * Curvature where the car actually is, not at the node it is nearest.
   *
   * The envelope above reads `curvature[indexAt(s)]` — one node's value, held
   * flat across three metres of road — and evaluates it at the END of the frame.
   * On a corner entry the curvature ramps hard between adjacent nodes and the
   * car is five metres off the centreline, so `1 - |lateral*k|` can be several
   * per cent out either way, which on a 1.6m frame is tens of millimetres. That
   * is the size of everything this section still counts outside Monaco. This
   * interpolates, so the second diagnostic column can say how much of the count
   * is the BOUND rather than the simulation.
   */
  const curvatureAt = (s: number): number => {
    const f = (((s % track.length) + track.length) % track.length) / track.length * track.count;
    const i = Math.floor(f) % track.count;
    const j = (i + 1) % track.count;
    const t = f - Math.floor(f);
    return track.curvature[i] * (1 - t) + track.curvature[j] * t;
  };
  /**
   * THE RULER `s` IS MEASURED ON — issue #66's actual cause, and it is not the
   * projection.
   *
   * `TrackSpline`'s constructor writes `dist[i] = i * def.lengthM / count`: a
   * perfectly uniform ruler, every node exactly 3.00m of `s` from the last one.
   * `easeCentrelineKinks()` then MOVES nodes — up to 10.4m at Monaco's hairpin,
   * by its own comment — and `dist` is never recomputed. So where the easing
   * pulled two nodes together, the car drives the real gap and `s` advances the
   * uniform figure, and the ratio between them is how much further `s` goes than
   * the car does. Measured on the calendar: Monaco's tightest gap is 2.247m
   * carrying 3.001m of `s`, which is **+33.6%**, at s=330m — and the worst
   * projection jump this section has ever recorded at Monaco is +0.11m at
   * s=328m. COTA is 2.792m at s=3428m against a jump at s=3429m. Monza 2.928m
   * at s=618m against a jump at s=615m.
   */
  const uniformM = track.dist[1] - track.dist[0];
  const fromDistance = car.totalDistance;
  while (nowMs < WORLD_LAP_CAP_S * 1000 && car.totalDistance - fromDistance < track.length) {
    nowMs += periodMs;
    const steps = clock.advance(nowMs);
    const x0 = car.physics.position.x, z0 = car.physics.position.y, s0 = car.s;
    const lat0 = car.lateral;
    for (let i = 0; i < steps; i++) engine.step();

    // DID THE PROJECTION JUMP? — see the note below `WORLD_D2_BOUND_M`.
    //
    // `s` is not the car's odometer, it is the projection of the car onto the
    // centreline, and the two are related by geometry: a car `lateral` metres
    // from the centreline on a corner of curvature `k` covers `1 - lateral*k`
    // of the centreline's advance per metre it travels, so `ds` legitimately
    // sits between `plan * (1 - |lateral k|)` and `plan / (1 - |lateral k|)`.
    // Anything outside that envelope is the projection moving without the car
    // moving, which no placement rule can smooth: the height the simulation
    // says the car is at genuinely jumped. Those frames are excluded from BOTH
    // columns — identically, since both are driven by this one engine — and
    // counted, because a projection that jumps is a real defect in its own
    // right (issue #37 is the extreme case of it, at Suzuka's crossover).
    const plan = Math.hypot(car.physics.position.x - x0, car.physics.position.y - z0);
    let ds = car.s - s0;
    if (ds < -track.length * 0.5) ds += track.length;
    else if (ds > track.length * 0.5) ds -= track.length;
    const bend = Math.max(0.2, 1 - Math.abs(car.lateral * track.curvature[track.indexAt(car.s)]));
    // The 20mm slack covers a step's worth of the car sliding sideways, which
    // adds plan distance that is not advance along the lap.
    const jumped = ds > plan / bend + 0.02 || ds < plan * bend - 0.02;
    // What the ruler alone would produce here: the node the car is on claims
    // `uniformM` of `s` for however far apart its two ends actually are.
    const ni = track.indexAt(car.s);
    const nj = (ni + 1) % track.count;
    const gapM = Math.hypot(track.px[nj] - track.px[ni], track.pz[nj] - track.pz[ni]);
    const ruler = gapM > 1e-6 ? uniformM / gapM : 1;
    // The envelope evaluated over the WHOLE frame rather than at its last
    // instant: `1 - |lateral*k|` is an instantaneous relation, and the version
    // above samples it once, at the end, off a node-snapped curvature. The
    // correct bound for an interval uses the extreme the interval reaches.
    const bendInterval = Math.max(0.2, 1 - Math.max(
      Math.abs(car.lateral * curvatureAt(car.s)), Math.abs(lat0 * curvatureAt(s0)),
    ));
    if (jumped) {
      jumpFrames++;
      // Accounted for by the ruler if the same envelope, widened by nothing
      // except the node's own claimed-vs-real length, contains `ds`. Both of
      // these are a DIAGNOSIS and not a tolerance: `jumpFrames` above is
      // unchanged and is still the number this section reports and PROJECT.md
      // quotes. Nothing here can make a frame stop being counted.
      const byRuler = ds <= plan * ruler / bend + 0.02 && ds >= plan * bend / ruler - 0.02;
      const byEnvelope = ds <= plan / bendInterval + 0.02 && ds >= plan * bendInterval - 0.02;
      const byBoth = ds <= plan * ruler / bendInterval + 0.02 &&
        ds >= plan * bendInterval / ruler - 0.02;
      if (byRuler) rulerFrames++;
      if (byEnvelope) envFrames++;
      // WHICH WAY. Issue #66 is `s` advancing FURTHER than the car travels, and
      // only the over-run is that. The under-run is the opposite sign and has a
      // different cause: `plan` is the distance the car moved THROUGH THE WORLD,
      // and a car that is sliding sideways covers ground that buys no advance
      // along the lap at all, so `ds < plan * bend` is what a car does in every
      // corner. The probe allows 20mm for it flat; a car slipping at 1 m/s at
      // 50fps needs exactly 20mm, and F1 cars slip a great deal more than that.
      const over = ds > plan / bend + 0.02;
      let bySlip = false;
      if (over) overFrames++;
      else {
        // The sideways component of the frame's own travel, from the car's own
        // lateral change — subtract it from `plan` and see whether the floor is
        // still violated.
        const dLat = car.lateral - lat0;
        const along = Math.sqrt(Math.max(0, plan * plan - dLat * dLat));
        bySlip = ds >= along * bendInterval - 0.02;
        if (bySlip) slipFrames++;
      }
      if (!byBoth && !bySlip) unexplainedFrames++;
      const excess = ds - plan / bend;
      if (excess > worstJump) { worstJump = excess; worstJumpS = car.s; worstJumpRuler = ruler; }
    }

    updateRenderPoses(engine.cars, track.length, clock.interpolationAlpha);
    for (const d of dirs) {
      d.interp.update(dt, car, track, engine.world);
      d.yI.push(d.interp.camera.position.y);
    }
    // Alpha = 1: the last completed physics step, which is what the renderer
    // drew before interpolation existed.
    updateRenderPoses(engine.cars, track.length, 1);
    for (const d of dirs) {
      d.stepped.update(dt, car, track, engine.world);
      d.yS.push(d.stepped.camera.position.y);
    }

    const shaking = car.physics.vibration > 1e-6;
    if (shaking) shakeFrames++;
    quiet.push(!shaking && !jumped);
    sAt.push(car.s);
  }

  const measure = (y: number[]): WorldResult => {
    let maxD2 = 0, atS = 0, sq = 0, n = 0;
    for (let k = WORLD_SETTLE_FRAMES; k < y.length - 1; k++) {
      if (!quiet[k - 1] || !quiet[k] || !quiet[k + 1]) continue;
      const d2 = Math.abs(y[k + 1] - 2 * y[k] + y[k - 1]);
      sq += d2 * d2;
      n++;
      if (d2 > maxD2) { maxD2 = d2; atS = sAt[k]; }
    }
    return { maxD2, rmsD2: n > 0 ? Math.sqrt(sq / n) : 0, atS, samples: n };
  };

  const rows = new Map<CameraMode, { interp: WorldResult; stepped: WorldResult }>();
  for (const d of dirs) rows.set(d.mode, { interp: measure(d.yI), stepped: measure(d.yS) });

  // The road as it is actually stored, which is where the bound comes from.
  // The gradient between two nodes, and how much that gradient STEPS from one
  // pair to the next: a crease in the drawn surface that any camera crossing
  // it must follow.
  const n = track.elevation.length;
  const spacingM = track.length / n;
  let maxSlope = 0, maxKink = 0, prevSlope = 0;
  for (let i = 0; i <= n; i++) {
    const slope = (track.elevation[(i + 1) % n] - track.elevation[i % n]) / spacingM;
    if (Math.abs(slope) > maxSlope) maxSlope = Math.abs(slope);
    if (i > 0 && Math.abs(slope - prevSlope) > maxKink) maxKink = Math.abs(slope - prevSlope);
    prevSlope = slope;
  }

  return {
    rows, shakeFrames, jumpFrames, worstJump, worstJumpS, rulerFrames, envFrames,
    unexplainedFrames, overFrames, slipFrames, worstJumpRuler,
    geometry: { spacingM, maxSlope, maxKink },
  };
}

console.log(
  '\n' + padr('circuit', 13) + padr('mode', 8) + padr('rate', 7) +
  pad('STEPPED max', 13) + pad('rms', 9) +
  pad('INTERP max', 12) + pad('rms', 9) + pad('n', 6) + '  worst at',
);

const worldFailures: string[] = [];
let worstInterpD2 = 0, worstInterpWhere = '';
let worstSteppedD2 = 0, worstSteppedWhere = '';
/** Rows where the stepped control was NOT over the bound — see WORLD_MUST_SEE. */
const blindRows: string[] = [];
const sawItOn = new Set<string>();

/** Projection jumps seen, for the report at the foot of the section. */
const projectionJumps: string[] = [];
/** The stored road, per circuit — the geometry the bound is derived from. */
const geometryRows: string[] = [];

/** The ruler, per circuit: what `dist` claims a node is worth against what it is. */
const rulerRows: string[] = [];
let rulerJumpTotal = 0;
let envJumpTotal = 0;
let unexplainedTotal = 0;
let overTotal = 0;
let slipTotal = 0;
let jumpTotal = 0;

for (const def of CIRCUITS) {
  {
    // Measured once per circuit, off the built spline, independent of any race.
    const t = new TrackSpline(def);
    const uniform = t.dist[1] - t.dist[0];
    let min = Infinity, worst = 0, worstAt = 0, sq = 0;
    for (let i = 0; i < t.count; i++) {
      const j = (i + 1) % t.count;
      const g = Math.hypot(t.px[j] - t.px[i], t.pz[j] - t.pz[i]);
      if (g < min) min = g;
      const err = uniform / g - 1;
      sq += err * err;
      if (Math.abs(err) > Math.abs(worst)) { worst = err; worstAt = t.dist[i]; }
    }
    rulerRows.push(
      padr(def.id, 13) + pad(uniform.toFixed(3) + 'm', 10) + pad(min.toFixed(3) + 'm', 11) +
      pad((100 * Math.sqrt(sq / t.count)).toFixed(2) + '%', 10) +
      pad((worst >= 0 ? '+' : '') + (100 * worst).toFixed(1) + '%', 11) +
      `  s=${worstAt.toFixed(0)}m`,
    );
  }
  for (const fps of WORLD_RATES) {
    const {
      rows, shakeFrames, jumpFrames, worstJump, worstJumpS, rulerFrames, envFrames,
      unexplainedFrames, overFrames, slipFrames, worstJumpRuler, geometry,
    } = runWorldSmoothness(def, fps);
    jumpTotal += jumpFrames;
    rulerJumpTotal += rulerFrames;
    envJumpTotal += envFrames;
    unexplainedTotal += unexplainedFrames;
    overTotal += overFrames;
    slipTotal += slipFrames;
    if (fps === WORLD_RATES[0]) {
      geometryRows.push(
        padr(def.id, 13) + pad(geometry.spacingM.toFixed(2) + 'm', 9) +
        pad((geometry.maxSlope * 100).toFixed(1) + '%', 11) +
        pad(geometry.maxKink.toFixed(4), 10) +
        pad((geometry.maxKink * 1.6 * 1000).toFixed(1) + 'mm', 12),
      );
    }
    if (jumpFrames > 0) {
      projectionJumps.push(
        `${def.id} @${fps}fps: ${jumpFrames} frames where \`s\` advanced past what the car ` +
        `travelled, worst +${worstJump.toFixed(2)}m at s=${worstJumpS.toFixed(0)}m ` +
        `(the ruler there claims ${((worstJumpRuler - 1) * 100).toFixed(1)}% more \`s\` than the ` +
        `road has; of ${jumpFrames}: ${overFrames} are \`s\` running AHEAD, ${rulerFrames} the ` +
        `ruler accounts for, ${envFrames} the envelope's node-snapping does, ${slipFrames} of the ` +
        `${jumpFrames - overFrames} under-runs are the car sliding)`,
      );
    }
    for (const mode of WORLD_MODES) {
      const { interp, stepped } = rows.get(mode)!;
      const where = `${def.id} ${mode} ${fps}fps`;
      console.log(
        padr(def.id, 13) + padr(mode, 8) + padr(`${fps}fps`, 7) +
        pad(stepped.maxD2.toFixed(4), 13) + pad(stepped.rmsD2.toFixed(4), 9) +
        pad(interp.maxD2.toFixed(4), 12) + pad(interp.rmsD2.toFixed(4), 9) +
        pad(String(interp.samples), 6) +
        `  s=${interp.atS.toFixed(0)}m` + (shakeFrames > 0 ? ` (${shakeFrames} shaken)` : '') +
        (interp.maxD2 > WORLD_D2_BOUND_M ? '  <== FAIL' : ''),
      );
      if (interp.maxD2 > worstInterpD2) { worstInterpD2 = interp.maxD2; worstInterpWhere = where; }
      if (stepped.maxD2 > worstSteppedD2) { worstSteppedD2 = stepped.maxD2; worstSteppedWhere = where; }
      if (interp.maxD2 > WORLD_D2_BOUND_M) {
        worldFailures.push(
          `${where}: the camera's height moves ${(interp.maxD2 * 1000).toFixed(1)}mm of second ` +
          `difference at s=${interp.atS.toFixed(0)}m, bound ${(WORLD_D2_BOUND_M * 1000).toFixed(0)}mm`,
        );
      }
      if (stepped.maxD2 > WORLD_D2_BOUND_M) sawItOn.add(def.id);
      else blindRows.push(where);
    }
  }
}

console.log(
  '\n  THE ROAD AS IT IS STORED — where the bound comes from. Elevation is held per node and\n' +
  '  interpolated linearly, so the drawn surface creases at every node and any camera\n' +
  '  crossing one follows the crease. The last column is what that crease is worth in one\n' +
  '  50fps frame at 80 m/s, and it is a floor no placement rule can go below.\n',
);
console.log(
  '  ' + padr('circuit', 13) + pad('nodes', 9) + pad('max grade', 11) +
  pad('max kink', 10) + pad('d2 floor', 12),
);
for (const row of geometryRows) console.log('  ' + row);

console.log(`\n  worst second difference, stepped:      ${worstSteppedD2.toFixed(4)} m  (${worstSteppedWhere})`);
console.log(`  worst second difference, interpolated: ${worstInterpD2.toFixed(4)} m  (${worstInterpWhere})`);
console.log(`  bound: ${WORLD_D2_BOUND_M.toFixed(4)} m — derived from the polyline the road is stored as,`);
console.log('  in the comment on WORLD_D2_BOUND_M and in the table above, not from these rows.');

if (projectionJumps.length > 0) {
  console.log(
    '\n  EXCLUDED, and reported rather than swallowed — frames where the SIMULATION\'s own `s`\n' +
    '  moved further than the car did, so the height it asks for genuinely jumped:\n    ' +
    projectionJumps.join('\n    '),
  );
}

console.log(
  '\n  WHY — ISSUE #66, AND IT IS NOT `project()`. `TrackSpline`\'s constructor writes\n' +
  '  `dist[i] = i * def.lengthM / count`, a perfectly uniform ruler, and then\n' +
  '  `easeCentrelineKinks()` MOVES nodes — up to 10.4m at Monaco by its own comment — without\n' +
  '  recomputing it. Where the easing pulled two nodes together the car drives the real gap\n' +
  '  and `s` advances the uniform figure. `project()` itself is exact to first order and its\n' +
  '  own second-order error is 0.016*k^2*h^3, which is under a millimetre at 3m nodes on any\n' +
  '  radius on the calendar — a thousand times too small to be what this section counts.\n',
);
console.log(
  '  ' + padr('circuit', 13) + pad('dist/node', 10) + pad('min gap', 11) +
  pad('rms err', 10) + pad('worst', 11) + '  at',
);
for (const row of rulerRows) console.log('  ' + row);
console.log(
  `\n  ATTRIBUTION of all ${jumpTotal} jump frames, and the first line is the one that matters:\n` +
  `    ${overTotal} are \`s\` running AHEAD of the car, which is what issue #66 is about. The\n` +
  `      other ${jumpTotal - overTotal} are the opposite sign — \`s\` advancing LESS than\n` +
  '      `plan * (1 - |lateral*k|)` — and that is not a projection defect at all: `plan` is\n' +
  '      how far the car moved THROUGH THE WORLD, and a car sliding sideways covers ground\n' +
  '      that buys no advance along the lap. The probe allows a flat 20mm for it, which is\n' +
  '      exactly 1 m/s of slip at 50fps, and an F1 car in a corner slips a great deal more.\n' +
  `      ${slipTotal} of those ${jumpTotal - overTotal} are inside the floor once the frame's own\n` +
  '      lateral movement is taken out of `plan`.\n' +
  `    ${rulerJumpTotal} the RULER accounts for — the node claiming more \`s\` than the road has.\n` +
  `    ${envJumpTotal} this ENVELOPE's own instrument accounts for: \`1 - |lateral*k|\` is an\n` +
  '      instantaneous relation and it is sampled once, at the END of the frame, off a\n' +
  '      curvature held flat across a whole node. Re-evaluated with the curvature\n' +
  '      INTERPOLATED and over the interval rather than at its last instant, that many\n' +
  '      frames are inside a correctly derived bound.\n' +
  `    ${unexplainedTotal} are outside ALL THREE allowances, and nobody has a mechanism for those.\n` +
  '  NOT ASSERTED, and NO TOLERANCE WAS MOVED — the count above is the count it has always\n' +
  '  been, and nothing here can make a frame stop being counted. The ruler fix is to re-space\n' +
  '  the centreline after the easing, or to make `dist` the polyline\'s own cumulative length,\n' +
  '  which breaks every `(s / length) * count` lookup in `TrackSpline`. Both are constructor\n' +
  '  work, neither is `project()`, and neither is done. Issue #66.',
);

if (blindRows.length > 0) {
  console.log(
    `\n  The control stayed inside the bound on ${blindRows.length} rows, which prove nothing:\n    ` +
    blindRows.join('\n    '),
  );
}
for (const id of WORLD_MUST_SEE) {
  if (!sawItOn.has(id)) {
    worldFailures.push(
      `${id}: the STEPPED control is inside the bound, so this measurement has gone blind — ` +
      'a green interpolated column on the steepest circuit on the calendar is not evidence',
    );
  }
}

if (worldFailures.length === 0) {
  console.log('\n  PASS — the drawn world is a continuous function of time vertically as well as in plan.');
} else {
  console.log('\n  FAILURES — the world judders vertically (issue #54):');
  for (const f of worldFailures) console.log(`    - ${f}`);
  process.exitCode = 1;
}

console.log('\n' + '='.repeat(96));
console.log('VERDICT');
console.log('='.repeat(96));

interface Worst { pct: number; name: string }
const worst = (): Worst => ({ pct: 0, name: '' });

const linSteer = worst(), linYaw = worst(), satSteer = worst(), satYaw = worst();
let linLat = 0, linLatName = '', satLat = 0, satLatName = '';

for (const mv of MANOEUVRES) {
  const byRate = allResults.get(mv.name)!;
  const ref = byRate.get(REFERENCE_LABEL)!;
  const chaotic = RATE_CASES.some((rc) => pastPeak(byRate.get(rc.label)!));
  const yaws = RATE_CASES.map((rc) => byRate.get(rc.label)!.peakYawRate);
  const steers = RATE_CASES.map((rc) => byRate.get(rc.label)!.peakSteerInput);
  const rel = (a: number[]): number =>
    ((Math.max(...a) - Math.min(...a)) / Math.max(Math.min(...a), 1e-9)) * 100;
  const ys = rel(yaws), ss = rel(steers);
  const tgtY = chaotic ? satYaw : linYaw;
  const tgtS = chaotic ? satSteer : linSteer;
  if (ys > tgtY.pct) { tgtY.pct = ys; tgtY.name = mv.name; }
  if (ss > tgtS.pct) { tgtS.pct = ss; tgtS.name = mv.name; }
  for (const rc of RATE_CASES) {
    if (rc.label === REFERENCE_LABEL) continue;
    const lat = compare(byRate.get(rc.label)!, ref).maxLateralDev;
    if (chaotic) {
      if (lat > satLat) { satLat = lat; satLatName = `${mv.name} @ ${rc.label}`; }
    } else if (lat > linLat) { linLat = lat; linLatName = `${mv.name} @ ${rc.label}`; }
  }
}

const identical = linYaw.pct < 1e-6 && linLat < 1e-6 && satYaw.pct < 1e-6;
console.log(
  identical
    ? 'The car responds IDENTICALLY to identical wall-clock input at every frame rate.'
    : 'The car does NOT respond identically to identical wall-clock input across frame rates.\n' +
      'The 120Hz solver is fine; the INPUT PATH is where the frame rate gets in.',
);
console.log('\n  In the tyre\'s linear range (measurement is attributable):');
console.log(`    worst peak-steer spread:  ${linSteer.pct.toFixed(1)}%  (${linSteer.name})`);
console.log(`    worst peak-yaw spread:    ${linYaw.pct.toFixed(1)}%  (${linYaw.name})`);
console.log(`    worst off-line deviation: ${linLat.toFixed(3)} m  (${linLatName})`);
console.log('\n  Past the tyre peak (real, but chaotic — the size is not attributable):');
console.log(`    worst peak-steer spread:  ${satSteer.pct.toFixed(1)}%  (${satSteer.name})`);
console.log(`    worst peak-yaw spread:    ${satYaw.pct.toFixed(1)}%  (${satYaw.name})`);
console.log(`    worst off-line deviation: ${satLat.toFixed(3)} m  (${satLatName})`);

// The same numbers restricted to perfectly steady frame rates, so the reader can
// see how much of the spread is the frame RATE and how much is the frame JITTER.
let steadyYaw = 0, steadyYawName = '', steadySteer = 0, steadySteerName = '';
const steady = RATE_CASES.filter((r) => r.periodsMs.length === 1);
for (const mv of MANOEUVRES) {
  const byRate = allResults.get(mv.name)!;
  if (RATE_CASES.some((rc) => pastPeak(byRate.get(rc.label)!))) continue;
  const yaws = steady.map((rc) => byRate.get(rc.label)!.peakYawRate);
  const steers = steady.map((rc) => byRate.get(rc.label)!.peakSteerInput);
  const rel = (a: number[]): number =>
    ((Math.max(...a) - Math.min(...a)) / Math.max(Math.min(...a), 1e-9)) * 100;
  if (rel(yaws) > steadyYaw) { steadyYaw = rel(yaws); steadyYawName = mv.name; }
  if (rel(steers) > steadySteer) { steadySteer = rel(steers); steadySteerName = mv.name; }
}
console.log('\n  Restricted to PERFECTLY STEADY rates (15..144fps, no jitter, linear range):');
console.log(`    worst peak-steer spread:  ${steadySteer.toFixed(1)}%  (${steadySteerName})`);
console.log(`    worst peak-yaw spread:    ${steadyYaw.toFixed(1)}%  (${steadyYawName})`);

console.log('\n  Mechanisms:');
console.log('    A. EDGE QUANTISATION of the key hold — FIXED, and this probe is what found it.');
console.log('       A hold of length L used to be seen only by the frames that ticked while it');
console.log('       was down, each ramping by rate x its own dt, so the steering it bought was');
console.log('       proportional to (ticks inside L) x frame period rather than to L. At 66.7ms');
console.log('       frames a 200ms hold bought 133ms of ramp; at 6.9ms frames, 194ms. Same');
console.log('       finger, 46% more steering at 144fps than at 15fps, rising monotonically the');
console.log('       whole way — and a 40ms flick was discarded outright on 40% of attempts at');
console.log('       15fps. InputController now integrates the time each control was ACTUALLY');
console.log('       down, taken from the event timestamps, and applies the held and unheld');
console.log('       portions of a frame in the order they happened. Measured on "catch gentle":');
console.log('       peak-steer spread 47.0% -> 9.3%, off-line deviation at 15fps 6.92m -> 0.13m.');
console.log('    B. ZERO-ORDER HOLD of the sampled steer across a frame\'s physics steps. This is');
console.log('       the residue in section 3, and it is inherent to sampling input once per frame:');
console.log('       a deflection that begins and ends inside one frame is never seen by the');
console.log('       physics at all. It bounds how good A can get. Section 2 isolates it — mean');
console.log('       steer error against a per-step ideal falls ~9x from 15fps to 144fps. Removing');
console.log('       it means ramping per 120Hz step rather than per frame, which is legitimate');
console.log('       for a KEY (the edges are timestamped, so it is reconstruction rather than');
console.log('       invention) but not for a stick (there is no sample between polls to use).');
console.log('    C. STEP-CEILING SATURATION, below ~15fps instantaneous. Not a frame-rate effect');
console.log('       on the INPUT — the whole simulation slows down. See the hitchy~23 row.');
console.log('    NOT a mechanism: the ramp rates themselves. Section 1 shows moveToward is');
console.log('    exactly dt-invariant — identical to nine decimal places at every rate.');
console.log('');
