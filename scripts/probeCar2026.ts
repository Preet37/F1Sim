/**
 * The 2026 rules, driven: wings that open at both ends, Override, and a battery
 * that a lap can empty.
 *
 *   1  Alone on the road, a Formula 1 car opens its wings on every straight the
 *      FIA marked and nowhere else, and has them shut when it brakes.
 *   2  Not on a wet road, and not before the first corner of a race.
 *   3  A Formula 2 car still has a DRS flap, and only in the DRS zones.
 *   4  A car within a second at the line has Override for a lap, one further back
 *      has not, and nobody has it on a wet road.
 *   5  Override makes a car faster at the end of a straight, and is used up.
 *   6  Braking and lifting fill the battery, a lap flat out empties it, and with
 *      nothing in it the car stops gaining speed on a straight.
 *   7  A beginner with the default help, foot down all the way round and late on
 *      the keys, stays on the road.
 *   8  A driver who works the wings and shuts them late needs more road to stop.
 *
 * Run: npm run probe:car2026
 */

import { getCircuit } from '../src/data/tracks/circuits';
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';
import type { CarEntry } from '../src/race/CarEntry';
import { PHYSICS_DT } from '../src/core/SimClock';
import { VehiclePhysics, type EnvironmentState, type VehicleControls } from '../src/physics/VehiclePhysics';
import { AID_PRESETS, DEFAULT_AID_PRESET } from '../src/physics/DriverAids';
import { BASE_F1_SPEC } from '../src/physics/VehicleSpec';
import { createWorld, installWorld, raceSeats, toDriver } from '../src/career/World';

const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log((ok ? '  ok    ' : '  WRONG ') + msg);
  if (!ok) failures.push(msg);
};

const world = createWorld(20260801);
installWorld(world);

function session(id: string, over: Partial<SessionConfig> = {}, tier: 'F1' | 'F2' = 'F1'): RaceEngine {
  return new RaceEngine(getCircuit(id), {
    kind: 'qualifying', name: '2026', durationS: 600, laps: 0, playerIndex: -1,
    standingStart: false, pitLaneStart: false, seed: 9, ...over,
  } as SessionConfig, raceSeats(world, tier).slice(0, 4).map(toDriver));
}

function only(e: RaceEngine, keep: readonly CarEntry[]): void {
  for (const c of e.cars) if (!keep.includes(c)) { c.eliminated = true; c.retired = true; c.cleared = true; }
}

function run(e: RaceEngine, seconds: number, each?: () => boolean | void): void {
  for (let t = 0; t < seconds; t += PHYSICS_DT) { if (each?.() === true) return; e.step(); }
}

const within = (s: number, z: { startS: number; endS: number }): boolean =>
  (z.startS <= z.endS ? s >= z.startS && s <= z.endS : s >= z.startS || s <= z.endS);

console.log('Straights with the wings open');
for (const [id, zones] of [['monza', 4], ['spa', 5], ['suzuka', 2], ['monaco', 0]] as const) {
  const e = session(id);
  const car = e.cars[0];
  only(e, [car]);
  const seen = new Set<number>();
  let outside = 0, braking = 0, late = 0, worst = 0;
  run(e, 400, () => {
    const p = car.physics;
    if (p.drsOpen) {
      const z = e.track.straightZones.findIndex((zone) => within(car.s, zone));
      if (z < 0) outside++; else seen.add(z);
    }
    braking = car.appliedControls.brake > 0.3 ? braking + PHYSICS_DT : 0;
    late = braking > 0 && p.wingOpen > 0.05 ? braking : 0;
    worst = Math.max(worst, late);
    return car.lap >= 3;
  });
  check(e.track.straightZones.length === zones && seen.size === zones && outside === 0,
    `${id}: open on ${seen.size} of ${zones} straights, and nowhere else`);
  check(worst < 0.4, `${id}: shut ${worst.toFixed(2)} s into the braking at the latest`);
}

console.log('\nWhere they stay shut');
{
  const e = session('monza');
  const car = e.cars[0];
  only(e, [car]);
  e.weather.forceRain(1, true);
  let open = 0;
  run(e, 120, () => { if (car.physics.drsOpen) open++; });
  check(open === 0, `in heavy rain (${(e.weather.wetness * 100).toFixed(0)}% wet)`);

  const r = session('monza', { kind: 'race', durationS: 0, laps: 10, standingStart: true });
  const first = r.cars[0];
  let early = -1;
  run(r, 120, () => { if (first.physics.drsOpen) { early = first.totalDistance; return true; } return false; });
  check(early > 500, `before the first corner of a race: first opened after ${early.toFixed(0)} m`);
}

console.log('\nFormula 2');
{
  const e = session('monza', {}, 'F2');
  const car = e.cars[0];
  only(e, [car]);
  let inside = 0, outside = 0;
  // Where it was when the flap was moved, a step ago.
  let s = car.s;
  run(e, 260, () => {
    if (car.physics.drsOpen) { if (e.track.inDrsZone(s)) inside++; else outside++; }
    s = car.s;
    return car.lap >= 2;
  });
  check(inside > 0 && outside === 0, 'a DRS flap that opens in the DRS zones and nowhere else');
}

const HANDS_OFF: VehicleControls = {
  steer: 0, throttle: 0, brake: 0, drsRequested: false, ersMode: 'balanced',
  gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false,
};
const env: EnvironmentState = {
  trackTempC: 38, airTempC: 25, wetness: 0, surfaceGrip: 1, airDensityRatio: 1, abrasion: 1,
};

console.log('\nOverride');
{
  const e = session('monza', { kind: 'race', durationS: 0, laps: 10 });
  const [lead, near, far] = e.cars;
  only(e, [lead, near, far]);
  const line = e.track.def.drsZones[0].detectionS;
  const put = (car: CarEntry, s: number): void => {
    const at = ((s % e.track.length) + e.track.length) % e.track.length;
    const i = e.track.indexAt(at);
    car.placeOnTrack(e.track, at, e.track.lineOffset[i], e.track.targetSpeed[i]);
    car.lap = 2;
  };
  put(lead, line - 120); put(near, line - 170); put(far, line - 420);
  let who = '';
  run(e, 12, () => {
    who = [lead, near, far].map((c) => (c.physics.overrideReady ? 'yes' : 'no')).join(' ');
    return [lead, near, far].every((c) => Math.abs(c.s - line) > 60 && c.s > 0 && c.s < 2000);
  });
  check(who === 'no yes no', `the leader, half a second behind, four seconds behind: ${who}`);
  let neutral = false;
  near.physics.earnOverride();
  e.weather.forceRain(1, true);
  run(e, 40, () => { neutral = e.weather.wetness > 0.3; return neutral; });
  run(e, 0.2);
  check(neutral && !near.physics.overrideReady, 'and nobody has it on a wet road');
}
{
  const straight = (over: Partial<VehicleControls>, override: boolean): { kph: number; leftJ: number } => {
    const car = new VehiclePhysics({ ...BASE_F1_SPEC }, 'medium');
    car.placeAt(0, 0, 0, 200 / 3.6);
    car.drsAvailable = true;
    car.batteryJ = 2_000_000;
    if (override) car.earnOverride();
    const c = { ...HANDS_OFF, throttle: 1, ...over };
    for (let t = 0; t < 9; t += PHYSICS_DT) car.step(PHYSICS_DT, c, env);
    return { kph: car.speedKph, leftJ: car.overrideExtraJ };
  };
  const usual = straight({}, false), full = straight({ ersMode: 'overtake' }, false), over = straight({ ersMode: 'overtake' }, true);
  check(over.kph > full.kph + 3 && full.kph >= usual.kph,
    `nine seconds from 200 km/h: ${usual.kph.toFixed(0)} balanced, ${full.kph.toFixed(0)} full power, ${over.kph.toFixed(0)} with Override`);
  check(over.leftJ === 0, 'and what came with it is spent');
}

console.log('\nThe battery');
{
  const drive = (charge: number, kph: number, seconds: number, over: Partial<VehicleControls>): VehiclePhysics => {
    const car = new VehiclePhysics({ ...BASE_F1_SPEC }, 'medium');
    car.placeAt(0, 0, 0, kph / 3.6);
    car.drsAvailable = true;
    car.batteryJ = charge * BASE_F1_SPEC.batteryCapacityJ;
    for (let t = 0; t < seconds; t += PHYSICS_DT) car.step(PHYSICS_DT, { ...HANDS_OFF, ...over }, env);
    return car;
  };
  const MJ = 1e6;
  const braked = drive(0.2, 300, 2, { brake: 0.8 }).batteryJ / MJ - 0.8;
  const lifted = drive(0.2, 300, 2, {}).batteryJ / MJ - 0.8;
  check(braked > 0.3 && lifted > 0.1 && braked > lifted,
    `two seconds from 300 km/h put back ${braked.toFixed(2)} MJ on the brakes and ${lifted.toFixed(2)} off the throttle`);
  const full = drive(1, 200, 9, { throttle: 1, ersMode: 'push' });
  const empty = drive(0, 200, 9, { throttle: 1, ersMode: 'push' });
  check(empty.speedKph < full.speedKph - 10 && empty.clipping && !full.clipping,
    `nine seconds from 200 km/h: ${full.speedKph.toFixed(0)} on a full battery, ${empty.speedKph.toFixed(0)} on an empty one`);
  const saving = drive(0.05, 250, 9, { throttle: 1, ersMode: 'harvest' });
  check(saving.batteryJ > 0.3 * MJ && saving.speedKph < empty.speedKph + 10, `Charging fills it at full throttle as well, to ${(saving.ersChargePercent * 100).toFixed(0)}%`);

  const e = session('monza');
  const car = e.cars[0];
  only(e, [car]);
  let lap = 0;
  const laps: number[] = [];
  run(e, 420, () => { if (car.lap !== lap) { lap = car.lap; } laps[lap] = Math.max(laps[lap] ?? 0, car.physics.harvestedThisLapJ / MJ); return car.lap >= 4; });
  const most = Math.max(...laps.filter((x) => x !== undefined));
  check(most > 3 && most <= 5.001, `a qualifying lap at Monza puts back ${most.toFixed(2)} MJ, and the rules stop it at 5`);
}

console.log('\nA beginner, flat out');
for (const id of ['silverstone', 'redbullring']) {
  const e = session(id, { kind: 'practice', playerIndex: 0 });
  const car = e.cars[0];
  only(e, [car]);
  e.playerAids = AID_PRESETS[DEFAULT_AID_PRESET].aids;
  const { length } = e.track;
  car.placeOnTrack(e.track, length - 300, e.track.lineOffset[e.track.indexAt(length - 300)], 55);
  const c = e.playerControls;
  // Keys that are on or off, and a quarter of a second behind what the eyes saw.
  const keys: number[] = [];
  let off = 0, steps = 0;
  run(e, 340, () => {
    if (steps++ % 2 === 0) {
      const err = car.lateral - e.track.lineOffset[e.track.indexAt(car.s + 6 + car.physics.speedMs * 0.35)];
      keys.push(err > 1.2 ? 1 : err < -1.2 ? -1 : 0);
      const key = keys.length > 15 ? keys.shift()! : 0;
      c.steer += Math.max(-0.06, Math.min(0.06, key - c.steer));
    }
    c.throttle = 1;
    if (Math.abs(car.lateral) > e.track.halfWidthAt(car.s) + 2) off++;
    return car.lap >= 4;
  });
  check(off === 0 && car.lap >= 4 && !car.retired, `${id}: three laps, ${(off * PHYSICS_DT).toFixed(1)} s of them off the road, best ${car.bestLapTime.toFixed(1)}`);
}

console.log('\nShut late, by hand');
{
  const stop = (lateS: number): number => {
    const car = new VehiclePhysics({ ...BASE_F1_SPEC }, 'medium');
    const c = { ...HANDS_OFF, throttle: 1, drsRequested: true, wingsByHand: true };
    car.placeAt(0, 0, 0, 300 / 3.6);
    car.drsAvailable = true;
    for (let t = 0; t < 0.6; t += PHYSICS_DT) car.step(PHYSICS_DT, c, env);
    c.throttle = 0;
    const from = car.position.y;
    for (let t = 0; t < 8 && car.speedKph > 100; t += PHYSICS_DT) {
      c.drsRequested = t < lateS;
      c.brake = Math.min(1, car.brakeLimitFraction);
      car.step(PHYSICS_DT, c, env);
    }
    return car.position.y - from;
  };
  const inTime = stop(-1), late = stop(1);
  check(late - inTime > 5, `from 300 to 100 km/h: ${inTime.toFixed(0)} m, or ${late.toFixed(0)} m with the wings a second late`);
}

console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL OK');
process.exit(failures.length ? 1 : 0);
