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
  const s0 = 900;
  let lat = e.track.halfWidthAt(s0) + 30;
  put(e, me, s0, 0, lat);
  run(e, 0.5);
  lat = me.lateral;
  const s = me.s;
  me.damage.health.frontWingL = 0.6;
  let backAt = -1;
  run(e, 40, () => {
    e.playerControls.throttle = 1;
    // Held where it is: the wall does not move.
    if (!teamNotes(e, me).includes('rescue')) put(e, me, s, 0, lat);
    if (backAt < 0 && Math.abs(me.lateral) < e.track.halfWidthAt(me.s) && me.physics.speedMs > 3) backAt = e.time;
    return backAt > 0;
  });
  check(teamNotes(e, me).filter((k) => k === 'rescue').length >= 2, 'the marshals said what they were doing');
  check(backAt > 4, `it took them a while (${backAt.toFixed(1)} s)`);
  check(me.damage.health.frontWingL < 0.61, 'what was broken is still broken');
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
  // And one that is never going to move again is not a queue.
  run(e, 12, () => {
    put(e, blocker, s + 6, 0, 0);
    if (!teamNotes(e, me).includes('rescue')) put(e, me, s, 0, 0);
    e.playerControls.throttle = 1;
    return teamNotes(e, me).includes('rescue');
  });
  check(teamNotes(e, me).includes('rescue'), 'behind a car that never moves again, somebody comes');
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
  e.playerControls.throttle = 1;
  // Long enough for the marshals to turn it round, where it was shoved into a wall.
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
