/**
 * The field comes to meet the player: `PaceMatch` against made-up lap times.
 *
 * Whoever is slow gets a slower field and whoever is quick a quicker one, within a
 * few laps, and it stays put once it is there. A spoiled lap moves nothing.
 *
 * Run: npm run probe:pacematch
 */
import { PaceMatch } from '../src/race/PaceMatch';
import type { CarEntry } from '../src/race/CarEntry';

const failures: string[] = [];
const check = (ok: boolean, msg: string): void => { console.log(`  ${ok ? 'ok   ' : 'WRONG'} ${msg}`); if (!ok) failures.push(msg); };

/** Lap of the middle of the field at Silverstone, as driven at each mark of the slider. */
const field = (level: number): number => {
  const at = [115.4, 108.2, 104.4, 101.9, 100.9], i = Math.min(Math.floor(level / 25), 3);
  return at[i] + (at[i + 1] - at[i]) * (level - i * 25) / 25;
};
let seed = 7;
const jitter = (): number => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.8; };

function race(mine: number, start: number, laps: number, spoilAll = false): { level: number; gaps: number[] } {
  const pace = new PaceMatch(start);
  let level = start;
  const me = { lap: 0, lastLapTime: 0 } as CarEntry;
  const cars = [me, ...Array.from({ length: 19 }, (_, i) => ({ spread: (i - 9) * 0.25, lap: 0, lastLapTime: 0, retired: false, inPitLane: false, onOutLap: false }))] as unknown as (CarEntry & { spread: number })[];
  const gaps: number[] = [];
  for (let lap = 1; lap <= laps; lap++) {
    me.lap = lap; me.lastLapTime = lap > 1 ? mine + jitter() : 0;
    for (const c of cars.slice(1)) (c as { lastLapTime: number }).lastLapTime = lap > 1 ? field(level) + c.spread + jitter() : 0;
    if (lap > 1) gaps.push(mine - field(level));
    if (spoilAll) pace.spoil();
    level = pace.onPlayerLap(me, cars) ?? level;
  }
  return { level, gaps };
}

for (const [who, mine] of [['a careful keyboard', 112], ['a decent player', 106], ['somebody quick', 102]] as const) {
  const { level, gaps } = race(mine, 20, 12);
  const late = gaps.slice(-3).map(Math.abs);
  check(Math.max(...late) < 1.3, `${who} (${mine} s): level 20 to ${level.toFixed(0)}, gap ${gaps[0].toFixed(1)} s on the first lap and ${gaps[gaps.length - 1].toFixed(1)} on the last`);
}
check(race(112, 50, 12, true).level === 50, 'laps with a stop or a flag in them move nothing');
check(race(130, 50, 12).level === 0, 'it stops at the bottom of the slider');
if (failures.length) { console.log('\nFAIL\n  ' + failures.join('\n  ')); process.exit(1); }
console.log('\nThe field meets the player.');
