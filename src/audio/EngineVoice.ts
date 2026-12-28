/**
 * The engine, built the way the real sound is made.
 *
 * One pressure pulse per cylinder firing, on the uneven gaps a 90-degree V6 with
 * three crank pins actually has (90/150/90/150...), each pulse a little early or
 * late and a little strong or weak, through resonant exhaust pipes, with gas
 * noise that rides on the pulses rather than sitting underneath them. A
 * streaming port of `film/src/engine.py`, whose constants were fitted there
 * against a recording; the numbers below are that file's `CFG['V6']`.
 *
 * No browser types: the same class runs in the audio worklet, in the fallback
 * node on the main thread, and in `scripts/renderEngineVoice.ts`, which is how
 * its spectrum gets compared with the Python original.
 *
 * COST. Every pulse shape in the original is a sum of functions (t/tau)e^(1-t/tau),
 * and that is exactly the impulse response of two identical one-pole filters in
 * series. So a pulse costs nothing to start and there is no convolution: four of
 * those pairs per voice, however many cylinders are firing.
 */
export interface EngineVoiceConfig {
  /** Firing points as fractions of a 720-degree cycle. */
  readonly fire: readonly number[];
  /** Crank speed this voice was fitted at the top of, rpm. */
  readonly top: number;
  readonly uneven: number;
  readonly tau: number;
  /** Exhaust resonances: frequency, Q, gain. */
  readonly res: ReadonlyArray<readonly [number, number, number]>;
  readonly roll: number;
  readonly turbo: number;
  readonly drive: number;
  readonly amplitudeJitter: number;
  readonly timingJitter: number;
  readonly gas: number;
  readonly mix: number;
  /** Brings full load at racing revs to unit rms before the saturation stage. */
  readonly norm: number;
}

/** 2014-on 1.6 litre turbo hybrid. */
export const V6: EngineVoiceConfig = {
  fire: [0, 90 / 720, 240 / 720, 330 / 720, 480 / 720, 570 / 720],
  top: 11_900,
  uneven: 0.108,
  tau: 0.000230,
  res: [[286, 3.0, 0.403], [649, 3.0, 0.948], [1131, 3.5, 0.803], [1787, 4.0, 0.172], [3059, 4.0, 0.109]],
  roll: 5971,
  turbo: 1,
  drive: 0.492,
  amplitudeJitter: 0.120,
  timingJitter: 0.0121,
  gas: 1.031,
  mix: 0.565,
  norm: 2.156,
};

/** The early-2000s scream. Nothing in the game selects it; it is here to be asked for. */
export const V10: EngineVoiceConfig = {
  fire: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
  top: 18_300,
  uneven: 0.495,
  tau: 0.000147,
  res: [[705, 3.0, 0.412], [1526, 3.0, 0.400], [2491, 3.5, 0.474], [3723, 4.0, 0.455], [5924, 4.0, 0.076]],
  roll: 13_533,
  turbo: 0,
  drive: 0.855,
  amplitudeJitter: 0.247,
  timingJitter: 0.0060,
  gas: 0.342,
  mix: 0.953,
  norm: 1.938,
};

/** Seconds the ignition is cut on an upshift, and what is left of the load. */
const CUT_S = 0.030;
const CUT_LOAD = 0.06;
/** Seconds of throttle blip on a downshift. */
const BLIP_S = 0.110;
/** Turns of the electric motor's field for each turn of the crank. */
const MOTOR_ORDER = 13.5;
/** One turn of that field as a sound: driving the car, and being driven by it. */
const WAVE = 1024;
const DRIVING = new Float32Array(WAVE + 1);
const CHARGING = new Float32Array(WAVE + 1);
for (let i = 0; i <= WAVE; i++) {
  const a = i / WAVE * 2 * Math.PI, two = Math.sin(a) + 0.34 * Math.sin(2 * a + 0.7);
  DRIVING[i] = two + 0.08 * Math.sin(3 * a);
  CHARGING[i] = two + 0.3 * Math.sin(3 * a);
}
/** How long after a pulse is due it is allowed to fire, so jitter can go both ways. */
const LATENCY = 48;

/** A biquad, transposed direct form II, coefficients fixed at construction. */
class Biquad {
  private z1 = 0;
  private z2 = 0;
  constructor(
    private readonly b0: number, private readonly b1: number, private readonly b2: number,
    private readonly a1: number, private readonly a2: number,
  ) {}

  run(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }

  /** Unity-gain resonator, the `peak` of the original. */
  static peak(f: number, q: number, sr: number): Biquad {
    const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr;
    const a = Math.sin(w) / (2 * q);
    const n = 1 + a;
    return new Biquad(a / n, 0, -a / n, -2 * Math.cos(w) / n, (1 - a) / n);
  }

  /** Second-order Butterworth. */
  static butter(kind: 'low' | 'high', f: number, sr: number): Biquad {
    const k = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr);
    const n = 1 / (1 + Math.SQRT2 * k + k * k);
    const a1 = 2 * (k * k - 1) * n;
    const a2 = (1 - Math.SQRT2 * k + k * k) * n;
    return kind === 'low'
      ? new Biquad(k * k * n, 2 * k * k * n, k * k * n, a1, a2)
      : new Biquad(n, -2 * n, n, a1, a2);
  }
}

/** Impulse response (t/tau)e^(1-t/tau): two one-poles in series. */
class Pulse {
  private y1 = 0;
  private y2 = 0;
  private readonly r: number;
  private readonly g: number;
  constructor(tauS: number, sr: number) {
    const n = tauS * sr;
    this.r = Math.exp(-1 / n);
    this.g = (Math.E / n) * this.r;
  }

  run(x: number): number {
    // Two poles at r with one sample of delay between: h[n] = n r^n.
    this.y2 = this.r * this.y2 + this.y1 * this.g;
    this.y1 = this.r * this.y1 + x;
    return this.y2;
  }
}

export class EngineVoice {
  /** Crank speed asked for, rpm, and load 0..1. Written by the host per block. */
  rpm = 4000;
  load = 0;
  /** True while the car is on its limiter: the ECU drops cylinders. */
  limiter = false;
  /** The electric motor on the crank: 1 driving flat out, -1 charging flat out, 0 idle. */
  motor = 0;

  private readonly c: EngineVoiceConfig;
  private readonly sr: number;
  private seed: number;

  private crank = 0;
  private rpmNow = 4000;
  private loadNow = 0;
  private next = 0;
  private wobble = 0;
  private wobble2 = 0;
  private boost = 0;

  private cut = 0;
  private blip = 0;
  private kick = 0;
  private motorNow = 0;
  private motorPhase = 0;
  private motorLevel = 0;
  /** What is left of a lift-off: the compressor's air finding its way back out. */
  private flutter = 0;
  private flutterPhase = 0;
  private flutterHz = 0;

  // Pulses waiting to land, as two short rings: fired under load, and off it.
  private readonly on = new Float64Array(256);
  private readonly off = new Float64Array(256);
  private at = 0;

  private readonly blowA: Pulse;
  private readonly blowB: Pulse;
  private readonly softA: Pulse;
  private readonly softB: Pulse;
  private envA = 0;
  private envB = 0;
  private readonly envR: number;
  private readonly gasHigh: Biquad;
  private readonly gasLow: Biquad;
  private readonly pipes: Biquad[];
  private readonly pipeGain: number[];
  private readonly highpass: Biquad;
  private readonly thumpHigh: Biquad;
  private readonly thumpLow: Biquad;
  private readonly hissHigh: Biquad;
  private readonly hissLow: Biquad;
  private readonly chuffHigh: Biquad;
  private readonly chuffLow: Biquad;
  private rollZ = 0;
  private readonly rollA: number;
  private readonly noiseScale: number;
  private gearPhaseA = 0;
  private gearPhaseB = 0;
  private turboPhase = 0;

  constructor(sampleRate: number, config: EngineVoiceConfig = V6, seed = 1) {
    const sr = sampleRate;
    this.sr = sr;
    this.c = config;
    this.seed = (seed * 2654435761) >>> 0 || 1;
    const tau = config.tau;
    this.blowA = new Pulse(tau, sr);
    this.blowB = new Pulse(tau * 2.6, sr);
    this.softA = new Pulse(tau * 2.4, sr);
    this.softB = new Pulse(tau * 5, sr);
    this.envR = Math.exp(-1 / (0.00022 / Math.SQRT2 * sr));
    this.gasHigh = Biquad.butter('high', 500, sr);
    this.gasLow = Biquad.butter('low', 9500, sr);
    this.pipes = config.res.map(([f, q]) => Biquad.peak(f, q, sr));
    this.pipeGain = config.res.map(([, , g]) => g * 1.6);
    this.highpass = Biquad.butter('high', 70, sr);
    this.thumpHigh = Biquad.butter('high', 140, sr);
    this.thumpLow = Biquad.butter('low', 1400, sr);
    this.hissHigh = Biquad.butter('high', 3200, sr);
    this.hissLow = Biquad.butter('low', 7000, sr);
    this.chuffHigh = Biquad.butter('high', 900, sr);
    this.chuffLow = Biquad.butter('low', 3400, sr);
    this.rollA = 1 - Math.exp(-2 * Math.PI * config.roll / sr);
    // The original's noise is unit variance per sample at 48 kHz. Same loudness
    // per hertz at whatever rate the browser runs.
    this.noiseScale = Math.sqrt(sr / 48_000);
    // Do not start every car on the same crank angle.
    this.crank = this.uniform();
    while (this.next < config.fire.length && config.fire[this.next] <= this.crank) this.next++;
    if (this.next === config.fire.length) { this.next = 0; this.crank -= 1; }
  }

  shiftUp(): void { this.cut = CUT_S; }
  shiftDown(): void { this.blip = BLIP_S; }

  private uniform(): number {
    let x = this.seed;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this.seed = x;
    return x / 4294967296;
  }

  private normal(): number {
    const a = Math.max(this.uniform(), 1e-9);
    return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * this.uniform());
  }

  /** Unit variance, flat distribution: cheap, and through a filter it is the same noise. */
  private white(): number { return (this.uniform() - 0.5) * 3.4641; }

  private fire(cylinder: number): void {
    const c = this.c;
    const L = this.loadNow;
    const perFiring = this.sr * 120 / Math.max(this.rpmNow, 500) / c.fire.length;
    const at = Math.min(Math.max(
      LATENCY + this.normal() * c.timingJitter * perFiring, 0), 250);
    const i = Math.floor(at);
    const f = at - i;
    const strength = (1 + c.uneven * Math.sin(cylinder * 2.4 + 1))
      * Math.max(1 + c.amplitudeJitter * this.normal(), 0.1)
      * (cylinder % 2 ? 1.1 : 0.9);
    // Unburnt charge going off in the pipe with the throttle shut.
    const crack = this.uniform() < 0.05 * (1 - L) ? 1 + 2.5 * this.uniform() : 0;
    const dropped = this.limiter && this.uniform() < 0.55;
    const on = dropped ? 0 : strength * L;
    const off = strength * (0.12 + 0.12 * (1 - L)) + crack * 0.5 + (dropped ? 0.25 : 0);
    const a = (this.at + i) & 255;
    const b = (a + 1) & 255;
    this.on[a] += on * (1 - f); this.on[b] += on * f;
    this.off[a] += off * (1 - f); this.off[b] += off * f;
  }

  /**
   * Writes `n` samples of exhaust, and of the mechanical noise the driver hears
   * and nobody else does (gear whine, turbo), into the two buffers.
   */
  render(exhaust: Float32Array, mech: Float32Array | null, n: number): void {
    const c = this.c;
    const dt = 1 / this.sr;
    const rpmA = 1 - Math.exp(-dt / 0.011);
    const loadA = 1 - Math.exp(-dt / 0.0024);
    const wobA = Math.exp(-dt / 0.012);
    const wobG = Math.sqrt(1 - wobA * wobA) * 1.35;
    const kickR = Math.exp(-dt / 0.030);
    const boostA = 1 - Math.exp(-2 * Math.PI * 2.5 * dt);
    const flutterR = Math.exp(-dt / 0.15);
    const pipes = this.pipes;
    const gains = this.pipeGain;
    const TAU = 2 * Math.PI;
    // The motor's level moves slowly enough to be worked out once for the lot.
    this.motorNow += (this.motor - this.motorNow) * (1 - Math.exp(-n * dt / 0.045));
    const motorAt = Math.pow(Math.abs(this.motorNow), 0.6);
    const motorStep = motorAt > 0.03 ? (motorAt - this.motorLevel) / n : -this.motorLevel / n;
    const motorWave = this.motorNow < 0 ? CHARGING : DRIVING;
    const rough = this.motorNow < 0 ? 0.45 : 0.16;

    for (let k = 0; k < n; k++) {
      // --- What the crank is doing -------------------------------------------
      this.wobble = wobA * this.wobble + wobG * this.white();
      this.wobble2 += (this.wobble - this.wobble2) * (1 - wobA);
      let load = this.load;
      if (this.cut > 0) {
        load *= CUT_LOAD;
        this.cut -= dt;
        // The torque arriving back in one lump is the crack of the upshift.
        if (this.cut <= 0) this.kick = 1;
      }
      if (this.blip > 0) {
        load = Math.max(load, 0.85 * Math.sin(Math.PI * (1 - this.blip / BLIP_S)));
        this.blip -= dt;
      }
      this.kick *= kickR;
      this.loadNow += (load - this.loadNow) * loadA;
      this.rpmNow += (this.rpm - this.rpmNow) * rpmA;
      const rpm = this.rpmNow * (1 + 0.0035 * this.wobble2);

      this.crank += rpm / 120 * dt;
      while (true) {
        const due = c.fire[this.next];
        if (this.crank < due) break;
        this.fire(this.next);
        this.next++;
        if (this.next === c.fire.length) {
          this.next = 0;
          this.crank -= 1;
        }
      }
      // `next` wrapped with the crank still short of the end of its cycle: the
      // subtraction above leaves it negative until then, which is what it means.

      // --- Pressure at the valve ----------------------------------------------
      const slot = this.at;
      const on = this.on[slot];
      const off = this.off[slot];
      this.on[slot] = 0;
      this.off[slot] = 0;
      this.at = (slot + 1) & 255;
      let p = this.blowA.run(on) - 0.55 * this.blowB.run(on)
        + this.softA.run(off) - 0.6 * this.softB.run(off);
      const er = this.envR;
      this.envA = er * this.envA + (1 - er) * p * p;
      this.envB = er * this.envB + (1 - er) * this.envA;
      p += c.gas * Math.sqrt(this.envB)
        * this.gasLow.run(this.gasHigh.run(this.white() * this.noiseScale));

      // --- The pipes ----------------------------------------------------------
      let x = c.mix * p;
      for (let r = 0; r < pipes.length; r++) x += gains[r] * pipes[r].run(p);
      x *= c.norm * (1 + 0.55 * this.kick);
      x = Math.tanh(c.drive * (x + 0.12 * x * x)) / c.drive;
      this.rollZ += this.rollA * (x - this.rollZ);
      x = this.highpass.run(this.rollZ);
      if (this.kick > 0.002) {
        x += 0.5 * this.kick
          * this.thumpLow.run(this.thumpHigh.run(this.white() * this.noiseScale));
      }

      // --- The electric motor -------------------------------------------------
      // Geared to the crank, so it climbs and drops with the revs, but far above
      // them. Charging, it is loaded the other way and sounds rougher for it.
      let whine = 0;
      this.motorLevel += motorStep;
      if (this.motorLevel > 0.001) {
        this.motorPhase += rpm / 60 * MOTOR_ORDER * dt;
        if (this.motorPhase >= 1) this.motorPhase -= 1;
        const w = this.motorPhase * WAVE, i = w | 0;
        whine = this.motorLevel * (1 + rough * this.wobble2)
          * (motorWave[i] + (motorWave[i + 1] - motorWave[i]) * (w - i));
      }

      // --- Lifting off ----------------------------------------------------------
      // The turbo is still pushing when the throttle shuts, and the air comes back
      // through the compressor in gulps. A gear change is over before it starts.
      this.boost += (this.loadNow - this.boost) * boostA;
      if (c.turbo && this.load < 0.12 && this.boost > 0.62 && this.loadNow < 0.2 && this.cut <= 0 && this.flutter < 0.05) {
        this.flutter = this.boost;
        this.flutterPhase = 0;
        this.flutterHz = 31;
      }
      let gulp = 0;
      if (this.flutter > 0.03) {
        this.flutterPhase += this.flutterHz * dt;
        if (this.flutterPhase >= 1) this.flutterPhase -= 1;
        this.flutterHz += (19 - this.flutterHz) * 3.2 * dt;
        const s = this.flutterPhase;
        gulp = this.flutter * (s < 0.12 ? s / 0.12 : Math.exp(-(s - 0.12) * 5.5))
          * this.chuffLow.run(this.chuffHigh.run(this.white() * this.noiseScale));
        this.flutter = this.load > 0.3 ? this.flutter * flutterR * flutterR : this.flutter * flutterR;
      }
      exhaust[k] = x + 0.045 * whine + 0.17 * gulp;

      // --- Inside the car -----------------------------------------------------
      if (mech) {
        this.gearPhaseA = (this.gearPhaseA + rpm / 60 * 10.2 * dt) % 1;
        this.gearPhaseB = (this.gearPhaseB + rpm / 60 * 17.7 * dt) % 1;
        this.turboPhase = (this.turboPhase + (1250 + 850 * this.boost) * dt) % 1;
        mech[k] = 1.6 * (
          0.020 * Math.sin(TAU * this.gearPhaseA) * (1 + 0.4 * this.wobble2)
          + 0.012 * Math.sin(TAU * this.gearPhaseB)
          + c.turbo * (0.016 * Math.sin(TAU * this.turboPhase)
            + 0.030 * this.boost
              * this.hissLow.run(this.hissHigh.run(this.white() * this.noiseScale))))
          + 0.058 * whine + 0.11 * gulp;
      }
    }
  }
}
