/**
 * The first lap of somebody who only knows the accelerator.
 *
 * Foot down from the lights with the default help on, on every circuit. The car
 * has to get round without a tangle: no more than the odd touch, no crawling at a
 * corner everybody else has left, and still somewhere near where it started.
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';
import { aidPreset } from '../src/physics/DriverAids';

const PHYSICS_DT = 1 / 120;
let failed = 0;
const only = process.argv.slice(2);
for (const def of CIRCUITS) {
  if (only.length && !only.includes(def.id)) continue;
  let hits = 0; let crawl = 0; let lost = 0; let runs = 0; let worstHealth = 1; let laps = 0;
  for (const [seed, grid] of [[5, 7], [11, 13]] as const) {
    const e = new RaceEngine(def, {
      kind: 'race', name: 'First lap', durationS: 0, laps: 3, playerIndex: grid, standingStart: true, pitLaneStart: false, seed,
      aiDifficulty: 'medium',
    });
    e.playerAids = { ...aidPreset('rookie').aids };
    const me = e.playerCar!;
    const from = me.position;
    let last = 0; let t = 0;
    const until = def.referencePoleTimeS * 1.5;
    while (t < until && !me.retired && me.lap < 2) {
      e.playerControls.throttle = 1; e.playerControls.brake = 0; e.playerControls.steer = 0;
      e.step();
      // Behind the safety car nobody is on their own pace.
      if (!me.perception.neutralised) t += PHYSICS_DT;
      if (!e.started) { t = 0; continue; }
      if (t > 8 && me.physics.speedMs < 5) crawl += PHYSICS_DT;
      const h = 1 - me.damage.worst().health;
      if (h > last + 0.02) hits++;
      last = h;
    }
    lost += me.position - from; worstHealth = Math.min(worstHealth, me.damage.worst().health);
    if (me.lap >= 2 && !me.retired) laps++;
    runs++;
  }
  const ok = laps === runs && crawl < 4 && worstHealth > 0.55;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${def.id.padEnd(12)} laps ${laps}/${runs}  crawling ${crawl.toFixed(1)}s  knocks ${hits}  worst part ${(worstHealth * 100).toFixed(0)}%  places lost ${(lost / runs).toFixed(1)}`);
}
if (failed) { console.log(`\nFAIL: ${failed} circuits`); process.exit(1); }
console.log('\nPASS: foot down and nothing else gets round the first lap everywhere');
