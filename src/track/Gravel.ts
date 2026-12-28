import type { TrackSpline } from './TrackSpline';

/** Gravel belongs at corners: any tighter than this, and this far either side of one. */
const TRAP_CURVATURE = 1 / 420;
const TRAP_REACH_M = 110;
/** A trap ends in a curve this long, that runs from the road out to its far edge. */
const TRAP_ROUND_M = 27;

/**
 * Where the gravel begins, in metres from the edge of the road, at every node.
 *
 * Nothing along the straights, where the grass comes up to the road, and `widthM`
 * there. What is drawn and what is driven on both come from here.
 */
export function gravelStart(track: TrackSpline, widthM: number): Float32Array {
  const count = track.count, nodeM = track.length / count;
  const reach = Math.ceil(TRAP_REACH_M / nodeM), round = TRAP_ROUND_M / nodeM;
  /** Nodes to the nearest corner. */
  const away = new Float32Array(count).fill(Infinity);
  for (let i = 0; i < count; i++) {
    if (Math.abs(track.curvature[i]) < TRAP_CURVATURE) continue;
    for (let k = -reach; k <= reach; k++) {
      const at = (i + k + count) % count;
      away[at] = Math.min(away[at], Math.abs(k));
    }
  }
  return away.map((d) => {
    if (d >= reach) return widthM;
    const x = Math.min(1, (reach - d) / round);
    return widthM * (1 - Math.sqrt(1 - (1 - x) * (1 - x)));
  });
}
