import type { PressQuestionText } from './PressRoom';
import { kindOf, remember, wentHome, type Tone } from './Said';
import { feedOf } from './Feed';
import { Rng, clamp, clamp01 } from '../core/MathUtils';
import { getTeam, type Driver } from '../data/teams';
import { REAL_ROSTER, TIER_ORDER, type TierId } from '../data/roster';
import {
  TIER_CAR, UPGRADE_LIMIT, createWorld, emptyUpgrades, findDriver, findTeam, installWorld,
  performanceOf, raceSeats, toDriver, transfer,
  type CareerWorld, type TeamUpgrades, type WorldDriver, type WorldTeam,
} from './World';
import {
  AMBITION, DEPARTMENT_IDS, MAX_FACILITY_LEVEL, MAX_STAFF,
  MIN_STAFF, NEW_TEAM_CHASSIS, PIT_CREW_STEP_USD, STAFF_WAGE_USD,
  applyUpgrade, breachPenaltyFor, capSpent,
  commercialIncomePerRound, defaultDepartments, emptyLedger, engineBreakFeeUsd,
  engineOffers, facilityWorkRounds, type BuildingWork, facilityUpgradeCostUsd, facilityUpkeepUsd, factoryAnnualCostUsd,
  generateFreeAgents, investInPitCrew, openDepartments, prizeMoneyFor, projectCostUsd,
  projectGain, projectRounds, qcFailureChance,
  type Ambition, type BreachPenalty, type DepartmentId, type Ledger,
  teamObjectives, upgradeKey, type TeamObjective, type UpgradeProject,
} from './MyTeam';
import { averageLapWorth, lapGainS } from './CarPace';
import {
  COMPUTER_RUNS, FIRST_STAFF, PERIOD_RACES, TUNNEL_HOURS, aeroShare, aeroUse, buildingTooSmall, missing, nameOfJob, reopenTrees,
  stepById, stepState, testFactor, type AeroUse, type TreeStep,
} from './DevTree';
import {
  ENGINE_SHARE, GRID_DROP, enginesAllowed, fitEngine, gridDrop, newEngines, nextEngineRound, runEngine, type EngineLog,
} from './Engines';
import {
  LEAVES_UNDER, SCOUT_USD, TRIES, answerTo, sameDeal, beginner, guessOf, isBeginner, moodAfter, moodAfterRace, newDeal, payShareOf, wishOf,
  type Answer, type DriverDeal, type Offer, type Talk, type Talks,
} from './Contracts';
import { REAL_SEASON, capOf, readRules, rivalFactor, rulesOf, type TeamRules } from './TeamRules';
import { NEWS_KEPT, type HeadNews } from './Heads';
import { getCircuit } from '../data/tracks/circuits';
import { gripGainS, SIMULATOR_GRIP } from './OnTrack';
import { readyFrom, type Ready } from './PracticeJobs';
import {
  breakdownShare, circuitFor, dropBack, hasSprint, positionOf, recordRound, recordSprint, runOffSeason, seasonComplete,
  PROMOTIONS_PER_TIER, simulateRound, simulateSprint, sortedConstructors, sortedStandings, sprintPoints, startSeason,
  type OffSeasonReport, type PaperRace, type RoundResult, type SeasonState, type SeasonSummary, type SprintResult,
} from './Season';
import {
  SAVE_MINOR, SAVE_VERSION, playerAsWorldDriver, playerStanding,
  type CareerMode, type CareerState, type MyTeamState, type PlayerProfile, type SessionUnderWay,
} from './CareerState';
import {
  CareerEventManager, type EffectNote, type Phase, type SeasonEnd, type StoryMoment,
} from './Events';
import { placeIn } from './story/facts';
import {
  availableNumbers, defaultHelmet, uniqueDriverCode, type HelmetDesign,
} from './Identity';
import {
  JUNIOR_SEASONS, bestOffer, expectedFinish, mainRival, raceGoals, seatOffers, settleGoals, standingMove, teamsByPace,
  type GoalResult, type RaceGoal, type SeatOffer, type StandingMove,
} from './Goals';
import {
  offSeasonStories, openDecisions, roundDebrief, sprintStory, storyNews,
  type Decision, type Story,
} from './Newsroom';
import { applyBackground, type BackgroundChoice } from './Background';
import { archiveSeason, bestResults, milestonesOf, noteRound, noteSeason } from './DriverRecords';
import {
  ACCOLADES, HISTORY_LIMIT, RATING_KEYS, RECOGNITION_PERKS, accoladeProgress, accoladeReward,
  accoladeRewardText, applyMove, buildMarket,
  buyoutUsd, capsFor, emptyRatingsState, levelToPoints, moveForRound, newContractGoal,
  marketRows, marketValueUsd, ratingsFor, recognitionFor, recordRoundInRecord, recordSeasonInRecord, sortMarket,
  type AccoladeProgress, type ContractGoal, type DriverRatings, type MarketEntry,
  type MarketSort, type PerkId, type RatingKey, type RatingMove, type RatingsState,
  type RecognitionSplit,
} from './DriverRatings';

/** A project that reached the end of its schedule, and whether it passed QC. */
export interface ProjectDelivery {
  project: UpgradeProject;
  /**
   * False when quality control rejected it.
   *
   * The money is gone either way. That is the mechanic: a demoralised
   * department does not deliver a worse part, it delivers one that does not
   * pass, and the cap space it consumed is not refunded.
   */
  passed: boolean;
}

/** What a season did to the team's books. */
export interface TeamSeasonReport {
  constructorPosition: number;
  prizeUsd: number;
  /** What the sponsors asked for, and which of it they are paying for. */
  objectives: (TeamObjective & { done: number; met: boolean })[];
  /** The board covered the team's debts, and what that cost. */
  bailout: boolean;
  capSpentUsd: number;
  penalty: BreachPenalty;
  closingCashUsd: number;
  /**
   * The season's ledger as it stood after the audit, before it was emptied.
   *
   * WHY THE REPORT CARRIES IT. The prize and the cap fine are the two largest
   * cash movements in the mode and both land inside `endSeason`, between the
   * last round and `rollTeamIntoNextSeason` wiping the ledger for the new year.
   * Anything reading `team.ledger` after `endSeason` returns sees the NEXT
   * season's opening bill, so those two figures were unreconcilable by
   * construction — `probe:myteam` invariant 2 closed its window before the
   * prize was paid and reopened it after the fine was taken. This is the copy
   * that makes the whole season balance.
   */
  closingLedger: Ledger;
}

/** The answer to "can this be paid for, and is it allowed". */
export interface CommitCheck {
  /** Affordable AND permitted. False for an unconfirmed cap breach. */
  ok: boolean;
  /** Affordable, but it would take the season past the cost cap. */
  overCap: boolean;
  reason: string;
  /**
   * The refusal is a cap breach the player may still choose to make.
   *
   * The screen turns this into a confirmation naming the penalty, and retries
   * with `allowBreach`. Anything without it is a plain refusal.
   */
  needsConfirmation?: boolean;
}

/** Dollars as millions, to one decimal. Every money string in the mode uses it. */
function fmtM(usd: number): string {
  return (usd / 1e6).toFixed(1);
}

/** What a brand new team's name is worth. Two suppliers will deal with it. */
export const FOUNDING_REPUTATION = 20;

/** Everything the end-of-season screens are told. */
export interface SeasonOutcome {
  report: OffSeasonReport;
  summary: SeasonSummary;
  promoted: boolean;
  /** True when the player drives for a different team next season. */
  moved: boolean;
  team: TeamSeasonReport | null;
  stories: Story[];
}

/** What a day of training adds to a rating. The closer to the top, the less. */
export const trainingGain = (rating: number): number => 0.004 + (1 - rating) * 0.012;

/** What one part gives another team, about six hundredths of a second a lap, and where their year runs dry. */
const RIVAL_PART = 0.0011, RIVAL_LIMIT = 0.03;

/**
 * The career, as one object the rest of the game talks to.
 *
 * It owns three things that have to stay consistent with one another and were
 * previously scattered: the WORLD (who exists), the SEASON (what has happened),
 * and the PLAYER (where they are in it). Every operation that touches more than
 * one of those lives here, because the bugs in a career mode are almost entirely
 * bugs where two of the three disagreed.
 *
 * It also owns the grid overlay. `installWorld` puts this career's teams and
 * drivers behind `getTeam`/`getDriver`, which is how a decision made in a menu
 * reaches the car the physics integrates. The overlay is installed on load and
 * on creation, and it is the caller's job to take it down when leaving career
 * mode — `Career.dispose()`.
 */
export class Career {
  readonly state: CareerState;
  /**
   * A stream of its own for every use of chance.
   *
   * Each one is seeded from the career, the year, the round and what it is for,
   * so nothing about it has to be saved: a reload in the middle of a season gets
   * the same numbers it would have had, and the next round gets different ones.
   * Keeping the uses apart also means commissioning an upgrade cannot change who
   * wins the next race. `probeMyTeam` depends on that.
   */
  chance(purpose: string, extra = 0): Rng {
    let h = (this.state.seed ^ 0x2f6a1b3c) >>> 0;
    const mix = (n: number): void => { h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0; h ^= h >>> 13; };
    mix(this.state.season.year ?? 0);
    mix(this.state.season.tiers?.[this.state.tier]?.round ?? 0);
    for (let i = 0; i < purpose.length; i++) mix(purpose.charCodeAt(i));
    mix(extra);
    mix(0x9e3779b9);
    return new Rng(h);
  }

  constructor(state: CareerState) {
    this.state = state;
    installWorld(state.world);
  }

  // =======================================================================
  // Creation
  // =======================================================================

  /**
   * Starts a career.
   *
   * A driver career begins in Formula 3 with the weakest team on the grid, which
   * is where a rookie with no results actually starts. The player REPLACES a
   * driver rather than being added as a twenty-first car, because the grid size
   * is what the pit lane paints and what every probe measures; the driver they
   * replace becomes a reserve rather than being deleted, so the world stays
   * whole and the transfer market can give them a seat again later.
   */
  static create(opts: {
    firstName: string;
    lastName: string;
    nationality: string;
    raceNumber?: number;
    helmet?: HelmetDesign;
    mode?: CareerMode;
    seed?: number;
    /** Who they were before this. Left out, they are the rookie they always were. */
    background?: BackgroundChoice;
  }): Career {
    const seed = opts.seed ?? Math.floor(Date.now() % 2147483647);
    const world = createWorld(seed, REAL_ROSTER);
    const rng = new Rng(seed ^ 0x11f0a7d3);

    /**
     * The code and the number are taken against the grid the player is joining,
     * not in isolation. Two cars in one championship cannot carry the same
     * number, and two drivers sharing three letters on the timing tower is the
     * kind of detail that quietly tells somebody the game is not really theirs.
     */
    const f3Drivers = world.tiers.F3.drivers;
    const code = uniqueDriverCode(opts.lastName, f3Drivers.map((d) => d.code));
    const wanted = opts.raceNumber ?? 47;
    const numbersTaken = new Set(f3Drivers.map((d) => d.raceNumber));
    const raceNumber = numbersTaken.has(wanted)
      ? (availableNumbers(numbersTaken)[0] ?? wanted)
      : wanted;

    const player: PlayerProfile = {
      firstName: opts.firstName,
      lastName: opts.lastName,
      code,
      nationality: opts.nationality,
      raceNumber,
      helmet: opts.helmet ?? defaultHelmet(seed),
      // A junior with obvious potential and nothing proven. Deliberately below
      // the Formula 3 field's median, so the first season is a fight.
      skill: 0.70,
      aggression: 0.68,
      consistency: 0.64,
      tyreManagement: 0.62,
      wetSkill: 0.68,
      racecraft: 0.63,
      experience: 0,
      age: 18,
    };

    // The weakest Formula 3 team, which is the seat a rookie with no results is
    // actually offered.
    const f3 = world.tiers.F3;
    const startTeam = f3.teams[f3.teams.length - 1];

    const state: CareerState = {
      saveVersion: SAVE_VERSION,
      saveMinor: SAVE_MINOR,
      createdAt: new Date().toISOString(),
      seed,
      mode: opts.mode ?? 'driver',
      player,
      playerDriverId: 'PLAYER',
      tier: 'F3',
      teamId: startTeam.id,
      contractYears: 2,
      seasonsInTier: 0,
      world,
      // Replaced immediately below, once the player is in the world.
      season: { year: world.season, tiers: {} as SeasonState['tiers'] },
      history: [],
      narrative: {
        fanRating: 8,
        reputation: 10,
        pressure: 20,
        departmentMorale: {},
        rivalries: [],
        flags: {},
        firedEvents: [],
        trust: 50,
      },
      team: null,
      prepSlotsLeft: 2,
      // Placeholder — replaced below, once the player's record is in the world
      // and there is a rating to set a contract goal against.
      ratings: emptyRatingsState(0, world.season),
    };

    applyBackground(state.player, state.narrative, opts.background);

    // Take a seat by displacing the weakest driver at that team, who becomes a
    // reserve rather than disappearing.
    const seatHolders = f3.drivers.filter((d) => d.teamId === startTeam.id && !d.reserve);
    const displaced = seatHolders.sort((a, b) => a.skill - b.skill)[0];
    if (displaced) displaced.reserve = true;
    f3.drivers.push(playerAsWorldDriver(state));

    const career = new Career(state);
    career.state.season = startSeason(world);
    career.seedRivalries(rng);
    career.resetContractGoal();
    return career;
  }

  /**
   * Starts a My Team career: owner and lead driver, in Formula 1, from nothing.
   *
   * A SEPARATE CAREER TYPE, NOT A LADDER SHORTCUT. The brief is "build a racing
   * empire from the ground up", so the team enters Formula 1 directly as a
   * TWELFTH ENTRY rather than buying somebody else's. That makes the grid 24
   * cars, which is outside the envelope every existing probe measures at 20 —
   * `probe:fieldsize` runs full headless races at 20, 22 and 24 on Monaco, Spa
   * and Monza and reports that the grid holds structurally at every size: every
   * car starts clear, every car gets its own pit box, everybody is classified
   * once. That measurement is why this is a twelfth team and not a takeover.
   *
   * The player is the lead driver and takes no salary — they own the outfit.
   * The second car is a real `WorldDriver` in this save's world, so whoever is
   * signed qualifies on merit, races the same physics, scores constructors'
   * points and beats the player or does not.
   */
  static createMyTeam(opts: {
    firstName: string;
    lastName: string;
    nationality: string;
    raceNumber?: number;
    helmet?: HelmetDesign;
    seed?: number;
    background?: BackgroundChoice;
    team: {
      name: string;
      shortName: string;
      code: string;
      baseCountry: string;
      colour: number;
      accent: number;
      trim: number;
      liveryFamily: string;
      liveryFinish: 'gloss' | 'satin' | 'matte';
      liveryMark: number;
    };
    /** Chosen from `Career.freeAgentsFor(seed)`. */
    teammate: WorldDriver;
    /** Chosen from `engineOffers`. Must be one the team is allowed to have. */
    powerUnitId: string;
    /** The money and the rules. Left out, it is a real season. */
    rules?: Readonly<TeamRules>;
  }): Career {
    const rules = readRules(opts.rules ?? REAL_SEASON);
    const seed = opts.seed ?? Math.floor(Date.now() % 2147483647);
    const world = createWorld(seed, REAL_ROSTER);
    const rng = new Rng(seed ^ 0x11f0a7d3);

    const f1 = world.tiers.F1;
    const teamId = 'myteam';

    const team: WorldTeam = {
      id: teamId,
      tier: 'F1',
      name: opts.team.name,
      shortName: opts.team.shortName,
      code: opts.team.code,
      colour: opts.team.colour,
      accent: opts.team.accent,
      powerUnitId: opts.powerUnitId,
      chassis: { ...NEW_TEAM_CHASSIS },
      // No hidden form roll for the player's own team. Every other car on the
      // grid carries a variance the player has to work out from the stopwatch;
      // applying one to their own would mean a career where the first season is
      // secretly good or secretly bad for a reason nothing on any screen could
      // ever explain. Their car is exactly what they built.
      form: 0,
      development: 0,
      developmentRate: 0.6,
      prefersExperience: 0.4,
      budgetUsd: rules.budgetUsd,
      upgrades: emptyUpgrades(),
      isPlayerTeam: true,
    };
    f1.teams.push(team);

    const code = uniqueDriverCode(opts.lastName, f1.drivers.map((d) => d.code));
    const wanted = opts.raceNumber ?? 47;
    const taken = new Set(f1.drivers.map((d) => d.raceNumber));
    const raceNumber = taken.has(wanted) ? (availableNumbers(taken)[0] ?? wanted) : wanted;
    taken.add(raceNumber);

    const player: PlayerProfile = {
      firstName: opts.firstName,
      lastName: opts.lastName,
      code,
      nationality: opts.nationality,
      raceNumber,
      helmet: opts.helmet ?? defaultHelmet(seed),
      // An owner-driver entering Formula 1 is not a Formula 3 rookie. They are
      // credible and they are not a front-runner, which is the same place the
      // car starts — so the first season is about the operation rather than
      // about either being unusually good or unusually bad.
      skill: 0.76,
      aggression: 0.70,
      consistency: 0.72,
      tyreManagement: 0.70,
      wetSkill: 0.72,
      racecraft: 0.71,
      experience: 3,
      age: 24,
    };

    const departments = defaultDepartments();
    const myTeam: MyTeamState = {
      teamId,
      name: opts.team.name,
      shortName: opts.team.shortName,
      code: opts.team.code,
      baseCountry: opts.team.baseCountry,
      colour: opts.team.colour,
      accent: opts.team.accent,
      trim: opts.team.trim,
      liveryFamily: opts.team.liveryFamily,
      liveryFinish: opts.team.liveryFinish,
      liveryMark: opts.team.liveryMark,
      cashUsd: rules.budgetUsd,
      rules,
      ledger: emptyLedger(),
      departments,
      projects: [],
      nextProjectId: 1,
      powerUnitId: opts.powerUnitId,
      powerUnitYearsLeft: 3,
      teammateDriverId: opts.teammate.id,
      developmentBanRounds: 0,
      pointsDeducted: 0,
    };

    const state: CareerState = {
      saveVersion: SAVE_VERSION,
      saveMinor: SAVE_MINOR,
      createdAt: new Date().toISOString(),
      seed,
      mode: 'myteam',
      player,
      playerDriverId: 'PLAYER',
      tier: 'F1',
      teamId,
      contractYears: 99,
      seasonsInTier: 0,
      world,
      season: { year: world.season, tiers: {} as SeasonState['tiers'] },
      history: [],
      narrative: {
        fanRating: 12,
        reputation: FOUNDING_REPUTATION,
        pressure: 22,
        // The three departments start with a morale each, because morale is
        // read by `projectCostUsd` and `qcFailureChance` from the first project
        // commissioned. An empty record here would mean the whole mechanic did
        // nothing until something happened to populate it.
        departmentMorale: {
          aero: departments.aero.morale,
          chassis: departments.chassis.morale,
          powertrain: departments.powertrain.morale,
          durability: departments.durability.morale,
        },
        rivalries: [],
        flags: {},
        firedEvents: [],
        trust: 50,
      },
      team: myTeam,
      prepSlotsLeft: 2,
      ratings: emptyRatingsState(0, world.season),
    };

    applyBackground(state.player, state.narrative, opts.background);

    // The second car, signed into the world as a real entrant.
    const mate: WorldDriver = {
      ...opts.teammate,
      tier: 'F1',
      teamId,
      contractYears: 2,
      reserve: false,
      raceNumber: taken.has(opts.teammate.raceNumber)
        ? (availableNumbers(taken)[0] ?? opts.teammate.raceNumber)
        : opts.teammate.raceNumber,
    };
    f1.drivers.push(playerAsWorldDriver(state));
    f1.drivers.push(mate);

    const career = new Career(state);
    career.state.season = startSeason(world);
    career.seedRivalries(rng);
    career.beginTeamSeason();
    // An owner-driver picked themselves, which is what the academy line on the
    // recognition screen means: nobody else in the garage chose that seat.
    career.resetContractGoal();
    career.state.ratings!.recognition.academyChoice = true;
    return career;
  }

  /**
   * The free agents available to a team created from this seed.
   *
   * Deterministic, so the create screen and `createMyTeam` cannot disagree about
   * who was on the market — and so a career is reproducible from its seed, which
   * is what makes `probe:myteam` able to run the same career twice.
   */
  static freeAgentsFor(seed: number, season = REAL_ROSTER.season): WorldDriver[] {
    return generateFreeAgents(new Rng(seed ^ 0x63a1d7f5), 8, season);
  }

  /** Removes this career's grid, returning the game to the static one. */
  dispose(): void {
    // Deliberately not `clearGrid()` here — the caller decides, because leaving
    // career mode and starting a Quick Race are the same transition and only
    // `main.ts` knows which one is happening.
  }

  // =======================================================================
  // Where are we?
  // =======================================================================

  get world(): CareerWorld { return this.state.world; }
  get season(): SeasonState { return this.state.season; }
  get tier(): TierId { return this.state.tier; }

  get calendar(): readonly string[] {
    return this.state.world.tiers[this.state.tier].calendar;
  }

  get round(): number {
    return this.state.season.tiers[this.state.tier].round;
  }

  get currentCircuitId(): string {
    return circuitFor(this.state.world, this.state.season, this.state.tier);
  }

  get seasonComplete(): boolean {
    return seasonComplete(this.state.world, this.state.season, this.state.tier);
  }

  get tierName(): string {
    return TIER_CAR[this.state.tier].shortName;
  }

  get championshipPosition(): number {
    return positionOf(this.state.season.tiers[this.state.tier], this.state.playerDriverId);
  }

  standing(): { points: number; position: number } {
    return playerStanding(this.state);
  }

  /** The player's driver record, refreshed from the profile. */
  playerAsDriver(): Driver {
    return toDriver(playerAsWorldDriver(this.state));
  }

  /**
   * The full grid for the player's tier, in team order, with the player in it.
   *
   * This is what `main.ts` hands to `RaceEngine`. The player's record is rebuilt
   * from the profile each time rather than read from the world, so training and
   * pressure applied since the last save are actually in the car.
   */
  grid(): Driver[] {
    const seats = raceSeats(this.state.world, this.state.tier);
    return seats.map((d) =>
      d.id === this.state.playerDriverId ? this.playerAsDriver() : toDriver(d));
  }

  /** The team the player currently drives for, as the simulation sees it. */
  playerTeam(): ReturnType<typeof getTeam> {
    return getTeam(this.state.teamId);
  }

  // =======================================================================
  // Running a round
  // =======================================================================

  /**
   * Records the player's round and resolves the same round in the other two
   * championships.
   *
   * The other tiers are advanced HERE rather than lazily at the end of the
   * season, so that a career the player quits halfway through still has three
   * championships in a consistent state, and so that a promotion the player
   * reads about is one that has already happened rather than one computed
   * retroactively.
   */
  recordPlayerRound(result: RoundResult): ProjectDelivery[] {
    // A weekend saved before there were sprints has none in it, and the others still scored.
    if (this.sprintToCome) result.sprint ??= this.simulatePlayerSprint(result.grid ?? result.order);
    // Judged against what was expected on Sunday morning, before this result is
    // part of the season it is being compared with.
    const goals = settleGoals(this.raceGoals(), result, this.state.playerDriverId);
    const expected = expectedFinish(this.state);
    const move = standingMove(
      result, this.state.playerDriverId, expected, goals, this.state.tier);
    if (move.pressure > 0 && this.hasPerk('backing')) move.pressure *= 0.75;
    if (move.trust < 0 && this.hasPerk('patience')) move.trust *= 2 / 3;
    if (result.order.includes(this.state.playerDriverId)) this.nudgeStanding(move);
    this.lastRace = { goals, move, expected };
    // Captured BEFORE the round is folded in, because "up to P4" is a
    // comparison and there is nothing to compare against afterwards.
    // Before the first race nobody has a place to go up or down from.
    const positionBefore = this.round > 0 ? this.championshipPosition : 0;

    const ran = this.season.tiers[this.state.tier].sprint;
    // A sprint already paid for is part of what this weekend scored.
    const pointsBefore = this.standing().points
      - (ran ? sprintPoints(this.state.tier, ran.result, this.state.playerDriverId) : 0);

    recordRound(this.state.season, this.state.tier, result);
    this.state.narrative.owed = true;
    this.advanceOtherTiers();
    this.updateRivalries(result);
    // THE RATINGS MOVE HERE, and only here. See `applyRoundToRatings`.
    this.applyRoundToRatings(result, this.standing().points - pointsBefore);
    delete this.state.narrative.flags.simulatorPrepared;
    this.state.prepSlotsLeft = this.prepSlotsForNextRound();
    this.mateAfterRace(result);
    // The factory runs on the same clock as the championship.
    const deliveries = this.advanceFactory();
    const engineNews = this.wearEngine(result);

    /**
     * WHAT JUST HAPPENED, WRITTEN DOWN.
     *
     * The verdict on this career mode was that it is not clear what is going on,
     * and the largest single reason was that everything the simulation did
     * between one press of "Race Weekend" and the next went unreported. A part
     * arrived and changed the car; the championship moved; somebody won the
     * Formula 2 race the player is trying to be promoted into. All of it was in
     * the state and none of it was ever said.
     *
     * Held on the instance rather than in the save because it is a report about
     * a moment, not a fact about the career — and because a save that carried a
     * queue of unread news would show somebody a race result from three weeks
     * ago the next time they opened the tab.
     */
    const [first, ...others] = roundDebrief({
      state: this.state,
      result,
      positionBefore,
      deliveries: deliveries.map((d) => ({
        department: d.project.department,
        ambition: d.project.ambition,
        efficiency: d.project.efficiency,
        passed: d.passed,
        gain: d.project.gain,
        name: nameOfJob(d.project),
        costUsd: d.project.costUsd,
      })),
    });
    this.recentStories = [...(first ? [first] : []), ...engineNews, ...others];

    return deliveries;
  }

  /**
   * The news, however the player arrived at this screen.
   *
   * After a round it is the debrief. On a fresh load it is written again from
   * the last race in the save: the hub forgot the player's own win when the page
   * was reloaded, and led with somebody else's. Before the first race it is what
   * is true of the season right now, so the hub is never blank.
   */
  private recentStories: Story[] = [];

  /** What the team asked for from the last race, and what the result did for the player. */
  lastRace: { goals: GoalResult[]; move: StandingMove; expected: number } | null = null;

  /** What the team wants from the next race. The same list the result is judged on. */
  raceGoals(): RaceGoal[] { return raceGoals(this.state); }

  /** Who this season is about, with the score between the two of you. */
  rival(): { driver: WorldDriver; won: number; lost: number; heat: number } | null {
    const r = mainRival(this.state);
    const driver = r ? findDriver(this.state.world, r.driverId) : null;
    return r && driver ? { driver, won: r.wonAgainst, lost: r.lostTo, heat: r.heat } : null;
  }

  stories(): Story[] {
    // What the player said that ended up in the paper, until the next race.
    const said = storyNews(this.state, this.round);
    return [...said, ...(this.recentStories.length > 0 ? this.recentStories
      : this.standingNews(this.state.season.tiers[this.state.tier].results.at(-1)))];
  }

  /** What is true of the season right now, and the race given if there is one. */
  private standingNews(last?: RoundResult): Story[] {
    return roundDebrief({
      state: this.state,
      // Without a race, a synthetic round with nobody in it: `roundDebrief`
      // reports only what it can find, so an empty order produces the standings
      // and paddock lines and no race result.
      result: last ?? {
        round: this.round, circuitId: this.currentCircuitId, order: [], retired: [],
        poleDriverId: '', fastestLapDriverId: '', wetRace: false, driven: false,
      },
      deliveries: [],
      positionBefore: 0,
    });
  }

  /** What the player is actually being asked to decide, most urgent first. */
  decisions(): Decision[] {
    return openDecisions(this.state, Math.max(0, this.calendar.length - this.round));
  }

  /** What the paper races are told about the player, and about a race already part run. */
  private onPaper(from?: SessionUnderWay): PaperRace {
    return {
      wet: from?.wet,
      from: from && { order: from.order, out: from.out, left: 1 - from.lap / Math.max(1, from.laps) },
      readyS: { id: this.state.playerDriverId, s: gripGainS(this.currentCircuitId, this.ready.grip) },
      drop: { id: this.state.playerDriverId, places: this.gridDrop },
    };
  }

  /**
   * Resolves the player's round on paper, for a race they chose to skip, or the
   * rest of one they started and left.
   */
  simulatePlayerRound(opts: { wet?: boolean; grid?: readonly string[] } = {}, from?: SessionUnderWay): RoundResult {
    const result = simulateRound(this.state.world, this.state.season, this.state.tier, this.chance('race'),
      { ...this.onPaper(from), ...opts });
    // Already out when they left, so what stopped them is known.
    if (from?.out.includes(this.state.playerDriverId)) result.engineBroke = from.engineBroke ?? false;
    return result;
  }

  /** The engines of this season, for a team owner. */
  private engineLog(): EngineLog | null {
    const t = this.state.team;
    if (!t) return null;
    if (t.engines?.year !== this.season.year) t.engines = newEngines(this.season.year);
    return t.engines!;
  }

  /** Places the player loses on the grid of the next main race. */
  get gridDrop(): number {
    const e = this.engineLog();
    return e ? gridDrop(e, this.round, this.calendar.length) : 0;
  }

  /** The grid of the main race, from the order of qualifying. `me` is what the list calls the player. */
  raceGrid(qualified: readonly string[], me = this.state.playerDriverId): string[] {
    return dropBack(qualified, me, this.gridDrop);
  }

  /** Where the engines stand, and what the next one will cost. */
  engines(): { used: number; allowed: number; races: number; next: string | null; nextCosts: number; drop: number } | null {
    const e = this.engineLog();
    if (!e) return null;
    const rounds = this.calendar.length;
    const allowed = enginesAllowed(rounds);
    const at = nextEngineRound(e, this.round, rounds);
    return {
      used: e.used, allowed, races: e.races, next: at === null ? null : this.calendar[at],
      nextCosts: e.used >= allowed ? GRID_DROP : 0, drop: this.gridDrop,
    };
  }

  /** Puts a new engine in early, which is how an owner picks where to lose the places. */
  fitNewEngine(): { ok: boolean; reason: string } {
    const e = this.engineLog();
    if (!e || this.seasonComplete) return { ok: false, reason: 'There is no race to fit it for.' };
    if (e.races === 0) return { ok: false, reason: 'The one in the car is new.' };
    if (this.state.weekendInProgress?.round === this.round) {
      return { ok: false, reason: 'The race weekend has started. Fit it before the next one.' };
    }
    fitEngine(e, this.round);
    return { ok: true, reason: '' };
  }

  /** The race the engine has just done, and the news if it has to be replaced. */
  private wearEngine(result: RoundResult): Story[] {
    const e = this.engineLog();
    const me = this.state.playerDriverId;
    if (!e || !result.order.includes(me)) return [];
    // A race worked out on paper says only that the car stopped.
    const broke = result.engineBroke ?? (result.retired.includes(me)
      && this.chance('engine', result.round).chance(ENGINE_SHARE * breakdownShare(this.state.world, me, result.wetRace)));
    if (!runEngine(e, broke, this.round, this.calendar.length)) return [];
    const place = getCircuit(this.currentCircuitId).name;
    const drop = this.gridDrop;
    if (!broke && !drop) return [];
    return [{
      kind: 'warning', weight: 'story', mine: true,
      headline: broke ? 'Your engine is finished' : 'Time for a new engine',
      detail: 'Engine ' + e.used + ' goes in for ' + place + '. ' + (drop
        ? 'Only ' + enginesAllowed(this.calendar.length) + ' are allowed, so you start ' + drop + ' places lower there.'
        : 'You are allowed ' + enginesAllowed(this.calendar.length) + ' this season.'),
      about: { teamIds: [this.state.teamId] },
    }];
  }

  /** Whether the next round has a sprint that has not been run yet. */
  get sprintToCome(): boolean {
    const { season, tier } = this.state;
    return hasSprint(tier, this.round) && season.tiers[tier].sprint?.round !== this.round;
  }

  /** The sprint on paper, from the order of qualifying, or the rest of one that was left. */
  simulatePlayerSprint(grid: readonly string[], from?: SessionUnderWay): SprintResult {
    return simulateSprint(this.state.world, this.state.season, this.state.tier, this.chance('sprint'),
      { ...this.onPaper(from), grid });
  }

  /** Pays out a sprint. The rest of what a race does to a career waits for the main one. */
  recordPlayerSprint(result: SprintResult): void {
    recordSprint(this.state.season, this.state.tier, result);
    // The rest of the news was written before these points were given out.
    this.recentStories = [...sprintStory(this.state, result, 'lead'), ...this.standingNews()];
  }

  /** What a simulator day and the jobs done in practice give the player this weekend. */
  get ready(): Ready {
    const w = this.state.weekendInProgress;
    const jobs = w && w.round === this.round ? w.jobs : undefined;
    return readyFrom(jobs ?? [], this.simulatorReady ? SIMULATOR_GRIP : 0);
  }

  /** True when the player has practised the next circuit in the simulator. */
  get simulatorReady(): boolean {
    return this.state.narrative.flags.simulatorPrepared === true;
  }

  /**
   * Keeps the two championships the player is not in level with the one they
   * are, by rounds completed as a fraction of the calendar.
   *
   * Fractional rather than round-for-round because the calendars are different
   * lengths — Formula 3 runs nine rounds and Formula 2 twelve — so "the same
   * round" is not a meaningful thing to keep in step. What has to be true is
   * that all three finish together.
   */
  private advanceOtherTiers(): void {
    const mine = this.state.season.tiers[this.state.tier];
    const myProgress = mine.round / Math.max(1, this.calendar.length);

    for (const tier of TIER_ORDER) {
      if (tier === this.state.tier) continue;
      const cal = this.state.world.tiers[tier].calendar.length;
      const target = Math.round(myProgress * cal);
      let guard = 0;
      while (this.state.season.tiers[tier].round < target
        && !seasonComplete(this.state.world, this.state.season, tier)) {
        recordRound(this.state.season, tier,
          simulateRound(this.state.world, this.state.season, tier,
            this.chance('others-' + tier, this.state.season.tiers[tier].round)));
        if (++guard > 60) break;
      }
    }
  }

  /** Two slots between rounds, three when the calendar leaves a longer gap. */
  private prepSlotsForNextRound(): number {
    const extra = this.round % 2 === 0 && this.hasPerk('slot') ? 1 : 0;
    return (this.round % 3 === 0 ? 3 : 2) + extra;
  }

  /** Whether the team thinks enough of the player for this. See `RECOGNITION_PERKS`. */
  hasPerk(id: PerkId): boolean {
    const at = RECOGNITION_PERKS.find((p) => p.id === id)?.at ?? Infinity;
    return (this.recognition()?.mine ?? 0) >= at;
  }

  // =======================================================================
  // The off-season
  // =======================================================================

  /**
   * Ends the season and moves the career into the next one.
   *
   * Every championship is finished first, so a player who skipped nothing and a
   * player who simulated everything reach the same off-season. Then the world's
   * own off-season runs — promotions, retirements, the market, development — and
   * only afterwards is the player placed, using the same rules.
   */
  endSeason(opts: { accept?: SeatOffer } = {}): SeasonOutcome {
    const s = this.state;
    const me = s.playerDriverId;

    // Finish anything outstanding, in every tier.
    for (const tier of TIER_ORDER) {
      let guard = 0;
      while (!seasonComplete(s.world, s.season, tier)) {
        const n = s.season.tiers[tier].round;
        recordRound(s.season, tier,
          simulateRound(s.world, s.season, tier, this.chance('rest-' + tier, n)));
        if (++guard > 60) break;
      }
    }

    archiveSeason(s);
    const myTable = sortedStandings(s.season.tiers[s.tier]);
    const myPosition = myTable.findIndex((e) => e.driverId === me) + 1;
    const myPoints = myTable.find((e) => e.driverId === me)?.points ?? 0;
    const wasTier = s.tier;
    const wasTeam = s.teamId;
    const lastMate = this.teammate();
    const ending: SeasonEnd = {
      tier: wasTier, teamId: wasTeam, trust: s.narrative.trust ?? 50,
      mateId: lastMate?.id, mateName: lastMate?.lastName,
      form: s.season.tiers[wasTier].results.map((r) => placeIn(r, me)),
    };
    // Asked for before the books close, while the season is still the one they
    // are judging.
    const offers = s.team ? [] : this.seatOffers();

    // The books close on the season that just ran, before the world moves on:
    // prize money is paid on the constructors' table as it finished, and the
    // cap audit deducts from that same table. Doing it after `runOffSeason`
    // would be auditing a championship that no longer exists.
    const teamReport = this.settleTeamSeason(myPosition);
    this.seasonHonours(myPosition);

    // --- The player's seat, before the market opens ---------------------------
    //
    // Chosen first and held through the winter, so the market fills round it.
    // It used to be the other way about: every seat was filled and the player
    // was given whatever was left, which was always the worst car on the grid,
    // champion or not.
    const seat = s.team || offers.length === 0
      ? null
      : opts.accept ?? bestOffer(offers, s);
    const promoted = seat !== null && seat.tier !== wasTier;
    const moved = seat !== null && seat.teamId !== wasTeam;
    if (seat && moved) this.takeSeat(seat);
    if (seat) {
      const renewed = moved || s.contractYears <= 1;
      s.contractYears = renewed ? seat.years : s.contractYears - 1;
      s.salaryUsd = renewed ? seat.salaryUsd : s.salaryUsd;
    }
    if (promoted) {
      s.seasonsInTier = 0;
      this.nudgeStanding({ reputation: 10 });
    } else s.seasonsInTier++;
    const left = this.keepTeammate();
    this.syncPlayerIntoWorld();

    const report = runOffSeason(s.world, s.season, this.chance('winter'), {
      playerDriverId: me,
    });
    if (seat && promoted) {
      report.promotions.push({
        driverId: me, from: wasTier, to: seat.tier, toTeamId: seat.teamId,
        championshipPosition: myPosition,
      });
    }

    /**
     * Four seasons in a junior tier without getting out of it and the seat goes.
     *
     * FOUR, NOT THREE. The first version of this was three, and `probe:save`
     * showed what that actually meant: a career simulated with no training at
     * all ended in Formula 3 in its third season, every time. A rookie starts
     * below the field on purpose and three seasons is not enough runway to close
     * that gap even playing well. It still has to bite, or the ladder has no
     * stakes. Four seasons is roughly one wasted year of grace.
     */
    if (!s.team && s.tier !== 'F1' && !promoted && s.seasonsInTier >= JUNIOR_SEASONS) {
      s.endedReason = `Dropped after ${s.seasonsInTier} seasons in ${TIER_CAR[s.tier].shortName} ` +
        'without a promotion.';
    }

    const summary: SeasonSummary = {
      year: s.season.year,
      championByTier: Object.fromEntries(report.champions.map((c) => [c.tier, c.driverId])),
      constructorByTier: Object.fromEntries(
        report.constructorChampions.map((c) => [c.tier, c.teamId])),
      playerTier: wasTier,
      playerPosition: myPosition,
      playerPoints: myPoints,
      playerTeamId: wasTeam,
      promoted,
    };
    s.history.push(summary);

    // --- The ratings model's own year-end ----------------------------------
    //
    // Two counters and one contract. `recordSeasonInRecord` is what makes the
    // `Championship Top 5` accolade a real count rather than a label, and the
    // contract is either signed with the new seat or ages by a year at the same
    // one, which is what `Years with Team` on the recognition screen is.
    const ratings = this.ratingsState;
    ratings.bestResults = bestResults(s);
    ratings.milestones ??= milestonesOf(s);
    noteSeason(ratings.milestones, {
      year: summary.year, tier: wasTier, champion: myPosition === 1,
      promotedTo: promoted ? s.tier : undefined,
    });
    const before = { ...ratings.record };
    recordSeasonInRecord(ratings.record, myPosition);
    const reward = accoladeReward(before, ratings.record);
    const me2 = this.playerRaw();
    applyMove(me2, { delta: reward.delta }, s.seed);
    this.takeAttributes(me2);
    if (moved) {
      this.resetContractGoal();
      s.narrative.trust = 50;
    } else {
      ratings.contract.seasonsAtTeam++;
    }

    // Age the player alongside everybody else.
    s.player.age++;
    s.player.experience++;
    this.developPlayer();

    s.season = startSeason(s.world);
    s.prepSlotsLeft = 3;
    s.narrative.preContract = undefined;
    s.narrative.payRise = undefined;
    s.narrative.pressure = clamp(s.narrative.pressure * 0.5 + 12, 0, 100);
    this.refreshRivalries();
    // The team's own new year: ledger reset and next season's fixed bill charged.
    // After the world's off-season, because the wage bill depends on which driver
    // the market left in the second car.
    this.rollTeamIntoNextSeason();
    installWorld(s.world);
    this.events.newSeason(this, ending);
    // The winter, as news. `runOffSeason` has always returned every promotion,
    // retirement and signing it made; until now they were rendered as a list of
    // ids on one screen and thrown away.
    this.recentStories = [...offSeasonStories(s, report), ...(left ? [left] : [])];
    return { report, summary, promoted, moved, team: teamReport, stories: this.recentStories };
  }

  /**
   * The seats on the table for next season, best first within each championship.
   *
   * Only for a driver career, and only once the season has been run: this is
   * what the end-of-season screen shows, and `endSeason` accepts one of them.
   */
  seatOffers(): SeatOffer[] {
    if (this.state.team) return [];
    const position = this.championshipPosition;
    const offers = seatOffers({
      state: this.state,
      ratings: this.ratings(),
      championshipPosition: position,
      promotedByRule: position > 0 && position <= PROMOTIONS_PER_TIER,
      preContract: this.state.narrative.preContract ?? null,
    });
    const promised = this.promisedSeat(offers);
    const all = promised ? [...offers, promised] : offers;
    // They promised more money for next year, so that is what the paper says.
    const { tier, seasonsInTier, salaryUsd, narrative } = this.state;
    if (narrative.payRise) for (const o of all) if (o.renewal) o.salaryUsd = Math.max(o.salaryUsd, salaryUsd ?? 0);
    if (tier === 'F1') return all;
    // Nobody is offered a fifth year in a junior championship, and the fourth says it is the last.
    if (seasonsInTier >= JUNIOR_SEASONS - 1) return all.filter((o) => o.tier !== tier);
    if (seasonsInTier === JUNIOR_SEASONS - 2) {
      for (const o of all) if (o.tier === tier) o.note += ' It would be your fourth year here, and nobody gets a fifth.';
    }
    return all;
  }

  /** A seat somebody in the story found for the player, unless it was coming anyway. */
  private promisedSeat(offers: readonly SeatOffer[]): SeatOffer | null {
    const s = this.state;
    const teamId = s.narrative.seatPromise;
    const teams = teamsByPace(s.world, s.tier);
    const rank = teams.findIndex((t) => t.id === teamId);
    if (!teamId || rank < 0 || teamId === s.teamId || offers.some((o) => o.teamId === teamId)) return null;
    const pay = offers.filter((o) => o.tier === s.tier).reduce((a, o) => Math.max(a, o.salaryUsd), s.salaryUsd ?? 0);
    return {
      teamId, tier: s.tier, renewal: false, years: s.tier === 'F1' ? 2 : 1, salaryUsd: pay,
      role: 'Equal terms',
      target: rank < teams.length / 3 ? 'I expect podiums, and not only one.' : 'I want points most weekends.',
      note: 'I said the seat was yours. It still is.',
    };
  }

  /** What a championship finish does for a name. */
  private seasonHonours(position: number): void {
    const weight = this.state.tier === 'F1' ? 1.6 : this.state.tier === 'F2' ? 1.2 : 1;
    const by = position === 1 ? 8 : position === 2 ? 4 : position === 3 ? 2 : 0;
    if (by > 0) this.nudgeStanding({ reputation: by * weight, fanRating: by * weight });
  }

  private nudgeStanding(by: Partial<StandingMove>): void {
    const n = this.state.narrative;
    n.reputation = clamp(n.reputation + (by.reputation ?? 0), 0, 100);
    n.fanRating = clamp(n.fanRating + (by.fanRating ?? 0), 0, 100);
    n.pressure = clamp(n.pressure + (by.pressure ?? 0), 0, 100);
    // Trust fades: a good spring does not carry a bad autumn.
    const trust = n.trust ?? 50;
    n.trust = clamp((by.trust === undefined ? trust : 50 + (trust - 50) * 0.94) + (by.trust ?? 0), 0, 100);
  }

  /** Puts the player in the seat they chose. Whoever was slower in that team makes way. */
  private takeSeat(seat: SeatOffer): void {
    const s = this.state;
    const holders = s.world.tiers[seat.tier].drivers
      .filter((d) => d.teamId === seat.teamId && !d.reserve && !d.retired)
      .sort((a, b) => a.skill - b.skill);
    if (holders.length >= 2) {
      holders[0].reserve = true;
      holders[0].contractYears = 0;
    }
    this.moveSelfTo(seat.tier, seat.teamId);
    s.tier = seat.tier;
    s.teamId = seat.teamId;
    this.uniqueNumber();
  }

  /**
   * Keeps the player's race number, unless somebody in the new championship is
   * already on it.
   */
  private uniqueNumber(): void {
    const s = this.state;
    const taken = new Set(raceSeats(s.world, s.tier)
      .filter((d) => d.id !== s.playerDriverId).map((d) => d.raceNumber));
    if (taken.has(s.player.raceNumber)) {
      s.player.raceNumber = availableNumbers(taken)[0] ?? s.player.raceNumber;
    }
  }

  /** Moves the player's world record into a new tier and team. */
  private moveSelfTo(tier: TierId, teamId: string): void {
    const s = this.state;
    const existing = findDriver(s.world, s.playerDriverId);
    if (existing) {
      transfer(s.world, s.playerDriverId, teamId, tier);
    } else {
      const rec = playerAsWorldDriver(s);
      rec.tier = tier;
      rec.teamId = teamId;
      s.world.tiers[tier].drivers.push(rec);
    }
  }

  /**
   * A season of racing makes the player better.
   *
   * The same curve every other driver is on — see `ageDrivers` — so the player
   * is not on a privileged development track. What the player has that the AI
   * does not is the preparation slots between rounds, which is where a career's
   * choices actually show up in the driver.
   */
  private developPlayer(): void {
    const p = this.state.player;
    if (p.age <= 26) {
      p.skill = clamp01(p.skill + 0.013);
      p.consistency = clamp01(p.consistency + 0.017);
      p.racecraft = clamp01(p.racecraft + 0.015);
      p.tyreManagement = clamp01(p.tyreManagement + 0.012);
    } else if (p.age <= 33) {
      p.consistency = clamp01(p.consistency + 0.005);
      p.racecraft = clamp01(p.racecraft + 0.006);
    } else {
      p.skill = clamp01(p.skill - 0.012);
    }
    this.syncPlayerIntoWorld();
  }

  /**
   * Writes the player's profile back into the world's copy of their record.
   *
   * The world holds a `WorldDriver` for the player so that the transfer market,
   * the standings and `raceSeats` all see them as one of the field. That copy is
   * derived, not authoritative — the profile is — so it has to be refreshed
   * whenever the profile changes, or the player trains all season and the grid
   * keeps racing last year's version of them.
   */
  syncPlayerIntoWorld(): void {
    const s = this.state;
    const rec = findDriver(s.world, s.playerDriverId);
    if (!rec) return;
    const fresh = playerAsWorldDriver(s);
    Object.assign(rec, fresh, { tier: rec.tier, teamId: rec.teamId });
  }

  // =======================================================================
  // Preparation between rounds
  // =======================================================================

  /**
   * Spends a preparation slot.
   *
   * These are the answer to "what do you do between races", and every one of
   * them reaches something the simulation reads: training moves a driver
   * attribute the AI's own model uses, a factory visit moves department morale
   * which decides what an upgrade costs, and a media day moves fan rating which
   * decides which sponsors will talk.
   */
  spendPrepSlot(kind: 'train' | 'simulator' | 'media' | 'factory' | 'sponsor' | 'rest',
    attribute?: keyof PlayerProfile): boolean {
    const s = this.state;
    if (s.prepSlotsLeft <= 0) return false;
    // A second day on the same circuit teaches nothing new.
    if (kind === 'simulator' && this.simulatorReady) return false;
    s.prepSlotsLeft--;

    switch (kind) {
      case 'train': {
        const key = attribute ?? 'skill';
        const v = s.player[key];
        if (typeof v === 'number') {
          // Diminishing returns: the closer to the ceiling, the less a week buys.
          (s.player[key] as number) = clamp01(v + trainingGain(v));
        }
        break;
      }
      case 'simulator':
        s.narrative.flags.simulatorPrepared = true;
        break;
      /**
       * A media day and a factory visit are the two ends of the same trade, and
       * BOTH ENDS ARE NOW REAL.
       *
       * They used to move `narrative.departmentMorale` only. In a My Team career
       * that record is a mirror — the authoritative morale lives on the
       * department, because that is what `projectCostUsd` and `qcFailureChance`
       * read — so the whole mechanic was moving a copy nothing consulted. A day
       * at the factory now genuinely makes the next aero package cheaper and
       * more likely to pass, and a day in front of the cameras genuinely does
       * not.
       */
      case 'media':
        this.nudgeStanding({ fanRating: 4, reputation: s.team ? 0 : 1 });
        this.nudgeEveryDepartment(-2);
        break;
      case 'factory':
        this.nudgeEveryDepartment(5);
        // For a hired driver it is the people who decide on the next contract.
        if (!s.team) this.nudgeStanding({ trust: 3 });
        break;
      // Pressure comes off consistency, so a quiet day is worth something too.
      case 'rest':
        this.nudgeStanding({ pressure: -8 });
        break;
      case 'sponsor':
        if (s.team) {
          s.team.cashUsd += 750_000;
          s.team.ledger.commercialUsd += 750_000;
        }
        break;
    }

    this.syncPlayerIntoWorld();
    return true;
  }

  // =======================================================================
  // Rivalries
  // =======================================================================

  private seedRivalries(rng: Rng): void {
    const field = raceSeats(this.state.world, this.state.tier)
      .filter((d) => d.id !== this.state.playerDriverId);
    // The two quickest in the tier, plus the teammate: the drivers the player
    // will actually be measured against.
    const ranked = field.slice().sort((a, b) => b.skill - a.skill).slice(0, 2);
    const mate = field.find((d) => d.teamId === this.state.teamId);
    const set = new Set<WorldDriver>(ranked);
    if (mate) set.add(mate);

    for (const d of set) {
      this.state.narrative.rivalries.push({
        driverId: d.id,
        heat: rng.range(10, 30),
        state: 'none',
        declared: false,
        wonAgainst: 0,
        lostTo: 0,
      });
    }
  }

  private updateRivalries(result: RoundResult): void {
    const s = this.state;
    const mine = result.order.indexOf(s.playerDriverId);
    if (mine < 0) return;
    const table = sortedStandings(s.season.tiers[s.tier]);
    const at = table.findIndex((e) => e.driverId === s.playerDriverId);

    // Somebody the player keeps meeting: next to them on the road and next to
    // them in the championship. That is how a rivalry starts without anybody
    // declaring one.
    const near = new Set([table[at - 1], table[at + 1]]
      .filter((e) => e && e.points > 0).map((e) => e.driverId));
    for (const id of [result.order[mine - 1], result.order[mine + 1]]) {
      if (id && near.has(id) && !s.narrative.rivalries.some((r) => r.driverId === id)) {
        s.narrative.rivalries.push({
          driverId: id, heat: 22, state: 'none', declared: false, wonAgainst: 0, lostTo: 0 });
      }
    }
    for (const r of s.narrative.rivalries) {
      const theirs = result.order.indexOf(r.driverId);
      if (theirs < 0) continue;
      if (theirs > mine) r.wonAgainst++; else r.lostTo++;
      const gap = Math.abs(theirs - mine);
      // Finishing next to somebody builds it; so does fighting them for the title.
      const by = (gap <= 2 ? 7 : gap <= 5 ? 1 : -2) + (near.has(r.driverId) ? 3 : 0);
      r.heat = clamp(r.heat + by, 0, 100);
      if (r.heat > 75) r.state = 'feud';
      else if (r.heat > 50) r.state = 'hostile';
      else if (r.heat > 25) r.state = 'cordial';
      else r.state = 'none';
    }
  }

  /**
   * A new season's rivalries.
   *
   * Anybody still on the same grid is carried over, a little cooler. The rest
   * are replaced by the people this season will be about: the new teammate, and
   * the drivers in cars like the player's own.
   */
  private refreshRivalries(): void {
    const s = this.state;
    const field = raceSeats(s.world, s.tier).filter((d) => d.id !== s.playerDriverId);
    const here = new Set(field.map((d) => d.id));
    s.narrative.rivalries = s.narrative.rivalries.filter((r) => here.has(r.driverId));
    for (const r of s.narrative.rivalries) {
      r.heat = Math.max(10, r.heat * 0.7);
      r.wonAgainst = 0;
      r.lostTo = 0;
    }
    const rng = this.chance('rivals');
    const teams = teamsByPace(s.world, s.tier).map((t) => t.id);
    const mine = teams.indexOf(s.teamId);
    const closeness = (d: WorldDriver): number =>
      Math.abs(teams.indexOf(d.teamId) - mine) + Math.abs(d.skill - s.player.skill) * 12;
    const wanted = [
      ...field.filter((d) => d.teamId === s.teamId),
      ...field.filter((d) => d.teamId !== s.teamId).sort((a, b) => closeness(a) - closeness(b)).slice(0, 2),
    ];
    for (const d of wanted) {
      if (s.narrative.rivalries.some((r) => r.driverId === d.id)) continue;
      s.narrative.rivalries.push({
        driverId: d.id, heat: rng.range(14, 30), state: 'none', declared: false, wonAgainst: 0, lostTo: 0,
      });
    }
  }

  /** Names a driver as a declared rival, which raises what beating them is worth. */
  declareRivalry(driverId: string): void {
    const existing = this.state.narrative.rivalries.find((r) => r.driverId === driverId);
    if (existing) {
      existing.declared = true;
      existing.heat = Math.max(existing.heat, 55);
      return;
    }
    this.state.narrative.rivalries.push({
      driverId, heat: 55, state: 'hostile', declared: true, wonAgainst: 0, lostTo: 0,
    });
  }

  // =======================================================================
  // Driver ratings — issue #77
  // =======================================================================
  //
  // EVERY SCREEN READS THESE. None of them recomputes a rating from a driver
  // attribute, and `probe:ratings` §6 greps `src/ui/` to prove it. The model
  // itself is `src/career/DriverRatings.ts`; what is here is the wiring
  // between it and the career it describes.

  /** The stored half of the model. Always present — the codec backfills it. */
  get ratingsState(): RatingsState {
    this.state.ratings ??= emptyRatingsState(0, this.state.season.year);
    return this.state.ratings;
  }

  /**
   * The player as a driver record, WITHOUT the pressure penalty.
   *
   * `playerAsWorldDriver` bakes the pressure erosion into `consistency`,
   * correctly, because that is the record the simulation races. The ratings
   * model must not read that one, for two separate reasons and the second is
   * the serious one:
   *
   *   · It applies pressure itself, to FOC, so reading the pre-eroded record
   *     would count the same penalty twice.
   *   · `applyRoundToRatings` writes the moved record BACK to the profile. Do
   *     that through the eroded copy and the penalty is re-applied and stored
   *     on every single round. `probe:ratings` §4 measured it: 340 weekends of
   *     winning finished with FOC at **17**, from a start of 64, on a driver
   *     who had done nothing wrong. A mirror written back into its own source
   *     is the same species of bug as `narrative.departmentMorale`.
   */
  private playerRaw(): WorldDriver {
    return { ...playerAsWorldDriver(this.state), consistency: this.state.player.consistency };
  }

  /** The player's ratings, right now. */
  ratings(): DriverRatings {
    return ratingsFor(this.playerRaw(), {
      pressure: this.state.narrative.pressure,
      starts: this.experienceStarts(),
    });
  }

  /** Races that count towards experience: the ones started, and any an accolade added. */
  private experienceStarts(): number {
    return this.ratingsState.record.starts + (this.ratingsState.extraStarts ?? 0);
  }

  /** Anybody's ratings, right now. The one entry point for the AI's numbers. */
  ratingsOf(driverId: string): DriverRatings | null {
    if (driverId === this.state.playerDriverId) return this.ratings();
    const d = findDriver(this.state.world, driverId);
    return d ? ratingsFor(d) : null;
  }

  /** The ceiling on each of the player's attributes. */
  ratingCaps(): Record<RatingKey, number> {
    return capsFor(this.playerRaw(), this.state.seed);
  }

  /** Race starts, exactly counted. */
  starts(): number { return this.ratingsState.record.starts; }

  /** The team's expectation of this contract. */
  contractGoal(): ContractGoal { return this.ratingsState.contract; }

  /**
   * Sets a fresh goal against the rating the player is on today.
   *
   * Called at creation and on every move of team, because a target set against
   * the rating a Formula 3 rookie carried is not a target a Formula 1 seat
   * would set. `seasonsAtTeam` resets with it: recognition is loyalty to THIS
   * garage, not tenure in the sport.
   */
  resetContractGoal(): void {
    const r = this.ratingsState;
    r.contract = newContractGoal(
      this.ratings().rtg, this.state.season.year, this.ratingCaps());
  }

  /**
   * One race weekend, folded into the model.
   *
   * The order matters and is the whole of the method: the counters move first
   * (so `starts` is right when experience is computed), then the pure move is
   * computed against the driver as they were, then it is applied and capped,
   * then the sample is appended. Doing the sample before the move would draw a
   * chart of the driver who turned up rather than the one who left.
   */
  private applyRoundToRatings(result: RoundResult, pointsScored: number): void {
    const s = this.state;
    const r = this.ratingsState;
    if (result.order.indexOf(s.playerDriverId) < 0) return;

    r.milestones ??= milestonesOf(s);
    noteRound(r.milestones, s, result, r.record);
    const was = { ...r.record };
    recordRoundInRecord(r.record, result, s.playerDriverId, pointsScored);
    const reward = accoladeReward(was, r.record);
    r.extraStarts = (r.extraStarts ?? 0) + reward.starts;

    const me = this.playerRaw();
    const mate = this.teammate();
    const move = moveForRound(me, {
      world: s.world,
      season: s.season,
      tier: s.tier,
      driverId: s.playerDriverId,
      result,
      teammateId: mate?.id,
      pressure: s.narrative.pressure,
      starts: this.experienceStarts(),
      bonus: reward.delta,
    });
    for (const a of reward.earned) move.notes.push(a.name + ': ' + accoladeRewardText(a) + '.');

    // The move lands on the PROFILE, which is authoritative, and is then
    // mirrored into the world by `syncPlayerIntoWorld`. Writing it to the world
    // record instead would be overwritten by the very next sync — this project
    // has shipped that exact bug as `narrative.departmentMorale` (§6, prep
    // slots), a mirror nothing consulted.
    const before: WorldDriver = { ...me };
    applyMove(before, move, s.seed);
    this.takeAttributes(before);
    this.syncPlayerIntoWorld();

    r.history.push(move.sample);
    if (r.history.length > HISTORY_LIMIT) {
      r.history.splice(0, r.history.length - HISTORY_LIMIT);
    }
    this.lastRatingMove = move;
  }

  private takeAttributes(from: WorldDriver): void {
    for (const key of ['skill', 'racecraft', 'consistency', 'tyreManagement',
      'wetSkill', 'aggression'] as const) {
      this.state.player[key] = from[key];
    }
  }

  /** What the last weekend did, for the debrief and the reveal screen. */
  lastRatingMove: RatingMove | null = null;

  /**
   * The reveal, as the screen shows it: now, then, and the change.
   *
   * `86.png` prints a delta beside every attribute and a running progress
   * figure under it. Both come from here rather than from the screen, so the
   * "+8,171" and the bar cannot disagree about which two numbers they are the
   * difference between.
   */
  ratingsReveal(): {
    now: DriverRatings;
    previous: DriverRatings | null;
    caps: Record<RatingKey, number>;
    deltaPoints: Record<RatingKey, number>;
  } {
    const now = this.ratings();
    const previous = this.ratingsState.lastRevealed;
    const caps = this.ratingCaps();
    const deltaPoints = {} as Record<RatingKey, number>;
    for (const k of RATING_KEYS) {
      const was = previous ? previous[k] : 0;
      deltaPoints[k] = levelToPoints(now[k]) - levelToPoints(was);
    }
    return { now, previous, caps, deltaPoints };
  }

  /** Marks the reveal as seen, so the next one shows the change since this. */
  markRatingsRevealed(): void {
    this.ratingsState.lastRevealed = this.ratings();
  }

  /** Every accolade with its tier and its count. */
  accolades(): AccoladeProgress[] {
    const rec = this.ratingsState.record;
    return ACCOLADES.map((a) => accoladeProgress(a, rec));
  }

  /**
   * The recognition split against the other car.
   *
   * Null when there is no other car — a Formula 3 team the player has joined
   * always has one, but a career mid-transfer briefly does not, and a screen
   * that divides by a missing team-mate is a screen that prints NaN%.
   */
  recognition(): (RecognitionSplit & { teammate: WorldDriver }) | null {
    const mate = this.teammate();
    if (!mate) return null;
    const r = this.ratingsState;
    return {
      ...recognitionFor({
        mine: this.ratings(),
        theirs: ratingsFor(mate),
        seasonsAtTeam: r.contract.seasonsAtTeam,
        contractYears: this.state.contractYears,
        meetings: r.recognition.meetings,
        academyChoice: r.recognition.academyChoice,
      }),
      teammate: mate,
    };
  }

  /**
   * A meeting with the principal, bought with a preparation slot.
   *
   * REACHES `spendPrepSlot` RATHER THAN REIMPLEMENTING IT. §7 records that
   * method as fully built and unreachable; a second morale path here would
   * have been a fifth derivation of a fact that already has one. The slot is
   * spent as a factory day — which is what a meeting in the factory is — and
   * the meeting is counted on top, because recognition is what the meeting
   * buys and morale is what the day buys.
   */
  takeMeeting(): { ok: boolean; reason: string } {
    if (this.state.prepSlotsLeft <= 0) {
      return { ok: false, reason: 'No free days left before the next race.' };
    }
    this.spendPrepSlot('factory');
    this.ratingsState.recognition.meetings++;
    return { ok: true, reason: 'A morning at the factory, and they noticed.' };
  }

  /**
   * The driver market, as `88.png` draws it.
   *
   * The player's own tier, so a Formula 3 driver looks at Formula 3 and a
   * Formula 1 one looks at Formula 1. Reads the ratings model — market value
   * and acclaim are both functions of the rating, which is why the model had
   * to exist before this screen could.
   */
  market(sort: MarketSort = 'acclaim'): MarketEntry[] {
    return sortMarket(buildMarket({
      world: this.state.world,
      tier: this.state.tier,
      playerDriverId: this.state.playerDriverId,
      playerStarts: this.experienceStarts(),
      pressure: this.state.narrative.pressure,
      seed: this.state.seed,
      teamName: (id) => this.teamNameOf(id),
    }), sort);
  }

  // =======================================================================
  // My Team — the money and the factory
  // =======================================================================

  get myTeam(): MyTeamState | null { return this.state.team; }

  /** What the team was founded with. A driver's career has the usual ones. */
  get rules(): Readonly<TeamRules> { return rulesOf(this.state.team); }

  /** Where the player's team is in the constructors' championship. */
  get constructorPosition(): number {
    return sortedConstructors(this.state.season.tiers[this.state.tier])
      .findIndex((e) => e.teamId === this.state.teamId) + 1;
  }

  /** The player's own constructor, as the world holds it. */
  myTeamRecord(): WorldTeam | null {
    const t = this.state.team;
    return t ? findTeam(this.state.world, t.teamId) ?? null : null;
  }

  /**
   * Rebuilds the grid overlay from the world.
   *
   * CALLED AFTER EVERY MUTATION, AND IT HAS TO BE. `installWorld` converts each
   * `WorldTeam` into a plain `Team` by calling `performanceOf` ONCE, and that
   * `Team` is what `getTeam` hands to `CarEntry`. So an upgrade written into
   * `world` and not re-installed is an upgrade the physics will never see —
   * which is precisely the class of bug this whole design exists to eliminate,
   * reintroduced one layer higher up. Every method below that changes a car, a
   * colour or a name ends with this call.
   */
  private refreshGrid(): void {
    installWorld(this.state.world);
  }

  /** The second driver at the player's team, whoever it currently is. */
  teammate(): WorldDriver | null {
    // ANY CAREER, NOT ONLY MY TEAM. This used to return `null` outright when
    // `state.team` was null, i.e. for every driver career there has ever been
    // — and a Formula 3 rookie has a team-mate, in the same car, which is the
    // only fair comparison in motorsport. Three things read this and all three
    // were dead: the racecraft term in `moveForRound`, the recognition split,
    // and the comparison screen's default opponent. The recognition screen
    // said "you do not have one at the moment" to somebody sitting next to one.
    //
    // My Team is unchanged by the generalisation: its player is in F1 at
    // `state.teamId === team.teamId`, so the same filter finds the same driver.
    const t = this.state.team;
    const seats = this.state.world.tiers[this.state.tier].drivers.filter(
      (d) => d.teamId === this.state.teamId && !d.reserve && !d.retired
        && d.id !== this.state.playerDriverId);
    const mate = seats[0] ?? null;
    if (!t) return mate;
    // The stored id is a convenience for screens; the world is the truth, and
    // the transfer market can change it behind the player's back between
    // seasons. Resyncing here means the two can never disagree.
    if (mate) t.teammateDriverId = mate.id;
    return mate;
  }

  /**
   * Charges the season's fixed bill, up front.
   *
   * ANNUALLY AND IN ADVANCE, rather than accruing per round, because the cost
   * cap is an annual limit and a player deciding whether they can afford a
   * concept project in round two needs to know what the wage bill is going to
   * be by round eleven. Accruing would let somebody commission everything early
   * and discover in October that the staff they employ had been counting
   * against the cap the whole time. This way the headroom on the screen is the
   * real headroom.
   */
  beginTeamSeason(): void {
    const t = this.state.team;
    if (!t) return;
    const factory = factoryAnnualCostUsd(t.departments);
    const mate = this.teammate();
    const engine = engineOffers(t.teamId, this.state.season.year, this.state.narrative.reputation)
      .find((o) => o.unit.id === t.powerUnitId);

    t.ledger.staffUsd = factory.staffUsd;
    t.ledger.facilityUsd = factory.facilityUsd;
    // The owner-driver takes no salary. The second car does.
    t.ledger.salariesUsd = mate?.salaryUsd ?? 0;
    t.ledger.engineUsd = engine?.costUsd ?? 0;

    t.cashUsd -= t.ledger.staffUsd + t.ledger.facilityUsd
      + t.ledger.salariesUsd + t.ledger.engineUsd;
    this.refreshGrid();
  }

  /** Cap already committed this season, including the full-season factory bill. */
  capCommittedUsd(): number {
    const t = this.state.team;
    return t ? capSpent(t.ledger) : 0;
  }

  /** How much of the cost cap is left to commit. Negative after a breach, endless without a cap. */
  capHeadroomUsd(): number {
    return capOf(this.rules) - this.capCommittedUsd();
  }

  /**
   * Whether a commitment is allowed, and what it would cost.
   *
   * Returns rather than throws, because every screen that can spend money has
   * to be able to show the reason BEFORE the button is pressed. A cap breach is
   * a decision the player is entitled to make deliberately, so `overCap` is
   * reported rather than refused — the caller confirms it, naming the penalty.
   */
  canCommit(costUsd: number, opts: { underCap: boolean }): CommitCheck {
    const t = this.state.team;
    if (!t) return { ok: false, overCap: false, reason: 'Not a My Team career.' };
    if (costUsd > t.cashUsd) {
      return {
        ok: false, overCap: false,
        reason: `Costs $${fmtM(costUsd)}M and there is $${fmtM(t.cashUsd)}M in the bank.`,
      };
    }
    if (opts.underCap && costUsd > this.capHeadroomUsd()) {
      const over = costUsd - this.capHeadroomUsd();
      return {
        ok: true, overCap: true,
        reason: `Takes you $${fmtM(over)}M past the cost cap. `
          + breachPenaltyFor(this.capCommittedUsd() + costUsd, this.rules).summary,
      };
    }
    return { ok: true, overCap: false, reason: '' };
  }

  /**
   * The gate every commitment goes through.
   *
   * WHY THIS IS SEPARATE FROM `canCommit`, AND WHY IT HAD TO BE. `canCommit`
   * reports; this one decides. The first version of this code had only the
   * reporter, and every commit path checked its `ok` field — which is TRUE for
   * an over-cap commitment, because being able to afford something and being
   * allowed to buy it are different questions. So a career that spent
   * aggressively sailed straight past the cost cap to $160M of a $135M ceiling
   * without anything stopping it, and `probe:myteam` reported exactly that on
   * its first run: "committed $160.2M against a $135M cap without being
   * stopped". The cap was a displayed number, which is the one thing this whole
   * design says a management system must never be.
   *
   * A breach is still a decision the player is entitled to make — it is a real
   * thing teams do — so it is not forbidden. It requires `allowBreach`, which
   * the screen only passes after a confirmation naming the penalty.
   */
  private gate(costUsd: number, underCap: boolean, allowBreach: boolean): CommitCheck {
    const check = this.canCommit(costUsd, { underCap });
    if (!check.ok) return check;
    if (check.overCap && !allowBreach) {
      return { ok: false, overCap: true, reason: check.reason, needsConfirmation: true };
    }
    return check;
  }

  /** The five manufacturers, and whether each will deal with this team today. */
  engineOffers(): ReturnType<typeof engineOffers> {
    const t = this.state.team;
    return engineOffers(
      t?.teamId ?? this.state.teamId,
      this.state.season.year,
      this.state.narrative.reputation);
  }

  /**
   * Who the player could put in the second car.
   *
   * Two sources, and both are real people in this save's world rather than a
   * list of names on a screen: drivers who currently hold no seat — reserves,
   * anyone the market left over — and a generated pool of free agents for this
   * season. Whoever is signed becomes a `WorldDriver` and races.
   */
  driverMarket(): WorldDriver[] {
    const world = this.state.world;
    const mate = this.teammate();
    const seatless = TIER_ORDER.flatMap((tier) => world.tiers[tier].drivers)
      .filter((d) => !d.retired && d.reserve && d.id !== this.state.playerDriverId
        && d.id !== mate?.id);
    // Seeded on the season as well as the career, so the market changes between
    // years rather than offering the same eight people for a decade.
    const fresh = generateFreeAgents(
      new Rng((this.state.seed ^ 0x63a1d7f5) + this.state.season.year * 7919),
      15, this.state.season.year)
      // Six of every kind, and then only more of the young ones.
      .filter((d, i) => i < 6 || isBeginner(d))
      // The pool a new team picks from uses the same numbered ids. Sharing them made
      // whoever is number one here pass for the driver already in the second car.
      .map((d) => ({ ...d, id: d.id.replace('agent-', 'free-') }))
      .map((d) => isBeginner(d) ? beginner(d, this.state.seed) : d);
    const names = new Set(TIER_ORDER.flatMap((tier) => world.tiers[tier].drivers)
      .map((d) => d.firstName + ' ' + d.lastName));
    const unknown = fresh.filter((d) => !names.has(d.firstName + ' ' + d.lastName));
    return [...seatless, ...unknown].sort((a, b) => b.skill - a.skill);
  }

  /** True for somebody new whom nobody from this team has watched. */
  unscouted(d: WorldDriver): boolean {
    return !!this.state.team && d.id.startsWith('free-') && isBeginner(d)
      && !this.state.team.scouted?.includes(d.id) && !findDriver(this.state.world, d.id);
  }

  /** The people who are free to sign. Of a beginner there is only a guess, and everything shown is worked out from it. */
  freeDrivers(sort: MarketSort, where: (d: WorldDriver) => string): MarketEntry[] {
    const rows = marketRows(this.driverMarket(), this.state.seed, where).map((row) => {
      if (!this.unscouted(row.driver)) return row;
      const guess = guessOf(row.driver, this.state.seed), ratings = { ...row.ratings, rtg: Math.round((guess[0] + guess[1]) / 2) };
      return { ...row, ratings, guess, acclaim: 0, marketValueUsd: marketValueUsd(row.driver, ratings) };
    });
    return sortMarket(rows, sort);
  }

  /** Pays somebody to go and watch a beginner. */
  scout(driver: WorldDriver): { ok: boolean; reason: string } {
    const t = this.state.team;
    if (!t || !this.unscouted(driver)) return { ok: false, reason: 'Everybody knows how good they are.' };
    const check = this.canCommit(SCOUT_USD, { underCap: false });
    if (!check.ok) return { ok: false, reason: check.reason };
    t.cashUsd -= SCOUT_USD;
    t.ledger.salariesUsd += SCOUT_USD;
    (t.scouted ??= []).push(driver.id);
    return { ok: true, reason: '' };
  }

  /** The circuits still to come this season, or all of them once it is over. */
  circuitsLeft(): readonly string[] {
    const left = this.calendar.slice(this.round);
    return left.length > 0 ? left : this.calendar;
  }

  /**
   * What a project would cost and deliver, before it is commissioned.
   *
   * `lapS` is seconds a lap, averaged over the races that are left, worked out by
   * putting the finished part on this car. `stops` is how often the car breaks down
   * with it. A `step` of the tree finds more or less than an ordinary job of its size.
   */
  quoteProject(department: DepartmentId, ambition: Ambition, efficiency = false, step?: TreeStep): {
    costUsd: number; rounds: number; gain: number; qcFailure: number; lapS: number; stops: number; use: AeroUse | null;
  } {
    const t = this.state.team;
    const team = this.myTeamRecord();
    const spec = AMBITION[ambition];
    const dept = t?.departments[department]
      ?? { level: 1, staff: MIN_STAFF, morale: 50 };
    // Every step of the tree is a new idea, so nothing is lost by having done small ones before.
    const gain = step ? projectGain(spec, { ...dept, smallSteps: 0 }, department, efficiency, team?.upgrades) * step.worth
      : projectGain(spec, dept, department, efficiency, team?.upgrades);
    const key = upgradeKey(department, efficiency);
    return {
      costUsd: projectCostUsd(spec, department, dept.morale, efficiency),
      rounds: projectRounds(spec, dept, this.rules),
      gain,
      qcFailure: qcFailureChance(spec, dept, this.rules, testFactor(t?.departments.durability.level ?? 0)),
      lapS: this.lapGainOf(key, gain),
      stops: this.stopsWith(key, gain),
      use: department === 'aero' ? aeroUse(ambition, step?.computer) : null,
    };
  }

  /** What a step of the tree would cost and deliver. */
  quoteStep(s: TreeStep): ReturnType<Career['quoteProject']> { return this.quoteProject(s.department, s.size, !!s.efficiency, s); }

  /** The chance that this car breaks down in a race, with a gain in one area. */
  stopsWith(key: keyof TeamUpgrades, gain = 0): number {
    const team = this.myTeamRecord();
    if (!team) return 0;
    const now = team.upgrades ?? emptyUpgrades();
    return performanceOf({ ...team, upgrades: { ...now, [key]: Math.max(now[key], Math.min(UPGRADE_LIMIT[key], now[key] + gain)) } }).failureRate;
  }

  /**
   * What is left of the wind tunnel and the computers until the next period begins.
   *
   * The first half of a season goes by last year's championship and the second by this one's.
   */
  aeroHours(): { share: number; place: number | null; hours: number; runs: number; hoursLeft: number; runsLeft: number; racesToNew: number } {
    const t = this.state.team!, half = t.halfTime?.season === this.season.year ? t.halfTime.place : null;
    const place = half ?? t.lastPosition ?? null, share = aeroShare(place);
    const period = Math.floor(this.round / PERIOD_RACES);
    const log = t.aeroLog?.season === this.season.year && t.aeroLog.period === period ? t.aeroLog : null;
    const hours = Math.round(TUNNEL_HOURS * share), runs = Math.round(COMPUTER_RUNS * share);
    return {
      share, place, hours, runs, hoursLeft: Math.max(0, hours - (log?.hours ?? 0)), runsLeft: Math.max(0, runs - (log?.runs ?? 0)),
      racesToNew: PERIOD_RACES - this.round % PERIOD_RACES,
    };
  }

  /** Whether the rules still allow this much testing in the present period. */
  hoursFor(use: AeroUse | null): boolean {
    if (!use || !this.state.team) return true;
    const a = this.aeroHours();
    return a.hoursLeft >= use.hours && a.runsLeft >= use.runs;
  }

  /** Seconds a lap this car would find from a gain in one area, over the races left. */
  lapGainOf(key: keyof TeamUpgrades, gain: number): number {
    const team = this.myTeamRecord();
    if (!team) return 0;
    const now = team.upgrades ?? emptyUpgrades();
    const worth = averageLapWorth(this.circuitsLeft());
    const then = Math.max(now[key], Math.min(UPGRADE_LIMIT[key], now[key] + gain));
    return lapGainS(performanceOf({ ...team, upgrades: { ...now, [key]: then } }), worth)
      - lapGainS(performanceOf(team), worth);
  }

  /**
   * Commissions an upgrade.
   *
   * The quality-control roll happens HERE, at commission time, and is hidden
   * until delivery. That is deliberate and it is the difference between a
   * mechanic and a slot machine: the outcome is decided by the state of the
   * department on the day the work was ordered, so the player's earlier choices
   * — what they said to the press, whether they went to the factory instead of
   * a media day — are what determined it, rather than a coin flip four rounds
   * later that nothing could have influenced.
   */
  startProject(
    department: DepartmentId, ambition: Ambition, efficiency = false,
    opts: { allowBreach?: boolean; step?: TreeStep } = {},
  ): { ok: boolean; reason: string; needsConfirmation?: boolean; project?: UpgradeProject } {
    const t = this.state.team;
    if (!t) return { ok: false, reason: 'Not a My Team career.' };
    if (t.developmentBanRounds > 0) {
      return {
        ok: false,
        reason: `Development ban: ${t.developmentBanRounds} more `
          + `${t.developmentBanRounds === 1 ? 'round' : 'rounds'}.`,
      };
    }
    if (department !== 'aero' && efficiency) {
      return { ok: false, reason: 'Only an aerodynamics project can target efficiency.' };
    }
    if (t.projects.some((p) => p.department === department)) {
      return { ok: false, reason: `${department} is already working on something.` };
    }
    if (t.departments[department].level < 1) return { ok: false, reason: 'There is no test house yet. Build it first.' };

    const quote = this.quoteProject(department, ambition, efficiency, opts.step);
    if (!this.hoursFor(quote.use)) {
      const n = this.aeroHours().racesToNew;
      return { ok: false, reason: `Not enough wind tunnel hours left. There are new ones in ${n} ${n === 1 ? 'race' : 'races'}.` };
    }
    const check = this.gate(quote.costUsd, true, opts.allowBreach ?? false);
    if (!check.ok) {
      return { ok: false, reason: check.reason, needsConfirmation: check.needsConfirmation };
    }

    const dept = t.departments[department];
    const project: UpgradeProject = {
      id: `p${t.nextProjectId++}`,
      department,
      ambition,
      efficiency,
      costUsd: quote.costUsd,
      roundsLeft: quote.rounds,
      gain: quote.gain,
      willFailQc: this.chance('quality', t.nextProjectId).chance(quote.qcFailure),
      startedRound: this.round,
      ...(opts.step ? { step: opts.step.id } : {}),
    };
    dept.smallSteps = ambition === 'refinement' && !opts.step ? (dept.smallSteps ?? 0) + 1 : 0;
    if (quote.use) {
      const a = this.aeroHours();
      t.aeroLog = {
        season: this.season.year, period: Math.floor(this.round / PERIOD_RACES),
        hours: a.hours - a.hoursLeft + quote.use.hours, runs: a.runs - a.runsLeft + quote.use.runs,
      };
    }
    t.projects.push(project);
    t.cashUsd -= quote.costUsd;
    t.ledger.developmentUsd += quote.costUsd;
    return { ok: true, reason: '', project };
  }

  /** Starts a step of the development tree, when everything before it is on the car. */
  startStep(id: string, opts: { allowBreach?: boolean } = {}): ReturnType<Career['startProject']> {
    const t = this.state.team, s = stepById(id);
    if (!t || !s) return { ok: false, reason: 'There is no such step.' };
    const state = stepState(t, s);
    if (state === 'done') return { ok: false, reason: 'It is on the car already.' };
    if (state === 'locked') {
      return { ok: false, reason: buildingTooSmall(t, s) ? 'The building is too small for it.' : 'First: ' + missing(t, s).map((m) => m.name).join(' and ') + '.' };
    }
    return this.startProject(s.department, s.size, !!s.efficiency, { ...opts, step: s });
  }

  /**
   * Cancels a project.
   *
   * HALF THE MONEY COMES BACK AND NONE OF THE CAP DOES. Cap space, once
   * committed, is spent — that is how the real regulation works and it is what
   * stops "start everything, cancel what you cannot afford" being a free option.
   */
  cancelProject(id: string): boolean {
    const t = this.state.team;
    if (!t) return false;
    const i = t.projects.findIndex((p) => p.id === id);
    if (i < 0) return false;
    const [p] = t.projects.splice(i, 1);
    t.cashUsd += Math.round(p.costUsd * 0.5);
    return true;
  }

  /** Takes on or lets go staff, charged pro-rata for the rest of the season. */
  changeStaff(
    department: DepartmentId, delta: number, opts: { allowBreach?: boolean } = {},
  ): { ok: boolean; reason: string; needsConfirmation?: boolean } {
    const t = this.state.team;
    if (!t) return { ok: false, reason: 'Not a My Team career.' };
    const dept = t.departments[department];
    if (dept.level < 1) return { ok: false, reason: 'There is no building for them yet.' };
    const target = clamp(dept.staff + delta, MIN_STAFF, MAX_STAFF);
    const change = target - dept.staff;
    if (change === 0) {
      return {
        ok: false,
        reason: delta > 0 ? `Already at the ${MAX_STAFF} limit.` : `Already at the ${MIN_STAFF} minimum.`,
      };
    }

    const rounds = this.calendar.length;
    const remaining = Math.max(0, rounds - this.round) / Math.max(1, rounds);
    const cost = Math.round(change * STAFF_WAGE_USD * remaining);

    if (cost > 0) {
      const check = this.gate(cost, true, opts.allowBreach ?? false);
      if (!check.ok) {
        return { ok: false, reason: check.reason, needsConfirmation: check.needsConfirmation };
      }
    }
    dept.staff = target;
    t.cashUsd -= cost;
    t.ledger.staffUsd += cost;
    // Losing people is felt. Hiring is not a morale event, because nobody has
    // ever been cheered up by a colleague arriving.
    if (change < 0) this.nudgeMorale(department, -6);
    return { ok: true, reason: '' };
  }

  /** Starts building the next level of a facility. Capital cost, under the cap, paid on the first day. */
  upgradeFacility(
    department: DepartmentId, opts: { allowBreach?: boolean } = {},
  ): { ok: boolean; reason: string; needsConfirmation?: boolean } {
    const t = this.state.team;
    if (!t) return { ok: false, reason: 'Not a My Team career.' };
    const dept = t.departments[department];
    if (dept.level >= MAX_FACILITY_LEVEL) {
      return { ok: false, reason: 'This facility is already at level ' + MAX_FACILITY_LEVEL + '.' };
    }
    if (t.works?.some((w) => w.department === department)) {
      return { ok: false, reason: 'They are still building there. One thing at a time.' };
    }
    const cost = facilityUpgradeCostUsd(dept.level), takes = facilityWorkRounds(dept.level);
    // The upkeep of the new level for the rest of this season, WORKED OUT
    // BEFORE THE GATE AND PUT THROUGH IT.
    //
    // This used to be charged to `ledger.facilityUsd` after `gate()` had
    // approved the capital cost alone — and `facilityUsd` is one of the three
    // lines `capSpent` sums, so an approval for $28.0M could spend $31.4M and
    // carry the team $3.4M past a $135.0M cost cap with no confirmation ever
    // shown. A gate that approves one figure and then charges another is not a
    // gate. Art. 3 of the Financial Regulations counts committed cost, not the
    // headline price of the building. See `probe:myteam` invariant 3b, which
    // puts the cap in exactly that window on purpose.
    const rounds = this.calendar.length;
    const remaining = Math.max(0, rounds - this.round - takes) / Math.max(1, rounds);
    const extraUpkeep = Math.round(
      (facilityUpkeepUsd(dept.level + 1) - facilityUpkeepUsd(dept.level)) * remaining);
    // The first people of a new department are paid from the day it opens.
    const wages = dept.level < 1 ? Math.round(FIRST_STAFF * STAFF_WAGE_USD * remaining) : 0;
    const check = this.gate(cost + extraUpkeep + wages, true, opts.allowBreach ?? false);
    if (!check.ok) {
      return { ok: false, reason: check.reason, needsConfirmation: check.needsConfirmation };
    }

    (t.works ??= []).push({ department, roundsLeft: takes, total: takes });
    t.cashUsd -= cost;
    t.ledger.facilityUsd += cost;
    t.cashUsd -= extraUpkeep;
    t.ledger.facilityUsd += extraUpkeep;
    t.cashUsd -= wages;
    t.ledger.staffUsd += wages;
    // A department given a new building is a department that believes you.
    this.nudgeMorale(department, 9);
    return { ok: true, reason: '' };
  }

  /**
   * Buys a faster pit crew.
   *
   * Straight to `TeamPerformance.pitCrewTimeS`, which `PitStop.ts` uses as the
   * stationary time and `Strategy.ts` already prices when it decides how many
   * stops to make. Six hundredths a step is not a rounding error over a season:
   * it is the difference between a two-stop being worth it and not.
   */
  investInPitCrew(opts: { allowBreach?: boolean } = {}): {
    ok: boolean; reason: string; needsConfirmation?: boolean;
  } {
    const t = this.state.team;
    const team = this.myTeamRecord();
    if (!t || !team) return { ok: false, reason: 'Not a My Team career.' };
    const check = this.gate(PIT_CREW_STEP_USD, true, opts.allowBreach ?? false);
    if (!check.ok) {
      return { ok: false, reason: check.reason, needsConfirmation: check.needsConfirmation };
    }
    if (!investInPitCrew(team)) {
      return { ok: false, reason: 'This crew is as quick as a crew gets.' };
    }
    t.cashUsd -= PIT_CREW_STEP_USD;
    t.ledger.developmentUsd += PIT_CREW_STEP_USD;
    this.refreshGrid();
    return { ok: true, reason: '' };
  }

  /**
   * Moves a department's morale, keeping the two copies of it in step.
   *
   * THERE ARE TWO COPIES AND ONLY ONE OF THEM IS AUTHORITATIVE. The department
   * record is the truth, because it is what the cost and quality-control
   * formulas read; `narrative.departmentMorale` is the mirror the narrative
   * layer and the save's driver-career shape already had. Every write goes
   * through here so they cannot drift — which they did, silently, for as long
   * as the preparation slots were writing only to the mirror.
   */
  nudgeMorale(department: DepartmentId, by: number): void {
    const t = this.state.team;
    if (!t) {
      const n = this.state.narrative.departmentMorale;
      n[department] = clamp((n[department] ?? 50) + by, 0, 100);
      return;
    }
    const dept = t.departments[department];
    dept.morale = clamp(dept.morale + by, 0, 100);
    this.state.narrative.departmentMorale[department] = dept.morale;
  }

  /**
   * What a press-conference answer does to the career.
   *
   * ===========================================================================
   * THE ROOM HAS CONSEQUENCES NOW
   * ===========================================================================
   *
   * `PressAnswer.effects` was authored, displayed on every answer card — "the
   * effects are stated plainly, not a hover, not a tooltip" — and then read by
   * NOTHING. The scene showed a player "Fan rating -4" as the cost of a barbed
   * answer, the player weighed it, chose, and the number went nowhere. A
   * stated consequence that does not happen is worse than no consequence: it
   * teaches the player the screen lies.
   *
   * The mapping lives HERE, not in the UI, for the same reason every other
   * career mutation does: `nudgeMorale` keeps the two copies of department
   * morale in step, and a press effect that wrote the mirror directly would be
   * the exact bug the preparation slots shipped (see the note on nudgeMorale).
   *
   * Every target is a field something already reads: pressure erodes
   * consistency at up to 0.08 (`CareerState.performanceOf`), fan rating gates
   * sponsors, reputation decides the seats offered at season's end, and
   * department morale feeds project cost and QC failure chance in My Team.
   * So a hot answer in the room genuinely costs lap-time consistency, and
   * praising the factory after a win genuinely makes the next upgrade cheaper.
   *
   * Unknown labels are ignored rather than thrown — the answers are content,
   * and a typo in content should cost a line of dialogue, not a career. The
   * same rule `Events.applyChoice` states for its JSON.
   */
  applyPressEffects(effects: readonly { label: string; value?: number }[]): void {
    const n = this.state.narrative;
    for (const e of effects) {
      const v = e.value ?? 0;
      if (v === 0) continue;
      switch (e.label) {
        case 'Fan rating':
          n.fanRating = clamp(n.fanRating + v, 0, 100);
          break;
        case 'Pressure':
          n.pressure = clamp(n.pressure + v, 0, 100);
          break;
        // Trust with the team you drive for is paddock standing — it is what
        // the seat offers at the end of the season are computed from, which is
        // exactly what a driver spends when they hang the team out in public.
        case 'Team trust':
          n.reputation = clamp(n.reputation + v, 0, 100);
          n.trust = clamp((n.trust ?? 50) + v, 0, 100);
          break;
        // The pool in `PressRoom` keeps the two apart: standing in the team is
        // one thing and a name in the paddock is another.
        case 'Trust':
          if (this.state.team) this.nudgeEveryDepartment(v * 0.6);
          else n.trust = clamp((n.trust ?? 50) + v, 0, 100);
          break;
        case 'Reputation':
          n.reputation = clamp(n.reputation + v, 0, 100);
          break;
        case 'Rivalry': {
          const r = mainRival(this.state);
          if (r) r.heat = clamp(r.heat + v, 0, 100);
          break;
        }
        case 'Chassis morale':
          this.nudgeMorale('chassis', v);
          break;
        // "The factory" and "the team" are everybody.
        case 'Factory morale':
        case 'Team morale':
          this.nudgeEveryDepartment(v);
          break;
        default:
          break;
      }
    }
  }

  /**
   * What the player said to a reporter: it does what its card promised, and it
   * is remembered, so the paper and everybody else can come back to it.
   */
  answerPress(result: RoundResult, q: Pick<PressQuestionText, 'id' | 'text' | 'about'>, a: { id: string; text: string; tone?: Tone; effects?: readonly { label: string; value?: number }[] }): void {
    if (a.effects) this.applyPressEffects(a.effects);
    const me = this.state.playerDriverId;
    const gone = result.retired.includes(me) || (result.disqualified ?? []).includes(me);
    remember(this.state, {
      year: this.season.year, tier: this.state.tier, round: result.round + 1, circuit: result.circuitId,
      id: a.id, question: q.text, text: a.text, tone: a.tone ?? 'cool', kind: kindOf(a.id),
      pos: gone ? 0 : result.order.indexOf(me) + 1, ...(q.about ? { about: q.about } : {}),
    });
  }

  /**
   * One line of the player's own from the radio of a race they drove. The
   * longest of the day is usually the one worth hearing again. The voice in the
   * ear is Owen's in every mode, so a line with his name in it stays in the car.
   */
  keepRadio(result: RoundResult, lines: readonly string[]): void {
    const text = lines.filter((x) => x.length >= 14 && !x.includes('Owen')).reduce((a, b) => (b.length > a.length ? b : a), '');
    const was = this.state.narrative.onRadio;
    if (!text || (was?.year === this.season.year && was.tier === this.state.tier && was.text.length > text.length)) return;
    this.state.narrative.onRadio = { year: this.season.year, tier: this.state.tier, round: result.round + 1, circuit: result.circuitId, text };
  }

  /** The player leaves the circuit. Somebody notices when they have not said a word, and everybody posts. */
  leaveCircuit(): void {
    wentHome(this.state);
    feedOf(this);
  }

  /** The whole factory at once. What a media day and a factory visit move. */
  nudgeEveryDepartment(by: number): void {
    if (this.state.team) {
      for (const id of openDepartments(this.state.team!)) this.nudgeMorale(id, by);
      return;
    }
    const n = this.state.narrative.departmentMorale;
    for (const k of Object.keys(n)) n[k] = clamp(n[k] + by, 0, 100);
  }

  /**
   * Signs a power unit.
   *
   * The one management decision whose effect is visible in a speed trap. It
   * multiplies `powerMult` and `ersMult` and adds to `failureRate` in
   * `performanceOf`, so a career that switches from Audi to Ferrari gains about
   * five per cent of combustion power and takes on about two per cent more
   * chance of not finishing — and the player finds that out at Monza, not on
   * this screen.
   */
  signPowerUnit(unitId: string, years = 3): { ok: boolean; reason: string } {
    const t = this.state.team;
    const team = this.myTeamRecord();
    if (!t || !team) return { ok: false, reason: 'Not a My Team career.' };
    if (unitId === t.powerUnitId) return { ok: false, reason: 'Already your supplier.' };

    const offer = engineOffers(t.teamId, this.state.season.year, this.state.narrative.reputation)
      .find((o) => o.unit.id === unitId);
    if (!offer) return { ok: false, reason: 'No such manufacturer.' };
    if (!offer.available) return { ok: false, reason: offer.reason };

    // Breaking a deal that still has time to run costs a fee, outside the cap.
    if (t.powerUnitYearsLeft > 0 && t.powerUnitId) {
      const current = engineOffers(t.teamId, this.state.season.year, 100)
        .find((o) => o.unit.id === t.powerUnitId);
      if (current) {
        const fee = engineBreakFeeUsd(current.unit, t.powerUnitYearsLeft);
        if (fee > t.cashUsd) {
          return {
            ok: false,
            reason: `Breaking the ${current.unit.shortName} deal costs $${fmtM(fee)}M `
              + `and there is $${fmtM(t.cashUsd)}M in the bank.`,
          };
        }
        t.cashUsd -= fee;
        t.ledger.engineUsd += fee;
      }
    }

    t.powerUnitId = unitId;
    t.powerUnitYearsLeft = years;
    team.powerUnitId = unitId;
    this.refreshGrid();
    return { ok: true, reason: '' };
  }

  /** The sponsors' targets for this season, with how far along each one is. */
  teamObjectives(): (TeamObjective & { done: number; met: boolean })[] {
    const t = this.state.team;
    if (!t) return [];
    const ts = this.state.season.tiers.F1;
    const cars = raceSeats(this.state.world, 'F1').filter((d) => d.teamId === t.teamId).map((d) => d.id);
    const scoring = TIER_CAR.F1.points.length;
    let points = 0;
    let finishes = 0;
    for (const r of ts.results) {
      const out = new Set([...r.retired, ...(r.disqualified ?? [])]);
      if (cars.some((id) => !out.has(id) && r.order.indexOf(id) >= 0 && r.order.indexOf(id) < scoring)) points++;
      if (cars.every((id) => r.order.includes(id) && !out.has(id))) finishes++;
    }
    const position = this.constructorPosition;
    return teamObjectives(this.state.world.tiers.F1.teams.length, t.lastPosition ?? null, this.state.history.length).map((o) => {
      const done = o.id === 'position' ? position : o.id === 'points' ? points : finishes;
      const met = o.id === 'position' ? this.seasonComplete && position <= o.target : done >= o.target;
      return { ...o, done, met };
    });
  }

  /** A longer deal with the engine supplier the team already has. */
  renewPowerUnit(years = 3): { ok: boolean; reason: string } {
    const t = this.state.team;
    if (!t) return { ok: false, reason: 'Not a My Team career.' };
    if (t.powerUnitYearsLeft > 1) {
      return { ok: false, reason: `Your deal has ${t.powerUnitYearsLeft} seasons left.` };
    }
    t.powerUnitYearsLeft = years;
    return { ok: true, reason: '' };
  }

  /**
   * An owner's second driver stays on for a year when nobody has dealt with their contract,
   * unless they want to leave. Then the best of the free drivers who would come takes the seat,
   * so that there are always two cars. Returns what the papers say about it.
   */
  private keepTeammate(): Story | null {
    const t = this.state.team, mate = t ? this.teammate() : null;
    if (!t || !mate || mate.contractYears > 1) return null;
    if (this.driverDeal()!.mood >= LEAVES_UNDER) {
      mate.contractYears = 2;
      mate.salaryUsd = Math.round(mate.salaryUsd * 1.08);
      return null;
    }
    const free = this.driverMarket().filter((d) => d.salaryUsd <= Math.max(4_000_000, mate.salaryUsd));
    const next = free.find((d) => this.talksWith(d).short <= 0 && !this.unscouted(d))
      ?? free.sort((a, b) => a.salaryUsd - b.salaryUsd)[0];
    if (!next) { mate.contractYears = 2; return null; }
    const signed = this.takeSecondSeat(next);
    signed.contractYears = 2;
    t.deal = newDeal(signed);
    const name = (d: WorldDriver): string => d.firstName + ' ' + d.lastName;
    return {
      kind: 'transfer', weight: 'story', mine: true, headline: `${name(mate)} has left the team`,
      detail: `The contract was over and the mood was low. ${name(signed)} drives the second car next season.`,
      about: { driverIds: [mate.id, signed.id], teamIds: [t.teamId] },
    };
  }

  /** How the second driver feels. One from before anybody asked is content with what they are paid. */
  driverDeal(): DriverDeal | null {
    const t = this.state.team, mate = t ? this.teammate() : null;
    if (!t || !mate) return null;
    if (t.deal?.driverId !== mate.id) t.deal = newDeal(mate);
    return t.deal;
  }

  /** The race, as the second driver will remember it. */
  private mateAfterRace(result: RoundResult): void {
    const deal = this.driverDeal(), mate = this.teammate();
    if (!deal || !mate || !result.order.includes(mate.id)) return;
    const placeOf = (id: string): number | null =>
      result.order.includes(id) && !result.retired.includes(id) && !result.disqualified?.includes(id) ? result.order.indexOf(id) + 1 : null;
    const place = placeOf(mate.id), mine = placeOf(this.state.playerDriverId);
    moodAfterRace(deal, {
      place, behindOwner: place !== null && mine !== null && mine < place,
      expected: teamsByPace(this.state.world, 'F1').findIndex((x) => x.id === this.state.teamId) * 2 + 1.5,
      scoring: TIER_CAR.F1.points.length, payShare: payShareOf(deal, mate),
    });
  }

  /** What there is to talk about with a driver, and how attractive this team is to them. */
  private talksWith(driver: WorldDriver): Talks {
    const t = this.state.team!, mine = driver.id === t.teammateDriverId;
    const seated = !driver.reserve && driver.teamId !== '' && !mine;
    const teams = teamsByPace(this.state.world, 'F1');
    const share = 1 - teams.findIndex((x) => x.id === t.teamId) / Math.max(1, teams.length - 1);
    const pull = this.state.narrative.reputation * 0.35 + share * 40;
    // The better they are the better the team they want. Whoever is here already knows this one.
    const need = (ratingsFor(driver).rtg - (seated ? 66 : 74)) * 1.7;
    return {
      driver, seed: this.state.seed, year: this.season.year, ownerRtg: this.ratings().rtg,
      short: mine ? Math.min(0, need - pull) : need - pull, mood: mine ? this.driverDeal()!.mood : null,
      atLeastUsd: mine && driver.contractYears > 1 ? driver.salaryUsd : undefined,
    };
  }

  /** What an offer costs today if it is accepted. Somebody with a seat has to be bought out of it. */
  offerCost(driver: WorldDriver, payUsd: number): { buyoutUsd: number; seasonUsd: number; totalUsd: number } {
    const mine = driver.id === this.state.team?.teammateDriverId, rounds = this.calendar.length;
    const seated = !driver.reserve && driver.teamId !== '' && !mine;
    const left = mine ? Math.max(0, rounds - this.round) / Math.max(1, rounds) : Math.max(0.25, (rounds - this.round) / Math.max(1, rounds));
    const buyout = seated ? buyoutUsd(driver) : 0;
    // This season's pay was in the first bill of the year, so only a rise is new.
    const season = Math.round(Math.max(0, mine ? payUsd - driver.salaryUsd : payUsd) * left);
    return { buyoutUsd: buyout, seasonUsd: season, totalUsd: buyout + season };
  }

  /** Where the talks with a driver stand since the last race. */
  talkWith(driver: WorldDriver): Talk | null {
    const k = this.state.team?.talks;
    return k && k.season === this.season.year && k.round === this.round ? k.with[driver.id] ?? null : null;
  }

  /**
   * Makes an offer to the second driver, or to somebody who could take the seat.
   *
   * A yes is signed and paid at once. Every other answer uses up a try, and after three nobody
   * listens until the next race. What they asked for themselves is accepted at any time.
   */
  makeOffer(driver: WorldDriver, offer: Offer): { ok: boolean; reason: string; answer?: Answer } {
    const t = this.state.team;
    if (!t) return { ok: false, reason: 'Not a My Team career.' };
    const cost = this.offerCost(driver, offer.payUsd), check = this.canCommit(cost.totalUsd, { underCap: false });
    if (!check.ok) return { ok: false, reason: check.reason };
    const talks = this.talksWith(driver), before = this.talkWith(driver);
    const asked = before?.answer.kind === 'counter' ? before.answer.offer : undefined;
    if ((before?.tries ?? 0) >= TRIES && !(asked && sameDeal(offer, asked))) return { ok: false, reason: 'No more talks before the next race.' };
    const answer = answerTo(talks, offer, asked);
    if (t.talks?.season !== this.season.year || t.talks.round !== this.round) t.talks = { season: this.season.year, round: this.round, with: {} };
    if (answer.kind !== 'yes') {
      t.talks.with[driver.id] = { tries: (before?.tries ?? 0) + 1, offer: { ...offer }, answer };
      return { ok: true, reason: '', answer };
    }
    const mine = driver.id === t.teammateDriverId, mood = moodAfter(talks, offer), fair = wishOf(talks).payUsd;
    const signed = mine ? driver : this.takeSecondSeat(driver);
    signed.contractYears = mine ? offer.years + 1 : offer.years;
    signed.salaryUsd = offer.payUsd;
    t.cashUsd -= cost.totalUsd;
    t.ledger.salariesUsd += cost.totalUsd;
    t.deal = { ...newDeal(signed, fair, offer.numberOne, mood), why: [{ text: 'Signed a new deal', by: 0 }] };
    delete t.talks.with[driver.id];
    this.refreshGrid();
    return { ok: true, reason: '', answer };
  }

  /** Finds somebody for a seat a rival team has just lost. */
  private refillSeat(teamId: string): void {
    const f1 = this.state.world.tiers.F1;
    const held = f1.drivers.filter((d) => d.teamId === teamId && !d.reserve && !d.retired).length;
    if (held >= 2) return;
    const spare = f1.drivers
      .filter((d) => d.reserve && !d.retired && d.id !== this.state.playerDriverId)
      .sort((a, b) => b.skill - a.skill)[0];
    const next = spare ?? generateFreeAgents(this.chance('stand-in'), 3, this.state.season.year)
      .map((d) => ({ ...d, id: 'standin-' + this.state.season.year + '-' + this.round + '-' + d.id }))[0];
    if (!spare) f1.drivers.push(next);
    next.teamId = teamId;
    next.reserve = false;
    next.contractYears = 1;
    this.giveNumber(next);
    this.enterStandings(next);
  }

  /** A number nobody else on the grid is using. */
  private giveNumber(driver: WorldDriver): void {
    const taken = new Set(this.state.world.tiers[driver.tier].drivers
      .filter((d) => !d.retired && d.id !== driver.id).map((d) => d.raceNumber));
    if (taken.has(driver.raceNumber)) driver.raceNumber = availableNumbers(taken)[0] ?? driver.raceNumber;
  }

  /** From here on a driver's points count for the team they are now in. */
  private enterStandings(driver: WorldDriver): void {
    const ts = this.state.season.tiers[driver.tier];
    const entry = ts.standings.find((e) => e.driverId === driver.id);
    if (entry) entry.teamId = driver.teamId;
    else {
      ts.standings.push({
        driverId: driver.id, teamId: driver.teamId, points: 0, wins: 0, podiums: 0,
        poles: 0, fastestLaps: 0, dnfs: 0, bestFinish: 99,
      });
    }
  }

  /**
   * Puts a new driver in the second car.
   *
   * The outgoing driver becomes a reserve rather than being deleted, so the
   * transfer market can give them a seat again — the same rule the player's own
   * arrival in Formula 3 follows, and the reason a career's world never quietly
   * loses people.
   */
  private takeSecondSeat(driver: WorldDriver): WorldDriver {
    const t = this.state.team!, current = this.teammate();
    if (current) { current.reserve = true; current.contractYears = 0; }

    let signed = findDriver(this.state.world, driver.id);
    const from = signed && !signed.reserve && signed.tier === 'F1' ? signed.teamId : '';
    if (signed) transfer(this.state.world, driver.id, t.teamId, 'F1');
    else {
      signed = { ...driver, tier: 'F1', teamId: t.teamId };
      this.state.world.tiers.F1.drivers.push(signed);
    }
    signed.reserve = false;
    this.giveNumber(signed);
    this.enterStandings(signed);
    if (from) this.refillSeat(from);
    t.teammateDriverId = signed.id;
    return signed;
  }

  /** Repaints the car. Reaches `team.colour`, which is what `CarMesh` paints. */
  applyLivery(design: {
    colour: number; accent: number; trim: number;
    family: string; finish: 'gloss' | 'satin' | 'matte'; mark: number;
  }): void {
    const t = this.state.team;
    const team = this.myTeamRecord();
    if (!t || !team) return;
    t.colour = design.colour;
    t.accent = design.accent;
    t.trim = design.trim;
    t.liveryFamily = design.family;
    t.liveryFinish = design.finish;
    t.liveryMark = design.mark;
    team.colour = design.colour;
    team.accent = design.accent;
    this.refreshGrid();
  }

  /**
   * One round of the factory: income in, projects on, deliveries out.
   *
   * Called from `recordPlayerRound`, so a season the player simulates and a
   * season they drive advance the factory identically. A project that only
   * progressed on driven weekends would make skipping a race a development
   * penalty, which nothing in the design says it should be.
   */
  private advanceFactory(): ProjectDelivery[] {
    const t = this.state.team;
    if (!t) return [];

    t.cashUsd += commercialIncomePerRound(this.state.narrative.fanRating, this.calendar.length);
    t.ledger.commercialUsd += commercialIncomePerRound(
      this.state.narrative.fanRating, this.calendar.length);

    if (t.developmentBanRounds > 0) t.developmentBanRounds--;
    for (const w of t.works ?? []) w.roundsLeft--;
    this.openBuildings((w) => w.roundsLeft <= 0);

    const team = this.myTeamRecord();
    const delivered: ProjectDelivery[] = [];
    const still: UpgradeProject[] = [];
    for (const p of t.projects) {
      p.roundsLeft--;
      if (p.roundsLeft > 0) { still.push(p); continue; }
      if (p.willFailQc || !team) {
        delivered.push({ project: p, passed: false });
        this.tell({ from: p.department, kind: 'failed', what: nameOfJob(p) });
        // A part that failed is a department that knows it failed.
        this.nudgeMorale(p.department, -5);
      } else {
        const lapS = this.lapGainOf(upgradeKey(p.department, p.efficiency), p.gain);
        applyUpgrade(team, p);
        if (p.step && !t.done?.includes(p.step)) (t.done ??= []).push(p.step);
        this.tell({ from: p.department, kind: 'ready', what: nameOfJob(p), ...(lapS > 0 ? { lapS } : {}) });
        delivered.push({ project: p, passed: true });
        this.nudgeMorale(p.department, 4);
      }
    }
    t.projects = still;
    // The real rules change the order of the hours in the middle of the year.
    if (this.round === Math.ceil(this.calendar.length / 2)) t.halfTime = { season: this.season.year, place: Math.max(1, this.constructorPosition) };
    const others = this.rivalsDevelop();
    if (delivered.length > 0 || others) this.refreshGrid();
    return delivered;
  }

  /**
   * The other teams bring parts too.
   *
   * A fair summary of the rules the player lives by: a part every five races or so, one in ten
   * fails the check, a well-run team finds more, the hours in the wind tunnel go by the table,
   * and the more a car has found the less there is left. The winter takes the same share back.
   */
  private rivalsDevelop(): boolean {
    const t = this.state.team!, much = rivalFactor(this.rules);
    if (much === 0) { delete t.rivalParts; return false; }
    const rng = this.chance('rival-parts'), table = sortedConstructors(this.state.season.tiers.F1), brought: [string, number][] = [];
    for (const team of this.state.world.tiers.F1.teams) {
      if (team.id === t.teamId) continue;
      const ready = rng.chance(0.2), passed = !rng.chance(0.1);
      if (!ready || !passed) continue;
      const share = aeroShare(table.findIndex((e) => e.teamId === team.id) + 1);
      const gain = RIVAL_PART * much * (0.5 + team.developmentRate) * (0.5 + share / 2) * (1 - 0.65 * clamp01(team.development / RIVAL_LIMIT));
      team.development += gain;
      brought.push([team.id, gain]);
    }
    t.rivalParts = brought.sort((a, b) => b[1] - a[1]).map(([id]) => id);
    return brought.length > 0;
  }

  /** Somebody has news for the owner. The oldest is dropped when it was never heard. */
  private tell(news: Omit<HeadNews, 'season' | 'round'>): void {
    const t = this.state.team;
    if (t) t.word = [...t.word ?? [], { ...news, season: this.season.year, round: this.round }].slice(-NEWS_KEPT);
  }

  /** The owner has heard the first of the news. */
  heardNews(): void { this.state.team?.word?.shift(); }

  /** A head has introduced themself. */
  metHead(id: string): void {
    const t = this.state.team;
    if (t && !t.met?.includes(id)) (t.met ??= []).push(id);
  }

  /** The builders leave, and the department moves in. */
  private openBuildings(ready: (w: BuildingWork) => boolean): void {
    const t = this.state.team;
    if (!t?.works) return;
    for (const w of t.works) {
      if (!ready(w)) continue;
      const dept = t.departments[w.department];
      if (dept.level < 1) dept.staff = FIRST_STAFF;
      dept.level = Math.min(MAX_FACILITY_LEVEL, dept.level + 1);
      this.tell({ from: w.department, kind: 'moved', what: 'Level ' + dept.level });
    }
    t.works = t.works.filter((w) => !ready(w));
  }

  /**
   * Closes the team's financial season: prize money, then the cap audit.
   *
   * IN THAT ORDER, AND THE ORDER MATTERS. The audit deducts constructors'
   * points, and the constructors' table is what decides prize money — so the
   * prize is paid on the position the team earned on track and the penalty is
   * applied to the championship afterwards, which is how the real thing works
   * and is a good deal more painful than losing the money as well.
   */
  private settleTeamSeason(driverPosition: number): TeamSeasonReport | null {
    void driverPosition;
    const t = this.state.team;
    if (!t) return null;
    const ts = this.state.season.tiers.F1;
    const position = Math.max(1, this.constructorPosition);

    const prize = prizeMoneyFor(position, this.rules);
    t.cashUsd += prize;
    t.ledger.prizeUsd = prize;

    const objectives = this.teamObjectives().map((o) => ({ ...o }));
    for (const o of objectives) {
      if (!o.met) continue;
      t.cashUsd += o.rewardUsd;
      t.ledger.commercialUsd += o.rewardUsd;
    }

    const spent = capSpent(t.ledger);
    const penalty = breachPenaltyFor(spent, this.rules);
    if (penalty.severity !== 'none') {
      ts.constructorPoints[t.teamId] = Math.max(
        0, (ts.constructorPoints[t.teamId] ?? 0) - penalty.pointsDeducted);
      t.cashUsd -= penalty.fineUsd;
      t.ledger.fineUsd += penalty.fineUsd;
      t.developmentBanRounds = penalty.developmentBanRounds;
      t.pointsDeducted = penalty.pointsDeducted;
      // Being caught is felt across the whole factory.
      for (const id of openDepartments(t)) this.nudgeMorale(id, -8);
    } else {
      t.pointsDeducted = 0;
    }

    // A team in debt at the end of the year is the board's problem, once.
    const bailout = t.cashUsd < 0;
    if (bailout) {
      t.bailouts = (t.bailouts ?? 0) + 1;
      t.cashUsd = 6_000_000;
      t.developmentBanRounds = Math.max(t.developmentBanRounds, 3);
      this.nudgeStanding({ reputation: -6, pressure: 15 });
      if (t.bailouts >= 2) {
        this.state.endedReason = `${t.name} finished a second year in debt, and the board has sold the team.`;
      }
    } else t.bailouts = 0;

    t.lastPosition = position;
    return {
      constructorPosition: position,
      objectives,
      bailout,
      prizeUsd: prize,
      capSpentUsd: spent,
      penalty,
      closingCashUsd: t.cashUsd,
      closingLedger: { ...t.ledger },
    };
  }

  /** Fresh ledger, fresh cap, and the new season's bill charged up front. */
  private rollTeamIntoNextSeason(): void {
    const t = this.state.team;
    if (!t) return;
    t.ledger = emptyLedger();
    reopenTrees(t, DEPARTMENT_IDS);
    // Unfinished work carries on over the winter.
    if (t.powerUnitYearsLeft > 0) t.powerUnitYearsLeft--;
    // Builders work through the winter, so every new hall is open for the first race.
    this.openBuildings(() => true);
    this.beginTeamSeason();
  }

  // =======================================================================
  // Narrative events
  // =======================================================================

  private readonly events = new CareerEventManager();

  /** Somebody who wants a word, before a weekend or after a race. Usually nobody. */
  storyMoment(phase: Phase, result?: RoundResult): StoryMoment | null {
    return this.events.draw(this, phase, this.chance('story-' + phase), result);
  }

  answerStory(moment: StoryMoment, choice: number): { reply: string; notes: EffectNote[] } {
    this.heardOut();
    return this.events.apply(this, moment, choice);
  }

  /** The race that nobody has had their word about, if the page was closed too soon. */
  get unspoken(): RoundResult | null {
    return this.state.narrative.owed ? this.season.tiers[this.state.tier].results.at(-1) ?? null : null;
  }

  heardOut(): void { delete this.state.narrative.owed; }

  /** Puts this career's cars back on the grid after something changed one of them. */
  reinstall(): void { this.refreshGrid(); }

  // =======================================================================
  // Display helpers
  // =======================================================================

  displayName(driverId: string): string {
    if (driverId === this.state.playerDriverId) {
      return this.state.player.firstName + ' ' + this.state.player.lastName;
    }
    const d = findDriver(this.state.world, driverId);
    return d ? d.firstName + ' ' + d.lastName : driverId;
  }

  displayCode(driverId: string): string {
    if (driverId === this.state.playerDriverId) return this.state.player.code;
    return findDriver(this.state.world, driverId)?.code ?? '???';
  }

  teamNameOf(teamId: string): string {
    return findTeam(this.state.world, teamId)?.name ?? teamId;
  }
}
