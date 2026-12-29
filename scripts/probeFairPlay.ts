/**
 * The moments a player calls unfair, each staged and checked.
 *
 *   1  A flying lap in progress when the clock runs out still counts.
 *   2  Sitting on a blue flag is warned about first, and then costs five seconds.
 *   3  A stuck car is put back by the marshals, after a wait, and never on top of
 *      somebody. A car in a queue is not stuck.
 *   4  The wings open on every straight on a lap alone in qualifying.
 *   5  A lap of lifting and coasting ends with more battery than a flat-out one.
 *   6  Somebody still reading the controls when the lights go out keeps their race,
 *      even after a car behind has run into them.
 *   7  A car told to give a place back does it, with the other one some way behind.
 *
 * Run: npm run probe:fairplay
 */

import { getCircuit } from '../src/data/tracks/circuits';
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';
import type { CarEntry } from '../src/race/CarEntry';
import { PHYSICS_DT } from '../src/core/SimClock';
import { AID_PRESETS } from '../src/physics/DriverAids';

const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log((ok ? '  ok    ' : '  WRONG ') + msg);
  if (!ok) failures.push(msg);
};

function session(id: string, over: Partial<SessionConfig>): RaceEngine {
  return new RaceEngine(getCircuit(id), {
    kind: 'race', name: 'fair play', durationS: 0, laps: 20, playerIndex: 0,
    standingStart: false, pitLaneStart: false, seed: 9, ...over,
  } as SessionConfig);
}

function only(e: RaceEngine, keep: readonly CarEntry[]): void {
  for (const c of e.cars) if (!keep.includes(c)) { c.eliminated = true; c.retired = true; c.cleared = true; }
}

function put(e: RaceEngine, car: CarEntry, s: number, speed?: number, lateral?: number): void {
  const at = ((s % e.track.length) + e.track.length) % e.track.length;
  const i = e.track.indexAt(at);
  car.placeOnTrack(e.track, at, lateral ?? e.track.lineOffset[i], speed ?? e.track.targetSpeed[i]);
}

function run(e: RaceEngine, seconds: number, each?: () => boolean | void): void {
  for (let t = 0; t < seconds; t += PHYSICS_DT) { if (each?.() === true) return; e.step(); }
}

const teamNotes = (e: RaceEngine, car: CarEntry): string[] => e.raceControl.messages
  .filter((m) => m.carIndex === car.index && m.team).map((m) => m.team!.kind);

/** Back and forth, as anybody turns a car round: reverse while it faces the wall, then drive. */
function getOut(e: RaceEngine, me: CarEntry, forS = 30): void {
  const c = e.playerControls, side = me.lateral >= 0 ? 1 : -1;
  let back = true, moved = e.time, x = me.physics.position.x, z = me.physics.position.y;
  run(e, forS, () => {
    const p = me.physics, off = p.heading - e.track.headingAt(me.s);
    const away = Math.atan2(Math.sin(off), Math.cos(off)) * side;
    if (back && away < 0.1) back = false;
    if (Math.hypot(p.position.x - x, p.position.y - z) > 1) { x = p.position.x; z = p.position.y; moved = e.time; }
    if (e.time - moved > 1.5) { back = !back; moved = e.time; }
    c.reverse = back; c.brake = back ? 1 : 0; c.throttle = back ? 0 : 0.6;
    c.steer = back ? -side : away > -0.3 ? side : 0;
    return Math.abs(me.lateral) < e.track.halfWidthAt(me.s) - 1 && p.speedMs > 3;
  });
  c.reverse = false; c.brake = c.steer = 0;
}

console.log('A flying lap when the clock runs out');
{
  const e = session('redbullring', { kind: 'qualifying', laps: 0, durationS: 200, playerIndex: -1 });
  const car = e.cars[0];
  only(e, [car]);
  const lapsAtEnd: number[] = [];
  let atClock = -1;
  run(e, 420, () => {
    if (atClock < 0 && e.time >= 200) { atClock = car.lap; lapsAtEnd.push(car.bestLapTime); }
    return e.over;
  });
  check(e.over, `the session ended (${e.time.toFixed(0)} s)`);
  check(atClock >= 0 && car.lap === atClock + 1, 'the lap in progress was finished, and only that one');
  check(e.time > 200 && car.bestLapTime > 0, `a time stands: ${car.bestLapTime.toFixed(2)}`);
  check(e.time < 200 + 90, 'and nobody waited for a second lap');
}

console.log('\nBlue flags');
{
  const e = session('monza', {});
  const me = e.cars[0];
  const behind = e.cars[1];
  only(e, [me, behind]);
  me.lap = 2; behind.lap = 3;
  me.totalDistance = e.track.length * 2 + 300;
  behind.totalDistance = e.track.length * 3 + 270;
  // Kept there: the driver behind never gets by, for most of a lap.
  let s = 300;
  const stages: string[] = [];
  run(e, 90, () => {
    s += e.track.targetSpeed[e.track.indexAt(s)] * PHYSICS_DT;
    put(e, me, s);
    put(e, behind, s - 25);
    if (stages.length === 0 && teamNotes(e, me).includes('blue')) stages.push('warned');
    if (stages.length === 1 && me.penalties.some((p) => p.timeS === 5)) { stages.push('penalty'); return true; }
    return false;
  });
  check(me.blueFlag || stages.length > 0, 'the blue flag was shown');
  check(stages[0] === 'warned', 'the team warned first');
  check(stages[1] === 'penalty', `then five seconds (${me.penalties.map((p) => p.reason).join(', ')})`);
}

console.log('\nA stuck car');
{
  const e = session('silverstone', {});
  const me = e.cars[0];
  const other = e.cars[1];
  only(e, [me, other]);
  other.eliminated = true;
  // Nose against the barrier.
  e.playerAids = AID_PRESETS.rookie.aids;
  const s0 = 900;
  let lat = e.track.halfWidthAt(s0) + 30;
  put(e, me, s0, 0, lat);
  run(e, 0.5);
  lat = me.lateral;
  const s = me.s;
  me.damage.health.frontWingL = 0.6;
  const stuck = () => e.raceControl.messages.filter((x) => x.team?.kind === 'rescue' && x.carIndex === me.index).map((x) => (x.team as { state: string }).state);
  // Held where it is: the wall does not move.
  run(e, 15, () => { e.playerControls.throttle = 1; put(e, me, s, 0, lat); });
  check(stuck().join() === 'stuck', `the team says once how to get out of it (${stuck().join()})`);
  check(Math.abs(me.lateral - lat) < 0.5 && !me.retired, 'and nobody touches the car: it is where it stopped');
  check(e.rescuePlayer(), 'the marshals come when they are called');
  let backAt = -1; const called = e.time;
  run(e, 40, () => {
    e.playerControls.throttle = 0;
    if (Math.abs(me.lateral) < e.track.halfWidthAt(me.s)) backAt = e.time - called;
    return backAt > 0;
  });
  check(backAt > 2.5, `it took them a while (${backAt.toFixed(1)} s)`);
  check(me.physics.speedMs < 0.5 && Math.abs(me.lateral) > e.track.halfWidthAt(me.s) - 2.5, `they leave it standing at the edge of the road (${me.physics.speedMs.toFixed(1)} m/s)`);
  check(me.damage.health.frontWingL < 0.61, 'what was broken is still broken');
}
{
  const e = session('silverstone', {});
  const me = e.cars[0];
  only(e, [me]);
  e.playerAids = AID_PRESETS.pro.aids;
  put(e, me, 900, 0, e.track.halfWidthAt(900) + 12);
  e.rescuePlayer();
  run(e, 40, () => me.retired);
  check(me.retired, 'with no aids, a push from the marshals ends the race, as the rules have it');
}
{
  // Into the wall, and out of it by the driver alone.
  const e = session('silverstone', {});
  const me = e.cars[0];
  only(e, [me]);
  e.playerAids = { ...AID_PRESETS.rookie.aids, damage: 0 };
  const s0 = 504, half = e.track.halfWidthAt(s0);
  put(e, me, s0, 0, half - 1);
  const h = e.track.headingAt(s0) + 0.8;
  me.physics.placeAt(me.physics.position.x, me.physics.position.y, h, 16);
  e.playerControls.throttle = 0.5;
  run(e, 3);
  const deep = me.lateral - half, from = e.time;
  getOut(e, me);
  check(deep > 5 && !me.retired && Math.abs(me.lateral) < half,
    `a driver nose first at the barrier backs out and drives home alone (${deep.toFixed(0)} m off, ${(e.time - from).toFixed(1)} s)`);
}
{
  const e = session('silverstone', {});
  const me = e.cars[0];
  const blocker = e.cars[1];
  only(e, [me, blocker]);
  // A queue: it stands for two and a half seconds, moves up a length, and stands again.
  let s = 1000;
  run(e, 20, () => {
    const moving = e.time % 3.5 > 2.5;
    if (moving) s += 6 * PHYSICS_DT;
    put(e, blocker, s + 6, moving ? 6 : 0, 0);
    put(e, me, s, moving ? 6 : 0, 0);
    e.playerControls.throttle = 1;
  });
  check(!teamNotes(e, me).includes('rescue'), 'a car waiting in a queue is left alone');
}

console.log('\nWings alone in qualifying');
{
  const e = session('monza', { kind: 'qualifying', laps: 0, durationS: 600, playerIndex: -1 });
  const car = e.cars[0];
  only(e, [car]);
  // Every straight the FIA marks, 4 at Monza in 2026, where there were 2 DRS zones.
  const zones = e.track.straightZones.length;
  const opened = new Set<number>();
  run(e, 400, () => {
    if (car.lap >= 1 && !car.onOutLap && car.physics.drsOpen) opened.add(zoneOf(e, car.s));
    return car.lap >= 3;
  });
  opened.delete(-1);
  check(opened.size === zones, `opened on ${opened.size} of ${zones} straights`);
}

function zoneOf(e: RaceEngine, s: number): number {
  return e.track.straightZones.findIndex((z) =>
    (z.startS <= z.endS ? s >= z.startS && s <= z.endS : s >= z.startS || s <= z.endS));
}

console.log('\nLift and coast');
{
  const after = [false, true].map((coast) => {
    const e = session('monza', { playerIndex: -1 });
    const car = e.cars[0];
    only(e, [car]);
    const ai = car.ai!;
    const drive = ai.update.bind(ai);
    ai.update = (dt, p, s, l, seen) => {
      const c = drive(dt, p, s, l, seen);
      c.ersMode = coast ? 'harvest' : 'balanced';
      if (coast && p.speedMs > 68) c.throttle = 0;
      return c;
    };
    put(e, car, 100);
    car.physics.batteryJ = car.physics.spec.batteryCapacityJ * 0.5;
    const from = car.totalDistance;
    run(e, 200, () => car.totalDistance - from > e.track.length);
    return car.physics.ersChargePercent;
  });
  check(after[1] > after[0] + 0.05, `battery after a lap: flat out ${(after[0] * 100).toFixed(0)}%, coasting ${(after[1] * 100).toFixed(0)}%`);
}

console.log('\nSitting still when the lights go out');
for (const id of ['silverstone', 'bahrain', 'monaco']) {
  const e = session(id, { standingStart: true, laps: 5, playerIndex: 2, seed: 5 });
  const me = e.playerCar!;
  run(e, 60);
  const shoved = me.totalDistance - me.gridDistance;
  check(!me.retired, `${id}: still in the race a minute later${shoved > 6 ? `, shoved ${shoved.toFixed(0)} m` : ''}`
    + (me.retired ? ` (${me.retirementReason})` : ''));
  check(e.cars.filter((c) => c !== me && c.retired).length <= 3, `and at most three others came to grief on it (${
    e.cars.filter((c) => c !== me && c.retired).length})`);
  // Backing off the wall first, where that is where it was shoved.
  e.playerAids = AID_PRESETS.rookie.aids;
  if (shoved > 6) getOut(e, me);
  e.playerControls.throttle = 1;
  let top = 0;
  run(e, 8, () => { top = Math.max(top, me.physics.speedMs); });
  check(top > 10, `and it drives away when asked (${(top * 3.6).toFixed(0)} km/h)`);
}

console.log('\nGiving a place back from thirty metres ahead');
{
  const e = session('redbullring', { playerIndex: -1 });
  const [a, b] = e.cars;
  only(e, [a, b]);
  put(e, a, 640, 60); put(e, b, 605, 60);
  a.totalDistance = b.totalDistance + 35;
  run(e, 1);
  const gap = a.totalDistance - b.totalDistance;
  check(gap > 20, `it starts ${gap.toFixed(0)} m ahead`);
  a.cedePositionTo = b.index;
  a.cedeDeadline = e.time + 60;
  const from = e.time;
  run(e, 30, () => b.totalDistance > a.totalDistance);
  check(b.totalDistance > a.totalDistance, `handed over in ${(e.time - from).toFixed(1)} s`);
}

console.log(failures.length ? '\nFAIL\n  ' + failures.join('\n  ') : '\nFAIR PLAY OK');
process.exit(failures.length ? 1 : 0);
