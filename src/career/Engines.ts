/**
 * Engines in a My Team season. Only the player's own car is counted.
 *
 * An engine lasts four races. The allowance is however many of those the season
 * takes, so a team whose engines all last is never punished, and each one that
 * breaks leaves them short. One more than allowed costs places on the grid of
 * the race it is first used in. The numbers are this game's own, not the rule book's.
 */

export const ENGINE_RACES = 4;
export const GRID_DROP = 5;

/** What the race calls it when it is the engine that has gone. */
const ENGINE_FAILURES = ['Power unit failure', 'Overheating'];
export const isEngineFailure = (reason: string): boolean => ENGINE_FAILURES.includes(reason);
/** On paper a car only breaks. In the race two causes in five are the engine. */
export const ENGINE_SHARE = 0.4;

export interface EngineLog {
  year: number;
  /** Engines used this season, with the one in the car. */
  used: number;
  /** Races that one has done. */
  races: number;
  /** The round it went in for. */
  round: number;
}

export const newEngines = (year: number): EngineLog => ({ year, used: 1, races: 0, round: 0 });

export const enginesAllowed = (rounds: number): number => Math.ceil(rounds / ENGINE_RACES);

/** Places lost on the grid of this round. */
export const gridDrop = (e: EngineLog, round: number, rounds: number): number =>
  (e.round === round && e.used > enginesAllowed(rounds) ? GRID_DROP : 0);

/** The round the next one is due in if this one lasts, or null when the season is over first. */
export function nextEngineRound(e: EngineLog, round: number, rounds: number): number | null {
  const due = round + ENGINE_RACES - e.races;
  return due < rounds ? due : null;
}

/** Puts a new one in for `round`. */
export function fitEngine(e: EngineLog, round: number): void {
  e.used++;
  e.races = 0;
  e.round = round;
}

/** After a race. True when a new engine had to go in for the next one. */
export function runEngine(e: EngineLog, broke: boolean, next: number, rounds: number): boolean {
  e.races++;
  if (next >= rounds || (!broke && e.races < ENGINE_RACES)) return false;
  fitEngine(e, next);
  return true;
}
