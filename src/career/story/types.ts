import type { Mood } from '../../story/types';
import type { SaidKind } from '../Said';

/**
 * The shape of a conversation.
 *
 * Every scene is data. `When` and `Effects` are closed lists, and `Events.ts`
 * has one handler for each key, so a condition or a promise that nothing
 * implements does not compile.
 */

/**
 * When in a season a conversation belongs.
 *
 *   opening  before the first race of a season
 *   pre      on the way to a race weekend
 *   post     after a race
 *   closing  after the last race, before next year's seat is settled
 */
export type Phase = 'opening' | 'pre' | 'post' | 'closing';

/**
 * Everybody who can talk. The rival and the teammate are not here on purpose:
 * on most grids they are real people, and nobody puts words in their mouths.
 */
export type SpeakerId =
  // With the player from the first day to the last.
  | 'engineer' | 'mentor' | 'manager' | 'journalist'
  // Whoever has the job this season.
  | 'principal' | 'f1principal'
  // Made-up people who come into some careers and not others.
  | 'standin' | 'mechanic' | 'designer' | 'backer' | 'producer' | 'tabloid' | 'clerk' | 'nurse' | 'chauffeur' | 'simulator' | 'sparring';

/** The two who are only ever talked about. What the player does still matters to them. */
export type SilentId = 'rival' | 'teammate';

/** Where a conversation happens, for the picture behind it. */
export const PLACES = ['garage', 'paddock', 'office', 'pitwall', 'press', 'kart', 'road', 'stop', 'carpark'] as const;
export type Place = (typeof PLACES)[number];

/** Effects an answer can have. Numbers are the size; 0..1 for a driver's own skills, points for the rest. */
export interface Effects {
  skill?: number; aggression?: number; consistency?: number;
  tyreManagement?: number; wetSkill?: number; racecraft?: number;
  fans?: number; reputation?: number; pressure?: number; trust?: number;
  morale?: number; rivalry?: number;
  /** My Team only. A driver has no bank account in this game. */
  money?: number;
  /** A driver's yearly pay, as a share of it. Driver careers only. */
  pay?: number;
  /** More years on the contract. Driver careers only. */
  years?: number;
  /** Downforce found for the car, for whoever the player drives for. */
  car?: number;
  /** Mechanical grip. */
  grip?: number;
  /** Seconds off a pit stop. */
  pit?: number;
  /** Taken off the car's chance of breaking down. */
  reliability?: number;
  /** A promised Formula 1 seat. */
  preContract?: number;
  /** A promised seat at another team in the same championship. */
  seat?: number;
  /** 1 makes the rival official, 0 makes peace. */
  declared?: number;
  /** The teammate really does get quicker. */
  mateSkill?: number;
  /** Preparation slots, given or taken. */
  prep?: number;
  /** How the person speaking feels about the player afterwards. */
  bond?: number;
}

export interface EventChoice {
  text: string;
  hint?: string;
  effects: Effects;
  reply: string;
  /** Expression and gestures when the speaker answers the player. */
  replyMood?: Mood;
  /** What is remembered: said back to the player later, and on the person's page. */
  memory?: string;
  /** Somebody else who hears about it. */
  others?: Partial<Record<SpeakerId | SilentId, number>>;
  flag?: string;
  clear?: string;
  /** What the player says they will do this season. See `aim.ts`. */
  aim?: 'high' | 'steady' | 'beat' | 'next';
  /** A headline it makes. */
  news?: { headline: string; detail?: string };
}

export interface When {
  mode?: 'driver' | 'myteam';
  tiers?: string[];
  /** The round about to be run, or the one that has just been run. */
  minRound?: number; maxRound?: number;
  /** Races still to come. Zero after the last one. */
  minLeft?: number; maxLeft?: number;
  /** Place in the championship: this or better, this or worse. */
  maxPosition?: number; minPosition?: number;
  minRivalry?: number; maxRivalry?: number;
  minPressure?: number;
  minTrust?: number; maxTrust?: number;
  minFans?: number;
  contractUp?: boolean;
  broke?: boolean;
  minCash?: number;
  /** Expected to finish here or better this weekend. */
  maxExpected?: number;
  /** The weekend's circuit. */
  circuit?: string;
  /** The race is in the player's own country. */
  home?: boolean;
  /** Somebody could have driven to this race from home, given a few days. */
  byRoad?: boolean;

  // The race that has just been run.
  maxFinish?: number; minFinish?: number;
  finished?: boolean;
  retired?: boolean;
  wet?: boolean;
  teammateAhead?: boolean;
  beatRival?: boolean;
  /** Places better, or worse, than the car deserved. */
  overExpected?: number; underExpected?: number;
  /** There is a short race in the weekend about to start. */
  sprint?: boolean;
  /** The player's place in today's short race: this or better. */
  maxSprint?: number;
  /** The player did not finish today's short race. */
  sprintOut?: boolean;
  /** The first of its kind in this championship, and nothing better. */
  first?: 'points' | 'podium' | 'win';

  // The season so far.
  /** The race before this one was not finished. */
  retiredLast?: boolean;
  /** This many races in a row with a win, in the points, or with nothing. */
  winRun?: number; pointsRun?: number; dryRun?: number;
  minWins?: number; maxWins?: number;
  minPodiums?: number; maxPodiums?: number;
  minDnfs?: number;
  /** Exactly this many races in a row, up to the last one, that ended with the car stopped. */
  outRun?: number;
  /** In the points today, after at least this many races with nothing. */
  endedDry?: number;
  /** Finished today exactly where the car was expected to, or one place off it. */
  onTarget?: boolean; nearTarget?: boolean;
  /** Races in the points since a scene was answered: at least this many, or fewer than this many. */
  scoredSince?: Record<string, number>; notScoredSince?: Record<string, number>;
  /** Who was told what the player would do this season. */
  aimBy?: SpeakerId;
  /** Whether it is true today. */
  aimMet?: boolean;
  /** Whether anybody has asked yet this season. */
  aimAsked?: boolean;
  /** Half of the races have been run, and it is before the next one. */
  halfway?: boolean;
  /** Races ahead of the teammate this season, minus races behind. */
  minMateLead?: number; maxMateLead?: number;
  /** Races both finished or one did, against the rival, this season. */
  minMeetings?: number;
  /** Points between the player and the rival, either way. */
  maxRivalGap?: number;
  aheadOfRival?: boolean;

  // The career.
  /** 1 is the first season of the career. */
  minSeason?: number; maxSeason?: number;
  minAge?: number;
  /** Won a race at any time. */
  hasWon?: boolean;
  /** Podiums and wins in the whole career, today's included. */
  minCareerPodiums?: number; maxCareerPodiums?: number; maxCareerWins?: number;
  /** The championship can still be won, or lost. */
  titleAlive?: boolean;
  /** Championships won before this season's is settled. */
  minTitles?: number; maxTitles?: number;
  /** Last season's championship place. */
  lastMax?: number; lastMin?: number;
  /** Higher in the championship than at the end of last season, in the same one. */
  improved?: boolean;
  /** Last season's team is not this season's. */
  newTeam?: boolean;
  /** First season in this championship, or not. */
  newTier?: boolean;
  /** The teammate of last season has gone. */
  mateGone?: boolean;
  /** Where the player's own team stands, or finished. */
  minCons?: number; maxCons?: number;
  lastConsMax?: number; lastConsMin?: number;

  /** Who they were before this, by the ids in `Background.ts`. Older careers count as karting. */
  origin?: readonly string[];
  /** These beginnings do not hear it in their first season: that year has a story of its own. */
  laterFor?: readonly string[];
  /** One of the four who bring a story of their own to the paddock (`GUESTS`): it is this one's turn, and nobody else's is being told. */
  guest?: true;
  temperament?: readonly string[];
  style?: readonly string[];

  // The story so far.
  flag?: string | string[];
  notFlag?: string | string[];
  /** Longer stories that must not be half told when this comes up, because they could disagree. */
  notDuring?: ArcId[];
  /**
   * The scene before this one, and which answers lead here (`true` is any).
   *
   * Inside an arc it has to be the arc's LAST scene, so an arc is always in
   * exactly one place. Outside one it only has to have happened.
   */
  after?: Record<string, readonly number[] | true>;
  /** Races since then. A winter is worth forty. */
  delay?: number;
  /** Not in the same season as the scene before it. */
  laterSeason?: boolean;
  /** An answer given at any time. */
  chose?: Record<string, readonly number[]>;
  /** An answer given last season, to a scene that comes back every year. */
  lastYear?: Record<string, readonly number[]>;
  /** Scenes that have not been played, in this season or this championship if that is how often they come. */
  unheard?: string[];
  /** With the person speaking, 0..100. */
  minBond?: number; maxBond?: number;
  /** The person speaking has never talked to the player before. */
  stranger?: boolean;
  /** With the teammate, 0..100. */
  minMateBond?: number; maxMateBond?: number;
  /** Whoever the unfinished rivalry was with now drives for the player's team. */
  exRivalIsMate?: boolean;
  /** The player now drives for the team in the story. */
  atBigteam?: boolean;
  /** The team in the story races in the player's championship. */
  bigteamHere?: boolean;

  // The media. What the player said is in `narrative.said`, word for word.
  /** After the last race the player said something of this sort to the press. */
  said?: readonly SaidKind[];
  /** The same, for one particular answer. */
  saidThis?: readonly string[];
  /** At least this many races in a row without a word to a reporter. */
  quiet?: number;
  /** The car belongs in the back half of the grid. */
  bottom?: boolean;
  /** Which film Priya can cut out of this season. See `Tape.ts`. */
  tape?: 'mate' | 'crew';
  /** A day somebody would rather not be filmed on: stopped, last of those who got there, or far below the car. */
  bad?: 'any' | 'out' | 'last' | 'low';
}

export interface CareerEvent {
  id: string;
  title: string;
  speaker: SpeakerId;
  /** How the speaker looks when they start this conversation. */
  mood?: Mood;
  phase: Phase;
  /** Only when it is not where this person usually talks. */
  place?: Place;
  /**
   * How often it can come up. `person` is once for each teammate or rival.
   * Left out it is `career` in an arc and `season` anywhere else.
   */
  once?: 'career' | 'tier' | 'season' | 'person';
  weight?: number;
  /** A moment in the story: it always happens, the first time it can. */
  chapter?: boolean;
  /** Seasons before a chapter that belongs to a season comes round again. */
  every?: number;
  /** Which arc it is a scene of. See `ARCS`. */
  arc?: ArcId;
  /** The arc is over after this scene: always, or only on these answers. */
  ends?: true | readonly number[];
  /**
   * How a story about a rival or a teammate ends when that driver is not the
   * rival or the teammate any more. Follows from any scene of it.
   */
  parting?: true;
  /** Whoever is doing the engineer's job can say it, when she is not here. */
  anyEngineer?: boolean;
  /** She can say it from somewhere else. */
  fromAway?: boolean;
  /** Words worked out now that later scenes have to agree with. */
  keep?: 'bigteam';
  when: When;
  /** An owner is the team principal, so somebody else has to bring them this. */
  asOwner?: { speaker?: SpeakerId; text?: string; facts?: string[] };
  /** The first of these that is true is said before `text`. */
  recall?: { when: When; text: string; facts?: string[] }[];
  /** Words this is about without saying them. They are on the screen instead: see `sheet.ts`. */
  facts?: string[];
  text: string;
  choices: EventChoice[];
}

/** Every story that runs over more than one conversation. */
export const ARCS = {
  ines: 'The other offer',
  walt: 'The lease',
  kid: 'Last every time',
  rival: 'You again',
  mate: 'The same car',
  hanne: 'The long read',
  dominic: 'Page nineteen',
  slump: 'Four metres early',
  crew: 'The coffee machine',
  junior: 'The next one',
  hire: 'The drawing',
  backer: 'More than a sticker',
  buyout: 'The envelope',
  sunday: 'Sunday at six',
  number: 'Friday\'s number',
  noise: 'The noise',
  desk: 'A desk of her own',
  room: 'Outside the door',
  film: 'The other end',
  letters: 'Yours sincerely',
  jet: 'Not yet',
  night: 'The long way in',
  clicks: 'Two clicks',
} as const;

export type ArcId = keyof typeof ARCS;

/** Stories that somebody from outside brings: always told to the end, and never two at once. */
export const GUESTS: readonly ArcId[] = ['jet', 'night', 'clicks', 'letters'];

/** Arcs about whoever the teammate or the rival is, so a new person can start one. */
export const PERSON_ARCS: readonly ArcId[] = ['rival', 'mate'];
