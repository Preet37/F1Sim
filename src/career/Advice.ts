import type { Career } from './Career';
import { lapGainS, type LapWorth } from './CarPace';
import {
  commercialIncomePerRound, openDepartments, facilityUpkeepUsd, factoryAnnualCostUsd,
  prizeMoneyFor, type Ambition, type DepartmentId,
} from './MyTeam';
import { performanceOf, type TeamUpgrades } from './World';
import { opensNext, stepState, stepsOf, type TreeStep } from './DevTree';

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
  const prizeUsd = prizeMoneyFor(position, career.rules);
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
export type PickReason = 'soon' | 'value' | 'big' | 'opens';

export interface EngineersPick { department: DepartmentId; ambition: Ambition; efficiency: boolean; step?: TreeStep; reason: PickReason }

const REASON: Record<Ambition, PickReason> = { refinement: 'soon', development: 'value', concept: 'big' };

/**
 * What one per cent fewer breakdowns is worth, in seconds a lap.
 *
 * A car that stops falls to the back, so it costs a team at the front of the field many places
 * and one at the back only a few. A place is about two tenths of a second a lap.
 */
const stopsWorthS = (place: number, teams: number): number => 0.015 + 0.03 * (1 - (place - 1) / Math.max(1, teams - 1));

/**
 * What the engineers would do: the most speed for whatever is scarcer, money or time.
 *
 * Every open step of the tree is weighed, and the small update between them. A step that opens
 * others is worth part of what comes after it. Each department does one job at once, so a team
 * with money to spare is short of rounds, and a poor one is short of dollars. With `only`, what
 * one department would ask for.
 */
export function engineersPick(career: Career, only?: DepartmentId): EngineersPick | null {
  const t = career.myTeam;
  if (!t || t.developmentBanRounds > 0) return null;
  const n = career.calendar.length;
  const o = outlook(career);
  const spendable = Math.min(career.capHeadroomUsd(), o.yearEndUsd - o.nextSeasonUsd);
  const open = openDepartments(t);
  // What one department may spend in one round without running out.
  const perRound = Math.max(500_000, spendable / Math.max(1, n - career.round) / Math.max(1, open.length));
  const perStop = 100 * stopsWorthS(o.position, career.world.tiers.F1.teams.length), stopsNow = career.stopsWith('durability');
  let best: { score: number; own: number; job: Omit<EngineersPick, 'reason'> } | null = null;
  const most = new Map<DepartmentId, number>();
  for (const department of open) {
    if ((only && department !== only) || t.projects.some((p) => p.department === department)) continue;
    const jobs: Omit<EngineersPick, 'reason'>[] = [
      { department, ambition: 'refinement', efficiency: false },
      ...stepsOf(department).filter((s) => stepState(t, s) === 'open')
        .map((s) => ({ department, ambition: s.size, efficiency: !!s.efficiency, step: s })),
    ];
    for (const job of jobs) {
      const q = career.quoteProject(department, job.ambition, job.efficiency, job.step);
      const check = career.canCommit(q.costUsd, { underCap: true });
      // Never advise spending the team into trouble.
      if (!check.ok || check.overCap || !career.hoursFor(q.use) || q.costUsd > spendable || t.cashUsd - q.costUsd < 12_000_000) continue;
      const racesLeft = Math.max(0, n - career.round - q.rounds);
      // Next season counts for less: the winter takes part of it back.
      const use = racesLeft / n + 0.6;
      const own = (q.lapS + (stopsNow - q.stops) * perStop) * (1 - q.qcFailure) * use / Math.max(q.rounds, q.costUsd / perRound);
      const score = own * (1 + 0.15 * (job.step ? opensNext(job.step.id).length : 0));
      most.set(department, Math.max(most.get(department) ?? 0, own));
      if (!best || score > best.score) best = { score, own, job };
    }
  }
  if (!best) return null;
  // Not the best on its own, so it was chosen for what comes after it.
  return { ...best.job, reason: best.own < most.get(best.job.department)! ? 'opens' : REASON[best.job.ambition] };
}
