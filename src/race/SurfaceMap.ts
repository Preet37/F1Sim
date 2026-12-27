import { clamp } from '../core/MathUtils';
import type { SurfaceType, WheelSurface } from '../physics/VehiclePhysics';
import type { PitLaneGeometry } from '../track/PitGeometry';
import type { TrackSpline } from '../track/TrackSpline';
import type { WorldModel } from '../track/WorldObstacles';

/**
 * What the ground is made of beside the road, at any point on a circuit.
 *
 * The same answer the circuit mesh draws, so a tyre that looks as if it is on
 * the grass is on the grass. `probe:surfaces` casts a ray at the drawn circuit
 * at 500 points a lap and fails if the two part company.
 */

/** How far a kerb and its matting reach beyond the white line, metres. */
const KERB_OUTER_M = 1.185;
const ASTROTURF_W_M = 1.9;
const KERB_LENGTH_NODES = 2;
/** Ground a kerb needs beside the road before one is laid. */
const KERB_ROOM_M = KERB_OUTER_M + 0.4;
/** Width of the gravel round the outside of a corner, metres. */
const TRAP_W_M = 9;
/** Curvature above which a bend is a corner with a trap, and how far it reaches. */
const TRAP_CURVATURE = 1 / 420;
const TRAP_REACH_M = 110;
/** Metres in from its edge at which a trap is at its full depth. */
const TRAP_FULL_DEPTH_M = 3.5;
/** How much of its bite a trap has at the very edge. */
const TRAP_EDGE_SINK = 0.25;

/**
 * Height of a kerb over the road beside it, metres, across from the white line:
 * the section the circuit mesh draws. `probe:wheelground` holds the two together.
 */
const KERB_SECTION: readonly (readonly [number, number])[] = [
  [0, 0], [0.055, 0.008], [0.155, 0.0075], [0.275, 0.029], [0.41, 0.035], [0.62, 0.0389],
  [0.83, 0.0345], [0.945, 0.0224], [1.045, 0.0004], [1.115, -0.013], [KERB_OUTER_M, -0.0185],
];
/** Everything beside the road lies a little under it. */
const ASTROTURF_RISE_M = -0.014;
const VERGE_RISE_M = -0.02;

export class SurfaceMap {
  /** 1 where the strip beside the road is gravel, 0 where grass comes up to it. */
  private readonly trap: Uint8Array;
  private readonly paved: boolean;
  /** 1 on a flyover's deck, which is tarmac out to the parapet. */
  private readonly deck: Uint8Array;
  private readonly nodeM: number;

  constructor(
    private readonly track: TrackSpline,
    private readonly world: WorldModel,
    private readonly pit: PitLaneGeometry,
  ) {
    const count = track.count;
    this.nodeM = track.length / count;
    this.paved = track.def.scenery === 'street';
    this.trap = new Uint8Array(count);
    this.deck = new Uint8Array(count);
    for (const f of world.flyovers) for (let i = f.from; i <= f.to; i++) this.deck[i] = 1;
    if (track.def.scenery === 'desert') {
      this.trap.fill(1);
      return;
    }
    const reach = Math.ceil(TRAP_REACH_M / this.nodeM);
    for (let i = 0; i < count; i++) {
      if (Math.abs(track.curvature[i]) < TRAP_CURVATURE) continue;
      for (let k = -reach; k <= reach; k++) this.trap[(i + k + count) % count] = 1;
    }
    // Grass comes up to the road that runs under a flyover.
    for (let i = 0; i < count; i++) {
      const under = (['left', 'right'] as const).some(
        (s) => world.barrierOffsets[s][i] <= 0 && world.drawnOffsets[s][i] > 0);
      if (under) for (let k = -2; k <= 2; k++) this.trap[(i + k + count) % count] = 0;
    }
  }

  /** The surface at a point on the lap, `lateral` metres left of the centreline. */
  at(s: number, lateral: number): WheelSurface {
    const track = this.track;
    const half = track.widthAt(s) * 0.5;
    const off = Math.abs(lateral) - half;
    if (off <= 0) return 'track';

    const g = this.pit;
    if (lateral * g.sign > 0 && g.covers(s)) {
      const { inner, outer } = g.edgesAt(g.u(s), half);
      if (outer - inner > 0.5 && Math.abs(lateral) <= outer) return 'pitlane';
    }

    const node = this.nodeOf(s);
    if (off <= KERB_OUTER_M + ASTROTURF_W_M) {
      // Kerbing is laid in two-node lengths, and only where both ends want it.
      const from = node - (node % KERB_LENGTH_NODES);
      const to = (from + KERB_LENGTH_NODES) % track.count;
      const kerb = lateral > 0 ? track.isCurbLeft : track.isCurbRight;
      const room = (lateral > 0
        ? this.world.barrierOffsets.left : this.world.barrierOffsets.right)[node];
      if (kerb[from] && kerb[to] && (room <= 0 || room >= KERB_ROOM_M)) {
        if (off <= KERB_OUTER_M) return 'curb';
        if (room <= 0 || off <= room - 0.4) return 'astroturf';
      }
    }

    if (this.paved || this.deck[node]) return 'runoff';
    if (this.track.def.scenery === 'desert') return 'gravel';
    return off <= TRAP_W_M && this.trap[node] ? 'gravel' : 'grass';
  }

  /** How deep the stones are at a point already known to be gravel, 0..1. */
  sinkAt(s: number, lateral: number): number {
    const in_ = Math.abs(lateral) - this.track.widthAt(s) * 0.5;
    return clamp(in_ / TRAP_FULL_DEPTH_M, TRAP_EDGE_SINK, 1);
  }

  /** Height of the ground at a point over the plane of the road, metres. */
  riseAt(s: number, lateral: number): number {
    const kind = this.at(s, lateral);
    if (kind === 'track' || kind === 'pitlane') return 0;
    if (kind === 'astroturf') return ASTROTURF_RISE_M;
    if (kind !== 'curb') return VERGE_RISE_M;
    const off = Math.abs(lateral) - this.track.widthAt(s) * 0.5;
    for (let i = 1; i < KERB_SECTION.length; i++) {
      const [to, high] = KERB_SECTION[i];
      if (off > to) continue;
      const [from, low] = KERB_SECTION[i - 1];
      return low + (high - low) * (off - from) / (to - from);
    }
    return VERGE_RISE_M;
  }

  private nodeOf(s: number): number {
    const len = this.track.length;
    const w = ((s % len) + len) % len;
    return Math.min(this.track.count - 1, Math.floor(w / this.nodeM));
  }
}

/** The coarser name the sound, dust and damage work from. */
export function bodySurfaceOf(kind: WheelSurface): SurfaceType {
  return kind === 'astroturf' ? 'runoff' : kind;
}
