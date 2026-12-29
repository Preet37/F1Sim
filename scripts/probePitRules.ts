/**
 * The pit rules a driver can feel: who has the crew, how long a penalty may be
 * put off, when a stop is cheap, and what happens to a stop nobody made.
 *
 * Run: npm run probe:pitrules
 */

import { getCircuit } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';
import type { CarEntry } from '../src/race/CarEntry';
import { PHYSICS_DT } from '../src/core/SimClock';
import { makePitStopProgress, pitStopProgress, resolvePitStop } from '../src/race/PitStopChoreography';
import { Rng } from '../src/core/MathUtils';
import { pitLaneGeometry } from '../src/track/PitGeometry';

const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log((ok ? '  ok    ' : '  WRONG ') + msg);
  if (!ok) failures.push(msg);
};

function race(id: string, laps: number, playerIndex: number, seed = 11): RaceEngine {
  return new RaceEngine(getCircuit(id), {
    kind: 'race', name: 'pit rules', durationS: 0, laps, playerIndex,
    standingStart: false, pitLaneStart: false, seed,
  });
}

/** Leaves only these cars on the road. */
function only(e: RaceEngine, keep: readonly CarEntry[]): void {
  for (const c of e.cars) if (!keep.includes(c)) { c.eliminated = true; c.retired = true; c.cleared = true; }
}

function put(e: RaceEngine, car: CarEntry, s: number): void {
  const at = ((s % e.track.length) + e.track.length) % e.track.length;
  const i = e.track.indexAt(at);
  car.placeOnTrack(e.track, at, e.track.lineOffset[i], e.track.targetSpeed[i]);
}

/** Drives over the line as if the whole lap had been driven. */
function crossLine(e: RaceEngine, car: CarEntry): void {
  car.totalDistance += e.track.length;
  put(e, car, e.track.length - 60);
  const lap = car.lap;
  for (let t = 0; t < 6 && car.lap === lap; t += PHYSICS_DT) { e.playerControls.throttle = 1; e.step(); }
}

/** Sends out the safety car without having to stage a crash for it. */
function deploy(e: RaceEngine): void {
  (e.raceControl as unknown as { deploySafetyCar(cars: CarEntry[], t: number): void }).deploySafetyCar(e.cars, e.time);
}

function notes(e: RaceEngine, car: CarEntry): string[] {
  return e.raceControl.messages
    .filter((m) => m.carIndex === car.index && m.team).map((m) => m.team!.kind);
}

// --- The line at the exit -------------------------------------------------
console.log('The solid line at the pit exit');
{
  const swerve = (cross: boolean): RaceEngine => {
    const e = race('silverstone', 20, 0);
    const me = e.cars[0], road = pitLaneGeometry(e.track.def, e.track.length);
    only(e, [me]);
    const out = (road.splitS + road.exitU + 12) % e.track.length;
    const { inner, outer } = road.edgesAt(road.exitU + 12, e.track.halfWidthAt(out));
    me.placeOnTrack(e.track, out, road.sign * (cross ? inner - 1.6 : (inner + outer) / 2), 22);
    me.blendRemainingM = 250;
    for (let t = 0; t < 0.5; t += PHYSICS_DT) e.step();
    return e;
  };
  const mine = (e: RaceEngine): number => e.cars[0].penalties.filter((p) => /pit exit/.test(p.reason)).length;
  const over = swerve(true), kept = swerve(false);
  check(mine(over) === 1 && over.cars[0].penaltySeconds === 5, `all of the car over it: ${mine(over)} penalty, ${over.cars[0].penaltySeconds} s`);
  check(mine(kept) === 0, `in the middle of the road out: ${mine(kept)} penalties`);

  // The rest of the field must be able to do what the player is punished for.
  let stops = 0, crossed = 0;
  for (const id of ['monaco', 'silverstone', 'suzuka']) {
    const e = race(id, 20, -1), some = e.cars.filter((_, i) => i % 5 === 0);
    only(e, some);
    some.forEach((c, i) => { put(e, c, e.track.def.pitLane.entryS - 700 - i * 70); c.physics.rearTires.wear = c.physics.frontTires.wear = 0.23; });
    for (let t = 0; t < 100; t += PHYSICS_DT) e.step();
    for (const c of some) { stops += c.pitStops; crossed += c.penalties.filter((p) => /pit exit/.test(p.reason)).length; }
  }
  check(stops >= 6 && crossed === 0, `${stops} stops by computer-driven cars, ${crossed} over the line`);
}

// --- Two cars, one crew ---------------------------------------------------
console.log('Both cars of a team stop together');
{
  const e = race('bahrain', 20, -1);
  const first = e.cars[0];
  const second = e.cars.find((c) => c !== first && c.team === first.team)!;
  only(e, [first, second]);
  const entry = e.track.def.pitLane.entryS;
  put(e, first, entry - 700);
  put(e, second, entry - 780);
  // Tyres that will not do another lap, so neither can wait for the other.
  for (const c of [first, second]) c.physics.rearTires.wear = c.physics.frontTires.wear = 0.23;
  let together = 0, waited = 0;
  const stopped = new Map<CarEntry, number>();
  for (let t = 0; t < 120 && stopped.size < 2; t += PHYSICS_DT) {
    e.step();
    const working = [first, second].filter((c) => {
      const v = e.pitStopOf(c);
      return c.inPitBox && v.elapsedS > Math.max(v.queueS, v.penaltyS) + 0.05
        && v.elapsedS < c.pitBoxTimer + v.elapsedS - 0.05;
    });
    if (working.length > 1) together += PHYSICS_DT;
    waited = Math.max(waited, e.pitStopOf(second).queueS);
    for (const c of [first, second]) if (c.pitStops > 0 && !stopped.has(c)) stopped.set(c, e.time);
  }
  check(stopped.size === 2, 'both cars were serviced');
  check(waited > 0.5, `the second car waited for the crew (${waited.toFixed(1)} s)`);
  check(together < 0.05, `the crew never worked on both at once (${together.toFixed(2)} s)`);
}

// --- A penalty that has to be served --------------------------------------
console.log('\nA drive-through that is never served');
{
  const e = race('redbullring', 12, 0);
  const me = e.cars[0];
  only(e, [me]);
  me.penalties.push({ kind: 'drive-through', reason: 'test', lap: 1, timeS: 0, served: false });
  const shown: number[] = [];
  let line = 0;
  // Off the grid and over the line for the first time: not a lap yet.
  crossLine(e, me);
  check(me.serveLapsLeft() === 3, `three laps to begin with (${me.serveLapsLeft()})`);
  while (line < 4 && !me.disqualified) {
    crossLine(e, me);
    line++;
    shown.push(me.serveLapsLeft());
  }
  check(shown[0] === 2 && shown[1] === 1, 'the laps left count down: ' + shown.join(', '));
  check(me.disqualified && line === 3, `shown the black flag at the third crossing of the line (${line})`);
  check(notes(e, me).includes('serve-now') && notes(e, me).includes('black-flag'), 'the team said so both times');
  for (let t = 0; t < 60 && !me.retired; t += PHYSICS_DT) { e.playerControls.throttle = 1; e.step(); }
  check(me.retired, 'the car is out of the race');
}

console.log('\nA drive-through the computer cars serve');
{
  const e = race('redbullring', 12, -1);
  const car = e.cars[3];
  only(e, [car]);
  put(e, car, e.track.length - 900);
  car.penalties.push({ kind: 'drive-through', reason: 'test', lap: 1, timeS: 0, served: false });
  for (let t = 0; t < 260 && car.pendingServePenalty(); t += PHYSICS_DT) e.step();
  check(!car.pendingServePenalty() && !car.disqualified, 'served in time, not disqualified');
}

// --- A safety car is the time to stop -------------------------------------
console.log('\nA safety car with a stop still to make');
{
  const e = race('bahrain', 30, 0);
  const me = e.cars[0];
  only(e, [me, e.cars[1]]);
  put(e, me, 60);
  put(e, e.cars[1], 10);
  for (let t = 0; t < 1; t += PHYSICS_DT) e.step();
  me.lap = 10; me.targetPitLap = 11;
  const before = e.pitAdvice(me);
  const normal = e.pitBriefing(me).rejoin;
  deploy(e);
  for (let t = 0; t < 1; t += PHYSICS_DT) e.step();
  const during = e.pitAdvice(me);
  const saves = e.cheapStopSavesS();
  check(before === null || !before.includes('CHEAP'), `under green the wall says ${before ?? 'nothing'}`);
  check(during === 'SAFETY CAR — CHEAP STOP', `behind the safety car it says "${during}"`);
  check(saves > 4 && saves < 25, `it saves ${saves.toFixed(1)} s`);
  check(normal !== null && normal.position >= 1, `stopping under green rejoins about P${normal?.position}`);
  me.targetPitLap = -1;
  check(!(e.pitAdvice(me) ?? '').includes('CHEAP'), 'no call for a car with no stop left to make');
}

// --- A planned stop that nobody made --------------------------------------
console.log('\nThe planned lap goes by');
{
  const e = race('redbullring', 20, 0);
  const me = e.cars[0];
  only(e, [me]);
  me.lap = 6; me.targetPitLap = 6;
  crossLine(e, me);
  check(me.lap === 7, `crossed the line without stopping (lap ${me.lap})`);
  check(me.targetPitLap !== 6, `there is a new plan: ${me.targetPitLap > 0 ? 'lap ' + me.targetPitLap : 'no stop'}`);
  check(me.targetPitLap < 0 || (me.targetPitLap >= me.lap && me.targetPitLap <= 18), 'and it can still be driven');
  check(notes(e, me).includes('plan'), 'and the team says what it is');
}

// --- The car stays up until it is ready -----------------------------------
console.log('\nThe crew');
{
  let early = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = resolvePitStop({
      crewTimeS: 2.4, extraWorkS: 11, penaltyS: 0, holdBeforeWorkS: seed % 2 ? 0 : 10,
      noseChange: true, trafficRisk: 0,
    }, new Rng(seed));
    const p = makePitStopProgress();
    for (let t = 0; t < r.stationaryS; t += 0.02) {
      pitStopProgress(r, t, p);
      if (p.phase === 'dropping' && p.nose < 0.98) early++;
    }
  }
  check(early === 0, `the car never comes down with the wing half on (${early})`);
}

console.log(failures.length ? '\nFAIL\n  ' + failures.join('\n  ') : '\nPIT RULES OK');
process.exit(failures.length ? 1 : 0);
