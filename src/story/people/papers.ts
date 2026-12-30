import { vennScreens, runnerUp } from './vennPrints';
import { allowed } from '../only';
import type { Flag, Scene } from '../types';
import { drawLetter, wrapped, YOURS, type Page } from './letter';
import { board, roof } from './nightPhotos';
import { seeded } from './motion';

/**
 * What is on the papers, the screens and in the boxes of a scene.
 *
 * A prop says the words of the scene it is in and no others: a letter is made of
 * the very lines that are read out from it. Where the script does not say what
 * is written there, there are marks that cannot be read.
 */

/** A picture for a prop. `key`: the same key is the same picture. */
export interface Print { key: string; draw(c: HTMLCanvasElement): void }
/** What is in a box. */
export type Inside = 'copies' | 'pens' | 'answers' | 'post' | 'desk';
export interface Papers {
  letter?: Print; post?: Print; phone?: Print; card?: Print;
  box?: { inside: Inside; name?: string };
  /** The number on the player's car, for whoever has written it on something. */
  number?: number | string;
  /** The words on the letter that came, for a check. */
  page?: Page;
}

/** How she writes, each time: she has got other pens, and other things to draw. */
const HERS: Record<string, Pick<Page, 'ink' | 'paint' | 'sketch'>> = {
  'eight-b': { ink: '#3a3f4a', paint: 'rgba(214,92,40,.78)', sketch: 'car' },
  'nine-b': { ink: '#27408f', paint: 'rgba(214,92,40,.78)', sketch: 'twenty' },
  // Owen says so.
  'ten-b': { ink: '#1d7a45', paint: 'rgba(29,122,69,.7)', sketch: 'tyre' },
  'fifteen-a': { ink: '#27408f', paint: 'rgba(38,105,170,.75)', sketch: 'tyres' },
};

export const letter = (page: Page, seed: string): Print => ({ key: 'letter ' + [...page.words, ...(page.foot ?? []), page.ink].join('/'), draw: (c) => drawLetter(c, seeded(seed), page) });

/** The letter that somebody reads out in this scene, put together from what they read. */
export function pageOf(scene: Scene, flags: ReadonlySet<Flag>): Page | undefined {
  const read = scene.beats.flatMap((b) => ('text' in b && b.prop === 'post' && allowed(b.only, flags) ? [b.text] : [])), hand = HERS[scene.id]; if (read.length === 0 || !hand) return undefined;
  const says = /^It says, (.)/, foot = read.filter((t) => says.test(t)).map((t) => t.replace(says, (_, c: string) => c.toUpperCase())), [, dear, rest] = /^(Dear [^.]+)\. (.*)$/.exec(read.filter((t) => !says.test(t)).join(' ')) ?? [null, '', read.join(' ')];
  const [, body, from] = /^(.*?) ?(From [^.]+)?\.?$/.exec(rest)!, text = body.endsWith('.') || body.endsWith('?') ? body : body + '.', wide = wrapped(text, 22), lines = wide.length + (from ? 1 : 0) > 6 ? wrapped(text, 27) : wide;
  return { ...hand, words: [...(dear ? [dear + ','] : []), ...lines, ...(from ? [from] : [])], ...(foot.length > 0 ? { foot: foot.flatMap((t) => wrapped(t, 22)) } : {}) };
}

const SCREEN: Record<string, Print> = {
  'night-rota': roof, 'night-test': board,
  ...vennScreens,
  'clicks-school': runnerUp,
  'clicks-key': runnerUp,
  /** All of our stops since Bahrain: quick ones when we are nowhere, slow ones near the front. The numbers are not told. */
  'twelve-a': { key: 'stops', draw: (c) => {
    const g = c.getContext('2d')!, W = c.width, H = c.height, r = seeded('stops'); g.fillStyle = '#0f1620'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8eef5'; g.font = `600 ${W * 0.088}px sans-serif`; g.fillText('Stops since Bahrain', W * 0.06, H * 0.10);
    const group = (title: string, y: number, n: number, colour: string, long: number): void => { g.fillStyle = 'rgba(232,238,245,.72)'; g.font = `500 ${W * 0.072}px sans-serif`; g.fillText(title, W * 0.06, y); for (let i = 0; i < n; i++) { const at = y + H * (0.026 + i * 0.043); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(W * 0.06, at, W * 0.88, H * 0.026); g.fillStyle = colour; g.fillRect(W * 0.06, at, W * (long + r() * 0.10), H * 0.026); } };
    group('Fourth or better', H * 0.19, 5, '#ef5a4c', 0.72); group('Nowhere', H * 0.50, 9, '#46c37b', 0.26);
  } },
  /** That is Walt's number. */
  'twelve-b': { key: 'ringing', draw: (c) => {
    const g = c.getContext('2d')!, W = c.width, H = c.height, s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#132033'); s.addColorStop(1, '#0a0f18'); g.fillStyle = s; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.fillStyle = '#f2f5f9'; g.font = `400 ${W * 0.22}px sans-serif`; g.fillText('Walt', W / 2, H * 0.27);
    for (const [x, colour, turn] of [[0.27, '#e5483d', 2.35], [0.73, '#37b562', 0]] as const) { g.fillStyle = colour; g.beginPath(); g.arc(W * x, H * 0.80, W * 0.13, 0, 7); g.fill(); g.save(); g.translate(W * x, H * 0.80); g.rotate(turn); g.strokeStyle = '#fff'; g.lineWidth = W * 0.035; g.lineCap = 'round'; g.beginPath(); g.arc(W * 0.045, -W * 0.045, W * 0.085, 1.75, 2.95); g.stroke(); g.restore(); }
  } },
};

const BOXES: Record<string, Papers['box']> = { 'seven-a': { inside: 'copies', name: 'WALT' }, 'twelve-b': { inside: 'pens' }, 'sixteen-c': { inside: 'answers' } };

/** Everything somebody in this scene can hold that says something. */
export function papersOf(scene: Scene, flags: ReadonlySet<Flag>): Papers {
  const page = pageOf(scene, flags);
  return { letter: letter(YOURS, 'nineteen'), post: page && letter(page, 'twenty ' + scene.id), page, phone: SCREEN[scene.id], box: BOXES[scene.id], ...scene.papers };
}
export const YOUR_LETTER = letter(YOURS, 'nineteen');
