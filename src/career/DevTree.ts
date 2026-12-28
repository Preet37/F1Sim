import type { MyTeamState } from './CareerState';
import { AMBITION, MIN_STAFF, type Ambition, type DepartmentId, type UpgradeProject } from './MyTeam';

/**
 * What a team can build, and what has to come first.
 *
 * Eight steps for each department. A step is one of the three sizes of job, with its price, time
 * and risk; `worth` is how much more or less than usual it finds. The first ones are ordinary and
 * open the way, the last one is the big prize. Next to the tree there is always the small update,
 * so no department can ever run out of work, and when a whole tree is built the winter opens it
 * again: next year's car needs all of it once more.
 */
export interface TreeStep {
  id: string;
  department: DepartmentId;
  name: string;
  /** What it does, in one line. */
  gives: string;
  size: Ambition;
  worth: number;
  /** Aerodynamics only: less drag instead of more downforce. */
  efficiency?: true;
  /** Steps that must be on the car first. */
  needs: readonly string[];
  /** The building has to be this large. */
  level?: number;
  /** Where it is drawn: how far along, and in which of three rows. */
  at: readonly [number, number];
  /** Found more in the computer than in the wind tunnel. */
  computer?: true;
}

const step = (
  id: string, department: DepartmentId, at: readonly [number, number], size: Ambition, worth: number, name: string, gives: string,
  needs: readonly string[] = [], more: Partial<TreeStep> = {},
): TreeStep => ({ id, department, at, size, worth, name, gives, needs, ...more });

const S = 'refinement', M = 'development', L = 'concept';

export const TREE: readonly TreeStep[] = [
  step('wing', 'aero', [0, 0], S, 1.05, 'Front wing', 'Holds the nose down in quick corners.'),
  step('skin', 'aero', [0, 2], S, 1.05, 'Smooth bodywork', 'The air sticks to the car, so it is faster on the straights.', [], { efficiency: true, computer: true }),
  step('floor', 'aero', [1, 0], M, 1.30, 'New floor', 'The air under the car pulls it onto the road.', ['wing']),
  step('rear', 'aero', [1, 1], S, 1.30, 'Rear wing', 'Holds the back of the car down, so you can brake later.', ['wing'], { computer: true }),
  step('pods', 'aero', [1, 2], M, 1.30, 'Small sidepods', 'A slimmer car with less wind against it.', ['skin'], { efficiency: true }),
  step('diffuser', 'aero', [2, 0], M, 1.55, 'Diffuser', 'Pulls the air out from under the car much faster.', ['floor', 'rear'], { computer: true }),
  step('tail', 'aero', [2, 2], M, 1.55, 'Slim tail', 'The air closes neatly behind the car.', ['pods'], { efficiency: true, computer: true }),
  step('shape', 'aero', [3, 1], L, 1.60, 'A new shape', 'The whole outside of the car, drawn again.', ['diffuser', 'tail'], { level: 3 }),

  step('arms', 'chassis', [0, 0], S, 1.05, 'Wheel arms', 'The tyres stand flatter on the road in slow corners.'),
  step('low', 'chassis', [0, 2], S, 1.05, 'Lower weight', 'Heavy parts sit lower, so the car leans less.'),
  step('front', 'chassis', [1, 0], M, 1.30, 'Front suspension', 'The car turns in as soon as you ask.', ['arms']),
  step('tyres', 'chassis', [1, 1], S, 1.30, 'Cooler tyres', 'The tyres last longer and keep their grip.', ['arms']),
  step('frame', 'chassis', [1, 2], M, 1.30, 'Stiffer frame', 'The car stops bending, so the springs can do their job.', ['low']),
  step('back', 'chassis', [2, 0], M, 1.55, 'Rear suspension', 'More grip when you press the throttle.', ['front']),
  step('brakes', 'chassis', [2, 1], S, 1.55, 'Better brakes', 'The car stays calm when you brake late.', ['tyres']),
  step('tub', 'chassis', [3, 1], L, 1.60, 'A new chassis', 'A new car under the bodywork, from the first bolt.', ['back', 'brakes', 'frame'], { level: 3 }),

  step('tune', 'powertrain', [0, 0], S, 1.05, 'Engine settings', 'More power from the engine you already have.'),
  step('cool', 'powertrain', [0, 2], S, 1.05, 'Better cooling', 'The engine can work hard for longer.'),
  step('exhaust', 'powertrain', [1, 0], M, 1.30, 'New exhaust', 'The engine breathes out more easily.', ['tune']),
  step('oil', 'powertrain', [1, 1], S, 1.30, 'Thinner oil', 'Less of the power is lost inside the engine.', ['tune']),
  step('battery', 'powertrain', [1, 2], M, 1.30, 'Stronger battery', 'Electric power for more of the lap.', ['cool']),
  step('gears', 'powertrain', [2, 0], M, 1.55, 'New gearbox', 'Faster gear changes and less weight to turn.', ['exhaust', 'oil']),
  step('motor', 'powertrain', [2, 2], M, 1.55, 'Lighter motor', 'The electric motor spins up faster out of corners.', ['battery']),
  step('power', 'powertrain', [3, 1], L, 1.60, 'All the power', 'Engine, battery and gearbox built as one.', ['gears', 'motor'], { level: 2 }),

  step('count', 'durability', [0, 0], S, 1.05, 'Check every part', 'Weak parts are found in the factory, not in the race.'),
  step('shake', 'durability', [0, 2], S, 1.05, 'Shaking test', 'Parts that come loose are found first.'),
  step('joints', 'durability', [1, 0], M, 1.30, 'Stronger joints', 'The places that break most often are made again.', ['count']),
  step('heat', 'durability', [1, 1], S, 1.30, 'Heat test', 'Nothing melts behind a slow car on a hot day.', ['count']),
  step('wires', 'durability', [1, 2], M, 1.30, 'New wiring', 'One broken wire no longer stops the car.', ['shake']),
  step('spare', 'durability', [2, 0], M, 1.55, 'Second pump', 'If one pump stops, the other takes over.', ['joints', 'heat']),
  step('long', 'durability', [2, 2], M, 1.55, 'Long test', 'A whole season on the test bench before the first race.', ['wires']),
  step('last', 'durability', [3, 1], L, 1.60, 'Built to last', 'Every part made to finish, not only to be fast.', ['spare', 'long'], { level: 2 }),
];

export const stepsOf = (d: DepartmentId): readonly TreeStep[] => TREE.filter((s) => s.department === d);
export const stepById = (id: string | undefined): TreeStep | undefined => TREE.find((s) => s.id === id);
export const opensNext = (id: string): readonly TreeStep[] => TREE.filter((s) => s.needs.includes(id));

/** What a job is called, wherever it is mentioned. */
export const nameOfJob = (p: Pick<UpgradeProject, 'ambition' | 'efficiency' | 'step'>): string =>
  stepById(p.step)?.name ?? AMBITION[p.ambition].name + (p.efficiency ? ' for less drag' : '');

export type StepState = 'done' | 'building' | 'open' | 'locked';

type Tree = Pick<MyTeamState, 'done' | 'projects' | 'departments'>;

export function stepState(t: Tree, s: TreeStep): StepState {
  if (t.done?.includes(s.id)) return 'done';
  if (t.projects.some((p) => p.step === s.id)) return 'building';
  return missing(t, s).length === 0 && !buildingTooSmall(t, s) ? 'open' : 'locked';
}

/** The steps that have to be built before this one. */
export const missing = (t: Tree, s: TreeStep): readonly TreeStep[] =>
  s.needs.filter((n) => !t.done?.includes(n)).map((n) => stepById(n)!);

export const buildingTooSmall = (t: Tree, s: TreeStep): boolean =>
  t.departments[s.department].level < Math.max(1, s.level ?? 1);

/** A new year, a new car: a tree that was built to the end can be built again. */
export function reopenTrees(t: Tree, departments: readonly DepartmentId[]): void {
  for (const d of departments) {
    const all = stepsOf(d);
    if (all.every((s) => t.done?.includes(s.id))) t.done = t.done!.filter((id) => !all.some((s) => s.id === id));
  }
}

// ===========================================================================
// Hours in the wind tunnel
// ===========================================================================

/**
 * How much a team may use its wind tunnel and its computers for aerodynamics.
 *
 * The shares are the real ones: FIA 2026 Formula 1 Regulations, Section F (Operational), issue 06
 * of 27 February 2026, Aerodynamic Testing Restrictions, the table of C: 70% for the champions
 * and five more for every place, up to 115% for tenth, everybody below, and any new team.
 * https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_f_operational_-_iss_06_-_2026-02-27.pdf
 * The same document gives 80 hours of wind for 100%. The 2,000 computer runs for 100% and the
 * change of order in the middle of the year (30 June) are from press reports on the same rules.
 *
 * The game's own: one period is four races, which makes six in a season, and what a job uses.
 */
export const TUNNEL_HOURS = 80;
export const COMPUTER_RUNS = 2000;
export const PERIOD_RACES = 4;

/** The share of a full allowance for a place in the championship. A new team has no place yet. */
export const aeroShare = (place: number | null): number =>
  place === null ? 1.15 : Math.min(115, 65 + 5 * Math.max(1, Math.round(place))) / 100;

export interface AeroUse { hours: number; runs: number }

/** No job needs more than the champions get, so nobody is ever locked out of one for good. */
const USE: Record<Ambition, AeroUse> = {
  refinement: { hours: 40, runs: 800 }, development: { hours: 56, runs: 1000 }, concept: { hours: 56, runs: 1400 },
};

export function aeroUse(size: Ambition, computer = false): AeroUse {
  const u = USE[size];
  return computer ? { hours: u.hours - 16, runs: Math.min(1400, u.runs + 400) } : u;
}

/** What was used in the period it names. Another period starts from nothing. */
export interface AeroLog extends AeroUse { season: number; period: number }

// ===========================================================================
// The test house
// ===========================================================================

/** Each level of the test house finds this share of the bad parts of every department early. */
export const TEST_HOUSE_CATCHES = 0.06;
export const testFactor = (level: number): number => 1 - TEST_HOUSE_CATCHES * Math.max(0, level);
/** The people who come with a new building. */
export const FIRST_STAFF = MIN_STAFF;
