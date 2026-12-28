import type { CareerState, SeasonAim } from '../CareerState';
import { sortedStandings } from '../Season';
import type { StoryFacts } from './facts';

/**
 * What the player said they would do this year.
 *
 * Somebody asks before the third race or so, and the answer is something the
 * results can settle: win a race, beat one driver, score in five of them. It is
 * looked at again half way, when it can be changed, and after the last race it
 * is read back. So a season is about something, and the player chose what.
 */

/** The three things on offer early in a season, and the one that can replace them later. */
export type AimSlot = 'high' | 'steady' | 'beat' | 'next';

type Goal = Pick<SeasonAim, 'kind' | 'target' | 'driverId' | 'name'>;
/** The part of the facts this needs, so that it can be worked out while they are being put together. */
type Known = Pick<StoryFacts, 's' | 'n' | 'me' | 'form' | 'table' | 'gap' | 'left' | 'last' | 'mate' | 'rival'>
  & { expects: number; pointsOf: (id: string) => number; placeOf: (id: string) => number };

/** The part that is only results. */
type Results = Pick<Known, 'me' | 'form' | 'table' | 'gap' | 'left' | 'pointsOf' | 'placeOf'>;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const num = (n: number): string => NUMBERS[n] ?? String(n);
const races = (n: number): string => num(n) + (n === 1 ? ' race' : ' races');
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : num(n) + ' times');
const inPoints = (form: readonly number[]): number => form.filter((p) => p > 0 && p <= 10).length;

/** What the player could say now, by how hard it is. */
export function aimOn(slot: AimSlot, k: Known): Goal | null {
  const all = k.form.length + k.left;
  const last = k.last?.playerTier === k.s.tier ? k.last.playerPosition : 0;
  const wins = k.me?.wins ?? 0;
  const podiums = k.me?.podiums ?? 0;

  if (slot === 'high') {
    if (k.expects <= 2 || (last > 0 && last <= 2)) return { kind: 'title', target: 1 };
    if (k.expects <= 5 || (last > 0 && last <= 5)) return { kind: 'win', target: wins + 1 };
    if (k.expects <= 11 || (last > 0 && last <= 10)) return { kind: 'podium', target: podiums + 1 };
    // At the back, a few Sundays in the points is the hard one. A single point is the steady one, below.
    return (k.me?.points ?? 0) > 0 ? { kind: 'podium', target: podiums + 1 } : { kind: 'count', target: Math.min(all, Math.max(3, Math.round(all * 0.3))) };
  }
  if (slot === 'steady') {
    if (last > 3) return { kind: 'better', target: last };
    // Nobody says that they will score a point when they have one.
    if (k.expects > 13 && (k.me?.points ?? 0) === 0) return { kind: 'points', target: 1 };
    const share = Math.round(all * (k.expects <= 8 ? 0.6 : k.expects <= 13 ? 0.4 : 0.2));
    return { kind: 'count', target: Math.min(all, Math.max(2, share, inPoints(k.form) + 2)) };
  }
  if (slot === 'beat') {
    if (k.rival && k.rival.r.heat >= 30) return { kind: 'rival', target: 1, driverId: k.rival.d.id, name: k.rival.d.lastName };
    return k.mate ? { kind: 'mate', target: 1, driverId: k.mate.id, name: k.mate.lastName } : null;
  }

  // Half way. Something further on when it is done already, something nearer when it is slipping.
  const aim = k.n.aim;
  if (!aim) return null;
  const done = inPoints(k.form);
  const more = (share: number): Goal => ({ kind: 'count', target: done + Math.max(1, Math.ceil(k.left * share)) });
  if (aimMet(aim, k)) {
    switch (aim.kind) {
      case 'title': return { kind: 'win', target: wins + 1 };
      case 'win': return { kind: 'win', target: wins + 1 };
      case 'podium': return wins === 0 ? { kind: 'win', target: 1 } : { kind: 'podium', target: podiums + 2 };
      case 'points': return more(0.5);
      default: return podiums === 0 ? { kind: 'podium', target: 1 } : { kind: 'win', target: wins + 1 };
    }
  }
  switch (aim.kind) {
    case 'title': return { kind: 'win', target: wins + 1 };
    case 'win': return podiums === 0 ? { kind: 'podium', target: 1 } : more(0.6);
    case 'points': return k.mate ? { kind: 'mate', target: 1, driverId: k.mate.id, name: k.mate.lastName } : more(0.2);
    case 'count': return more(0.2);
    default: return more(0.5);
  }
}

/** "win a race". Fits after "you said you would". */
export function aimWords(g: Goal, k: Pick<Known, 'me'>): string {
  const more = (had: number): boolean => had > 0 && g.target === had + 1;
  switch (g.kind) {
    case 'title': return 'win the championship';
    case 'win': return more(k.me?.wins ?? 0) ? 'win another race' : g.target === 1 ? 'win a race' : 'win ' + races(g.target);
    case 'podium': return more(k.me?.podiums ?? 0) ? 'finish on the podium again' : g.target === 1 ? 'finish on the podium' : 'finish on the podium ' + times(g.target);
    case 'points': return 'score a point';
    case 'count': return 'score points in ' + races(g.target);
    case 'better': return 'finish the season higher than P' + g.target;
    default: return 'finish the season ahead of ' + g.name;
  }
}

/** Whether it is true now. After the last race that is the answer. */
export function aimMet(a: SeasonAim, k: Results): boolean {
  const mine = k.me?.points ?? 0;
  switch (a.kind) {
    case 'title': return k.table === 1 && mine > 0;
    case 'win': return (k.me?.wins ?? 0) >= a.target;
    case 'podium': return (k.me?.podiums ?? 0) >= a.target;
    case 'points': return mine > 0;
    case 'count': return inPoints(k.form) >= a.target;
    case 'better': return k.table > 0 && k.table < a.target;
    default: {
      const theirs = k.pointsOf(a.driverId!);
      // Nobody has beaten anybody while neither has a point. After the last race the table decides.
      return mine > theirs || (mine === theirs && (mine > 0 || k.left === 0) && k.table > 0 && k.table < k.placeOf(a.driverId!));
    }
  }
}

/** How it stands, as a sentence that starts with a small letter: "you have won two of them". */
export function aimStands(a: SeasonAim, k: Results): string {
  const over = k.left === 0;
  const mine = k.me?.points ?? 0;
  const none = (did: string): string => `you ${over ? 'did not' : 'have not'} ${did}${over ? '' : ' yet'}`;
  const points = (n: number): string => n + (n === 1 ? ' point' : ' points');
  // "Win another race" is about one race, not about how many there are.
  if (/ (another race|again)$/.test(a.text)) {
    return aimMet(a, k) ? (over ? 'you did' : 'you have') : over ? 'it did not come' : 'it has not come yet';
  }
  switch (a.kind) {
    case 'title': return k.table === 1 ? (over ? 'you won it' : `you lead it by ${points(k.gap)}`)
      : over ? `you were P${k.table}, ${points(k.gap)} short` : `you are P${k.table}, ${points(k.gap)} away`;
    case 'win': {
      const n = k.me?.wins ?? 0;
      return n === 0 ? none(over ? 'win one' : 'won one') : `you ${over ? 'won' : 'have won'} ${num(n)}`;
    }
    case 'podium': {
      const n = k.me?.podiums ?? 0;
      return n === 0 ? none(over ? 'get there' : 'been on it') : `you ${over ? 'were' : 'have been'} on it ${times(n)}`;
    }
    case 'points': return mine === 0 ? none(over ? 'score one' : 'scored one') : `you ${over ? 'finished with' : 'have'} ${points(mine)}`;
    case 'count': return `you ${over ? 'did' : 'have done'} it in ${inPoints(k.form) === 0 ? 'none' : num(inPoints(k.form))}`;
    case 'better': return `you ${over ? 'finished' : 'are'} P${k.table}`;
    default: {
      const gap = mine - k.pointsOf(a.driverId!);
      const be = over ? 'finished' : 'are';
      return gap === 0 ? (mine === 0 ? 'neither of you has a point' : `you ${be} level on points, but ${k.table < k.placeOf(a.driverId!) ? 'higher' : 'lower'} in the table`) : `you ${be} ${points(Math.abs(gap))} ${gap > 0 ? 'ahead' : 'behind'}`;
    }
  }
}

export type AimFacts = Known;

/** How this season's aim stands, for a screen that has only the save to go on. */
export function aimToday(s: CareerState): { aim: SeasonAim; met: boolean; safe: boolean; now: string; left: number } | null {
  const aim = s.narrative.aim;
  if (!aim || aim.year !== s.season.year) return null;
  const ts = s.season.tiers[s.tier];
  const table = sortedStandings(ts);
  const me = table.find((e) => e.driverId === s.playerDriverId) ?? null;
  const points = (id: string): number => table.find((e) => e.driverId === id)?.points ?? 0;
  const known: Results = {
    me, table: me ? table.indexOf(me) + 1 : 0,
    form: ts.results.map((r) => (r.retired.includes(s.playerDriverId) || r.disqualified?.includes(s.playerDriverId)
      ? 0 : r.order.indexOf(s.playerDriverId) + 1)),
    gap: Math.abs((me?.points ?? 0) - Math.max(0, ...table.filter((e) => e !== me).map((e) => e.points))),
    left: s.world.tiers[s.tier].calendar.length - ts.results.length,
    pointsOf: points, placeOf: (id) => table.findIndex((e) => e.driverId === id) + 1,
  };
  const met = aimMet(aim, known);
  // A win cannot be taken away again. A lead can.
  const kept = aim.kind === 'win' || aim.kind === 'podium' || aim.kind === 'points' || aim.kind === 'count';
  return { aim, met, safe: met && (kept || known.left === 0), now: aimStands(aim, known), left: known.left };
}
