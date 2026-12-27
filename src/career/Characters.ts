import type { Career } from './Career';

/**
 * The people in a career, as the player knows them.
 *
 * One list for every screen: the conversation, the profile page and the hub all
 * read a person from here, so nobody has two different jobs or two different
 * faces. The roster's drivers are described only by what the simulation knows
 * about them; everybody else is made up, and written.
 */
export interface CharacterView {
  /** 'engineer', 'principal:<teamId>', or a driver's id. */
  id: string;
  kind: 'circle' | 'team' | 'paddock' | 'rival';
  name: string;
  role: string;
  teamId?: string;
  /** The picture. Drivers have none: they are shown in their helmet. */
  portrait: string | null;
  age?: number;
  from?: string;
  /** Who they are in one line. */
  line: string;
  /** Two or three short paragraphs. More of it opens as they get to know you. */
  bio: string[];
  /** Three words other people would use. */
  traits: string[];
  /** 0..100, or null where there is nothing between you. */
  relationship: number | null;
  /** How things stand between you now, in a sentence. */
  mood: string;
  /** What you have been through together, newest first. */
  moments: { year: number; round: number; text: string }[];
}

export function characters(_career: Career): CharacterView[] {
  return [];
}

export function characterOf(career: Career, id: string): CharacterView | null {
  return characters(career).find((c) => c.id === id) ?? null;
}
