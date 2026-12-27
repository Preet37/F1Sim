import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';
import { lapWorth } from './CarPace';
import type { Ready } from './PracticeJobs';

/**
 * What a driver's ratings and a day in the simulator do to a real car.
 *
 * Small on purpose. The lap time belongs to whoever is driving; the ratings
 * decide how the car looks after itself. Each number here is printed on the
 * preparation screen, from here, so the screen cannot promise anything else.
 */

/** Grip a simulator day adds, for one weekend at one circuit. */
export const SIMULATOR_GRIP = 0.005;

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
export function prepareCars(engine: RaceEngine, playerId: string, ready: Ready): void {
  for (const car of engine.cars) {
    const wear = car.team.performance.tireWearMult * driverWear(car.driver.tyreManagement);
    const own = car.driver.id === playerId;
    scale(car, 'wearScale', own ? wear * ready.wear : wear);
    if (own) scale(car, 'gripScale', 1 + ready.grip);
  }
}

/** Metres between two cars already out on their first lap when the player leaves the garage. */
const OUT_LAP_GAP_M = 150;

/**
 * The player drives out into an empty pit lane. Cars wait on the lane itself,
 * which is one car wide, so everybody whose garage is nearer the exit stands in
 * the way: a driver for the last team on the list held the accelerator behind
 * them for over a minute of every practice and qualifying. Those cars have gone
 * already and are on their out lap, and the ones behind wait until it is clear.
 */
export function releaseFirst(engine: RaceEngine): void {
  const me = engine.playerCar;
  if (!me || engine.config.kind === 'race' || !me.inPitLane) return;
  const { track } = engine;
  const { exitS, speedLimitKph } = track.def.pitLane;
  const length = track.length;
  const on = (from: number, to: number): number => (to - from + length) % length;
  const toExit = on(me.pitBoxS, exitS);
  const clearS = 4 + toExit / (speedLimitKph / 3.6);

  const gone = engine.cars
    .filter((c) => c !== me && c.inPitLane && on(me.pitBoxS, c.pitBoxS) < toExit)
    .sort((a, b) => on(me.pitBoxS, a.pitBoxS) - on(me.pitBoxS, b.pitBoxS));
  const gap = Math.min(OUT_LAP_GAP_M, (length * 0.6) / Math.max(1, gone.length));
  gone.forEach((car, i) => {
    const s = (exitS + 200 + i * gap) % length;
    const at = track.indexAt(s);
    car.placeOnTrack(track, s, track.lineOffset[at], track.targetSpeed[at] * 0.7);
    car.releaseTimer = 0;
    car.inPitLane = false;
    car.leftThePits = true;
    car.pulledAwayFromBox = true;
    car.servicedThisVisit = false;
    car.ai?.onRejoinTrack();
  });

  for (const car of engine.cars) {
    if (car === me) car.releaseTimer = 0;
    else if (car.inPitLane) car.releaseTimer += clearS;
  }
}

/** A car still getting away from the grid: short of the first corner, and not yet up to speed. */
const leavingGrid = (engine: RaceEngine, car: CarEntry): boolean =>
  engine.config.kind === 'race' && car.lap <= 1 && car.totalDistance < 200 && car.physics.speedMs < 47;

/**
 * The player's own grip for the road as it is now. The computer's drivers carry
 * their feel for rain in how they drive, so this is only for a person's car.
 */
export function updatePlayerGrip(engine: RaceEngine, ready: Ready): void {
  const car = engine.playerCar;
  if (!car) return;
  const grip = 1 + ready.grip + (ready.launch && leavingGrid(engine, car) ? ready.launch : 0);
  scale(car, 'gripScale', grip * wetGrip(car.driver.wetSkill, engine.weather.wetness));
}
