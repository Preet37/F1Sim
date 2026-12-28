/**
 * The last thing the player said to the press, and what became of it.
 *
 * The commentators bring it up twice in a race at the most: once when nothing is going on,
 * and once at the end, if the race has answered it. What was said comes from the career, so
 * they cannot talk about something nobody said. The words are in `script/told.ts`.
 */
export type ToldKind = 'promise' | 'boast' | 'mock' | 'blame';

export interface Told {
  /** Which answer it was, as in `Said.id`. */
  id: string;
  kind: ToldKind;
  /** The driver it was about, by id. */
  about?: string;
  /** Where the player's car belongs, on the morning of this race. */
  expected: number;
  /** Lines used up this season. The career keeps the list, and this one is added to. */
  used: string[];
}

/** How it ended. A place of 0 is a car that did not finish. */
export interface Ending {
  place: number;
  /** The same for the driver it was about, when that driver was in the race. */
  other?: number;
}

/** What can be said about it while nothing is going on, best first. */
export const quietKeys = (t: Told): string[] => ['told.' + t.id, 'told.' + t.kind];

/** Places better than anybody expected before a race is an answer, and places worse. */
const BETTER = 3, WORSE = 5;

/** What can be said at the end, or null when the race neither proved it nor made a joke of it. */
export function flagKey(t: Told, { place, other }: Ending): string | null {
  const good = place > 0 && (place <= 3 || t.expected - place >= BETTER);
  const poor = place === 0 || place - t.expected >= WORSE;
  if (t.kind === 'blame') return good ? 'told.flag.thanks' : poor ? 'told.flag.worse' : null;
  if (place === 0) return 'told.flag.out';
  // About one driver, it is between the two of them. Nobody is beaten by a car that stopped.
  if (t.about !== undefined && other) return place < other ? 'told.flag.ahead' : 'told.flag.behind';
  return place === 1 ? 'told.flag.won' : good ? 'told.flag.good' : poor ? 'told.flag.poor' : null;
}
