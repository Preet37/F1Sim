import { REAL_ROSTER, TIER_ORDER } from '../data/roster';
import { fullName, principalFor } from '../ui/people/Cast';
import type { Career } from './Career';
import type { CareerState, NarrativeState } from './CareerState';
import { headToHead, seasonsOf, titlesOf, totalsOf, tierRacedBy } from './DriverRecords';
import { drivingProfile } from './DriverRatings';
import { bondOf } from './Events';
import { mainRival } from './Goals';
import { nationOf } from './Identity';
import { sortedStandings } from './Season';
import { TIER_CAR, findDriver, findTeam, raceSeats, type WorldDriver } from './World';
import { aimToday } from './story/aim';
import { DEPTH, type Depth, type Step, type WantState } from './story/depth';
import { count, f1Suitor, ordinal } from './story/facts';
import { AWAY, CIRCLE, STORY_CAST, isStoryPerson, type StoryPerson } from './story/people';
import {
  BOSS_MOODS, FAR_PEOPLE, JUNIOR_HOPES, JUNIOR_PASTS, JUNIOR_WAYS, JUNIOR_WORDS, MADE_UP_DRIVERS, PRINCIPALS, PROFILES,
  type FarPerson, type Moods, type Paragraph,
} from './story/profiles';

/**
 * The people in a career, as the player knows them.
 *
 * One list for every screen: the conversation, the profile page and the hub all
 * read a person from here, so nobody has two different jobs or two different
 * faces. The roster's drivers are described only by what the simulation knows
 * about them; everybody else is made up, and written.
 */
export interface CharacterView {
  /** 'engineer', 'principal:<teamId>', or a driver's id. */
  id: string;
  kind: 'circle' | 'team' | 'paddock' | 'rival';
  name: string;
  role: string;
  teamId?: string;
  /** The picture. Drivers have none: they are shown in their helmet. */
  portrait: string | null;
  age?: number;
  from?: string;
  /** Who they are in one line. */
  line: string;
  /** Two or three short paragraphs. More of it opens as they get to know you. */
  bio: string[];
  /** Three words other people would use. */
  traits: string[];
  /** 0..100, or null where there is nothing between you. */
  relationship: number | null;
  /** How things stand between you now, in a sentence. */
  mood: string;
  /** What you have been through together, newest first. */
  moments: { year: number; round: number; text: string }[];

  // Only for the people the story made up.
  /** What they want now, and whether they have got it. */
  want?: { text: string; state: WantState };
  /** What they are afraid of. Null when it is there and they have not said it yet. */
  fear?: string | null;
  /** The other people in the story, as they see them. */
  ties?: { id: string; name: string; portrait: string | null; text: string }[];
  /** What is different for them because of something the player said or did. */
  changed?: string[];
  /** What the player told them this season was for, and how it stands. */
  told?: { text: string; met: boolean };
  /** Things they would only say to somebody closer. */
  untold?: number;
}

/** Everybody worth a page: the circle, the team, the rival, then the paddock. */
export function characters(career: Career): CharacterView[] {
  const s = career.state;
  const n = s.narrative;
  const out: CharacterView[] = [];
  const add = (c: CharacterView | null): void => {
    if (c && c.id !== s.playerDriverId && !out.some((x) => x.id === c.id)) out.push(c);
  };

  for (const who of CIRCLE) add(written(s, who));
  if (!s.team) add(principal(s, s.teamId));
  add(driver(career, career.teammate()));
  for (const who of ['standin', 'mechanic', 'designer'] as const) if (known(n, who)) add(written(s, who));
  add(driver(career, career.rival()?.driver));

  if (known(n, 'backer')) add(written(s, 'backer'));
  if (known(n, 'producer')) add(written(s, 'producer'));
  if (known(n, 'sparring')) add(written(s, 'sparring'));
  if (known(n, 'tabloid')) add(written(s, 'tabloid'));
  for (const who of ['clerk', 'nurse'] as const) if (known(n, who)) add(written(s, who));
  if (known(n, 'chauffeur')) add(written(s, 'chauffeur'));
  if (known(n, 'simulator')) add(written(s, 'simulator'));
  for (const p of FAR_PEOPLE) if (n.answers?.[p.met]) add(far(n, p));
  for (const teamId of paddockTeams(s)) add(principal(s, teamId));
  for (const id of notableDrivers(s)) add(driver(career, findDriver(s.world, id)));
  return out;
}

/** Anybody at all, whether or not they are in the list. */
export function characterOf(career: Career, id: string): CharacterView | null {
  const s = career.state;
  if (isStoryPerson(id)) return written(s, id);
  const other = FAR_PEOPLE.find((p) => p.id === id);
  if (other) return far(s.narrative, other);
  if (id.startsWith('principal:')) {
    const teamId = id.slice('principal:'.length);
    return s.team?.teamId === teamId || !findTeam(s.world, teamId) ? null : principal(s, teamId);
  }
  return id === s.playerDriverId ? null : driver(career, findDriver(s.world, id));
}

// ---------------------------------------------------------------------------
// The made-up people
// ---------------------------------------------------------------------------

const yearsIn = (s: CareerState): number => s.history.length;

function read(moods: Moods, v: number): string {
  return (moods.find(([from]) => v >= from) ?? moods[moods.length - 1])[1];
}

function open(bio: readonly Paragraph[], n: NarrativeState, bond: number): string[] {
  return bio.filter((p) => bond >= (p.at ?? 0) && (p.when?.(n) ?? true)).map((p) => p.text);
}

/** What they were there for, and what somebody else told you about them. */
function sharedWith(n: NarrativeState, id: string, named?: RegExp): CharacterView['moments'] {
  return (n.moments ?? []).filter((m) => m.who === id || m.about === id || named?.test(m.text))
    .map(({ year, round, text }) => ({ year, round, text })).reverse();
}

/** Somebody the story has brought in, not somebody it might. */
function known(n: NarrativeState, who: StoryPerson): boolean {
  return n.bonds?.[who] !== undefined || (n.moments ?? []).some((m) => m.who === who);
}

/** Their first name in somebody else's memory. A career begun when the engineer was called Inés still has that name in it. */
const NAMED: Record<StoryPerson, RegExp> = {
  engineer: /\bOwen\b|Inés/, mentor: /\bWalt\b/, manager: /\bDominic\b/, journalist: /\bHanne\b/,
  sparring: /\bMara\b/,
  standin: /\bJoss\b/, mechanic: /\bNuno\b/, designer: /\bTeo\b/, backer: /\bMarguerite\b/, producer: /\bPriya\b/, tabloid: /\bGordon\b/,
  clerk: /\bNeil\b/, nurse: /\bCarol\b/,
  chauffeur: /\bJet\b/,
  simulator: /\bNell\b/,
};

function written(s: CareerState, who: StoryPerson): CharacterView {
  const n = s.narrative;
  const p = PROFILES[who];
  const bond = Math.round(bondOf(n, who));
  const away = n.flags[AWAY[who] ?? ''] ? p.away : undefined;
  const paddock = who === 'backer' || who === 'producer' || who === 'tabloid' || who === 'clerk' || who === 'nurse' || who === 'chauffeur' || who === 'simulator' || who === 'sparring';
  const mine = who !== 'mentor' && who !== 'journalist' && !paddock && !away;
  const spare = who === 'standin' && !n.flags['ines-away'];
  return {
    id: who,
    kind: (CIRCLE as readonly string[]).includes(who) ? 'circle' : paddock ? 'paddock' : 'team',
    name: STORY_CAST[who].name,
    role: away ? away.role : spare ? 'Stood in as your engineer' : p.role?.(n) ?? STORY_CAST[who].role,
    ...(mine ? { teamId: s.teamId } : {}),
    portrait: STORY_CAST[who].portrait,
    age: p.age + yearsIn(s),
    from: p.from,
    line: p.line,
    bio: open(p.bio, n, bond),
    traits: [...p.traits],
    relationship: bond,
    mood: away ? away.mood : read(p.moods, bond),
    moments: sharedWith(n, who, NAMED[who]),
    ...deeper(n, DEPTH[who], who, bond, !!away),
    untold: p.bio.filter((x) => bond < (x.at ?? 0) && (x.when?.(n) ?? true)).length + (unsaid(n, DEPTH[who], bond) ? 1 : 0),
    ...toldThis(s, who),
  };
}

/** The last step that is true, for somebody this close. */
function lastOf<T extends Step>(steps: readonly T[], n: NarrativeState, bond: number): T | undefined {
  return steps.filter((x) => bond >= (x.at ?? 0) && (x.when?.(n) ?? true)).at(-1);
}

const unsaid = (n: NarrativeState, d: Depth, bond: number): boolean => lastOf(d.fears, n, bond) === undefined && lastOf(d.fears, n, 100) !== undefined;

/** What moves on somebody's page: what they want, what they fear, the others, and what the player changed. */
function deeper(n: NarrativeState, d: Depth, who: string, bond: number, away: boolean): Partial<CharacterView> {
  const want = lastOf(d.wants, n, bond);
  const fear = lastOf(d.fears, n, bond);
  const ties = [...new Set(d.ties.map((t) => t.to))].filter((to) => to !== who && !n.flags[AWAY[to as StoryPerson] ?? ''])
    .map((to) => lastOf(d.ties.filter((t) => t.to === to), n, bond))
    .filter((t) => t !== undefined)
    .map((t) => ({ id: t.to, ...faceOf(t.to), text: t.text }));
  const changed = d.changed.filter((x) => x.when?.(n) ?? true).map((x) => x.text);
  return {
    ...(want ? { want: { text: want.text, state: want.state ?? 'open' } } : {}),
    ...(fear || unsaid(n, d, bond) ? { fear: fear?.text ?? null } : {}),
    // Somebody who has gone does not talk to the others every day.
    ...(ties.length > 0 && !away ? { ties } : {}),
    ...(changed.length > 0 ? { changed } : {}),
  };
}

function faceOf(id: string): { name: string; portrait: string | null } {
  return isStoryPerson(id) ? { name: STORY_CAST[id].name, portrait: STORY_CAST[id].portrait }
    : { name: FAR_PEOPLE.find((p) => p.id === id)!.name, portrait: null };
}

function toldThis(s: CareerState, who: StoryPerson): Partial<CharacterView> {
  const today = aimToday(s);
  if (!today || today.aim.by !== who) return {};
  const now = today.now.charAt(0).toUpperCase() + today.now.slice(1);
  return { told: { text: `You said that you would ${today.aim.text}. ${now}.`.replace(/\.\.(?!\.)/g, '.'), met: today.met } };
}

function far(n: NarrativeState, p: FarPerson): CharacterView {
  return {
    id: p.id, kind: 'paddock', name: p.name, role: p.role(n), portrait: null,
    line: p.line(n), bio: open(p.bio, n, 100), traits: [...p.traits],
    relationship: null, mood: p.mood(n),
    moments: sharedWith(n, p.id, p.named),
    ...deeper(n, DEPTH[p.id as 'pia' | 'ada'], p.id, 100, false),
  };
}

// ---------------------------------------------------------------------------
// The people who run teams
// ---------------------------------------------------------------------------

const JUNIOR_TEAMS = (['F3', 'F2'] as const).flatMap((t) => REAL_ROSTER.tiers[t].teams.map((x) => x.id));

/** The same number for the same team in every career. */
function placeOf(teamId: string): number {
  const i = JUNIOR_TEAMS.indexOf(teamId);
  if (i >= 0) return i;
  let h = 7;
  for (const c of teamId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function principal(s: CareerState, teamId: string): CharacterView | null {
  const team = findTeam(s.world, teamId);
  if (!team || s.team?.teamId === teamId) return null;
  const n = s.narrative;
  const id = 'principal:' + teamId;
  const who = principalFor(teamId);
  const mine = teamId === s.teamId;
  const met = mine || n.bonds?.[id] !== undefined;
  const trust = met ? Math.round(mine ? n.trust ?? 50 : bondOf(n, id)) : null;
  const p = PRINCIPALS[teamId];
  const k = placeOf(teamId);
  const bio = p ? p.bio : [
    `Before racing, ${who.firstName} ${JUNIOR_PASTS[k % JUNIOR_PASTS.length]}`,
    JUNIOR_WAYS[k % JUNIOR_WAYS.length],
    JUNIOR_HOPES[k % JUNIOR_HOPES.length],
  ];
  const opened = 1 + (trust !== null && trust >= 58 ? 1 : 0) + (trust !== null && trust >= 74 ? 1 : 0);
  const promised = n.preContract === teamId || n.seatPromise === teamId;
  return {
    id, kind: mine ? 'team' : 'paddock', name: fullName(who),
    role: 'Team principal, ' + team.shortName, teamId, portrait: id,
    ...(p ? { age: p.age + yearsIn(s) } : {}),
    ...(who.nationality ? { from: who.nationality } : {}),
    line: p ? p.line : `Runs ${team.shortName} in ${TIER_CAR[team.tier].shortName}.`,
    bio: bio.slice(0, opened),
    traits: p ? [...p.traits] : [...JUNIOR_WORDS[k % JUNIOR_WORDS.length]],
    relationship: trust,
    mood: promised ? 'Has promised you a seat for next season.'
      : mine ? read(BOSS_MOODS, trust!)
        : trust === null ? 'You have not met properly yet.'
          : trust >= 60 ? 'You left on good terms. The door is open.'
            : trust >= 40 ? 'You used to work together. You still say hello.' : 'You did not part as friends.',
    moments: sharedWith(n, id),
  };
}

/** Bosses worth knowing about: the ones you know, the ones who want you, and the ones who are winning. */
function paddockTeams(s: CareerState): string[] {
  const n = s.narrative;
  const known = Object.keys(n.bonds ?? {}).filter((id) => id.startsWith('principal:')).map((id) => id.slice(10));
  const wanted = [n.preContract, n.seatPromise].filter((id): id is string => !!id);
  const points = Object.entries(s.season.tiers[s.tier].constructorPoints).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const suitor = s.tier === 'F2' ? [f1Suitor(s)] : [];
  return [...new Set([...wanted, ...known.slice(-3), ...suitor, ...points.filter((id) => id !== s.teamId).slice(0, 3)])];
}

// ---------------------------------------------------------------------------
// Drivers
// ---------------------------------------------------------------------------

const ON_THE_ENTRY_LIST = new Set(TIER_ORDER.flatMap((t) => REAL_ROSTER.tiers[t].drivers.map((d) => d.id)));

/** The three at the top of the player's championship, and whoever leads Formula 1. */
function notableDrivers(s: CareerState): string[] {
  const top = (tier: 'F1' | 'F2' | 'F3', n: number): string[] =>
    sortedStandings(s.season.tiers[tier]).filter((e) => e.points > 0 && e.driverId !== s.playerDriverId)
      .slice(0, n).map((e) => e.driverId);
  const crossed = Object.keys(s.narrative.bonds ?? {}).filter((id) => {
    const d = findDriver(s.world, id);
    return d !== undefined && !d.retired;
  });
  return [...new Set([...top(s.tier, 3), ...(s.tier === 'F1' ? [] : top('F1', 1)), ...crossed.slice(-3)])];
}

const figure = (n: number, one: string): string => n + ' ' + (n === 1 ? one : one + 's');

/**
 * A driver, from the results.
 *
 * Many of these names belong to real people. Every word about one of them comes
 * out of the simulation: a table, a race, a rating. No history, no opinion, no
 * character. Only a driver the game made up is given anything more than that.
 */
function driver(career: Career, d: WorldDriver | null | undefined): CharacterView | null {
  if (!d) return null;
  const s = career.state;
  const n = s.narrative;
  const series = TIER_CAR[d.tier].shortName;
  const seated = !d.reserve && !d.retired && d.teamId !== '';
  const team = seated ? findTeam(s.world, d.teamId) : undefined;
  const mate = career.teammate()?.id === d.id;
  const rivalry = n.rivalries.find((r) => r.driverId === d.id);
  const rival = mainRival(s)?.driverId === d.id;

  const tier = tierRacedBy(s, d.id);
  const table = tier ? sortedStandings(s.season.tiers[tier]) : [];
  const at = table.findIndex((e) => e.driverId === d.id) + 1;
  const now = table[at - 1];
  const raced = tier !== null && s.season.tiers[tier].results.length > 0;
  const mine = tier === s.tier ? table.find((e) => e.driverId === s.playerDriverId) : undefined;

  const bio: string[] = [];
  const last = d.lastName;
  bio.push(d.retired ? `${last} does not race any more.`
    : !team ? `${last} has no race seat this season.`
      : `${last} races for ${team.shortName} in ${series}, with the number ${d.raceNumber}`
        + (now && raced ? `, and has ${figure(now.points, 'point')} this season.` : '.'));

  const field = raceSeats(s.world, d.tier);
  const style = drivingProfile(d, field.length > 0 ? field : s.world.tiers[d.tier].drivers);
  if (!d.retired) bio.push(style.text);

  const h = headToHead(s, d.id);
  if (h.you + h.them > 0) {
    bio.push(`You have both finished the same race ${h.you + h.them === 1 ? 'once' : figure(h.you + h.them, 'time')}. `
      + (h.you === h.them ? 'It is level.' : `You were ahead ${h.you === 0 ? 'in none of them' : 'in ' + h.you}, and ${last} was ahead ${h.them === 0 ? 'in none' : 'in ' + h.them}.`));
  }
  if (mine && now && raced && (mate || rival)) {
    const gap = Math.abs(mine.points - now.points);
    bio.push(gap === 0 ? 'There is nothing between you in the championship.'
      : `In the championship ${mine.points > now.points ? `you are ${figure(gap, 'point')} ahead of ${last}` : `${last} is ${figure(gap, 'point')} ahead of you`}.`);
  }
  const all = totalsOf(s, d.id);
  const titles = titlesOf(s, d.id);
  if (seasonsOf(s, d.id).length > 1 && all.podiums > 0) {
    bio.push(`Since your career began: ${all.wins > 0 ? figure(all.wins, 'win') + ' and ' : ''}${figure(all.podiums, 'podium')}`
      + (titles.length > 0 ? `, and champion of ${titles.map((t) => `${TIER_CAR[t.tier].shortName} in ${t.year}`).join(' and ')}.` : '.'));
  }
  if (!ON_THE_ENTRY_LIST.has(d.id)) bio.push(MADE_UP_DRIVERS[placeOf(d.id) % MADE_UP_DRIVERS.length]);

  const bond = n.bonds?.[d.id];
  const heat = rivalry?.heat ?? 0;
  // A rivalry can be friendly. It takes an answer to make it so, or to stop it being so.
  const close = mate || rival || bond !== undefined
    ? Math.max(0, Math.min(100, Math.round(bondOf(n, d.id) - Math.max(0, heat - 40) * 0.4))) : null;
  return {
    id: d.id, kind: mate ? 'team' : rival ? 'rival' : 'paddock',
    name: d.firstName + ' ' + last,
    role: mate ? 'Your teammate' : rival ? 'Your rival' : `${series} driver`,
    ...(team ? { teamId: team.id } : {}),
    portrait: null, age: d.age, from: nationOf(d.nationality).name,
    line: d.retired ? 'No longer racing.' : !team ? `Looking for a seat in ${series}.`
      : !raced || at === 0 ? `Races for ${team.shortName} in ${series}.`
        : at === 1 ? `Leads ${series} for ${team.shortName}.` : `${figureOf(at)} in ${series} for ${team.shortName}.`,
    // "Jr." at the end of a sentence has its full stop already.
    bio: bio.map((p) => p.replace(/\.\.$/, '.')), traits: style.strengths.map((x) => x.label),
    relationship: close,
    mood: moodOf(career, d, mate, rival, h.seasonYou, h.seasonThem, close),
    moments: sharedWith(n, d.id),
  };
}

const figureOf = (at: number): string => {
  const w = ordinal(at);
  return w[0].toUpperCase() + w.slice(1);
};

/** How it stands on the road. Nobody real is given a feeling about it. */
function moodOf(
  career: Career, d: WorldDriver, mate: boolean, rival: boolean, you: number, them: number, close: number | null,
): string {
  const races = you + them;
  const score = races === 0 ? 'You have not finished a race together yet this season.'
    : you === them ? `Level this season, after ${count(races, 'race')}.`
      : you > them ? `You are ahead this season, ${you} to ${them}.` : `${d.lastName} is ahead this season, ${them} to ${you}.`;
  if (mate) return score;
  if (!rival) {
    if (races > 0) return score;
    if (d.tier === career.state.tier) return 'You have not raced each other this season.';
    const at = sortedStandings(career.state.season.tiers[d.tier]).findIndex((e) => e.driverId === d.id && e.points > 0) + 1;
    const series = TIER_CAR[d.tier].shortName;
    return at === 1 ? `Leads ${series}.` : at > 1 ? `${figureOf(at)} in ${series}.` : `Races in ${series}.`;
  }
  return score + (close !== null && close >= 65 ? ' The two garages get on.' : '');
}
