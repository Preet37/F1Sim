import type { Career } from './Career';
import { lapGainS, type LapWorth } from './CarPace';
import {
  AMBITION_IDS, COST_CAP_USD, DEPARTMENT_IDS, commercialIncomePerRound, facilityUpkeepUsd, factoryAnnualCostUsd,
  prizeMoneyFor, type Ambition, type DepartmentId,
} from './MyTeam';
import { performanceOf, type TeamUpgrades } from './World';

/**
 * What the owner is told: where the money is heading, where the car stands, and
 * what the engineers would build next.
 */

export interface Outlook {
  /** What the sponsors still have to pay this season. */
  sponsorsLeftUsd: number;
  /** Prize money for finishing where the team is now. */
  prizeUsd: number;
  position: number;
  /** Cash on the last day of the season if nothing else is bought. */
  yearEndUsd: number;
  /** What next season costs before a single upgrade. */
  nextSeasonUsd: number;
}

export function outlook(career: Career): Outlook {
  const t = career.myTeam!;
  const n = career.calendar.length;
  const left = Math.max(0, n - career.round);
  const sponsorsLeftUsd = commercialIncomePerRound(career.state.narrative.fanRating, n) * left;
  const position = Math.max(1, career.constructorPosition);
  const prizeUsd = prizeMoneyFor(position);
  const factory = factoryAnnualCostUsd(t.departments);
  // Whatever is being built will be open, and has to be heated, next year.
  const opening = (t.works?.length ?? 0) * facilityUpkeepUsd(1);
  const engine = career.engineOffers().find((o) => o.unit.id === t.powerUnitId)?.costUsd ?? 0;
  return {
    sponsorsLeftUsd, prizeUsd, position,
    yearEndUsd: t.cashUsd + sponsorsLeftUsd + prizeUsd,
    nextSeasonUsd: factory.staffUsd + factory.facilityUsd + opening + engine + (career.teammate()?.salaryUsd ?? 0),
  };
}

/** Cars in order of speed over a set of circuits, best first, with the gap to the best. */
export function carLadder(
  career: Career, worth: LapWorth, mine?: { key: keyof TeamUpgrades; gain: number },
): { id: string; name: string; colour: number; gapS: number }[] {
  const rows = career.world.tiers[career.tier].teams.map((t) => {
    const up = t.upgrades;
    const p = mine && up && t.id === career.state.teamId
      ? performanceOf({ ...t, upgrades: { ...up, [mine.key]: up[mine.key] + mine.gain } })
      : performanceOf(t);
    return { id: t.id, name: t.shortName, colour: t.colour, s: lapGainS(p, worth) };
  }).sort((a, b) => b.s - a.s);
  return rows.map(({ s, ...r }) => ({ ...r, gapS: rows[0].s - s }));
}

/** Why it should be this one, for whoever has to say it out loud. */
export type PickReason = 'soon' | 'value' | 'big';

export interface EngineersPick { department: DepartmentId; ambition: Ambition; efficiency: boolean; reason: PickReason }

const REASON: Record<Ambition, PickReason> = { refinement: 'soon', development: 'value', concept: 'big' };

/**
 * What the engineers would do: the most lap time for whatever is scarcer, money
 * or time. Each department does one job at once, so a team with money to spare
 * is short of rounds, and a poor one is short of dollars. With `only`, what one
 * department would ask for.
 */
export function engineersPick(career: Career, only?: DepartmentId): EngineersPick | null {
  const t = career.myTeam;
  if (!t || t.developmentBanRounds > 0) return null;
  const n = career.calendar.length;
  const o = outlook(career);
  const spendable = Math.min(COST_CAP_USD - career.capCommittedUsd(), o.yearEndUsd - o.nextSeasonUsd);
  // What one department may spend in one round without running out.
  const perRound = Math.max(500_000, spendable / Math.max(1, n - career.round) / DEPARTMENT_IDS.length);
  let best: { score: number; pick: EngineersPick } | null = null;
  for (const department of DEPARTMENT_IDS) {
    if ((only && department !== only) || t.projects.some((p) => p.department === department)) continue;
    for (const efficiency of department === 'aero' ? [false, true] : [false]) {
      for (const ambition of AMBITION_IDS) {
        const q = career.quoteProject(department, ambition, efficiency);
        const check = career.canCommit(q.costUsd, { underCap: true });
        // Never advise spending the team into trouble.
        if (!check.ok || check.overCap || q.costUsd > spendable || t.cashUsd - q.costUsd < 12_000_000) continue;
        const racesLeft = Math.max(0, n - career.round - q.rounds);
        // Next season counts for less: the winter takes part of it back.
        const use = racesLeft / n + 0.6;
        const score = q.lapS * (1 - q.qcFailure) * use / Math.max(q.rounds, q.costUsd / perRound);
        if (!best || score > best.score) best = { score, pick: { department, ambition, efficiency, reason: REASON[ambition] } };
      }
    }
  }
  return best?.pick ?? null;
}
