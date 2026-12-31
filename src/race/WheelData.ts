import { ghostOf } from './GhostLap';
import type { ErsMode, VehiclePhysics } from '../physics/VehiclePhysics';
import type { TireState } from '../physics/TireModel';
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

/**
 * Where a driver is with Override: not close enough to anybody, earned and not
 * touched, being used, or spent. Null in a car that has none.
 */
export type OverrideState = 'off' | 'ready' | 'on' | 'used' | null;

/** What a 2026 car's wings and battery are doing: for the wheel's screen, the HUD and the lights. */
export interface CarEnergy {
  /** X on the straights with both wings open, Z in the corners. Null with a DRS flap instead. */
  wings: 'X' | 'Z' | null;
  override: OverrideState;
  /** How full the battery is, 0..1. */
  battery: number;
  /** What the motor is giving, and what it is taking back, kW. Never both at once. */
  deployKw: number;
  harvestKw: number;
  /** Flat out, with nothing left in the battery to help. */
  clipping: boolean;
}

export function newCarEnergy(): CarEnergy {
  return { wings: null, override: null, battery: 0, deployKw: 0, harvestKw: 0, clipping: false };
}

export function readCarEnergy(p: VehiclePhysics, out: CarEnergy): CarEnergy {
  const f1 = p.spec.rules === 'f1';
  out.wings = !f1 ? null : p.drsOpen ? 'X' : 'Z';
  out.override = !f1 ? null : !p.overrideReady ? 'off' : p.overrideActive ? 'on' : p.overrideExtraJ > 0 ? 'ready' : 'used';
  out.battery = p.ersChargePercent;
  out.deployKw = p.ersDeployW / 1000;
  out.harvestKw = p.ersHarvestW / 1000;
  out.clipping = p.clipping;
  return out;
}

export type TyreHeat = 'hot' | 'cold' | 'ideal';

/** What fills the whole screen when it is out, the most important first. */
export type WheelAlert =
  | 'red-flag' | 'chequered' | 'pit-limiter' | 'safety-car' | 'virtual-safety-car'
  | 'double-yellow' | 'yellow' | 'blue-flag';

export interface WheelData {
  ersMode: ErsMode;
  energy: CarEnergy;
  /** Against the driver's own best lap, seconds. Null until there is one. */
  lapDeltaS: number | null;
  position: number;
  lap: number;
  /** Laps in the race, or 0 in a session run to a clock. */
  totalLaps: number;
  tyreFront: TyreHeat;
  tyreRear: TyreHeat;
  /** The same tyres in degrees. */
  tyreFrontC: number;
  tyreRearC: number;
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
    ersMode: 'balanced', energy: newCarEnergy(), lapDeltaS: null, position: 0, lap: 0, totalLaps: 0,
    tyreFront: 'ideal', tyreRear: 'ideal', tyreFrontC: 0, tyreRearC: 0, brakeBias: 0, fuelSpareLaps: null, alert: null, onLimiter: false,
  };
}

export function tyreHeat(tyre: TireState): TyreHeat {
  if (tyre.thermalBalance > 1.15) return 'hot';
  // A set settles well under its best range: a medium, rated from 95 degrees, races at
  // 62 to 89 on five circuits. Cold is colder than that, as it is behind a safety car.
  const under = tyre.compound.isWetWeather ? 26 : 34;
  return tyre.tempC < tyre.compound.optimalTempMinC - under ? 'cold' : 'ideal';
}

/** The lap in progress against the driver's best, seconds, or null with no best to go by. */
export function lapDeltaS(engine: RaceEngine, car: CarEntry): number | null {
  if (!engine.started) return null;
  // Against a lap that was written down, place by place, there is nothing to guess.
  const gap = ghostOf.get(car)?.gap();
  if (gap != null) return gap;
  if (car.bestLapTime <= 0 || car.lap <= 0) return null;
  return car.currentLapTime(engine.time) - clamp01(car.s / engine.track.length) * car.bestLapTime;
}

/** Laps of fuel left over at the flag, from what has really been burned so far. */
export function fuelSpareLaps(engine: RaceEngine, car: CarEntry): number | null {
  // Only a race has a distance to have fuel for. Practice said it was 27 laps short.
  if (engine.config.kind !== 'race') return null;
  // `car.lap` is the lap the car is ON, so the laps behind it are one fewer.
  const laps = Math.max(0, car.lap - 1) + clamp01(car.s / engine.track.length);
  // One whole lap first: half a lap behind a safety car read as eight laps to spare.
  if (laps < 1 || engine.lapsRemaining <= 0) return null;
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
  readCarEnergy(p, out.energy);
  out.lapDeltaS = lapDeltaS(engine, car);
  out.position = car.position;
  out.totalLaps = race ? engine.config.laps || engine.track.def.raceLaps : 0;
  out.lap = race ? Math.min(Math.max(car.lap, 1), out.totalLaps) : car.lap;
  out.tyreFront = tyreHeat(p.frontTires);
  out.tyreRear = tyreHeat(p.rearTires);
  out.tyreFrontC = p.frontTires.tempC;
  out.tyreRearC = p.rearTires.tempC;
  out.brakeBias = p.brakeBiasFront;
  out.fuelSpareLaps = fuelSpareLaps(engine, car);
  out.alert = alertFor(engine, car);
  out.onLimiter = p.rpmFraction > LIMITER_SHARE;
  return out;
}

/** Share of the rev range at which the lights flash. */
export const LIMITER_SHARE = 0.985;
