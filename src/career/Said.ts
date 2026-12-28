import type { CareerState } from './CareerState';

/**
 * What the player has said in front of a microphone.
 *
 * The last twelve things are kept word for word, with the question and the race
 * they belong to, so that a paper, a colleague or a reporter who brings one up
 * weeks later can only bring up something that was really said.
 */

export type Tone = 'warm' | 'cool' | 'sharp' | 'hot';

/**
 * What sort of thing it was. This is what other people react to.
 *
 *   blame    put it on the team, or on the car
 *   crew     gave the credit to the people who build it
 *   own      took the blame
 *   mock     had a go at somebody else on the track
 *   kind     was generous about somebody else on the track
 *   promise  said what is going to happen
 *   boast    made it sound easy
 *   joke     made the room laugh
 *   plain    none of these
 */
export type SaidKind = 'blame' | 'crew' | 'own' | 'mock' | 'kind' | 'promise' | 'boast' | 'joke' | 'plain';

export interface Said {
  year: number;
  tier: string;
  /** 1 for the first race of the season. */
  round: number;
  circuit: string;
  /** Which answer it was: the question's id, and which of its answers. */
  id: string;
  question: string;
  text: string;
  tone: Tone;
  kind: SaidKind;
  /** The result that day. 0 when the player was not classified. */
  pos: number;
  /** A driver it names or was asked about. */
  about?: string;
}

/** Races in a row that the player has left without a word, and the last one counted. */
export interface Quiet { races: number; at: string }

/** One line the player said to the pit wall in a race they drove. */
export interface OnRadio { year: number; tier: string; round: number; circuit: string; text: string }

export const SAID_KEPT = 12;

const of = (kind: SaidKind, ...ids: string[]): [string, SaidKind][] => ids.map((id) => [id, kind]);

/** Every answer in `PressRoom.ts` and `PressBack.ts` that is more than plain. */
export const KIND_OF: ReadonlyMap<string, SaidKind> = new Map([
  ...of('blame', 'pts-under-1', 'pts-wet-2', 'out-plain-2', 'mate-ahead-2', 'midfield-2', 'halfway-2', 'trust-2', 'seat-2', 'fastest-2'),
  ...of('crew', 'won-led-0', 'won-charge-0', 'won-again-1', 'pts-solid-1', 'pts-over-1', 'pts-none-1', 'out-plain-0', 'out-again-0', 'dsq-1', 'midfield-0', 'halfway-0',
    'chase-1', 'form-good-0', 'next-0', 'owner-money-0', 'story-shares-0', 'story-whole-0', 'pod-upset-1', 'back-blame-0', 'back-crew-0', 'back-dayoff-1'),
  ...of('own', 'pts-under-0', 'mate-ahead-0', 'trust-0', 'back-easy-0', 'back-mock-0', 'back-same-0', 'back-mate-0', 'back-machine-0'),
  ...of('mock', 'pod-third-2', 'won-charge-2', 'pts-over-2', 'riv-ahead-2', 'riv-behind-2', 'riv-behind-mirror-2', 'riv-title-2', 'last-few-2'),
  ...of('kind', 'pod-close-0', 'fastest-1', 'pole-lost-0', 'mate-behind-0', 'riv-ahead-0', 'riv-ahead-look-0', 'riv-behind-0', 'riv-behind-mirror-0', 'riv-behind-next-0', 'riv-quote-0', 'back-kind-0'),
  ...of('promise', 'riv-ahead-count-2', 'riv-behind-next-2', 'goal-year-2', 'back-easy-2', 'back-first-2', 'back-mock-2', 'back-quiet-2'),
  ...of('boast', 'won-led-2', 'won-upset-2', 'won-again-2', 'form-good-2', 'mate-behind-2', 'pod-close-2', 'step-f2-2', 'chase-2', 'back-again-2', 'back-yes-2', 'back-mate-2', 'back-flat-2'),
  ...of('joke', 'won-upset-0', 'won-wet-0', 'pod-third-0', 'pod-upset-0', 'pts-first-0', 'pts-none-2', 'pts-solid-2', 'pts-wet-0', 'lead-0', 'last-few-0', 'story-club-2', 'story-back-2',
    'story-ada-2', 'fans-0', 'track-2', 'dsq-2', 'out-again-2', 'heat-2', 'owner-why-0', 'owner-why-2', 'advice-2', 'riv-ahead-count-0', 'riv-quote-2',
    'back-tired-0', 'back-dayoff-0', 'back-flat-0', 'back-head-0', 'back-next-0', 'back-last-0', 'back-sunday-0',
    'back-first-0', 'back-again-0', 'back-own-0', 'back-tired-2', 'back-dayoff-2', 'back-last-2', 'back-sunday-2', 'back-quiet-0'),
]);

export const kindOf = (id: string): SaidKind => KIND_OF.get(id) ?? 'plain';

const stamp = (s: CareerState, round: number): string => s.season.year + '-' + s.tier + '-' + round;

/** Remembers an answer. The room is open once, so the same question is never answered twice. */
export function remember(s: CareerState, said: Said): void {
  const n = s.narrative;
  const all = n.said ?? (n.said = []);
  all.push(said);
  if (all.length > SAID_KEPT) all.splice(0, all.length - SAID_KEPT);
  n.quiet = { races: 0, at: stamp(s, said.round) };
}

/** The player went home after a race. Counts it when nobody got a word out of them. */
export function wentHome(s: CareerState): void {
  const n = s.narrative;
  const round = s.season.tiers[s.tier].results.length;
  const at = stamp(s, round);
  if (round === 0 || n.quiet?.at === at) return;
  n.quiet = { races: (n.quiet?.races ?? 0) + 1, at };
}

/** Lines used up this season, by id. A new season starts with none. */
export function airedThisSeason(s: CareerState): string[] {
  const n = s.narrative;
  if (n.aired?.year !== s.season.year) n.aired = { year: s.season.year, ids: [] };
  return n.aired!.ids;
}

/** What was said in the season being raced, oldest first. */
export function saidThisSeason(s: CareerState): Said[] {
  return (s.narrative.said ?? []).filter((q) => q.year === s.season.year && q.tier === s.tier);
}

/** What was said after the last race. */
export function saidLast(s: CareerState): Said[] {
  const round = s.season.tiers[s.tier].results.length;
  return saidThisSeason(s).filter((q) => q.round === round);
}

const LOUD: Record<Tone, number> = { hot: 4, sharp: 3, warm: 2, cool: 1 };

/** The one everybody will repeat. */
export function loudest(all: readonly Said[]): Said | undefined {
  return all.reduce<Said | undefined>((a, b) => (!a || LOUD[b.tone] > LOUD[a.tone] || (LOUD[b.tone] === LOUD[a.tone] && b.kind !== 'plain' && a.kind === 'plain') ? b : a), undefined);
}

/** A save can be edited, or be from tomorrow. Anything that is not a whole one is dropped. */
export function isSaid(q: unknown): q is Said {
  if (typeof q !== 'object' || q === null) return false;
  const r = q as Record<string, unknown>;
  return ['year', 'round', 'pos'].every((k) => Number.isFinite(r[k])) && ['tier', 'circuit', 'id', 'question', 'text'].every((k) => typeof r[k] === 'string' && r[k] !== '')
    && typeof r.tone === 'string' && r.tone in LOUD && typeof r.kind === 'string' && (r.about === undefined || typeof r.about === 'string');
}
