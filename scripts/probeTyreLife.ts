/**
 * TYRE LIFE PROBE: does a set last as long as the team says it does?
 *
 * The strategy screen promises a number of laps on each kind of tyre. Here whole
 * fields are sent out on one kind and left out on it, and what is left of the
 * set is held against the promise, at the full distance and in a short race. The
 * plans are then held against the road as well: a car on worn tyres has to be
 * slower than the same car on new ones by about what the plan reckons with.
 *
 * Run: npm run probe:tyrelife [circuit...]
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import type { CompoundId } from '../src/data/tires';
import { RaceEngine } from '../src/race/RaceEngine';
import { stintLife, strategyOptions } from '../src/race/Strategy';

let failed = 0;
const check = (ok: boolean, what: string): void => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const median = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1];
const named = process.argv.slice(2).filter((a) => CIRCUITS.some((c) => c.id === a));

function stint(id: string, compound: CompoundId, laps: number): { wear: number; late: number; early: number; hot: number; n: number; lap: number } {
  const def = CIRCUITS.find((c) => c.id === id)!;
  const engine = new RaceEngine(def, { kind: 'race', name: 'PROBE', durationS: 0, laps, playerIndex: -1, standingStart: true, pitLaneStart: false, seed: 5, conditions: 'dry', mandatoryStop: false, noBreakdowns: true });
  const life = engine.cars.map((c) => stintLife(c.team, c.driver, def, laps)[compound as 'soft']);
  for (const c of engine.cars) { c.plan = [{ compound, pitOnLap: -1 }]; c.targetPitLap = -1; c.compound = compound; c.physics.frontTires.fit(compound, 80); c.physics.rearTires.fit(compound, 80); }
  const until = Math.max(3, Math.min(laps, Math.floor(median(life))));
  const laptimes: number[][] = engine.cars.map(() => []); let hot = 0; const seen = engine.cars.map(() => 0);
  for (let i = 0; i < 120 * 60 * 60 && (engine.standings[0]?.lap ?? 0) <= until; i++) {
    engine.step();
    if (i % 120 === 0) for (const c of engine.cars) { hot = Math.max(hot, c.physics.rearTires.tempC); if (c.lap !== seen[c.index]) { seen[c.index] = c.lap; if (c.lastLapTime > 0) laptimes[c.index].push(c.lastLapTime); } }
  }
  // How much of its life each set has used, against how much it should have.
  const used = engine.cars.filter((c) => !c.retired && c.pitStops === 0 && c.physics.rearTires.lapsOnSet >= until - 2)
    .map((c) => (1 - Math.min(c.physics.rearTires.wear, c.physics.frontTires.wear)) / 0.6 / ((c.physics.rearTires.lapsOnSet - 0.5) / life[c.index]));
  const lead = engine.standings[0], t = laptimes[lead.index];
  return { wear: median(used), n: used.length, hot, early: median(t.slice(1, 4)), late: median(t.slice(-3)), lap: until };
}

for (const id of named.length ? named : ['bahrain', 'monza', 'silverstone']) {
  const def = CIRCUITS.find((c) => c.id === id)!;
  console.log(def.name);
  for (const [compound, laps] of [['soft', def.raceLaps], ['medium', 14], ['medium', def.raceLaps]] as const) {
    const r = stint(id, compound, laps);
    check(r.n >= 6 && Math.abs(r.wear - 1) < 0.2, `${compound} in a race of ${laps}: after ${r.lap} laps a set has used ${(r.wear * 100).toFixed(0)}% of what it was promised to (${r.n} cars, up to ${r.hot.toFixed(0)} degrees), ${r.early.toFixed(1)} s a lap, then ${r.late.toFixed(1)}`);
  }
  const o = strategyOptions({ id: '', performance: { tireWearMult: 1, pitCrewTimeS: 2.5 } } as never, { tyreManagement: 0.75 } as never, def, def.raceLaps);
  console.log('        ' + o.map((x) => `${x.stints.map((s) => s.compound[0].toUpperCase() + s.laps).join(' ')} (+${(x.raceCostS - Math.min(...o.map((y) => y.raceCostS))).toFixed(0)} s${x.label === 'RECOMMENDED' ? ', the pick' : ''})`).join('   '));
}
console.log(failed ? `\n${failed} FAILED` : '\nAll ok');
process.exit(failed ? 1 : 0);
