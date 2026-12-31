import { clamp, clamp01, Rng } from '../core/MathUtils';
import { fullName, personFor, principalFor } from '../ui/people/Cast';
import type { Career } from './Career';
import type { ArcState, NarrativeState } from './CareerState';
import { JUNIOR_SEASONS, expectedFinish } from './Goals';
import { sprintPoints, type RoundResult } from './Season';
import { emptyUpgrades, findDriver, findTeam, UPGRADE_LIMIT, type TeamUpgrades } from './World';
import { SCENES } from './story';
import { inner } from './Newsroom';
import { atCircuit } from './PressRoom';
import { loudest, saidLast, type Said, type SaidKind } from './Said';
import { editOf, tapeFor, type TapeFrame } from './Tape';
import { aimOn, aimWords } from './story/aim';
import { betterTeam, placeIn, storyFacts, WINTER, type Parted, type StoryFacts } from './story/facts';
import { slipsFor, type Slip } from './story/sheet';
import { AWAY, isStoryPerson, STORY_CAST, type StoryPerson } from './story/people';
import {
  ARCS, GUESTS, PERSON_ARCS,
  type ArcId, type CareerEvent, type Effects, type Phase, type Place, type SilentId, type SpeakerId, type When,
} from './story/types';

/**
 * The people in the paddock, talking to the player between races.
 *
 * WHAT A SCREEN CALLS, all of it on `Career`:
 *
 *   storyMoment('opening')       before the first race of a season
 *   storyMoment('pre')           on the way to a race weekend
 *   storyMoment('post', result)  after a race has been recorded
 *   storyMoment('closing')       after the last race, before the seat offers
 *   answerStory(moment, index)   what the player said; then save
 *
 * Each returns a `StoryMoment` to draw, or null for "nobody wants anything".
 * They can be called as often as a screen likes: nothing changes until an
 * answer is given, and the same moment comes back until then. There is always
 * one opening and one closing scene a season. A screen that never asks for the
 * opening gets it from the first `pre`.
 *
 * The scenes are data, in `story/`. A story that runs over several scenes is an
 * arc: `narrative.arcs` holds which scene it is at and what was answered, and a
 * scene's `after` says which ones it can follow. `probe:story` walks every one.
 *
 * The rival and the teammate can be real people. They are never a speaker and
 * never quoted: somebody made up tells the player what happened, and an answer
 * reaches them through `others`.
 */

export type { CareerEvent, Effects, EventChoice, Phase, Place, SilentId, SpeakerId, When } from './story/types';
export { STORY_CAST } from './story/people';
export { ARCS } from './story/types';

/** One line about what an answer did, for the screen. */
export interface EffectNote { label: string; good: boolean }

/** An event with the names filled in and somebody to say it. */
export interface StoryMoment {
  event: CareerEvent;
  phase: Phase;
  title: string;
  text: string;
  choices: { text: string; hint?: string }[];
  /** The names and numbers behind what is said. */
  slips: Slip[];
  speaker: {
    id: SpeakerId; personId: string; name: string; role: string; teamId?: string;
    /** Who it is on the profile pages: the id `characterOf` takes. */
    characterId: string;
    /** What `personPicture` takes. */
    portrait: string;
  };
  /** Where it happens, when that is not where this person usually talks. */
  place?: Place;
  /** Which story it belongs to, and how far in. */
  arc?: { id: ArcId; name: string; scene: number };
  /** What the player did last time, for a line above a scene that follows from it. */
  recap?: string;
  /** What the player told a reporter, word for word, when that is what the scene is about. */
  said?: string;
  /** A piece of film that is shown before anybody speaks. */
  tape?: TapeFrame[];
}

/** Races between two scenes of the same story, unless a scene says otherwise. */
const ARC_DELAY = 2;
/** Stories going at once. More than this and none of them is followed. */
const OPEN_ARCS = 2;
/** Races of peace after one of `GUESTS` has ended, and how long their next scene waits for a weekend of peace. */
const GUEST_REST = 10, GUEST_WAIT = 4;
/** Who comes first, by where the player began. Nell and Mara both drive a simulator, so there is somebody else between them. */
const GUEST_ORDER: Readonly<Record<string, readonly ArcId[]>> = {
  karting: ['night', 'jet', 'clicks', 'letters'], late: ['clicks', 'letters', 'night', 'jet'],
  mechanic: ['night', 'letters', 'clicks', 'jet'], simracer: ['clicks', 'jet', 'night', 'letters'],
};
/** Two of the beginnings have a first season that is full already. */
const GUEST_FROM: Readonly<Record<string, number>> = { late: 2, mechanic: 2 };
/** While one of them is telling a story, everybody else has less to say. */
const HUSH = 0.2;
/** How likely a one-off is, by races since anybody last spoke. */
const CHATTER = { pre: [0, 0, 0.2, 0.6], post: [0, 0, 0.05, 0.12] } as const;
/** The chance of a word after a race that went a way it may never go again. */
const RARE = 0.25;
/** The chance that somebody comes back to what the player told a reporter, and a long story waits a race for it. */
const ECHO = 0.45;
/** ...or of the next scene of somebody from outside, who can wait a race. What was said on Sunday cannot. */
const ECHO_GUEST = 0.28;
/** The chance of an answer that has to come at the very next race. */
const AT_ONCE = 0.25;
/** The chance of a word about the circuit, for as long as it has not been said. */
const HERE = 0.07;
/** And the chance of something that is only true today, and has not been said before. */
const TODAY = 0.2;
/** The chance that something small and new goes ahead of the next part of a long story. */
const FRESH = 0.09;
/** Seasons before a story about a teammate or a rival can start with somebody new. */
const PERSON_REST = 3;
/** Seasons before a one-off conversation can come round again. */
const REPEAT_REST = 3;

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

const list = (v: string | string[]): string[] => (Array.isArray(v) ? v : [v]);
const run = (form: readonly number[], n: number, ok: (p: number) => boolean): boolean =>
  form.length >= n && form.slice(-n).every(ok);

const dry = (scored: readonly boolean[], n: number): boolean => scored.length >= n && !scored.slice(-n).includes(true);

/** Countries with a race that a nervous driver can get to from Scotland, with a boat in the middle or without. */
const BY_ROAD: ReadonlySet<string> = new Set(['United Kingdom', 'Belgium', 'Netherlands', 'France', 'Monaco', 'Italy', 'Austria', 'Hungary', 'Germany', 'Spain', 'Portugal']);

type Test<K extends keyof When> = (v: NonNullable<When[K]>, f: StoryFacts, ev: CareerEvent) => boolean;

/** One line for every condition a scene can have. */
export const CONDITIONS: { [K in keyof Required<When>]: Test<K> } = {
  mode: (v, f) => f.s.mode === v,
  tiers: (v, f) => v.includes(f.s.tier),
  minRound: (v, f) => f.round >= v,
  maxRound: (v, f) => f.round <= v,
  minLeft: (v, f) => f.left >= v,
  maxLeft: (v, f) => f.left <= v,
  maxPosition: (v, f) => f.table > 0 && f.table <= v && (f.me?.points ?? 0) > 0,
  minPosition: (v, f) => f.table >= v,
  minRivalry: (v, f) => (f.rival?.r.heat ?? 0) >= v,
  maxRivalry: (v, f) => (f.rival?.r.heat ?? 0) <= v,
  minPressure: (v, f) => f.n.pressure >= v,
  minTrust: (v, f) => (f.n.trust ?? 50) >= v,
  maxTrust: (v, f) => (f.n.trust ?? 50) <= v,
  minFans: (v, f) => f.n.fanRating >= v,
  contractUp: (v, f) => (f.s.contractYears <= 1 && !f.n.preContract) === v,
  broke: (v, f) => (f.s.team !== null && f.s.team.cashUsd < 0) === v,
  minCash: (v, f) => (f.s.team?.cashUsd ?? 0) >= v,
  maxExpected: (v, f) => expectedFinish(f.s) <= v,
  circuit: (v, f) => f.circuitId === v,
  home: (v, f) => (f.words.country === f.s.player.nationality) === v,
  byRoad: (v, f) => BY_ROAD.has(f.words.country) === v,

  maxFinish: (v, f) => f.at > 0 && f.at <= v,
  minFinish: (v, f) => f.at >= v,
  finished: (v, f) => (f.at > 0) === v,
  sprint: (v, f) => f.career.sprintToCome === v,
  maxSprint: (v, f) => f.sprintAt > 0 && f.sprintAt <= v,
  sprintOut: (v, f) => (f.result?.sprint?.retired.includes(f.s.playerDriverId) ?? false) === v,
  retired: (v, f) => (f.result?.retired.includes(f.s.playerDriverId) ?? false) === v,
  wet: (v, f) => (f.at > 0 && f.result!.wetRace) === v,
  teammateAhead: (v, f) => (f.at > 0 && f.mateAt > 0 && f.mateAt < f.at) === v,
  // Only when both of them finished: nobody waits in a corridor to talk about an engine.
  beatRival: (v, f) => f.at > 0 && f.rivalAt > 0 && (f.rivalAt > f.at) === v,
  overExpected: (v, f) => f.at > 0 && f.expected - f.at >= v,
  underExpected: (v, f) => f.at > 0 && f.at - f.expected >= v,
  first: (v, f) => {
    const before = f.form.slice(0, -1);
    const n = f.n.flags;
    if (v === 'win') return f.at === 1 && !before.includes(1) && !n['won-' + f.s.tier];
    if (v === 'podium') return f.at > 1 && f.at <= 3 && !before.some((p) => p > 0 && p <= 3) && !n['podium-' + f.s.tier];
    return f.at > 3 && f.at <= 10 && !f.scored.slice(0, -1).includes(true)
      && !(f.result?.sprint && sprintPoints(f.s.tier, f.result.sprint, f.s.playerDriverId) > 0)
      && !f.s.history.some((h) => h.playerTier === f.s.tier && h.playerPoints > 0);
  },

  retiredLast: (v, f) => {
    const before = f.result ? f.form[f.form.length - 2] : f.form[f.form.length - 1];
    return (before === 0) === v;
  },
  // Exactly that many: the scenes say how many it was.
  winRun: (v, f) => run(f.form, v, (p) => p === 1) && f.form[f.form.length - 1 - v] !== 1,
  pointsRun: (v, f) => run(f.form, v, (p) => p > 0 && p <= 10),
  // A sprint counts: somebody with a point on Saturday has not had a dry weekend.
  dryRun: (v, f) => dry(f.scored, v),
  minWins: (v, f) => (f.me?.wins ?? 0) >= v,
  maxWins: (v, f) => (f.me?.wins ?? 0) <= v,
  minPodiums: (v, f) => (f.me?.podiums ?? 0) >= v,
  maxPodiums: (v, f) => (f.me?.podiums ?? 0) <= v,
  minDnfs: (v, f) => f.form.filter((p) => p === 0).length >= v,
  outRun: (v, f) => f.outRun === v,
  endedDry: (v, f) => f.at > 0 && f.at <= 10 && dry(f.scored.slice(0, -1), v),
  onTarget: (v, f) => (f.at > 0 && f.at === f.expected) === v,
  nearTarget: (v, f) => (f.at > 0 && Math.abs(f.at - f.expected) === 1) === v,
  scoredSince: (v, f) => Object.entries(v).every(([id, n]) => (scoredSince(f, id) ?? -1) >= n),
  notScoredSince: (v, f) => Object.entries(v).every(([id, n]) => (scoredSince(f, id) ?? n) < n),
  aimBy: (v, f) => f.aim?.by === v,
  aimMet: (v, f) => f.aim !== null && f.aim.met === v,
  aimAsked: (v, f) => (f.aim !== null) === v,
  halfway: (v, f) => (f.form.length > 0 && f.form.length >= f.left) === v,
  minMateLead: (v, f) => f.mateScore[0] - f.mateScore[1] >= v,
  maxMateLead: (v, f) => f.mateScore[0] - f.mateScore[1] <= v,
  minMeetings: (v, f) => f.rivalScore[0] + f.rivalScore[1] >= v,
  maxRivalGap: (v, f) => f.rivalGap <= v,
  aheadOfRival: (v, f) => f.rival !== null && f.rivalGap > 0 && !f.rivalAhead === v,

  minSeason: (v, f) => f.seasonNo >= v,
  maxSeason: (v, f) => f.seasonNo <= v,
  minAge: (v, f) => f.s.player.age >= v,
  hasWon: (v, f) => ((f.s.ratings?.record.wins ?? 0) > 0) === v,
  minCareerPodiums: (v, f) => (f.s.ratings?.record.podiums ?? 0) >= v,
  maxCareerPodiums: (v, f) => (f.s.ratings?.record.podiums ?? 0) <= v,
  maxCareerWins: (v, f) => (f.s.ratings?.record.wins ?? 0) <= v,
  titleAlive: (v, f) => (f.left > 0 && f.table > 0 && f.gap <= f.left * 25) === v,
  minTitles: (v, f) => (f.s.ratings?.record.titles ?? 0) >= v,
  maxTitles: (v, f) => (f.s.ratings?.record.titles ?? 0) <= v,
  lastMax: (v, f) => f.last !== null && f.last.playerPosition > 0 && f.last.playerPosition <= v,
  lastMin: (v, f) => f.last !== null && f.last.playerPosition >= v,
  newTeam: (v, f) => (f.last !== null && f.last.playerTeamId !== f.s.teamId) === v,
  newTier: (v, f) => (f.last?.playerTier !== f.s.tier) === v,
  mateGone: (v, f) => (f.n.cast?.oldmate !== undefined) === v,
  minCons: (v, f) => f.cons >= v,
  maxCons: (v, f) => f.cons > 0 && f.cons <= v,
  lastConsMax: (v, f) => f.lastCons > 0 && f.lastCons <= v,
  lastConsMin: (v, f) => f.lastCons >= v,
  origin: (v, f) => v.includes(f.n.origin ?? 'karting'),
  laterFor: (v, f) => f.seasonNo > 1 || !v.includes(f.n.origin ?? 'karting'),
  guest: (_v, f, ev) => {
    const arcs = f.n.arcs ?? {}, had = GUESTS.flatMap((arc) => arcs[arc] ?? []), own = f.s.team !== null;
    // An owner only meets the one who drives them to the track.
    const next = own ? 'jet' : (GUEST_ORDER[f.n.origin ?? 'karting'] ?? GUEST_ORDER.karting).find((arc) => !arcs[arc]);
    return f.seasonNo >= (GUEST_FROM[f.n.origin ?? ''] ?? 1) && ev.arc === next && had.every((a) => a.done && f.clock - a.at >= GUEST_REST);
  },
  temperament: (v, f) => v.includes(f.n.temperament ?? ''),
  style: (v, f) => v.includes(f.n.drivingStyle ?? ''),

  flag: (v, f) => list(v).every((k) => f.n.flags[k]),
  notFlag: (v, f) => !list(v).some((k) => f.n.flags[k]),
  after: (v, f, ev) => {
    const at = cameFrom(v, f, ev);
    if (at === null) return false;
    const wait = ev.when.delay ?? (ev.arc ? ARC_DELAY : 0);
    if (f.clock - at < wait) return false;
    return !ev.when.laterSeason || Math.floor(at / WINTER) < Math.floor(f.clock / WINTER);
  },
  // Read by `after`, which is the only place they mean anything.
  delay: (_v, _f, ev) => ev.when.after !== undefined,
  laterSeason: (_v, _f, ev) => ev.when.after !== undefined,
  chose: (v, f) => Object.entries(v).every(([id, picks]) => {
    const a = answerTo(f, id);
    return a !== undefined && picks.includes(a[0]);
  }),
  lastYear: (v, f) => Object.entries(v).every(([id, picks]) => {
    const a = f.n.answers?.[id + '@' + (f.s.season.year - 1)];
    return a !== undefined && picks.includes(a[0]);
  }),
  improved: (v, f) => f.last !== null && f.last.playerTier === f.s.tier && f.table > 0 && (f.table < f.last.playerPosition) === v,
  notDuring: (v, f) => v.every((arc) => f.n.arcs?.[arc] === undefined || !!f.n.arcs[arc]!.done),
  unheard: (v, f) => v.every((id) => answerTo(f, id) === undefined),
  minBond: (v, f, ev) => bondOf(f.n, characterIdOf(ev.speaker, f)) >= v,
  maxBond: (v, f, ev) => bondOf(f.n, characterIdOf(ev.speaker, f)) <= v,
  stranger: (v, f, ev) => !Object.keys(f.n.answers ?? {})
    .some((key) => BY_ID.get(key.split('@')[0])?.speaker === ev.speaker) === v,
  minMateBond: (v, f) => f.mate !== null && bondOf(f.n, f.mate.id) >= v,
  maxMateBond: (v, f) => f.mate !== null && bondOf(f.n, f.mate.id) <= v,
  exRivalIsMate: (v, f) => (f.parted.rival !== null && f.parted.rival.id === f.mate?.id) === v,
  atBigteam: (v, f) => (f.s.teamId === f.bigteam) === v,
  bigteamHere: (v, f) => (f.s.teamId !== f.bigteam
    && f.s.world.tiers[f.s.tier].teams.some((t) => t.id === f.bigteam)) === v,

  said: (v, f) => saidOf(f, v) !== undefined,
  saidThis: (v, f) => saidLast(f.s).some((q) => v.includes(q.id)),
  quiet: (v, f) => (f.n.quiet?.races ?? 0) >= v,
  bottom: (v, f) => (expectedFinish(f.s) > f.s.world.tiers[f.s.tier].drivers.filter((d) => !d.reserve && !d.retired).length / 2) === v,
  tape: (v, f) => editOf(f.s)?.kind === v,
  bad: (v, f) => {
    const out = f.result?.retired.includes(f.s.playerDriverId) ?? false;
    const last = f.at > 1 && f.result!.order.every((id, i) => i < f.at || placeIn(f.result!, id) === 0);
    const low = f.at > 0 && f.at - f.expected >= 6;
    return v === 'out' ? out : v === 'last' ? last : v === 'low' ? low : out || last || low;
  },
};

/** The remark from after the last race that a scene is about: the loudest of the sort it wants. */
const saidOf = (f: StoryFacts, kinds: readonly SaidKind[]): Said | undefined =>
  loudest(saidLast(f.s).filter((q) => kinds.includes(q.kind)));

function holds(when: When, f: StoryFacts, ev: CareerEvent): boolean {
  for (const key of Object.keys(when) as (keyof When)[]) {
    const test = CONDITIONS[key] as Test<typeof key> | undefined;
    if (!test) throw new Error('Unknown condition in ' + ev.id + ': ' + key);
    if (when[key] !== undefined && !(test as (v: unknown, f: StoryFacts, ev: CareerEvent) => boolean)(when[key], f, ev)) {
      return false;
    }
  }
  return true;
}

const BY_ID = new Map(SCENES.map((ev) => [ev.id, ev]));

/** Who a scene is about, for the ones that are about whoever it is this year, or was last year. */
function subjectOf(ev: ArcScene, f: StoryFacts): string {
  if (ev.arc === 'mate') return (ev.parting ? f.parted.mate?.id : f.mate?.id) ?? '';
  return (ev.parting ? f.parted.rival?.id : f.rival?.d.id) ?? '';
}

type ArcScene = Pick<CareerEvent, 'arc' | 'parting'>;

const isEcho = (ev: CareerEvent): boolean => !!(ev.when.said || ev.when.saidThis || ev.when.quiet);
const howOften = (ev: CareerEvent): 'career' | 'tier' | 'season' | 'person' =>
  ev.once ?? (ev.arc ? (PERSON_ARCS.includes(ev.arc) ? 'person' : 'career') : 'season');

function keyOf(ev: CareerEvent, f: StoryFacts): string {
  switch (howOften(ev)) {
    case 'career': return ev.id;
    case 'tier': return ev.id + '@' + f.s.tier;
    case 'person': return ev.id + '@' + subjectOf(ev, f);
    default: return ev.id + '@' + f.s.season.year;
  }
}

function arcKey(ev: ArcScene, f: StoryFacts): string {
  return PERSON_ARCS.includes(ev.arc!) ? ev.arc + '@' + subjectOf(ev, f) : ev.arc!;
}

function answerTo(f: StoryFacts, id: string): [number, number] | undefined {
  const ev = BY_ID.get(id);
  if (!ev) throw new Error('No scene called ' + id);
  return f.n.answers?.[keyOf(ev, f)];
}

/** Races in the points since a scene of this season was answered, or null when it was not this season. */
function scoredSince(f: StoryFacts, id: string): number | null {
  const a = answerTo(f, id);
  if (!a || Math.floor(a[1] / WINTER) !== Math.floor(f.clock / WINTER)) return null;
  return f.form.slice(a[1] % WINTER).filter((p) => p > 0 && p <= 10).length;
}

/** When the scene this one follows was played, or null when it does not follow yet. */
function cameFrom(after: NonNullable<When['after']>, f: StoryFacts, ev: CareerEvent): number | null {
  if (ev.arc) {
    const st = f.n.arcs?.[arcKey(ev, f)];
    const picks = st ? after[st.last] : undefined;
    return st && picks !== undefined && (picks === true || picks.includes(st.choice)) ? st.at : null;
  }
  let latest: number | null = null;
  for (const [id, picks] of Object.entries(after)) {
    const a = answerTo(f, id);
    if (a && (picks === true || picks.includes(a[0]))) latest = Math.max(latest ?? 0, a[1]);
  }
  return latest;
}

// ---------------------------------------------------------------------------
// How people feel about the player
// ---------------------------------------------------------------------------

export function bondOf(n: NarrativeState, id: string): number {
  return n.bonds?.[id] ?? 50;
}

function characterIdOf(speaker: SpeakerId, f: StoryFacts): string {
  switch (speaker) {
    case 'principal': return 'principal:' + f.s.teamId;
    case 'f1principal': return 'principal:' + f.f1team;
    default: return speaker;
  }
}

/** The driver a scene is about, or today's rival or teammate when it is not about one. */
function driverMeant(who: SilentId, ev: CareerEvent, f: StoryFacts): Parted | null {
  if (ev.parting && who === (ev.arc === 'mate' ? 'teammate' : 'rival')) {
    return ev.arc === 'mate' ? f.parted.mate : f.parted.rival;
  }
  const d = who === 'rival' ? f.rival?.d : f.mate;
  return d ? { key: '', id: d.id, name: d.lastName } : null;
}

/** Who a memory is about, when it is about a driver. */
function aboutWhom(memory: string, f: StoryFacts): string | undefined {
  const word = /\{(rival|teammate|exrival|exmate)\}/.exec(memory)?.[1];
  return word === 'rival' ? f.rival?.d.id : word === 'teammate' ? f.mate?.id
    : word === 'exrival' ? f.parted.rival?.id : word === 'exmate' ? f.parted.mate?.id : undefined;
}

function moveBond(n: NarrativeState, id: string, by: number): void {
  if (!id) return;
  const bonds = n.bonds ?? (n.bonds = {});
  bonds[id] = clamp((bonds[id] ?? 50) + by, 0, 100);
}

// ---------------------------------------------------------------------------
// The manager
// ---------------------------------------------------------------------------

export class CareerEventManager {
  constructor(private readonly events: readonly CareerEvent[] = SCENES) {}

  get all(): readonly CareerEvent[] { return this.events; }

  /**
   * The next conversation, or null for a quiet weekend.
   *
   * Never more than one between two races: a paddock where everybody always has
   * a problem stops being worth listening to. A chapter goes first. Then the
   * long stories, one scene every two or three races, with the ones already
   * begun ahead of new ones. Everything else fills in.
   */
  draw(career: Career, phase: Phase, rng: Rng, result?: RoundResult): StoryMoment | null {
    const n = career.state.narrative;
    const year = career.state.season.year;
    const start = career.round === 0;
    if (phase === 'opening' || (phase === 'pre' && start && n.openedYear !== year)) {
      return start && n.openedYear !== year ? this.bookend(career, 'opening', rng) : null;
    }
    if (phase === 'closing') {
      return career.seasonComplete && n.closedYear !== year ? this.bookend(career, 'closing', rng) : null;
    }
    if (n.lastEventAt === this.stamp(career)) return null;

    const f = storyFacts(career, phase, result);
    const quiet = Math.min(3, f.clock - (n.lastTalkAt ?? -WINTER));
    // While somebody from outside is telling a story there is a weekend of peace in between, for whatever can wait for one.
    const guest = GUESTS.map((arc) => n.arcs?.[arc]).find((a) => a && !a.done);
    const waits = (ev: CareerEvent): boolean => guest !== undefined && quiet < 2 && (GUESTS.includes(ev.arc!) ? f.clock - guest.at < GUEST_WAIT
      : howOften(ev) === 'season' && !isEcho(ev) && !ev.choices.some((c) => c.aim));
    const pool = this.events.filter((ev) => ev.phase === phase && this.matches(ev, f) && !waits(ev));
    // Somebody who has moved on gets their ending first: every week makes it more of an afterthought. So does one who came along to a new team.
    const chapter = pool.find((ev) => ev.chapter && ev.parting) ?? pool.find((ev) => ev.chapter && ev.when.newTeam && ev.when.after) ?? pool.find((ev) => ev.chapter);
    // Whoever has waited longest goes first.
    const stale = guest && chapter && GUESTS.includes(chapter.arc!) ? pool.filter((ev) => ev.arc && ev.when.after && !GUESTS.includes(ev.arc) && (n.arcs?.[arcKey(ev, f)]?.at ?? f.clock) < guest.at) : [];
    if (stale.length > 0) return this.stage(f, this.pick(stale, f, rng, (ev) => (PERSON_ARCS.includes(ev.arc!) ? 4 : 1)));
    // What the player said on Sunday is old by the race after, so it goes ahead of things that can wait.
    const echo = pool.filter(isEcho);
    const notYet = (ev: CareerEvent): number => (this.lastHeard(ev, f) === null ? 4 : 1);
    if (chapter && GUESTS.includes(chapter.arc!) && echo.length > 0 && rng.chance(ECHO_GUEST)) return this.stage(f, this.pick(echo, f, rng, notYet));
    if (chapter) return this.stage(f, chapter);

    // There is only one first time at Monaco, so a word about the place does not wait its turn.
    const here = pool.filter((ev) => ev.when.circuit && !ev.arc);
    if (here.length > 0 && quiet > 0 && rng.chance(HERE)) return this.stage(f, here[0]);
    // Nor for being the favourite, or for the race after a retirement: a long story keeps for a week, and those do not.
    const today = phase === 'pre' ? pool.filter((ev) => !ev.arc && ev.when.circuit === undefined && aboutToday(ev) && this.lastHeard(ev, f) === null) : [];
    if (today.length > 0 && quiet > 1 && rng.chance(TODAY)) return this.stage(f, this.pick(today, f, rng, () => 1));

    // A long story keeps for a week too when somebody has something new to say about nothing much.
    const fresh = phase === 'pre' ? pool.filter((ev) => !ev.arc && ev.when.circuit === undefined && !aboutToday(ev) && !isEcho(ev) && this.lastHeard(ev, f) === null) : [];
    if (fresh.length > 0 && quiet > 1 && rng.chance(FRESH)) return this.stage(f, this.pick(fresh, f, rng, () => 1));


    // An answer that has to be followed at once does not wait for the others.
    const sinceArc = f.clock - (n.lastArcAt ?? -WINTER);
    const ready = pool.filter((ev) => ev.arc && (sinceArc >= ARC_DELAY || (sinceArc >= 1 && ev.when.delay === 1)) && (!guest || GUESTS.includes(ev.arc) || quiet >= 2));
    if (ready.length > 0 && rng.chance(sinceArc >= 4 ? 1 : sinceArc >= 3 ? 0.55 : ready.some((ev) => ev.when.delay === 1) ? AT_ONCE : 0.13)) {
      if (echo.length > 0 && sinceArc < 5 && rng.chance(ECHO)) return this.stage(f, this.pick(echo, f, rng, notYet));
      const begun = ready.filter((ev) => ev.when.after);
      return this.stage(f, this.pick(begun.length > 0 ? begun : ready, f, rng, (ev) => {
        const st = f.n.arcs?.[arcKey(ev, f)];
        // A teammate or a rival may not be here next year. Everybody else will.
        return st ? (1 + f.clock - st.at) * (PERSON_ARCS.includes(ev.arc!) ? 3 : 1) : 1;
      }));
    }

    // The way to a race is the better time to talk: after one, only now and then.
    const others = pool.filter((ev) => !ev.arc);
    const rare = quiet > 0 && phase === 'post' && others.some((ev) => howOften(ev) === 'career' && aboutToday(ev));
    if (others.length === 0 || !rng.chance(rare ? RARE : CHATTER[phase][quiet] * (guest ? HUSH : 1))) return null;
    // Every weekend is at some circuit, so that is not news in the way that a win is, or what the player said on Sunday. What came of something the player did is.
    return this.stage(f, this.pick(others, f, rng, (ev) => (ev.when.circuit !== undefined ? 0.3 : isEcho(ev) ? 12 * notYet(ev) : aboutToday(ev) ? 5 : ev.when.after && howOften(ev) === 'career' ? 4 : 1)));
  }

  /** The first or the last scene of a season. There is always one. */
  private bookend(career: Career, phase: 'opening' | 'closing', rng: Rng): StoryMoment | null {
    const f = storyFacts(career, phase);
    const pool = this.events.filter((ev) => ev.phase === phase && this.matches(ev, f));
    if (pool.length === 0) return null;
    // Somebody who has moved on gets their ending first: every week makes it more of an afterthought. Then whoever was told a year ago to ask today.
    const chapter = pool.find((ev) => ev.chapter && ev.parting) ?? pool.find((ev) => ev.chapter && ev.when.lastYear) ?? pool.find((ev) => ev.chapter);
    if (chapter) return this.stage(f, chapter);
    // One the player has not heard before, and otherwise the one from longest ago.
    const age = (ev: CareerEvent): number => this.lastHeard(ev, f) ?? 0;
    const oldest = Math.min(...pool.map(age));
    return this.stage(f, this.pick(pool.filter((ev) => age(ev) === oldest), f, rng, () => 1));
  }

  private pick(
    pool: readonly CareerEvent[], f: StoryFacts, rng: Rng, worth: (ev: CareerEvent) => number,
  ): CareerEvent {
    // Whoever has done most of the talking waits for the others.
    const lately = Object.entries(f.n.answers ?? {}).sort((a, b) => b[1][1] - a[1][1]).slice(0, 3)
      .map(([key]) => BY_ID.get(key.split('@')[0])?.speaker);
    const score = (ev: CareerEvent): number =>
      (ev.weight ?? 10) * worth(ev) * 0.4 ** lately.filter((who) => who === ev.speaker).length;
    let roll = rng.next() * pool.reduce((a, ev) => a + score(ev), 0);
    for (const ev of pool) {
      roll -= score(ev);
      if (roll <= 0) return ev;
    }
    return pool[pool.length - 1];
  }

  private stamp(career: Career): string {
    const s = career.state;
    return s.season.year + '-' + s.tier + '-' + s.season.tiers[s.tier].results.length;
  }

  /** The last year a scene was played, whoever and whichever championship it was about. */
  private lastHeard(ev: CareerEvent, f: StoryFacts): number | null {
    let year: number | null = null;
    for (const [key, a] of Object.entries(f.n.answers ?? {})) {
      if (key === ev.id || key.startsWith(ev.id + '@')) {
        year = Math.max(year ?? 0, Math.floor(a[1] / WINTER) + 1);
      }
    }
    return year;
  }

  matches(ev: CareerEvent, f: StoryFacts): boolean {
    const n = f.n;
    const key = keyOf(ev, f);
    if (n.firedEvents.includes(key)) return false;
    if (!ev.chapter && howOften(ev) === 'season' && (ev.phase === 'pre' || ev.phase === 'post')) {
      const heard = this.lastHeard(ev, f);
      if (heard !== null && f.seasonNo - heard < REPEAT_REST) return false;
    }
    if (ev.every) {
      const heard = this.lastHeard(ev, f);
      if (heard !== null && f.seasonNo - heard < ev.every) return false;
    }
    if (!this.speakerFor(ev, f)) return false;
    if (ev.arc && !this.arcReady(ev, f)) return false;
    if (!holds(ev.when, f, ev)) return false;
    // After the last year in a junior championship there is no seat in it to promise.
    if (!f.s.team && f.s.tier !== 'F1' && f.s.seasonsInTier >= JUNIOR_SEASONS - 1 && ev.choices.some((c) => c.effects.seat)) return false;
    // A scene that would have to say a name nobody has is not true today.
    return this.missing(ev, f).length === 0;
  }

  /** Whether an arc can move to this scene, or start with it. */
  private arcReady(ev: CareerEvent, f: StoryFacts): boolean {
    const arcs = f.n.arcs ?? {};
    const mine = arcKey(ev, f);
    if (ev.when.after || ev.parting) return arcs[mine] !== undefined && !arcs[mine].done;
    if (arcs[mine]) return false;
    let open = 0;
    for (const [key, st] of Object.entries(arcs)) {
      const [arc, person] = key.split('@') as [ArcId, string | undefined];
      if (arc === ev.arc && f.s.season.year - st.began < PERSON_REST) return false;
      if (st.done || (person && key !== arcKey({ arc }, f))) continue;
      open++;
      // One person does not tell two long stories at once.
      if (BY_ID.get(st.last)?.speaker === ev.speaker) return false;
    }
    return open < OPEN_ARCS || GUESTS.includes(ev.arc!);
  }

  /** Who says it today, or null when there is nobody who could. */
  private speakerFor(ev: CareerEvent, f: StoryFacts): SpeakerId | null {
    const owner = f.s.mode === 'myteam';
    let who = (owner && ev.asOwner?.speaker) || ev.speaker;
    const away = isStoryPerson(who) ? AWAY[who] : undefined;
    if (away && f.n.flags[away] && !ev.fromAway) {
      if (who !== 'engineer' || !ev.anyEngineer) return null;
      who = 'standin';
    }
    // An owner is the team principal, so nobody can be sent to see one.
    if (who === 'principal' && owner) return null;
    return who;
  }

  /** What the scene is about today without saying it. */
  private factsOf(ev: CareerEvent, f: StoryFacts): string[] {
    const owner = f.s.mode === 'myteam' && ev.asOwner?.text;
    return [...(ev.recall?.find((r) => holds(r.when, f, ev))?.facts ?? []), ...((owner ? ev.asOwner!.facts : ev.facts) ?? [])];
  }

  private linesOf(ev: CareerEvent, f: StoryFacts): string {
    const text = (f.s.mode === 'myteam' && ev.asOwner?.text) || ev.text;
    const recall = ev.recall?.find((r) => holds(r.when, f, ev));
    return recall ? recall.text + ' ' + text : text;
  }

  /** Words a scene needs that there is nothing true to put in. */
  missing(ev: CareerEvent, f: StoryFacts): string[] {
    const said = [ev.title, this.linesOf(ev, f)];
    for (const c of ev.choices) {
      said.push(c.text, c.reply, c.memory ?? '', c.news?.headline ?? '', c.news?.detail ?? '');
    }
    return [...this.factsOf(ev, f), ...[...said.join(' ').matchAll(/\{(\w+)\}/g)].map((m) => m[1])].filter((k) => !f.words[k]);
  }

  /** Fills in the names, and finds the person. */
  stage(f: StoryFacts, ev: CareerEvent): StoryMoment {
    const who = this.speakerFor(ev, f) ?? ev.speaker;
    const st = ev.arc ? f.n.arcs?.[arcKey(ev, f)] : undefined;
    return {
      event: ev, phase: f.phase, place: ev.place,
      title: fill(ev.title, f), text: fill(this.linesOf(ev, f), f),
      slips: slipsFor(this.factsOf(ev, f), f),
      speaker: this.person(who, f),
      choices: ev.choices.map((c) => ({ text: fill(c.text, f), hint: c.hint })),
      arc: ev.arc ? { id: ev.arc, name: ARCS[ev.arc], scene: (st?.scenes ?? 0) + 1 } : undefined,
      recap: st?.note ?? (f.phase === 'closing' ? aimAnswered(f) : undefined),
      ...this.media(ev, f),
    };
  }

  /** The remark a scene is about, and the film that goes with it. */
  private media(ev: CareerEvent, f: StoryFacts): Pick<StoryMoment, 'said' | 'tape'> {
    const q = ev.when.said ? saidOf(f, ev.when.said) : ev.when.saidThis ? saidLast(f.s).find((x) => ev.when.saidThis!.includes(x.id)) : undefined;
    const tape = ev.speaker === 'producer' ? tapeFor(f.s, ev.id) : null;
    return {
      ...(q ? { said: `After the race ${atCircuit(q.circuit)} you told a reporter: "${inner(q.text)}"` } : {}),
      ...(tape ? { tape } : {}),
    };
  }

  private person(who: SpeakerId, f: StoryFacts): StoryMoment['speaker'] {
    const characterId = characterIdOf(who, f);
    if (isStoryPerson(who)) {
      const p = STORY_CAST[who];
      const personId = 'story-' + who;
      // Cast with their own face, so a screen that looks them up by id finds the same one.
      personFor(personId, 'guest', p.portrait);
      return {
        id: who, personId, name: p.name, role: p.role, teamId: f.s.teamId, characterId,
        portrait: p.portrait,
      };
    }
    const teamId = who === 'principal' ? f.s.teamId : f.f1team;
    return {
      id: who, personId: '', name: fullName(principalFor(teamId)), teamId, characterId,
      role: 'Team principal, ' + (who === 'principal' ? f.words.team : f.words.f1team),
      portrait: 'principal:' + teamId,
    };
  }

  /** Does what the answer said it would, remembers it, and says so. */
  apply(career: Career, moment: StoryMoment, choiceIndex: number): { reply: string; notes: EffectNote[] } {
    const s = career.state;
    const n = s.narrative;
    const ev = moment.event;
    const choice = ev.choices[choiceIndex];
    if (!choice) return { reply: '', notes: [] };
    const race = moment.phase === 'post' ? s.season.tiers[s.tier].results.at(-1) : undefined;
    const f = storyFacts(career, moment.phase, race);

    const reply = fill(choice.reply, f);
    const memory = choice.memory ? fill(choice.memory, f) : undefined;
    const key = keyOf(ev, f);
    n.firedEvents.push(key);
    (n.answers ??= {})[key] = [choiceIndex, f.clock];
    n.lastVoice = moment.speaker.id;
    if (moment.phase === 'opening') n.openedYear = s.season.year;
    if (moment.phase === 'closing') n.closedYear = s.season.year;
    else n.lastEventAt = this.stamp(career);
    if (moment.phase === 'pre' || moment.phase === 'post') n.lastTalkAt = f.clock;

    if (ev.keep) (n.cast ??= {})[ev.keep] = f[ev.keep];
    if (ev.arc) this.advance(f, ev, choiceIndex, memory);
    if (choice.flag) n.flags[choice.flag] = true;
    if (choice.clear) delete n.flags[choice.clear];

    const notes: EffectNote[] = [];
    if (choice.aim) notes.push(...this.takeAim(choice.aim, f, moment.speaker.id));
    for (const [k, v] of Object.entries(choice.effects) as [keyof Effects, number][]) {
      const effect = EFFECTS[k];
      if (!effect) throw new Error('Unknown effect in ' + ev.id + ': ' + k);
      const said = effect(v, f, moment);
      // Trust and morale are the same thing in a factory of your own.
      if (said && !notes.some((was) => was.label === said.label)) notes.push(said);
    }
    for (const [who, by] of Object.entries(choice.others ?? {}) as [SpeakerId | SilentId, number][]) {
      if (who === 'rival' || who === 'teammate') {
        const d = driverMeant(who, ev, f);
        if (!d) continue;
        moveBond(n, d.id, by);
        notes.push(warmth(d.name, by));
        continue;
      }
      const id = characterIdOf(who, f);
      // An owner has no team principal to please.
      if (!id || (who === 'principal' && s.team)) continue;
      moveBond(n, id, by);
      if (isStoryPerson(who)) notes.push(warmth(firstName(who), by));
    }

    if (moment.phase === 'closing') notes.push(...this.settleAim(f));
    if (memory && moment.speaker.characterId) {
      const moments = n.moments ?? (n.moments = []);
      const about = aboutWhom(choice.memory!, f);
      moments.push({
        who: moment.speaker.characterId, year: s.season.year, round: f.round, text: memory,
        ...(about ? { about } : {}),
      });
      if (moments.length > MOMENTS_KEPT) moments.splice(0, moments.length - MOMENTS_KEPT);
    }
    if (choice.news) {
      const news = n.news ?? (n.news = []);
      news.push({
        year: s.season.year, round: career.round, tier: s.tier, headline: fill(choice.news.headline, f),
        ...(choice.news.detail ? { detail: fill(choice.news.detail, f) } : {}),
      });
      if (news.length > 12) news.splice(0, news.length - 12);
    }

    // Anything that moved the driver has to reach the world's copy of them, or
    // the grid keeps racing the version from before the conversation.
    career.syncPlayerIntoWorld();
    return { reply, notes };
  }

  /** The player says what this season is for. */
  private takeAim(slot: NonNullable<CareerEvent['choices'][number]['aim']>, f: StoryFacts, by: SpeakerId): EffectNote[] {
    const goal = aimOn(slot, f.aimFacts);
    if (!goal) return [];
    const was = f.aim ? f.n.aim : undefined;
    const text = aimWords(goal, f.aimFacts);
    f.n.aim = {
      ...goal, text, year: f.s.season.year,
      by: was?.by ?? by, round: was?.round ?? f.round,
      ...(was ? { was: was.was ?? was.text } : {}),
    };
    return [{ label: 'Your aim: ' + text, good: true }];
  }

  /**
   * After the last race, what was said early on is held next to what happened.
   *
   * Whoever was told remembers it either way, and it is on their page.
   */
  private settleAim(f: StoryFacts): EffectNote[] {
    const aim = f.aim ? f.n.aim : undefined;
    if (!aim || !f.aim) return [];
    const who = isStoryPerson(aim.by) ? firstName(aim.by) : '';
    const { met } = f.aim;
    f.n.reputation = clamp(f.n.reputation + (met ? 3 : 0), 0, 100);
    f.n.fanRating = clamp(f.n.fanRating + (met ? 3 : 0), 0, 100);
    moveBond(f.n, aim.by, met ? 6 : -2);
    (f.n.moments ??= []).push({
      who: aim.by, year: f.s.season.year, round: f.round,
      text: `You told ${who} that you would ${aim.text} in ${aim.year}, and ${f.words.aimnow}.`,
      ...(aim.driverId ? { about: aim.driverId } : {}),
    });
    return [{ label: met ? `You did what you told ${who}` : `Not what you told ${who}`, good: met }];
  }

  private advance(f: StoryFacts, ev: CareerEvent, choice: number, note: string | undefined): void {
    const arcs = f.n.arcs ?? (f.n.arcs = {});
    const key = arcKey(ev, f);
    // Kept now, because a driver who retires can leave the world altogether.
    const name = !PERSON_ARCS.includes(ev.arc!) ? undefined
      : ev.arc === 'mate' ? f.mate?.lastName : f.rival?.d.lastName;
    const was: ArcState | undefined = arcs[key];
    arcs[key] = {
      last: ev.id, choice, at: f.clock,
      began: was?.began ?? f.s.season.year, scenes: (was?.scenes ?? 0) + 1,
      ...(note ? { note } : {}),
      ...(was?.name ?? name ? { name: was?.name ?? name } : {}),
      ...(ev.ends === true || ev.ends?.includes(choice) ? { done: true } : {}),
    };
    f.n.lastArcAt = f.clock;
  }

  /**
   * After a winter. A story about a driver who is not here any more is left
   * open: it has an ending of its own, and that comes early in the new season.
   *
   * `before` is how things were when the season ended, read before the market
   * moved anybody.
   */
  newSeason(career: Career, before: SeasonEnd): void {
    const s = career.state;
    const n = s.narrative;
    // So that "the first in Formula 1" is only ever said once, and only when it is.
    if (before.form.includes(1)) n.flags['won-' + before.tier] = true;
    if (before.form.some((p) => p > 0 && p <= 3)) n.flags['podium-' + before.tier] = true;

    const mate = career.teammate()?.id;
    const moved = before.teamId !== s.teamId;

    const cast = n.cast ?? (n.cast = {});
    if (n.arcs?.ines?.done) delete cast.bigteam;
    if (before.mateId && before.mateId !== mate && before.mateName) cast.oldmate = before.mateName;
    else delete cast.oldmate;
    // The old boss keeps the opinion they had on the last day.
    if (moved && !s.team) (n.bonds ??= {})['principal:' + before.teamId] = Math.round(before.trust);
    n.seatPromise = undefined;
    // The team that wanted Owen is in the championship the player has just left.
    if (before.tier !== s.tier && n.arcs?.ines && !n.arcs.ines.done && !n.flags['ines-away']) n.flags['ines-upstairs'] = true;
  }
}

export interface SeasonEnd {
  tier: string;
  teamId: string;
  trust: number;
  mateId?: string;
  mateName?: string;
  /** The season's finishes, 0 for a race that was not finished. */
  form: readonly number[];
}

/** Enough for a career's worth of memories without filling the save. */
const MOMENTS_KEPT = 90;

/** "In round 2 you told Walt that you would win a race. You won two." */
function aimAnswered(f: StoryFacts): string | undefined {
  const aim = f.aim ? f.n.aim : undefined;
  if (!aim || !isStoryPerson(aim.by)) return undefined;
  const then = aim.was && aim.was !== aim.text ? ` Half way you changed it to: ${aim.text}.` : '';
  const now = f.words.aimnow;
  // A name that ends in "Jr." already has its full stop.
  return `In round ${aim.round} you told ${firstName(aim.by)} that you would ${aim.was ?? aim.text}.${then} ${now[0].toUpperCase()}${now.slice(1)}.`
    .replace(/\.\.(?!\.)/g, '.');
}

/** What has just happened, or is about to, comes before a chat that could be had in any week. */
function aboutToday(ev: CareerEvent): boolean {
  const w = ev.when;
  return w.maxFinish !== undefined || w.retired === true || w.maxSprint !== undefined || w.sprintOut === true || w.wet === true || w.first !== undefined
    || w.teammateAhead !== undefined || w.beatRival !== undefined
    || w.overExpected !== undefined || w.underExpected !== undefined
    || w.circuit !== undefined || w.home === true || w.retiredLast === true || w.contractUp === true || w.maxTrust !== undefined || w.maxExpected !== undefined
    || w.dryRun !== undefined || w.pointsRun !== undefined || w.winRun !== undefined;
}

function fill(text: string, f: StoryFacts): string {
  // A surname that ends in a full stop does not need a second one.
  return text.replace(/\{(\w+)\}/g, (_, k: string, at: number) => {
    const word = f.words[k] ?? '';
    return at === 0 || /[.?!] $/.test(text.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  }).replace(/\.\.(?!\.)/g, '.');
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

type Effect = (v: number, f: StoryFacts, moment: StoryMoment) => EffectNote | null;

// Pressure is the one number that is better lower.
const moved = (name: string, v: number, good = v > 0): EffectNote =>
  ({ label: name + (v > 0 ? ' up' : ' down'), good });

const warmth = (name: string, v: number): EffectNote =>
  ({ label: (v > 0 ? 'Closer to ' : 'Cooler with ') + name, good: v > 0 });

const firstName = (who: StoryPerson): string => STORY_CAST[who].name.split(' ')[0];

/** Small and permanent. A career's worth of them adds up to a driver. */
const skill = (key: 'skill' | 'aggression' | 'consistency' | 'tyreManagement' | 'wetSkill' | 'racecraft', name: string): Effect =>
  (v, f) => { f.s.player[key] = clamp01(f.s.player[key] + v); return moved(name, v); };

const standing = (key: 'fanRating' | 'reputation' | 'pressure', name: string): Effect =>
  (v, f) => { f.n[key] = clamp(f.n[key] + v, 0, 100); return moved(name, v, key === 'pressure' ? v < 0 : v > 0); };

const part = (key: keyof TeamUpgrades, label: string): Effect => (v, f) => {
  const team = findTeam(f.s.world, f.s.teamId);
  if (!team) return null;
  const up = team.upgrades ?? (team.upgrades = emptyUpgrades());
  // A car from an older save can already be past today's limit. It keeps that.
  up[key] = Math.max(up[key], Math.min(UPGRADE_LIMIT[key], up[key] + v));
  f.career.reinstall();
  return { label, good: true };
};

/** One line for everything an answer can do. */
export const EFFECTS: { [K in keyof Required<Effects>]: Effect } = {
  skill: skill('skill', 'Pace'),
  aggression: skill('aggression', 'Attack'),
  consistency: skill('consistency', 'Consistency'),
  tyreManagement: skill('tyreManagement', 'Tyre care'),
  wetSkill: skill('wetSkill', 'Wet pace'),
  racecraft: skill('racecraft', 'Racecraft'),
  fans: standing('fanRating', 'Fans'),
  reputation: standing('reputation', 'Reputation'),
  pressure: standing('pressure', 'Pressure'),
  trust: (v, f) => {
    if (f.s.mode === 'myteam') { f.career.nudgeEveryDepartment(v * 0.6); return moved('Factory morale', v); }
    f.n.trust = clamp((f.n.trust ?? 50) + v, 0, 100);
    return moved('Team trust', v);
  },
  morale: (v, f) => {
    if (!f.s.team) return null;
    f.career.nudgeEveryDepartment(v);
    return moved('Factory morale', v);
  },
  rivalry: (v, f) => {
    if (!f.rival) return null;
    f.rival.r.heat = clamp(f.rival.r.heat + v, 0, 100);
    return moved('Rivalry', v, true);
  },
  money: (v, f) => {
    const t = f.s.team;
    if (!t) return null;
    t.cashUsd += v;
    if (v > 0) t.ledger.commercialUsd += v;
    return { label: (v > 0 ? '+$' : '−$') + (Math.abs(v) / 1e6).toFixed(1) + 'M', good: v > 0 };
  },
  pay: (v, f) => {
    if (f.s.team) return null;
    f.s.salaryUsd = Math.max(100_000, Math.round((f.s.salaryUsd ?? 250_000) * (1 + v) / 10_000) * 10_000);
    if (v > 0) f.n.payRise = true;
    return { label: 'Pay ' + (v > 0 ? 'up ' : 'down ') + Math.round(Math.abs(v) * 100) + '%', good: v > 0 };
  },
  years: (v, f) => {
    if (f.s.team) return null;
    f.s.contractYears += v;
    return { label: v === 1 ? 'One more year on your contract' : v + ' more years on your contract', good: true };
  },
  car: part('aero', 'A faster car'),
  grip: part('chassis', 'More grip'),
  pit: part('pitCrew', 'Quicker pit stops'),
  reliability: (v, f) => {
    const team = findTeam(f.s.world, f.s.teamId);
    if (!team) return null;
    team.chassis.failureRate = Math.max(0.006, team.chassis.failureRate - v);
    f.career.reinstall();
    return { label: 'A more reliable car', good: true };
  },
  preContract: (_v, f) => {
    f.n.preContract = f.f1team;
    return { label: 'A seat at ' + f.words.f1team + ' next season', good: true };
  },
  seat: (_v, f) => {
    if (f.s.team) return null;
    // The team in the story when there is one, as long as it races where the player does.
    const story = f.n.cast?.bigteam;
    const here = f.s.world.tiers[f.s.tier].teams;
    f.n.seatPromise = story && story !== f.s.teamId && here.some((t) => t.id === story) ? story : betterTeam(f.s);
    return { label: 'An offer from ' + (findTeam(f.s.world, f.n.seatPromise)?.shortName ?? '') + ' at the end of the season', good: true };
  },
  declared: (v, f) => {
    if (!f.rival) return null;
    const { r, d } = f.rival;
    r.declared = v > 0;
    r.heat = v > 0 ? Math.max(r.heat, 45) : Math.min(r.heat, 24);
    r.state = v > 0 ? 'hostile' : 'cordial';
    return { label: v > 0 ? 'Your rival: ' + d.lastName : 'Peace with ' + d.lastName, good: true };
  },
  mateSkill: (v, f) => {
    if (!f.mate) return null;
    const d = findDriver(f.s.world, f.mate.id);
    if (!d) return null;
    d.skill = clamp01(d.skill + v);
    d.racecraft = clamp01(d.racecraft + v);
    return { label: 'A quicker teammate', good: true };
  },
  prep: (v, f) => {
    f.s.prepSlotsLeft = Math.max(0, f.s.prepSlotsLeft + v);
    return { label: v > 0 ? 'Extra time to prepare' : 'Less time to prepare', good: v > 0 };
  },
  bond: (v, f, moment) => {
    const { characterId, id, name } = moment.speaker;
    // The boss of the team you drive for already has a number, and it signs contracts.
    if (id === 'principal') f.n.trust = clamp((f.n.trust ?? 50) + v / 2, 0, 100);
    else moveBond(f.n, characterId, v);
    return warmth(isStoryPerson(id) ? firstName(id) : name.split(' ').slice(-1)[0], v);
  },
};

