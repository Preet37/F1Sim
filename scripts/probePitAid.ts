/**
 * Can somebody who has never played make a pit stop?
 *
 * The player calls the stop and then does the least a new player can do: holds
 * the accelerator and, at most, nudges the car straight. The pit aid has to put
 * the car on the pit side, take it down the lane, stop it on its own marks and
 * send it out again, on every circuit, without a penalty and without a scratch.
 *
 * The same stop with the aid off must still be the driver's to miss.
 *
 * Run: npm run probe:pitaid
 */
import { PHYSICS_DT } from '../src/core/SimClock';
import { loopDelta } from '../src/core/MathUtils';
import { CIRCUITS } from '../src/data/tracks/circuits';
import { AID_PRESETS, type DriverAids } from '../src/physics/DriverAids';
import { RaceEngine } from '../src/race/RaceEngine';
import { ProbeDriver } from './lib/pitDriver';

const failures: string[] = [];

const AIDS: Record<'rookie' | 'pro' | 'pit only', DriverAids> = {
  rookie: AID_PRESETS.rookie.aids,
  pro: AID_PRESETS.pro.aids,
  // Every other aid off, so what is measured is this one.
  'pit only': { ...AID_PRESETS.pro.aids, pit: true },
};

interface Run { stopped: boolean; offMarksM: number; stationaryS: number; laneS: number; out: boolean; penalties: number; damage: number; missed: boolean }

function run(id: string, preset: keyof typeof AIDS, hands: 'throttle' | 'driver', field: boolean): Run {
  const def = CIRCUITS.find((c) => c.id === id)!;
  const engine = new RaceEngine(def, {
    kind: 'race', name: 'Pit aid probe', durationS: 0, laps: 20,
    playerIndex: 0, standingStart: false, pitLaneStart: false, seed: 24601,
  });
  engine.playerAids = AIDS[preset];
  const { track } = engine;
  const pit = def.pitLane;
  const me = engine.cars[0];
  if (!field) for (const car of engine.cars) if (car !== me) car.eliminated = true;
  // From the straightest road in the last kilometre, up to speed; or, driven by
  // hand, from just before the entry and on the correct side of the road.
  let back = 60;
  if (hands === 'throttle') {
    let least = Infinity;
    for (let d = 350; d < 1000; d += 10) {
      let bend = 0;
      for (let a = 0; a < 160; a += 20) bend = Math.max(bend, Math.abs(track.curvature[track.indexAt(pit.entryS - d + a + track.length)]));
      if (bend < least) { least = bend; back = d; }
    }
  }
  const s = (pit.entryS - back + track.length) % track.length;
  const i = track.indexAt(s);
  if (hands === 'throttle') me.placeOnTrack(track, s, track.lineOffset[i], track.targetSpeed[i] * 0.75);
  else me.placeOnTrack(track, s, Math.sign(pit.lateralOffsetM) * track.halfWidthAt(s) * 0.4, 24);
  engine.requestPit(me, true);

  const driver = new ProbeDriver(me, track);
  const c = engine.playerControls;
  const r: Run = { stopped: false, offMarksM: 0, stationaryS: 0, laneS: 0, out: false, penalties: 0, damage: 1, missed: false };
  let wasIn = false;
  let healthAtHandover = 1;
  for (let k = 0; k < 150 / PHYSICS_DT; k++) {
    if (hands === 'driver' && !me.inPitLane) { driver.drive(PHYSICS_DT, c); } else {
      c.throttle = 1; c.brake = 0; c.gearRequest = 0; c.reverse = false;
      // One finger on a key: full lock or nothing, towards the pit side of the road.
      const toEntry = loopDelta(me.s, pit.entryS, track.length);
      const want = Math.sign(pit.lateralOffsetM) * track.halfWidthAt(me.s) * 0.4;
      const off = me.lateral - want;
      c.steer = me.inPitLane || toEntry < 0 ? 0 : off > 2.5 ? 1 : off < -2.5 ? -1 : 0;
    }
    engine.step();
    // What happened before the aid had the car is the driver's.
    const toGo = loopDelta(me.s, pit.entryS, track.length);
    if (!me.inPitLane && !wasIn && toGo > 260 && toGo < track.length / 2) healthAtHandover = me.damage.worst().health;
    if (me.retired) break;
    if (me.inPitLane) { wasIn = true; r.laneS += PHYSICS_DT; }
    if (me.inPitBox) {
      r.stopped = true;
      const v = engine.pitStopOf(me);
      r.offMarksM = v.offMarksM; r.stationaryS = Math.max(r.stationaryS, v.elapsedS);
    }
    if (wasIn && !me.inPitLane) { r.out = true; break; }
  }
  r.missed = !r.stopped;
  r.penalties = me.penalties.length;
  r.damage = me.damage.worst().health / healthAtHandover;
  return r;
}

const only = process.argv[2];
const fmt = (r: Run): string => `stopped=${r.stopped} marks=${r.offMarksM.toFixed(2)}m still=${r.stationaryS.toFixed(1)}s lane=${r.laneS.toFixed(1)}s out=${r.out} pen=${r.penalties} health=${r.damage.toFixed(2)}`;
for (const { id } of CIRCUITS) {
  if (only && !only.split(',').includes(id)) continue;
  for (const [preset, hands, field] of [['rookie', 'throttle', false], ['pit only', 'driver', false], ['rookie', 'throttle', true]] as const) {
    const r = run(id, preset, hands, field);
    console.log(`${id.padEnd(13)}${preset.padEnd(10)}${hands.padEnd(9)}${field ? 'field ' : 'alone '} ${fmt(r)}`);
    const where = `${id}/${preset}/${hands}${field ? '/field' : ''}`;
    if (!r.stopped) failures.push(where + ': called for a stop and never got one');
    if (r.offMarksM > 1) failures.push(`${where}: stopped ${r.offMarksM.toFixed(1)}m off the marks`);
    if (!r.out) failures.push(where + ': never came out of the pit lane');
    if (r.penalties) failures.push(where + ': the aid earned a penalty');
    if (!field && r.damage < 0.98) failures.push(`${where}: the aid damaged the car (${r.damage.toFixed(2)})`);
  }
}
// The other way round: without the aid nobody brakes for the box but the driver.
if (!only) {
  const r = run('silverstone', 'pro', 'driver', false);
  console.log('silverstone  pro, foot down in the lane      ' + fmt(r));
  if (r.stopped) failures.push('pro: the car stopped in the box by itself with every aid off');
}
if (failures.length) { console.log(`\nFAILURES (${failures.length}):\n  - ` + failures.join('\n  - ')); process.exit(1); }
console.log('\nPASS — a held accelerator and one press of PIT is a complete pit stop on every circuit');
