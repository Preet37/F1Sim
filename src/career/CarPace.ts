import type { TeamPerformance } from '../physics/VehicleSpec';

/**
 * What a change to a car is worth in lap time, circuit by circuit.
 *
 * The figures come from the track solver (`TrackSpline.resolveSpeedProfile`):
 * each property of the reference car raised by one per cent, and the lap run
 * again. So the ladder at the factory, the change shown before money is spent
 * and the races decided on paper all rest on the same laps the cars drive.
 */

/** Seconds a lap for one per cent more of each. Drag is seconds lost. */
export interface LapWorth { power: number; load: number; grip: number; drag: number }

const LAP_WORTH: Record<string, LapWorth> = {
  bahrain: { power: 0.162, load: 0.100, grip: 0.282, drag: 0.076 },
  jeddah: { power: 0.188, load: 0.090, grip: 0.258, drag: 0.092 },
  monaco: { power: 0.095, load: 0.086, grip: 0.275, drag: 0.039 },
  silverstone: { power: 0.176, load: 0.137, grip: 0.303, drag: 0.106 },
  redbullring: { power: 0.135, load: 0.069, grip: 0.188, drag: 0.062 },
  spa: { power: 0.209, load: 0.116, grip: 0.301, drag: 0.127 },
  zandvoort: { power: 0.138, load: 0.087, grip: 0.221, drag: 0.075 },
  monza: { power: 0.173, load: 0.068, grip: 0.205, drag: 0.092 },
  suzuka: { power: 0.180, load: 0.143, grip: 0.305, drag: 0.106 },
  cota: { power: 0.159, load: 0.131, grip: 0.346, drag: 0.076 },
  interlagos: { power: 0.135, load: 0.069, grip: 0.202, drag: 0.074 },
};

/** The average circuit. */
export const TYPICAL_LAP: LapWorth = { power: 0.159, load: 0.100, grip: 0.262, drag: 0.084 };

export function lapWorth(circuitId?: string): LapWorth {
  return (circuitId && LAP_WORTH[circuitId]) || TYPICAL_LAP;
}

/** The same, averaged over the races that are left. */
export function averageLapWorth(circuitIds: readonly string[]): LapWorth {
  if (circuitIds.length === 0) return TYPICAL_LAP;
  const sum = { power: 0, load: 0, grip: 0, drag: 0 };
  for (const id of circuitIds) {
    const w = lapWorth(id);
    sum.power += w.power; sum.load += w.load; sum.grip += w.grip; sum.drag += w.drag;
  }
  const n = circuitIds.length;
  return { power: sum.power / n, load: sum.load / n, grip: sum.grip / n, drag: sum.drag / n };
}

/** Seconds a lap quicker than the reference car. Negative is slower. */
export function lapGainS(p: TeamPerformance, worth: LapWorth = TYPICAL_LAP): number {
  return 100 * ((p.powerMult - 1) * worth.power + (p.downforceMult - 1) * worth.load
    + (p.mechanicalGripMult - 1) * worth.grip - (p.dragMult - 1) * worth.drag);
}

/**
 * Seconds a lap that count as one whole car in a race score. The sum of the
 * typical lap's three gains, so a car better by 1% everywhere scores 0.01 more.
 */
const SECONDS_PER_CAR = 100 * (TYPICAL_LAP.power + TYPICAL_LAP.load + TYPICAL_LAP.grip);

/** The car on one scale around 1, for everything that ranks or races on paper. */
export function paceOf(p: TeamPerformance, circuitId?: string): number {
  return 1 + lapGainS(p, lapWorth(circuitId)) / SECONDS_PER_CAR;
}

// ===========================================================================
// A driver in a car
// ===========================================================================

/**
 * What a driver is worth, in the same seconds a lap.
 *
 * Measured by running whole fields through the race engine and fitting the best
 * laps against car and driver: at Silverstone and Monza a tenth of skill was
 * worth 0.45 to 0.7 of what one second of car was. The spread left over was 0.2
 * to 0.45 seconds, which is where the qualifying luck below comes from.
 */
export const SECONDS_PER_SKILL = 6.5;
const SECONDS_PER_TYRE_CARE = 0.7;
export const QUALIFYING_LUCK_S = 0.35;
/**
 * A race adds strategy, traffic and other people's accidents. In four engine
 * races cars finished 1.6, 2.1, 5.6 and 6.0 places from their speed order; this
 * gives a little over two, and leaves the chaos of a short race to the driven ones.
 */
export const RACE_LUCK_S = 1.25;

export interface DriverPace { skill: number; wetSkill: number; tyreManagement: number }

/** Seconds a lap for this driver in this car. Bigger is faster. */
export function racePaceS(
  p: TeamPerformance, d: DriverPace, opts: { circuitId?: string; wet?: boolean } = {},
): number {
  const skill = opts.wet ? d.wetSkill * 0.7 + d.skill * 0.3 : d.skill;
  return lapGainS(p, lapWorth(opts.circuitId)) + skill * SECONDS_PER_SKILL
    + d.tyreManagement * SECONDS_PER_TYRE_CARE;
}
