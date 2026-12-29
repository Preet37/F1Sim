import type { StorySave } from './contracts';
import { CHAPTERS, SEASON_TWO } from './index';
import { allowed } from './only';
import { needOf, secondSeason } from './season';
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
  { when: 'Four months later', lines: [
    [{ only: { has: 'saved' }, text: 'Kestrel finished eighth, and the team was safe. It was safe for nine weeks. Then Dominic Vale bought it.' },
      { text: 'Kestrel closed. Dominic Vale has bought the name, and opened it again under the same roof.' }],
    [{ only: { has: 'left' }, text: 'Albion gave your seat to somebody with a richer father. You are a Kestrel again, and the car is quick. Ruth is not there.' },
      { text: 'You still have your seat, and for the first time you have a quick car. Ruth is not there.' }] ] },
  { when: 'Three months later', lines: [
    'Rory is your team mate now. You have the same car, and nearly the same points.',
    'Kestrel have been fast everywhere, and have not won anywhere. Dominic Vale does not seem to mind.' ] },
  { when: 'Eight weeks later', lines: [
    'Ivan is well again, and he drives for Albion. It is the best car that he has ever had.',
    'There have been odd orders at Kestrel this summer. You have begun to remember them.' ] },
  { when: 'One week later', lines: [
    'Rory has noticed the orders. Ivan has counted the seconds of a stop.',
    'Owen has said nothing at all, and that is not like Owen.' ] },
  { when: 'The same night', lines: [
    'Owen was told to lie to you on the radio, and he would not do it. He has been sacked.',
    'Then the telephone rang. Walt is in hospital.' ] },
  { when: 'Three weeks later', lines: [
    'Page forty-one, letter s: if a Kestrel wins a race this season, Ruth can buy the team back for one pound.',
    'Dominic Vale has to stop that from happening. He has sent away your engineer, and now he has taken your radio.' ] },
  { when: 'Five weeks later', lines: [
    'Rory\'s neck got better on the day that Owen came back.',
    'Walt is home, and he is not allowed near a ladder. There are two chances left.' ] },
  { when: 'One week later', lines: [
    'They took Jeddah away for one kilo. Dominic Vale has not lost anything that was written down.',
    'This is the last race. Four men will check the weight. One of them is Walt.' ] },
];

/** What is on the card in front of the player. */
export interface BridgeCard { chapter: string; title: string; when: string; lines: string[]; stands: string }

const points = (n: number): string => n + (n === 1 ? ' point' : ' points');

/** Where the team stands against the one it has to beat, for somebody who knows what that means. */
export function stands(save: StorySave): string {
  const { gap, chapter } = save, left = SEASON_TWO - chapter;
  if (secondSeason(chapter + 1)) {
    // Nobody knows about page forty-one until Ruth has said what is on it.
    const more = CHAPTERS.length - chapter;
    return chapter <= SEASON_TWO + 4 ? '' : more > 1 ? `A Kestrel has to win one race. There are ${more} left.` : 'A Kestrel has to win this race.';
  }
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
