/**
 * The three race procedures: the formation lap, a jumped start, and a race that is stopped.
 *
 *   CIRCUIT=spa npm run probe:racerules
 */
import { getCircuit } from '../src/data/tracks/circuits';
import { AID_PRESETS } from '../src/physics/DriverAids';
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';

const CIRCUITS = process.env.CIRCUIT?.split(',') ?? ['silverstone'];
let bad = 0;
const check = (ok: boolean, what: string): void => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const race = (id: string, more: Partial<SessionConfig> = {}): RaceEngine => new RaceEngine(getCircuit(id), {
  kind: 'race', name: 'Probe', durationS: 0, laps: 10, playerIndex: -1, standingStart: true, pitLaneStart: false, seed: 11, ...more,
});
const until = (e: RaceEngine, done: () => boolean, s: number): boolean => { const end = e.time + s; while (e.time < end && !done()) e.step(); return done(); };
const said = (e: RaceEngine, re: RegExp): boolean => e.raceControl.messages.some((m) => re.test(m.text));

for (const id of CIRCUITS) {
  console.log(id);
  // The lap to the grid: everybody goes round slowly and starts from their own slot as if nothing had been used.
  const f = race(id, { formationLap: true });
  const slots = f.cars.map((c) => c.s), fuel = f.cars.map((c) => c.physics.fuelL), cold = f.cars.map((c) => c.physics.rearTires.tempC);
  let top = 0;
  const home = until(f, () => { top = Math.max(top, f.cars[0].physics.speedMs); return !f.formation; }, 420);
  check(home, `the formation lap ends, after ${f.time.toFixed(0)} s, top speed ${(top * 3.6).toFixed(0)} km/h`);
  check(f.cars.every((c, i) => Math.abs(c.s - slots[i]) < 0.1 && c.lap === 0), 'everybody is back in their own slot, on lap 0');
  check(f.cars.every((c, i) => c.physics.fuelL === fuel[i] && !c.retired && c.damage.worst().health > 0.999), 'no fuel used, no damage, nobody out');
  console.log(`        rear tyres ${cold[0].toFixed(0)} to ${f.cars[0].physics.rearTires.tempC.toFixed(0)} degrees`);
  check(!f.started && until(f, () => f.started, 10), 'the lights go through their sequence after it');
  check(until(f, () => f.cars[0].lap === 2, 200) && f.cars.every((c) => c.penalties.length === 0), 'and the race is a race');

  // The start, with a foot that does not wait.
  for (const [aid, foot, brake, wants] of [[false, 1, 0, 1], [true, 1, 0, 0], [false, 0, 0, 0], [false, 1, 1, 0]] as const) {
    const e = race(id, { jumpStarts: true, playerIndex: 5 });
    e.playerAids = { ...AID_PRESETS.racer.aids, start: aid };
    e.playerControls.throttle = foot; e.playerControls.brake = brake;
    let moved = 0;
    until(e, () => { if (!e.started) moved = Math.max(moved, e.playerCar!.physics.speedMs); return e.started; }, 12);
    const got = e.playerCar!.penalties.filter((p) => /JUMP/.test(p.reason)).length;
    check(got === wants && (wants ? moved > 0 : moved === 0),
      `foot ${foot ? 'down' : 'up'}${brake ? ' on both pedals' : ''}, start ${aid ? 'held' : 'by hand'}: ${got} penalties`);
  }
  let early = 0; const starts = 60;
  for (let seed = 1; seed <= starts; seed++) { const e = race(id, { jumpStarts: true, seed }); until(e, () => e.started, 12); early += e.cars.filter((c) => c.jumped).length; }
  check(early < starts * 20 * 0.01, `computer drivers jumped ${early} of ${starts * 20} starts`);

  // The road blocked on lap 3.
  const e = race(id, { playerIndex: 7 });
  until(e, () => e.standings[0].lap === 3 && e.standings[0].s > e.track.length * 0.4, 500);
  const out = e.standings.filter((c) => !c.isPlayer).slice(10, 13);
  for (const c of out) { c.placeOnTrack(e.track, c.s, 0, 0); c.retire('Accident', e.time, 0.5); c.physics.stop(); }
  check(until(e, () => e.raceControl.sessionFlag === 'red', 5) && said(e, /RED FLAG/), 'three wrecks on the road stop the race');
  const order = e.standings.filter((c) => !c.retired).map((c) => c.driver.code);
  check(until(e, () => !e.started, 60), 'and the field is lined up again');
  const now = e.standings.filter((c) => !c.retired).map((c) => c.driver.code);
  check(now.join() === order.filter((c) => now.includes(c)).join(), 'in the order it was stopped in');
  check(e.cars.every((c) => c.retired || (c.physics.speedMs === 0 && c.physics.rearTires.wear === 1 && !c.inPitLane)), 'standing, on new tyres');
  check(e.raceControl.sessionFlag === 'green' && e.raceControl.neutralisation === 'none' && out.every((c) => c.cleared), 'flags in, wrecks gone');
  const laps = e.standings.filter((c) => !c.retired && !c.isPlayer).map((c) => c.lap);
  check(until(e, () => e.started, 12) && until(e, () => e.standings[0].lap === 5, 260), `it goes on: laps ${[...new Set(laps)].join(', ')} on the grid, leader now on ${e.standings[0].lap}`);
  check(until(e, () => e.over, 2400), `and finishes: ${e.cars.filter((c) => c.finished).length} home, ${e.raceControl.stoppages} stoppage, leader on lap ${e.standings[0].lap}`);
}
console.log(bad ? `\nFAIL: ${bad}` : '\nFormation lap, jump starts and red flags all work.');
process.exit(bad ? 1 : 0);
