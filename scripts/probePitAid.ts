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

const AIDS: Record<'rookie' | 'racer' | 'pro' | 'pit only', DriverAids> = {
  rookie: AID_PRESETS.rookie.aids,
  racer: AID_PRESETS.racer.aids,
  pro: AID_PRESETS.pro.aids,
  // Every other aid off, so what is measured is this one.
  'pit only': { ...AID_PRESETS.pro.aids, pit: true },
};

interface Run { stopped: boolean; offMarksM: number; stationaryS: number; laneS: number; out: boolean; penalties: number; damage: number; missed: boolean; yawDeg: number; grassS: number; strikes: number }

function run(id: string, preset: keyof typeof AIDS, hands: 'throttle' | 'driver' | 'line', field: boolean): Run {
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
  if (hands === 'line') back = 700;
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
  if (hands !== 'driver') me.placeOnTrack(track, s, track.lineOffset[i], track.targetSpeed[i] * 0.75);
  else me.placeOnTrack(track, s, Math.sign(pit.lateralOffsetM) * track.halfWidthAt(s) * 0.4, 24);
  engine.requestPit(me, true);

  const driver = new ProbeDriver(me, track);
  const c = engine.playerControls;
  const r: Run = { stopped: false, offMarksM: 0, stationaryS: 0, laneS: 0, out: false, penalties: 0, damage: 1, missed: false, yawDeg: 0, grassS: 0, strikes: 0 };
  let wasIn = false;
  let healthAtHandover = 1;
  let strikesBefore = me.trackLimitStrikes;
  for (let k = 0; k < 150 / PHYSICS_DT; k++) {
    if (hands === 'driver' && !me.inPitLane && !wasIn) { driver.drive(PHYSICS_DT, c); } else if (hands === 'line' && !me.inPitLane && !wasIn) {
      // Somebody who can drive, on the racing line, and has not thought about
      // which side of the road the pits are on. Lets go of the wheel for the last
      // of it, as a driver does when the car has taken over.
      const v = Math.max(me.physics.speedMs, 8);
      const at = track.indexAt(me.s + v * 0.35);
      let off = me.physics.heading - track.headingAt(me.s + v * 0.12);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      const across = Math.max(-5, Math.min(5, (track.lineOffset[at] - me.lateral) * 0.9));
      const push = v * v * track.curvature[at] + v * 2.6 * (off - Math.atan2(across, v));
      const pace = track.targetSpeed[track.indexAt(me.s + v * 0.5)] * 0.8;
      c.steer = Math.max(-1, Math.min(1, push / 32));
      c.throttle = v < pace ? 0.8 : 0; c.brake = v > pace + 2 ? Math.min(1, (v - pace) * 0.12) : 0;
      c.gearRequest = 0; c.reverse = false;
      if (loopDelta(me.s, pit.entryS, track.length) < 240) c.steer = 0;
    } else {
      c.throttle = 1; c.brake = 0; c.gearRequest = 0; c.reverse = false;
      // One finger on a key: full lock or nothing, towards the pit side of the road.
      const toEntry = loopDelta(me.s, pit.entryS, track.length);
      const want = Math.sign(pit.lateralOffsetM) * track.halfWidthAt(me.s) * 0.4;
      const off = me.lateral - want;
      c.steer = me.inPitLane || toEntry < 0 ? 0 : off > 2.5 ? 1 : off < -2.5 ? -1 : 0;
    }
    const hadStrikes = me.trackLimitStrikes, hadHealth = me.damage.worst().health;
    engine.step();
    if (process.env.WHERE && (me.trackLimitStrikes > hadStrikes || me.damage.worst().health < hadHealth - 0.02)) console.log(`  ${id} ${preset}: s=${me.s.toFixed(0)} entry in ${loopDelta(me.s, pit.entryS, track.length).toFixed(0)} lat=${me.lateral.toFixed(1)} half=${track.halfWidthAt(me.s).toFixed(1)} v=${(me.physics.speedMs * 3.6).toFixed(0)} inLane=${me.inPitLane} blend=${me.blendRemainingM.toFixed(0)} hp=${me.damage.worst().health.toFixed(2)} strikes=${me.trackLimitStrikes}`);
    // What happened before the aid had the car is the driver's.
    const toGo = loopDelta(me.s, pit.entryS, track.length);
    if (!me.inPitLane && !wasIn && toGo > 260 && toGo < track.length / 2) { healthAtHandover = me.damage.worst().health; strikesBefore = me.trackLimitStrikes; }
    if (me.retired) break;
    if (me.inPitLane) { wasIn = true; r.laneS += PHYSICS_DT; }
    if (me.inPitBox) {
      r.stopped = true;
      const v = engine.pitStopOf(me);
      const off = me.physics.heading - track.headingAt(me.s);
      r.yawDeg = Math.max(r.yawDeg, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 180 / Math.PI);
      r.offMarksM = v.offMarksM; r.stationaryS = Math.max(r.stationaryS, v.elapsedS);
    }
    if (wasIn && !me.inPitLane) {
      r.out = true;
      const { surface } = me.physics;
      if (surface === 'grass' || surface === 'gravel' || surface === 'runoff') r.grassS += PHYSICS_DT;
      // To the end of the road back on. From there the car is the driver's again.
      if (me.blendRemainingM <= 100) break;
    }
  }
  r.missed = !r.stopped;
  r.strikes = me.trackLimitStrikes - strikesBefore;
  r.penalties = me.penalties.length;
  r.damage = me.damage.worst().health / healthAtHandover;
  return r;
}

const only = process.argv[2];
const fmt = (r: Run): string => `stopped=${r.stopped} marks=${r.offMarksM.toFixed(2)}m still=${r.stationaryS.toFixed(1)}s lane=${r.laneS.toFixed(1)}s out=${r.out} pen=${r.penalties} health=${r.damage.toFixed(2)} yaw=${r.yawDeg.toFixed(1)} grass=${r.grassS.toFixed(1)}s strikes=${r.strikes}`;
for (const { id } of CIRCUITS) {
  if (only && !only.split(',').includes(id)) continue;
  for (const [preset, hands, field] of [['rookie', 'throttle', false], ['pit only', 'driver', false], ['rookie', 'throttle', true], ['racer', 'line', false]] as const) {
    const r = run(id, preset, hands, field);
    console.log(`${id.padEnd(13)}${preset.padEnd(10)}${hands.padEnd(9)}${field ? 'field ' : 'alone '} ${fmt(r)}`);
    const where = `${id}/${preset}/${hands}${field ? '/field' : ''}`;
    if (!r.stopped) failures.push(where + ': called for a stop and never got one');
    if (r.offMarksM > 1) failures.push(`${where}: stopped ${r.offMarksM.toFixed(1)}m off the marks`);
    if (!r.out) failures.push(where + ': never came out of the pit lane');
    if (r.yawDeg > 2) failures.push(`${where}: parked ${r.yawDeg.toFixed(1)} degrees crooked`);
    if (r.grassS > 0.1) failures.push(`${where}: ${r.grassS.toFixed(1)}s off the road after the pit exit`);
    if (r.strikes) failures.push(where + ': struck for track limits on the way out');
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
