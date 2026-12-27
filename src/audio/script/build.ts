import { phrase, type Phrase, type Speaker } from '../phrases';

/**
 * How a conversation is written down.
 *
 *   'gap.ahead': [
 *     ['E| {who} is {gap} up the road.', 'D| Copy that.'],
 *     ['E firm| Gap to {who}, {gap}.'],
 *   ]
 *
 * One entry for each situation, one list for each way it can go, one string for each turn:
 * who speaks, how, and the words. E the engineer, D the driver, L the lead commentator,
 * C the one beside them. The order of the lists does not matter to the recordings.
 */
export interface Exchange {
  /** `key#n`, for remembering what has been used. */
  id: string;
  key: string;
  turns: readonly Phrase[];
}

export type Scenes = Readonly<Record<string, readonly (readonly string[])[]>>;
export type Book = ReadonlyMap<string, readonly Exchange[]>;

const WHO: Readonly<Record<string, [Speaker, string]>> = {
  E: ['engineer', 'calm'], D: ['driver', 'calm'], L: ['lead', 'talk'], C: ['colour', 'talk'],
};

export function book(scenes: Scenes): Book {
  const out = new Map<string, readonly Exchange[]>();
  for (const [key, ways] of Object.entries(scenes)) {
    out.set(key, ways.map((lines, i): Exchange => {
      const id = `${key}#${i}`;
      return {
        id, key,
        turns: lines.map((line, j) => {
          const m = /^([EDLC])(?: (\w+))?\| (.+)$/.exec(line);
          if (!m) throw new Error(`${id}: cannot read "${line}"`);
          const [voice, usual] = WHO[m[1]];
          return phrase(`${id}.${j}`, key, voice, m[2] ?? usual, m[3]);
        }),
      };
    }));
  }
  return out;
}
