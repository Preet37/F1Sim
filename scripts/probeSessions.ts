/**
 * Does a practice or a qualifying session look like one?
 *
 * Everybody in the garage at the start, out for a slow lap, a fast one or a few,
 * back in slowly, into the garage, and out again: so there is always somebody in
 * the pits, somebody to pass and somebody who comes past.
 *
 * Twice over: once with the player's car standing where the session put it and
 * never moving, and once with it driven round at the pace of the others.
 *
 * Run: npm run probe:sessions [-- circuit]
 */
import { PHYSICS_DT } from '../src/core/SimClock';
import { loopDelta, wrapAngle } from '../src/core/MathUtils';
import { AIVehicleController, type AIPerception } from '../src/ai/AIVehicleController';
import { getCircuit } from '../src/data/tracks/circuits';
import type { CarEntry } from '../src/race/CarEntry';
import { RaceEngine } from '../src/race/RaceEngine';
import { DEFAULT_WEEKEND_OPTIONS, practiceSegmentsFor, qualifyingSegmentsFor, type SessionLengthId } from '../src/race/WeekendFormat';

const failures: string[] = [];
const say = (ok: boolean, what: string): void => {
  console.log(`    ${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failures.push(what);
};

interface Case { id: string; kind: 'practice' | 'qualifying'; length: SessionLengthId; player: number; drive: boolean; seed: number }

const CASES: Case[] = [
  { id: 'monaco', kind: 'qualifying', length: 'brief', player: 0, drive: false, seed: 5 },
  { id: 'monaco', kind: 'qualifying', length: 'full', player: 10, drive: true, seed: 6 },
  { id: 'monaco', kind: 'practice', length: 'brief', player: 7, drive: false, seed: 7 },
  { id: 'spa', kind: 'qualifying', length: 'brief', player: 19, drive: true, seed: 8 },
  { id: 'spa', kind: 'practice', length: 'full', player: 4, drive: true, seed: 9 },
  { id: 'spa', kind: 'practice', length: 'brief', player: 0, drive: false, seed: 13 },
  { id: 'bahrain', kind: 'qualifying', length: 'full', player: 12, drive: false, seed: 11 },
  { id: 'bahrain', kind: 'practice', length: 'full', player: 0, drive: true, seed: 12 },
];

function durationOf(c: Case): number {
  const def = getCircuit(c.id);
  const opts = { ...DEFAULT_WEEKEND_OPTIONS, sessionLength: c.length, practiceCount: 3 };
  return c.kind === 'practice' ? practiceSegmentsFor(opts).at(-1)!.durationS
    : qualifyingSegmentsFor(opts, def.referencePoleTimeS)[0].durationS;
}

/** The game's own driver at the wheel of the player's car, by the player's own controls. */
class Hands {
  private readonly ai: AIVehicleController;
  private readonly view: AIPerception;
  constructor(private readonly engine: RaceEngine, private readonly car: CarEntry) {
    this.ai = new AIVehicleController(car.driver, engine.track, 991, 'hard');
    this.view = { ...car.perception };
    this.ai.onPitStopComplete();
  }
  drive(): void {
    const { car, engine } = this, out = engine.playerControls;
    Object.assign(this.view, car.perception, { pitThisLap: false });
    const c = this.ai.update(PHYSICS_DT, car.physics, car.s, car.lateral, this.view);
    out.throttle = c.throttle; out.brake = c.brake; out.steer = c.steer;
    out.reverse = c.reverse; out.gearRequest = c.gearRequest;
    out.ersMode = c.ersMode; out.drsRequested = c.drsRequested;
  }
}

const HALF_LENGTH_M = 2.7, HALF_WIDTH_M = 0.95;

/** Metres two bodies are into each other, or below nought for how far apart they are. */
function overlapM(a: CarEntry, b: CarEntry): number {
  const ha = a.physics.heading, hb = b.physics.heading;
  const dx = b.physics.position.x - a.physics.position.x, dz = b.physics.position.y - a.physics.position.y;
  let least = Infinity;
  for (const h of [ha, ha + Math.PI / 2, hb, hb + Math.PI / 2]) {
    const ux = Math.sin(h), uz = Math.cos(h);
    const reach = (k: number): number => HALF_LENGTH_M * Math.abs(Math.cos(k - h)) + HALF_WIDTH_M * Math.abs(Math.sin(k - h));
    least = Math.min(least, reach(ha) + reach(hb) - Math.abs(dx * ux + dz * uz));
  }
  return least;
}

function run(c: Case): void {
  const durationS = durationOf(c);
  const engine = new RaceEngine(getCircuit(c.id), {
    kind: c.kind, name: 'Probe', durationS, laps: 0, playerIndex: c.player, standingStart: false,
    pitLaneStart: true, seed: c.seed, qualifyingPhase: c.kind === 'qualifying' ? 1 : undefined, advancing: 15,
  });
  console.log(`\n  ${c.id} ${c.kind}, ${durationS} s, the player ${c.drive ? 'driving' : 'standing at their box'}`);
  const { track, pitGeom } = engine, L = track.length, me = engine.playerCar!;
  const others = engine.cars.filter((o) => o !== me && !o.sittingOut);
  const inside = (o: CarEntry): boolean => o.inPitLane && Math.abs(o.lateral) > pitGeom.garageFace;
  const hands = c.drive ? new Hands(engine, me) : null;

  const was = engine.cars.map((o) => ({ x: o.physics.position.x, z: o.physics.position.y, h: o.physics.heading, v: 0, retired: false }));
  const share: number[] = [];
  const trips = engine.cars.map(() => 0), home = engine.cars.map(() => true);
  let worstJump = 0, jumped = '', worstTurn = 0, turned = '', worstHit = 0, hit = '', atStart = 0;
  let passed = 0, passedBy = 0, held = 0, longest = 0, meetings = 0;
  const side = engine.cars.map(() => 0);
  let slowMix = 0, fastMix = 0, samples = 0;
  for (let n = 0; !engine.over && n < 120 * 3000; n++) {
    hands?.drive();
    engine.step();
    for (const o of engine.cars) {
      const w = was[o.index], p = o.physics;
      const moved = Math.hypot(p.position.x - w.x, p.position.y - w.z), v = Math.max(p.speedMs, w.v);
      const jump = moved - v * PHYSICS_DT, turn = Math.abs(wrapAngle(p.heading - w.h));
      // A car in the wall is thrown about and lifted away: that is not what this is about.
      if (!o.retired && !w.retired && o.inPitLane) {
        if (jump > worstJump) { worstJump = jump; jumped = `${o.driver.code} at ${engine.time.toFixed(1)}`; }
        if (turn > worstTurn) { worstTurn = turn; turned = `${o.driver.code} at ${engine.time.toFixed(1)}`; }
      } else if (!o.retired && !w.retired && jump > 0.5) { worstJump = Math.max(worstJump, jump); jumped = `${o.driver.code} at ${engine.time.toFixed(1)}`; }
      w.x = p.position.x; w.z = p.position.y; w.h = p.heading; w.v = p.speedMs; w.retired = o.retired;
    }
    if (n === 60) atStart = others.filter(inside).length;
    if (n % 12) continue;
    let home1 = 0;
    for (const o of others) {
      const is = inside(o);
      if (is) home1++;
      if (is && !home[o.index]) trips[o.index]++;
      home[o.index] = is;
    }
    if (n % 1200 === 0) share.push(home1);
    if (engine.time > durationS * 0.35 && engine.time < durationS) {
      samples++;
      if (others.some((o) => o.run?.phase === 'push')) fastMix++;
      if (others.some((o) => !o.inPitLane && (o.run?.phase === 'out' || o.run?.phase === 'cool' || o.run?.phase === 'in'))) slowMix++;
    }
    const lane = engine.cars.filter((o) => o.inPitLane && !o.retired);
    for (let i = 0; i < lane.length; i++) for (let j = i + 1; j < lane.length; j++) {
      if (Math.abs(loopDelta(lane[i].s, lane[j].s, L)) > 12) continue;
      const m = overlapM(lane[i], lane[j]);
      if (m > worstHit) { worstHit = m; hit = `${lane[i].driver.code} and ${lane[j].driver.code} at ${engine.time.toFixed(1)}`; }
    }
    // Who the player meets on a flying lap.
    if (!hands || me.inPitLane) continue;
    let stuck = false;
    for (const o of others) {
      if (o.inPitLane || o.retired) { side[o.index] = 0; continue; }
      const gap = loopDelta(me.s, o.s, L);
      const now = Math.abs(gap) > 60 ? 0 : gap > 3 ? 1 : gap < -3 ? -1 : side[o.index];
      if (side[o.index] === 1 && now === -1) passed++;
      if (side[o.index] === -1 && now === 1) passedBy++;
      if (side[o.index] === 0 && now !== 0) meetings++;
      side[o.index] = now;
      if (!me.onOutLap && gap > 0 && gap < 25 && o.run && engine.runs!.slow(o)) stuck = true;
    }
    held = stuck ? held + 0.1 : 0;
    longest = Math.max(longest, held);
  }

  const well = others.filter((o) => !o.retired);
  const untimed = well.filter((o) => !(o.bestLapTime > 0));
  if (engine.weather.hasRained) console.log('    it rained');
  const runs = others.map((o) => o.run!.runs);
  const best = others.filter((o) => o.bestLapTime > 0).map((o) => o.bestLapTime).sort((a, b) => a - b);
  console.log(`    garages every 10 s: ${share.join(' ')}`);
  console.log(`    runs per car: ${runs.join('')}, home again: ${others.map((o) => trips[o.index]).join('')}, stopped for good: ${others.length - well.length}`);
  if (best.length) console.log(`    best ${best[0]?.toFixed(2)}, then +${(best[1] - best[0]).toFixed(2)}, tenth +${(best[9] - best[0]).toFixed(2)}, last +${(best.at(-1)! - best[0]).toFixed(2)}`);
  say(atStart >= others.length - 2, `${atStart} of the other ${others.length} are in their garages at the start`);
  say(untimed.length === 0 || engine.weather.hasRained, `every car that is still running has a time${untimed.length ? ': not ' + untimed.map((o) => o.driver.code).join(' ') : ''}`);
  say(others.length - well.length <= 2, `${others.length - well.length} stopped on the way`);
  say(runs.every((r) => r >= 1), 'every car went out');
  // Out, once round fast and back in is three and a half laps, and they leave one after another.
  const laps = durationS / track.def.referencePoleTimeS;
  const back = laps > 6.5 ? 0.5 : laps > 4.2 ? 0.1 : 0;
  say(others.filter((o) => trips[o.index] > 0).length >= others.length * back, `${others.filter((o) => trips[o.index] > 0).length} came back to their garage`);
  say(laps < 3 || (fastMix > samples * 0.7 && slowMix > samples * 0.7), `after the start somebody is on a fast lap ${Math.round(100 * fastMix / samples)}% and on a slow one ${Math.round(100 * slowMix / samples)}% of the time`);
  say(worstJump < 0.03, `no car jumps: ${(worstJump * 100).toFixed(1)} cm beyond its speed (${jumped})`);
  say(worstTurn < 0.04, `or turns on the spot: ${(worstTurn * 57.3).toFixed(2)} degrees in a step (${turned})`);
  say(worstHit < 0.05, `no two bodies in one place in the pits: ${(worstHit * 100).toFixed(0)} cm${hit ? ` (${hit})` : ''}`);
  if (!hands) return;
  console.log(`    the player: best ${me.bestLapTime.toFixed(2)}, ${me.lapHistory.length} timed laps, P${me.position}`);
  say(meetings >= 4, `the player met others ${meetings} times: passed ${passed}, passed by ${passedBy}`);
  say(passed >= 1 && passedBy >= 0, 'and got past somebody');
  // Monaco has two kilometres in one piece where nobody gets by anybody.
  say(longest < (c.id === 'monaco' ? 20 : 12), `behind a slow car for ${longest.toFixed(1)} s at the longest on a fast lap`);
}

const only = process.argv.slice(2);
CASES.filter((c, i) => !only.length || only.includes(c.id) || only.includes(String(i))).forEach(run);
console.log(failures.length ? `\n${failures.length} FAILED` : '\nEvery session had cars in the pits, on slow laps and on fast ones.');
process.exit(failures.length ? 1 : 0);
