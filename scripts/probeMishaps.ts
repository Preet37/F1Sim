/**
 * MISHAPS PROBE: does what goes wrong with a car have a cause, and does it matter?
 *
 * A tyre is let down and the car has to come in on it and carry on. Stones have to cost
 * grip and then come off. An engine has to stay cool in clear air and cook behind a broken
 * sidepod. Then whole races are run and everything that went wrong is counted: some of it
 * has to happen, and most cars have to get home without any.
 *
 * Run: npm run probe:mishaps [circuit...]
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';

let failed = 0;
const check = (ok: boolean, what: string): void => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const named = process.argv.slice(2).filter((a) => CIRCUITS.some((c) => c.id === a));
const race = (id: string, laps: number, seed: number, quiet = false): RaceEngine => new RaceEngine(CIRCUITS.find((c) => c.id === id)!,
  { kind: 'race', name: 'PROBE', durationS: 0, laps, playerIndex: -1, standingStart: true, pitLaneStart: false, seed, conditions: 'dry', noBreakdowns: quiet });
const run = (e: RaceEngine, s: number, each?: () => void): void => { for (let i = 0; i < s * 120; i++) { e.step(); each?.(); } };

if (named.length === 0) {
  console.log('ONE CAR AT A TIME (Silverstone)');
  const e = race('silverstone', 12, 5, true);
  run(e, 60);
  const [a, b, c] = [e.standings[4], e.standings[9], e.standings[14]];
  b.physics.tyreDirt.fill(0);
  const grip = b.physics.tyreGripNow;
  a.tyreLeak[2] = 0.5;
  b.physics.tyreDirt.fill(1);
  const dirty = b.physics.tyreGripNow;
  c.damage.health.sidepodL = 0.35;
  const stops = a.pitStops;
  let cleanAfter = -1, hottest = 0, off = 0; const from = b.totalDistance;
  const clear: number[] = [];
  run(e, 240, () => {
    if (cleanAfter < 0 && Math.max(...b.physics.tyreDirt) === 0) cleanAfter = b.totalDistance - from;
    hottest = Math.max(hottest, c.engineC);
    if (a.pitStops === stops && a.offTrackNow) off++;
    clear.push(e.standings[0].engineC);
  });
  check(a.pitStops > stops && !a.retired && a.tyreLeak.every((l) => l === 0), `a car with a flat tyre comes in, gets a set and goes on (${a.pitStops - stops} stop, ${(off / 120).toFixed(1)} s off the road getting there)`);
  check(dirty < grip * 0.85 && dirty > grip * 0.7, `stones on all four cost ${((1 - dirty / grip) * 100).toFixed(0)}% of the grip`);
  check(cleanAfter > 800 && cleanAfter < 5000, `and are gone after ${cleanAfter.toFixed(0)} m`);
  check(Math.max(...clear) < 122, `the leader's engine never runs hot (${Math.max(...clear).toFixed(0)} degrees at most)`);
  check(hottest > 124, `behind a broken sidepod it does (${hottest.toFixed(0)} degrees)`);
}

if (process.argv.includes('--one')) process.exit(failed ? 1 : 0);
console.log('WHOLE RACES');
let starters = 0, flats = 0, races = 0, home = 0, hot = 0;
for (const id of named.length ? named : ['silverstone', 'bahrain', 'monaco']) {
  for (const seed of [5, 11]) {
    const e = race(id, 15, seed); const flat = new Set<number>(), cooked = new Set<number>(), dirt = new Set<number>(); let floor = 0;
    for (let i = 0; i < 120 * 60 * 45 && !e.over; i++) {
      e.step();
      if (i % 60 === 0) for (const c of e.cars) {
        if (c.tyreLeak.some((l) => l > 0)) flat.add(c.index);
        if (c.engineC > 122) cooked.add(c.index);
        if (Math.max(...c.physics.tyreDirt) > 0.45) dirt.add(c.index);
      }
    }
    floor = e.cars.reduce((n, c) => n + c.damage.lostBy.wear, 0) / e.cars.length;
    const out = e.cars.filter((c) => c.retired).length;
    races++; starters += e.cars.length; flats += flat.size; hot += cooked.size; home += e.cars.length - out;
    console.log(`        ${id} ${seed}: ${flat.size} punctures, ${cooked.size} hot engines, ${dirt.size} with stones on the tyres, ${(floor * 100).toFixed(1)}% worn off a car, ${out} out`);
  }
}
check(flats > 0 && flats / races <= 3, `${(flats / races).toFixed(1)} punctures a race`);
check(hot / starters < 0.35, `${((hot / starters) * 100).toFixed(0)}% of engines run hot at some point`);
check(home / starters > 0.7, `${((home / starters) * 100).toFixed(0)}% of cars get home`);
console.log(failed ? `\n${failed} FAILED` : '\nAll ok');
process.exit(failed ? 1 : 0);
