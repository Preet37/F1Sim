import { AIVehicleController, type AIDifficultyId } from '../../src/ai/AIVehicleController';
import { PHYSICS_DT } from '../../src/core/SimClock';
import { loopDelta } from '../../src/core/MathUtils';
import { RaceEngine } from '../../src/race/RaceEngine';
import type { CarEntry } from '../../src/race/CarEntry';
import type { Moment, Line } from '../../src/story/types';
import type { StorySave } from '../../src/story/contracts';
import { MomentDirector, momentSession } from '../../src/story/MomentDirector';

/**
 * Plays one story moment with nobody at the wheel.
 *
 * The player's car is driven by the game's own AI, at a level from 0 to 100 on
 * the same scale as the difficulty setting. It is not a person: it never makes
 * a wild move and it never gives up, so its results say how the numbers of a
 * moment stand, not how it feels.
 */
export interface Player {
  name: string;
  level: AIDifficultyId;
  /** Seconds after the first rain that this driver asks for the pits. Never, when it is not set. */
  boxAfterRainS?: number;
}

export interface MomentRun { engine: RaceEngine; director: MomentDirector; crashed: string }

/** Seconds of talk in a line, at the speed the radio speaks. */
const spokenS = (l: Line): number => (l.wait ?? 0) + 0.5 + l.text.length / 16.8;

export function emptySave(over: Partial<StorySave> = {}): StorySave {
  return { version: 1, chapter: 0, stage: 'moment', flags: [], points: 0, gap: 11, places: [], ...over };
}

export function buildMoment(moment: Moment, save: StorySave, difficulty: AIDifficultyId, seed: number): MomentRun & { clock: { say: (dt: number) => void } } {
  let left = 0;
  let over: (() => void) | null = null;
  const opts = {
    difficulty, seed,
    say: (lines: Line[]) => new Promise<void>((resolve) => { left = lines.reduce((n, l) => n + spokenS(l), 0); over = resolve; }),
  };
  const { def, config, field } = momentSession(moment, opts);
  const engine = new RaceEngine(def, config, field);
  const director = new MomentDirector(engine, moment, save, opts);
  const say = (dt: number): void => {
    if (!over) return;
    left -= dt;
    if (left <= 0) { const f = over; over = null; f(); }
  };
  return { engine, director, crashed: '', clock: { say } };
}

export async function runMoment(
  moment: Moment, save: StorySave, difficulty: AIDifficultyId, seed: number, player: Player,
  watch?: (run: MomentRun, step: number) => boolean | void,
): Promise<MomentRun> {
  const run = buildMoment(moment, save, difficulty, seed);
  const { engine, director, clock } = run;
  const car = director.car;
  const ai = new AIVehicleController(car.driver, engine.track, seed * 13 + 5, player.level);
  ai.nodeHint = engine.track.indexAt(car.s);
  const view = { ...car.perception };
  const pit = engine.track.def.pitLane;
  let inLane = false;
  let rainAt = -1;
  const limit = 1500 / PHYSICS_DT;
  for (let step = 0; step < limit; step++) {
    const c = engine.playerControls;
    if (!director.drive(PHYSICS_DT, c)) {
      if (engine.weather.rainRate > 0.12 && rainAt < 0) rainAt = engine.time;
      if (rainAt >= 0 && player.boxAfterRainS !== undefined && car.pitStops < 2
        && !car.pitRequested && !car.inPitLane && engine.time - rainAt > player.boxAfterRainS) engine.requestPit(car, true);
      if (car.inPitLane && !inLane) { inLane = true; ai.onPitStopComplete(); }
      Object.assign(view, car.perception);
      view.pitThisLap = false;
      ai.onConditionsChanged(engine.weather.wetness);
      const a = ai.update(PHYSICS_DT, car.physics, car.s, car.lateral, view);
      c.throttle = a.throttle; c.brake = a.brake; c.steer = a.steer;
      c.ersMode = a.ersMode; c.drsRequested = a.drsRequested; c.gearRequest = a.gearRequest; c.reverse = a.reverse;
      c.pitLimiter = false; c.speedLimitMs = a.speedLimitMs;
      // The computer does not go to the pit side of the road for a stop it did not plan.
      const toEntry = loopDelta(car.s, pit.entryS, engine.track.length);
      if (car.pitRequested && !car.inPitLane && toEntry >= 0 && toEntry < 300) {
        const want = (Math.sign(pit.lateralOffsetM) || -1) * engine.track.halfWidthAt(car.s) * 0.5;
        const nudge = Math.max(-1, Math.min(1, (want - car.lateral) * 0.05));
        c.steer = Math.max(-1, Math.min(1, c.steer - nudge));
        car.physics.slipSteerRad -= nudge * 0.12;
      }
    }
    engine.step();
    director.update(PHYSICS_DT);
    clock.say(PHYSICS_DT);
    // Promises are settled between steps, and only then.
    if (step % 6 === 0) await null;
    if (watch?.(run, step)) break;
    if (director.result && director.quiet) break;
  }
  await null;
  return run;
}

export const gapsOf = (d: MomentDirector): Map<string, number> =>
  new Map(d.engine.cars.filter((c: CarEntry) => c !== d.car).map((c) => [c.driver.code, d.gapTo(c)]));
