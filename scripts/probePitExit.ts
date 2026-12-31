/**
 * Out of the garage at the start of a session, with the pit aid on and the foot flat.
 *
 * The car beside the player's box came out as far as its door and waited for the player;
 * the aid saw a car in front and waited for it. Nobody left the pits for the rest of the
 * session. So: a player who goes at any moment of a session is out on the road soon.
 *
 *   CIRCUIT=silverstone npm run probe:pitexit
 */
import { getCircuit } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';

/** Longest it may take to be out of the lane, on top of driving it at the limit, s. */
const SPARE_S = 20;
const CIRCUITS = process.env.CIRCUIT?.split(',') ?? ['redbullring', 'silverstone', 'monaco'];
let bad = 0, runs = 0;
for (const id of CIRCUITS) for (const kind of ['practice', 'qualifying'] as const) {
  let worst = 0, stuck = 0; const at: string[] = [];
  for (const player of [0, 1, 5, 10, 14, 19]) for (const goAt of [1, 6, 15, 40, 90]) {
    const e = new RaceEngine(getCircuit(id), {
      kind, name: 'Probe', durationS: 480, laps: 0, playerIndex: player, standingStart: false,
      pitLaneStart: true, seed: 3 + player + goAt, qualifyingPhase: kind === 'qualifying' ? 1 : undefined, advancing: 15,
    });
    e.playerAids.pit = true;
    const me = e.playerCar!, pit = e.track.def.pitLane, len = e.track.length;
    const should = ((pit.exitS - me.s + len) % len) / (pit.speedLimitKph / 3.6) + SPARE_S;
    while (e.time < goAt) e.step();
    e.playerControls.throttle = 1;
    const from = e.time;
    while (me.inPitLane && !me.retired && e.time - from < should + 40) e.step();
    const took = e.time - from; runs++;
    if (took > should) { stuck++; at.push(`car ${player} at ${goAt} s: ${me.inPitLane ? 'still there' : 'out'} after ${took.toFixed(0)} s`); }
    worst = Math.max(worst, took - should + SPARE_S);
  }
  bad += stuck;
  console.log(`  ${stuck ? 'FAIL' : 'ok  '}  ${id.padEnd(12)} ${kind.padEnd(11)} held up ${stuck} of 30, worst ${worst.toFixed(0)} s over the drive`);
  for (const a of at.slice(0, 6)) console.log('          ' + a);
}
console.log(bad ? `\nFAIL: held in the pits ${bad} of ${runs} times` : '\nEverybody who puts their foot down gets out of the pits.');
process.exit(bad ? 1 : 0);
