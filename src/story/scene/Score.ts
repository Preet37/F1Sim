/**
 * The music of the story: one small tune, on a soft piano, for the moments that
 * are about more than the race. It comes in when the letter does, or when
 * somebody finds something hard to say, and it finishes its phrase and goes.
 *
 * Every note is made once, by adding up the partials of a struck string, and
 * then played like a recording.
 */

/** Semitones from A4. */
type Note = [beat: number, pitch: number, strength: number, hand: 'left' | 'right'];

const BEAT_S = 0.92;
const BEATS = 16;

/** Four bars: B minor, G, D, A. The tune asks a question twice, and answers it the second time. */
const PHRASE: readonly (readonly Note[])[] = [
  [
    [0, -22, 0.55, 'left'], [1, -15, 0.32, 'left'], [2, -10, 0.30, 'left'],
    [0.5, 2, 0.62, 'right'], [1.5, 5, 0.55, 'right'], [2.5, 4, 0.60, 'right'], [3.5, -3, 0.42, 'right'],
    [4, -26, 0.52, 'left'], [5, -19, 0.30, 'left'], [6, -14, 0.30, 'left'],
    [4.5, 2, 0.52, 'right'], [6, 0, 0.56, 'right'], [7, -2, 0.40, 'right'],
    [8, -19, 0.52, 'left'], [9, -12, 0.30, 'left'], [10, -7, 0.28, 'left'],
    [8.5, -3, 0.55, 'right'], [9.5, 0, 0.45, 'right'], [11, 5, 0.50, 'right'],
    [12, -24, 0.50, 'left'], [13, -17, 0.28, 'left'], [14, -12, 0.26, 'left'],
    [12.5, 4, 0.55, 'right'], [14.5, 2, 0.36, 'right'],
  ],
  [
    [0, -22, 0.50, 'left'], [1, -15, 0.30, 'left'], [2, -10, 0.30, 'left'],
    [0.5, 2, 0.60, 'right'], [1.5, 5, 0.58, 'right'], [2.5, 9, 0.62, 'right'], [3.5, 7, 0.44, 'right'],
    [4, -26, 0.52, 'left'], [5, -19, 0.30, 'left'], [6, -14, 0.30, 'left'],
    [4.5, 5, 0.54, 'right'], [6, 4, 0.50, 'right'], [7, 2, 0.42, 'right'],
    [8, -24, 0.48, 'left'], [9, -17, 0.28, 'left'], [10, -8, 0.26, 'left'],
    [8.5, 0, 0.50, 'right'], [10, 4, 0.46, 'right'],
    [11.5, -31, 0.50, 'left'], [11.6, -19, 0.34, 'left'], [11.8, -12, 0.30, 'left'], [12, -3, 0.42, 'right'], [12.2, 5, 0.46, 'right'], [13.4, 9, 0.24, 'right'],
  ],
];

const LONG_S = 4.2;

export class Score {
  private readonly out: GainNode;
  private readonly made = new Map<number, AudioBuffer>();
  private playing: AudioBufferSourceNode[] = [];
  private until = 0;
  private times = 0;

  constructor(private readonly ctx: BaseAudioContext, to: AudioNode) {
    this.out = ctx.createGain();
    const room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
    room.buffer = hall(ctx);
    wet.gain.value = 0.55; dry.gain.value = 0.8;
    this.out.connect(dry).connect(to);
    this.out.connect(room).connect(wet).connect(to);
  }

  /** Makes the notes, a few at a time, so that no frame waits for them. */
  async ready(): Promise<void> {
    const all = [...new Set(PHRASE.flat().map((n) => n[1]))];
    for (const p of all) {
      this.note(p);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  /** Plays the next phrase, unless one is still going. */
  play(): void {
    const { ctx } = this;
    if (ctx.state !== 'running' || ctx.currentTime < this.until) return;
    const at = ctx.currentTime + 0.15, phrase = PHRASE[this.times++ % PHRASE.length];
    this.until = at + BEATS * BEAT_S;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setValueAtTime(0.2, ctx.currentTime);
    this.playing = phrase.map(([beat, pitch, strength, hand]) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      s.buffer = this.note(pitch);
      g.gain.value = strength ** 1.5 * (0.93 + Math.random() * 0.14);
      pan.pan.value = hand === 'left' ? -0.22 : 0.18;
      s.connect(g).connect(pan).connect(this.out);
      // Nobody plays exactly on the beat.
      s.start(at + beat * BEAT_S + Math.random() * 0.022);
      return s;
    });
  }

  fade(seconds: number): void { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, seconds / 3); }

  stop(): void {
    this.fade(1.2);
    const { playing, out } = this;
    window.setTimeout(() => { for (const s of playing) s.stop(); out.disconnect(); }, 2500);
  }

  private note(pitch: number): AudioBuffer {
    const had = this.made.get(pitch);
    if (had) return had;
    const { ctx } = this, rate = ctx.sampleRate, n = Math.floor(LONG_S * rate), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0);
    const f0 = 440 * 2 ** (pitch / 12), stiff = 0.00035 * (f0 / 220);
    for (let k = 1; k <= 8; k++) {
      const f = f0 * k * Math.sqrt(1 + stiff * k * k);
      if (f > 6000) break;
      // Felt on the hammer: the top of the note is soft, and goes first.
      const level = Math.exp(-0.62 * (k - 1)) * (1 + 0.35 * Math.cos(k * 1.7)), decay = Math.exp(-(0.55 + f / 1500 + k * 0.12) / rate);
      for (const [off, share] of [[0, 0.6], [0.35, 0.4]]) {
        const w = (2 * Math.PI * (f + off)) / rate, c = 2 * Math.cos(w);
        // The next sample of a sine from the two before it.
        let a = level * share, s1 = -Math.sin(w), s2 = -Math.sin(2 * w);
        for (let i = 0; i < n; i++) { const s = c * s1 - s2; d[i] += s * a; s2 = s1; s1 = s; a *= decay; }
      }
    }
    const up = 0.006 * rate, down = 0.5 * rate;
    for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / up) * Math.min(1, (n - i) / down);
    this.made.set(pitch, b);
    return b;
  }
}

function hall(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 2.6), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      low += ((Math.random() * 2 - 1) - low) * (0.5 * Math.exp(-t * 1.6) + 0.04);
      d[i] = low * Math.exp(-t * 2.3) * Math.min(1, t / 0.012);
    }
  }
  return b;
}
