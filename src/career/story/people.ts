import type { SpeakerId } from './types';

/**
 * The made-up people of a career.
 *
 * The first four stay with the player from Formula 3 to the end. The rest are
 * in some careers and not in others.
 */
export const STORY_CAST = {
  engineer: { name: 'Owen Calder', role: 'Your race engineer', portrait: 'engineer' },
  mentor: { name: 'Walt Hargreaves', role: 'Ran your first karting team', portrait: 'mentor' },
  manager: { name: 'Dominic Vale', role: 'Your manager', portrait: 'manager' },
  journalist: { name: 'Hanne Lund', role: 'Paddock reporter', portrait: 'journalist' },
  standin: { name: 'Joss Pell', role: 'Standing in as your engineer', portrait: 'm8' },
  mechanic: { name: 'Nuno Sá', role: 'Number one mechanic', portrait: 'm1' },
  designer: { name: 'Teo Lindqvist', role: 'Your chief designer', portrait: 'f1' },
  backer: { name: 'Marguerite Osei', role: 'Owner of Osei Cold Stores', portrait: 'f9' },
  producer: { name: 'Priya Raman', role: 'Makes films about people who do not win', portrait: 'producer' },
  sparring: { name: 'Mara Venn', role: 'Simulator driver and club racer', portrait: 'sparring' },
  tabloid: { name: 'Gordon Pike', role: 'Writes for Full Course', portrait: 'tabloid' },
  clerk: { name: 'Neil Purdy', role: 'Answers your post', portrait: 'clerk' },
  nurse: { name: 'Carol Denny', role: 'A nurse who wrote to you', portrait: 'nurse' },
  chauffeur: { name: 'Jet Kuiper', role: 'Drives you from the hotel to the track', portrait: 'chauffeur' },
  simulator: { name: 'Nell Duffy', role: 'Simulator driver', portrait: 'simulator' },
} as const satisfies Partial<Record<SpeakerId, { name: string; role: string; portrait: string }>>;

export type StoryPerson = keyof typeof STORY_CAST;

/** The four who are there the whole way. */
export const CIRCLE = ['engineer', 'mentor', 'manager', 'journalist'] as const;

export function isStoryPerson(id: string): id is StoryPerson {
  return id in STORY_CAST;
}

/** Flags that mean somebody is not here to be talked to. */
export const AWAY: Partial<Record<StoryPerson, string>> = {
  engineer: 'ines-away', manager: 'dom-away', designer: 'teo-gone', backer: 'osei-gone', chauffeur: 'jet-gone',
};
