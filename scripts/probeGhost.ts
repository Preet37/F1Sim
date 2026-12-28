/**
 * GHOST PROBE: is the glass car really your best lap?
 *
 * A computer driver does the laps. What the ghost says is held against what the
 * car did at that moment, step by step, before and after it has been put away
 * and taken out again; and the same session is run without anybody writing
 * anything down, to see that the car is in the same place at the end.
 *
 * Run: npm run probe:ghost
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { DRIVERS } from '../src/data/teams';
import { GhostLap, GhostRun, type GhostPose } from '../src/race/GhostLap';
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';
import { lapDeltaS } from '../src/race/WheelData';

let failed = 0;
const check = (ok: boolean, what: string): void => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const config: SessionConfig = { kind: 'practice', name: 'PROBE', durationS: 0, laps: 0, playerIndex: -1, standingStart: false, pitLaneStart: true, seed: 7 };

for (const id of ['monaco', 'spa', 'zandvoort']) {
  const def = CIRCUITS.find((c) => c.id === id)!, race = (kept: boolean) => {
    const engine = new RaceEngine(def, config, DRIVERS.slice(0, 2)), car = engine.cars[0], found: GhostLap[] = [];
    const run = kept ? new GhostRun(engine, car, null, (l) => found.push(l)) : null;
    type Row = [t: number, s: number, lateral: number];
    let lap: Row[] = [], best: Row[] = [], start = car.lapStartTime, gapErr = 0, gaps = 0;
    for (let i = 0; i < 120 * 60 * 9 && car.lap < 5; i++) {
      engine.step();
      run?.after();
      if (car.lapStartTime !== start) { if (run?.best && found.length && Math.abs(run.best.time - car.lastLapTime) < 1e-9) best = lap; lap = []; start = car.lapStartTime; }
      lap.push([engine.time - start, car.s, car.lateral]);
      if (run?.best && car.lap >= 2 && i % 40 === 0) {
        // The display's own number, against the lap that was written down.
        const at = best.length > 1 ? best.reduce((a, b) => (Math.abs(b[1] - car.s) < Math.abs(a[1] - car.s) ? b : a)) : null, shown = lapDeltaS(engine, car);
        if (at && shown !== null && car.s > 30 && car.s < engine.track.length - 30) { gapErr = Math.max(gapErr, Math.abs(shown - (engine.time - car.lapStartTime - at[0]))); gaps++; }
      }
    }
    return { engine, car, found, best, gapErr, gaps };
  };
  console.log(def.name);
  const a = race(true), b = race(false), L = a.engine.track.length, g = a.found.at(-1);
  check(!!g, `${a.car.lap} laps, ${a.found.length} of them a new best`);
  if (!g) continue;
  check(g.time === a.car.bestLapTime, `the ghost's lap is the best lap: ${g.time.toFixed(3)} s`);
  check(Math.abs(g.timeAt(L) - g.time) < 0.01, `over the line at ${g.timeAt(L).toFixed(4)} s`);
  const back = GhostLap.unpack(g.pack());
  check(!!back, `put away in ${(g.pack().length / 1024).toFixed(1)} KB, and taken out again`);
  const p: GhostPose = { s: 0, lateral: 0, slip: 0, steer: 0 };
  let along = 0, across = 0;
  for (const [t, s, lateral] of a.best) { (back ?? g).at(t, p); let d = Math.abs(p.s - s); d = Math.min(d, Math.abs(L - d)); along = Math.max(along, d); across = Math.max(across, Math.abs(p.lateral - lateral)); }
  check(a.best.length > 1000 && along < 0.25, `never more than ${(along * 100).toFixed(1)} cm along the road from where the car was`);
  check(across < 0.25, `never more than ${(across * 100).toFixed(1)} cm to one side of it`);
  check(a.gaps > 50 && a.gapErr < 0.03, `the gap on the display is right to ${(a.gapErr * 1000).toFixed(0)} ms, ${a.gaps} times`);
  check(a.car.physics.position.x === b.car.physics.position.x && a.car.physics.position.y === b.car.physics.position.y && a.engine.time === b.engine.time, 'the same session with nobody writing it down ends in the same place');
}
check(GhostLap.unpack('nonsense') === null && GhostLap.unpack('') === null, 'something that is not a lap is not taken for one');
console.log(failed ? `\n${failed} FAILED` : '\nAll ok');
process.exit(failed ? 1 : 0);
