import { noiseBuffer } from '../../audio/Noise';
import type { Light, SetId } from '../types';

/**
 * What a place sounds like when nobody is talking.
 *
 * All of it is made here, from noise and a few tones, and kept low: it is only
 * noticed when it stops. Everything goes through one gain, so that it comes up
 * with the picture and goes down with it.
 */

type Every = [low: number, high: number];
const between = ([low, high]: Every): number => low + Math.random() * (high - low);

export class Air {
  private readonly out: GainNode;
  private readonly noise: AudioBuffer;
  private readonly running: AudioScheduledSourceNode[] = [];
  private readonly timers = new Set<number>();
  private over = false;

  constructor(private readonly ctx: BaseAudioContext, to: AudioNode, set: SetId, light: Light) {
    this.noise = noiseBuffer(ctx);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(1, ctx.currentTime, 0.7);
    this.out.connect(to);
    const late = light === 'night';
    if (set === 'garage') {
      this.bed(150, 0.7, 0.05);
      this.hum(100, 0.004);
      if (late) this.hum(47, 0.006);
      else {
        this.crowd(0.016);
        this.often([5, 13], () => this.gun(0.02));
        this.often([9, 21], () => this.passing(0.030));
      }
      this.often([7, 16], () => this.knock(0.02));
    } else if (set === 'office') {
      this.bed(210, 0.6, 0.026);
      this.hum(50, 0.003);
      this.often([1, 1], () => this.tick(0.011));
      this.often([14, 30], () => this.passing(0.010));
    } else if (set === 'paddock') {
      this.bed(420, 0.5, 0.034, 0.10);
      this.crowd(late ? 0.007 : 0.020);
      this.hum(late ? 61 : 74, 0.004);
      if (!late) this.often([10, 24], () => this.passing(0.016));
    } else if (set === 'podium') {
      // Some thousands of people, right underneath, and an air horn or two among them.
      this.bed(520, 0.4, 0.03, 0.12);
      this.crowd(0.13);
      this.crowd(0.06);
      this.often([0.5, 2.2], () => this.cheer(0.05));
      this.often([3, 8], () => this.horn(0.012));
    } else if (set === 'conference') {
      // Air conditioning, a shutter now and then, and forty people being quiet.
      this.bed(300, 0.5, 0.030);
      this.hum(50, 0.0025);
      this.crowd(0.004);
      this.often([1.5, 6], () => this.tick(0.014));
    } else if (set === 'van') {
      // A diesel that has done a lot of miles, and the road under it.
      this.bed(180, 0.6, 0.05, 0.05);
      this.hum(41, 0.007);
      this.often([6, 15], () => this.passing(0.022));
      this.often([4, 11], () => this.bird(0.004));
    } else if (set === 'medical') {
      this.bed(260, 0.5, 0.026);
      this.hum(120, 0.0022);
      this.often([1.02, 1.06], () => this.beep(0.010));
    } else {
      this.bed(520, 0.4, 0.028, 0.14);
      this.often([6, 11], () => this.kart(0.016));
      if (light === 'day') this.often([2, 7], () => this.bird(0.008)); else this.crickets(0.0035);
    }
  }

  /** Air: noise with the top taken off, coming and going like wind when `gusts` says so. */
  private bed(cut: number, q: number, level: number, gusts = 0): void {
    const g = this.gain(level, this.filter('lowpass', cut, q, this.loop()));
    if (gusts > 0) this.sway(g.gain, level * 0.5, gusts);
  }

  private hum(hz: number, level: number): void {
    for (const [k, share] of [[1, 1], [2, 0.5], [3, 0.22]]) this.gain(level * share, this.tone('sine', hz * k));
  }

  /** People, too far off to make out: three bands of noise that swell out of step. */
  private crowd(level: number): void {
    for (const [hz, rate] of [[340, 0.31], [620, 0.43], [1150, 0.57]]) {
      const g = this.gain(level, this.filter('bandpass', hz, 1.6, this.loop()));
      this.sway(g.gain, level * 0.35, rate);
      this.sway(g.gain, level * 0.25, rate * 6.3);
    }
  }

  private crickets(level: number): void {
    const g = this.gain(0, this.tone('sine', 4300));
    this.sway(g.gain, level, 17);
    const slow = this.gain(level * 0.6, this.tone('sine', 3900));
    this.sway(slow.gain, level * 0.6, 23);
  }

  // Things that happen now and then.

  /** A car, on the other side of a wall. */
  private passing(level: number): void {
    const t = this.ctx.currentTime, long = 3.2 + Math.random();
    const o = this.once('sawtooth', t, long), top = 150 + Math.random() * 70;
    o.frequency.setValueAtTime(top * 1.09, t);
    o.frequency.setValueAtTime(top * 1.09, t + long * 0.42);
    o.frequency.exponentialRampToValueAtTime(top * 0.86, t + long * 0.6);
    const f = this.filter('lowpass', 420, 0.8, o);
    this.swell(f, level, t, long, 0.5);
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise; n.loop = true; n.start(t); n.stop(t + long);
    this.swell(this.filter('bandpass', 700, 0.7, n), level * 0.8, t, long, 0.5);
  }

  /** A two-stroke, round the back of the track. */
  private kart(level: number): void {
    const t = this.ctx.currentTime, long = 5 + Math.random() * 3;
    const o = this.once('sawtooth', t, long), base = 105 + Math.random() * 40;
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * 1.75, t + long * 0.4);
    o.frequency.linearRampToValueAtTime(base * 1.15, t + long * 0.52);
    o.frequency.linearRampToValueAtTime(base * 1.9, t + long);
    this.swell(this.filter('bandpass', 540, 0.9, o), level, t, long, 0.45);
  }

  /** Part of a crowd, going up. */
  private cheer(level: number): void {
    const t = this.ctx.currentTime, long = 1.6 + Math.random() * 1.8, n = this.ctx.createBufferSource();
    n.buffer = this.noise; n.loop = true; n.start(t, Math.random()); n.stop(t + long);
    const f = this.filter('bandpass', 700, 1.1, n) as BiquadFilterNode;
    f.frequency.setValueAtTime(620, t); f.frequency.linearRampToValueAtTime(1300 + Math.random() * 500, t + long * 0.35); f.frequency.linearRampToValueAtTime(760, t + long);
    this.swell(f, level, t, long, 0.3);
  }

  private horn(level: number): void {
    const t = this.ctx.currentTime, long = 0.5 + Math.random() * 0.9, hz = 420 + Math.random() * 90;
    for (const k of [1, 1.26]) { const o = this.once('sawtooth', t, long); o.frequency.value = hz * k; this.swell(this.filter('bandpass', 1300, 0.9, o), level, t, long, 0.12); }
  }

  /** A wheel gun, at the far end of the pit lane. */
  private gun(level: number): void {
    const t = this.ctx.currentTime, long = 0.45 + Math.random() * 0.5;
    const o = this.once('square', t, long);
    o.frequency.setValueAtTime(70, t);
    o.frequency.linearRampToValueAtTime(165, t + long * 0.7);
    this.swell(this.filter('bandpass', 1500, 1.4, o), level, t, long, 0.3);
  }

  /** The spring in the switch and the little burst of static on release. */
  radioClicks(): void {
    for (const offset of [0.05, 0.34]) {
      const at = this.ctx.currentTime + offset;
      this.ping(1320, 0.047, at, 0.008);
      const n = this.ctx.createBufferSource();
      n.buffer = this.noise;
      n.start(at, offset); n.stop(at + 0.09);
      this.swell(this.filter('bandpass', 2280, 0.76, n), 0.14, at, 0.082, 0.08);
      this.ping(850, 0.033, at + 0.08, 0.007);
    }
  }

  private knock(level: number): void {
    const t = this.ctx.currentTime + Math.random() * 0.2, hz = 1700 + Math.random() * 1800;
    for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) this.ping(hz * (1 + i * 0.01), level, t + i * (0.11 + Math.random() * 0.08), 0.10);
  }
  private odd = false;
  private tick(level: number): void { this.odd = !this.odd; this.ping(this.odd ? 2500 : 2050, level, this.ctx.currentTime, 0.022); }
  private beep(level: number): void { this.ping(880, level, this.ctx.currentTime, 0.12, 0.07); }
  private bird(level: number): void {
    const t = this.ctx.currentTime, base = 2600 + Math.random() * 1700;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 4); i++) {
      const at = t + i * 0.13, o = this.once('sine', at, 0.1);
      o.frequency.setValueAtTime(base * 1.12, at);
      o.frequency.exponentialRampToValueAtTime(base * (0.85 + Math.random() * 0.3), at + 0.09);
      this.swell(o, level, at, 0.1, 0.3);
    }
  }

  // What they are made of.

  private ping(hz: number, level: number, at: number, fade: number, hold = 0): void {
    const o = this.once('sine', at, hold + fade * 5), g = this.ctx.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.004);
    g.gain.setTargetAtTime(0, at + 0.004 + hold, fade);
    o.connect(g).connect(this.out);
  }
  private swell(from: AudioNode, level: number, at: number, long: number, peak: number): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + long * peak);
    g.gain.linearRampToValueAtTime(0, at + long);
    from.connect(g).connect(this.out);
  }
  private once(type: OscillatorType, at: number, long: number): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type; o.start(at); o.stop(at + long);
    return o;
  }
  private loop(): AudioNode {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise; n.loop = true;
    n.start(0, Math.random() * 1.9);
    this.running.push(n);
    return n;
  }
  private tone(type: OscillatorType, hz: number): AudioNode {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = hz; o.start();
    this.running.push(o);
    return o;
  }
  private filter(type: BiquadFilterType, hz: number, q: number, from: AudioNode): AudioNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = hz; f.Q.value = q;
    return from.connect(f);
  }
  private gain(level: number, from: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = level;
    from.connect(g).connect(this.out);
    return g;
  }
  private sway(p: AudioParam, depth: number, hz: number): void {
    const g = this.ctx.createGain();
    g.gain.value = depth;
    this.tone('sine', hz * (0.9 + Math.random() * 0.2)).connect(g).connect(p);
  }
  private often(every: Every, what: () => void): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (this.over) return;
      if (this.ctx.state === 'running' && !document.hidden) what();
      this.often(every, what);
    }, between(every) * 1000);
    this.timers.add(id);
  }

  /** Goes down with the picture. */
  fade(seconds: number): void { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, seconds / 3); }

  stop(): void {
    if (this.over) return;
    this.over = true;
    for (const t of this.timers) window.clearTimeout(t);
    this.fade(0.3);
    window.setTimeout(() => { for (const s of this.running) s.stop(); this.out.disconnect(); }, 500);
  }
}
