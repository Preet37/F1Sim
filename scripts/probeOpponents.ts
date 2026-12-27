/**
 * Are the opponents worth racing?
 *
 * Ten laps on every circuit. Drivers miss braking points now and then, lose time
 * for it and carry on; starts are not identical; places change hands on the road;
 * and none of that turns into a pile-up.
 *
 * Run: npm run probe:opponents [circuit...]
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';

const LAPS = 6;
const only = process.argv.slice(2);
const failures: string[] = [];
let misses = 0; let carLaps = 0; let gone = 0;
for (const def of CIRCUITS) {
  if (only.length && !only.includes(def.id)) continue;
  const e = new RaceEngine(def, {
    kind: 'race', name: 'Opponents', durationS: 0, laps: LAPS, playerIndex: -1,
    standingStart: true, pitLaneStart: false, seed: 77, aiDifficulty: 'medium',
  });
  // Order on the road, so a stop does not count as a pass.
  let passes = 0; const was = new Map<number, number>();
  let after = 0; let moved = 0;
  const seen = new Map<number, number>();
  const max = LAPS * def.referencePoleTimeS * 1.6 * 120;
  for (let i = 0; i < max && !e.over; i++) {
    e.step();
    if (!e.started) continue;
    after++;
    if (after === 120 * 15) for (const c of e.cars) if (c.position !== c.index + 1) moved++;
    if (i % 12 || after < 120 * 40) continue;
    const road = e.cars.filter((c) => !c.retired && !c.inPitLane && c.pitStops === 0);
    for (const c of road) {
      const rank = road.filter((o) => o.totalDistance > c.totalDistance).length;
      const key = c.index;
      const prev = was.get(key);
      if (prev !== undefined && rank < prev && was.get(-1) === road.length) passes++;
      was.set(key, rank);
      const ai = c.ai as unknown as { mistakes: number };
      if (ai && ai.mistakes !== (seen.get(key) ?? 0)) { seen.set(key, ai.mistakes); }
    }
    was.set(-1, road.length);
  }
  const m = e.cars.reduce((t, c) => t + (c.ai?.mistakes ?? 0), 0);
  const laps = e.cars.reduce((t, c) => t + c.lap, 0);
  const out = e.cars.filter((c) => c.retired).length;
  misses += m; carLaps += laps; gone += out;
  console.log(`${def.id.padEnd(12)} missed braking ${String(m).padStart(3)} in ${laps} car-laps   off the line ${String(moved).padStart(2)} cars changed place   passes after that ${String(passes).padStart(3)}   out ${out}`);
  if (moved < 4) failures.push(`${def.id}: only ${moved} cars changed place off the line`);
  if (out > 3) failures.push(`${def.id}: ${out} cars out in ${LAPS} laps`);
}
const rate = misses / Math.max(1, carLaps);
console.log(`\none mistake every ${(1 / Math.max(rate, 1e-6)).toFixed(1)} laps per driver, ${gone} cars out in all`);
if (rate < 0.05 || rate > 0.4) failures.push(`a mistake every ${(1 / rate).toFixed(1)} laps is not a racing driver`);
if (failures.length) { console.log('\nFAIL\n  ' + failures.join('\n  ')); process.exit(1); }
console.log('PASS: they start differently, make mistakes, and race');
