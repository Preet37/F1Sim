import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';
import { clamp01 } from '../core/MathUtils';
import { TeamRadio } from './TeamRadio';
import { noiseBuffer } from './Noise';
import { EngineSound, type Listener } from './EngineSound';

/**
 * Procedural audio. Every sound in this game is synthesised at runtime from the
 * simulation's own state — there is not a single audio file in the project.
 *
 * That is a deliberate choice rather than a shortcut. A sampled engine loop is
 * recorded at a handful of rpm and crossfaded between them, so it lies about
 * everything in between and it lies completely about load: the same 9,000 rpm
 * sounds identical whether the car is accelerating up an incline or coasting
 * into a braking zone. Synthesis has no such gaps. The firing frequency is
 * computed from the crankshaft speed the physics is actually reporting, the
 * timbre opens up with throttle because the harmonic gains are wired to
 * throttle, and the overrun crackles because the fuel cut is a real event in
 * the engine model. What you hear is a readout of the simulation.
 *
 * It also means the whole soundscape is a few hundred lines and zero bytes of
 * download, which matters on a phone.
 *
 * The layers, roughly in order of how much they matter:
 *
 *  - ENGINE. One pressure pulse per cylinder firing, through resonant pipes, on
 *    the audio thread. The player's car and the five nearest rivals, each at the
 *    end of a delay as long as its distance. See `EngineSound`, `EngineVoice`.
 *  - TYRES. Slip speed from the physics drives a resonant squeal; surface type
 *    drives the scrub and gravel noise.
 *  - AERO. Wind noise rising with v^2, which is most of the sense of speed at
 *    300 km/h and the reason a chase camera feels fast.
 */

/**
 * How much the radio link degrades between the pit wall and the far side of the
 * circuit.
 *
 * 0.55 takes quality from 1.0 at the Line to 0.45 at the furthest point, and
 * `RadioChain` starts dropping out below 0.55 — so breakup is confined to
 * roughly the far third of a lap. Any higher and the radio is unreliable
 * everywhere, which stops reading as atmosphere and starts reading as a fault.
 */
const RADIO_FADE_WITH_DISTANCE = 0.55;

/**
 * A short synthetic impulse response: exponentially decaying noise.
 *
 * Sent to on a low mix, this is what stops the car sounding like it is being
 * driven in a vacuum. Street circuits get a longer tail because the walls are
 * close, which is a real and very audible difference in Monaco.
 */
function reverbIR(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

/**
 * A wheel gun's burst, pre-rendered once.
 *
 * The most recognisable sound in a pit stop and, until now, entirely absent:
 * the stop was drawn, timed, choreographed and silent. A pneumatic gun is a
 * RATCHET — a hammer mechanism striking tens of times a second — so the sound
 * is noise chopped by an asymmetric ~52Hz duty cycle, with a hard attack and a
 * fast die-away. The metallic character comes from a bandpass at play time
 * rather than being baked in, so the same buffer serves near and far corners
 * at different filter settings.
 *
 * Pre-rendered rather than assembled from nodes per shot because a stop fires
 * eight of these inside two seconds, and eight oscillator+gain graphs built in
 * one frame is a stutter waiting to happen.
 */
function gunBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 0.34;
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(dur * sr));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    // Asymmetric duty: the hammer strikes, then a short quieter interval.
    const ratchet = Math.sin(2 * Math.PI * 52 * t) > -0.25 ? 1 : 0.12;
    // 12ms attack so it cracks; exp(-7t) so the tail is gone inside the burst.
    const env = Math.exp(-t * 7) * (t < 0.012 ? t / 0.012 : 1);
    d[i] = (Math.random() * 2 - 1) * ratchet * env;
  }
  return buf;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private started = false;
  private enabled = true;
  private volume = 0.8;

  // --- Graph ---------------------------------------------------------------
  /**
   * Where every sound the CAR makes is summed.
   *
   * Separate from `master` because of the radio. A transmission has to duck the
   * engine without ducking itself, so the two need a gain stage between them:
   *
   *   gameBus ──► duck ──┐
   *                      ├──► master ──► compressor ──► out
   *   radioBus ──────────┘
   *
   * The user's volume lives on `master`, so it still governs everything
   * including the radio, and `duck` is free to be driven purely by whether
   * somebody is talking.
   */
  private gameBus!: GainNode;
  /** Pulled down while the radio is live. 1 is unducked. */
  private duck!: GainNode;
  /** The radio's own noise bed and squelch, outside the ducking. */
  private radioBus!: GainNode;
  private master!: GainNode;
  private reverbSend!: GainNode;
  private noise!: AudioBuffer;

  /**
   * Team radio.
   *
   * Constructed eagerly so callers can add listeners and set options before a
   * user gesture has built the audio graph, and attached to the graph in
   * `build`. It stays silent until then.
   */
  readonly radio = new TeamRadio();

  /** The player's engine and everybody else's. See `EngineSound`. */
  private engines: EngineSound | null = null;

  // Tyres and surface
  private squeal!: AudioBufferSourceNode;
  private squealBand!: BiquadFilterNode;
  private squealBand2!: BiquadFilterNode;
  private squealGain!: GainNode;
  private scrub!: AudioBufferSourceNode;
  private scrubFilter!: BiquadFilterNode;
  private scrubGain!: GainNode;

  // Aero and rolling
  private wind!: AudioBufferSourceNode;
  private windFilter!: BiquadFilterNode;
  private windGain!: GainNode;

  // Ambience
  private gun!: AudioBuffer;
  /**
   * Per-corner pit stop state, in `WHEEL_CORNERS` order: 0 idle, 1 the
   * loosening gun has fired, 2 the tightening gun has too. Edge detection,
   * because the progress the choreography hands out is continuous and a sound
   * is an event.
   */
  private readonly pitPhase = [0, 0, 0, 0];
  private pitJackUp = false;
  private crowd!: AudioBufferSourceNode;
  private crowdGain!: GainNode;
  /**
   * Crowd swell state, so the roar is CONTEXTUAL rather than a flat hiss.
   *
   * A real crowd is quiet on a green-flag procession and loud at exactly two
   * moments the simulation already knows about: the start, and a position
   * change near the front. `crowdSwell` is a 0..1 excitement that spikes on
   * those events and decays; the gain is the wetness-scaled base plus this.
   * `lastPlayerPos` and `wasStarted` are the edges it triggers on.
   */
  private crowdSwell = 0;
  private lastPlayerPos = 0;
  private wasStarted = false;
  private crowdBase = 0.012;

  // --- Transition detection ------------------------------------------------
  private lastGear = 1;
  private lastDrs = false;
  private lastSurface = 'track';

  /** Cached per-frame so the caller does not have to thread it through. */
  private wetness = 0;

  get isRunning(): boolean {
    return this.started && this.ctx?.state === 'running';
  }

  /**
   * Creates the graph and starts it.
   *
   * Must be called from a user gesture — every browser blocks audio otherwise,
   * and on iOS a context created outside a gesture stays permanently suspended
   * rather than failing loudly, which is a miserable thing to debug.
   */
  async start(): Promise<void> {
    if (this.started) {
      await this.ctx?.resume();
      return;
    }
    type WithWebkit = typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const Ctor = window.AudioContext ?? (globalThis as WithWebkit).webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.noise = noiseBuffer(ctx);
    this.gun = gunBuffer(ctx);
    this.build(ctx);
    this.started = true;
    await ctx.resume();
  }

  private build(ctx: AudioContext): void {
    // --- Master chain ------------------------------------------------------
    // A compressor across the bus because twenty engines, a squeal and a
    // limiter can otherwise sum past full scale and clip into digital noise.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(comp);

    // The ducking stage. Everything the car does goes through it; the radio's
    // own squelch and noise bed do not, which is the whole reason it exists.
    this.duck = ctx.createGain();
    this.duck.gain.value = 1;
    this.duck.connect(this.master);

    this.gameBus = ctx.createGain();
    this.gameBus.gain.value = 1;
    this.gameBus.connect(this.duck);

    this.radioBus = ctx.createGain();
    this.radioBus.gain.value = 1;
    this.radioBus.connect(this.master);

    // Hands the radio its context, its bus and the ducking hook. It does NOT
    // build the link's twelve nodes — see `TeamRadio.attach`. The spoken radio
    // is off by default, and six biquads, a 2x oversampled WaveShaper, a
    // compressor, a looping noise source and an oscillator running in every
    // session of every player who never turned it on is a cost with no buyer.
    // The chain is built on the first `setEnabled(true)` and kept after that.
    this.radio.attach(ctx, this.radioBus, (depth, tau) => {
      this.ramp(this.duck.gain, 1 - clamp01(depth), tau);
    });
    this.radio.setVolume(this.volume);

    const convolver = ctx.createConvolver();
    convolver.buffer = reverbIR(ctx, 1.1, 3.2);
    convolver.connect(this.gameBus);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.12;
    this.reverbSend.connect(convolver);

    // --- Engines -----------------------------------------------------------
    // Loads its processor asynchronously; the rest of the graph does not wait.
    this.engines = new EngineSound(ctx, this.gameBus, this.reverbSend);
    void this.engines.start();

    // --- Tyre squeal -------------------------------------------------------
    // Two high-Q bandpasses on noise. A single one sounds like a hiss; two
    // resonances a fifth apart is what reads as rubber howling.
    this.squeal = ctx.createBufferSource();
    this.squeal.buffer = this.noise;
    this.squeal.loop = true;
    this.squealBand = ctx.createBiquadFilter();
    this.squealBand.type = 'bandpass';
    this.squealBand.frequency.value = 1100;
    this.squealBand.Q.value = 14;
    this.squealBand2 = ctx.createBiquadFilter();
    this.squealBand2.type = 'bandpass';
    this.squealBand2.frequency.value = 1650;
    this.squealBand2.Q.value = 9;
    this.squealGain = ctx.createGain();
    this.squealGain.gain.value = 0;
    this.squeal.connect(this.squealBand).connect(this.squealGain);
    this.squeal.connect(this.squealBand2).connect(this.squealGain);
    this.squealGain.connect(this.gameBus);
    this.squealGain.connect(this.reverbSend);

    // --- Surface scrub -----------------------------------------------------
    this.scrub = ctx.createBufferSource();
    this.scrub.buffer = this.noise;
    this.scrub.loop = true;
    this.scrubFilter = ctx.createBiquadFilter();
    this.scrubFilter.type = 'lowpass';
    this.scrubFilter.frequency.value = 900;
    this.scrubGain = ctx.createGain();
    this.scrubGain.gain.value = 0;
    this.scrub.connect(this.scrubFilter).connect(this.scrubGain).connect(this.gameBus);

    // --- Wind --------------------------------------------------------------
    this.wind = ctx.createBufferSource();
    this.wind.buffer = this.noise;
    this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.5;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.gameBus);

    // --- Crowd -------------------------------------------------------------
    this.crowd = ctx.createBufferSource();
    this.crowd.buffer = this.noise;
    this.crowd.loop = true;
    const crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 500;
    crowdFilter.Q.value = 0.7;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.012;
    this.crowd.connect(crowdFilter).connect(this.crowdGain).connect(this.gameBus);

    for (const n of [this.squeal, this.scrub, this.wind, this.crowd]) n.start();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.ramp(this.master.gain, on ? this.volume : 0, 0.08);
    // The radio is NOT cancelled here. Silencing the game must not take the
    // radio card off the screen — the words are the feature and the voice is a
    // garnish on it, and a player who has slid the master volume to zero has
    // asked for the first and not the second. `setVolume` has already pushed
    // zero onto the utterance, which is not in this graph and cannot be reached
    // by `master.gain`, so nothing is audible either way.
  }

  /** True once the browser has actually let the sound start. */
  get running(): boolean { return this.ctx?.state === 'running'; }

  setVolume(v: number): void {
    this.volume = clamp01(v);
    if (this.ctx && this.enabled) this.ramp(this.master.gain, this.volume, 0.08);
    // The voice is not in our graph and the master gain cannot touch it, so the
    // volume has to be pushed onto the utterance separately or turning the game
    // down would leave the radio at full blast.
    this.radio.setVolume(this.volume);
  }

  /**
   * Silences everything without tearing the graph down — for pause and menus.
   *
   * The radio has to be cancelled explicitly rather than relying on the
   * suspend. `speechSynthesis` is not part of the AudioContext, so suspending
   * the context stops the engine and leaves the race engineer talking over the
   * pause menu — which is exactly the sort of thing that only shows up once
   * somebody pauses mid-transmission.
   */
  setSuspended(suspended: boolean): void {
    if (suspended) this.radio.cancelAll();
    if (!this.ctx) return;
    if (suspended) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Reverb length matched to the circuit: walls close by mean a longer tail. */
  configureForTrack(scenery: string, wetness: number): void {
    this.wetness = wetness;
    if (!this.ctx) return;
    this.ramp(this.reverbSend.gain, scenery === 'street' ? 0.26 : 0.1, 0.3);
    // Rain roars. A wet track raises the broadband floor and kills the crowd.
    this.crowdBase = 0.012 * (1 - wetness * 0.7);
    this.ramp(this.crowdGain.gain, this.crowdBase, 0.5);
  }

  /**
   * One frame of audio. Reads simulation state and writes it onto the graph.
   *
   * Everything uses `setTargetAtTime` rather than direct assignment. A parameter
   * jumped between frames produces a step discontinuity in the waveform, which
   * is audible as a click — do that sixty times a second and the engine crackles
   * constantly. The time constants here are short enough to feel immediate and
   * long enough to interpolate the step away.
   */
  update(dt: number, engine: RaceEngine, player: CarEntry, ear: Listener): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const p = player.physics;

    // --- Engines -------------------------------------------------------------
    // The firing, the shift cuts, the blips and the crackle are all in the voice.
    this.engines?.update(dt, engine, player, ear);

    // --- Gearshift ----------------------------------------------------------
    if (p.gear !== this.lastGear) {
      // The dogs going home, which only the driver is close enough to hear.
      if (ear.onboard) this.burst(1500, 0.03, 0.07, 'bandpass', 2.2);
      this.lastGear = p.gear;
    }

    // --- DRS ----------------------------------------------------------------
    if (p.drsOpen !== this.lastDrs) {
      this.burst(p.drsOpen ? 1400 : 1000, 0.2, 0.05, 'bandpass', 1.2);
      this.lastDrs = p.drsOpen;
    }

    // --- Tyres --------------------------------------------------------------
    const speed = p.speedMs;
    const slip = Math.max(p.frontSlipSpeed, p.rearSlipSpeed);
    // Squeal starts around 1.5 m/s of slip and saturates at 9. A wet track
    // squeals far less — the film of water is what removes the stick-slip that
    // makes the noise in the first place.
    const squealAmount = clamp01((slip - 1.5) / 7.5) * clamp01(speed / 12) * (1 - this.wetness * 0.8);
    this.ramp(this.squealGain.gain, squealAmount * 0.22, 0.05);
    // Pitch rises with speed and with how far past the limit the tyre is.
    const squealHz = 780 + clamp01(speed / 80) * 620 + squealAmount * 260;
    this.ramp(this.squealBand.frequency, squealHz, 0.06);
    this.ramp(this.squealBand2.frequency, squealHz * 1.51, 0.06);

    // --- Surface ------------------------------------------------------------
    const surface = p.surface;
    let scrubLevel = 0;
    let scrubCut = 900;
    if (surface === 'grass') { scrubLevel = 0.16; scrubCut = 700; }
    else if (surface === 'gravel') { scrubLevel = 0.3; scrubCut = 2200; }
    else if (surface === 'curb') { scrubLevel = 0.2; scrubCut = 420; }
    else if (surface === 'runoff') { scrubLevel = 0.09; scrubCut = 1400; }
    else { scrubLevel = 0.022 + this.wetness * 0.09; scrubCut = 1100; }
    // Kerbs are a rattle, not a hiss: modulate with the physics' own vibration.
    const rumble = surface === 'curb' ? 0.6 + 0.4 * Math.abs(p.vibration) : 1;
    this.ramp(this.scrubGain.gain, scrubLevel * clamp01(speed / 22) * rumble, 0.03);
    this.ramp(this.scrubFilter.frequency, scrubCut, 0.05);
    // Dropping a wheel off the track gets a distinct hit rather than a fade.
    if (surface !== this.lastSurface) {
      if ((surface === 'grass' || surface === 'gravel') && speed > 18) {
        this.burst(300, 0.18, 0.14, 'lowpass', 1);
      }
      this.lastSurface = surface;
    }

    // --- Wind ---------------------------------------------------------------
    // Aerodynamic noise goes with dynamic pressure, so v^2, not v. That is why
    // the last 50 km/h sounds like so much more than the first 50.
    const q = (speed * speed) / (95 * 95);
    this.ramp(this.windGain.gain, clamp01(q) * 0.085, 0.07);
    this.ramp(this.windFilter.frequency, 420 + clamp01(speed / 95) * 1500, 0.07);

    // --- Radio link ---------------------------------------------------------
    // The pit wall is at the Line, so how well the radio works is a function of
    // how far round the lap the car is. One subtraction and a divide per frame,
    // and it means a message taken at the far end of the circuit breaks up
    // while the same message on the pit straight does not.
    const lapLen = engine.track.length;
    if (lapLen > 1) {
      const fromPits = Math.min(player.s, lapLen - player.s) / (lapLen * 0.5);
      this.radio.setLinkQuality(1 - clamp01(fromPits) * RADIO_FADE_WITH_DISTANCE);
    }

    // --- The pit stop -------------------------------------------------------
    this.updatePitStop(engine, player);

    // --- The crowd ----------------------------------------------------------
    this.updateCrowd(dt, engine, player);
  }

  /**
   * The crowd, reacting to the race.
   *
   * Three triggers, all read from state the simulation already holds:
   *
   *   - THE START. The instant the field is released — `started` goes true —
   *     the grandstands come up, because everyone is on their feet for the run
   *     to turn one. The biggest swell of the race.
   *   - A POSITION CHANGE near the front. `player.position` changing is an
   *     overtake involving the player; near the sharp end it is worth a roar,
   *     and a swap for fifteenth is not, so the swell scales with how far up
   *     the order it happened.
   *   - DECAY. Everything fades back to the base hiss with a time constant of a
   *     couple of seconds, which is how a stand actually settles after a move.
   *
   * The base itself is set by `configureForTrack` from the wetness, because a
   * wet crowd is under cover and quieter — that part was already right.
   */
  private updateCrowd(dt: number, engine: RaceEngine, player: CarEntry): void {
    if (engine.started && !this.wasStarted) {
      this.crowdSwell = 1;
    }
    this.wasStarted = engine.started;

    const pos = player.position;
    if (this.lastPlayerPos > 0 && pos !== this.lastPlayerPos && engine.started) {
      // Front-weighted: a move for the lead is a 1.0, a move for P10 barely
      // registers, nothing past about P14.
      const front = clamp01((15 - Math.min(pos, this.lastPlayerPos)) / 14);
      this.crowdSwell = Math.max(this.crowdSwell, front * 0.85);
    }
    this.lastPlayerPos = pos;

    // Decay toward zero. exp form so it is frame-rate independent.
    this.crowdSwell *= Math.exp(-dt / 2.2);

    // The swell adds up to about four times the base at full excitement, and
    // opens the crowd's bandpass a little so it brightens as it lifts — a
    // cheer has more high end than an idle murmur.
    const target = this.crowdBase * (1 + this.crowdSwell * 3.2);
    this.ramp(this.crowdGain.gain, target, 0.08);
  }

  /**
   * The player's own pit stop, heard from the cockpit.
   *
   * Everything here is edge-triggered off `pitStopOf` — the same resolved stop
   * the crew animation and the timing screen read, so the burst you hear IS the
   * gun you can see on that corner, at the moment the model says it engaged.
   * Two bursts per corner (off, then on), a jack clunk up and a heavier one
   * when the car drops. Panned by which side of the car the corner is on,
   * because a driver knows a left-side problem by ear before the board tells
   * them, and rears sit slightly darker in the filter — they are behind the
   * listener's head and heard through the airbox.
   *
   * PLAYER ONLY, deliberately. A rival's stop twenty metres up the lane is
   * audible in life, but the rival voices already model engines by distance and
   * a second event system tracking twenty cars' stop phases would buy very
   * little for what it costs; the one stop that matters to the ear is the one
   * happening around it.
   */
  private updatePitStop(engine: RaceEngine, player: CarEntry): void {
    const view = engine.pitStopOf(player);
    const prog = player.inPitBox && view.result ? view.progress : null;
    if (!prog) {
      this.pitPhase.fill(0);
      this.pitJackUp = false;
      return;
    }

    for (let i = 0; i < 4; i++) {
      const c = prog.corners[i];
      // FL, FR, RL, RR: evens are the car's left. From the cockpit that is the
      // listener's left too.
      const pan = i % 2 === 0 ? -0.55 : 0.55;
      const rear = i >= 2;
      if (this.pitPhase[i] === 0 && c.loosening > 0.03) {
        this.gunShot(pan, rear);
        this.pitPhase[i] = 1;
      }
      if (this.pitPhase[i] === 1 && c.tightening > 0.03) {
        this.gunShot(pan, rear);
        this.pitPhase[i] = 2;
      }
    }

    if (!this.pitJackUp && prog.jack > 0.1) {
      // The jack biting: a short mechanical knock.
      this.burst(180, 0.06, 0.22, 'lowpass', 1.2);
      this.pitJackUp = true;
    } else if (this.pitJackUp && prog.jack < 0.05) {
      // The car dropping off the jacks is the heavier of the two — a full
      // car's corner landing on its tyre.
      this.burst(110, 0.10, 0.34, 'lowpass', 1.0);
      this.pitJackUp = false;
    }
  }

  /** One wheel gun burst, panned to its corner. */
  private gunShot(pan: number, rear: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.gun) return;
    const src = ctx.createBufferSource();
    src.buffer = this.gun;
    // Every gun on a crew sounds slightly different, and the same gun sounds
    // different on and off: a spread of rate keeps eight bursts in two seconds
    // from reading as one sample repeated.
    src.playbackRate.value = 0.92 + Math.random() * 0.16;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = rear ? 1900 : 2600;
    f.Q.value = 1.1;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const g = ctx.createGain();
    g.gain.value = rear ? 0.30 : 0.38;
    src.connect(f).connect(p).connect(g).connect(this.gameBus);
    src.start();
    src.stop(ctx.currentTime + 0.4);
  }

  // =========================================================================
  // One-shots
  // =========================================================================

  /**
   * A filtered noise burst with an exponential decay: the primitive behind every
   * impact, crack and pop in the game.
   *
   * Nodes are created per burst and left to be collected once they stop. This is
   * the one place allocation is acceptable — bursts happen on gearshifts and
   * impacts, a few times a second at most, and the alternative is a pool that
   * complicates every call site for no measurable gain.
   */
  private burst(hz: number, dur: number, level: number, type: BiquadFilterType, q: number, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(level, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.gameBus);
    src.start(now);
    src.stop(now + dur + 0.02);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); p.disconnect(); };
  }

  /**
   * A crash, heard from where the camera is.
   *
   * Three things in quick succession: the thud of the tub, carbon cracking, and
   * the pieces landing. Somebody else's accident is quieter with distance and
   * arrives from the side it happened on.
   */
  impactAt(ear: Listener, x: number, z: number, severity: number, own: boolean): void {
    if (!this.running) return;
    const now = this.ctx!.currentTime;
    // A car grinding along a wall reports a hit every step. One noise for all of them.
    if (now - this.lastImpactAt < 0.09) return;
    const dx = x - ear.x, dz = z - ear.z;
    const dist = Math.hypot(dx, dz);
    const near = own && ear.onboard ? 1 : 1 / (1 + (dist / 14) ** 2);
    const s = clamp01(severity);
    const level = near * (0.25 + 0.75 * s);
    if (level < 0.02) return;
    this.lastImpactAt = now;
    const side = (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / Math.max(dist, 1);
    const pan = own && ear.onboard ? 0 : Math.max(-0.9, Math.min(0.9, side));
    if (s < 0.12) { this.burst(1500 + Math.random() * 900, 0.16, 0.16 * near, 'bandpass', 2.5, pan); return; }
    this.burst(75 + s * 50, 0.26 + s * 0.35, 0.85 * level, 'lowpass', 1, pan);
    this.burst(2400 + Math.random() * 900, 0.09, 0.5 * level, 'highpass', 0.7, pan);
    const pieces = Math.round(2 + s * 9);
    for (let i = 0; i < pieces; i++) {
      window.setTimeout(() => {
        if (this.running) this.burst(1800 + Math.random() * 4200, 0.03 + Math.random() * 0.06, 0.16 * level * (1 - i / (pieces + 2)), 'bandpass', 6, pan);
      }, 40 + i * (35 + Math.random() * 45));
    }
  }

  private lastImpactAt = -1;

  playScrape(intensity: number): void {
    this.burst(3200, 0.07, 0.05 * clamp01(intensity), 'bandpass', 4);
  }

  /** One start-light illuminating, and the release when they go out. */
  playStartLight(index: number): void {
    this.tone(320 + index * 40, 0.18, 0.09, 'sine');
  }

  playStartGo(): void {
    this.tone(880, 0.35, 0.14, 'square');
  }

  /** The pit lane speed limiter's beep. */
  playLimiterBeep(): void {
    this.tone(1400, 0.06, 0.05, 'square');
  }

  /** A short UI click for menus and buttons. */
  playUiClick(): void {
    this.tone(1200, 0.035, 0.05, 'triangle');
  }

  /** Chequered flag / personal best. */
  playChime(up: boolean): void {
    const base = up ? 660 : 440;
    this.tone(base, 0.12, 0.08, 'sine');
    window.setTimeout(() => this.tone(base * 1.5, 0.28, 0.08, 'sine'), 90);
  }

  private tone(hz: number, dur: number, level: number, type: OscillatorType): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(level, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.gameBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  /** Smooth parameter write. See the note in `update`. */
  private ramp(param: AudioParam, value: number, tau: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const v = Number.isFinite(value) ? value : 0;
    param.setTargetAtTime(v, ctx.currentTime, tau);
  }

  /**
   * Fades the whole car down — used when the session ends or the game pauses.
   *
   * The graph does not exist until a user gesture builds it, and the menu is on
   * screen well before that gesture ever happens. Every other public method
   * already returns early on a null context; this one must too, or navigating
   * to the menu dereferences an undefined gain node and takes the UI down with
   * it before it has rendered.
   */
  silenceCar(): void {
    if (!this.ctx || !this.started) return;
    this.engines?.silence();
    for (const g of [this.squealGain, this.scrubGain, this.windGain]) {
      this.ramp(g.gain, 0, 0.15);
    }
  }

  dispose(): void {
    this.radio.dispose();
    this.engines?.dispose();
    if (!this.ctx) return;
    void this.ctx.close();
    this.ctx = null;
    this.started = false;
    this.engines = null;
  }
}
