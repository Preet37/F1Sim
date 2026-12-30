import type { Mouth, Viseme } from '../story/contracts';

/**
 * From a recording to a mouth.
 *
 * WHICH shape it is comes from the words: one letter for each sound, written by
 * `tools/voice/record.py`. HOW MUCH of it there is comes from the sound that is really heard.
 * A jaw that drops the same little bit for every syllable looks like chewing, so a stressed
 * word opens it, a weak one hardly does, and several weak ones in a row are one movement.
 * All of it is worked out once, when a line is made ready, and only looked up while it plays.
 */

/** How somebody uses their mouth, whatever they feel: how far it opens, and how clear the lips are. */
export interface Manner { open: number; lips: number }
const ORDINARY: Manner = { open: 1, lips: 1 };

/** A recording as the voice bank has it: loudness from 0 to 1, and how much of it is hiss. */
export interface Heard { loudness: Float32Array; hiss: Float32Array; perS: number }

export interface MouthCurve { readonly shapes: Readonly<Record<Viseme, Float32Array>>; readonly length: number }

/**
 * What the letters stand for. `jaw` is for a vowel that is stressed. A vowel's `wide` and `round` are
 * how the lips go; `s` is everything the tongue does by itself, a T, an N, a K or the A of `about`.
 */
const VOWELS: Readonly<Record<string, { jaw: number; wide: number; round: number }>> = {
  o: { jaw: 1, wide: 0, round: 0 },
  c: { jaw: 0.84, wide: 0, round: 0.55 },
  e: { jaw: 0.72, wide: 1, round: 0 },
  u: { jaw: 0.52, wide: 0, round: 1 },
};
/** The tracks count in fortieths of a second, the curves are finer. */
const TICK = 40, RATE = 120;
/** The face is on its way to a sound this long before it is heard. */
const AHEAD_S = 0.045;
/** Under this nobody is talking, against the loud parts of the line. */
const SILENT = 0.07;
/** A syllable this quiet, against the loudest, is weak; and one this loud has all the stress there is. */
const WEAK = 0.36, STRONG = 0.95;
/** Lips that meet stay together for this long at least, or it falls between two pictures on a slow computer. */
const SHUT_S = 0.07;
const BREATH_AFTER_S = 0.35;

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

interface Run { letter: string; from: number; to: number }

/** `m2o5e3`: a shape, and how many fortieths of a second it is held. */
function runsOf(track: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const [, letter, n] of track.matchAll(/([a-z])([0-9a-z])/g)) {
    const to = at + parseInt(n, 36) / TICK, last = out[out.length - 1];
    if (last?.letter === letter) last.to = to; else out.push({ letter, from: at, to });
    at = to;
  }
  return out;
}

/**
 * The track holds the last sound before a pause for as long as the voice model kept the breath in,
 * which is a sixth of a second after anybody can hear it. The sound knows better.
 */
function settled(runs: Run[], heard: (from: number, to: number) => number): Run[] {
  const out: Run[] = [];
  for (const [i, r] of runs.entries()) {
    const next = runs[i + 1];
    if (r.letter === 'x' || (next && next.letter !== 'x')) { out.push(r); continue; }
    let to = r.to;
    while (to > r.from + SHUT_S && heard(to - 1 / TICK, to) < SILENT) to -= 1 / TICK;
    out.push({ ...r, to });
    if (to < r.to) out.push({ letter: 'x', from: to, to: r.to });
  }
  return out;
}

/**
 * Some voices write a pause after every word, and go on talking through most of them. Lips that
 * part company with each word flap: only where the sound does stop is there a pause. The rest
 * belongs to the sounds on either side of it.
 */
function joined(runs: Run[], least: (from: number, to: number) => number): Run[] {
  const out: Run[] = runs.map((r) => ({ ...r }));
  for (let i = 1; i < out.length - 1; i++) {
    const r = out[i];
    if (r.letter !== 'x' || r.to - r.from > 0.2 || least(r.from, r.to) < SILENT * 1.5) continue;
    const m = r.from + (r.to - r.from) * 0.6;
    out[i - 1].to = m; out[i + 1].from = m; out.splice(i--, 1);
  }
  return out;
}

/** The shapes of a whole recording, ready to be looked up. */
export function mouthCurve(track: string, sound: Heard, manner: Manner = ORDINARY): MouthCurve {
  const { perS } = sound;
  const top = Math.max(0.02, Float32Array.from(sound.loudness).sort()[Math.floor(sound.loudness.length * 0.9)] ?? 0);
  const loud = (t: number): number => Math.min(1.2, (sound.loudness[Math.floor(t * perS)] ?? 0) / top);
  /** The loudest twentieth of a second between two moments. */
  const heard = (from: number, to: number): number => {
    let most = 0;
    for (let i = Math.floor(from * perS); i <= Math.ceil(to * perS); i++) most = Math.max(most, (loud((i - 0.5) / perS) + loud((i + 0.5) / perS) + loud((i + 1.5) / perS)) / 3);
    return most;
  };
  const least = (from: number, to: number): number => { let v = 9; for (let t = from; t <= to + 1e-6; t += 1 / TICK) v = Math.min(v, loud(t)); return v; };
  const runs = settled(joined(runsOf(track), least), heard), end = runs[runs.length - 1]?.to ?? 0;
  const n = Math.ceil((end + 0.3) * RATE), make = (): Float32Array => new Float32Array(n);
  const shapes: Record<Viseme, Float32Array> = { open: make(), wide: make(), round: make(), closed: make(), teeth: make() };

  // --- Syllables. A vowel, or a few that run into each other, and how much is made of it.
  interface Syllable { runs: Run[]; loud: number; size: number }
  const syllables: Syllable[] = [];
  for (const [i, r] of runs.entries()) {
    if (!(r.letter in VOWELS)) continue;
    const last = syllables[syllables.length - 1];
    if (last && runs[i - 1] === last.runs[last.runs.length - 1]) last.runs.push(r); else syllables.push({ runs: [r], loud: 0, size: 0 });
  }
  for (const s of syllables) s.loud = heard(s.runs[0].from, s.runs[s.runs.length - 1].to);
  const ranked = syllables.map((s) => s.loud).sort((a, b) => a - b), best = Math.max(0.2, ranked[Math.floor(ranked.length * 0.85)] ?? 0);
  for (const s of syllables) s.size = 0.1 + 0.9 * smooth(WEAK, STRONG, s.loud / best);

  // --- The jaw: a few places it goes to, and an easy way between them.
  const keys: [t: number, value: number][] = [[0, 0]];
  const to = (t: number, value: number): void => {
    const last = keys[keys.length - 1];
    if (t - last[0] < 0.012) { if (value > last[1]) last[1] = value; return; }
    keys.push([t, value]);
  };
  for (const [i, s] of syllables.entries()) {
    const before = syllables[i - 1], from = s.runs[0].from;
    if (!before || runs.some((r) => r.letter === 'x' && r.to - r.from > 0.07 && r.from >= before.runs[0].from && r.to <= from + 0.001)) {
      const gap = before ? before.runs[before.runs.length - 1].to : -1, first = runs.filter((r) => r.letter !== 'x' && r.from > gap - 0.001 && r.to <= from + 0.001).pop()?.from ?? from;
      if (before) to(gap + 0.07, 0);
      // Air goes in before a long pause is over.
      if (before && first - gap > BREATH_AFTER_S) to(first - 0.14, 0.13);
      to(Math.max(keys[keys.length - 1][0] + 0.013, Math.min(first, from - 0.05)), 0.02);
    } else {
      // Between two syllables the tongue does the work. Two weak ones are one movement of the jaw.
      const a = before.runs[before.runs.length - 1].to, low = Math.min(before.size, s.size), wait = from - a;
      to((a + from) / 2, low * (0.88 - 0.5 * smooth(0.2, 0.7, low)) * (1 - 0.4 * smooth(0.08, 0.2, wait)));
    }
    for (const [k, r] of s.runs.entries()) {
      const v = VOWELS[r.letter].jaw * s.size * (k > 0 && r.letter !== 'o' ? 0.8 : 1), long = r.to - r.from;
      if (long > 0.15) { to(r.from + 0.06, v); to(r.to - 0.05, v * 0.85); } else to(r.from + long * 0.45, v);
    }
  }
  const lastTo = syllables.length ? syllables[syllables.length - 1].runs[syllables[syllables.length - 1].runs.length - 1].to : 0;
  to(lastTo + 0.06, 0); to(end + 0.3, 0);
  for (let i = 0, k = 0; i < n; i++) {
    const t = i / RATE;
    while (k < keys.length - 2 && keys[k + 1][0] <= t) k++;
    const [t0, a] = keys[k], [t1, b] = keys[Math.min(k + 1, keys.length - 1)];
    shapes.open[i] = a + (b - a) * smooth(t0, Math.max(t1, t0 + 1e-3), t);
  }

  blur(shapes.open, 0.03);

  // --- The lips. They are quick, and they are there with a small jaw too.
  const size = make(), wide = make(), round = make(), tongue = make();
  for (const s of syllables) for (const r of s.runs) {
    const v = VOWELS[r.letter];
    for (let i = Math.floor(r.from * RATE); i < Math.min(n, r.to * RATE); i++) { size[i] = s.size; wide[i] = v.wide * (0.45 + 0.55 * s.size); round[i] = v.round * (0.5 + 0.5 * s.size); }
  }
  for (const r of runs) {
    if (r.letter !== 's' && r.letter !== 'c') continue;
    for (let i = Math.floor(r.from * RATE); i < Math.min(n, r.to * RATE); i++) {
      // An S and a T are the same letter. One of them hisses.
      const hiss = sound.hiss[Math.floor(i / RATE * perS)] ?? 0;
      if (r.letter === 's') { tongue[i] = 0.3 + 0.6 * hiss; wide[i] = Math.max(wide[i], 0.15 + 0.5 * hiss); } else tongue[i] = 0.7 * hiss;
    }
  }
  blur(wide, 0.045); blur(round, 0.055); blur(tongue, 0.03);
  const shut = make(), bite = make();
  for (const r of runs) {
    if (r.letter !== 'm' && r.letter !== 'f') continue;
    const m = (r.from + r.to) / 2, half = Math.max(r.to - r.from, SHUT_S) / 2, into = r.letter === 'm' ? shut : bite;
    for (let i = Math.max(0, Math.floor((m - half - 0.06) * RATE)); i < Math.min(n, (m + half + 0.06) * RATE); i++) {
      const off = Math.abs(i / RATE - m) - half;
      into[i] = Math.max(into[i], 1 - smooth(0, 0.055, off));
    }
  }
  const quiet = make();
  for (const r of runs) if (r.letter === 'x') for (let i = Math.floor(r.from * RATE); i < Math.min(n, r.to * RATE); i++) quiet[i] = 1;
  quiet.fill(1, Math.min(n, Math.ceil(end * RATE)));
  blur(quiet, 0.05);
  for (let i = 0; i < n; i++) {
    // An OO with a shut jaw is a sulk. The lips make the hole, and the jaw has to let them.
    const o = Math.max(shapes.open[i], 0.36 * round[i]) * manner.open, free = 1 - shut[i];
    shapes.open[i] = Math.min(1, o * free * (1 - 0.88 * bite[i]));
    shapes.wide[i] = Math.min(1.25, wide[i] * manner.lips * free * (1 - 0.6 * bite[i]) * (1 - quiet[i]));
    // Lips that are pushed forward and pressed together at once would tear at the corners.
    shapes.round[i] = Math.min(1, round[i] * manner.lips * free * (1 - bite[i]) * (1 - quiet[i]));
    shapes.teeth[i] = Math.min(1, Math.max(tongue[i] * manner.lips * (1 - quiet[i]), bite[i] * 0.85) * free);
    shapes.closed[i] = Math.max(shut[i], 0.7 * bite[i], 0.45 * quiet[i] * (1 - smooth(0.03, 0.12, shapes.open[i])));
  }
  return { shapes, length: n };
}

/** Rounds the corners off a row of numbers, in place. */
function blur(a: Float32Array, seconds: number): void {
  const r = Math.max(1, Math.round(seconds * RATE)), was = Float32Array.from(a);
  const w = Array.from({ length: 2 * r + 1 }, (_, i) => (1 - ((i - r) / (r + 1)) ** 2) ** 2), sum = w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < a.length; i++) {
    let v = 0;
    for (let k = -r; k <= r; k++) v += (was[i + k] ?? 0) * w[k + r];
    a[i] = v / sum;
  }
}

/** The mouth at a moment of the recording. */
export function mouthAt({ shapes, length }: MouthCurve, t: number): Mouth {
  const x = (t + AHEAD_S) * RATE, i = Math.floor(x), u = x - i;
  if (length === 0 || i >= length - 1) return { closed: 0.45 };
  const at = (a: Float32Array): number => (a[Math.max(0, i)] ?? 0) * (1 - u) + (a[Math.max(0, i + 1)] ?? 0) * u;
  return { open: at(shapes.open), wide: at(shapes.wide), round: at(shapes.round), closed: at(shapes.closed), teeth: at(shapes.teeth) };
}
