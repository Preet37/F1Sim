/**
 * Is the running order right before anybody has finished a lap?
 *
 * Every car counts its distance from the same line, so the pole sitter has to be
 * first while the grid waits, and the order through the first lap has to be the
 * order on the road.
 *
 * Run: npm run probe:openinglap
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';

const failures: string[] = [];
const say = (id: string, why: string): void => { failures.push(`${id}: ${why}`); };

for (const id of ['silverstone', 'monaco', 'spa']) {
  const def = CIRCUITS.find((c) => c.id === id)!;
  const engine = new RaceEngine(def, {
    kind: 'race', name: 'Opening lap', durationS: 0, laps: 5,
    playerIndex: 0, standingStart: true, pitLaneStart: false, seed: 24601,
  });
  const grid = engine.cars.map((c) => c.index);
  engine.step();
  const held = [...engine.cars].sort((a, b) => a.position - b.position).map((c) => c.index);
  if (held.join() !== grid.join()) say(id, `on the grid the order reads ${held.join(' ')} and not ${grid.join(' ')}`);

  let wrong = 0, looked = 0;
  for (let t = 0; t < 120 * 45; t++) {
    engine.step();
    if (t % 120 !== 0 || engine.time < 12) continue;
    // Whoever is further round from the line is ahead. Only among cars that are
    // racing and past the line, so that nobody's position along the road wraps.
    const cars = engine.cars.filter((c) => !c.retired && !c.inPitLane && c.lap === 1 && c.s < engine.track.length * 0.9);
    looked++;
    const road = [...cars].sort((a, b) => b.s - a.s).map((c) => c.index);
    const board = [...cars].sort((a, b) => a.position - b.position).map((c) => c.index);
    if (road.join() !== board.join()) wrong++;
  }
  console.log(`${id.padEnd(12)} looked ${looked} times, order wrong ${wrong}`);
  if (looked < 20) say(id, `only ${looked} looks at the field on its first lap`);
  if (wrong) say(id, `${wrong} of ${looked} times the board and the road disagreed`);
}

if (failures.length) { console.log(`\nFAIL\n - ${failures.join('\n - ')}`); process.exit(1); }
console.log('\nThe board and the road agree from the lights.');
