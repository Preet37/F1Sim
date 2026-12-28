import type { StorySave } from './contracts';
import { CHAPTERS } from './index';
import { allowed } from './only';
import { needOf } from './season';
import type { Only } from './types';

/**
 * What is read on black before a chapter: how long it has been, what has
 * changed, and where the team stands.
 *
 * Chapters are races, days or weeks apart, and a player may be away for longer.
 * This says why the next scene is happening. It is only read, never spoken, and
 * it knows what the driver knows, which is more than the paper does.
 */

interface Said { text: string; only?: Only }
interface Bridge { when: string; lines: readonly (string | readonly Said[])[] }

const BRIDGES: readonly Bridge[] = [
  { when: 'Silverstone', lines: [
    'You are the reserve driver at Kestrel, the smallest team on the grid.',
    'A reserve waits for somebody else to be ill. In the meantime there is tea to make.' ] },
  { when: 'One week later', lines: [
    'Ruth Kestrel has given you the seat until the end of the season.',
    'She has also told you a secret. If Kestrel finish ninth, the team closes. Nobody else in the garage knows.' ] },
  { when: 'Four days later', lines: [
    [{ only: { has: 'held-ivan' }, text: 'In Austria you did as you were told, and stayed behind Ivan.' },
      { only: { has: 'passed-ivan' }, text: 'In Austria you were told to stay behind Ivan, and you did not.' },
      { text: 'Austria is over. It could have gone better.' }],
    'A journalist has started to ask about you. She must not find out about ninth place.' ] },
  { when: 'Two weeks later', lines: [
    'Rory\'s manager knows how many people work at Kestrel, and what eighth place is worth. Nobody can have told him.',
    'The story about your letters has been printed. An old man has read it, and has put on his good coat.' ] },
  { when: 'One week later', lines: [
    'Ivan is out for the season. Kestrel have one car left, and it is yours.',
    'You have promised to put your hand up at every finish, so that his daughter knows which car to watch.' ] },
  { when: 'Two weeks later', lines: [
    [{ only: { has: 'gave-ruth-time' }, text: 'On Wednesday Ruth told everybody what ninth place means. On Thursday it was in the paper.' },
      { text: 'On Thursday it was in the paper: if Kestrel finish ninth, they close. That is how the garage found out.' }],
    'You knew, and you had not told them.' ] },
  { when: 'Two days later', lines: [
    'There are two races left, and Kestrel need every point in both of them.',
    'But first, Walt has rung. It is about the kart track, and it is not good.' ] },
  { when: 'One week later', lines: [
    'Dominic Vale sold Kestrel\'s secret, and offered you a seat that belongs to Rory.',
    'This is the last race. After it, there is a Kestrel, or there is not.' ] },
];

/** What is on the card in front of the player. */
export interface BridgeCard { chapter: string; title: string; when: string; lines: string[]; stands: string }

const points = (n: number): string => n + (n === 1 ? ' point' : ' points');

/** Where the team stands against the one it has to beat, for somebody who knows what that means. */
export function stands(save: StorySave): string {
  const { gap, chapter } = save, left = CHAPTERS.length - chapter;
  const where = gap > 0 ? `Kestrel are ninth, ${points(gap)} behind Lumen.`
    : gap === 0 ? 'Kestrel are level with Lumen, in eighth.' : `Kestrel are eighth, ${points(-gap)} ahead of Lumen.`;
  return left > 1 ? `${where} ${left} races left.` : `${where} They need to finish ${['', '', '', '', '4th', '5th', '6th', '7th', '8th'][needOf(save)]} or better.`;
}

export function bridgeTo(save: StorySave): BridgeCard {
  const { chapter } = save, b = BRIDGES[chapter], flags = new Set(save.flags);
  const pick = (l: string | readonly Said[]): string => (typeof l === 'string' ? l : (l.find((s) => allowed(s.only, flags)) ?? l[l.length - 1]).text);
  return {
    chapter: `Chapter ${chapter + 1} of ${CHAPTERS.length}`, title: CHAPTERS[chapter].title, when: b.when, lines: b.lines.map(pick),
    // Before the first race there is nothing to win or lose yet.
    stands: chapter === 0 ? '' : stands(save),
  };
}
