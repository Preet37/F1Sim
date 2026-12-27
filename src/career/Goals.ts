import { clamp } from '../core/MathUtils';
import { paceOf, racePaceS } from './CarPace';
import type { TierId } from '../data/roster';
import type { CareerState, RivalryState } from './CareerState';
import type { DriverRatings } from './DriverRatings';
import { sortedStandings, type RoundResult } from './Season';
import {
  TIER_CAR, findDriver, findTeam, performanceOf, raceSeats, type CareerWorld, type WorldTeam,
} from './World';

/**
 * What everybody expects of you, and what it is worth when you do better.
 *
 * Three things hang off one number, the finish this car and driver ought to get:
 * the target the team sets for a race, how a result moves the way people see you,
 * and which teams want you at the end of the year.
 */

/** Seasons in Formula 3 or Formula 2 before the seat is gone. The player is told at the start. */
export const JUNIOR_SEASONS = 4;

/** How good a car is, on one scale. The paper simulation uses the same terms. */
export function carPace(team: WorldTeam, circuitId?: string): number {
  return paceOf(performanceOf(team), circuitId);
}

/** Teams of a championship, best car first. */
export function teamsByPace(world: CareerWorld, tier: TierId): WorldTeam[] {
  return world.tiers[tier].teams.slice().sort((a, b) => carPace(b) - carPace(a));
}

/**
 * The finish the player's seat ought to produce, 1 for first.
 *
 * Mostly the car and the driver. Once a season has a few races in it, what has
 * actually been happening counts for nearly half: a driver who keeps bringing a
 * tenth-place car home fifth is asked for fifth.
 */
export function expectedFinish(state: CareerState): number {
  const field = raceSeats(state.world, state.tier);
  const typical = field.reduce((a, d) => a + d.skill, 0) / Math.max(1, field.length);
  const scored = field.map((d) => {
    const team = findTeam(state.world, d.teamId);
    const me = d.id === state.playerDriverId;
    // The car says most of it. A newcomer in a fast one is still expected near the front.
    const skill = me ? state.player.skill * 0.4 + typical * 0.6 : d.skill;
    const care = me ? state.player.tyreManagement : d.tyreManagement;
    return {
      id: d.id,
      score: team
        ? racePaceS(performanceOf(team), { skill, wetSkill: skill, tyreManagement: care }) : -99,
    };
  }).sort((a, b) => b.score - a.score);
  const onPaper = Math.max(1, scored.findIndex((x) => x.id === state.playerDriverId) + 1);

  const recent = state.season.tiers[state.tier].results.slice(-5)
    .filter((r) => !r.retired.includes(state.playerDriverId))
    .map((r) => r.order.indexOf(state.playerDriverId) + 1)
    .filter((p) => p > 0);
  if (recent.length < 3) return onPaper;
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  return clamp(Math.round(onPaper * 0.55 + mean * 0.45), 1, scored.length);
}

// ===========================================================================
// The rival
// ===========================================================================

/** The one the season is about: the hottest rivalry with somebody still on this grid. */
export function mainRival(state: CareerState): RivalryState | null {
  let best: RivalryState | null = null;
  for (const r of state.narrative.rivalries) {
    const d = findDriver(state.world, r.driverId);
    if (!d || d.tier !== state.tier || d.reserve || d.retired) continue;
    if (!best || r.heat + (r.declared ? 20 : 0) > best.heat + (best.declared ? 20 : 0)) best = r;
  }
  return best;
}

// ===========================================================================
// Race targets
// ===========================================================================

export interface RaceGoal {
  id: 'finish' | 'teammate' | 'rival';
  label: string;
  /** For `finish`: the position to beat or match. */
  target: number;
  /** For the other two: who has to be behind you. */
  driverId?: string;
  /** What it is worth to your standing with the team. */
  trust: number;
}

export interface GoalResult { label: string; met: boolean; trust: number }

/** What the team wants from the next race. Two or three things, never more. */
export function raceGoals(state: CareerState): RaceGoal[] {
  const expected = expectedFinish(state);
  // One place better than the car deserves: a target, rather than a forecast.
  const target = Math.max(1, expected <= 3 ? expected : expected - 1);
  const goals: RaceGoal[] = [{
    id: 'finish', target, trust: 5,
    label: target === 1 ? 'Win the race'
      : target <= 3 ? 'Finish on the podium'
        : 'Finish P' + target + ' or better',
  }];
  if (target === 2) goals[0].target = 3;

  const surname = (id: string): string => findDriver(state.world, id)?.lastName ?? '';
  const mate = raceSeats(state.world, state.tier)
    .find((d) => d.teamId === state.teamId && d.id !== state.playerDriverId);
  if (mate) {
    goals.push({ id: 'teammate', target: 0, driverId: mate.id, trust: 2,
      label: 'Finish ahead of ' + mate.lastName + ', your teammate' });
  }
  const rival = mainRival(state);
  if (rival && rival.driverId !== mate?.id) {
    goals.push({ id: 'rival', target: 0, driverId: rival.driverId, trust: 2,
      label: 'Beat ' + surname(rival.driverId) + ', your rival' });
  }
  return goals;
}

export function settleGoals(
  goals: readonly RaceGoal[], result: RoundResult, playerId: string,
): GoalResult[] {
  const out = new Set([...result.retired, ...(result.disqualified ?? [])]);
  const at = result.order.indexOf(playerId) + 1;
  const finished = at > 0 && !out.has(playerId);
  return goals.map((g) => {
    let met = false;
    if (finished) {
      if (g.id === 'finish') met = at <= g.target;
      else {
        const theirs = result.order.indexOf(g.driverId ?? '') + 1;
        met = theirs === 0 || out.has(g.driverId ?? '') || at < theirs;
      }
    }
    return { label: g.label, met, trust: met ? g.trust : -Math.round(g.trust * 0.6) };
  });
}

// ===========================================================================
// How a result changes the way people see you
// ===========================================================================

export interface StandingMove { reputation: number; fanRating: number; pressure: number; trust: number }

/**
 * A result against what was expected of it.
 *
 * Reputation moves slowly, because it is what opens the better seats. A win in
 * the worst car on the grid is worth several from the best one.
 */
export function standingMove(
  result: RoundResult, playerId: string, expected: number, goals: readonly GoalResult[], tier: TierId,
): StandingMove {
  // A win on Sunday morning in front of the support-race crowd is not a Grand Prix.
  const seen = tier === 'F1' ? 0.75 : tier === 'F2' ? 0.5 : 0.4;
  const at = result.order.indexOf(playerId) + 1;
  const trust = goals.reduce((a, g) => a + g.trust, 0);
  if ((result.disqualified ?? []).includes(playerId)) {
    return { reputation: -2, fanRating: -2, pressure: 8, trust: trust - 4 };
  }
  if (at === 0 || result.retired.includes(playerId)) {
    return { reputation: -0.5, fanRating: 0, pressure: 5, trust };
  }
  const gained = expected - at;
  const honours = at === 1 ? 2 : at <= 3 ? 1 : 0;
  return {
    reputation: (clamp(gained * 0.25, -1.2, 2) + honours) * seen,
    fanRating: (clamp(gained * 0.3, -1, 2.5) + (at === 1 ? 3 : at <= 3 ? 1.5 : 0)) * seen,
    pressure: clamp(-gained * 0.9, -5, 5) - honours * 2,
    trust,
  };
}

// ===========================================================================
// Seats for next season
// ===========================================================================

export interface SeatOffer {
  teamId: string;
  tier: TierId;
  years: number;
  salaryUsd: number;
  /** 'number one', 'equal terms' or 'second car'. */
  role: string;
  /** What they expect, as their team principal puts it. */
  target: string;
  /** Why they are calling, in the same voice. */
  note: string;
  /** True for the team the player drives for now. */
  renewal: boolean;
}

/** How wanted a driver is, 0..100. */
export function driverStock(
  state: CareerState, ratings: DriverRatings, championshipPosition: number,
): number {
  const field = raceSeats(state.world, state.tier).length;
  const finish = championshipPosition > 0 ? 1 - (championshipPosition - 1) / Math.max(1, field - 1) : 0.4;
  const rank = teamsByPace(state.world, state.tier).findIndex((t) => t.id === state.teamId);
  const carShare = rank / Math.max(1, state.world.tiers[state.tier].teams.length - 1);
  // The same finish from a worse car says more about the driver.
  const over = clamp(finish - (1 - carShare), -0.5, 1);
  const title = championshipPosition === 1 ? 12 : 0;
  return clamp(
    ratings.rtg * 0.5 + state.narrative.reputation * 0.16 + finish * 28 + over * 12 + title - 6,
    0, 100);
}

/** What a seat costs to win, 0..100. The best car in the sport asks most. */
function asking(tier: TierId, rank: number, teams: number): number {
  const share = 1 - rank / Math.max(1, teams - 1);
  if (tier === 'F1') return 50 + share * 32;
  if (tier === 'F2') return 40 + share * 16;
  return 22 + share * 14;
}

function targetFor(tier: TierId, rank: number, teams: number): string {
  const place = Math.max(1, Math.round((rank + 0.5) * 2));
  if (rank === 0) return 'I expect to fight for the title.';
  if (place <= 6) return 'I expect podiums, and not only one.';
  if (rank < teams * 0.7) return 'I want points most weekends.';
  return tier === 'F1' ? 'This car does not belong in the points. I want you to put it there.' : 'Get better every month and you will not hear a word from me.';
}

/** Yearly pay for a seat: what the driver is worth, by how much the team can find. */
function salaryFor(tier: TierId, stock: number, rank: number, teams: number): number {
  if (tier === 'F3') return 250_000;
  if (tier === 'F2') return Math.round((400_000 + stock * 9_000) / 50_000) * 50_000;
  const share = 1 - rank / Math.max(1, teams - 1);
  const m = 0.8 + Math.pow(clamp(stock - 45, 0, 55) / 55, 2.2) * (14 + share * 30);
  return Math.round(m * 2) * 500_000 || 500_000;
}

/**
 * Every seat on the table at the end of a season.
 *
 * `canStay` is false when the contract is over and the team has seen enough.
 * There is always at least one offer while a career can continue: somebody at
 * the back of a grid will always take a driver with a season behind them.
 */
export function seatOffers(opts: {
  state: CareerState; ratings: DriverRatings; championshipPosition: number;
  promotedByRule: boolean; preContract: string | null;
}): SeatOffer[] {
  const { state, championshipPosition: position } = opts;
  const stock = driverStock(state, opts.ratings, position);
  const above: TierId | null = state.tier === 'F3' ? 'F2' : state.tier === 'F2' ? 'F1' : null;
  const offers: SeatOffer[] = [];
  const contractUp = state.contractYears <= 1;
  const trust = state.narrative.trust ?? 50;

  const add = (tier: TierId, teamId: string, rank: number, teams: number, note: string): void => {
    const best = state.world.tiers[tier].drivers
      .filter((d) => d.teamId === teamId && !d.reserve && !d.retired && d.id !== state.playerDriverId)
      .reduce((a, d) => Math.max(a, d.skill), 0);
    const lead = state.player.skill > best + 0.02;
    offers.push({
      teamId, tier, note, renewal: teamId === state.teamId,
      years: tier === 'F1' ? (stock > asking(tier, rank, teams) + 14 ? 3 : 2) : 1,
      // Nobody pays a newcomer what a proven driver gets.
      salaryUsd: tier === 'F1' && state.tier !== 'F1'
        ? Math.max(1_000_000, Math.round(salaryFor(tier, stock, rank, teams) * 0.12 / 250_000) * 250_000)
        : salaryFor(tier, stock, rank, teams),
      role: lead || (tier === 'F1' && state.tier === 'F1' && position === 1) ? 'Number one driver' : state.player.skill > best - 0.05 ? 'Equal terms' : 'Second car',
      target: targetFor(tier, rank, teams),
    });
  };

  // The championship above. The top two are owed a seat; others have to be wanted.
  if (above) {
    const teams = teamsByPace(state.world, above);
    // The junior result is worth less one level up.
    const wanted = stock - (above === 'F1' ? 34 : 14) + (position === 1 ? 14 : position === 2 ? 8 : 0);
    teams.forEach((t, i) => {
      if (t.isPlayerTeam) return;
      if (t.id === opts.preContract) {
        add(above, t.id, i, teams.length, 'I said the seat was yours. It still is.');
      } else if (position <= 5 && position > 0 && wanted >= asking(above, i, teams.length)) {
        add(above, t.id, i, teams.length, position === 1 ? 'You won the championship. I would like you to do it again, up here.' : 'I have been watching you all year.');
      }
    });
    if (opts.promotedByRule && !offers.some((o) => o.tier === above)) {
      const last = teams.length - 1;
      add(above, teams[last].id, last, teams.length, 'The top two go up, and I have a seat free.');
    }
    offers.sort((a, b) => teams.findIndex((t) => t.id === a.teamId) - teams.findIndex((t) => t.id === b.teamId));
    // The best four, and always the one who already said yes.
    const signed = offers.findIndex((o) => o.teamId === opts.preContract);
    if (signed > 3) offers.splice(3, signed - 3);
    offers.splice(4);
  }

  // The championship the player is in.
  const teams = teamsByPace(state.world, state.tier);
  const mine = teams.findIndex((t) => t.id === state.teamId);
  const goal = state.ratings?.contract;
  const pleased = trust >= 38 && (!goal || opts.ratings.rtg >= goal.retainRtg);
  if (!contractUp || pleased) {
    add(state.tier, state.teamId, mine, teams.length,
      contractUp ? 'I would like you to stay.' : 'You have a contract with me for next season.');
  }
  const movers: number[] = [];
  teams.forEach((t, i) => {
    if (i === mine || t.isPlayerTeam) return;
    // Buying somebody out of a contract takes a driver worth the trouble.
    const need = asking(state.tier, i, teams.length) + (contractUp ? 0 : 8);
    if (stock >= need) movers.push(i);
  });
  for (const i of movers.slice(0, above ? 2 : 3)) {
    add(state.tier, teams[i].id, i, teams.length,
      contractUp ? (i < mine ? 'My car is faster than the one you have.' : 'I would build this team around you.')
        : 'I will buy out your contract.');
  }
  if (offers.length === 0) {
    const last = teams[teams.length - 1].id === state.teamId ? teams.length - 2 : teams.length - 1;
    add(state.tier, teams[last].id, last, teams.length, 'Nobody else called. I did.');
  }
  return offers;
}

/** The seat a driver would take if nobody asked: up if they can, then the best car. */
export function bestOffer(offers: readonly SeatOffer[], state: CareerState): SeatOffer {
  const rate = (o: SeatOffer): number => {
    const team = findTeam(state.world, o.teamId);
    const tier = o.tier === 'F1' ? 2 : o.tier === 'F2' ? 1 : 0;
    return tier * 10 + (team ? carPace(team) : 0);
  };
  return offers.slice().sort((a, b) => rate(b) - rate(a))[0];
}

/** One line for the season so far, for the hub and the season's end. */
export function seasonLine(state: CareerState): string {
  const table = sortedStandings(state.season.tiers[state.tier]);
  const i = table.findIndex((e) => e.driverId === state.playerDriverId);
  if (i < 0) return '';
  const me = table[i];
  return 'P' + (i + 1) + ' in ' + TIER_CAR[state.tier].shortName + ', ' + me.points + ' points';
}
