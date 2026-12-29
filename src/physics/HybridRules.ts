import { clamp, clamp01 } from '../core/MathUtils';

/**
 * The electric half of a 2026 Formula 1 car, as the rules set it out.
 *
 * Article numbers are the FIA 2026 Formula 1 Regulations, Section C (technical).
 * The junior cars have no battery and use none of this.
 */

/** Most the electric motor may give or take, W. Art. C5.2.7. */
export const MGU_K_MAX_W = 350_000;
/** How far the charge may swing between fullest and emptiest, J. Art. C5.2.9. */
export const BATTERY_SWING_J = 4_000_000;
/** What a lap may put into the battery where the circuit asks for no less, J. */
export const HARVEST_PER_LAP_J = 8_500_000;
/**
 * And on top of that for a car that has Override, J. The rules let it charge that
 * much more in the lap. Here it is handed over when Override is earned: few laps
 * in the game come near the limit, and what cannot be felt is not a reward.
 */
export const OVERRIDE_EXTRA_J = 500_000;

/**
 * Most the electric motor may give at this speed, W. Art. C5.2.8.
 *
 * All of it to 290 km/h, then less and less, and nothing from 345: a car runs
 * out of electric push down a long straight. With Override it is still all
 * there at 337 km/h, which is what makes the pass.
 */
export function electricLimitW(speedMs: number, override: boolean): number {
  const v = speedMs * 3.6;
  const kw = override
    ? (v < 355 ? 7100 - 20 * v : 0)
    : v < 340 ? 1800 - 5 * v : v < 345 ? 6900 - 20 * v : 0;
  return clamp(kw * 1000, 0, MGU_K_MAX_W);
}

/**
 * What a lap may put into the battery, J: in a race, and in practice and
 * qualifying. The FIA sets it per circuit, lower where there is so little
 * braking that the cars would lift on the straights to charge.
 *
 * Only what was published is written down. Everywhere else has the full amount
 * in the race, and in qualifying what Abu Dhabi and Qatar had.
 */
const HARVEST_AT: Record<string, { raceJ: number; qualifyingJ: number }> = {
  monza: { raceJ: 7_000_000, qualifyingJ: 5_000_000 },
};
const QUALIFYING_HARVEST_J = 6_500_000;

export function harvestLimitJ(circuitId: string, race: boolean): number {
  const at = HARVEST_AT[circuitId];
  if (at) return race ? at.raceJ : at.qualifyingJ;
  return race ? HARVEST_PER_LAP_J : QUALIFYING_HARVEST_J;
}

/**
 * How full the battery must be before Balanced spends it at this speed, 0..1.
 *
 * A joule buys most lap time out of a slow corner and least at the end of a
 * straight, so the car keeps some back for the next exit. This is the game's
 * own rule: the real cars run a plan written for each circuit.
 */
const FLOOR_FROM_MS = 50;
const FLOOR_TO_MS = 82;
/** Charge over which the motor comes in, so that it never cuts in or out with a jerk. */
const FLOOR_BLEND = 0.3;

export function spendShare(charge: number, speedMs: number, floorAtTop: number): number {
  const floor = floorAtTop * clamp01((speedMs - FLOOR_FROM_MS) / (FLOOR_TO_MS - FLOOR_FROM_MS));
  return clamp01((charge - floor) / FLOOR_BLEND);
}

/**
 * Share of the motor there is at low speed. The game's own rule: all 750 kW at
 * 80 km/h is only wheelspin, and the car would be harder to drive than the last
 * one was. All of it from 200 km/h.
 */
export function lowSpeedShare(speedMs: number): number {
  return 0.35 + 0.65 * clamp01((speedMs - 12) / 43);
}
