import type { Actor } from '../contracts';
import { lastOf, longOf, type Floor, type Ring, type Spot } from './Floor';
import { shows, type Framing } from './Shots';

/**
 * How somebody gets where the scene wants them without walking into anybody.
 *
 * Whoever stands is walked round. Whoever is on the way themselves is walked
 * round as well when there is room to pass, and waited for when there is not.
 */

/** Somebody else's walk, from now on. Whoever leaves is out of the way at the end of it. */
export interface Walk { seconds: number; at(seconds: number): Spot; leaves: boolean }
export interface Route { by: Spot[]; facing: number; wait: number; seconds: number; /** Metres, and infinitely many when there is no way at all. */ long: number }

/** Metres between two people who pass, from middle to middle. */
const PASS = 0.75, LEAST = 0.68;
const PATIENCE = 6;

const between = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Seconds to wait before setting off, so that nobody is met on the way. */
function waitFor(mine: Omit<Walk, 'leaves'>, others: readonly Walk[], there: boolean): number {
  for (let wait = 0; wait <= PATIENCE; wait += 0.2) {
    const meets = others.some((o) => {
      for (let t = there ? 0 : wait; t < Math.max(o.seconds, o.leaves ? 0 : wait + mine.seconds); t += 0.1) if (between(mine.at(Math.max(0, t - wait)), o.at(t)) < LEAST) return true;
      return false;
    });
    if (!meets) return wait;
  }
  return PATIENCE;
}

/**
 * The best way for `actor` to a place. With a `door` they are not in the room
 * yet: they come from there, and a cut hides all but the last `metres` of it.
 * `facing` is where they look in the end; left out, it is the way they were
 * going.
 */
export function route(floor: Floor, actor: Actor, to: Spot, facing: number | null, standing: readonly Spot[], moving: readonly Walk[], door?: Spot, metres = Infinity): Route {
  const from = door ?? { x: actor.object.position.x, z: actor.object.position.z };
  // Nobody can be further from somebody than the place they start from, or go to.
  const ring = (s: Spot): Ring => ({ x: s.x, z: s.z, r: Math.max(0.3, Math.min(PASS, between(s, from) - 0.03, between(s, to) - 0.03)) });
  const rings = standing.map(ring), trails = moving.flatMap((m) => Array.from({ length: Math.ceil(m.seconds / 0.3) + 1 }, (_, i) => ring(m.at(Math.min(m.seconds, i * 0.3)))));
  let best: Route | null = null;
  for (const r of trails.length > 0 ? [rings, [...rings, ...trails]] : [rings]) {
    const way = floor.way(from, to, r), whole = way ?? [from, to], by = metres < Infinity ? lastOf(whole, metres) : whole, n = by.length, end = facing ?? Math.atan2(to.x - by[n - 2].x, to.z - by[n - 2].z);
    if (door) stand(actor, by);
    const goal = actor.object.position.clone().set(to.x, 0, to.z), mine = actor.wouldWalk(goal, end, by), wait = waitFor(mine, moving, !door);
    if (!best || wait + mine.seconds < best.wait + best.seconds) best = { by, facing: end, wait, seconds: mine.seconds, long: way ? longOf(by) : Infinity };
  }
  return best!;
}

/**
 * Places at the edge of a picture that is on already, for somebody to walk into
 * it from: the door when that cannot be seen, and out of doors any other bit of
 * ground that cannot, about as far away as a scene has time for.
 */
export function wings(floor: Floor, view: Framing, door: Spot, to: Spot, outside: boolean, wide?: number, ahead = 0): Spot[] {
  const out: (Spot & { far: number })[] = [], good = (s: Spot, edge: number): boolean => !shows(view, s.x, s.z, wide, edge) && between(s, to) < 4.6;
  if (outside) for (let a = 0; a < 24; a++) for (const r of [2.6, 3.0, 3.5]) {
    const s = { x: to.x + Math.sin(a * Math.PI / 12) * r, z: to.z + Math.cos(a * Math.PI / 12) * r, far: r };
    if (floor.room(s.x, s.z) > 0.05 && good(s, 0.3 + ahead) && out.every((o) => between(o, s) > 1)) out.push(s);
  }
  return [...(good(door, 0.1 + ahead) ? [door] : []), ...out.sort((a, b) => a.far - b.far).slice(0, 3)];
}

/** Where a way begins, looking along it. */
export function stand(actor: Actor, by: readonly Spot[]): void {
  const next = by[Math.min(3, by.length - 1)];
  actor.object.position.set(by[0].x, 0, by[0].z);
  actor.object.rotation.y = Math.atan2(next.x - by[0].x, next.z - by[0].z);
  actor.update(0);
}
