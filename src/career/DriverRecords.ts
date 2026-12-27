import { TIER_ORDER, type TierId } from '../data/roster';
import type { CareerState } from './CareerState';
import type { CareerRecord } from './DriverRatings';
import { sortedStandings, type RoundResult, type SeasonState } from './Season';
import { TIER_CAR } from './World';

/**
 * What everybody has done: seasons, form, head-to-heads and the player's firsts.
 *
 * A season's table used to be thrown away in the winter, so nobody but the player
 * had a past. It is now kept in one short row per driver, which is about three
 * kilobytes a season for all three championships.
 */

/** [driver, team, points, wins, podiums, poles, best finish (0 for none)]. */
export type SeasonRow = [string, string, number, number, number, number, number];

/** One finished season. Rows are in championship order. */
export interface SeasonTables { year: number; tiers: Partial<Record<TierId, SeasonRow[]>> }

export type MilestoneId = 'start' | 'points' | 'podium' | 'pole' | 'win' | 'f1' | 'promotion' | 'title';

/** The first time something happened, with where and when. */
export interface Milestone {
  id: MilestoneId;
  year: number;
  tier: TierId;
  /** Race number in that season, from 1. 0 for something that belongs to a whole season. */
  round: number;
  circuitId?: string;
}

/** Titles and promotions can happen again; everything else is a first. */
const REPEATS = new Set<MilestoneId>(['promotion', 'title']);

function tablesOf(season: SeasonState): SeasonTables {
  const tiers: SeasonTables['tiers'] = {};
  for (const tier of TIER_ORDER) {
    tiers[tier] = sortedStandings(season.tiers[tier]).map((e) => [
      e.driverId, e.teamId, e.points, e.wins, e.podiums, e.poles, e.bestFinish >= 99 ? 0 : e.bestFinish,
    ]);
  }
  return { year: season.year, tiers };
}

function out(r: RoundResult, id: string): boolean {
  return r.retired.includes(id) || (r.disqualified ?? []).includes(id);
}

/** Finished positions against the player over some races. A retirement counts for nobody. */
function duel(results: readonly RoundResult[], me: string, them: string): [number, number] {
  let a = 0; let b = 0;
  for (const r of results) {
    const i = r.order.indexOf(me); const j = r.order.indexOf(them);
    if (i < 0 || j < 0 || out(r, me) || out(r, them)) continue;
    if (i < j) a++; else b++;
  }
  return [a, b];
}

/** Files the season away. Called once, before the winter changes who is where. */
export function archiveSeason(state: CareerState): void {
  const tables = (state.tables ??= []);
  if (tables.some((t) => t.year === state.season.year)) return;
  tables.push(tablesOf(state.season));
  const all = (state.headToHead ??= {});
  const ts = state.season.tiers[state.tier];
  for (const e of ts.standings) {
    if (e.driverId === state.playerDriverId) continue;
    const [a, b] = duel(ts.results, state.playerDriverId, e.driverId);
    if (a + b === 0) continue;
    const was = all[e.driverId] ?? [0, 0];
    all[e.driverId] = [was[0] + a, was[1] + b];
  }
}

// ===========================================================================
// Any driver
// ===========================================================================

export interface FormRace {
  round: number;
  circuitId: string;
  /** Finishing position, or 0 for a race that did not count. */
  position: number;
  result: 'finished' | 'retired' | 'excluded';
  field: number;
}

export interface SeasonLine {
  year: number;
  tier: TierId;
  teamId: string;
  position: number;
  points: number;
  wins: number;
  podiums: number;
  poles: number;
  best: number;
  /** Still being raced. */
  current: boolean;
}

/** This season, race by race. */
export function formOf(state: CareerState, id: string): FormRace[] {
  const tier = tierRacedBy(state, id);
  if (!tier) return [];
  return state.season.tiers[tier].results.flatMap((r): FormRace[] => {
    const at = r.order.indexOf(id);
    if (at < 0) return [];
    const result = r.retired.includes(id) ? 'retired' : (r.disqualified ?? []).includes(id) ? 'excluded' : 'finished';
    return [{ round: r.round + 1, circuitId: r.circuitId, position: result === 'finished' ? at + 1 : 0, result, field: r.order.length }];
  });
}

/** The championship a driver is in the table of this season, if any. */
export function tierRacedBy(state: CareerState, id: string): TierId | null {
  return TIER_ORDER.find((t) => state.season.tiers[t].standings.some((e) => e.driverId === id)) ?? null;
}

/** Every season on file, oldest first, with this one last. */
export function seasonsOf(state: CareerState, id: string): SeasonLine[] {
  const lines: SeasonLine[] = [];
  const read = (t: SeasonTables, current: boolean): void => {
    for (const tier of TIER_ORDER) {
      const rows = t.tiers[tier] ?? [];
      const i = rows.findIndex((r) => r[0] === id);
      if (i < 0) continue;
      const [, teamId, points, wins, podiums, poles, best] = rows[i];
      lines.push({ year: t.year, tier, teamId, position: i + 1, points, wins, podiums, poles, best, current });
    }
  };
  for (const t of state.tables ?? []) read(t, false);
  // A career from before the tables were kept still knows how the player's own seasons ended.
  if (id === state.playerDriverId) {
    for (const h of state.history) {
      if (!h.playerTier || lines.some((l) => l.year === h.year)) continue;
      lines.push({
        year: h.year, tier: h.playerTier, teamId: h.playerTeamId, position: h.playerPosition,
        points: h.playerPoints, wins: 0, podiums: 0, poles: 0, best: 0, current: false,
      });
    }
    lines.sort((a, b) => a.year - b.year);
  }
  if (!lines.some((l) => l.year === state.season.year)) read(tablesOf(state.season), true);
  return lines;
}

export interface CareerTotals {
  seasons: number; points: number; wins: number; podiums: number; poles: number; titles: number; best: number;
}

/** Everything on file added up, titles from the honours list. */
export function totalsOf(state: CareerState, id: string): CareerTotals {
  const t: CareerTotals = { seasons: 0, points: 0, wins: 0, podiums: 0, poles: 0, titles: 0, best: 0 };
  for (const l of seasonsOf(state, id)) {
    t.seasons++;
    t.points += l.points; t.wins += l.wins; t.podiums += l.podiums; t.poles += l.poles;
    if (l.best > 0 && (t.best === 0 || l.best < t.best)) t.best = l.best;
  }
  t.titles = titlesOf(state, id).length;
  return t;
}

/** Championships won, by anybody. */
export function titlesOf(state: CareerState, id: string): { year: number; tier: TierId }[] {
  return state.history.flatMap((h) =>
    (Object.entries(h.championByTier) as [TierId, string][])
      .filter(([, champion]) => champion === id)
      .map(([tier]) => ({ year: h.year, tier })));
}

export interface HeadToHead { you: number; them: number; seasonYou: number; seasonThem: number }

/** Races both finished, by who was ahead. */
export function headToHead(state: CareerState, id: string): HeadToHead {
  const [a, b] = duel(state.season.tiers[state.tier].results, state.playerDriverId, id);
  // Once a season is filed it is in the saved total already.
  const filed = (state.tables ?? []).some((t) => t.year === state.season.year);
  const was = state.headToHead?.[id] ?? [0, 0];
  return { you: was[0] + (filed ? 0 : a), them: was[1] + (filed ? 0 : b), seasonYou: a, seasonThem: b };
}

// ===========================================================================
// The player's firsts
// ===========================================================================

function add(list: Milestone[], m: Milestone): void {
  if (list.some((x) => x.id === m.id && (!REPEATS.has(m.id) || (x.year === m.year && x.tier === m.tier)))) return;
  list.push(m);
}

/**
 * Writes down anything that has just happened for the first time.
 *
 * `before` is the lifetime record without this race in it. A career that began
 * before milestones were kept has wins with no date on them, and its ninth win
 * must not be written down as its first.
 */
export function noteRound(list: Milestone[], state: CareerState, r: RoundResult, before?: CareerRecord): void {
  const me = state.playerDriverId;
  const at = r.order.indexOf(me);
  if (at < 0) return;
  const here = { year: state.season.year, tier: state.tier, round: r.round + 1, circuitId: r.circuitId };
  if (!before?.starts) add(list, { id: 'start', ...here });
  if (state.tier === 'F1' && !state.history.some((h) => h.playerTier === 'F1')) add(list, { id: 'f1', ...here });
  if (r.poleDriverId === me && !before?.poles) add(list, { id: 'pole', ...here });
  if (!out(r, me)) {
    if (at < 10 && !before?.top10) add(list, { id: 'points', ...here });
    if (at < 3 && !before?.podiums) add(list, { id: 'podium', ...here });
    if (at === 0 && !before?.wins) add(list, { id: 'win', ...here });
  }
  if (clinched(state, r)) add(list, { id: 'title', ...here });
}

/** True once nobody can catch the player, which is where a title is remembered as being won. */
function clinched(state: CareerState, r: RoundResult): boolean {
  const ts = state.season.tiers[state.tier];
  if (ts.results[ts.results.length - 1] !== r) return false;
  const [first, second] = sortedStandings(ts);
  if (first?.driverId !== state.playerDriverId) return false;
  const car = TIER_CAR[state.tier];
  const left = state.world.tiers[state.tier].calendar.length - ts.round;
  return left <= 0 || first.points - (second?.points ?? 0) > left * (car.points[0] + (car.fastestLapPoint ? 1 : 0));
}

export function noteSeason(
  list: Milestone[], o: { year: number; tier: TierId; champion: boolean; promotedTo?: TierId; circuitId?: string },
): void {
  if (o.champion) add(list, { id: 'title', year: o.year, tier: o.tier, round: 0, circuitId: o.circuitId });
  if (o.promotedTo) add(list, { id: 'promotion', year: o.year, tier: o.promotedTo, round: 0 });
}

/**
 * The player's milestones, oldest first.
 *
 * A career that began before they were written down gets what can still be known:
 * its titles and promotions, and its firsts if this is its first season.
 */
export function milestonesOf(state: CareerState): Milestone[] {
  const list = (state.ratings?.milestones ?? []).slice();
  if (!list.some((m) => m.id === 'start') && state.history.length === 0) {
    for (const r of state.season.tiers[state.tier].results) noteRound(list, state, r);
  }
  state.history.forEach((h, i) => {
    if (!h.playerTier) return;
    noteSeason(list, {
      year: h.year, tier: h.playerTier,
      champion: h.championByTier[h.playerTier] === state.playerDriverId,
      promotedTo: h.promoted ? state.history[i + 1]?.playerTier ?? state.tier : undefined,
    });
  });
  return list.sort((a, b) => a.year - b.year || (a.round || 99) - (b.round || 99));
}

export interface BestResult { year: number; tier: TierId; round: number; circuitId: string; position: number }

/** The player's best finishes, best first, the higher championship before the lower. */
export function bestResults(state: CareerState, limit = 5): BestResult[] {
  // The table they raced in, not `state.tier`: in the winter that is already next year's.
  const tier = tierRacedBy(state, state.playerDriverId) ?? state.tier;
  const now = formOf(state, state.playerDriverId)
    .filter((f) => f.position > 0)
    .map((f) => ({ year: state.season.year, tier, round: f.round, circuitId: f.circuitId, position: f.position }));
  const seen = [...(state.ratings?.bestResults ?? []), ...now];
  const key = (r: BestResult): string => r.year + '-' + r.round;
  return [...new Map(seen.map((r) => [key(r), r])).values()]
    .sort((a, b) => a.position - b.position
      || TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier) || b.year - a.year || b.round - a.round)
    .slice(0, limit);
}
