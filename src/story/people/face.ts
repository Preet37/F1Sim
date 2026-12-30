import type { Mood } from '../types';
import type { Mouth, Viseme } from '../contracts';
import { clamp, Drift, ease, Follow, lerp, toward, type Random } from './motion';
import { MOST, SHAPES, TEMPERS, type Shape, type Temper } from './moods';

const VISEMES: readonly Viseme[] = ['open', 'wide', 'round', 'closed', 'teeth'];

/**
 * Where the lids are, for a mood and a gaze that have them down by `left` and `right`, and a blink that is `shut`.
 * Smile, squint and lid all close the same gap; together they may not close it more than once. In a blink the squint
 * gives way, and the lids go a little further than they were built to: brows that are up hold them open.
 */
export function lids(n: Record<Shape, number>, left: number, right: number, shut: number): void {
  const more = 0.10 + 0.05 * clamp(n.browSad, 0, 1), most = lerp(1.02, 1.15, shut), smile = lerp(0.30, 0.22, shut);
  const down = (lid: number): number => { const b = clamp(lid, 0, 1), d = b + (1 - b) * shut; return d + more * ease(0.85, 0.98, d); };
  n.blinkL = down(left); n.blinkR = down(right); n.stare = clamp(n.stare, 0, 1) * (1 - shut);
  n.squint = Math.max(0, Math.min(n.squint * (1 - 0.95 * shut), 0.92 - Math.max(n.blinkL, n.blinkR) - 0.30 * Math.max(n.smileL, n.smileR)));
  n.blinkL = Math.min(n.blinkL, most - smile * n.smileL - 0.8 * n.squint); n.blinkR = Math.min(n.blinkR, most - smile * n.smileR - 0.8 * n.squint);
}

/** Everything above the collar that is not the direction it points in. */
export class Face {
  /** What the shapes are at now. */
  readonly now = Object.fromEntries(SHAPES.map((s) => [s, 0])) as Record<Shape, number>;
  /** The mood as it is felt now, part of the way from one to the next. */
  readonly temper: Temper = { ...TEMPERS.plain, face: {} };
  /** How loud the mouth is, softly; and a beat, which jumps up on a stressed syllable. */
  loud = 0;
  beat = 0;
  stressed = false;
  private mood: Mood = 'plain';
  private readonly mouthNow: Record<Viseme, number> = { open: 0, wide: 0, round: 0, closed: 0, teeth: 0 };
  private given: Mouth = {};
  private givenAt = -9;
  private t = 0;
  private peak = 0; private since = 1; private voice = 0;
  /** Seconds since the last word, while they are not finished. */
  private hush = 0;
  private vowel: [number, number] = [0, 0];
  private syllable = { at: 0, size: 0, long: 0.2, rest: 0 };
  private blinkAt: number;
  private blinks: number[] = [];
  private flash = 0; private lift = new Follow(); private side = 0;
  private readonly drift: Drift[];

  constructor(private readonly r: Random) { this.blinkAt = 0.6 + r() * 2.5; this.drift = [new Drift(r), new Drift(r), new Drift(r), new Drift(r)]; }

  feel(m: Mood): void { this.mood = m; }
  get feeling(): Mood { return this.mood; }
  mouth(m: Mouth): void { this.given = m; this.givenAt = this.t; }
  blink(): void { if (this.t > this.blinkAt - 0.4 || this.blinks.length === 0) this.blinks.push(this.t); }

  update(dt: number, talking: boolean, down: number): void {
    this.t += dt;
    const t = this.t, want = TEMPERS[this.mood], k = toward(3.4, dt), T = this.temper;
    for (const n of ['lids', 'back', 'head', 'tilt', 'shoulders', 'hands', 'pace', 'away', 'down', 'nod', 'mouth'] as const) T[n] = lerp(T[n], want[n], k);
    for (const s of SHAPES) T.face[s] = lerp(T.face[s] ?? 0, want.face[s] ?? 0, k);
    const m = this.speak(dt, talking);
    // The lips are told where to be a little early. Slower than this and every word is half of what it should be.
    const q = toward(52, dt), quick = toward(75, dt);
    for (const v of VISEMES) this.mouthNow[v] = lerp(this.mouthNow[v], clamp(m[v] ?? 0, 0, MOST[v] ?? 1), v === 'closed' ? quick : q);
    const w = this.mouthNow;
    // A stress is a mouth that opens a long way, and quickly. The head and the brows go with it.
    this.since += dt; this.stressed = false;
    if (w.open > this.peak + 0.3 && w.open > 0.48 && this.since > 0.3) { this.stressed = true; this.beat = clamp(0.35 + w.open, 0, 1.2); this.since = 0; if (this.r() < 0.30 + 0.35 * T.hands) { this.flash = (0.25 + 0.5 * this.r()) * (0.5 + T.hands * 0.6); this.side = this.r() < 0.3 ? this.r() * 2 - 1 : 0; } }
    this.peak = Math.max(w.open < this.peak ? lerp(this.peak, w.open, toward(9, dt)) : this.peak, 0); if (w.open < 0.12) this.peak = Math.min(this.peak, w.open + 0.04);
    this.loud = lerp(this.loud, w.open, toward(w.open > this.loud ? 16 : 4, dt)); this.beat *= Math.exp(-7 * dt); this.flash *= Math.exp(-2.6 * dt);
    const brow = this.lift.step(this.flash, 14, dt), n = this.now, f = T.face, busy = Math.min(1, w.open * 1.5 + w.round + w.wide * 0.6 + w.closed * 0.6 + w.teeth * 0.6), calm = 1 - busy * 0.5, a = this.drift.map((d, i) => d.value(t, [0.35, 0.28, 0.4, 0.22][i]));
    for (const s of SHAPES) n[s] = f[s] ?? 0;
    // A laugh goes on without words, a shout does not.
    this.voice = lerp(this.voice, talking ? 1 : 0, toward(6, dt)); const agape = this.mood === 'laugh' ? calm : calm * (0.15 + 0.85 * this.voice);
    // Whatever the mood does to a mouth, an M, a B or a P shuts it.
    const part = agape * (1 - w.closed) ** 2;
    n.open = clamp(Math.max((f.open ?? 0) * part, w.open * T.mouth + (f.open ?? 0) * part * 0.35), 0, 0.95); n.wide = Math.max(w.wide * (0.5 + 0.5 * T.mouth), (f.wide ?? 0) * part * (1 - w.round)); // A jaw that drops takes the corners of the mouth in with it. Left where they are, the lower lip hangs from them in a point.
    n.round = Math.max(w.round * (0.62 + 0.4 * T.mouth), 0.62 * ease(0.16, 0.75, n.open) * (1 - 0.75 * n.wide)); n.closed = w.closed * (1 - n.open * 0.5); n.teeth = clamp(w.teeth * 0.85 + (f.teeth ?? 0) * part, 0, 1);
    n.smileL *= 1 - 0.55 * w.round; n.smileR *= 1 - 0.55 * w.round; n.press *= 1 - busy; n.frown *= calm;
    // Nobody's face is quite still.
    n.smileL += 0.05 * a[0] * calm; n.smileR += 0.05 * a[1] * calm; n.press += 0.07 * Math.max(0, a[2]) * calm; n.browSad += 0.06 * a[3]; n.squint += 0.05 * a[2];
    n.browUpL += brow * (0.75 + 0.5 * this.side) + 0.06 * a[1]; n.browUpR += brow * (0.75 - 0.5 * this.side) + 0.06 * a[0];
    // Lids: the mood, where the eyes point, and blinking.
    if (t > this.blinkAt) { this.blinks.push(t); if (this.r() < 0.13) this.blinks.push(t + 0.26); this.blinkAt = t + (talking ? 1.7 : 1.3) - Math.log(1 - this.r() * 0.97) * (talking ? 3.4 : 2.7); }
    // And where a sentence ends, rather than in the middle of a word.
    const was = this.hush; this.hush = talking && w.open < 0.07 && w.closed > 0.3 ? was + dt : 0;
    if (was < 0.12 && this.hush >= 0.12 && t > 1 && this.r() < 0.55) { this.blinks.push(t); this.blinkAt = Math.max(this.blinkAt, t + 1.1 + this.r()); }
    let shut = 0;
    this.blinks = this.blinks.filter((b) => t - b < 0.4);
    for (const b of this.blinks) { const u = t - b; if (u > 0) shut = Math.max(shut, ease(0, 0.075, u) * (1 - ease(0.10, 0.29, u))); }
    const lid = T.lids + clamp(down * 0.95, -0.12, 0.62) + 0.03 * a[0];
    n.stare += Math.max(0, -lid) * 1.2; lids(n, lid, lid + 0.015, shut);
    for (const s of SHAPES) n[s] = clamp(n[s], 0, MOST[s] ?? 1);
  }

  /** What the mouth should be: as told, or, told little or nothing, as somebody talking would have it. */
  private speak(dt: number, talking: boolean): Mouth {
    const fresh = this.t - this.givenAt < 0.25, g = this.given;
    if (fresh && VISEMES.some((v) => v !== 'open' && (g[v] ?? 0) > 0.001)) return g;
    if (fresh) {
      const o = g.open ?? 0;
      if (o < this.mouthNow.open - 0.04 && o < 0.3 && this.vowel[0] >= 0) this.vowel = [-1, 0]; else if (o > 0.16 && this.vowel[0] < 0) { const x = this.r(); this.vowel = x < 0.34 ? [0.5 + 0.4 * this.r(), 0] : x < 0.62 ? [0, 0.5 + 0.4 * this.r()] : [0.12, 0.08]; }
      return { open: o, wide: Math.max(0, this.vowel[0]) * Math.min(1, o * 3), round: this.vowel[1] * Math.min(1, o * 3), closed: talking && o < 0.05 ? 0.55 : 0, teeth: talking && o >= 0.05 && o < 0.2 ? 0.3 : 0 };
    }
    if (!talking) return {};
    const s = this.syllable; s.at += dt;
    if (s.at > s.long + s.rest) {
      const x = this.r(); s.at = 0; s.long = 0.13 + this.r() * 0.13; s.size = 0.22 + 0.55 * this.r() ** 1.3; s.rest = this.r() < 0.11 ? 0.25 + this.r() * 0.5 : 0;
      this.vowel = x < 0.34 ? [0.5 + 0.4 * this.r(), 0] : x < 0.62 ? [0, 0.5 + 0.4 * this.r()] : [0.12, 0.08];
    }
    const u = s.at / s.long, o = u < 1 ? s.size * Math.sin(Math.PI * u) : 0;
    return { open: o, wide: this.vowel[0] * Math.min(1, o * 3), round: this.vowel[1] * Math.min(1, o * 3), closed: s.rest > 0 && u > 1 ? 0 : o < 0.07 ? 0.5 : 0, teeth: o > 0.05 && o < 0.18 ? 0.35 : 0 };
  }
}
