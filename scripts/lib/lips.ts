import { readFileSync } from 'node:fs';
import { mouthAt, mouthCurve } from '../../src/audio/mouth';
import { Face } from '../../src/story/people/face';
import { MANNERS } from '../../src/story/people/moods';
import { seeded } from '../../src/story/people/motion';
import type { Mood } from '../../src/story/types';

/**
 * Whether a face says what is heard, in numbers.
 *
 * A line here is a recording without its sound: the mouth track it was packed with, how loud it
 * is and how much it hisses, sixty times a second, and the moments its lips have to be shut.
 * Those moments were found in the sound and not in the track, so a track that is wrong shows.
 */
export interface LipLine { who: string; mood: string; text: string; track: string; loud: number[]; hiss: number[]; shut: number[]; seconds: number }
/** The face at every sixtieth of a second, as it is drawn. */
export interface Drawn { open: number; wide: number; round: number; closed: number; teeth: number }

const VOWELS = 'oceu', FPS = 60;
interface Syllable { from: number; to: number; loud: number; open: number; letters: string }

function syllables(l: LipLine, face: readonly Drawn[]): Syllable[] {
  const out: Syllable[] = [];
  let at = 0, open = false;
  for (const [, letter, n] of l.track.matchAll(/([a-z])([0-9a-z])/g)) {
    const to = at + parseInt(n, 36) / 40;
    if (VOWELS.includes(letter)) {
      const last = out[out.length - 1];
      if (open) { last.to = to; last.letters += letter; } else out.push({ from: at, to, loud: 0, open: 0, letters: letter });
    }
    open = VOWELS.includes(letter);
    at = to;
  }
  for (const s of out) {
    for (let i = Math.floor(s.from * FPS); i <= Math.ceil(s.to * FPS); i++) s.loud = Math.max(s.loud, ((l.loud[i - 1] ?? 0) + (l.loud[i] ?? 0) + (l.loud[i + 1] ?? 0)) / 3);
    for (let i = Math.floor((s.from - 0.03) * FPS); i <= Math.ceil((s.to + 0.01) * FPS); i++) s.open = Math.max(s.open, face[i]?.open ?? 0);
  }
  const best = out.map((s) => s.loud).sort((a, b) => a - b)[Math.floor(out.length * 0.85)] ?? 1;
  for (const s of out) s.loud /= best || 1;
  return out;
}

export interface LipScore {
  /** How far the jaw is open on the loudest syllables with an open vowel, and on the weakest of all. */
  strong: number; weak: number;
  /** Whether a louder syllable is a bigger one: 1 is always, 0 is no more often than not. */
  goesWith: number;
  /** Share of the Ms, Bs and Ps on which the lips are really shut. */
  shut: number;
  /** Seconds after the last sound before the mouth is shut, for nine lines in ten. */
  after: number;
  /** How much of the shape there is on a long EE and on a long OO. */
  wide: number; round: number;
  /** The biggest step the jaw takes in one picture. */
  jump: number;
  /** Movements of the jaw a second. */
  bumps: number;
  count: number;
}

export function lipScore(lines: readonly LipLine[], draw: (l: LipLine) => Drawn[]): LipScore {
  const strong: number[] = [], weak: number[] = [], after: number[] = [], wide: number[] = [], round: number[] = [], x: number[] = [], y: number[] = [];
  let shut = 0, shuts = 0, jump = 0, bumps = 0, talk = 0;
  for (const l of lines) {
    const face = draw(l), all = syllables(l, face);
    const mean = (f: (s: Syllable) => number): number => all.reduce((a, s) => a + f(s), 0) / Math.max(1, all.length), ml = mean((s) => s.loud), mo = mean((s) => s.open);
    for (const s of all) {
      if (s.loud > 0.88 && /[oc]/.test(s.letters)) strong.push(s.open);
      if (s.loud < 0.42) weak.push(s.open);
      if (all.length > 3) { x.push(s.loud - ml); y.push(s.open - mo); }
      if (s.to - s.from >= 0.09 && s.loud > 0.5 && (s.letters === 'e' || s.letters === 'u')) {
        const kind = s.letters === 'e' ? 'wide' : 'round';
        (kind === 'wide' ? wide : round).push(Math.max(...face.slice(Math.floor(s.from * FPS), Math.ceil(s.to * FPS)).map((d) => d[kind])));
      }
    }
    for (const t of l.shut) {
      shuts++;
      // In the very picture in which they are heard to be shut, or the one on either side of it.
      if (face.slice(Math.max(0, Math.round(t * FPS) - 1), Math.round(t * FPS) + 2).some((d) => d.open < 0.08 && d.closed > 0.7)) shut++;
    }
    const most = Math.max(...l.loud);
    let last = l.loud.length - 1;
    while (last > 0 && l.loud[last] < most * 0.06) last--;
    let i = last;
    while (i < face.length - 1 && face[i].open > 0.06) i++;
    after.push((i - last) / FPS);
    let low = 1;
    for (let k = 1; k < face.length - 1; k++) {
      jump = Math.max(jump, Math.abs(face[k].open - face[k - 1].open)); low = Math.min(low, face[k].open);
      if (face[k].open >= face[k - 1].open && face[k].open > face[k + 1].open && face[k].open - low > 0.05) { bumps++; low = face[k].open; }
    }
    talk += l.loud.filter((v) => v > most * 0.08).length / FPS;
  }
  const mean = (a: number[]): number => a.reduce((p, v) => p + v, 0) / Math.max(1, a.length);
  const dot = (a: number[], b: number[]): number => a.reduce((p, v, i) => p + v * b[i], 0);
  return {
    strong: mean(strong), weak: mean(weak), goesWith: dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y) || 1), shut: shut / Math.max(1, shuts),
    after: after.sort((a, b) => a - b)[Math.floor(after.length * 0.9)] ?? 0, wide: mean(wide), round: mean(round), jump, bumps: bumps / Math.max(1, talk), count: x.length,
  };
}

/** The lines the probe keeps, as they are in `lipLines.json`: a digit out of 62 for each number. */
interface Kept { who: string; mood: string; text: string; track: string; loud: string; hiss: string; shut: number[]; seconds: number }
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const numbers = (s: string): number[] => [...s].map((c) => DIGITS.indexOf(c) / 61);
export const lipLines = (): LipLine[] => (JSON.parse(readFileSync(new URL('./lipLines.json', import.meta.url), 'utf8')) as Kept[])
  .map((k) => ({ ...k, loud: numbers(k.loud), hiss: numbers(k.hiss) }));

/** A line on a face, by way of everything the game does between the recording and the picture. */
export function drawLine(l: LipLine, mood: Mood = l.mood as Mood, fps = FPS): Drawn[] {
  const face = new Face(seeded(l.text)), out: Drawn[] = [];
  const curve = mouthCurve(l.track, { loudness: Float32Array.from(l.loud), hiss: Float32Array.from(l.hiss), perS: FPS }, MANNERS[l.who]);
  face.feel(mood);
  for (let i = 0; i < 90; i++) face.update(1 / FPS, false, 0);
  let next = 0;
  for (let t = 0; t < l.seconds + 0.4; t += 1 / fps) {
    face.mouth(mouthAt(curve, t)); face.update(1 / fps, t < l.seconds, 0);
    const { open, wide, round, closed, teeth } = face.now;
    // On a slow computer one picture stays for a few.
    for (; next < (t + 1 / fps) * FPS - 1e-6; next++) out.push({ open, wide, round, closed, teeth });
  }
  return out;
}
