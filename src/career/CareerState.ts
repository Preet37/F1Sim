import type { OnRadio, Quiet, Said } from './Said';
import type { Feed, MyPost } from './Feed';
import type { Watched } from './RaceNotes';
import { clamp, clamp01 } from '../core/MathUtils';
import type { DriverFace } from '../story/people/driver';
import { coerceHelmet, type HelmetDesign } from './Identity';
import type { TierId } from '../data/roster';
import type { CareerWorld, WorldDriver } from './World';
import type {
  BuildingWork, DepartmentId, DepartmentState, Ledger, UpgradeProject,
} from './MyTeam';
import type { RoundResult, SeasonState, SeasonSummary } from './Season';
import type { RatingsState } from './DriverRatings';
import type { EngineLog } from './Engines';
import type { HeadNews } from './Heads';
import type { TeamRules } from './TeamRules';
import type { AeroLog } from './DevTree';
import type { DriverDeal, Talk } from './Contracts';
import type { JobId } from './PracticeJobs';
import type { SeasonTables } from './DriverRecords';

/**
 * Everything a career is, in one serialisable object.
 *
 * SHAPE FIRST, BECAUSE EVERYTHING DEPENDS ON IT. A career spans ten or more
 * seasons and many builds of the game, so the save is not an implementation
 * detail of the career engine — it is the contract the career engine has to keep
 * with its own past. Getting this wrong is not a bug that shows up in testing;
 * it is a bug that shows up when somebody who has played for fifteen hours
 * updates the page.
 *
 * Three decisions are load-bearing.
 *
 * 1. THE WORLD IS IN THE SAVE. The previous version stored `teamId` and driver
 *    ids as references into the static `TEAMS` and `DRIVERS` arrays. That works
 *    exactly as long as the grid is a constant, and the grid is not: junior
 *    formulae, generated rookies, drivers transferring between teams, and a
 *    hidden per-save performance roll all make it dynamic. So the whole world —
 *    every team, every driver, every calendar — is written out. It costs about
 *    eighty kilobytes and it means a career in progress is never silently
 *    rewritten by an edit to a roster file.
 *
 * 2. TWO VERSION NUMBERS, NOT ONE. `saveVersion` changes when the shape changes
 *    incompatibly and a higher one is genuinely refused. `saveMinor` changes for
 *    additive fields, and a higher one LOADS — with the fields this build does
 *    not recognise preserved verbatim and written back on the next save. That is
 *    what lets somebody play on a new build, open the career on an older one,
 *    and not lose the new build's data.
 *
 * 3. NOTHING HERE IS A CLASS. Plain data, no methods, no `Date` objects, no
 *    `Map`s, no `undefined` where a value is expected — everything survives
 *    `JSON.parse(JSON.stringify(x))` unchanged. A save format that needs a
 *    revival step is a save format that will eventually be revived wrongly.
 */

export const SAVE_VERSION = 2;
/**
 * Bumped for ADDITIVE changes only, which is what makes them safe.
 *
 * 2: `RoundResult.disqualified`, once the race engine started modelling
 *    exclusion separately from retirement under the 2026 regulations.
 * 3: `PlayerProfile.helmet`, once the player had a face.
 * 4: `CareerState.weekendInProgress`, so a weekend survives a reload.
 * 5: `MyTeamState` grew a factory — departments, projects, an itemised ledger,
 *    a three-colour livery and cap penalties. A driver career has `team: null`
 *    and is entirely unaffected; a My Team career written by a build before this
 *    one never existed, because My Team did not.
 * 6: `CareerState.ratings` — the driver ratings model (issue #77). Additive and
 *    entirely recoverable: a career written before it existed is given a
 *    contract goal at its current rating and an empty history, which is exactly
 *    what a driver who has just signed has. The one thing that genuinely cannot
 *    be reconstructed is the per-race lifetime counters the accolades read, and
 *    `SaveCodec.backfill` says so by seeding `starts` from the seasons already
 *    in `history` rather than pretending to know how many podiums there were.
 * 8: `MyTeamState.rules`, the money and rules a team is founded with. A team from
 *    before that is given the numbers that were constants, so nothing changes for it.
 * 9: the development tree, wind tunnel hours and the test house. A team from before that has
 *    an empty plot and a tree with nothing built, and keeps every upgrade it had.
 * 10: the second driver's mood and deal, offers and scouts. A driver from before that starts out
 *    content with what they are paid.
 */
export const SAVE_MINOR = 10;

/** The player, as a driver. Mirrors `WorldDriver` because they are one. */
export interface PlayerProfile {
  firstName: string;
  lastName: string;
  code: string;
  nationality: string;
  raceNumber: number;

  /**
   * The helmet the player designed. See `src/career/Identity.ts` for why a
   * helmet is the protagonist of this career mode and not a face.
   *
   * OPTIONAL, WHICH IS THE WHOLE POINT OF `saveMinor`. A career started before
   * the designer existed has no helmet in it and must still open; it is given a
   * default rolled from its own seed on load, so that career gets a helmet of
   * its own rather than everybody's being the same one.
   */
  helmet?: HelmetDesign;
  /** The face under it, copied from the driver's profile when the career is opened. Null keeps the helmet on. */
  face?: DriverFace | null;

  skill: number;
  aggression: number;
  consistency: number;
  tyreManagement: number;
  wetSkill: number;
  racecraft: number;
  experience: number;
  age: number;
}

/** How the player entered the sport. Decided once, at creation. */
export type CareerMode = 'driver' | 'myteam';

export interface RivalryState {
  driverId: string;
  /** 0..100. Rises when the two finish near each other. */
  heat: number;
  state: 'none' | 'cordial' | 'hostile' | 'feud';
  /** True when the player declared it rather than it emerging. */
  declared: boolean;
  /** Head-to-head across the current season. */
  wonAgainst: number;
  lostTo: number;
}

/**
 * Everything narrative, gathered in one place.
 *
 * Kept as its own object rather than spread across the career root so that the
 * whole of layer four can be added to, migrated and reasoned about without
 * touching the parts of the save that decide whether a championship is correct.
 */
export interface NarrativeState {
  /** 0..100. Gates which sponsors will sign. */
  fanRating: number;
  /** 0..100. Standing in the paddock. Decides the seats offered. */
  reputation: number;
  /** 0..100. Erodes consistency, which is a real lap-time cost. */
  pressure: number;
  /** Per-department morale, 0..100. Empty outside My Team. */
  departmentMorale: Record<string, number>;
  rivalries: RivalryState[];
  /** Arbitrary story flags, so new content needs no schema change. */
  flags: Record<string, boolean>;
  /** Event ids already fired, so `onceEver` works. */
  firedEvents: string[];
  /** How far the team is behind the player, 0..100. Decides whether they renew. */
  trust?: number;
  /** Press questions already asked, oldest first. */
  askedInPress?: string[];
  /** The round the last conversation happened in. */
  lastEventAt?: string;
  /** A team that has promised the player a seat for next season. */
  preContract?: string;
  /** Who the player was before this. Ids from `Background.ts`; absent on older careers. */
  origin?: string;
  drivingStyle?: string;
  temperament?: string;

  // The story's memory. Every field is optional and is created the first time
  // something is written to it, so a career from before it loads unchanged.

  /** How people feel about the player, 0..100, by character id. 50 when missing. */
  bonds?: Record<string, number>;
  /** Every answer given: the scene, then which answer and when. */
  answers?: Record<string, [choice: number, clock: number]>;
  /** Where each story has got to. */
  arcs?: Record<string, ArcState>;
  /** What the player and somebody else went through together, oldest first. */
  moments?: StoryMemory[];
  /** Names a story has settled on: a team, somebody who has left. */
  cast?: Record<string, string>;
  /** Headlines the story made, latest last. */
  news?: StoryHeadline[];
  /** A seat promised in the championship the player is in. */
  seatPromise?: string;
  /** The team promised more money for next season, and has to offer it. */
  payRise?: boolean;
  /** The seasons whose first and last scenes have been seen. */
  openedYear?: number;
  closedYear?: number;
  /** When somebody last wanted a word, and when a long story last moved. */
  lastTalkAt?: number;
  /** A race is over and nobody has had their word about it yet. The page may be closed before they do. */
  owed?: boolean;
  lastArcAt?: number;
  /** Who it was, so the same person does not do all the talking. */
  lastVoice?: string;
  /** What the player said they would do this season, and who they said it to. */
  aim?: SeasonAim;

  // The media. See `Said.ts` and `Feed.ts`.

  /** The last things the player said to the press, oldest first. */
  said?: Said[];
  /** Races in a row without a word to anybody. */
  quiet?: Quiet;
  /** Something the player said to the pit wall this season. */
  onRadio?: OnRadio;
  /** Lines the media has used this season, so that none comes twice. */
  aired?: { year: number; ids: string[] };
  /** What is on the phone since the last race. */
  feed?: Feed;
  /** The player's own post before a race. */
  mine?: MyPost;
  /** What was seen of the last race that the player drove. */
  watched?: Watched & { at: string };
}

/** One thing said out loud early in a season, and looked at again after the last race. */
export interface SeasonAim {
  year: number;
  kind: 'title' | 'win' | 'podium' | 'points' | 'count' | 'better' | 'mate' | 'rival';
  /** Wins, or races in the points. For `better`, the place that has to be beaten. */
  target: number;
  /** For `mate` and `rival`: who has to be behind at the end. */
  driverId?: string;
  name?: string;
  /** As it was said: "win a race". */
  text: string;
  /** Which of the made-up people was told, and before which race. */
  by: string;
  round: number;
  /** What it was before it was changed half way. */
  was?: string;
}

/** Where a story is. It is always at exactly one scene. */
export interface ArcState {
  /** The last scene played, and what the player said to it. */
  last: string;
  choice: number;
  /** When, on the career's own clock. */
  at: number;
  /** The year it began. */
  began: number;
  scenes: number;
  /** What the player did, in a line, for the next scene to remind them of. */
  note?: string;
  /** The rival or teammate it is about, for when they are not on the grid any more. */
  name?: string;
  done?: boolean;
}

export interface StoryMemory {
  /** Who the player was talking to. */
  who: string;
  year: number; round: number; text: string;
  /** The rival or the teammate it was about, who does not do any of the talking. */
  about?: string;
}

export interface StoryHeadline {
  year: number; round: number; tier: string; headline: string; detail?: string;
}

/**
 * The player's own constructor. Null unless the career is My Team.
 *
 * PLAIN DATA, AND NO IMPORT FROM THE RENDERER. The livery is stored as a family
 * name, three colours and a finish rather than as anything `src/render/Livery.ts`
 * defines, because that module imports three.js and this one is loaded by every
 * headless probe. A save schema that drags a WebGL dependency behind it is a
 * save schema that cannot be tested in a script.
 */
export interface MyTeamState {
  teamId: string;
  name: string;
  shortName: string;
  code: string;
  baseCountry: string;

  /** The three-colour palette. See `src/render/Livery.ts` for what paints them. */
  colour: number;
  accent: number;
  trim: number;
  /** Pattern family id, one of `LIVERY_FAMILIES`. */
  liveryFamily: string;
  liveryFinish: 'gloss' | 'satin' | 'matte';
  /** Which generated geometric mark the team carries, 0..n. */
  liveryMark: number;

  /** Cash in the bank. Can go negative; the career says so plainly when it does. */
  cashUsd: number;
  /** The money and the rules the team was founded with. Read it with `rulesOf`. */
  rules?: TeamRules;
  /** This season's ledger, itemised. See `src/career/MyTeam.ts`. */
  ledger: Ledger;

  /** The departments: facility level, headcount, morale. */
  departments: Record<DepartmentId, DepartmentState>;
  /** Upgrade projects in the factory right now. */
  projects: UpgradeProject[];
  /** Steps of the development tree that are on the car. See `DevTree.ts`. */
  done?: string[];
  /** Hours used in the wind tunnel and the computers, in the period it names. */
  aeroLog?: AeroLog;
  /** The place that sets the hours for the second half of a season. */
  halfTime?: { season: number; place: number };
  /** Teams that brought something new to the last race, the biggest step first. */
  rivalParts?: string[];
  /** Buildings being made larger. Missing in careers from when that took no time. */
  works?: BuildingWork[];
  /** What the heads of the departments came to say and nobody has heard yet. */
  word?: HeadNews[];
  /** The heads who have introduced themselves. */
  met?: string[];
  /** How the second driver feels about the team. Missing until the first race after an update. */
  deal?: DriverDeal;
  /** Offers made since the last race. */
  talks?: { season: number; round: number; with: Record<string, Talk> };
  /** New drivers a scout has watched. */
  scouted?: string[];
  /** Monotonic, so no two projects in a career ever share an id. */
  nextProjectId: number;

  powerUnitId: string;
  powerUnitYearsLeft: number;
  /** Engines used this season. Missing in careers from before they were counted. */
  engines?: EngineLog;
  /** The second car. A real driver record in this save's world. */
  teammateDriverId: string;

  /**
   * Rounds of a development ban still to serve.
   *
   * The consequence of a major cost-cap breach, carried across the off-season,
   * which is the whole reason it is stored rather than recomputed: the penalty
   * for last season's spending has to survive into a season whose ledger has
   * been reset.
   */
  developmentBanRounds: number;
  /** Constructors' points deducted this season by a cap penalty. */
  pointsDeducted: number;
  /** Seasons in a row the board has had to cover the team's debts. */
  bailouts?: number;
  /** Where the team finished last season's constructors' championship. */
  lastPosition?: number;
}

/**
 * A race weekend that has been started and not finished.
 *
 * WHY THIS IS IN THE SAVE. Everything the career records — results, standings,
 * history, the world — persists, and `probe:save` proves it round-trips. What
 * did not persist was the weekend itself: the session queue, how far through it
 * the player was, and the grid qualifying had produced so far. Those lived as
 * fields on the app shell, so qualifying on the Saturday and closing the tab
 * threw the qualifying away and put the player back at the hub with the round
 * unrun. Everything the game had told them about that weekend was gone.
 *
 * `sessions` is stored as opaque values on purpose. It is a `SessionConfig[]`,
 * which belongs to the race engine, and importing that type here would put a
 * simulation type in the middle of the save schema — where every probe and
 * every migration would then have to know about it. It round-trips through JSON
 * unchanged, which is the only property the save needs from it.
 */
/**
 * How a session stood when it was last written down, once a lap.
 *
 * Without it, closing the page in the middle of a bad race was a free second go.
 */
export interface SessionUnderWay {
  /** Which session of the queue. */
  index: number;
  /** Laps the player had finished, and how many the race has. Both 0 in qualifying. */
  lap: number;
  laps: number;
  /** Drivers still going, first to last. */
  order: string[];
  out: string[];
  wet: boolean;
  /** The player's engine is what stopped them. */
  engineBroke?: boolean;
}

export interface WeekendProgress {
  circuitId: string;
  /** The round it belongs to. A stale weekend from an earlier round is ignored. */
  round: number;
  /** Which session of the queue is next. */
  index: number;
  /** `SessionConfig[]`, verbatim. See above for why it is not typed here. */
  sessions: unknown[];
  /** The grid qualifying has built so far, by driver id. */
  qualifyingGrid: string[];
  qualifyingSurvivors: string[];
  /** Barred from the rest of qualifying under Art. B4.3.2. */
  qualifyingBarred: string[];
  /** The car setup, which is locked once qualifying has started. */
  setup?: unknown;
  /** Sessions started again this weekend. A career allows two. */
  restarts?: number;
  /** A session that was started and has not been finished. */
  running?: SessionUnderWay;
  /** The engineer's jobs finished in practice. Each one helps for this weekend. */
  jobs?: JobId[];
}

export interface CareerState {
  saveVersion: number;
  saveMinor: number;
  createdAt: string;
  /** Seed everything random in this career derives from. */
  seed: number;
  mode: CareerMode;

  player: PlayerProfile;
  /** The id the player's driver record carries in the world. */
  playerDriverId: string;
  /** Which championship the player is currently in. */
  tier: TierId;
  teamId: string;
  contractYears: number;
  /** What the player is paid a year. Set when a contract is signed. */
  salaryUsd?: number;
  /** Consecutive seasons in this tier without promotion. Drives the drop rule. */
  seasonsInTier: number;
  /** Set when the career has ended, with the reason. */
  endedReason?: string;

  world: CareerWorld;
  season: SeasonState;
  history: SeasonSummary[];
  /** Every finished championship table, so any driver has a record. See `DriverRecords.ts`. */
  tables?: SeasonTables[];
  /** Races against the player in finished seasons: [player ahead, other ahead]. */
  headToHead?: Record<string, [number, number]>;
  narrative: NarrativeState;
  team: MyTeamState | null;

  /** Preparation slots left before the next round. */
  prepSlotsLeft: number;

  /**
   * The driver ratings model's HISTORY — see `src/career/DriverRatings.ts`.
   *
   * NOT THE RATINGS THEMSELVES. Those are a pure projection of the player's
   * `WorldDriver` record and are recomputed on every read, precisely so that
   * a stored copy can never disagree with the driver who goes racing. What is
   * here is the four things a projection genuinely cannot recover: the rating
   * at the last reveal (so a delta can be shown), the rating after each past
   * weekend (so the contract chart has a line), the goal the team set at
   * signing, and the lifetime counters the accolades count.
   *
   * Additive, so a career written before #77 simply gets a fresh goal at its
   * current rating and an empty chart.
   */
  ratings?: RatingsState;

  /**
   * The weekend the player is part-way through, if any.
   *
   * Additive, so a save written before it existed simply has no weekend to
   * resume. Cleared when the weekend ends or is abandoned.
   */
  weekendInProgress?: WeekendProgress;

  /**
   * Fields written by a NEWER build than this one.
   *
   * Preserved verbatim and merged back on save. This is the entire mechanism
   * behind forward compatibility, and it is worth being explicit that it only
   * works because nothing here is a class: an unknown key is just a value, and a
   * value round-trips through JSON without this build needing to know what it
   * means.
   */
  unknown?: Record<string, unknown>;
}

// ===========================================================================
// Construction
// ===========================================================================

/** A player driver's record, in the shape the world and the simulation use. */
export function playerAsWorldDriver(state: CareerState): WorldDriver {
  const p = state.player;
  // Pressure erodes consistency, and that is not narration — consistency is read
  // by the AI's mistake model and by the paper simulation alike, so a driver
  // under contract pressure genuinely makes more mistakes.
  const pressurePenalty = (state.narrative.pressure / 100) * 0.08;
  return {
    id: state.playerDriverId,
    tier: state.tier,
    firstName: p.firstName,
    lastName: p.lastName,
    code: p.code,
    raceNumber: p.raceNumber,
    nationality: p.nationality,
    teamId: state.teamId,
    skill: p.skill,
    aggression: p.aggression,
    consistency: clamp01(p.consistency - pressurePenalty),
    tyreManagement: p.tyreManagement,
    wetSkill: p.wetSkill,
    racecraft: p.racecraft,
    experience: p.experience,
    age: p.age,
    contractYears: state.contractYears,
    salaryUsd: state.salaryUsd ?? 250_000,
    reserve: false,
  };
}

/**
 * The player's helmet, whatever state the save is in.
 *
 * The one accessor everything draws from, so a career from before the designer
 * existed, a career hand-edited into nonsense and a career created five minutes
 * ago all produce a helmet that can be painted. A drawing routine that has to
 * check for `undefined` is a drawing routine that will eventually be given one.
 */
export function playerHelmet(state: CareerState): HelmetDesign {
  return coerceHelmet(state.player.helmet, state.seed);
}

/** Applies a bounded change to a narrative quantity. */
export function nudge(state: CareerState, key: 'fanRating' | 'reputation' | 'pressure', by: number): void {
  state.narrative[key] = clamp(state.narrative[key] + by, 0, 100);
}

/** The player's entry in the current season's standings, if they are racing. */
export function playerStanding(state: CareerState): { points: number; position: number } {
  const ts = state.season.tiers[state.tier];
  const sorted = ts.standings.slice().sort((a, b) => b.points - a.points || b.wins - a.wins);
  const i = sorted.findIndex((e) => e.driverId === state.playerDriverId);
  return { points: i >= 0 ? sorted[i].points : 0, position: i + 1 };
}

/** Whether a round result involved the player at all. */
export function playerPositionIn(state: CareerState, result: RoundResult): number {
  const i = result.order.indexOf(state.playerDriverId);
  return i < 0 ? 0 : i + 1;
}
