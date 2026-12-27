import type { ErsMode } from '../physics/VehiclePhysics';
import { clamp01 } from '../core/MathUtils';
import type { CarEntry } from './CarEntry';
import type { RaceEngine } from './RaceEngine';

/**
 * What the screen in the middle of the steering wheel shows.
 *
 * The HUD reads the same functions, so the wheel and the HUD cannot disagree.
 */

/** What the battery is being asked to do, in the words the player sees. */
export const BATTERY_MODES: Record<ErsMode, string> = {
  harvest: 'Charging', balanced: 'Balanced', push: 'Attack', overtake: 'Full power',
};

export type TyreHeat = 'hot' | 'cold' | 'ideal';

/** What fills the whole screen when it is out, the most important first. */
export type WheelAlert =
  | 'red-flag' | 'chequered' | 'pit-limiter' | 'safety-car' | 'virtual-safety-car'
  | 'double-yellow' | 'yellow' | 'blue-flag';

export interface WheelData {
  ersMode: ErsMode;
  /** Against the driver's own best lap, seconds. Null until there is one. */
  lapDeltaS: number | null;
  position: number;
  lap: number;
  /** Laps in the race, or 0 in a session run to a clock. */
  totalLaps: number;
  tyreFront: TyreHeat;
  tyreRear: TyreHeat;
  /** Share of the braking done by the front, 0..1. */
  brakeBias: number;
  /** Laps of fuel to spare, negative when short. Null until a lap has been measured. */
  fuelSpareLaps: number | null;
  alert: WheelAlert | null;
  /** On the rev limiter: flash every shift light. */
  onLimiter: boolean;
}

export function newWheelData(): WheelData {
  return {
    ersMode: 'balanced', lapDeltaS: null, position: 0, lap: 0, totalLaps: 0,
    tyreFront: 'ideal', tyreRear: 'ideal', brakeBias: 0, fuelSpareLaps: null, alert: null, onLimiter: false,
  };
}

export function tyreHeat(balance: number): TyreHeat {
  return balance > 1.15 ? 'hot' : balance < -1 ? 'cold' : 'ideal';
}

/** The lap in progress against the driver's best, seconds, or null with no best to go by. */
export function lapDeltaS(engine: RaceEngine, car: CarEntry): number | null {
  if (car.bestLapTime <= 0 || car.lap <= 0) return null;
  return car.currentLapTime(engine.time) - clamp01(car.s / engine.track.length) * car.bestLapTime;
}

/** Laps of fuel left over at the flag, from what has really been burned so far. */
export function fuelSpareLaps(engine: RaceEngine, car: CarEntry): number | null {
  // Only a race has a distance to have fuel for. Practice said it was 27 laps short.
  if (engine.config.kind !== 'race') return null;
  // `car.lap` is the lap the car is ON, so the laps behind it are one fewer.
  const laps = Math.max(0, car.lap - 1) + clamp01(car.s / engine.track.length);
  if (laps < 0.4 || engine.lapsRemaining <= 0) return null;
  const perLap = (car.setup.fuelLoadL - car.physics.fuelRemaining) / laps;
  return perLap > 0.05 ? car.physics.fuelRemaining / perLap - engine.lapsRemaining : null;
}

function alertFor(engine: RaceEngine, car: CarEntry): WheelAlert | null {
  const rc = engine.raceControl;
  if (rc.sessionFlag === 'red') return 'red-flag';
  if (rc.sessionFlag === 'chequered') return 'chequered';
  if (car.appliedControls.pitLimiter || car.inPitLane) return 'pit-limiter';
  if (rc.neutralisation === 'safety-car') return 'safety-car';
  if (rc.neutralisation === 'vsc') return 'virtual-safety-car';
  const yellow = car.perception.yellowLevel;
  if (yellow > 0) return yellow > 1 ? 'double-yellow' : 'yellow';
  return car.blueFlag ? 'blue-flag' : null;
}

/** Fills `out` for one car. `ersMode` comes from the input layer, which owns the choice. */
export function readWheelData(engine: RaceEngine, car: CarEntry, ersMode: ErsMode, out: WheelData): WheelData {
  const p = car.physics;
  const race = engine.config.kind === 'race';
  out.ersMode = ersMode;
  out.lapDeltaS = lapDeltaS(engine, car);
  out.position = car.position;
  out.totalLaps = race ? engine.config.laps || engine.track.def.raceLaps : 0;
  out.lap = race ? Math.min(Math.max(car.lap, 1), out.totalLaps) : car.lap;
  out.tyreFront = tyreHeat(p.frontTires.thermalBalance);
  out.tyreRear = tyreHeat(p.rearTires.thermalBalance);
  out.brakeBias = p.brakeBiasFront;
  out.fuelSpareLaps = fuelSpareLaps(engine, car);
  out.alert = alertFor(engine, car);
  out.onLimiter = p.rpmFraction > LIMITER_SHARE;
  return out;
}

/** Share of the rev range at which the lights flash. */
export const LIMITER_SHARE = 0.985;
