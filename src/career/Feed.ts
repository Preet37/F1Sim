import type { Career } from './Career';
import type { CareerState } from './CareerState';
import { FEED_POSTS } from './FeedPosts';
import { MOMENTS, MY_EFFECTS, type Moment, type MyTone } from './FeedMine';
import { inner } from './Newsroom';
import { airedThisSeason, loudest, saidLast, type Said } from './Said';
import { roundPoints, type RoundResult } from './Season';
import { count, ordinal, storyFacts, type StoryFacts } from './story/facts';
import { clamp } from '../core/MathUtils';
import { getCircuit } from '../data/tracks/circuits';
import type { Watched } from './RaceNotes';

/**
 * THE PHONE.
 *
 * Eight accounts that watch the player's races, each with one thing on its
 * mind, and one post of the player's own before every race.
 *
 * All eight are made up and stay made up. The drivers and teams on the grid may
 * be real, so none of them has an account here, and the post from the garage
 * comes from the people who push the player's own car.
 *
 * A post is a line and the facts that have to be true for it. The facts are
 * worked out from the race that was run, so nobody posts about a thing that did
 * not happen, and `probe:media` works every one of them out again by itself.
 */

export type AccountId = 'watch' | 'nan' | 'gossip' | 'karts' | 'class' | 'wrong' | 'garage' | 'photo';

export interface Account {
  name: (s: CareerState) => string;
  about: string;
  /** Two letters and a colour, in place of a face. */
  mark: string;
  tint: string;
}

export const ACCOUNTS: Record<AccountId, Account> = {
  watch: { name: () => 'Stationary Times', about: 'Pit stops. Nothing else.', mark: 'ST', tint: '#5b7fa6' },
  nan: { name: (s) => `The ${s.player.lastName} Fan Club`, about: 'Run by Maureen, a nan.', mark: 'M', tint: '#b8618a' },
  gossip: { name: () => 'Overheard by the Tyres', about: 'Gossip. All of it true, sadly.', mark: '!?', tint: '#c98a2b' },
  karts: { name: () => 'Walt\'s Kart Club', about: 'Open on Saturdays. Bring gloves.', mark: 'W', tint: '#5e8f57' },
  class: { name: () => 'Class 4B', about: 'We drew the car.', mark: '4B', tint: '#d0713a' },
  wrong: { name: () => 'Called It, Since 2009', about: 'Every race. Every time.', mark: '09', tint: '#7d6bb0' },
  garage: { name: (s) => (s.team ? 'Your garage' : `The garage of car ${s.player.raceNumber}`), about: 'Kept by the people who push it.', mark: '#', tint: '#8a94a0' },
  photo: { name: () => 'One Frame', about: 'Pictures. A little out of focus.', mark: 'O', tint: '#47808a' },
};

/** What a photographer had in front of the camera. */
export type Picture = 'garage' | 'paddock' | 'pitwall' | 'press' | 'circuit';

export interface FeedPost {
  id: string;
  who: AccountId;
  /** Every one of these has to be true, by its name in `FACTS`. One with a ! in front has to be false. */
  on: string;
  text: string;
  picture?: Picture;
}

/** A post as it is kept, with its words filled in. */
export interface Posted { id: string; who: AccountId; text: string; picture?: Picture }

/** What the player posted before a race. */
export interface MyPost {
  /** The season and the round it was for. */
  at: string;
  moment: string;
  pick: number;
  tone: MyTone;
  text: string;
}

export interface Feed { at: string; circuit: string; posts: Posted[] }

/** Everything a post can be about. */
export interface FeedFacts extends StoryFacts {
  race: RoundResult;
  start: number;
  points: number;
  heard: Said[];
  loud: Said | undefined;
  mine: MyPost | null;
  /** Missing for a race that the player did not drive. */
  seen: Watched | undefined;
}

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four'];
const say = (n: number): string => NUMBER[n] ?? String(n);

/** Seconds in the box that a person with a stopwatch would talk about. */
export const QUICK_STOP_S = 2.6, SLOW_STOP_S = 4;
/** Letters on the phone after which eight posts are plenty. */
const ENOUGH_TO_READ = 760;
/** Places won or lost that somebody would count. */
export const MANY_PLACES = 4;

const gained = (f: FeedFacts): number => (f.at > 0 && f.start > 0 ? f.start - f.at : 0);
const lastThree = (f: FeedFacts): boolean => f.scored.length >= 3;
const filmed = (f: StoryFacts): boolean => {
  const film = f.n.arcs?.film;
  return !!film && !film.last.startsWith('film-last') && f.n.answers?.['film-question']?.[0] !== 2 && film.began === f.s.season.year;
};

export const FACTS: Record<string, (f: FeedFacts) => boolean> = {
  finished: (f) => f.at > 0,
  won: (f) => f.at === 1,
  podium: (f) => f.at === 2 || f.at === 3,
  points: (f) => f.at > 3 && f.at <= 10,
  blank: (f) => f.at > 10 && f.points === 0,
  last: (f) => f.at > 1 && f.at === f.race.order.length - f.race.retired.length - (f.race.disqualified?.length ?? 0),
  out: (f) => f.race.retired.includes(f.s.playerDriverId) && !f.race.engineBroke,
  engine: (f) => f.race.retired.includes(f.s.playerDriverId) && f.race.engineBroke === true,
  dsq: (f) => (f.race.disqualified ?? []).includes(f.s.playerDriverId),
  // Where the race began and where it ended.
  known: (f) => f.start > 0,
  gained: (f) => gained(f) >= MANY_PLACES,
  lost: (f) => gained(f) <= -MANY_PLACES,
  same: (f) => f.at > 0 && f.start === f.at,
  pole: (f) => f.start === 1,
  fastest: (f) => f.race.fastestLapDriverId === f.s.playerDriverId,
  wet: (f) => f.race.wetRace,
  dry: (f) => !f.race.wetRace,
  sprint: (f) => !!f.race.sprint,
  f3: (f) => f.s.tier === 'F3',
  // Firsts, and the season.
  firstRace: (f) => f.seasonNo === 1 && f.form.length === 1,
  firstWin: (f) => f.at === 1 && f.me?.wins === 1 && !f.n.flags['won-' + f.s.tier] && f.s.season.tiers[f.s.tier].results.filter((r) => r.order[0] === f.s.playerDriverId).length === 1,
  firstPoints: (f) => f.points > 0 && !f.scored.slice(0, -1).includes(true) && !f.s.history.some((h) => h.playerPoints > 0),
  opener: (f) => f.form.length === 1,
  finale: (f) => f.left === 0,
  half: (f) => f.form.length === Math.ceil((f.form.length + f.left) / 2),
  leads: (f) => f.table === 1 && f.form.length >= 2,
  bottom: (f) => f.form.length >= 3 && f.table === f.s.season.tiers[f.s.tier].standings.length,
  run3: (f) => lastThree(f) && f.scored.slice(-3).every(Boolean),
  dry3: (f) => lastThree(f) && f.scored.slice(-3).every((x) => !x),
  outAgain: (f) => f.outRun >= 2,
  home: (f) => getCircuit(f.race.circuitId).country === f.s.player.nationality,
  // The other car.
  beatMate: (f) => f.at > 0 && f.mateAt > 0 && f.at < f.mateAt,
  lostMate: (f) => f.at > 0 && f.mateAt > 0 && f.at > f.mateAt,
  // What only somebody who was there can know.
  stop: (f) => (f.seen?.stops.length ?? 0) > 0,
  quick: (f) => Math.min(...(f.seen?.stops ?? [])) < QUICK_STOP_S,
  slow: (f) => (f.seen?.stops.length ?? 0) > 0 && Math.max(...f.seen!.stops) >= SLOW_STOP_S,
  nostop: (f) => f.at > 0 && f.seen?.serviced === 0,
  unseen: (f) => !f.seen,
  hit: (f) => (f.seen?.hits ?? 0) > 0,
  clean: (f) => f.at > 0 && f.seen?.hits === 0,
  // What was said.
  hot: (f) => f.loud?.tone === 'hot',
  quiet: (f) => f.heard.length === 0,
  thanked: (f) => f.heard.some((q) => q.kind === 'crew'),
  blamed: (f) => f.heard.some((q) => q.kind === 'blame'),
  joked: (f) => f.heard.some((q) => q.kind === 'joke'),
  promised: (f) => f.heard.some((q) => q.kind === 'promise'),
  posted: (f) => f.mine !== null,
  minekind: (f) => f.mine?.tone === 'kind',
  minefunny: (f) => f.mine?.tone === 'funny',
  minetrouble: (f) => f.mine?.tone === 'trouble',
  // Who else is about.
  owen: (f) => !f.n.flags['ines-away'],
  club: (f) => !f.n.flags['club-lost'],
  owner: (f) => !!f.s.team,
  filmed,
};

/** How much people talk about a thing. Anything not here is worth 2. */
const LOUDNESS: Record<string, number> = {
  finished: 0, known: 0, owen: 0, club: 0, dry: 0, unseen: 0, f3: 0, blank: 1, clean: 1, posted: 1, quiet: 1, nostop: 1,
  won: 6, podium: 5, out: 6, engine: 7, dsq: 8, firstWin: 9, firstPoints: 8, firstRace: 5, hot: 6, blamed: 4, thanked: 4,
  promised: 3, finale: 6, opener: 5, hit: 5, slow: 5, quick: 4, gained: 4, lost: 4, last: 5, home: 5, wet: 4, minetrouble: 4,
  minekind: 3, minefunny: 3, pole: 4, leads: 4, run3: 4, dry3: 4, outAgain: 5, filmed: 3, stop: 3,
};

const names = (on: string): string[] => on.split(' ').filter(Boolean);
export const holdsFor = (on: string, f: FeedFacts): boolean => names(on).every((k) => {
  const no = k.startsWith('!'), fact = FACTS[no ? k.slice(1) : k];
  if (!fact) throw new Error('Unknown fact in the feed: ' + k);
  return fact(f) !== no;
});
const loudness = (on: string): number => names(on).reduce((a, k) => a + (k.startsWith('!') ? 0 : LOUDNESS[k] ?? 2), 0);

function wordsFor(f: FeedFacts): Record<string, string> {
  const stops = f.seen?.stops ?? [], gain = gained(f);
  const slow = Math.max(0, ...stops), quick = Math.min(...stops);
  const next = f.left > 0 ? getCircuit(f.career.currentCircuitId).name : '';
  const field = f.race.order.length;
  return {
    ...f.words,
    num: String(f.s.player.raceNumber),
    start: f.start > 0 ? ordinal(f.start) : '',
    gain: gain > 0 ? say(gain) : '', loss: gain < 0 ? say(-gain) : '',
    field: say(field), behind: f.at > 0 ? say(field - f.at) : '',
    pts: f.points > 0 ? count(f.points, 'point') : '',
    circuit: getCircuit(f.race.circuitId).name, next,
    round: say(f.form.length), times: count(f.form.length, 'time'),
    // One number for the stop: the one that somebody would talk about.
    stop: stops.length > 0 ? (slow >= SLOW_STOP_S ? slow : quick).toFixed(1) : '',
    said: f.loud ? inner(f.loud.text) : '', mine: f.mine ? inner(f.mine.text) : '',
  };
}

const HOLE = /\{(\w+)\}/g;
const complete = (t: string, w: Record<string, string>): boolean => [...t.matchAll(HOLE)].every((m) => !!w[m[1]]);
const fill = (t: string, w: Record<string, string>): string => {
  // A number in words is not always at the front of its sentence, and sometimes it is.
  return t.replace(HOLE, (_, k: string) => w[k]).replace(/(^|[.!?] )([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
};

const stamp = (s: CareerState, rounds: number): string => s.season.year + '-' + s.tier + '-' + rounds;

/** What is true for the posts after the last race, or null when there has not been one. */
export function feedFacts(career: Career): FeedFacts | null {
  const s = career.state, results = s.season.tiers[s.tier].results;
  const race = results[results.length - 1];
  if (!race) return null;
  const me = s.playerDriverId;
  const field = s.world.tiers[s.tier].drivers.filter((d) => d.id !== me).map((d) => d.lastName);
  const heard = saidLast(s);
  const { mine, watched } = s.narrative;
  return {
    ...storyFacts(career, 'post', race), race,
    start: (race.grid?.indexOf(me) ?? -1) + 1,
    points: roundPoints(s.tier, race, me),
    heard,
    // Words that name another driver stay in the room.
    loud: loudest(heard.filter((q) => !field.some((n) => q.text.includes(n)))),
    mine: mine?.at === stamp(s, results.length - 1) ? mine : null,
    seen: race.driven && watched?.at === stamp(s, results.length) ? watched : undefined,
  };
}

/** Eight to ten, as somebody would find them on Sunday night. */
export function postsAfter(career: Career): Posted[] {
  const f = feedFacts(career);
  if (!f) return [];
  const rng = career.chance('phone');
  const used = new Set(airedThisSeason(f.s));
  const w = wordsFor(f);
  const pool = FEED_POSTS.filter((p) => !used.has(p.id) && holdsFor(p.on, f) && complete(p.text, w) && (p.who !== 'karts' || FACTS.club(f)))
    .map((p) => ({ p, worth: (2 + loudness(p.on)) * (0.3 + 1.4 * rng.next()) }))
    .sort((a, b) => b.worth - a.worth);
  const wanted = 8 + Math.floor(rng.next() * 3);
  const out: typeof pool = [];
  // Everybody once before anybody twice, and nobody three times. The more people
  // have already said a thing, the less anybody else wants to say it as well.
  const said = (on: string): number => out.filter((x) => names(x.p.on).some((k) => (LOUDNESS[k] ?? 2) > 0 && names(on).includes(k))).length;
  for (let turn = 1; turn <= 3; turn++) {
    for (;;) {
      const open = pool.filter((x) => !out.includes(x) && out.filter((y) => y.p.who === x.p.who).length < turn);
      // Eight long ones fill a small screen. Nobody should have to scroll for a ninth.
      const long = out.length >= 8 && out.reduce((n, x) => n + fill(x.p.text, w).length, 0) > ENOUGH_TO_READ;
      if (out.length >= wanted || long || open.length === 0) break;
      const now = (x: (typeof pool)[number]): number => x.worth * 0.5 ** said(x.p.on);
      out.push(open.reduce((a, b) => (now(b) > now(a) ? b : a)));
    }
  }
  // The loudest is first, and nobody posts twice in a row.
  const order = out.sort((a, b) => b.worth - a.worth);
  for (let tries = 0; tries < 60; tries++) {
    for (let i = order.length - 1; i > 1; i--) {
      const k = 1 + Math.floor(rng.next() * i);
      [order[i], order[k]] = [order[k], order[i]];
    }
    if (order.every((x, i) => i === 0 || order[i - 1].p.who !== x.p.who)) break;
  }
  return order.map(({ p }) => ({ id: p.id, who: p.who, text: fill(p.text, w), ...(p.picture ? { picture: p.picture } : {}) }));
}

/** The posts after the last race. Written once, and the same whenever the phone is picked up again. */
export function feedOf(career: Career): Feed | null {
  const s = career.state, n = s.narrative;
  const results = s.season.tiers[s.tier].results;
  if (results.length === 0) return null;
  const at = stamp(s, results.length);
  if (n.feed?.at === at) return n.feed;
  const posts = postsAfter(career);
  airedThisSeason(s).push(...posts.map((p) => p.id));
  n.feed = { at, circuit: results[results.length - 1].circuitId, posts };
  return n.feed;
}

/** Keeps what was seen of a race that the player drove. */
export function keepWatched(s: CareerState, seen: Watched): void {
  s.narrative.watched = { at: stamp(s, s.season.tiers[s.tier].results.length), ...seen };
}

/** A save can be edited, or be from a build with an account that this one does not have. */
export function isFeed(x: unknown): x is Feed {
  const f = x as Feed | null;
  return typeof f === 'object' && f !== null && typeof f.at === 'string' && typeof f.circuit === 'string' && Array.isArray(f.posts)
    && f.posts.every((p) => p !== null && typeof p === 'object' && typeof p.id === 'string' && typeof p.text === 'string' && p.who in ACCOUNTS);
}

export function isMyPost(x: unknown): x is MyPost {
  const m = x as MyPost | null;
  return typeof m === 'object' && m !== null && typeof m.at === 'string' && typeof m.text === 'string'
    && m.tone in MY_EFFECTS && !!momentById(m.moment)?.choices[m.pick];
}

// --- The player's own post ------------------------------------------------

const before = (career: Career): string => stamp(career.state, career.state.season.tiers[career.state.tier].results.length);

/** What the player has posted for the race to come, if they have. */
export function myPost(career: Career): MyPost | null {
  const mine = career.state.narrative.mine;
  return !career.seasonComplete && mine?.at === before(career) ? mine : null;
}

export function momentById(id: string): Moment | undefined { return MOMENTS.find((m) => m.id === id); }

/** The three things that could be posted before the next race. */
export function myMoment(career: Career): Moment | null {
  if (career.seasonComplete || myPost(career)) return null;
  const s = career.state;
  const results = s.season.tiers[s.tier].results;
  const f = storyFacts(career, 'pre');
  const race = results[results.length - 1];
  const used = new Set(airedThisSeason(s));
  const today = {
    circuit: career.currentCircuitId,
    home: getCircuit(career.currentCircuitId).country === s.player.nationality,
    rain: getCircuit(career.currentCircuitId).rainChance >= 0.35,
    opener: !race, finale: career.calendar.length - career.round === 1,
    sprint: career.sprintToCome,
    won: f.form[f.form.length - 1] === 1,
    podium: [2, 3].includes(f.form[f.form.length - 1]),
    out: !!race && race.retired.includes(s.playerDriverId),
    last: !!race && f.form[f.form.length - 1] > 1
      && f.form[f.form.length - 1] === race.order.length - race.retired.length - (race.disqualified?.length ?? 0),
    leads: f.table === 1 && results.length >= 2,
    filmed: filmed(f),
  };
  const fits = MOMENTS.filter((m) => !used.has('me-' + m.id) && m.when(today));
  if (fits.length === 0) return null;
  // What has just happened is worth more than where the race is, and both more than nothing much.
  const rng = career.chance('my post');
  let roll = rng.next() * fits.reduce((a, m) => a + 4 ** m.worth, 0);
  return fits.find((m) => (roll -= 4 ** m.worth) <= 0) ?? fits[0];
}

/** Who answers the player's post, with their words filled in. */
export function answersTo(s: CareerState, mine: MyPost): Posted[] {
  const choice = momentById(mine.moment)?.choices[mine.pick];
  return (choice?.answers ?? []).filter(([who]) => who !== 'karts' || !s.narrative.flags['club-lost'])
    .map(([who, text], i) => ({ id: mine.moment + '-' + i, who, text: text.replace('{first}', s.player.firstName) }));
}

/** Posts one of the three. It can be done once before each race, and not taken back. */
export function postMine(career: Career, pick: number): MyPost | null {
  const s = career.state, moment = myMoment(career), choice = moment?.choices[pick];
  if (!moment || !choice || myPost(career)) return null;
  const { effects, backer } = MY_EFFECTS[choice.tone];
  career.applyPressEffects(effects);
  // The person who pays reads everything, and only counts once they have been met.
  const bonds = s.narrative.bonds;
  if (bonds?.backer !== undefined) bonds.backer = clamp(bonds.backer + backer, 0, 100);
  airedThisSeason(s).push('me-' + moment.id);
  s.narrative.mine = { at: before(career), moment: moment.id, pick, tone: choice.tone, text: choice.text };
  return s.narrative.mine;
}
