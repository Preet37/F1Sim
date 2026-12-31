import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';
import { clamp, clamp01 } from '../core/MathUtils';
import { V6 } from './EngineVoice';
import {
  BODY_NUMBERS, CONTROL_STRIDE, EngineBank, EVENT_DOWN, EVENT_NONE, EVENT_UP, EXTRA_OUTPUTS,
} from './EngineBank';

/** Where the microphone is. World metres, the camera's own axes. */
export interface Listener {
  x: number;
  y: number;
  z: number;
  /** Camera heading, radians. */
  yaw: number;
  /** The camera is on or in the car being followed. */
  onboard: boolean;
}

const RIVALS = 5;
const VOICES = RIVALS + 1;
const OUTPUTS = VOICES + EXTRA_OUTPUTS;
/** The most the electric motor can give or take under the rules, watts. */
const MOTOR_FULL_W = 350_000;
/** Level of the kerbs and the floor inside the car. */
const BODY_LEVEL = 0.5;
/** Seconds the load on the floor is averaged over; the one in `EffectsDirector`. */
const PLANK_MEAN_TAU_S = 1.4;
/** Beyond this a rival is under the noise floor of the car being driven. */
const RIVAL_RANGE_M = 230;
const C_SOUND = 340;
/** Longest path a voice can be delayed by, seconds. */
const MAX_DELAY_S = 1.5;

/** Level of the followed car's exhaust, unit rms in. */
const OWN_LEVEL = 0.36;
const RIVAL_LEVEL = 0.40;
/** Distance at which a rival has lost half its level, metres. */
const RIVAL_REF_M = 11;

/** One source in the open air: a direct path, and a bounce off the nearest wall. */
interface Path {
  delay: DelayNode;
  air: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  bounceDelay: DelayNode;
  bounceGain: GainNode;
  bouncePan: StereoPannerNode;
  /** Current one-way travel time, for spotting a cut. */
  delayS: number;
}

/** What each voice is following. */
interface Slot {
  car: number;
  gear: number;
  event: number;
  rpm: number;
  /** Seconds this slot stays silent after being handed a different car. */
  hush: number;
}

/**
 * Every engine that can be heard, placed in the world.
 *
 * The voices are synthesised on the audio thread (`EngineVoice`). This side
 * decides who is audible, tells each voice what its car is doing, and puts it
 * at the end of a length of air. Air is a DelayNode as long as the distance: the
 * Doppler shift is then not a formula but what happens to a sound whose path is
 * getting shorter, and it moves the exhaust note, the pipes and the crackle
 * together, which a pitch multiplier does not.
 */
export class EngineSound {
  private node: AudioNode | null = null;
  private post: ((m: Float32Array) => void) | null = null;
  private readonly paths: Path[] = [];
  private mechGain!: GainNode;
  private bodyGain!: GainNode;
  /** Recent mean of the load on the floor, as `EffectsDirector` keeps for the sparks. */
  private plankSlow = 0;
  private readonly slots: Slot[] = [];
  private readonly message = new Float32Array(VOICES * CONTROL_STRIDE + BODY_NUMBERS);
  /** 'worklet', 'main-thread', or 'none' until one of them is running. */
  backend: 'none' | 'worklet' | 'main-thread' = 'none';

  constructor(
    private readonly ctx: AudioContext,
    /** The followed car, and everybody else, so that each has its own volume. */
    private readonly out: AudioNode,
    private readonly rivals: AudioNode,
    /** What the walls give back of each, after the same volumes. */
    private readonly reverb: AudioNode,
    private readonly rivalsReverb: AudioNode,
    /** Kerbs and the road, which have a volume of their own. */
    private readonly road: AudioNode,
  ) {
    for (let i = 0; i < VOICES; i++) {
      this.slots.push({ car: -1, gear: 0, event: EVENT_NONE, rpm: 4000, hush: 0 });
    }
  }

  async start(): Promise<void> {
    const ctx = this.ctx;
    const outputs: AudioNode[] = [];
    const outputOf: number[] = [];
    try {
      if (!ctx.audioWorklet) throw new Error('no AudioWorklet here');
      const url = (await import('./engineProcessor.ts?worker&url')).default;
      await ctx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(ctx, 'f1-engines', {
        numberOfInputs: 0,
        numberOfOutputs: OUTPUTS,
        outputChannelCount: new Array(OUTPUTS).fill(1),
        processorOptions: { voices: VOICES },
      });
      this.post = (m) => node.port.postMessage(m);
      this.node = node;
      for (let i = 0; i < OUTPUTS; i++) { outputs.push(node); outputOf.push(i); }
      this.backend = 'worklet';
    } catch (err) {
      // AudioWorklet exists only in a secure context, so a phone opening the dev
      // server by its LAN address does not have one. The same voices run on the
      // main thread there, at the price of a longer buffer.
      if (import.meta.env?.DEV) console.info('[audio] engine voices on the main thread:', err);
      const bank = new EngineBank(ctx.sampleRate, VOICES);
      const node = ctx.createScriptProcessor(1024, 0, OUTPUTS);
      const buffers: Float32Array[] = [];
      node.onaudioprocess = (e) => {
        for (let i = 0; i < OUTPUTS; i++) buffers[i] = e.outputBuffer.getChannelData(i);
        bank.render(buffers, e.outputBuffer.length);
      };
      const split = ctx.createChannelSplitter(OUTPUTS);
      node.connect(split);
      this.post = (m) => bank.control(m);
      this.node = node;
      for (let i = 0; i < OUTPUTS; i++) { outputs.push(split); outputOf.push(i); }
      this.backend = 'main-thread';
    }

    for (let i = 0; i < VOICES; i++) {
      const k = i === 0 ? 0 : i + 1;
      this.paths.push(this.path(outputs[k], outputOf[k], i === 0 ? this.out : this.rivals,
        i === 0 ? this.reverb : this.rivalsReverb));
    }
    this.mechGain = ctx.createGain();
    this.mechGain.gain.value = 0;
    outputs[1].connect(this.mechGain, outputOf[1]);
    this.mechGain.connect(this.out);

    const ears = ctx.createChannelMerger(2);
    outputs[VOICES + 1].connect(ears, outputOf[VOICES + 1], 0);
    outputs[VOICES + 2].connect(ears, outputOf[VOICES + 2], 1);
    this.bodyGain = ctx.createGain();
    this.bodyGain.gain.value = 0;
    ears.connect(this.bodyGain).connect(this.road);
  }

  private path(from: AudioNode, output: number, out: AudioNode, reverb: AudioNode): Path {
    const ctx = this.ctx;
    const delay = ctx.createDelay(MAX_DELAY_S);
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 9000;
    air.Q.value = 0.3;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    from.connect(delay, output);
    delay.connect(air).connect(gain).connect(pan);
    pan.connect(out);
    pan.connect(reverb);

    // Concrete throws back the middle of the spectrum and keeps the top.
    const bounceDelay = ctx.createDelay(MAX_DELAY_S);
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 3600;
    const bounceGain = ctx.createGain();
    bounceGain.gain.value = 0;
    const bouncePan = ctx.createStereoPanner();
    from.connect(bounceDelay, output);
    bounceDelay.connect(wall).connect(bounceGain).connect(bouncePan);
    bouncePan.connect(out);
    bouncePan.connect(reverb);
    return { delay, air, gain, pan, bounceDelay, bounceGain, bouncePan, delayS: 0 };
  }

  update(dt: number, engine: RaceEngine, followed: CarEntry, ear: Listener): void {
    if (!this.post) return;
    this.assign(engine, followed, ear);

    for (let i = 0; i < VOICES; i++) {
      const slot = this.slots[i];
      const at = i * CONTROL_STRIDE;
      const car = slot.car >= 0 ? engine.cars[slot.car] : null;
      if (!car) {
        this.message[at + 4] = 0;
        this.ramp(this.paths[i].gain.gain, 0, 0.05);
        this.ramp(this.paths[i].bounceGain.gain, 0, 0.05);
        continue;
      }
      slot.hush = Math.max(0, slot.hush - dt);
      this.drive(slot, at, car, engine, dt);
      this.place(this.paths[i], slot, car, engine, ear, i === 0);
    }
    // Inside the car the gears and the turbo are as loud as the exhaust behind.
    const running = !(followed.retired);
    this.ramp(this.mechGain.gain, running && ear.onboard ? 1.5 : running ? 0.25 : 0, 0.08);
    this.feel(dt, followed, engine.weather.wetness);
    const away = ear.onboard ? 0
      : Math.hypot(followed.physics.position.x - ear.x, followed.physics.position.y - ear.z);
    this.ramp(this.bodyGain.gain, running ? BODY_LEVEL * (ear.onboard ? 1 : 9 / (9 + away)) : 0, 0.05);
    this.post(this.message);
    for (const s of this.slots) s.event = EVENT_NONE;
  }

  silence(): void {
    for (const p of this.paths) {
      this.ramp(p.gain.gain, 0, 0.12);
      this.ramp(p.bounceGain.gain, 0, 0.12);
    }
    if (this.mechGain) this.ramp(this.mechGain.gain, 0, 0.12);
    if (this.bodyGain) this.ramp(this.bodyGain.gain, 0, 0.12);
    this.message.fill(0);
    this.post?.(this.message);
  }

  dispose(): void {
    this.node?.disconnect();
    this.node = null;
    this.post = null;
  }

  // =========================================================================

  private readonly bestIdx = new Int32Array(RIVALS);
  private readonly bestDist = new Float64Array(RIVALS);

  /** The followed car, then the nearest five to the microphone. */
  private assign(engine: RaceEngine, followed: CarEntry, ear: Listener): void {
    this.give(this.slots[0], followed.index, followed);
    const idx = this.bestIdx.fill(-1);
    const dist = this.bestDist.fill(Infinity);
    for (const car of engine.cars) {
      if (car === followed || car.retired || car.eliminated || car.withdrawn) continue;
      const d = Math.hypot(car.physics.position.x - ear.x, car.physics.position.y - ear.z);
      if (d > RIVAL_RANGE_M) continue;
      for (let k = 0; k < RIVALS; k++) {
        if (d >= dist[k]) continue;
        for (let j = RIVALS - 1; j > k; j--) { dist[j] = dist[j - 1]; idx[j] = idx[j - 1]; }
        dist[k] = d;
        idx[k] = car.index;
        break;
      }
    }
    // A car already being heard keeps its voice. Dealing the voices out by rank
    // every frame would slide each one between two unrelated engines whenever
    // the order of distance changed, which in a pack is constantly.
    for (let i = 1; i < VOICES; i++) {
      const at = idx.indexOf(this.slots[i].car);
      if (this.slots[i].car >= 0 && at >= 0) idx[at] = -1;
      else this.slots[i].car = -1;
    }
    for (let k = 0; k < RIVALS; k++) {
      if (idx[k] < 0) continue;
      const free = this.slots.find((s, i) => i > 0 && s.car < 0);
      if (free) this.give(free, idx[k], engine.cars[idx[k]]);
    }
  }

  private give(slot: Slot, index: number, car: CarEntry): void {
    if (slot.car === index) return;
    slot.car = index;
    slot.gear = car.physics.gear;
    slot.event = EVENT_NONE;
    slot.rpm = car.physics.rpm;
    slot.hush = 0.12;
  }

  /** What this car's engine is doing, for its voice. */
  private drive(slot: Slot, at: number, car: CarEntry, engine: RaceEngine, dt: number): void {
    const p = car.physics;
    const redline = p.spec.redlineRpm;
    let throttle = car.isPlayer ? car.appliedControls.throttle : car.ai?.controls.throttle ?? 0;
    let rpm = p.rpm;

    // The physics reports the revs the road implies, so a car standing still
    // idles however hard it is being revved, and the first two seconds of every
    // launch are a tractor. A driver holds the revs and slips the clutch.
    const holding = !engine.started && !engine.formation && !car.inPitLane && !car.jumped;
    if (holding && !car.isPlayer) throttle = 0.22 + 0.10 * engine.startLightsLit;
    if (p.gear === 1 && throttle > 0.02) {
      rpm = Math.max(rpm, redline * (0.34 + 0.40 * throttle));
    }
    const follow = rpm > slot.rpm ? 9 : 6;
    slot.rpm = Math.abs(rpm - slot.rpm) > redline * 0.03 && p.gear === slot.gear && p.speedMs < 25
      ? slot.rpm + (rpm - slot.rpm) * Math.min(1, follow * dt) : rpm;

    if (p.gear !== slot.gear) {
      if (p.gear > slot.gear && throttle > 0.3) slot.event = EVENT_UP;
      else if (p.gear < slot.gear && p.gear > 0) slot.event = EVENT_DOWN;
      slot.gear = p.gear;
    }

    const m = this.message;
    // The rule book's 15,000 is a ceiling nobody reaches: fuel flow is capped, so
    // these engines are shifted at about 12,000 and that is the note people know.
    m[at] = slot.rpm * (V6.top / redline);
    m[at + 1] = clamp01(throttle) * (holding ? 0.6 : 1);
    m[at + 2] = p.rpmFraction > 0.988 && throttle > 0.4 ? 1 : 0;
    m[at + 3] = slot.event;
    m[at + 4] = car.retired && p.speedMs < 1 ? 0 : 1;
    m[at + 5] = holding ? 0 : clamp((p.ersDeployW - p.ersHarvestW) / MOTOR_FULL_W, -1, 1);
  }

  /** What the road is doing to the followed car: its wheels, its tyres and its floor. */
  private feel(dt: number, car: CarEntry, wetness: number): void {
    const p = car.physics;
    const m = this.message, at = VOICES * CONTROL_STRIDE;
    m[at] = p.speedMs;
    for (let w = 0; w < 4; w++) m[at + 1 + w] = p.wheelSurface[w] === 'curb' ? 1 : 0;
    // The rule the sparks go by: a floor that is steadily down is polishing the
    // road, and one that has just arrived on it is grinding.
    this.plankSlow += (p.plankLoad - this.plankSlow) * (1 - Math.exp(-dt / PLANK_MEAN_TAU_S));
    const bite = Math.max(0, p.plankLoad - this.plankSlow * 0.85) + 0.12 * p.plankLoad;
    m[at + 5] = clamp01(bite * 1.3) * clamp01((p.speedMs - 20) / 30);
    for (let w = 0; w < 4; w++) {
      m[at + 6 + w] = p.wheelSurface[w] === 'gravel' ? 1 : 0;
      // The tyre model keeps one flat spot for an axle. Two wheels are never as flat as each other.
      m[at + 10 + w] = (w < 2 ? p.frontTires : p.rearTires).flatSpotDepth * (w & 1 ? 0.55 : 1);
      m[at + 14 + w] = car.tyreLeak[w] > 0 ? clamp01(1 - p.tyreAir[w] / 0.6) : 0;
    }
    // Water under a locked tyre takes the grip away, and most of the noise with it.
    m[at + 18] = p.frontLockup * (1 - 0.8 * wetness);
    m[at + 19] = p.rearLockup * (1 - 0.8 * wetness);
  }

  /** Puts a voice where its car is. */
  private place(
    path: Path, slot: Slot, car: CarEntry, engine: RaceEngine, ear: Listener, own: boolean,
  ): void {
    const p = car.physics;
    const dx = p.position.x - ear.x;
    const dz = p.position.y - ear.z;
    const flat = Math.hypot(dx, dz);
    const node = engine.track.indexAt(car.s);
    const d = Math.hypot(flat, ear.y - engine.track.elevation[node] - 0.6);
    const onboard = own && ear.onboard;

    // Sound leaves the back of the car. Ahead of it you hear the car coming as
    // a hiss and a whine; it opens up as it goes past.
    const behind = flat < 0.5 ? 1
      : -(dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / flat;
    const facing = 0.78 - 0.22 * -behind;

    let level: number;
    if (onboard) level = OWN_LEVEL * 0.8;
    else if (own) level = OWN_LEVEL * Math.min(1, 14 / (d + 7));
    else {
      level = RIVAL_LEVEL * facing * RIVAL_REF_M / (RIVAL_REF_M + d)
        * clamp01((RIVAL_RANGE_M - d) / 60);
    }
    // Air takes the top off with distance; bodywork does it to a driver.
    // Everybody else reaches a driver through the helmet as well.
    const cutoff = onboard ? 4800 : (ear.onboard ? 0.55 : 1) * clamp(15_000 * Math.exp(-d / 85) * (0.7 + 0.3 * facing), 700, 15_000);

    // Pan by bearing from where the camera points.
    const cos = Math.cos(ear.yaw);
    const sin = Math.sin(ear.yaw);
    const side = onboard || flat < 0.5 ? 0 : (dx * cos - dz * sin) / flat;

    // The nearest wall, as an image of the car behind it.
    const walls = engine.world.barrierOffsets;
    const half = engine.track.halfWidthAt(car.s);
    // Zero means no wall there: put it far enough off to say nothing.
    const toLeft = Math.max(1, half + (walls.left[node] || 60) - car.lateral);
    const toRight = Math.max(1, half + (walls.right[node] || 60) + car.lateral);
    const near = Math.min(toLeft, toRight);
    const bounceM = d + near * 2;

    const t = Math.min(onboard ? 0 : d / C_SOUND, MAX_DELAY_S);
    // A camera cut, or a voice given another car, is a jump in distance, and a
    // delay line dragged across one is a siren. Drop out, move, come back.
    if (Math.abs(t - path.delayS) > 0.045) slot.hush = Math.max(slot.hush, 0.05);
    const now = this.ctx.currentTime;
    const jump = slot.hush > 0;
    if (jump) {
      path.delay.delayTime.cancelScheduledValues(now);
      path.delay.delayTime.setValueAtTime(t, now + 0.03);
    } else this.ramp(path.delay.delayTime, t, 0.028);
    this.ramp(path.bounceDelay.delayTime, Math.min(bounceM / C_SOUND, MAX_DELAY_S), 0.05);
    path.delayS = t;

    const hushed = jump ? 0 : 1;
    this.ramp(path.gain.gain, level * hushed, jump ? 0.008 : 0.03);
    this.ramp(path.air.frequency, cutoff, 0.05);
    this.ramp(path.pan.pan, clamp(side * clamp01(d / 6), -0.9, 0.9), 0.05);
    const wall = level * 0.55 * 9 / (9 + near * 2) * hushed;
    this.ramp(path.bounceGain.gain, wall, 0.05);
    this.ramp(path.bouncePan.pan, toLeft < toRight ? -0.6 : 0.6, 0.12);
  }

  private ramp(param: AudioParam, value: number, tau: number): void {
    param.setTargetAtTime(Number.isFinite(value) ? value : 0, this.ctx.currentTime, tau);
  }
}
