/**
 * Does anybody go past anybody under a VSC or a safety car, and is the player
 * held to the pace everybody else is held to?
 *
 * "I was just in Sprint in Monaco, and someone else crashed as a VSC. I was
 *  going very slow. Like I was P12, and 3 cars passed me through the VSC."
 *
 * A round of a slow circuit at VSC pace takes cars down to a walking pace in
 * the corners, which is where an AI car used to take the one in front for a
 * wreck and drive round it. The player here keeps the throttle flat wherever
 * the corner allows, has not seen the boards, and is driven by the game's own
 * AI on the racing line or `wide` metres off it.
 *
 * Run: npm run probe:vscpass
 */
import { RaceEngine, type SessionConfig } from '../src/race/RaceEngine';
import { AIVehicleController } from '../src/ai/AIVehicleController';
import { getCircuit } from '../src/data/tracks/circuits';
import { PHYSICS_DT } from '../src/core/SimClock';

const VERBOSE = !!process.env.VERBOSE;
const HOLD_S = 120;
let bad = 0;

type Regime = 'vsc' | 'safety-car';

function run(circuit: string, seed: number, slow: number, regime: Regime): void {
  const config: SessionConfig = {
    kind: 'race', name: 'Sprint', durationS: 0, laps: 12,
    playerIndex: 11, standingStart: true, pitLaneStart: false, seed,
  };
  const e = new RaceEngine(getCircuit(circuit), config);
  e.raceControl.mostSevere = regime;
  const rc = e.raceControl, me = e.cars[config.playerIndex], len = e.track.length;
  const ai = new AIVehicleController(me.driver, e.track, 991, 'hard');
  const view = { ...me.perception };
  const before = new Map<string, number>();
  let since = -1, staged = -1, onMe = 0, among = 0, pit = 0, mine = 0, t = 0, myV = 0, theirV = 0, n = 0;
  /** When each car last stood still, near enough: that one has spun, and may be driven round. */
  const stood = new Map<unknown, number>();
  let spins = 0, back = 0;
  const notes: string[] = [];
  /** Speed by hundred metres of road, of cars with nobody close in front: the player's and the field's. */
  const road = new Map<number, { you: [number, number]; field: [number, number] }>();
  for (let k = 0; k < 400 / PHYSICS_DT && !e.over; k++) {
    Object.assign(view, me.perception, { neutralised: false, neutralisedTargetMs: 0, neutralisedScale: 0, queueGapM: 0, queueAheadM: -1, safetyCarAheadM: -1, pitThisLap: false });
    const c = ai.update(PHYSICS_DT, me.physics, me.s, me.lateral, view), o = e.playerControls;
    o.throttle = c.throttle * slow; o.brake = c.brake; o.steer = c.steer; o.ersMode = c.ersMode;
    e.step();
    if (staged < 0 && e.time > 45 && rc.neutralisation === 'none') {
      const v = e.standings.filter((x) => !x.retired && !x.isPlayer && !x.inPitLane).pop()!;
      let at = 0;
      for (let i = 0; i < e.track.count; i++) {
        const quicker = e.track.targetSpeed[i] > e.track.targetSpeed[at];
        if (i !== at && quicker === (regime === 'safety-car')) at = i;
      }
      v.retire('Probe: staged incident', e.time);
      v.s = at / e.track.count * len; v.lateral = e.track.halfWidthAt(v.s) + 1.6;
      v.physics.velocity.set(0, 0); v.physics.localVelX = v.physics.localVelY = 0;
      staged = e.time;
      e.cars.forEach((x) => { if (x === v) (e as unknown as { wreck: unknown }).wreck = v; });
    }
    const wreck = (e as unknown as { wreck?: typeof me }).wreck;
    if (wreck && e.time - staged < HOLD_S) { wreck.recovery.workRemainingS = Math.max(wreck.recovery.workRemainingS, 60); wreck.recovery.elapsedS = 0; }
    if (wreck && e.time - staged > HOLD_S + 5) break;
    if (rc.neutralisation !== regime) { since = -1; before.clear(); continue; }
    if (since < 0) since = e.time;
    for (const x of e.cars) if (!x.retired && !x.inPitLane && x.physics.speedMs < 3.5) {
      if (e.time - (stood.get(x) ?? -99) > 5) spins++;
      stood.set(x, e.time);
    }
    // The first seconds belong to whoever was already alongside.
    if (e.time - since < 6) continue;
    t += PHYSICS_DT;
    if (me.appliedControls.pitLimiter && !me.inPitLane) pit += PHYSICS_DT;
    myV += me.physics.speedMs; n++;
    let f = 0, m = 0; for (const x of e.cars) if (x !== me && !x.retired && !x.inPitLane) { f += x.physics.speedMs; m++; } theirV += f / m;
    if (k % 6) continue;
    for (const x of e.cars) {
      const gap = x.perception.queueAheadM;
      if (x.retired || x.inPitLane || x.mustUnlap || (regime === 'vsc' && gap >= 0 && gap < 30)) continue;
      const at = Math.floor(x.s / 100), bin = road.get(at) ?? { you: [0, 0], field: [0, 0] };
      const to = x === me ? bin.you : bin.field;
      to[0] += x.physics.speedMs; to[1]++; road.set(at, bin);
    }
    for (let i = 0; i < e.cars.length; i++) for (let j = i + 1; j < e.cars.length; j++) {
      const a = e.cars[i], b = e.cars[j], key = i + '/' + j;
      if (a.mustUnlap || b.mustUnlap || a.retired || b.retired || a.inPitLane || b.inPitLane || a.blendRemainingM > 0 || b.blendRemainingM > 0) { before.delete(key); continue; }
      const d = a.totalDistance - b.totalDistance;
      if (Math.abs(d) > 60) { before.delete(key); continue; }
      if (Math.abs(d) < 3) continue;
      const was = before.get(key); before.set(key, Math.sign(d));
      if (was !== undefined && was !== Math.sign(d)) {
        const winner = d > 0 ? a : b, loser = d > 0 ? b : a;
        if (e.time - (stood.get(loser) ?? -99) < 5) continue;
        // A place handed back by order is counted, and there may be one or two of those, not one a second.
        if (loser.cedePositionTo === winner.index || (loser.cededTo === winner.index && e.time - loser.cededAt < 3)) { back++; continue; }
        if (loser === me) onMe++; else if (winner === me) mine++; else among++;
        notes.push(`      ${(e.time - since).toFixed(0)}s ${winner === me ? 'YOU' : winner.driver.id} ${(winner.physics.speedMs * 3.6).toFixed(0)} km/h past ${loser === me ? 'YOU' : loser.driver.id} ${(loser.physics.speedMs * 3.6).toFixed(0)} km/h, line ${(e.track.targetSpeed[e.track.indexAt(loser.s)] * 3.6).toFixed(0)}, s ${loser.s.toFixed(0)}, lat ${winner.lateral.toFixed(1)}/${loser.lateral.toFixed(1)}`);
      }
    }
  }
  let yours = 0, theirs = 0;
  for (const { you, field } of road.values()) if (you[1] && field[1]) { yours += you[1] / you[0]; theirs += field[1] / field[0]; }
  const slower = yours / theirs;
  // Half a throttle is a slow driver, and slow is what it should be.
  const fail = onMe + among > 0 || back > 4 || pit > 0 || t < 60 || (slow === 1 && Math.abs(slower - 1) > 0.08);
  if (fail) bad++;
  console.log(`  ${fail ? 'FAIL' : 'ok  '} ${regime.padEnd(10)} ${circuit.padEnd(12)} seed ${seed} throttle ${slow}: ${t.toFixed(0)} s, P${me.position}; past you ${onMe}, by you ${mine}, others ${among}, handed back ${back}, stopped ${spins}; you ${(myV / n * 3.6).toFixed(0)} km/h, field ${(theirV / n * 3.6).toFixed(0)}, same road x${slower.toFixed(2)}${pit ? `; PIT LIMITER on the road ${pit.toFixed(0)} s` : ''}`);
  if (VERBOSE) for (const x of notes) console.log(x);
}

const only = process.env.CIRCUIT, sort = process.env.REGIME as Regime | undefined, one = process.env.RUN?.split(',').map(Number);
console.log('\nNOBODY PASSES UNDER A VSC OR A SAFETY CAR');
for (const c of only ? [only] : ['monaco', 'zandvoort', 'suzuka', 'monza']) {
  for (const [seed, throttle] of one ? [one] : [[4, 1], [11, 1], [4, 0.5]]) for (const r of sort ? [sort] : (['vsc', 'safety-car'] as const)) run(c, seed, throttle, r);
}
console.log(bad ? `\n${bad} of the runs had somebody passed, or held to another pace` : '\nall good');
process.exit(bad ? 1 : 0);
