import { AI_LEVELS_FOR_TIMES, type LapTable } from '../../src/story/lapTimes';
import { PHYSICS_DT } from '../../src/core/SimClock';
import { wrapDistance } from '../../src/core/MathUtils';
import { getCompound } from '../../src/data/tires';
import { RaceEngine } from '../../src/race/RaceEngine';
import { momentSession } from '../../src/story/MomentDirector';
import { CHAPTERS } from '../../src/story/index';

/**
 * The best flying lap of every rival, driven by the game's own computer.
 *
 * All of them are on the road at once, a few seconds apart, on new soft tyres
 * with the fuel the player has. That is where the times to beat in the
 * qualifying chapter come from: `probe:storymoments -- laps` prints them for
 * `src/story/lapTimes.ts`, and the probe checks that they are still true.
 */
export function flyingLaps(level: number, laps = 2): Record<string, number> {
  const moment = CHAPTERS.map((c) => c.moment).find((m) => m.start === 'lap');
  if (!moment) throw new Error('no qualifying moment');
  const { def, config, field } = momentSession(moment, { difficulty: level, seed: 0, say: async () => undefined });
  const engine = new RaceEngine(def, { ...config, playerIndex: -1 }, field);
  const { track } = engine;
  const soft = getCompound('soft');
  engine.cars.forEach((c, k) => {
    const s = wrapDistance((k + 0.5) * (track.length / engine.cars.length), track.length);
    const i = track.indexAt(s);
    c.placeOnTrack(track, s, track.lineOffset[i], track.targetSpeed[i] * 0.8);
    c.releaseTimer = 0;
    c.inPitLane = false;
    c.leftThePits = true;
    c.pulledAwayFromBox = true;
    c.servicedThisVisit = false;
    c.onOutLap = true;
    c.pulledAway = true;
    c.ai?.onRejoinTrack();
    for (const t of [c.physics.frontTires, c.physics.rearTires]) t.fit('soft', soft.optimalTempMinC + 4);
    c.compound = 'soft';
  });
  const out: Record<string, number> = {};
  const steps = Math.ceil((track.referenceLapTime * 1.25 * (laps + 1)) / PHYSICS_DT);
  for (let n = 0; n < steps; n++) {
    engine.step();
    if (n % 120 !== 0) continue;
    for (const c of engine.cars) {
      c.physics.fuelL = 6;
      // The player's lap starts with a full battery, and theirs did too.
      if (c.onOutLap) c.physics.batteryJ = c.physics.spec.batteryCapacityJ;
      if (c.bestLapTime > 0) out[c.driver.code] = Math.min(out[c.driver.code] ?? Infinity, c.bestLapTime);
    }
  }
  return out;
}

/** At each of the levels the table is kept for. */
export function lapTable(): LapTable {
  const table: LapTable = {};
  AI_LEVELS_FOR_TIMES.forEach((level, k) => {
    for (const [code, t] of Object.entries(flyingLaps(level))) (table[code] ??= [0, 0, 0, 0, 0])[k] = Math.round(100 * t) / 100;
  });
  return table;
}
