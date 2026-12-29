/**
 * NEARBY PROBE: do the metres, the side and the way past agree with the road?
 *
 * Two cars are put down at known places and what is said about them is held against where
 * they were put. Nought metres has to be the moment the game calls them touching.
 *
 * Run: npm run probe:nearby
 */
import { CIRCUITS } from '../src/data/tracks/circuits';
import { makeCarContactHit, resolveCarContact } from '../src/physics/CarContact';
import { nearby, wayPast } from '../src/race/Nearby';
import { RaceEngine } from '../src/race/RaceEngine';

let failed = 0;
const check = (ok: boolean, what: string): void => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const e = new RaceEngine(CIRCUITS.find((c) => c.id === 'monza')!, { kind: 'race', name: 'PROBE', durationS: 0, laps: 3, playerIndex: 0, standingStart: true, pitLaneStart: false, seed: 5, conditions: 'dry' });
const [me, other] = e.cars, t = e.track;
const put = (c: typeof me, s: number, lateral: number): void => {
  const i = t.indexAt(s), h = t.headingAt(s);
  // Left of somebody looking along (sin, cos) is (cos, -sin), and lateral is to the left.
  c.physics.position.x = t.px[i] + Math.cos(h) * lateral; c.physics.position.y = t.pz[i] - Math.sin(h) * lateral;
  c.physics.heading = h; c.updateProjection(t);
};
const S = 300;
const look = (ahead: number, lateral: number): ReturnType<typeof nearby> => { put(me, S, 0); put(other, S + ahead, lateral); return nearby(me, [me, other], t); };

put(me, S, 0); put(other, S, 3);
check(other.lateral > 2.5, `three metres to the left is lateral ${other.lateral.toFixed(1)}`);
for (const [ahead, lateral, side, gap] of [[0, 3.5, 'left', 1.5], [0, -3.5, 'right', 1.5], [12, 0, 'ahead', 6.3], [-12, 0, 'behind', 6.3]] as const) {
  const c = look(ahead, lateral).cars[0];
  const b = (c.bearing * 180) / Math.PI;
  const said = Math.abs(b) < 45 ? 'ahead' : Math.abs(b) > 135 ? 'behind' : b > 0 ? 'right' : 'left';
  check(said === side && Math.abs(c.gapM - gap) < 0.6, `a car ${side} is said to be ${said}, ${c.gapM.toFixed(1)} m away (${gap})`);
}
let touch = 9, nought = 9;
for (let l = 4; l > 1; l -= 0.02) {
  if (nought > 8 && look(0.4, l).cars[0].gapM <= 0) nought = l;
  put(me, S, 0); put(other, S + 0.4, l);
  if (touch > 8 && resolveCarContact(me.physics, other.physics, false, false, makeCarContactHit())) touch = l;
}
check(Math.abs(touch - nought) < 0.05, `they touch at ${touch.toFixed(2)} m between the middles, and nought is shown at ${nought.toFixed(2)}`);
check(look(60, 0).cars.length === 0, 'a car sixty metres off is not near');
check(look(20, 0).way !== null && look(-20, 0).way === null, 'only a car in front has to be passed');

const road = { halfWidthAt: () => 6 };
const car = (lateral: number, at: number): { left: number; right: number; at: number } => ({ left: lateral + 1, right: lateral - 1, at });
const one = wayPast({ s: 0, lateral: 3 }, [car(3, 15)], road)!;
check(one.fits && one.side === 1 && Math.abs(one.widthM - 8) < 0.01, `a car on the left leaves ${one.widthM.toFixed(1)} m on the right`);
const two = wayPast({ s: 0, lateral: 0 }, [car(2.6, 15), car(-2.2, 18)], road)!;
check(!two.fits && Math.abs(two.widthM - 2.8) < 0.01, `two abreast leave ${two.widthM.toFixed(1)} m, and that is not enough`);
const split = wayPast({ s: 0, lateral: 0 }, [car(4.5, 15), car(-4.5, 18)], road)!;
check(split.fits && split.side === 0, `two on the edges leave ${split.widthM.toFixed(1)} m straight on`);
const far = wayPast({ s: 0, lateral: 0 }, [car(2.6, 15), car(-2.2, 40)], road)!;
check(far.fits, 'two cars twenty-five metres apart are not one wall');
console.log(failed ? `\n${failed} FAILED` : '\nAll ok');
process.exit(failed ? 1 : 0);
