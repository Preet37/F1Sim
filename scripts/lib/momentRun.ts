import { AIVehicleController, type AIDifficultyId } from '../../src/ai/AIVehicleController';
import { PHYSICS_DT } from '../../src/core/SimClock';
import { loopDelta } from '../../src/core/MathUtils';
import { RaceEngine } from '../../src/race/RaceEngine';
import type { ErsMode } from '../../src/physics/VehiclePhysics';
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
  level: number;
  /** Seconds after the first rain that this driver asks for the pits. Never, when it is not set. */
  boxAfterRainS?: number;
}

/**
 * How a person gets past. The computer queues: it lifts for the car in front,
 * and lets a car it is two seconds a lap quicker than hold it up for a race.
 * Somebody with a pad in their hands drives their own lap, pulls out when they
 * are close, and brakes late next to the other one. This is that, and no more:
 * it still does not drive into the back of anybody.
 */
class Pass {
  private target = -1;
  private side = 1;

  /** Where across the road to be, or null for the driver's own line. */
  lane(car: CarEntry, engine: RaceEngine): number | null {
    const { ahead, localYellow, neutralised } = car.perception;
    if (!ahead || ahead.limping || localYellow || neutralised || car.inPitLane || ahead.gapM > 32) { this.target = -1; return null; }
    const { track } = engine;
    const half = track.halfWidthAt(car.s) - 1.4;
    // In the middle of a corner there is one line.
    if (Math.abs(track.lineCurvature[track.indexAt(car.s)]) > 0.006) return null;
    if (this.target !== ahead.index) {
      this.target = ahead.index;
      // The inside of the next corner, unless they are on it already.
      let bend = 0;
      for (let d = 0; d < 400 && bend === 0; d += 20) {
        const k = track.lineCurvature[track.indexAt(car.s + d)];
        if (Math.abs(k) > 0.006) bend = Math.sign(k);
      }
      this.side = bend || 1;
      if (this.side * ahead.lateral > half - 2.4) this.side = -this.side;
    }
    // Already clear of them on one side: across the road behind them is where accidents are.
    const apart = car.lateral - ahead.lateral;
    if (Math.abs(apart) > 2.6) { this.side = Math.sign(apart); return null; }
    return Math.max(-half, Math.min(half, ahead.lateral + this.side * 2.9));
  }
}

/**
 * The computer empties the battery out of every corner and has none left for a
 * straight. A person who is behind somebody saves it, and presses the button
 * when there is a run at them.
 */
function battery(car: CarEntry, engine: RaceEngine, usual: ErsMode): ErsMode {
  const { ahead } = car.perception;
  const { ersChargePercent: charge, speedMs } = car.physics;
  const { track } = engine;
  const flat = speedMs > 40 && Math.abs(track.lineCurvature[track.indexAt(car.s)]) < 0.002
    && track.targetSpeed[track.indexAt(car.s + speedMs * 1.5)] > speedMs;
  if (!ahead || ahead.gapS > 2.2) return usual;
  if (flat && ahead.gapS < 1.25 && charge > 0.1) return 'overtake';
  return charge < 0.75 ? 'harvest' : 'balanced';
}

/** No two people are equally good, and nobody is the same twice. The runs go round these. */
const SPREAD = [0, -8, 8, -4, 4, -12, 12];
/** ...nor equally quick to make up their mind in the rain. */
const HESITATION = [0, 10, -8, 5, -4, 16, -10];
export const boxDelayFor = (p: Player, run: number): number | undefined =>
  (p.boxAfterRainS === undefined ? undefined : Math.max(2, p.boxAfterRainS + HESITATION[run % HESITATION.length]));
export const levelFor = (p: Player, run: number): number => Math.min(100, Math.max(0, p.level + SPREAD[run % SPREAD.length]));

export interface MomentRun {
  engine: RaceEngine; director: MomentDirector; crashed: string;
  /** What the pit wall sent besides the story: the kinds of note, and 'question' when it asked something. */
  wall: Set<string>;
}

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
  return { engine, director, crashed: '', wall: new Set(), clock: { say } };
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
  const pass = new Pass();
  const steerTo = (want: number, c: { steer: number }): void => {
    const nudge = Math.max(-1, Math.min(1, (want - car.lateral) * 0.05));
    c.steer = Math.max(-1, Math.min(1, c.steer - nudge));
    car.physics.slipSteerRad -= nudge * 0.12;
  };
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
      const lane = pass.lane(car, engine);
      if (view.ahead && !view.ahead.limping && !view.localYellow && !view.neutralised) view.ahead = null;
      ai.onConditionsChanged(engine.weather.wetness);
      const a = ai.update(PHYSICS_DT, car.physics, car.s, car.lateral, view);
      c.throttle = a.throttle; c.brake = a.brake; c.steer = a.steer;
      c.ersMode = battery(car, engine, a.ersMode); c.drsRequested = a.drsRequested; c.gearRequest = a.gearRequest; c.reverse = a.reverse;
      c.pitLimiter = false; c.speedLimitMs = a.speedLimitMs;
      // The computer does not go to the pit side of the road for a stop it did not plan.
      const toEntry = loopDelta(car.s, pit.entryS, engine.track.length);
      if (car.pitRequested && !car.inPitLane && toEntry >= 0 && toEntry < 300) {
        steerTo((Math.sign(pit.lateralOffsetM) || -1) * engine.track.halfWidthAt(car.s) * 0.5, c);
      } else if (lane !== null) {
        steerTo(lane, c);
        // Not past yet, and still behind the gearbox: nobody drives into it.
        const { ahead } = car.perception;
        const closing = ahead ? car.physics.speedMs - ahead.speedMs : 0;
        if (ahead && Math.abs(ahead.lateral - car.lateral) < 2.1 && ahead.gapM - 5.5 < closing * 0.7) { c.throttle = 0; c.brake = Math.max(c.brake, 0.35); }
      }
    }
    // Stuck, a person calls the marshals. Nobody comes by themselves.
    if (car.stuckTimer > 6) engine.rescuePlayer();
    engine.step();
    director.update(PHYSICS_DT);
    clock.say(PHYSICS_DT);
    // Promises are settled between steps, and only then.
    if (step % 6 === 0) await null;
    if (step % 60 === 0) for (const { team } of engine.raceControl.messages) {
      if (team) run.wall.add(team.kind);
      if (team?.kind === 'call' && team.question) run.wall.add('question');
    }
    if (watch?.(run, step)) break;
    if (director.result && director.quiet) break;
  }
  await null;
  return run;
}

export const gapsOf = (d: MomentDirector): Map<string, number> =>
  new Map(d.engine.cars.filter((c: CarEntry) => c !== d.car).map((c) => [c.driver.code, d.gapTo(c)]));
