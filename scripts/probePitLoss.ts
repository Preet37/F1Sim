/**
 * What a stop costs, driven, against the figure the pit wall plans with.
 *
 * The same car is driven through the same stretch of road twice: once past the
 * pits and once through them with a stop. The difference is the loss. The number
 * in the track data is what the strategy screen shows and what the AI plans its
 * race on, so it has to be this one.
 *
 * Run: npm run probe:pitloss
 */
import { PHYSICS_DT } from '../src/core/SimClock';
import { loopDelta } from '../src/core/MathUtils';
import { CIRCUITS } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';

const TOLERANCE_S = 1.5;
const failures: string[] = [];

function through(id: string, stop: boolean): { t: number; still: number } {
  const def = CIRCUITS.find((c) => c.id === id)!;
  const e = new RaceEngine(def, {
    kind: 'race', name: 'Pit loss', durationS: 0, laps: 40,
    playerIndex: -1, standingStart: false, pitLaneStart: false, seed: 77,
  });
  const { track } = e;
  const L = track.length;
  const me = e.cars[0];
  for (const c of e.cars) if (c !== me) c.eliminated = true;
  const run = id === 'spa' ? 1500 : 700; // from somewhere straight
  const s0 = (def.pitLane.entryS - run + L) % L;
  const i = track.indexAt(s0);
  me.placeOnTrack(track, s0, track.lineOffset[i], track.targetSpeed[i] * 0.9);
  me.lap = 3;
  me.targetPitLap = stop ? 3 : -1;
  const goal = run + loopDelta(def.pitLane.entryS, def.pitLane.exitS, L) + 900;
  let t = 0, still = 0, gone = 0, last = me.s;
  while (t < 160) {
    e.step(); t += PHYSICS_DT;
    if (me.inPitBox) still += PHYSICS_DT;
    let d = me.s - last; if (d < -L / 2) d += L; if (d > L / 2) d -= L;
    gone += d; last = me.s;
    if (gone >= goal) break;
  }
  if (stop && me.pitStops === 0) failures.push(`${id}: the car never stopped`);
  if (gone < goal) failures.push(`${id}: never got to the end of it`);
  return { t, still };
}

const only = process.argv[2]?.split(',');
for (const def of CIRCUITS) {
  if (only && !only.includes(def.id)) continue;
  const past = through(def.id, false), into = through(def.id, true);
  const transit = into.t - past.t - into.still;
  const said = def.pitLane.transitLossS;
  console.log(`${def.id.padEnd(13)} lane costs ${transit.toFixed(1)}s, planned with ${said.toFixed(1)}s, whole stop ${(into.t - past.t).toFixed(1)}s`);
  if (Math.abs(transit - said) > TOLERANCE_S) failures.push(`${def.id}: the lane costs ${transit.toFixed(1)}s and the pit wall thinks ${said.toFixed(1)}s`);
}
if (failures.length) { console.log('\nFAIL\n - ' + failures.join('\n - ')); process.exit(1); }
console.log('\nEvery pit wall knows what its own stop costs.');
