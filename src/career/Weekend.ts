import type { TierId } from '../data/roster';
import { jobsTimeS } from './PracticeJobs';
import {
  DEFAULT_WEEKEND_OPTIONS, practiceSegmentsFor, qualifyingSegmentsFor, raceLapsFor,
  type WeekendOptions,
} from '../race/WeekendFormat';

/**
 * What a championship weekend is made of.
 *
 * `WeekendFormat` knows how long a session has to be. This knows the rules:
 * who is knocked out of qualifying, and that the junior series have their own,
 * simpler weekend.
 */

export interface PlannedSession {
  kind: 'practice' | 'qualifying' | 'race';
  name: string;
  durationS: number;
  laps: number;
  /** The qualifying part. Always 1 where there is only one session. */
  phase?: 1 | 2 | 3;
  /** Cars that go through. Undefined when this part decides the front. */
  advancing?: number;
  /** A shorter race for fewer points. 'paper' when the weekend is too short to drive it. */
  sprint?: 'drive' | 'paper';
}

/** Cars left after Q1 and after Q2. Ten always fight for pole, and the rest go in equal halves. */
export function qualifyingCuts(cars: number): [number, number] {
  const last = Math.min(10, cars);
  return [last + Math.floor((cars - last) / 2), last];
}

/**
 * Knock-out qualifying in Formula 1. One session for everybody in Formula 2 and
 * 3, which is their real format, and in the shortest weekend.
 */
export function qualifyingPlan(
  tier: TierId, cars: number, opts: WeekendOptions, poleS: number,
): PlannedSession[] {
  const parts = qualifyingSegmentsFor(opts, poleS);
  if (tier !== 'F1' || opts.sessionLength === 'brief') {
    return [{ kind: 'qualifying', name: 'Qualifying', durationS: parts[0].durationS, laps: 0, phase: 1 }];
  }
  const cuts = qualifyingCuts(cars);
  return parts.map((q, i) => ({
    kind: 'qualifying', name: q.name, durationS: q.durationS, laps: 0,
    phase: q.phase, advancing: cuts[i],
  }));
}

/** Feature races are shorter than a Grand Prix. A third of one has no compulsory stop. */
const FEATURE_SHARE: Readonly<Record<TierId, number>> = { F1: 1, F2: 0.6, F3: 1 / 3 };

/** The fewest laps a championship race may have. Full points for one lap is not a race. */
const MIN_RACE_LAPS = 5;
const MIN_SPRINT_LAPS = 3;
/** A racing lap, in pole laps. */
const RACE_LAP = 1.07;

export function championshipLaps(tier: TierId, grandPrixLaps: number, opts: WeekendOptions): number {
  const full = Math.floor(grandPrixLaps * FEATURE_SHARE[tier]);
  return Math.max(MIN_RACE_LAPS, raceLapsFor(full, opts));
}

/** A sprint is a third of a Grand Prix, or about two thirds of a junior feature race. */
function sprintLaps(tier: TierId, circuit: { raceLaps: number; referencePoleTimeS: number }, opts: WeekendOptions): number {
  const full = Math.floor(circuit.raceLaps * (tier === 'F1' ? 1 / 3 : FEATURE_SHARE[tier] * 2 / 3));
  const laps = Math.max(MIN_SPRINT_LAPS, raceLapsFor(full, opts));
  if (tier !== 'F1' || opts.sessionLength !== 'brief') return laps;
  // It takes the place of practice, so it takes no longer than practice would.
  const poleS = circuit.referencePoleTimeS;
  return Math.min(laps, Math.floor(jobsTimeS(poleS, 1) / (poleS * RACE_LAP)));
}

/**
 * The sessions, in order. With a sprint, one qualifying sets both grids and the
 * sprint comes first. The shortest weekend stays as short as any other: Formula 1
 * drives the sprint in place of practice, and the junior series, which have one
 * every time, have it worked out for them.
 */
export function weekendPlan(
  tier: TierId, cars: number, opts: WeekendOptions,
  circuit: { raceLaps: number; referencePoleTimeS: number }, sprint = false,
): PlannedSession[] {
  const brief = opts.sessionLength === 'brief';
  const out: PlannedSession[] = practiceSegmentsFor(opts)
    // The junior series get one practice, and so does a Formula 1 sprint weekend.
    .slice(0, tier !== 'F1' ? 1 : !sprint ? 3 : brief ? 0 : 1)
    .map((p, _, all) => ({
      kind: 'practice', name: all.length === 1 ? 'Practice' : p.name, laps: 0,
      // Long enough for what the engineer asks.
      durationS: Math.max(p.durationS, jobsTimeS(circuit.referencePoleTimeS, all.length)),
    }));
  if (opts.runQualifying) out.push(...qualifyingPlan(tier, cars, opts, circuit.referencePoleTimeS));
  if (sprint) {
    out.push({
      kind: 'race', name: 'Sprint', durationS: 0, laps: sprintLaps(tier, circuit, opts),
      sprint: brief && tier !== 'F1' ? 'paper' : 'drive',
    });
  }
  out.push({
    kind: 'race', name: tier === 'F1' ? 'Grand Prix' : 'Feature race', durationS: 0,
    laps: championshipLaps(tier, circuit.raceLaps, opts),
  });
  return out;
}

/** Minutes of driving, if every session is driven. */
export function weekendMinutes(plan: readonly PlannedSession[], poleS: number): number {
  const s = plan.reduce((a, p) => a
    + (p.sprint === 'paper' ? 0 : p.kind === 'race' ? p.laps * poleS * RACE_LAP : p.durationS), 0);
  return Math.round(s / 60);
}

// ===========================================================================
// How long the player wants it to be
// ===========================================================================

export interface WeekendPreset {
  id: 'quick' | 'medium' | 'full';
  name: string;
  set: Pick<WeekendOptions, 'raceDistance' | 'sessionLength' | 'practiceCount' | 'runQualifying'>;
}

export const WEEKEND_PRESETS: readonly WeekendPreset[] = [
  {
    id: 'quick', name: 'Quick',
    set: { raceDistance: 'quarter', sessionLength: 'brief', practiceCount: 1, runQualifying: true },
  },
  {
    id: 'medium', name: 'Medium',
    set: { raceDistance: 'half', sessionLength: 'short', practiceCount: 1, runQualifying: true },
  },
  {
    id: 'full', name: 'Full',
    set: { raceDistance: 'full', sessionLength: 'full', practiceCount: 3, runQualifying: true },
  },
];

/** A weekend people finish. The longer ones are one press away. */
export const CAREER_WEEKEND: WeekendOptions = { ...DEFAULT_WEEKEND_OPTIONS, ...WEEKEND_PRESETS[0].set };

/** Which preset these options are, or null when the player mixed their own. */
export function presetOf(opts: WeekendOptions): WeekendPreset | null {
  return WEEKEND_PRESETS.find((p) =>
    (Object.keys(p.set) as (keyof WeekendPreset['set'])[]).every((k) => p.set[k] === opts[k])) ?? null;
}

/** A length of time the way people say it. */
export function aboutTime(minutes: number): string {
  if (minutes < 50) return 'About ' + Math.max(5, Math.round(minutes / 5) * 5) + ' minutes';
  const half = Math.max(2, Math.round(minutes / 30));
  if (half === 2) return 'About an hour';
  if (half === 3) return 'About an hour and a half';
  const n = ['', '', 'two', 'three', 'four', 'five'][Math.min(5, half >> 1)];
  return 'About ' + n + (half % 2 ? ' and a half' : '') + ' hours';
}

/** "a 13-lap", "an 8-lap". */
const lapsWords = (n: number): string =>
  (n === 8 || n === 11 || n === 18 || (n >= 80 && n < 90) ? 'an ' : 'a ') + n + '-lap';

/** What is driven, in order: "One practice, one qualifying session and a 13-lap race." */
export function weekendContents(plan: readonly PlannedSession[]): string {
  const practice = plan.filter((p) => p.kind === 'practice').length;
  const quali = plan.filter((p) => p.kind === 'qualifying');
  const race = plan.find((p) => p.kind === 'race' && !p.sprint);
  const sprint = plan.find((p) => p.sprint);
  const words = [
    practice === 0 ? 'No practice' : practice === 1 ? 'One practice'
      : (practice === 2 ? 'Two' : 'Three') + ' practices',
    quali.length === 0 ? 'no qualifying'
      : quali.length === 1 ? 'one qualifying session' : 'three-part qualifying',
    ...(!sprint ? [] : [sprint.sprint === 'paper' ? 'a sprint you do not drive' : lapsWords(sprint.laps) + ' sprint']),
    lapsWords(race?.laps ?? 0) + ' race',
  ];
  return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1] + '.';
}

/** The weekend in one line, and how long it takes. */
export const weekendLine = (plan: readonly PlannedSession[], poleS: number): string =>
  weekendContents(plan) + ' ' + aboutTime(weekendMinutes(plan, poleS)) + '.';
