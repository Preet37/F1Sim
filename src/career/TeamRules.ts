import type { MyTeamState } from './CareerState';

/**
 * The money and the rules a team was founded with.
 *
 * Chosen once, before the first race, and kept in the save. `REAL_SEASON` holds the numbers
 * every team had before there was a choice, and `BEFORE_RULES` is what an older career reads, so it
 * plays on exactly as it was.
 * What is about the whole championship, the limit and the prize money, holds for every team.
 */
export type Speed = 'slow' | 'normal' | 'fast';
export type PrizeShare = 'equal' | 'normal' | 'winners';
export type Rivals = 'still' | 'normal' | 'fast';
export type Inspectors = 'relaxed' | 'normal' | 'strict';
export type PresetId = 'real' | 'rich' | 'shoestring' | 'own';

export interface TeamRules {
  preset: PresetId;
  /** What is in the bank on the first day, before the first bills. */
  budgetUsd: number;
  /** The season's spending limit, or null when there is none. */
  capUsd: number | null;
  speed: Speed;
  prize: PrizeShare;
  inspectors: Inspectors;
  /** Whether the other teams bring new parts during a season, as well as over the winter. */
  rivals: Rivals;
}

export const REAL_SEASON: Readonly<TeamRules> = {
  preset: 'real', budgetUsd: 150_000_000, capUsd: 135_000_000, speed: 'normal', prize: 'normal', inspectors: 'normal',
  rivals: 'normal',
};

/** What a career was founded with before there was a choice: the others only moved in the winter. */
export const BEFORE_RULES: Readonly<TeamRules> = { ...REAL_SEASON, rivals: 'still' };

export const PRESETS: Readonly<Record<Exclude<PresetId, 'own'>, { name: string; note: string; rules: Readonly<TeamRules> }>> = {
  real: { name: 'Real season', note: 'A normal new team, under the normal rules.', rules: REAL_SEASON },
  rich: {
    name: 'Rich owner', note: 'A lot of money, no spending limit, and parts that come quickly.',
    rules: { preset: 'rich', budgetUsd: 400_000_000, capUsd: null, speed: 'fast', prize: 'normal', inspectors: 'relaxed', rivals: 'fast' },
  },
  shoestring: {
    name: 'Shoestring', note: 'Very little money. Every part has to work.',
    rules: { preset: 'shoestring', budgetUsd: 95_000_000, capUsd: 110_000_000, speed: 'normal', prize: 'winners', inspectors: 'strict', rivals: 'normal' },
  },
};

/** Named steps on the way from a garage to a palace, and what the slider goes between. */
export const BUDGETS: readonly { name: string; usd: number }[] = [
  { name: 'Tight', usd: 95_000_000 }, { name: 'Normal', usd: 150_000_000 },
  { name: 'Comfortable', usd: 250_000_000 }, { name: 'Billionaire', usd: 400_000_000 },
];
export const BUDGET_MIN_USD = 90_000_000;
export const BUDGET_MAX_USD = 500_000_000;
export const BUDGET_STEP_USD = 5_000_000;

export const CAP_MIN_USD = 90_000_000;
export const CAP_MAX_USD = 300_000_000;

/** How long a job takes, against the normal time. */
const TIME: Record<Speed, number> = { slow: 1.5, normal: 1, fast: 0.6 };
/** How often a part fails the check, and how hard a broken limit is punished. */
const CHECK: Record<Inspectors, { fails: number; penalty: number }> = {
  relaxed: { fails: 0.5, penalty: 0.5 }, normal: { fails: 1, penalty: 1 }, strict: { fails: 1.6, penalty: 1.6 },
};
/** How far each place is from the average share: 0 is the same for everybody. */
const SPREAD: Record<PrizeShare, number> = { equal: 0, normal: 1, winners: 1.35 };

export const rulesOf = (t: Pick<MyTeamState, 'rules'> | null | undefined): Readonly<TeamRules> => t?.rules ?? BEFORE_RULES;

/** The spending limit as a number that can be compared. Without one there is always room. */
export const capOf = (r: Readonly<TeamRules>): number => r.capUsd ?? Infinity;

/** How much the other teams find in a season, against the normal amount. */
const RIVALS: Record<Rivals, number> = { still: 0, normal: 1, fast: 1.8 };
export const rivalFactor = (r: Readonly<TeamRules>): number => RIVALS[r.rivals];

export const timeFactor = (r: Readonly<TeamRules>): number => TIME[r.speed];
export const failFactor = (r: Readonly<TeamRules>): number => CHECK[r.inspectors].fails;
export const penaltyFactor = (r: Readonly<TeamRules>): number => CHECK[r.inspectors].penalty;

/** One place's share of the same pot, shared out another way. */
export function sharePrize(normalUsd: number, averageUsd: number, r: Readonly<TeamRules>): number {
  const k = SPREAD[r.prize];
  return k === 1 ? normalUsd : Math.round((averageUsd + (normalUsd - averageUsd) * k) / 100_000) * 100_000;
}

const clampTo = (v: unknown, lo: number, hi: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or;

/** Whatever was in a file, as rules a team can race under. */
export function readRules(v: unknown): TeamRules {
  if (typeof v !== 'object' || v === null) return { ...BEFORE_RULES };
  const r = v as Partial<TeamRules>;
  const one = <T extends string>(x: unknown, of: Readonly<Record<T, unknown>>, or: T): T =>
    (typeof x === 'string' && Object.hasOwn(of, x) ? x as T : or);
  return {
    preset: one(r.preset, { ...PRESETS, own: 1 }, 'own'),
    budgetUsd: clampTo(r.budgetUsd, 0, 2e9, REAL_SEASON.budgetUsd),
    capUsd: r.capUsd === null ? null : clampTo(r.capUsd, CAP_MIN_USD, 1e9, REAL_SEASON.capUsd!),
    speed: one(r.speed, TIME, 'normal'), prize: one(r.prize, SPREAD, 'normal'), inspectors: one(r.inspectors, CHECK, 'normal'),
    rivals: one(r.rivals, RIVALS, 'still'),
  };
}
