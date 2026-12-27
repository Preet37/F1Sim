import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';
import { lapWorth } from './CarPace';

/**
 * What a driver's ratings and a day in the simulator do to a real car.
 *
 * Small on purpose. The lap time belongs to whoever is driving; the ratings
 * decide how the car looks after itself. Each number here is printed on the
 * preparation screen, from here, so the screen cannot promise anything else.
 */

/** Grip a simulator day adds, for one weekend at one circuit. */
export const SIMULATOR_GRIP = 0.005;

/** Grip for a lap time set in practice, for the rest of that weekend. */
export const PRACTICE_GRIP = 0.003;

/** The most the wet rating moves grip, either way, on a fully wet road. */
const WET_GRIP = 0.012;

/** Seconds a lap that much more grip is worth at a circuit. */
export const gripGainS = (circuitId: string, grip: number): number =>
  100 * grip * lapWorth(circuitId).grip;

/** Seconds a lap a simulator day is worth at a circuit. */
export const simulatorGainS = (circuitId: string): number => gripGainS(circuitId, SIMULATOR_GRIP);

/**
 * How fast this driver uses tyres, 1 being the usual driver. The strategist's
 * stint lengths use the same expression, so a predicted stint is a real one.
 */
export const driverWear = (tyreManagement: number): number => 1.075 / (0.85 + 0.3 * tyreManagement);

/** Grip on a road this wet, against a driver with an average feel for it. */
export const wetGrip = (wetSkill: number, wetness: number): number =>
  1 + WET_GRIP * Math.max(-1, Math.min(1, (wetSkill - 0.75) / 0.25)) * Math.min(1, wetness);

function scale(car: CarEntry, key: 'wearScale' | 'gripScale', value: number): void {
  car.physics.frontTires[key] = value;
  car.physics.rearTires[key] = value;
}

/** Before a session, driven or skipped: tyre wear by driver and car, and the player's preparation. */
export function prepareCars(engine: RaceEngine, playerId: string, extraGrip: number): void {
  for (const car of engine.cars) {
    scale(car, 'wearScale', car.team.performance.tireWearMult * driverWear(car.driver.tyreManagement));
    if (car.driver.id === playerId) scale(car, 'gripScale', 1 + extraGrip);
  }
}

/**
 * The player's own grip for the road as it is now. The computer's drivers carry
 * their feel for rain in how they drive, so this is only for a person's car.
 */
export function updatePlayerGrip(engine: RaceEngine, extraGrip: number): void {
  const car = engine.playerCar;
  if (!car) return;
  scale(car, 'gripScale', (1 + extraGrip) * wetGrip(car.driver.wetSkill, engine.weather.wetness));
}
