import './seasonend.css';
import type { Career, SeasonOutcome } from '../career/Career';
import { milestonesOf, seasonsOf, totalsOf } from '../career/DriverRecords';
import { helmetForDriver } from '../career/Identity';
import { playerHelmet } from '../career/CareerState';
import { findDriver, findTeam, TIER_CAR, type WorldDriver, type WorldTeam } from '../career/World';
import { TIER_ORDER, type TierId } from '../data/roster';
import { driverIcon, teamLight } from './PeopleScreen';
import { button, el } from './frontendKit';
import { fullName, principalFor } from './people/Cast';
import { driverPicture, personPicture } from './people/Portrait';
import './profile.css';
import { card, milestoneItems, plural, seasonTable, timeline } from './profileKit';

/**
 * The end of a season: how yours went, who you drive for next, who won, who moved.
 */

const PALE = 0xe8e0d0;
const shortTier = (t: TierId): string => TIER_CAR[t].shortName;

/** A driver in the suit of the team they drove for then, not the one they drive for now. */
function inSuit(career: Career, id: string, team: WorldTeam | undefined, pose: 'arms' | 'raised'): HTMLElement {
  const d = findDriver(career.world, id);
  const helmet = id === career.state.playerDriverId ? playerHelmet(career.state) : helmetForDriver(id);
  return driverPicture(helmet, { suit: team?.colour ?? 0x3a4452, accent: team?.accent ?? PALE, number: d?.raceNumber, pose, face: id === career.state.playerDriverId ? career.state.player.face : null });
}

/** What the new boss says. They are invented; the drivers are not, so only they speak. */
function welcome(outcome: SeasonOutcome, champion: boolean, up: boolean): string {
  if (up) return 'The car is harder to drive, and so is everybody in it. See you at the first test.';
  if (outcome.moved) return 'You start on Monday. Bring your helmet. We have everything else.';
  if (champion) return 'They will all be chasing you now. Enjoy it for a week.';
  return 'Same garage, same coffee. Let us do better this time.';
}

export interface SeasonEndOptions {
  career: Career;
  outcome: SeasonOutcome;
  /** The championship the season was raced in. */
  tier: TierId;
  onPerson: (id: string) => void;
}

export function buildSeasonEnd(body: HTMLElement, opts: SeasonEndOptions): void {
  const { career, outcome, tier } = opts;
  const { report, summary } = outcome;
  const world = career.world, me = career.state.playerDriverId;
  const old = findTeam(world, summary.playerTeamId);
  const champion = summary.playerPosition === 1;
  const line = seasonsOf(career.state, me).find((s) => s.year === summary.year);

  const top = el('div', 'se-top', body);

  // --- How it went ---
  const mine = el('section', 'se-mine', top);
  mine.style.setProperty('--team', teamLight(old));
  el('div', 'se-art', mine).appendChild(inSuit(career, me, old, champion ? 'raised' : 'arms'));
  const text = el('div', 'se-text', mine);
  el('div', 'se-kicker', text, `Your ${summary.year} with ${old?.shortName ?? career.teamNameOf(summary.playerTeamId)}`);
  el('div', 'se-place', text, champion ? 'Champion' : 'P' + summary.playerPosition);
  el('div', 'se-in', text, 'in ' + shortTier(tier));
  const row = el('div', 'se-numbers', text);
  const number = (value: string, label: string): void => {
    const n = el('div', 'se-number', row);
    el('b', '', n, value); el('span', '', n, label);
  };
  number(String(summary.playerPoints), summary.playerPoints === 1 ? 'point' : 'points');
  if (line) {
    number(String(line.wins), line.wins === 1 ? 'win' : 'wins');
    number(String(line.podiums), line.podiums === 1 ? 'podium' : 'podiums');
    if (line.best > 0 && line.best < 90) number('P' + line.best, 'best finish');
  }

  // --- What comes next ---
  const next = findTeam(world, career.state.teamId);
  const go = el('section', 'se-next', top);
  go.style.setProperty('--team', teamLight(next));
  const words = el('div', 'se-text', go);
  if (career.state.endedReason) {
    el('div', 'se-kicker', words, 'Next year');
    el('div', 'se-line', words, career.state.endedReason);
  } else {
    el('div', 'se-kicker', words, `Next year in ${shortTier(career.tier)}`);
    el('div', 'se-team', words, next?.name ?? career.teamNameOf(career.state.teamId));
    if (career.myTeam) {
      el('div', 'se-line', words, 'Still yours. Still your problem.');
    } else {
      const boss = principalFor(career.state.teamId);
      el('blockquote', 'se-line', words, welcome(outcome, champion, outcome.promoted && career.tier !== tier));
      el('div', 'se-boss', words, fullName(boss));
      el('div', 'se-post', words, 'Team principal');
      el('div', 'se-art', go).appendChild(personPicture(boss.portrait, { suit: next?.colour, accent: next?.accent }));
    }
  }

  // --- The champions ---
  el('div', 'section-title', body, 'Champions');
  const champs = el('div', 'se-champs', body);
  for (const c of report.champions) {
    const team = findTeam(world, c.teamId);
    const b = button('se-champ', champs, () => opts.onPerson(c.driverId));
    b.style.setProperty('--team', teamLight(team));
    el('span', 'se-champ-art', b).appendChild(inSuit(career, c.driverId, team, 'raised'));
    const t = el('span', 'se-champ-text', b);
    el('span', 'se-champ-tier', t, shortTier(c.tier));
    el('span', 'se-champ-name', t, career.displayName(c.driverId) + (c.driverId === me ? ' (you)' : ''));
    el('span', 'se-champ-team', t, team?.shortName ?? career.teamNameOf(c.teamId));
    const best = report.constructorChampions.find((x) => x.tier === c.tier);
    if (best) el('span', 'se-champ-team', t, 'Best team: ' + (findTeam(world, best.teamId)?.shortName ?? career.teamNameOf(best.teamId)));
  }

  // --- Everybody who moved ---
  const cols = el('div', 'se-moves', body);
  const column = (title: string, count: number): HTMLElement | null => {
    if (count === 0) return null;
    const c = el('section', 'se-col', cols);
    el('h2', 'se-col-title', c, title);
    return c;
  };
  const driver = (parent: HTMLElement, id: string, note: string, team?: WorldTeam): void => {
    const d: WorldDriver | undefined = findDriver(world, id);
    const b = button('se-move' + (id === me ? ' me' : ''), parent, () => { if (d) opts.onPerson(id); });
    b.style.setProperty('--team', teamLight(team));
    const pic = el('span', 'se-move-pic', b);
    if (d) pic.appendChild(driverIcon(career, d));
    const t = el('span', 'se-move-text', b);
    el('span', 'se-move-name', t, career.displayName(id) + (id === me ? ' (you)' : ''));
    el('span', 'se-move-note', t, note);
  };
  // Somebody hired into a bigger championship moves up too, and is not
  // 'changing teams' when they stay with the same one.
  const ups: { driverId: string; from: TierId; to: TierId; toTeamId: string }[] = report.promotions.filter((p) => p.to !== p.from);
  for (const s of report.signings) {
    const from = findTeam(world, s.previousTeamId);
    if (from && TIER_ORDER.indexOf(s.tier) > TIER_ORDER.indexOf(from.tier) && !ups.some((p) => p.driverId === s.driverId)) {
      ups.push({ driverId: s.driverId, from: from.tier, to: s.tier, toTeamId: s.teamId });
    }
  }
  const up = column('Moving up', ups.length);
  if (up) for (const p of ups) {
    const team = findTeam(world, p.toTeamId);
    driver(up, p.driverId, `${shortTier(p.from)} to ${shortTier(p.to)}, with ${team?.shortName ?? ''}`, team);
  }
  const moved = report.signings.filter((s) => !ups.some((p) => p.driverId === s.driverId));
  const swaps = moved.slice(0, 8);
  const swap = column('Changing teams', swaps.length);
  if (swap) for (const s of swaps) {
    const from = findTeam(world, s.previousTeamId), to = findTeam(world, s.teamId);
    const step = from && from.tier !== s.tier ? `, ${shortTier(s.tier)}` : '';
    driver(swap, s.driverId, `${from?.shortName ?? 'No team'} to ${to?.shortName ?? ''}${step}`, to);
  }
  const out = column('Leaving', report.departures.length);
  if (out) for (const d of report.departures) driver(out, d.driverId, d.reason === 'retired' ? 'Retires' : 'Without a seat');
  if (moved.length > swaps.length) {
    el('p', 'se-more', body, plural(moved.length - swaps.length, 'more driver') + ' changed teams.');
  }
}

/** The last page of a career: everything it came to. */
export function buildCareerOver(host: HTMLElement, career: Career): void {
  const body = el('div', 'pf', host);
  const { state } = career;
  const me = state.playerDriverId, t = totalsOf(state, me);
  // A season signed for and never raced is not one of theirs.
  const seasons = seasonsOf(state, me).filter((s) => !s.current || state.season.tiers[state.tier].round > 0);
  const team = findTeam(career.world, state.history.at(-1)?.playerTeamId ?? state.teamId);

  const box = el('section', 'se-mine se-last', body);
  box.style.setProperty('--team', teamLight(team));
  el('div', 'se-art', box).appendChild(inSuit(career, me, team, t.wins > 0 ? 'raised' : 'arms'));
  const text = el('div', 'se-text', box);
  el('div', 'se-kicker', text, state.endedReason ?? 'The career has ended.');
  el('div', 'se-place', text, t.titles > 0 ? plural(t.titles, 'title') : t.wins > 0 ? plural(t.wins, 'win') : 'P' + (t.best || '–'));
  el('div', 'se-in', text, t.titles > 0 || t.wins > 0 ? 'in ' + plural(seasons.length, 'season') : 'best finish, in ' + plural(seasons.length, 'season'));
  const row = el('div', 'se-numbers', text);
  for (const [n, label] of [[t.points, 'points'], [t.wins, 'wins'], [t.podiums, 'podiums'], [t.poles, 'poles']] as const) {
    const c = el('div', 'se-number', row);
    el('b', '', c, n.toLocaleString('en-GB')); el('span', '', c, label);
  }

  const first = milestonesOf(state);
  if (first.length > 0) timeline(card(body, 'How it went'), milestoneItems(first));
  if (seasons.length > 0) seasonTable(card(body, 'Every season'), seasons, (id) => career.teamNameOf(id));
}
