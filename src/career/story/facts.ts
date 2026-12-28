import { getCircuit } from '../../data/tracks/circuits';
import { fullName, principalFor } from '../../ui/people/Cast';
import type { Career } from '../Career';
import type { CareerState, NarrativeState, RivalryState } from '../CareerState';
import { expectedFinish, mainRival, teamsByPace } from '../Goals';
import {
  roundPoints, sortedConstructors, sortedStandings, type RoundResult, type SeasonSummary, type StandingsEntry,
} from '../Season';
import { TIER_CAR, findDriver, findTeam, type WorldDriver } from '../World';
import { aimMet, aimOn, aimStands, aimWords, type AimFacts, type AimSlot } from './aim';
import type { Phase } from './types';

/**
 * What is true right now, worked out once and used twice: to decide whether a
 * scene fits, and to fill in the words it says. Nothing a person says about
 * results comes from anywhere else.
 */

/** A winter is longer than any wait inside a season. */
export const WINTER = 40;

export interface StoryFacts {
  career: Career;
  s: CareerState;
  n: NarrativeState;
  phase: Phase;
  result: RoundResult | null;
  /** Races through the whole career, with every winter counted as `WINTER`. */
  clock: number;
  /** 1 for the first season. */
  seasonNo: number;
  round: number;
  left: number;
  /** Where the player finished the race just run. 0 when they did not. */
  at: number;
  out: boolean;
  expected: number;
  table: number;
  /** Points to the leader, or to second place from the lead. */
  gap: number;
  me: StandingsEntry | null;
  /** This season's finishes, 0 for a retirement or an exclusion. */
  form: number[];
  /** Whether each round gave a point, sprint included. */
  scored: boolean[];
  /** Races in a row, up to the last one, that ended with the car stopped. */
  outRun: number;
  mate: WorldDriver | null;
  mateAt: number;
  mateScore: [number, number];
  /** Never the teammate: that is a different story. */
  rival: { r: RivalryState; d: WorldDriver } | null;
  rivalAt: number;
  /** Where the player came in the short race of the same weekend. 0 when they did not finish it, or there was none. */
  sprintAt: number;
  rivalScore: [number, number];
  rivalGap: number;
  rivalAhead: boolean;
  last: SeasonSummary | null;
  /** The player's own team in the constructors' table, 0 when they have none. */
  cons: number;
  lastCons: number;
  circuitId: string;
  bigteam: string;
  f1team: string;
  /** Stories about somebody who is not the rival, or the teammate, any more. */
  parted: { rival: Parted | null; mate: Parted | null };
  /** What the player said they would do this season, if it has been asked, and whether it is so today. */
  aim: { by: string; met: boolean } | null;
  /** What `aim.ts` needs, for when an answer sets one. */
  aimFacts: AimFacts;
  words: Record<string, string>;
}

/** A story left open, and who it was about. */
export interface Parted { key: string; id: string; name: string }

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** "no wins", "one win", "four wins". */
export function count(n: number, one: string, many = one + 's'): string {
  return (NUMBERS[n] ?? String(n)) + ' ' + (n === 1 ? one : many);
}

/** The same with figures, for points. */
function figure(n: number, one: string): string {
  if (n === 0) return `no ${one}s`;
  return n + ' ' + (n === 1 ? one : one + 's');
}

export function ordinal(n: number): string {
  if (ORDINALS[n]) return ORDINALS[n];
  const t = n % 100;
  const u = n % 10;
  return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
}

/** Finish in a race, or 0 when they were not classified in it. */
export function placeIn(r: RoundResult, id: string | undefined): number {
  if (!id || r.retired.includes(id) || (r.disqualified ?? []).includes(id)) return 0;
  return r.order.indexOf(id) + 1;
}

/** Races this season with one ahead of the other. A car that stopped is behind one that did not. */
export function headToHead(results: readonly RoundResult[], me: string, them: string | undefined): [number, number] {
  let mine = 0;
  let theirs = 0;
  for (const r of results) {
    if (!them || !r.order.includes(them) || !r.order.includes(me)) continue;
    const a = placeIn(r, me) || 99;
    const b = placeIn(r, them) || 99;
    if (a < b) mine++;
    else if (b < a) theirs++;
  }
  return [mine, theirs];
}

function constructorPlace(s: CareerState): number {
  if (!s.team) return 0;
  return sortedConstructors(s.season.tiers.F1).findIndex((e) => e.teamId === s.team!.teamId) + 1;
}

/** The Formula 1 team that would take a chance: from the back half, and the same one all season. */
export function f1Suitor(s: CareerState): string {
  const teams = teamsByPace(s.world, 'F1').filter((t) => !t.isPlayerTeam);
  const back = teams.slice(-4);
  return back[(s.seed + s.season.year) % back.length].id;
}

/** A quicker team in the same championship, or the best of the others. */
export function betterTeam(s: CareerState): string {
  const teams = teamsByPace(s.world, s.tier).filter((t) => t.id === s.teamId || !t.isPlayerTeam);
  const mine = teams.findIndex((t) => t.id === s.teamId);
  const above = teams.slice(0, Math.max(0, mine));
  if (above.length === 0) return teams.find((t) => t.id !== s.teamId)?.id ?? '';
  return above[(s.seed + s.season.year) % Math.min(3, above.length)].id;
}

export function clockOf(career: Career): number {
  return career.state.history.length * WINTER + career.round;
}

/**
 * The open story about an earlier rival or teammate, oldest first.
 *
 * Only after a winter: inside a season the paddock changes its mind about who
 * the rival is, and changes it back.
 */
function partedFrom(s: CareerState, arc: 'rival' | 'mate', now: string | undefined): Parted | null {
  const seasonNo = s.history.length;
  const left = Object.entries(s.narrative.arcs ?? {})
    .filter(([key, st]) => key.startsWith(arc + '@') && !st.done && key !== arc + '@' + now
      && Math.floor(st.at / WINTER) < seasonNo)
    .sort((a, b) => a[1].at - b[1].at)[0];
  if (!left) return null;
  const id = left[0].slice(arc.length + 1);
  return { key: left[0], id, name: left[1].name ?? findDriver(s.world, id)?.lastName ?? '' };
}

export function storyFacts(career: Career, phase: Phase, race?: RoundResult): StoryFacts {
  const s = career.state;
  const n = s.narrative;
  const me = s.playerDriverId;
  const ts = s.season.tiers[s.tier];
  const result = race ?? null;
  const at = result ? placeIn(result, me) : 0;
  const sprintAt = result?.sprint && !result.sprint.retired.includes(me) && !result.sprint.disqualified?.includes(me)
    ? result.sprint.order.indexOf(me) + 1 : 0;

  const table = sortedStandings(ts);
  const position = table.findIndex((e) => e.driverId === me) + 1;
  const mine = position > 0 ? table[position - 1] : null;
  const form = ts.results.map((r) => placeIn(r, me));
  const scored = ts.results.map((r) => roundPoints(s.tier, r, me) > 0);

  const mate = career.teammate();
  const found = mainRival(s);
  const rd = found && found.driverId !== mate?.id ? findDriver(s.world, found.driverId) : undefined;
  const rival = found && rd ? { r: found, d: rd } : null;
  const theirs = rival ? table.find((e) => e.driverId === rival.d.id) : undefined;

  const last = s.history[s.history.length - 1] ?? null;
  const below = s.history.map((h) => h.playerTier).filter((t) => t !== s.tier).pop();
  const seasonNo = s.history.length + 1;
  const round = phase === 'pre' || phase === 'opening' ? career.round + 1 : career.round;
  const left = Math.max(0, career.calendar.length - career.round);
  const circuitId = result ? result.circuitId : career.currentCircuitId;
  const mateScore = headToHead(ts.results, me, mate?.id);
  const rivalScore = headToHead(ts.results, me, rival?.d.id);
  const cons = constructorPlace(s);
  const bigteam = n.cast?.bigteam ?? betterTeam(s);
  const f1team = f1Suitor(s);

  const last1 = (id: string | undefined): string => (id ? findDriver(s.world, id)?.lastName : '') ?? '';
  const team = (id: string | undefined): string => (id ? findTeam(s.world, id)?.shortName : '') ?? '';
  const circuit = getCircuit(circuitId);
  const best = Math.min(...form.filter((p) => p > 0), 99);
  const bestAt = ts.results.find((r) => placeIn(r, me) === best);
  const record = s.ratings?.record;
  const leader = table[0]?.driverId === me ? table[1] : table[0];
  const gap = Math.abs((leader?.points ?? 0) - (mine?.points ?? 0));
  const others = result ? result.order.find((id) => id !== me) : undefined;
  const champ = last ? last.championByTier[s.tier] : undefined;
  const rivalGap = Math.abs((theirs?.points ?? 0) - (mine?.points ?? 0));
  const boss = principalFor(s.teamId);
  const parted = { rival: partedFrom(s, 'rival', rival?.d.id), mate: partedFrom(s, 'mate', mate?.id) };

  let outRun = 0;
  while (outRun < ts.results.length && ts.results[ts.results.length - 1 - outRun].retired.includes(me)) outRun++;

  const expects = expectedFinish(s);
  const aimFacts: AimFacts = {
    s, n, me: mine, form, table: position, gap, left, last, mate, rival, expects,
    pointsOf: (id) => table.find((e) => e.driverId === id)?.points ?? 0,
    placeOf: (id) => table.findIndex((e) => e.driverId === id) + 1,
  };
  const aim = n.aim && n.aim.year === s.season.year ? n.aim : null;
  const onOffer = (slot: AimSlot): string => {
    const goal = aimOn(slot, aimFacts);
    return goal ? aimWords(goal, aimFacts) : '';
  };

  // An empty word means "there is nothing true to say here", and a scene that
  // needs one of those is not drawn.
  const words: Record<string, string> = {
    first: s.player.firstName, last: s.player.lastName, age: String(s.player.age),
    team: team(s.teamId), f1team: team(f1team), bigteam: team(bigteam),
    boss: s.team ? '' : fullName(boss),
    engineer: n.flags['ines-away'] ? 'Joss' : 'Owen',
    teammate: mate?.lastName ?? '', oldmate: n.cast?.oldmate ?? '', rival: rd?.lastName ?? '',
    exrival: parted.rival?.name ?? '', exmate: parted.mate?.name ?? '',
    sprint: sprintAt > 0 ? String(sprintAt) : '',
    pos: at > 0 ? String(at) : '', posth: at > 0 ? ordinal(at) : '',
    table: position > 0 ? String(position) : '', tableth: position > 0 ? ordinal(position) : '',
    points: figure(mine?.points ?? 0, 'point'),
    left: String(left), leftraces: count(left, 'race'),
    wins: count(mine?.wins ?? 0, 'win'), podiums: count(mine?.podiums ?? 0, 'podium'),
    dnfs: count(mine?.dnfs ?? 0, 'retirement'),
    best: best < 99 ? 'P' + best : '', bestat: bestAt ? getCircuit(bestAt.circuitId).name : '',
    matescore: mateScore[0] + ' to ' + mateScore[1],
    matescoreback: mateScore[1] + ' to ' + mateScore[0],
    rivalscore: rivalScore[0] + ' to ' + rivalScore[1],
    rivalscoreback: rivalScore[1] + ' to ' + rivalScore[0],
    meetings: count(rivalScore[0] + rivalScore[1], 'time'),
    rivalgap: rivalGap > 0 ? figure(rivalGap, 'point') : '',
    leader: last1(leader?.driverId), gap: gap > 0 ? figure(gap, 'point') : '',
    winner: result && result.order[0] !== me ? last1(result.order[0]) : '',
    nextbest: last1(others),
    circuit: circuit.name, country: circuit.country,
    year: String(s.season.year), nextyear: String(s.season.year + 1),
    season: ordinal(seasonNo), seasons: count(seasonNo, 'season'),
    pastseasons: count(seasonNo - 1, 'season'),
    tier: TIER_CAR[s.tier].shortName, lasttier: below ? TIER_CAR[below].shortName : '',
    lastpos: last && last.playerPosition > 0 ? String(last.playerPosition) : '',
    lastposth: last && last.playerPosition > 0 ? ordinal(last.playerPosition) : '',
    lastpoints: last ? figure(last.playerPoints, 'point') : '',
    champ: champ && champ !== me ? last1(champ) : '',
    lastteam: last ? team(last.playerTeamId) : '',
    cons: cons > 0 ? 'P' + cons : '', lastcons: s.team?.lastPosition ? 'P' + s.team.lastPosition : '',
    starts: record ? String(record.starts) : '', careerwins: record ? count(record.wins, 'win') : '',
    titles: record && record.titles > 0 ? count(record.titles, 'title') : '',
    myteam: s.team ? s.team.name : '',
    expected: 'P' + (result ? career.lastRace?.expected ?? expects : expects),
    aim: aim?.text ?? '', aimnow: aim ? aimStands(aim, aimFacts) : '',
    aimhigh: onOffer('high'), aimsteady: onOffer('steady'), aimbeat: onOffer('beat'),
    aimnext: aim ? onOffer('next') : '',
  };

  return {
    career, s, n, phase, result, seasonNo, round, left, at,
    clock: clockOf(career),
    out: result !== null && at === 0,
    expected: career.lastRace?.expected ?? (at || expects),
    table: position, gap, me: mine, form, scored, outRun,
    mate, mateAt: result ? placeIn(result, mate?.id) : 0, mateScore,
    sprintAt, rival, rivalAt: result && rival ? placeIn(result, rival.d.id) : 0, rivalScore, rivalGap,
    rivalAhead: (theirs?.points ?? 0) > (mine?.points ?? 0),
    last, cons, lastCons: s.team?.lastPosition ?? 0,
    circuitId, bigteam, f1team, parted, words, aimFacts,
    aim: aim ? { by: aim.by, met: aimMet(aim, aimFacts) } : null,
  };
}
