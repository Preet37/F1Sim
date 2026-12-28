import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';
import { clamp01 } from '../core/MathUtils';
import type { Listener } from './EngineSound';

/**
 * Everything heard that is not a car: the rain, the water on the road, the
 * spray off the car ahead, thunder, and the people in the stands.
 *
 * All of it is made here. The two crowd loops and the patter of drops are
 * rendered once by an `OfflineAudioContext`, which works on its own thread, so
 * nothing about them costs a frame.
 */

/** Distance at which a stand is half as loud as beside it. */
const STAND_REF_M = 42;
/** Where a crowd is no longer heard over a car. */
const STAND_RANGE_M = 420;
/** The plume behind a car is loud for about this far. */
const SPRAY_RANGE_M = 70;
/** Seconds of crowd before it repeats, and the overlap that hides the join. */
const LOOP_S = 9;
const JOIN_S = 1;

interface Stand { x: number; z: number; size: number }

/** What the layer is doing now. Read by the audio probe. */
export interface SurroundState {
  rain: number;
  hiss: number;
  spray: number;
  crowd: number;
  cheer: number;
  pan: number;
}

export class Surround {
  readonly state: SurroundState = { rain: 0, hiss: 0, spray: 0, crowd: 0, cheer: 0, pan: 0 };

  private readonly rainGain: GainNode;
  private readonly rainTone: BiquadFilterNode;
  private readonly patterGain: GainNode;
  private readonly hissGain: GainNode;
  private readonly hissBand: BiquadFilterNode;
  private readonly sprayGain: GainNode;
  private readonly sprayBand: BiquadFilterNode;
  private readonly sprayPan: StereoPannerNode;
  private readonly murmurGain: GainNode;
  private readonly cheerGain: GainNode;
  private readonly crowdPan: StereoPannerNode;
  /** Shut on a driver by the helmet and the car, open to a camera outside. */
  private readonly crowdTone: BiquadFilterNode;
  private readonly thunderGain: GainNode;

  private stands: Stand[] = [];
  private standsOf: unknown = null;
  private swell = 0;
  private lastPosition = 0;
  private wasStarted = false;
  private wasFinished = false;
  private nextThunder = 0;
  private cheerLoop: AudioBuffer | null = null;

  constructor(
    private readonly ctx: AudioContext, private readonly noise: AudioBuffer,
    track: AudioNode, crowd: AudioNode,
  ) {
    const filter = (type: BiquadFilterType, hz: number, q: number): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = hz; f.Q.value = q;
      return f;
    };
    const quiet = (): GainNode => { const g = ctx.createGain(); g.gain.value = 0; return g; };
    const loop = (buffer: AudioBuffer, rate = 1, offset = 0): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
      s.start(0, offset);
      return s;
    };

    // Rain on the ground all round: no pitch, a soft top and little below.
    this.rainGain = quiet();
    this.rainTone = filter('lowpass', 7000, 0.4);
    loop(noise, 0.94, 0.3).connect(filter('highpass', 900, 0.5)).connect(this.rainTone).connect(this.rainGain).connect(track);
    this.patterGain = quiet();
    this.patterGain.connect(track);

    // A tread cutting through standing water, and water torn off by a car ahead.
    this.hissGain = quiet();
    this.hissBand = filter('bandpass', 2600, 0.55);
    loop(noise, 1.07, 0.9).connect(this.hissBand).connect(this.hissGain).connect(track);
    this.sprayGain = quiet();
    this.sprayBand = filter('bandpass', 900, 0.4);
    this.sprayPan = ctx.createStereoPanner();
    loop(noise, 0.81, 1.4).connect(this.sprayBand).connect(this.sprayGain).connect(this.sprayPan).connect(track);

    this.thunderGain = ctx.createGain();
    this.thunderGain.gain.value = 1;
    this.thunderGain.connect(track);

    this.crowdTone = filter('lowpass', 9000, 0.3);
    this.crowdPan = ctx.createStereoPanner();
    this.murmurGain = quiet();
    this.cheerGain = quiet();
    this.murmurGain.connect(this.crowdTone);
    this.cheerGain.connect(this.crowdTone);
    this.crowdTone.connect(this.crowdPan).connect(crowd);

    void renderPatter(ctx.sampleRate).then((b) => { if (b) loop(b).connect(this.patterGain); });
    void renderCrowd(ctx.sampleRate, false).then((b) => { if (b) loop(b).connect(this.murmurGain); });
    void renderCrowd(ctx.sampleRate, true).then((b) => { if (b) { this.cheerLoop = b; loop(b).connect(this.cheerGain); } });
  }

  update(dt: number, engine: RaceEngine, followed: CarEntry, ear: Listener): void {
    const now = this.ctx.currentTime;
    const weather = engine.weather;
    const p = followed.physics;
    const speed = p.speedMs;
    const rain = clamp01(weather.rainRate);
    const node = engine.track.indexAt(followed.s);
    const water = clamp01(weather.surface.waterAt(node, followed.lateral));
    const away = ear.onboard ? 0 : Math.hypot(p.position.x - ear.x, p.position.y - ear.z);
    const near = ear.onboard ? 1 : 12 / (12 + away);

    // --- Rain -------------------------------------------------------------
    // Through a helmet it is a dull roar with single drops hitting the car in
    // front of it. From outside it is the bright hiss and no drops at all.
    const falling = Math.pow(rain, 0.7);
    this.state.rain = falling * (ear.onboard ? 0.04 : 0.055);
    this.to(this.rainGain.gain, this.state.rain, 0.6);
    this.to(this.rainTone.frequency, ear.onboard ? 2400 : 8200, 0.12);
    // Driving into it meets more drops than standing in it.
    this.to(this.patterGain.gain, ear.onboard ? falling * (0.13 + 0.2 * clamp01(speed / 80)) : 0, 0.25);

    // --- Water on the road --------------------------------------------------
    this.state.hiss = water * clamp01((speed - 4) / 62) * 0.15 * near * (followed.retired ? 0 : 1);
    this.to(this.hissGain.gain, this.state.hiss, 0.1);
    this.to(this.hissBand.frequency, 1700 + clamp01(speed / 90) * 2300, 0.1);

    // --- The car ahead ------------------------------------------------------
    let loudest = 0, side = 0;
    if (water > 0.08) {
      for (const car of engine.cars) {
        if (car === followed || car.retired || car.inPitLane) continue;
        const dx = car.physics.position.x - ear.x, dz = car.physics.position.y - ear.z;
        const d = Math.hypot(dx, dz);
        if (d > SPRAY_RANGE_M) continue;
        // Its water goes backwards, so it is loud from behind it.
        const ahead = d < 1 ? 1 : -(dx * Math.sin(ear.yaw) + dz * Math.cos(ear.yaw)) / d;
        const level = clamp01(car.physics.speedMs / 75) ** 2 * (1 - d / SPRAY_RANGE_M) ** 1.5 * (0.3 + 0.7 * Math.max(0, ahead));
        if (level > loudest) { loudest = level; side = d < 1 ? 0 : (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d; }
      }
    }
    this.state.spray = loudest * water * 0.34;
    this.to(this.sprayGain.gain, this.state.spray, 0.14);
    this.to(this.sprayPan.pan, Math.max(-0.85, Math.min(0.85, side)), 0.12);
    this.to(this.sprayBand.frequency, 620 + loudest * 900, 0.14);

    // --- Thunder ------------------------------------------------------------
    // Heavy rain only, a long way off, and never on a beat.
    if (rain > 0.55) {
      if (this.nextThunder === 0) this.nextThunder = now + 8 + Math.random() * 25;
      else if (now > this.nextThunder) {
        this.thunder(0.1 + 0.16 * (rain - 0.55) / 0.45);
        this.nextThunder = now + 26 + Math.random() * 60;
      }
    } else this.nextThunder = 0;

    this.crowd(dt, engine, followed, ear, rain);
  }

  /**
   * People, where there are people.
   *
   * The murmur follows the nearest stands. The cheer is for something having
   * happened: the start, a pass near the front, and the flag.
   */
  private crowd(dt: number, engine: RaceEngine, followed: CarEntry, ear: Listener, rain: number): void {
    if (this.standsOf !== engine) {
      this.standsOf = engine;
      this.stands = engine.world.scenery
        .filter((i) => i.kind === 'grandstand' || i.kind === 'mainstand')
        .map((i) => ({ x: i.x, z: i.z, size: i.kind === 'mainstand' ? 2.2 : 1 }));
      this.swell = 0;
      this.lastPosition = 0;
      this.wasStarted = engine.started;
      this.wasFinished = false;
    }

    if (engine.started && !this.wasStarted) this.swell = 1;
    this.wasStarted = engine.started;
    if (followed.finished && !this.wasFinished) this.swell = Math.max(this.swell, 1 - clamp01((followed.position - 1) / 12) * 0.6);
    this.wasFinished = followed.finished;
    const pos = followed.position;
    if (this.lastPosition > 0 && pos !== this.lastPosition && engine.started) {
      this.swell = Math.max(this.swell, clamp01((16 - Math.min(pos, this.lastPosition)) / 14) * 0.85);
    }
    this.lastPosition = pos;
    this.swell *= Math.exp(-dt / 3.2);

    let level = 0, pan = 0;
    for (const s of this.stands) {
      const dx = s.x - ear.x, dz = s.z - ear.z;
      const d = Math.hypot(dx, dz);
      if (d > STAND_RANGE_M) continue;
      const l = s.size * (STAND_REF_M / (STAND_REF_M + d)) ** 2 * (1 - d / STAND_RANGE_M);
      level += l;
      pan += l * (d < 1 ? 0 : (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d);
    }
    // Stands add up slowly: three in a row are not three times one.
    const beside = level / (level + 0.7);
    // Under cover and under hoods, a wet crowd is a quieter one.
    const spirits = 1 - rain * 0.45;
    const shut = ear.onboard ? 0.5 : 1;
    this.state.pan = level > 0 ? Math.max(-0.75, Math.min(0.75, (pan / level) * 0.9)) : 0;
    this.state.crowd = beside * 0.42 * spirits * shut;
    this.state.cheer = this.swell * (0.12 + 0.88 * beside) * 1.05 * spirits * shut;
    this.to(this.murmurGain.gain, this.state.crowd, 0.22);
    this.to(this.cheerGain.gain, this.state.cheer, 0.16);
    this.to(this.crowdPan.pan, this.state.pan, 0.15);
    this.to(this.crowdTone.frequency, ear.onboard ? 1500 : 9500, 0.12);
  }

  /** A pass, a fastest lap, the flag: the stands answer whatever `amount` says. */
  cheer(amount: number): void {
    this.swell = Math.max(this.swell, clamp01(amount));
  }

  /** A second and a half of cheering, straight to `to`. */
  sample(to: AudioNode, level: number): void {
    if (!this.cheerLoop) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.cheerLoop;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.4 * level, now + 0.25);
    g.gain.linearRampToValueAtTime(0, now + 1.5);
    src.connect(g).connect(to);
    src.start(now, Math.random() * 4);
    src.stop(now + 1.55);
  }

  silence(): void {
    for (const g of [this.rainGain, this.patterGain, this.hissGain, this.sprayGain, this.murmurGain, this.cheerGain]) {
      this.to(g.gain, 0, 0.18);
    }
    this.to(this.thunderGain.gain, 0, 0.18);
    this.standsOf = null;
    this.nextThunder = 0;
  }

  /** Several strokes' worth of rolling, all of it under a few hundred hertz. */
  private thunder(level: number): void {
    const ctx = this.ctx, now = ctx.currentTime;
    this.to(this.thunderGain.gain, 1, 0.05);
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.5;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass'; low.Q.value = 0.6;
    low.frequency.setValueAtTime(210, now);
    low.frequency.exponentialRampToValueAtTime(60, now + 6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    let t = now;
    for (let i = 0; i < 6; i++) {
      t += 0.25 + Math.random() * 0.75;
      g.gain.linearRampToValueAtTime(level * (0.35 + Math.random() * 0.65) * (1 - i / 8) * 3.2, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    src.connect(low).connect(g).connect(this.thunderGain);
    src.start(now, Math.random());
    src.stop(t + 3.1);
    src.onended = () => { src.disconnect(); low.disconnect(); g.disconnect(); };
  }

  private to(param: AudioParam, value: number, tau: number): void {
    param.setTargetAtTime(Number.isFinite(value) ? value : 0, this.ctx.currentTime, tau);
  }
}

function offline(seconds: number, rate: number): OfflineAudioContext | null {
  type Prefixed = typeof globalThis & { webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const Ctor = globalThis.OfflineAudioContext ?? (globalThis as Prefixed).webkitOfflineAudioContext;
  return Ctor ? new Ctor(2, Math.ceil(seconds * rate), rate) : null;
}

/** Folds the tail of a rendering back over its start, so that it can go round. */
function looped(ctx: OfflineAudioContext, long: AudioBuffer): AudioBuffer {
  const join = Math.floor(JOIN_S * long.sampleRate), len = long.length - join;
  const out = ctx.createBuffer(2, len, long.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const from = long.getChannelData(ch), to = out.getChannelData(ch);
    to.set(from.subarray(0, len));
    for (let i = 0; i < join; i++) {
      const f = i / join;
      to[i] = from[i] * Math.sqrt(f) + from[len + i] * Math.sqrt(1 - f);
    }
  }
  return out;
}

/**
 * Drops on carbon fibre and a visor.
 *
 * Each is a few milliseconds of a small panel ringing, and no two are the same
 * size or land in the same place.
 */
async function renderPatter(rate: number): Promise<AudioBuffer | null> {
  const ctx = offline(LOOP_S * 0.5 + JOIN_S, rate);
  if (!ctx) return null;
  const drops = ctx.createBuffer(2, ctx.length, rate);
  const n = Math.round((ctx.length / rate) * 95);
  for (let i = 0; i < n; i++) {
    const at = Math.floor(Math.random() * (ctx.length - rate * 0.05));
    const hz = 420 + Math.random() ** 2 * 3000, die = 90 + Math.random() * 380;
    const loud = 0.05 + Math.random() ** 4 * 0.75, side = Math.random();
    const L = drops.getChannelData(0), R = drops.getChannelData(1);
    for (let k = 0; k < rate * 0.04; k++) {
      const t = k / rate;
      const v = Math.sin(6.283 * hz * t * (1 + t * 6)) * Math.exp(-t * die) * loud;
      L[at + k] += v * Math.sqrt(1 - side); R[at + k] += v * Math.sqrt(side);
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = drops;
  src.connect(ctx.destination);
  src.start();
  return looped(ctx, await ctx.startRendering());
}

/**
 * A few thousand people.
 *
 * A crowd is not noise: it is many voices, each with a pitch that wanders and
 * the resonances of a throat. Two dozen of those over a bed of filtered noise
 * is where the ear stops counting. Excited, they are higher, longer and louder,
 * and somebody has brought an air horn.
 */
async function renderCrowd(rate: number, excited: boolean): Promise<AudioBuffer | null> {
  const seconds = LOOP_S + JOIN_S;
  const ctx = offline(seconds, rate);
  if (!ctx) return null;
  const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
  const out = ctx.createGain();
  out.gain.value = excited ? 0.5 : 0.42;
  const top = ctx.createBiquadFilter();
  top.type = 'lowpass'; top.frequency.value = excited ? 5200 : 2600;
  out.connect(top).connect(ctx.destination);

  // The bed: everyone too far away to be a voice.
  const bed = ctx.createBufferSource();
  const air = ctx.createBuffer(2, ctx.length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = air.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  bed.buffer = air;
  for (const [hz, q, g] of excited
    ? [[720, 1.1, 0.5], [1250, 1.4, 0.42], [2600, 1.2, 0.2]]
    : [[380, 1.0, 0.4], [640, 1.6, 0.26], [1500, 1.8, 0.07]]) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q;
    const level = ctx.createGain();
    level.gain.setValueAtTime(g, 0);
    // It breathes: a crowd's noise is never level for a second together.
    for (let t = 0; t < seconds; t += rnd(0.25, 0.7)) level.gain.linearRampToValueAtTime(g * rnd(0.6, 1.25), t + 0.25);
    bed.connect(f).connect(level).connect(out);
  }
  bed.start();

  const voices = excited ? 30 : 20;
  for (let i = 0; i < voices; i++) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = rnd(-0.95, 0.95);
    pan.connect(out);
    const vowel = [rnd(480, 860), rnd(950, 1500), rnd(2300, 3000)].map((hz, k) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = [6, 8, 9][k];
      return f;
    });
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = rnd(105, 235) * (excited ? 1.7 : 1);
    const say = ctx.createGain();
    say.gain.value = 0;
    osc.frequency.setValueAtTime(base, 0);
    let t = rnd(0, 1.2);
    while (t < seconds - 0.4) {
      const len = excited ? rnd(0.5, 1.7) : rnd(0.09, 0.32);
      const loud = (excited ? 0.17 : 0.1) * rnd(0.35, 1);
      osc.frequency.linearRampToValueAtTime(base * rnd(0.88, 1.2), t);
      osc.frequency.linearRampToValueAtTime(base * rnd(0.8, excited ? 1.45 : 1.1), t + len);
      say.gain.setValueAtTime(0, t);
      say.gain.linearRampToValueAtTime(loud, t + Math.min(0.08, len * 0.3));
      say.gain.setValueAtTime(loud, t + len * 0.7);
      say.gain.linearRampToValueAtTime(0, t + len);
      t += len + (excited ? rnd(0.05, 0.6) : rnd(0.04, 0.9));
    }
    for (const f of vowel) osc.connect(f).connect(say);
    say.connect(pan);
    osc.start(); osc.stop(seconds);
  }

  if (excited) {
    for (let i = 0; i < 4; i++) {
      const at = rnd(0.3, seconds - 1.5), len = rnd(0.35, 0.9), hz = rnd(330, 440);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.03, at + 0.03);
      g.gain.setValueAtTime(0.03, at + len);
      g.gain.linearRampToValueAtTime(0, at + len + 0.05);
      const pan = ctx.createStereoPanner();
      pan.pan.value = rnd(-0.8, 0.8);
      for (const k of [1, 1.19]) {
        const o = ctx.createOscillator();
        o.type = 'square'; o.frequency.value = hz * k;
        o.connect(g); o.start(at); o.stop(at + len + 0.06);
      }
      g.connect(pan).connect(out);
    }
  }
  return looped(ctx, await ctx.startRendering());
}
