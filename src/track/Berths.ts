import type { TrackSpline } from './TrackSpline';
import { clash, footprintOf, type Footprint, type WorldModel } from './WorldObstacles';
import { lookOf } from '../data/tracks/looks';

/**
 * Where things are put up beside the road: behind the barrier, on ground that
 * nothing else stands on.
 *
 * Marshals' posts and light masts used to go a fixed way from the edge of the
 * road, which is in the gravel trap, twelve metres in front of the barrier. A
 * platform with a rail round it out there reads as a chair somebody left behind,
 * and a car goes straight through it.
 */
export interface Berth {
  /** Metres round the lap, and the node there. */
  s: number;
  node: number;
  side: -1 | 1;
  /** From the middle of the road to the face of the barrier, metres, without a sign. */
  wall: number;
}

export interface Berths {
  /**
   * The nearest place to `s` with a barrier to stand behind, on the side asked
   * for if it can be, or null. `back` is from the face of the barrier to the near
   * side of what goes there, `deep` and `long` its size across and along the road.
   */
  find(s: number, side: -1 | 1, back: number, deep: number, long: number, reachM?: number): Berth | null;
  /** Takes the ground, so that the next thing goes somewhere else. */
  take(b: Berth, back: number, deep: number, long: number): void;
}

const STEP_M = 4;
const SQUARE_M = 40;

/**
 * Is a point on the road's side of a barrier, on any stretch of the lap?
 *
 * Behind one road's barrier is as often as not in front of another's: at Suzuka
 * the crowd behind the wall of one stood on the gravel of the next.
 */
export function frontOfBarrier(track: TrackSpline, world: WorldModel): (x: number, z: number, clearM?: number) => boolean {
  const squares = new Map<string, number[]>(), nodeM = track.length / track.count;
  for (let i = 0; i < track.count; i++) {
    const gx = Math.floor(track.px[i] / SQUARE_M), gz = Math.floor(track.pz[i] / SQUARE_M);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      const key = `${gx + u},${gz + v}`, list = squares.get(key);
      if (list) list.push(i); else squares.set(key, [i]);
    }
  }
  return (x, z, clearM = 0) => (squares.get(`${Math.floor(x / SQUARE_M)},${Math.floor(z / SQUARE_M)}`) ?? []).some((i) => {
    const dx = x - track.px[i], dz = z - track.pz[i];
    if (Math.abs(dx * track.tx[i] + dz * track.tz[i]) > nodeM) return false;
    const lat = dx * track.nx[i] + dz * track.nz[i];
    const wall = (lat > 0 ? world.barrierOffsets.left : world.barrierOffsets.right)[i];
    return wall > 0 && Math.abs(lat) < track.width[i] * 0.5 + wall + clearM;
  });
}

export function berths(track: TrackSpline, world: WorldModel): Berths {
  const built = world.scenery.filter((i) => i.kind !== 'tree').map(footprintOf), taken: Footprint[] = [];
  /** The stands put up along a street are laid out by the renderer, from this list. */
  const lined = lookOf(track.def.id).streetStands ?? [];
  const nodeM = track.length / track.count;
  const print = (b: Berth, back: number, deep: number, long: number): Footprint => {
    const lat = b.side * (b.wall + back + deep / 2), i = b.node;
    return { x: track.px[i] + track.nx[i] * lat, z: track.pz[i] + track.nz[i] * lat, cos: track.tz[i], sin: track.tx[i], halfX: deep / 2, halfZ: long / 2 };
  };
  const inFront = frontOfBarrier(track, world);
  return {
    find(s, side, back, deep, long, reachM = 90) {
      const walls = { '1': world.barrierOffsets.left, '-1': world.barrierOffsets.right };
      for (const want of [side, -side as -1 | 1]) {
        for (let k = 0; k * STEP_M <= reachM; k++) for (const way of k ? [-1, 1] : [1]) {
          const at = (((s + way * k * STEP_M) % track.length) + track.length) % track.length, node = track.indexAt(at);
          const off = walls[want][node];
          if (off <= 0) continue;
          // A wall all along it, and not one that bends away or stops half way.
          const n = Math.ceil(long / 2 / nodeM) + 1;
          let whole = true;
          for (let j = -n; j <= n && whole; j++) {
            const o = walls[want][(node + j + track.count) % track.count];
            whole = o > 0 && Math.abs(o - off) < 1.2;
          }
          if (!whole || lined.some(([from, to, on]) => on === want && at > from - long && at < to + long)) continue;
          const b: Berth = { s: at, node, side: want, wall: track.width[node] * 0.5 + off }, f = print(b, back, deep, long);
          if (!world.keepOut.clearOfBox(f.x, f.z, f.cos, f.sin, f.halfX, f.halfZ, 1.5)) continue;
          if (built.some((g) => clash(f, g, 0.3)) || taken.some((g) => clash(f, g, 0.3))) continue;
          if ([-1, 1].some((u) => [-1, 1].some((v) => inFront(
            f.x + f.cos * f.halfX * u + f.sin * f.halfZ * v, f.z - f.sin * f.halfX * u + f.cos * f.halfZ * v)))) continue;
          // Nor through the barrier of the road behind it, or into its run-off.
          if (world.barrier.some((w) => {
            if (Math.abs(w.ax - f.x) + Math.abs(w.az - f.z) > 40) return false;
            const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
            return clash(f, { x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2, cos: (w.bz - w.az) / len, sin: (w.bx - w.ax) / len, halfX: 0.05, halfZ: len / 2 }, back * 0.6);
          })) continue;
          return b;
        }
      }
      return null;
    },
    take(b, back, deep, long) { taken.push(print(b, back, deep, long)); },
  };
}
