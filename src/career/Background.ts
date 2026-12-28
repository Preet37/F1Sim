import { clamp, clamp01 } from '../core/MathUtils';
import type { NarrativeState, PlayerProfile } from './CareerState';

/**
 * Where the player came from, how they drive and what they are like.
 *
 * Three short questions at the start of a career. Each answer moves the starting
 * numbers a little and is kept in the save, so the people in the story can refer
 * to it. Every option gives as much as it takes: `probe:career` depends on a
 * rookie being about as good whichever way they arrived.
 */

export type OriginId = 'karting' | 'late' | 'mechanic' | 'simracer';
export type DrivingStyleId = 'allround' | 'smooth' | 'attacking' | 'qualifier' | 'rain';
export type TemperamentId = 'calm' | 'fiery' | 'quiet' | 'crowd';

type Skill = 'skill' | 'racecraft' | 'consistency' | 'tyreManagement' | 'wetSkill' | 'aggression';
type Standing = 'fanRating' | 'reputation' | 'pressure' | 'trust';

export interface Background<T extends string> {
  id: T;
  name: string;
  /** On the card, before it is chosen. */
  text: string;
  /** On the profile, once it is theirs. */
  story: string;
  skills: Partial<Record<Skill, number>>;
  standing: Partial<Record<Standing, number>>;
}

/** What the player answered. Any of them can be missing: a quick start is a start. */
export interface BackgroundChoice {
  origin?: OriginId;
  drivingStyle?: DrivingStyleId;
  temperament?: TemperamentId;
}

export const ORIGINS: readonly Background<OriginId>[] = [
  {
    id: 'karting', name: 'Kart club kid',
    text: 'Every weekend at the local kart track, on a borrowed engine, in whatever the weather was doing.',
    story: 'You grew up at the local kart club, on borrowed engines, racing whoever turned up. '
      + 'Nobody taught you to look after tyres, because nobody there could afford a second set anyway.',
    skills: { racecraft: 0.03, tyreManagement: -0.06 }, standing: {},
  },
  {
    id: 'late', name: 'Late starter',
    text: 'You first sat in a racing car years after everybody else. You were quick straight away.',
    story: 'Most of this grid has raced since they were eight. You started years later, and you were '
      + 'quick straight away. The speed came first. The close racing is still arriving.',
    skills: { skill: 0.015, racecraft: -0.022 }, standing: { fanRating: 2, pressure: 3 },
  },
  {
    id: 'mechanic', name: 'Test-track mechanic',
    text: 'You changed wheels at a test track until somebody let you take the car out on a quiet Tuesday.',
    story: 'You changed wheels and swept floors at a test track until, one quiet Tuesday, somebody '
      + 'let you take the car out. Garages like you. You know what the tyres are going through.',
    skills: { tyreManagement: 0.045, skill: -0.015 }, standing: { trust: 6, fanRating: -3 },
  },
  {
    id: 'simracer', name: 'Simulator racer',
    text: 'Thousands of laps in a bedroom, then a competition with a real test as the prize.',
    story: 'You did thousands of laps in a bedroom before you did one on tarmac. A competition win '
      + 'got you a real test. Your laps are all alike, and some of the paddock still calls it a game.',
    skills: { consistency: 0.04, racecraft: -0.02 }, standing: { fanRating: 4, reputation: -4 },
  },
];

export const DRIVING_STYLES: readonly Background<DrivingStyleId>[] = [
  {
    id: 'allround', name: 'A bit of everything',
    text: 'No obvious weakness, and nothing they write about yet.',
    story: 'You do a bit of everything, and nothing badly.',
    skills: {}, standing: {},
  },
  {
    id: 'smooth', name: 'Smooth',
    text: 'You keep the car calm and the tyres alive, and you pick your fights.',
    story: 'You are smooth. The tyres last, and you pick your fights.',
    skills: { tyreManagement: 0.045, consistency: 0.015, racecraft: -0.03, aggression: -0.05 }, standing: {},
  },
  {
    id: 'attacking', name: 'Attacking',
    text: 'If there is a gap you are in it. Sometimes there was not a gap.',
    story: 'You attack. If there is a gap you are already in it.',
    skills: { racecraft: 0.04, aggression: 0.08, tyreManagement: -0.03, consistency: -0.025 }, standing: {},
  },
  {
    id: 'qualifier', name: 'One fast lap',
    text: 'Nobody finds more in a single lap. A whole race is a different job.',
    story: 'You are at your best over a single lap. A whole race is still harder work.',
    skills: { skill: 0.018, consistency: -0.03, tyreManagement: -0.025 }, standing: {},
  },
  {
    id: 'rain', name: 'Rain driver',
    text: 'When it rains, everybody else slows down.',
    story: 'You like it when it rains. Everybody else slows down.',
    skills: { wetSkill: 0.09, skill: -0.01 }, standing: {},
  },
];

export const TEMPERAMENTS: readonly Background<TemperamentId>[] = [
  {
    id: 'calm', name: 'Cool head',
    text: 'Nothing gets to you. It can look as if you do not care.',
    story: 'You keep a cool head. Now and then somebody takes it for not caring.',
    skills: {}, standing: { pressure: -6, fanRating: -2 },
  },
  {
    id: 'fiery', name: 'Heart on your sleeve',
    text: 'Everybody knows how your day went. The crowd loves it. Your engineer has a volume knob.',
    story: 'Everybody always knows how your day went. The crowd loves it, and your engineer keeps one '
      + 'hand on the volume.',
    skills: {}, standing: { fanRating: 4, pressure: 5 },
  },
  {
    id: 'quiet', name: 'Quiet worker',
    text: 'Last to leave the garage, first to leave the party.',
    story: 'You are the last to leave the garage and the first to leave the party. The team has noticed. '
      + 'The cameras have not.',
    skills: {}, standing: { trust: 6, fanRating: -3 },
  },
  {
    id: 'crowd', name: 'Crowd favourite',
    text: 'You will sign anything and talk to anybody, even when there is a meeting to be in.',
    story: 'You sign everything and talk to everybody, which is why you are late for meetings.',
    skills: {}, standing: { fanRating: 5, trust: -5 },
  },
];

export const originOf = (id: string | undefined): Background<OriginId> | null =>
  ORIGINS.find((o) => o.id === id) ?? null;
export const styleChoiceOf = (id: string | undefined): Background<DrivingStyleId> | null =>
  DRIVING_STYLES.find((o) => o.id === id) ?? null;
export const temperamentOf = (id: string | undefined): Background<TemperamentId> | null =>
  TEMPERAMENTS.find((o) => o.id === id) ?? null;

const SKILL_NAME: Record<Skill, string> = {
  skill: 'Pace', racecraft: 'Racecraft', consistency: 'Consistency',
  tyreManagement: 'Tyre care', wetSkill: 'Wet pace', aggression: 'Attack',
};
const STANDING_NAME: Record<Standing, string> = {
  fanRating: 'Fans', reputation: 'Reputation', pressure: 'Pressure', trust: 'Team trust',
};

/** What an answer does, for the card: the biggest changes, and which way they go. */
export function backgroundNotes(b: Background<string>): { label: string; up: boolean; good: boolean }[] {
  const out: { label: string; up: boolean; good: boolean }[] = [];
  for (const [k, v] of Object.entries(b.skills) as [Skill, number][]) {
    if (Math.abs(v) >= 0.01) out.push({ label: SKILL_NAME[k], up: v > 0, good: v > 0 });
  }
  for (const [k, v] of Object.entries(b.standing) as [Standing, number][]) {
    out.push({ label: STANDING_NAME[k], up: v > 0, good: k === 'pressure' ? v < 0 : v > 0 });
  }
  return out;
}

/** Applies the answers to somebody who has not raced yet, and remembers them. */
export function applyBackground(
  player: PlayerProfile, narrative: NarrativeState, choice: BackgroundChoice | undefined,
): void {
  if (!choice) return;
  for (const b of [originOf(choice.origin), styleChoiceOf(choice.drivingStyle), temperamentOf(choice.temperament)]) {
    if (!b) continue;
    for (const [k, v] of Object.entries(b.skills) as [Skill, number][]) player[k] = clamp01(player[k] + v);
    for (const [k, v] of Object.entries(b.standing) as [Standing, number][]) {
      narrative[k] = clamp((narrative[k] ?? 50) + v, 0, 100);
    }
  }
  if (originOf(choice.origin)) narrative.origin = choice.origin;
  if (styleChoiceOf(choice.drivingStyle)) narrative.drivingStyle = choice.drivingStyle;
  if (temperamentOf(choice.temperament)) narrative.temperament = choice.temperament;
}
