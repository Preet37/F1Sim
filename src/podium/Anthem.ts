import { noiseBuffer } from '../audio/Noise';

/**
 * What is played for the winner, and the roar when a cup goes up.
 *
 * A few slow bars for brass and a drum, written for this game: no country's
 * anthem. Made here, from oscillators, like every sound of the place.
 */

/** Beats, and the notes of a chord in half steps from the low B flat. The last is held. */
const BARS: readonly [beats: number, notes: readonly number[], tune: number][] = [
  [2, [0, 12, 16, 19], 24], [1, [0, 12, 16, 19], 26], [1, [0, 12, 16, 19], 28], [2, [5, 12, 17, 21], 29], [2, [-5, 11, 14, 19], 26],
  [1.5, [-3, 12, 16, 21], 28], [0.5, [-3, 12, 16, 21], 31], [2, [5, 12, 17, 21], 33], [1, [-5, 11, 14, 19], 31], [1, [-5, 11, 17, 19], 29], [3.4, [0, 12, 16, 19], 28],
];
const BEAT_S = 0.52, LOW_HZ = 116.54;
export const ANTHEM_S = BARS.reduce((s, [b]) => s + b, 0) * BEAT_S;

export class PodiumSound {
  private readonly out: GainNode;
  private readonly going = new Set<AudioScheduledSourceNode>();
  constructor(private readonly ctx: BaseAudioContext, to: AudioNode) { this.out = ctx.createGain(); this.out.connect(to); }

  anthem(): void {
    const { ctx } = this, warm = ctx.createBiquadFilter(), level = ctx.createGain(); warm.type = 'lowpass'; warm.frequency.value = 1500; level.gain.value = 0.17; warm.connect(level).connect(this.out);
    let t = ctx.currentTime + 0.05;
    for (const [beats, notes, tune] of BARS) {
      const long = beats * BEAT_S;
      for (const [k, n] of [...notes, tune, tune - 12].entries()) this.horn(LOW_HZ * 2 ** (n / 12), t + k * 0.004, long, k >= notes.length ? 0.30 : 0.13, warm);
      this.drum(t, 0.5, level); t += long;
    }
  }
  /** Everybody down there at once. */
  roar(size = 1): void {
    const { ctx } = this, t = ctx.currentTime;
    for (const [hz, share] of [[520, 1], [1050, 0.8], [2100, 0.35]]) {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx); n.loop = true; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 1.1;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * size * share, t + 0.35); g.gain.setValueAtTime(0.22 * size * share, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      n.connect(f).connect(g).connect(this.out); this.start(n, t, 3.7, Math.random() * 1.5);
    }
  }
  /** A cork, and what comes after it. */
  pop(): void {
    const { ctx } = this, t = ctx.currentTime; this.drum(t, 0.35, this.out, 420);
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx); n.loop = true; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 3200;
    g.gain.setValueAtTime(0.10, t); g.gain.exponentialRampToValueAtTime(0.025, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 5); n.connect(f).connect(g).connect(this.out); this.start(n, t, 5.1);
  }
  stop(): void { const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(0, t, 0.12); for (const s of this.going) { try { s.stop(t + 0.6); } catch { /* It had ended. */ } } }

  private horn(hz: number, t: number, long: number, level: number, to: AudioNode): void {
    for (const off of [-3.5, 3.5]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = off;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.07); g.gain.setTargetAtTime(level * 0.72, t + 0.07, 0.2); g.gain.setTargetAtTime(0, t + long - 0.05, 0.07);
      o.connect(g).connect(to); this.start(o, t, long + 0.4);
    }
  }
  private drum(t: number, level: number, to: AudioNode, hz = 74): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(hz * 1.5, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.08);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7); o.connect(g).connect(to); this.start(o, t, 0.75);
  }
  private start(s: AudioScheduledSourceNode, t: number, long: number, from = 0): void {
    this.going.add(s); s.onended = () => this.going.delete(s);
    if (s instanceof AudioBufferSourceNode) s.start(t, from); else s.start(t); s.stop(t + long);
  }
}
