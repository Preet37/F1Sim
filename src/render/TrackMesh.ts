import type { VergePatches } from './VergeField';
import * as THREE from 'three';
import { patchLightingChunks } from './Cascades';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chamferBox, trussGeometry } from './ChamferKit';
import {
  makeGantryTexture, makeHoardingTexture, makeMarkerTexture,
  BOARD_WIDTH_M, HOARDING_BOARDS,
} from './Signage';
import { byNeighbourhood } from './Neighbourhoods';
import { buildGrandstandGeometry, FRONT_ROW_M, grandstandPreset } from './Grandstands';
import { clamp, clamp01 } from '../core/MathUtils';
import { SurfaceDetail, SURFACES, type SurfaceProfile } from './SurfaceDetail';
import {
  pitLaneGeometry,
  PIT_ENTRY_LEAD_M,
  PIT_EXIT_JOIN_M,
  PIT_EXIT_MERGE_M,
  PIT_APRON_DEPTH_M,
  PIT_APRON_HEIGHT_M,
  PIT_GARAGE_COUNT,
  PIT_GARAGE_SPACING_M,
  PIT_WALL_HEIGHT_M,
} from '../track/PitGeometry';
import {
  TerrainField, buildTerrainMesh, groundTint, GROUND_SAMPLE_STRIDE, GROUND_MESH_NAME,
  type GroundSamples,
} from './Terrain';
import { footprintOf, type SceneryItem, type WorldModel } from '../track/WorldObstacles';
import { gravelStart } from '../track/Gravel';
import type { TrackSpline } from '../track/TrackSpline';
import { Vec2 } from '../core/MathUtils';
import { buildBackdrop, toWater, townBehind, type PlacedTree } from './Backdrop';
import { Planting } from './Planting';
import { Trees } from './Trees';
import { buildBarriers, WALL_DEEP_M, WALL_TOP_M } from './Barriers';
import { fine, matte } from './Finish';
import { wear, wearAlong } from './Wear';
import { crowdSheet, facadeSheet, landSheet, treeSheet } from './WorldAssets';
import { alongTheFence, crowdGeometry, crowdMaterial, fill, onBalconies, scattered, seated } from './Crowd';
import { paddockYard } from './Paddock';
import { landMaterial, layLand } from './Country';
import { campus, gulf, riviera, Town } from './Town';
import { Distance, hash, smooth } from './Relief';
import { drawFrond, makePalmGeometry } from './Palms';
import { buildSurroundings } from './Surroundings';
import { buildPlinths, buildTerraces, standFloor } from './Terraces';
import { lookOf } from '../data/tracks/looks';
import { CONTACT_POINTS, surfaceAttitude, type SurfacePose } from './CarAttitude';

patchLightingChunks();

/**
 * Builds the circuit's geometry once, at session load.
 *
 * Everything is generated from the same TrackSpline the simulation drives on, so
 * what you see is exactly what the physics uses — the kerb you can see is the kerb
 * that costs you 15% of your lateral grip, and the white line you can see is the
 * one race control measures track limits against.
 *
 * All surfaces are merged into a handful of meshes with vertex colours rather than
 * one mesh per segment. A 7km circuit at 3m resolution is 2300 segments; as
 * separate objects that is 2300 draw calls and a mobile GPU will not do it. Merged,
 * the whole circuit is five draw calls.
 */

export interface TrackMeshes {
  /** Scanned trees, or null where the game draws its own. Moved to the eye each frame. */
  trees: Trees | null;
  /** Everything static: asphalt, kerbs, run-off, grass, walls, scenery. */
  root: THREE.Group;
  /** Where grass grows and stones lie, for `VergeField`. Null where there is none. */
  grass: VergePatches | null;
  stones: VergePatches | null;
  /** The drawn ground's height, for whatever has to stand on it or clear of it. */
  groundAt(x: number, z: number): number;
  /** Disposes every geometry and material this created. */
  dispose(): void;
}

/**
 * How far beyond the edge of the road the banking's cross-slope runs out.
 *
 * BANKING IS A PROPERTY OF THE ROAD, not of the county it is in. The surface
 * height beside the centreline was `-lat * tan(bank)` with no limit on `lat`,
 * and `lat` reaches the barrier: at Zandvoort's two 18-degree corners the
 * ground beside the road is nearly seventeen metres wide, so the outer edge of
 * the run-off was drawn 7.4m ABOVE the racing surface on one side and 7.4m
 * below it on the other. What that looks like is a corner cut into a hillside
 * with a wall around it — and the skirt under the raised side then dropped from
 * 7.4m up all the way to the ground, which is the "flat wall" the Zandvoort
 * note in the project's open items describes.
 *
 * A real banked corner runs its camber out over a few metres of shoulder and is
 * then flat. Five metres, blended exponentially so there is no crease at the
 * white line and no crease where it finishes: at 18 degrees the ground beside
 * the road now rises at most 1.6m, which is a berm rather than a cliff.
 */
const BANK_RUNOUT_M = 5;

/**
 * Height of the surface at a signed lateral offset, relative to the centreline,
 * for a given banking angle and road half width.
 *
 * The ONE place the cross-slope is computed. It was inlined in five, which is
 * how the barrier line, the kerb section and the run-off came to be built on
 * three copies of the same unbounded formula — and why fixing one of them would
 * have torn the surfaces apart at their joins instead of fixing anything.
 */
export function bankHeight(bank: number, lat: number, halfWidth: number): number {
  if (bank === 0) return 0;
  const a = Math.abs(lat);
  const eff = a <= halfWidth
    ? a
    : halfWidth + BANK_RUNOUT_M * (1 - Math.exp(-(a - halfWidth) / BANK_RUNOUT_M));
  return (lat < 0 ? eff : -eff) * Math.tan(bank);
}
/**
 * Verge width used where the barrier is suppressed, metres.
 *
 * Down the pit lane and across the paddock there is no wall to reach out to,
 * but there is still ground to draw — the garages and the paddock stand on it.
 */
const VERGE_FALLBACK_M = 16;
/** Where the ground beside the road is cut across, metres out: level, and beside banking. */
const FLAT_CUTS_M: readonly number[] = [0];
const BANKED_CUTS_M: readonly number[] = [0, 0.6, 1.185, 1.8, 2.5, 3.3, 4.2, 5.3, 6.8, 9.5];
/** The widest of those near the mat. */
const CUT_M = 0.9;
/** One flat strip may be this far off the ground it stands for before it is cut, metres. */
const WARP_MAX_M = 0.003;
/** Most the ground beside the road may step in or out between nodes, metres. */
export const SHOULDER_SLOPE_M = 0.6;
/**
 * Clearance the ground beside the road keeps from every other part of the
 * circuit, metres.
 *
 * Not zero, because the shoulder is tested against a disc-per-node model of the
 * road and drawn as a swept strip between nodes. The two disagree by a few
 * centimetres wherever the road curves, and at a crossover a few centimetres is
 * the difference between a clean edge and two vertices of grass in the road.
 */
const SHOULDER_CLEARANCE_M = 0.4;
/** How far the kerb section reaches outboard of the white line, metres. */
const KERB_OUTER_M = 1.185;
/**
 * How much room beside the road a kerb needs before one is drawn.
 *
 * Exported because `probe:shoulders` reports how much of the kerbing the
 * SIMULATION flags is never drawn — the places where a car's grip changes and
 * the driver has nothing to see — and it has to gate on the same number the
 * mesh builder gates on rather than a second copy of it.
 */
export const KERB_ROOM_M = KERB_OUTER_M + SHOULDER_CLEARANCE_M;
/**
 * Width of the astroturf mat laid outboard of a kerb, metres.
 *
 * Measured off the reference footage against the kerb beside it: the mat runs
 * about one and a half kerb widths, which at this kerb is a shade under two
 * metres. It is capped by whatever room there actually is beside the road, so a
 * narrow shoulder gets a narrow mat and no shoulder gets none.
 */
const ASTROTURF_W_M = 1.9;
/**
 * Width of the run-off strip beyond the white line, metres.
 *
 * Exported because `computeShoulders` takes it as an argument and a probe that
 * wants the real answer has to pass the real number.
 */
export const RUNOFF_W = 9;
/** The same, on a street circuit, where the wall is a metre off the paint. */
export const STREET_RUNOFF_W = 2.2;
export const Y_RUNOFF = 0.0;
/**
 * Height of the astroturf mat, metres above the run-off plane.
 *
 * A whisker up rather than exactly on it. The mat is laid on top of the run-off
 * surface in reality and coplanar in a depth buffer here, and coplanar surfaces
 * fight.
 */
const Y_ASTRO = 0.006;
/** Never prouder than the kerb it lies behind. */
const MAT_LIFT_MAX_M = 0.05;
/**
 * Height of the ASPHALT above the elevation the simulation uses, metres.
 *
 * Exported as `ROAD_SURFACE_Y`, and the export is the point. The physics knows
 * about a road at `track.elevationAt(s)`; the road you can SEE is a mesh two
 * centimetres above it, lifted so the run-off it sits inside does not fight it
 * in the depth buffer. Anything that stands on the road therefore has to stand
 * on the mesh, not on the number.
 *
 * The cars did not. Their origins were placed at the bare elevation with their
 * contact patches at the origin, so all twenty ran with 20mm of tyre inside the
 * tarmac — a 237mm-wide bite out of the bottom of every wheel, which is what
 * "the wheels sink into the track" is and why it showed most from a low camera.
 * See `carGroundY`.
 */
// Exported under both names, and that is not tidiness left undone. The two
// merged branches each needed it: the terrain work reads `Y_ROAD` from
// `probe:shoulders` to check the ground meets the asphalt, and the car work
// reads `ROAD_SURFACE_Y` from `probe:carrig` to check the tyres stand on it.
// Renaming either would break the other's probe for no gain — they are one
// number and one source of truth, which is the whole point.
export const Y_ROAD = 0.02;
export const ROAD_SURFACE_Y = Y_ROAD;

/**
 * Name carried by the mesh of the racing surface itself.
 *
 * The asphalt is one merged strip among nine surfaces in the circuit group, and
 * `probe:banking` has to raycast THAT ONE to ask what height the road is drawn
 * at under a car. Exported so the probe imports the name rather than matching a
 * literal or counting children — the same reason `Terrain` exports
 * `GROUND_MESH_NAME`.
 */
export const ROAD_MESH_NAME = 'road-asphalt';

/**
 * The y a car's ORIGIN must sit at for its tyres to stand on the drawn asphalt.
 *
 * A function rather than a constant the caller adds, so that `probe:carrig` can
 * measure the same arithmetic the renderer performs instead of a second copy of
 * it. `CarMesh` builds every wheel with its contact patch at car-local y = 0,
 * which is the only sane frame for a car — a body that knows how far off the
 * ground it rides cannot be dropped onto a kerb — so the whole correction lives
 * here, in the one place that knows how thick the road is.
 */
export function carGroundY(elevationY: number, bankRiseY = 0): number {
  return elevationY + ROAD_SURFACE_Y + bankRiseY;
}

/**
 * The y a car's origin must sit at, ON A BANKED ROAD, at a given lateral offset.
 *
 * THE BANKING WAS IGNORED, and on the two circuits that have any it is the
 * largest positioning error in the game. `carGroundY` took the centreline's
 * elevation and added the road's thickness, which is right in the middle of the
 * road and wrong everywhere else: the asphalt under a car is tilted, so a car
 * sitting `lateral` metres off the centreline stands `lateral * tan(bank)`
 * higher or lower than the centreline does.
 *
 * Measured by `probe:banking`: 1.63m at Zandvoort, where Hugenholtz and the
 * final banked turn run to 18 degrees, and 0.42m at Spa through Eau Rouge. A
 * car a metre and a half off the road is not a subtle artefact — it floats
 * clear on the high side and sinks through the surface on the low side, which
 * is exactly the "cars visibly float or sink through the road" report.
 *
 * The rise is the SAME function the road mesh is built with (`bankHeight`), not
 * a second copy of the arithmetic, so the car cannot disagree with the surface
 * it is standing on. The cross-slope runs out a few metres beyond the road edge
 * rather than continuing forever — see `bankHeight` — so a car in the run-off
 * is placed on the flat, which is where the run-off is.
 */
export function bankedCarGroundY(track: TrackSpline, s: number, lateral: number): number {
  const bank = track.bankingAt(s);
  if (bank === 0) return carGroundY(track.elevationAt(s));
  return carGroundY(
    track.elevationAt(s),
    bankHeight(bank, lateral, track.widthAt(s) * 0.5),
  );
}

/** Scratch for `roadPoseUnderCar`. Reused so a frame allocates nothing. */
const groundProbe = new Vec2();
/**
 * Largest correction `roadPoseUnderCar`'s refinement step may apply, metres.
 *
 * Half a wheelbase. The step is a refinement of an estimate that is already
 * right to second order, so on any road that is not a hairpin it is single
 * millimetres; the cap is there so that the one place the estimate is poor
 * cannot turn one Newton step into the divergent inverse it replaced.
 */
const SAMPLE_STEP_CAP_M = 0.9;
const patchDX = new Float64Array(CONTACT_POINTS.length);
const patchDY = new Float64Array(CONTACT_POINTS.length);
const patchDZ = new Float64Array(CONTACT_POINTS.length);

/**
 * THE ATTITUDE THE DRAWN ROAD PUTS A CAR AT — issue #71.
 *
 * `bankedCarGroundY` answers where the car's ORIGIN goes, which is #3 and which
 * `probe:banking` holds to 2mm on eleven circuits. A car is a rigid body 3.6m
 * long and 1.9m wide, so being right at one point is not being right: drawn
 * level with the world on Spa's 18.7 per cent gradient it buries an axle 337mm,
 * and on Zandvoort's 18 degrees of banking it buries a tyre 313mm.
 *
 * This reads the SAME surface at the car's own EIGHT CONTACT PATCHES, fits the
 * plane through them by least squares, and hands it to
 * `CarAttitude.surfaceAttitude` — the shared rule `Renderer.syncCars` and
 * `CameraDirector` both go through. It lives here rather than in `CarAttitude`
 * because the surface is this file's business and nothing else's;
 * `CarAttitude` stays free of three and of the track model, which is what lets
 * a probe drive the angle rule on its own.
 *
 * Eight and not four. Sampling at the axle and tyre-centre lines was the first
 * version and it is not enough: the road is a curved surface and a car is a
 * flat plate, so a plane pinned through two pairs of points can still leave the
 * corners of the plate anywhere. The eight points a car actually stands on are
 * both the question that was asked and the least total error available to a
 * rigid body.
 *
 * FORWARD ONLY, AND THAT IS THE WHOLE DESIGN. The obvious implementation asks
 * "what is the road doing at the world point 1.8m ahead of the car", which
 * needs the world -> (s, lateral) inverse. That inverse is a fixed point whose
 * contraction factor is `|1 - lateral * curvature|`, and at a hairpin apex that
 * is close to zero: measured, a two-step version of it was wrong by 277mm at
 * Monaco s=336 — the tightest span on the calendar — 122mm at Spa and 98mm at
 * COTA, which is the same order as the defect it was there to correct. So
 * nothing is inverted. The samples are placed in TRACK space, where the map is a
 * straight evaluation, corrected for the arc against the chord and for the
 * interpolated road heading, and then pushed onto the patch's true world
 * position by ONE CLAMPED REFINEMENT STEP — a refinement of an estimate that is
 * already right to second order, which is a different thing from a solver
 * started at nothing.
 *
 * AND THE FIT IS NOT ENOUGH ON ITS OWN — see `lift`. Any plane through a curved
 * surface has the surface on both sides of it.
 *
 * @param heading the car's own drawn heading, radians. Not the track's: a car
 *                crossing the road at a slip angle is pitched by the slope
 *                along ITS nose, not along the centreline's.
 * @param patches optional, `3 * CONTACT_POINTS.length` long: receives the world
 *                (x, y, z) this function read the surface at, per contact
 *                patch. `probe:crashrest` takes it so that it can raycast the
 *                drawn triangles AT THE POINTS THIS SAMPLED and so measure the
 *                mesh's own departure from the placement rule separately from
 *                the attitude's — without restating this function's sampling,
 *                which is the whole reason the rule lives in one place.
 */
export function roadPoseUnderCar(
  track: TrackSpline, s: number, lateral: number, heading: number, out: SurfacePose,
  patches?: Float64Array,
): SurfacePose {
  // The contact patches, in TRACK space. `delta` is how far the car is turned
  // out of the road's own direction, so a car running straight samples straight
  // along the lap and a car at an angle samples across it.
  //
  // THE ROAD'S HEADING IS INTERPOLATED HERE, not `track.headingAt`, which snaps
  // to a node. Nodes are 3.00m apart and Monaco's tightest span turns fifty
  // degrees across one of them, so a snapped heading is up to twenty-five
  // degrees out exactly where the sampling has to be most careful.
  const count = track.count;
  const w = ((s % track.length) + track.length) % track.length;
  const f = (w / track.length) * count;
  const i0 = Math.floor(f) % count;
  const i1 = (i0 + 1) % count;
  const ft = f - Math.floor(f), fg = 1 - ft;
  let frameNX = track.nx[i0] * fg + track.nx[i1] * ft;
  let frameNZ = track.nz[i0] * fg + track.nz[i1] * ft;
  const nLen = Math.hypot(frameNX, frameNZ) || 1;
  frameNX /= nLen; frameNZ /= nLen;
  // `nx`/`nz` are the tangent turned a quarter turn, so the tangent back out of
  // them is (-nz, nx) and the heading is `atan2(tx, tz)`.
  const delta = heading - Math.atan2(-frameNZ, frameNX);
  const cd = Math.cos(delta), sd = Math.sin(delta);

  // ARC AGAINST CHORD. A metre of travel at `lateral` metres off the centreline
  // is `1 + lateral * curvature` metres of the CENTRELINE's own arc length, and
  // at Monaco's hairpin that factor reaches 1.5. Without it the front axle is
  // sampled a third of a metre from where it is, which on a twelve per cent
  // grade is 40mm of height — the same order as the whole defect. Positive
  // curvature is a RIGHT turn and `lateral` is the car's LEFT, so the outside
  // of the corner gets the longer arc, which is the sign below.
  const kappa = track.curvature[i0] * fg + track.curvature[i1] * ft;
  const arc = 1 + lateral * kappa;
  const alongScale = Math.abs(arc) > 0.2 ? 1 / arc : 1;

  const rootY = bankedCarGroundY(track, s, lateral);
  track.toWorld(s, lateral, groundProbe);
  const x0 = groundProbe.x, z0 = groundProbe.y;

  // The contact patch's world position is EXACTLY known — it is a rigid offset
  // from the car — and the whole difficulty is that the surface can only be
  // asked in track space. `sh`/`ch` turn the car's own frame into world.
  const sh = Math.sin(heading), ch = Math.cos(heading);

  const n = CONTACT_POINTS.length;
  let mx = 0, my = 0, mz = 0;
  for (let k = 0; k < n; k++) {
    const [lx, lz] = CONTACT_POINTS[k];
    // Car frame -> track frame. The car's +x is its LEFT, which is +lateral
    // when the car is square to the road.
    let ss = s + (lz * cd - lx * sd) * alongScale;
    let ll = lateral + lx * cd + lz * sd;

    // ONE CORRECTION STEP, against where the patch actually is. Everything
    // above is first order in the offset, and at Monaco's hairpin — a 9.2m
    // radius on a 10m-wide road — first order is not enough: the arc's own
    // sagitta over the 1.8m to an axle is 176mm of lateral, and the outboard
    // arm swings with it. So the estimate is compared against the patch's true
    // world position and pushed onto it in the track frame there.
    //
    // A REFINEMENT AND NOT A SOLVER, deliberately. The world -> track fixed
    // point contracts by `|1 - lateral * curvature|`, which a hairpin drives
    // toward zero — a two-step version of it, used as the whole mapping, was
    // wrong by 277mm at this very node. Started from an estimate that is
    // already right to second order it is a strict improvement, and the step is
    // clamped to half a wheelbase so that it cannot become the divergent thing
    // it replaced.
    const targetX = x0 + lx * ch + lz * sh;
    const targetZ = z0 - lx * sh + lz * ch;
    track.toWorld(ss, ll, groundProbe);
    {
      const ex = targetX - groundProbe.x, ez = targetZ - groundProbe.y;
      const fw = ((ss % track.length) + track.length) % track.length;
      const ff = (fw / track.length) * count;
      const j0 = Math.floor(ff) % count;
      const j1 = (j0 + 1) % count;
      const jt = ff - Math.floor(ff), jg = 1 - jt;
      let jnx = track.nx[j0] * jg + track.nx[j1] * jt;
      let jnz = track.nz[j0] * jg + track.nz[j1] * jt;
      const jl = Math.hypot(jnx, jnz) || 1;
      jnx /= jl; jnz /= jl;
      const along = ex * -jnz + ez * jnx;
      const across = ex * jnx + ez * jnz;
      const CAP = SAMPLE_STEP_CAP_M;
      ss += Math.max(-CAP, Math.min(CAP, along));
      ll += Math.max(-CAP, Math.min(CAP, across));
      track.toWorld(ss, ll, groundProbe);
    }

    patchDX[k] = groundProbe.x - x0;
    patchDZ[k] = groundProbe.y - z0;
    const y = bankedCarGroundY(track, ss, ll);
    if (patches) {
      patches[k * 3] = groundProbe.x;
      patches[k * 3 + 1] = y;
      patches[k * 3 + 2] = groundProbe.y;
    }
    patchDY[k] = y - rootY;
    mx += patchDX[k]; my += patchDY[k]; mz += patchDZ[k];
  }
  mx /= n; my /= n; mz /= n;

  // Least-squares plane y = a*dx + b*dz + c through the eight, solved on the
  // centred coordinates so `c` drops out.
  let sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0;
  for (let k = 0; k < n; k++) {
    const dx = patchDX[k] - mx, dz = patchDZ[k] - mz, dy = patchDY[k] - my;
    sxx += dx * dx; sxz += dx * dz; szz += dz * dz;
    sxy += dx * dy; szy += dz * dy;
  }
  const det = sxx * szz - sxz * sxz;
  let gradX = 0, gradZ = 0;
  if (Math.abs(det) > 1e-9) {
    gradX = (szz * sxy - sxz * szy) / det;
    gradZ = (sxx * szy - sxz * sxy) / det;
  }
  surfaceAttitude(gradX, gradZ, heading, out);

  // AND THE CAR HAS TO STAND ON TOP OF THE PLANE, NOT THROUGH IT.
  //
  // The origin is placed at `bankedCarGroundY` — issue #3, and `probe:banking`
  // holds that to 2mm — and the plane is pinned through it. Wherever the road
  // has vertical curvature, a plane pinned through the MIDDLE of a 3.6m car
  // runs below the surface at both ends: measured on the drawn triangles, 42mm
  // at Spa on the drop out of La Source, 59mm at COTA's turn 1 climb and 39mm
  // at Zandvoort. Every contact point was under the asphalt, which is the
  // reported bug in miniature and not a rounding error.
  //
  // So the origin rises by the deepest of the eight, and a car in a compression
  // rides on its axles with its middle clear — which is what a car in a
  // compression does. Over a CREST the residuals are the other sign and the
  // lift is zero: a rigid plate on a crest teeters on its middle and its axles
  // hang, and that is also what a car does. It is clamped rather than signed
  // for exactly that reason; a signed correction would push the middle of the
  // car through the road over every brow on the calendar.
  let lift = 0;
  for (let k = 0; k < n; k++) {
    const over = patchDY[k] - (gradX * patchDX[k] + gradZ * patchDZ[k]);
    if (over > lift) lift = over;
  }
  out.lift = lift;
  return out;
}

const Y_LINE = 0.035;
const Y_KERB = 0.055;

/**
 * Height of painted markings above the local road surface, in metres.
 *
 * Exported so a probe can find the paint in the built geometry without having
 * to guess at it — the edge line has to be tested for where it actually IS,
 * not for where the code that draws it says it should be.
 */
export const PAINT_HEIGHT_M = Y_LINE;

/**
 * Width of the white line at the edge of the racing surface, in metres.
 *
 * The line is painted INBOARD of `track.width * 0.5`, so its OUTER edge lies
 * exactly on the half-width the simulation and race control use. That is the
 * regulation boundary — the line itself is part of the track — and it is why
 * `RaceControlManager.checkTrackLimits` can compare against `halfWidthAt`
 * directly with no offset of its own.
 */
export const EDGE_LINE_WIDTH_M = 0.14;

/**
 * Width of the start/finish line, measured along the track, metres.
 *
 * A real one is painted about half a metre wide. It is a LINE.
 */
const START_LINE_W_M = 0.5;
/** Width of a DRS detection or activation mark, along the track, metres. */
const DRS_MARK_W_M = 0.4;

/**
 * Clearance small trackside furniture keeps from every part of the circuit.
 *
 * Deliberately tight. A gantry post and a braking board are meant to be beside
 * the road — pushing them behind the run-off would make the boards unreadable
 * and put the start/finish gantry in a field. This is enough that a car pinned
 * against the barrier cannot reach them, and no more.
 */
const FURNITURE_CLEARANCE_M = 1.2;

const BASE_COLOUR = {
  // Asphalt's real albedo is around 0.10, which is sRGB 0x58 — not the near
  // black it is usually guessed at. The previous 0x1d survived daylight only
  // because a 2.6-intensity sun was compensating for it; under floodlights it
  // collapsed to a void with a car floating over it, while the reference
  // footage has night asphalt sitting at a comfortable mid grey. Dry road that
  // has been rubbered in is darker than fresh.
  //
  // 0x44 was still too dark: its light is 0.06, half of what a worn road gives
  // back, and a sunlit straight came out at 55 of 255 where a broadcast shows
  // 110. The photograph on top is warm already, so this is not.
  asphalt: new THREE.Color(0x5e5f60),
  asphaltDark: new THREE.Color(0x525354),
  /** Scratch for the along-track shade drift; never read directly. */
  asphaltMix: new THREE.Color(),
  /** Pale, dusty gravel: what a run-off trap is actually filled with. */
  gravel: new THREE.Color(0x81786a),
  whiteLine: new THREE.Color(0xd8dade),
  kerbA: new THREE.Color(0xc8353c),
  kerbB: new THREE.Color(0xe8e8ea),
  /**
   * Astroturf beyond the kerb.
   *
   * A dark, slightly blue-shifted green — synthetic grass under floodlights is
   * noticeably deader than the real thing beside it, which is what makes it
   * read as a mat rather than as a lawn.
   */
  astroturf: new THREE.Color(0x2c6136),
  grass: new THREE.Color(0x456a34),
  desert: new THREE.Color(0x8a7355),
  wall: new THREE.Color(0x9aa0a8),
  /** Painted stripe along the top of a street circuit's wall. */
  wallStripe: new THREE.Color(0xd8dce2),
  /** Under a flyover, and other concrete in the shade. */
  wallBase: new THREE.Color(0x6f757e),
  pit: new THREE.Color(0x474a4e),
  startLine: new THREE.Color(0xe8e8ea),
  /** Pit wall: pale concrete behind its boards. */
  pitWallFace: new THREE.Color(0xd7dade),
  pitWallTop: new THREE.Color(0xb6bbc1),
  /** Pit-lane edge kerbing. Blue down the wall, green round the entry road. */
  pitKerbBlue: new THREE.Color(0x1d4fa0),
  pitKerbGreen: new THREE.Color(0x1b7a42),
  /** The stop bar inside a pit box: yellow, so it reads against the asphalt. */
  pitBoxMark: new THREE.Color(0xd8c23a),
  /** Box outline on the pale garage apron, where white would vanish. */
  pitBoxEdge: new THREE.Color(0xd9dcdf),
};

/**
 * Accumulates triangles with vertex colours into one buffer.
 * Building typed arrays up front and filling them beats pushing onto JS arrays
 * for a mesh this size.
 */
/** A drop beside the road taller than this is held up by concrete. */
const RETAINED_M = 1.6;
const RETAINING = new THREE.Color(0x84827b);

class StripBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];

  /** Adds a quad as two triangles, with a flat colour and an up-facing normal. */
  quad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    colour: THREE.Color,
  ): void {
    // Triangle winding: (a,b,c) and (a,c,d), counter-clockwise seen from above.
    this.tri(ax, ay, az, bx, by, bz, cx, cy, cz, colour);
    this.tri(ax, ay, az, cx, cy, cz, dx, dy, dz, colour);
  }

  /**
   * Adds a ground quad, with each of its two triangles wound to face UP.
   *
   * Backface culling reads the WINDING, not the normal: three.js draws these
   * meshes with `side: FrontSide`, and a front face is one whose vertices run
   * counter-clockwise as seen from the camera. `tri` below flips the stored
   * normal so the lighting is right either way, which is exactly what makes a
   * wrongly wound quad so hard to spot — it is not mis-lit, it is absent.
   *
   * Two things produce a wrongly wound ground quad here.
   *
   * The first is writing the corners out in a fixed order on both sides of the
   * car. Inner-then-outer runs the signed lateral coordinate upward on the left
   * and downward on the right, so the same code that draws the left-hand white
   * line deletes the right-hand one.
   *
   * The second cannot be fixed by ordering at all: where a corner's radius is
   * smaller than the track's half width — COTA's turn 11 is, at fifteen metres
   * of road round a hairpin — the inner edge of the road sweeps BACKWARDS, and
   * the quad folds into a bowtie whose two triangles genuinely face opposite
   * ways. Deciding per triangle is the only thing that covers both, and the
   * cost is one cross product on a mesh built once at load.
   */
  quadFlat(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    colour: THREE.Color,
  ): void {
    this.triUp(ax, ay, az, bx, by, bz, cx, cy, cz, colour);
    this.triUp(ax, ay, az, cx, cy, cz, dx, dy, dz, colour);
  }

  private triUp(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    colour: THREE.Color,
  ): void {
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (up >= 0) this.tri(ax, ay, az, bx, by, bz, cx, cy, cz, colour);
    else this.tri(ax, ay, az, cx, cy, cz, bx, by, bz, colour);
  }

  /**
   * A ground quad wound to face up, carrying a normal supplied by the caller.
   *
   * `quadFlat` derives each triangle's normal from its own corners, which is
   * right for a quad that is genuinely flat and wrong for one that is not: over
   * a hairpin the sweep turns fifty degrees in three metres, and the normal that
   * comes back off the resulting warped quadrilateral can be seventy-six degrees
   * off vertical. Where the surface's true normal is known — and for a road it
   * always is — this takes it instead.
   *
   * The winding decision is `quadFlat`'s, unchanged and NOT optional. It is what
   * makes the same loop draw both sides of the road: written in a fixed corner
   * order, the signed lateral runs upward on the left and downward on the right,
   * so the code that draws the left-hand white line deletes the right-hand one.
   * That is a bug this file has already had once.
   */
  quadUp(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    n: readonly number[],
    colour: THREE.Color,
  ): void {
    this.triUpN(ax, ay, az, bx, by, bz, cx, cy, cz, n, colour);
    this.triUpN(ax, ay, az, cx, cy, cz, dx, dy, dz, n, colour);
  }

  /**
   * ONE up-facing triangle carrying a normal supplied by the caller.
   *
   * `quadUp`'s single triangle. It exists because the road is no longer swept
   * as quads across its width: two node rows carrying different numbers of
   * vertices are zipped together (see `sweepRoadSpan`), and a zip is a run of
   * triangles rather than a run of quads. True when b and c changed places.
   */
  triUpNormal(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    n: readonly number[],
    colour: THREE.Color,
  ): boolean {
    return this.triUpN(ax, ay, az, bx, by, bz, cx, cy, cz, n, colour);
  }

  private triUpN(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    n: readonly number[],
    colour: THREE.Color,
  ): boolean {
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const push = (x: number, y: number, z: number) => {
      this.positions.push(x, y, z);
      this.normals.push(n[0], n[1], n[2]);
      this.colours.push(colour.r, colour.g, colour.b);
    };
    push(ax, ay, az);
    if (up >= 0) { push(bx, by, bz); push(cx, cy, cz); }
    else { push(cx, cy, cz); push(bx, by, bz); }
    return up < 0;
  }

  /**
   * Adds a quad with an explicit normal at each corner.
   *
   * The face-normal path below is right for flat road surfaces and wrong for
   * anything with curvature in its cross-section: a kerb whose crown and outer
   * roll are genuinely curved gets a hard shading step at every facet if each
   * triangle carries its own normal, which is exactly what made the old
   * three-quad kerb read as a folded strip of card. Supplying the analytic
   * normal of the swept profile instead is the same trick as a smoothing group,
   * and the profile marks its own creases so the inner lip stays sharp.
   */
  quadSmooth(
    ax: number, ay: number, az: number, an: readonly number[],
    bx: number, by: number, bz: number, bn: readonly number[],
    cx: number, cy: number, cz: number, cn: readonly number[],
    dx: number, dy: number, dz: number, dn: readonly number[],
    colour: THREE.Color,
  ): void {
    const push = (
      x: number, y: number, z: number, n: readonly number[],
    ) => {
      this.positions.push(x, y, z);
      this.normals.push(n[0], n[1], n[2]);
      this.colours.push(colour.r, colour.g, colour.b);
    };
    push(ax, ay, az, an); push(bx, by, bz, bn); push(cx, cy, cz, cn);
    push(ax, ay, az, an); push(cx, cy, cz, cn); push(dx, dy, dz, dn);
  }

  tri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    colour: THREE.Color,
  ): void {
    // Face normal from the cross product, so sloped surfaces light correctly.
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }

    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    for (let i = 0; i < 3; i++) this.normals.push(nx, ny, nz);
    for (let i = 0; i < 3; i++) this.colours.push(colour.r, colour.g, colour.b);
  }

  get triangleCount(): number {
    return this.positions.length / 9;
  }

  build(): THREE.BufferGeometry | null {
    if (this.positions.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * How far the ground beside the road extends, per node, per side — run-off,
 * verge and the skirt that drops off the end of it.
 *
 * Extracted from the mesh builder so a probe can measure it without a browser.
 * The defect this exists to catch — a hole at the apex of a tight corner, where
 * the ground beside the road stops being drawn at all — is a property of these
 * numbers rather than of the triangles made from them, so it is answerable
 * headlessly, per node, on all eleven circuits, in a second. See
 * `scripts/probeShoulders.ts`.
 *
 * This has to be capped by the circuit itself, for the same reason the barrier
 * line does. Where a lap runs back close to itself, a nine-metre run-off and
 * the five metres of verge behind it are laid straight over the OTHER section's
 * racing surface, and the skirt at the end of them is a vertical wall of grass
 * dropping through the middle of the road. Suzuka's crossover is the worst case
 * on the calendar - the two sections pass within a quarter of a metre of each
 * other vertically - and COTA's turn 11 hairpin and Monaco's climb out of
 * Sainte Devote do the same thing less violently.
 *
 * The first version of this shipped without the cap and put 6.35m of verge
 * across Suzuka's road, which is a worse artefact than the black line it was
 * added to fix.
 *
 * THE ROAD IS A RIBBON, NOT A STRING OF DISCS, and that distinction is the
 * whole of the "divots in the corners" defect.
 *
 * This used to test the probe against a disc of radius `width/2` at every node,
 * with no lap-distance exclusion, on the reasoning that "the shoulder is always
 * at least half a metre outboard of its own road edge and therefore never
 * inside its own disc". That reasoning holds for a node's OWN disc and for
 * nothing else. A disc is as long as the road is wide — seven and a half metres
 * at Bahrain, two and a half node spacings — so on the inside of a corner the
 * discs belonging to nodes further round the arc swing inboard and cover the
 * ground beside THIS node. The scan then reports that a corner's own asphalt,
 * two nodes along, is a foreign obstruction, and returns zero.
 *
 * It is not a rare case. On the calendar as it stands, 162 node-sides scan to
 * zero and 134 of them are blocked by a node within twelve metres along the
 * lap: every one of the eleven circuits except Suzuka has no genuine crossover
 * at all, and Suzuka's real figure-of-eight accounts for 28 of its 41. Each
 * false zero then propagates: the slope limiter below may only take the
 * shoulder down `SHOULDER_SLOPE_M` per node, so a single spurious zero drags
 * twenty-eight nodes — eighty-four metres — of neighbouring shoulder down with
 * it on each side. Four false zeros at Bahrain's turn one are what leave the
 * entire corner with no run-off, no verge, no astroturf, no kerb and no skirt:
 * just asphalt, and then a one-metre drop straight to the desert floor.
 *
 * So the road is tested as what it is: an oriented slab per node, `halfSlab`
 * long and `width/2` across, exactly the model `narrowWhereTheLapOverlapsItself`
 * already uses to decide the same question about the same geometry. Separation
 * is the largest gap over the four separating axes of the two boxes, which is a
 * lower bound on the true distance and therefore errs toward blocking.
 *
 * Suzuka is the test that this has not simply been loosened into uselessness.
 * Its two legs genuinely cross, their centrelines pass within a quarter of a
 * metre vertically, and the slab test blocks them exactly as the disc test did:
 * a real crossover has the other road under the probe, not two nodes up its own
 * arc, and no amount of correct longitudinal extent makes that go away.
 */
export function computeShoulders(
  track: TrackSpline, world: WorldModel, runoffW: number,
): { left: Float64Array; right: Float64Array } {
  const count = track.count;
  const barrierAt = (node: number, side: -1 | 1): number =>
    (side > 0 ? world.barrierOffsets.left : world.barrierOffsets.right)[node];
    const nodeM = track.length / count;

    /**
     * The road, as the quadrilaterals it is actually drawn as.
     *
     * One per span, corners in order: near-left, far-left, far-right,
     * near-right. Deliberately not a slab of chosen length per node — there is
     * no length to choose. The quads tile the ribbon exactly, meeting edge to
     * edge at every node, so their union IS the racing surface: no wedge of
     * real asphalt left untested on the outside of a curve, and no invented
     * asphalt reaching up the arc on the inside of one. Both of those are
     * tuning failures the disc model and a fixed-length slab both have, and
     * this has neither.
     */
    const quad = new Float64Array(count * 8);
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      const hj = track.width[j] * 0.5, hk = track.width[k] * 0.5;
      const o = j * 8;
      quad[o] = track.px[j] + track.nx[j] * hj; quad[o + 1] = track.pz[j] + track.nz[j] * hj;
      quad[o + 2] = track.px[k] + track.nx[k] * hk; quad[o + 3] = track.pz[k] + track.nz[k] * hk;
      quad[o + 4] = track.px[k] - track.nx[k] * hk; quad[o + 5] = track.pz[k] - track.nz[k] * hk;
      quad[o + 6] = track.px[j] - track.nx[j] * hj; quad[o + 7] = track.pz[j] - track.nz[j] * hj;
    }

    // A coarse grid over the spans, so the scan stays linear in the node count.
    // `buildTrackMeshes` runs once per session but `probe:shoulders` builds
    // every circuit on the calendar, and a brute-force pass is felt there.
    const CELL = 24;
    const bins = new Map<number, number[]>();
    const binKey = (gx: number, gz: number): number => (gx * 73856093) ^ (gz * 19349663);
    for (let j = 0; j < count; j++) {
      const o = j * 8;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let c = 0; c < 4; c++) {
        const qx = quad[o + c * 2], qz = quad[o + c * 2 + 1];
        if (qx < x0) x0 = qx; if (qx > x1) x1 = qx;
        if (qz < z0) z0 = qz; if (qz > z1) z1 = qz;
      }
      for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) {
        for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
          const k = binKey(gx, gz);
          const bin = bins.get(k);
          if (bin) bin.push(j);
          else bins.set(k, [j]);
        }
      }
    }
    /** Largest span a road quad spans, for the grid query's reach. */
    let quadReach = 0;
    for (let j = 0; j < count; j++) {
      const o = j * 8;
      for (let c = 0; c < 4; c++) {
        quadReach = Math.max(quadReach, Math.hypot(
          quad[o + c * 2] - track.px[j], quad[o + c * 2 + 1] - track.pz[j],
        ) + nodeM);
      }
    }

    /**
     * True when a probe box stands at least `margin` clear of every road quad.
     *
     * `(pnx, pnz)` is the probe's across axis and `(ptx, ptz)` its along axis;
     * `halfX`/`halfZ` are its half extents on those. Separating-axis test over
     * the probe's two axes and the quad's four edge normals, taking the largest
     * gap: exact when the closest features are a face and a vertex, and
     * understating the distance by at most a factor of root two corner to
     * corner — so it can refuse a shoulder that would just have fitted and can
     * never grant one that would not.
     */
    const clearOfRoad = (
      x: number, z: number,
      pnx: number, pnz: number, ptx: number, ptz: number,
      halfX: number, halfZ: number, margin: number,
    ): boolean => {
      const probeReach = Math.hypot(halfX, halfZ) + margin + quadReach;
      const g0x = Math.floor((x - probeReach) / CELL);
      const g1x = Math.floor((x + probeReach) / CELL);
      const g0z = Math.floor((z - probeReach) / CELL);
      const g1z = Math.floor((z + probeReach) / CELL);
      const seen = new Set<number>();
      // Corner offsets from the probe, reused per candidate.
      const rx = [0, 0, 0, 0], rz = [0, 0, 0, 0];
      for (let gx = g0x; gx <= g1x; gx++) {
        for (let gz = g0z; gz <= g1z; gz++) {
          const bin = bins.get(binKey(gx, gz));
          if (!bin) continue;
          for (const j of bin) {
            if (seen.has(j)) continue;
            seen.add(j);
            const o = j * 8;
            for (let c = 0; c < 4; c++) {
              rx[c] = quad[o + c * 2] - x;
              rz[c] = quad[o + c * 2 + 1] - z;
            }
            /** Gap between the two shapes' shadows on one unit axis. */
            const gapOn = (ax: number, az: number): number => {
              const r = halfX * Math.abs(pnx * ax + pnz * az)
                + halfZ * Math.abs(ptx * ax + ptz * az);
              let lo = Infinity, hi = -Infinity;
              for (let c = 0; c < 4; c++) {
                const p = rx[c] * ax + rz[c] * az;
                if (p < lo) lo = p;
                if (p > hi) hi = p;
              }
              return Math.max(lo - r, -r - hi);
            };
            let sep = Math.max(gapOn(pnx, pnz), gapOn(ptx, ptz));
            for (let c = 0; c < 4 && sep < margin; c++) {
              const d = (c + 1) & 3;
              let ex = rz[c] - rz[d], ez = rx[d] - rx[c];
              const len = Math.hypot(ex, ez);
              if (len < 1e-9) continue;
              ex /= len; ez /= len;
              const g = gapOn(ex, ez);
              if (g > sep) sep = g;
            }
            if (sep < margin) return false;
          }
        }
      }
      return true;
    };
    // The narrowest shoulder the scan can report — and it has to be wide
    // enough to pass its own first test, which it was not.
    //
    // The probe box is 0.5m across, so its inner face sits `d - 0.25` from the
    // road edge, and the test demands `SHOULDER_CLEARANCE_M` of daylight there.
    // Starting at 0.5 asked for 0.4m of clearance from something 0.25m away:
    // the first sample failed on the node's OWN road, every scan broke
    // immediately, and `shoulderAt` returned zero for every node of every
    // circuit on the calendar. What that cost is not subtle — the run-off, the
    // verge, the skirt and the KERBS are all gated on it, so no circuit in the
    // game had a red-and-white kerb anywhere on it.
    const MIN_M = SHOULDER_CLEARANCE_M + 0.25 + 0.1;
    const out = { left: new Float64Array(count), right: new Float64Array(count) };

    for (const side of [-1, 1] as const) {
      const arr = side > 0 ? out.left : out.right;
      for (let i = 0; i < count; i++) {
        const hw = track.width[i] * 0.5;
        // Reach out to the wall, plus a metre so the verge passes behind it
        // rather than stopping exactly on it and showing a seam.
        const bar = barrierAt(i, side);
        const want = Math.max(runoffW, (bar > 0 ? bar : VERGE_FALLBACK_M) + 1);
        // Scanned OUTWARD from the road edge and stopped at the first blocked
        // width, rather than inward from the widest and stopped at the first
        // clear one.
        //
        // The difference matters because the slope limiter below is allowed to
        // reduce a node's shoulder to match its neighbours. Taking the largest
        // clear width says nothing about the widths inside it, and where
        // another section of circuit passes between them — which is precisely
        // the case this exists for — a node with five metres clear can have one
        // metre blocked. The limiter would then quietly move the shoulder onto
        // the other road. Scanning outward makes the answer monotone: every
        // width from the road edge up to `w` is clear, so any reduction is
        // still clear.
        //
        // 0 means "no shoulder here at all", and it is the right answer at a
        // crossover. Suzuka's two sections pass within a quarter of a metre of
        // each other vertically, so there is no width — not even half a metre —
        // at which the ground beside one of them is clear of the other. Drawing
        // the narrowest thing that fits is exactly wrong there: it puts a
        // vertical skirt of grass through the middle of the road. A short gap
        // where the ground plane shows is the lesser artefact, and it is what
        // was there before this strip existed.
        let w = 0;
        for (let d = MIN_M; d <= want; d += 0.5) {
          const lat = side * (hw + d);
          // Probed ACROSS the road only, with no extent along it.
          //
          // The old box was half a node long, and on a curve that length is not
          // free: a straight three-metre box sitting beside a bending road has
          // its ends nearer the asphalt than its middle, so the clearance it
          // demands grows with curvature. Between MIN_M and the 0.4m margin
          // there is only 0.35m of slack, and a curvature of 1/17m — an
          // ordinary second-gear corner — eats all of it. That is a second way
          // of failing at exactly the same corners as the discs did.
          //
          // Nothing is lost by dropping it, because the longitudinal guarantee
          // is not this box's job. The erosion pass below takes each node's
          // width down to the smallest its immediate neighbours can also stand
          // behind, which is the same statement and is applied where the sweep
          // actually needs it. The two mechanisms were doing one job twice, and
          // the one that also coupled to curvature is the one to lose.
          if (!clearOfRoad(
            track.px[i] + track.nx[i] * lat, track.pz[i] + track.nz[i] * lat,
            track.nx[i], track.nz[i], track.tx[i], track.tz[i],
            0.25, 0, SHOULDER_CLEARANCE_M,
          )) break;
          w = d;
        }
        arr[i] = w;
      }

      // --- Erode by one node --------------------------------------------
      //
      // Each width above was tested at its own station and nowhere else, so it
      // vouches for the ground at that station and no further. The strips are
      // swept between stations, and a station's quad reaches into its
      // neighbours' territory — so a node may only claim a width its
      // neighbours can also stand behind. This pass is now the ONLY thing
      // providing that guarantee; see the probe call above for why the box it
      // used to be shared with had to give the job up.
      //
      // The old sweep got this for free and by accident, by taking the smaller
      // of a span's two ends; that is also what made the outer edge a staircase
      // and put a slot through to the ground plane at every tight corner. Doing
      // it here instead keeps the guarantee and leaves the widths continuous,
      // which is what the sweep needs. Without it, Suzuka's crossover puts
      // 0.83m of verge on the other leg's racing surface and `validate:world`
      // says so.
      const eroded = Float64Array.from(arr);
      for (let i = 0; i < count; i++) {
        const p = (i - 1 + count) % count;
        const n = (i + 1) % count;
        eroded[i] = Math.min(arr[p], arr[i], arr[n]);
      }
      arr.set(eroded);

      // Slope-limited both ways, wrapped, downward only, so the shoulder eases
      // in and out instead of stepping — and so smoothing can never push it
      // back over a piece of road the search just moved it off.
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 0; k < count; k++) {
          const i = k % count;
          const p = (i - 1 + count) % count;
          if (arr[i] > arr[p] + SHOULDER_SLOPE_M) arr[i] = arr[p] + SHOULDER_SLOPE_M;
        }
        for (let k = count - 1; k >= 0; k--) {
          const i = k % count;
          const n = (i + 1) % count;
          if (arr[i] > arr[n] + SHOULDER_SLOPE_M) arr[i] = arr[n] + SHOULDER_SLOPE_M;
        }
      }
    }

  return out;
}

/**
 * The heights the ground is known at: the circuit's own cross-section.
 *
 * Five points per sampled node — the centreline, the two edges of the racing
 * surface, and the two outer edges of the ground beside it — at the height
 * those points are actually drawn at, banking and all.
 *
 * THE ROAD EDGES ARE IN HERE BECAUSE OF BANKING. Without them the field knew
 * the surface only at the centreline and out at the barrier, and across the
 * width of a banked corner it interpolated between the two — while the road
 * itself tilts. At Zandvoort's 18-degree corners the road's lower edge is 2.4m
 * below its centreline, so the terrain, which was following the centreline,
 * came out HALF A METRE ABOVE THE RACING SURFACE and stood there as patches of
 * sand on the road. `validate:world` found it; five points fix it, because now
 * the nearest thing the ground knows about under the road is the road.
 *
 * Exported so `probe:shoulders` measures the ground the renderer builds rather
 * than a second implementation of it. The last two defects in this file were
 * both two copies of one formula drifting apart.
 */
export function groundSamples(
  track: TrackSpline, shoulders: { left: Float64Array; right: Float64Array },
): GroundSamples {
  const count = track.count;
  const n = Math.max(1, Math.floor(count / GROUND_SAMPLE_STRIDE));
  const per = 5;
  const x = new Float64Array(n * per);
  const z = new Float64Array(n * per);
  const y = new Float64Array(n * per);
  const r = new Float64Array(n * per);
  const lats = new Array<number>(per);

  for (let k = 0; k < n; k++) {
    const i = (k * GROUND_SAMPLE_STRIDE) % count;
    const hw = track.width[i] * 0.5;
    const bank = track.banking[i];
    const foot = hw + Math.max(shoulders.left[i], shoulders.right[i]) + 2;

    // A shoulder of zero puts its outer edge on the road edge, which is still
    // the right height for it.
    lats[0] = 0;
    lats[1] = hw;
    lats[2] = -hw;
    lats[3] = hw + Math.max(0, shoulders.left[i]);
    lats[4] = -(hw + Math.max(0, shoulders.right[i]));
    for (let q = 0; q < per; q++) {
      const lat = lats[q];
      const o = k * per + q;
      x[o] = track.px[i] + track.nx[i] * lat;
      z[o] = track.pz[i] + track.nz[i] * lat;
      y[o] = track.elevation[i] + bankHeight(bank, lat, hw);
      r[o] = foot;
    }
  }
  return { x, z, y, r };
}

export function buildTrackMeshes(
  track: TrackSpline,
  quality: 'low' | 'high',
  world: WorldModel,
  /** A Formula 2 or 3 race, which has other lines painted across the road. */
  junior = false,
): TrackMeshes {
  const root = new THREE.Group();
  root.name = 'circuit';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const look = lookOf(track.def.id);
  const COLOUR = {
    ...BASE_COLOUR,
    kerbA: new THREE.Color(look.kerb[0]), kerbB: new THREE.Color(look.kerb[1]), astroturf: new THREE.Color(look.mat),
  };
  const count = track.count;
  // Step in nodes. At 3m per node, a step of 2 gives 6m quads — plenty for a
  // stylised look and it halves the triangle count on mobile.
  const step = quality === 'low' ? 3 : 2;

  // One instance shared by every surface, so the whole circuit samples the same
  // two textures and adjacent surfaces line up with no seam between them.
  const detail = new SurfaceDetail();

  const road = new StripBuilder();
  const kerbs = new StripBuilder();
  const lines = new StripBuilder();
  const runoff = new StripBuilder();
  /** Grass verge out to the barrier, and the skirt down to the ground plane. */
  const verge = new StripBuilder();
  const walls = new StripBuilder();
  /** Sponsor boards down both faces of the pit wall, hung with the rest of the hoardings. */
  const pitBoards: { a: number[]; b: number[]; sA: number; sB: number; side: number }[] = [];
  const pit = new StripBuilder();

  const LINE_W = EDGE_LINE_WIDTH_M;

  // The pit lane's full plan and cross-section, derived once and shared by
  // everything below — the lane surface, its paint, its walls, and the decision
  // about which pieces of ordinary trackside furniture have to give way to it.
  const pitGeom = pitLaneGeometry(track.def, track.length);

  /**
   * How far off the track edge the barrier, the fencing and the hoardings
   * stand at this node — or 0 where the pit lane and the paddock take over.
   *
   * Read from the world model rather than derived here. The simulation collides
   * against this same line, and a barrier that is drawn in a different place
   * from the one a car bounces off is precisely the bug that let cars end up on
   * the far side of the fence.
   */
  const barrierAt = (node: number, side: -1 | 1): number =>
    (side > 0 ? world.drawnOffsets.left : world.drawnOffsets.right)[node];
  const crossed = underFlyovers(track, world);

  /**
   * Pushes a piece of trackside furniture out until it is off the circuit.
   *
   * The gantry and the braking boards were placed at a fixed offset from the
   * local node — the same mistake the set dressing was fixed for, left in two
   * places because they are small. Small does not help: a 7.2m gantry post
   * 1.6m off the edge of a street circuit, or a marker board 1.4m off it, sits
   * inside the run-off, and wherever the lap folds back that run-off is another
   * piece of road.
   *
   * @param i     node the object is anchored at
   * @param side  which side of the road, +1 left
   * @param from  starting distance beyond the track edge
   * @param halfX half extent across the road
   * @param halfZ half extent along it
   * @returns the signed lateral offset to use
   */
  const clearLateral = (
    i: number, side: -1 | 1, from: number, halfX: number, halfZ: number,
  ): number => {
    const hw = track.width[i] * 0.5;
    for (let attempt = 0; attempt < 8; attempt++) {
      const lat = side * (hw + from + attempt * 2);
      const x = track.px[i] + track.nx[i] * lat;
      const z = track.pz[i] + track.nz[i] * lat;
      if (world.keepOut.clearOfBox(
        x, z, track.tz[i], track.tx[i], halfX, halfZ, FURNITURE_CLEARANCE_M,
      )) return lat;
    }
    return side * (hw + from);
  };

  const isStreet = track.def.scenery === 'street';
  const runoffW = isStreet ? STREET_RUNOFF_W : RUNOFF_W;
  const runoffColour = new THREE.Color(look.runoff);
  // Between the walls of a street circuit the ground is paved.
  const panel = new THREE.Color();
  const vergeColour = new THREE.Color(isStreet ? 0x5a5d61 : look.ground.base);
  const grass: VergePatches | null = isStreet || track.def.scenery === 'desert'
    ? null : { left: [], right: [], colour: vergeColour.clone() };
  const stones: VergePatches | null = grass && { left: [], right: [], colour: runoffColour };
  // Gravel belongs at corners. Down a straight the grass comes up to the road.
  const gravelAt = grass ? gravelStart(track, runoffW) : new Float32Array(count);
  /** Tufts creep this far onto the gravel, and stones keep off the kerb. */
  const CREEP_M = 0.9;
  const KERB_CLEAR_M = 1.6;

  // How far the ground beside the road reaches, per node, per side. Capped by
  // the circuit itself where the lap folds back onto its own run-off — see
  // `computeShoulders`, which is where all of the reasoning lives.
  const shoulders = computeShoulders(track, world, runoffW);
  const shoulderAt = (node: number, side: -1 | 1): number =>
    (side > 0 ? shoulders.left : shoulders.right)[node];

  // The ground the whole circuit stands on, derived from the circuit's own
  // elevation profile. Everything that used to reference a constant ground
  // height — the skirt below the verge, the plane beyond it — asks this
  // instead. See `Terrain.ts` for why there is no constant any more.
  const terrain = new TerrainField(track, groundSamples(track, shoulders));
  const ground = buildTerrainMesh(track, terrain);
  /** The ground as it is drawn, which is held lower than the field where two levels of road pass. */
  const groundAt = (x: number, z: number): number => ground.sampleAt(x, z);
  let surroundings: { dispose(): void } | null = null;
  let trees: Trees | null = null;

  /** World position at (node, lateral, height). */
  const px = (i: number, lat: number) => track.px[i] + track.nx[i] * lat;
  const pz = (i: number, lat: number) => track.pz[i] + track.nz[i] * lat;
  const py = (i: number, lat: number) =>
    // Banking tilts the surface about the track's centreline, and runs out a
    // few metres beyond its edge — see `bankHeight`.
    track.elevation[i] + bankHeight(track.banking[i], lat, track.width[i] * 0.5);

  // =========================================================================
  // Kerbs
  // =========================================================================
  //
  // A kerb was three flat quads: a ramp, a flat top, a fall. That is a folded
  // strip of card, and it read as one — the two folds are the only lines on it,
  // both dead straight, and the "crown" is a painted stripe lying at a constant
  // 55mm. A real kerb is an extruded concrete section: a chamfer where it meets
  // the asphalt so a car can ride it, a domed crown, and a rolled outer edge
  // falling away to the run-off. That section is the entire reason a kerb reads
  // as a solid object — the highlight travelling along the roll is what gives
  // it thickness, and it is the same highlight on every kerb at every circuit.
  //
  // Offsets are metres outboard of the white line; heights are metres above the
  // run-off plane. `hard` splits the normal so a crease stays a crease.
  const KERB_PROFILE: readonly { off: number; y: number; hard?: boolean }[] = [
    { off: 0.000, y: Y_ROAD, hard: true },
    { off: 0.055, y: Y_ROAD + 0.008 },
    { off: 0.155, y: Y_KERB * 0.50 },
    { off: 0.275, y: Y_KERB * 0.89 },
    { off: 0.410, y: Y_KERB * 1.00 },
    { off: 0.620, y: Y_KERB * 1.07 },
    { off: 0.830, y: Y_KERB * 0.99 },
    { off: 0.945, y: Y_KERB * 0.77 },
    { off: 1.045, y: Y_KERB * 0.37 },
    { off: 1.115, y: Y_RUNOFF + 0.007 },
    // A whisker above the run-off plane rather than exactly on it, so the two
    // surfaces meet without sharing a coplanar edge to fight over.
    { off: 1.185, y: Y_RUNOFF + 0.0015, hard: true },
  ];

  /**
   * Per-segment cross-section normals, in (outboard, up).
   *
   * Averaged across a joint unless one of its ends is marked hard, which is
   * what makes the crown and the outer roll shade as curves and leaves the lip
   * against the asphalt as an edge.
   */
  const KERB_SEG = (() => {
    const n = KERB_PROFILE.length - 1;
    const face: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const doff = KERB_PROFILE[i + 1].off - KERB_PROFILE[i].off;
      const dy = KERB_PROFILE[i + 1].y - KERB_PROFILE[i].y;
      const len = Math.hypot(doff, dy) || 1;
      face.push([-dy / len, doff / len]);
    }
    const blend = (u: [number, number], v: [number, number]): [number, number] => {
      const x = u[0] + v[0], y = u[1] + v[1];
      const len = Math.hypot(x, y) || 1;
      return [x / len, y / len];
    };
    return face.map((f, i) => ({
      face: f,
      n0: i > 0 && !KERB_PROFILE[i].hard ? blend(f, face[i - 1]) : f,
      n1: i < n - 1 && !KERB_PROFILE[i + 1].hard ? blend(f, face[i + 1]) : f,
    }));
  })();

  /**
   * Longitudinal stations per node step.
   *
   * The old kerb inherited the road's 6m quads, so its red and white bands were
   * six metres long — three times a real one, which is why they read as painted
   * blocks rather than as kerbing. Subdivided to about a metre, which is both
   * the right band length and enough resolution for the section to follow a
   * corner instead of chording across it.
   */
  const KERB_SUB = quality === 'low' ? 2 : Math.max(2, Math.round((step * (track.length / count)) / 1.0));

  /**
   * Interpolated track frame between two nodes.
   *
   * Walks the NODE polyline from `a` to `b` rather than the straight chord
   * between them, which matters because `b` is `step` nodes further on and the
   * nodes in between are the circuit. `TrackSpline.project` measures a car's
   * lateral position against that same polyline, so a surface built on it is
   * built on exactly the boundary race control judges against; a surface built
   * on the chord is not. At six metres a chord across a hairpin cuts nearly a
   * quarter of a metre inside the real edge, and the white line drawn on it
   * showed the driver a limit a quarter of a metre tighter than the one being
   * enforced.
   *
   * Subdividing alone did not fix that — the old version lerped a to b directly,
   * so every substep landed on the same chord and the kerb's own claim to
   * "follow a corner instead of chording across it" was not true either.
   */
  const frameLerp = (a: number, b: number, f: number) => {
    const span = ((b - a) % count + count) % count || count;
    const u = f * span;
    const k = Math.min(span - 1, Math.floor(u));
    const t = u - k;
    const i = (a + k) % count;
    const j = (i + 1) % count;
    const g = 1 - t;
    let nx = track.nx[i] * g + track.nx[j] * t;
    let nz = track.nz[i] * g + track.nz[j] * t;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    return {
      x: track.px[i] * g + track.px[j] * t,
      z: track.pz[i] * g + track.pz[j] * t,
      nx, nz,
      elev: track.elevation[i] * g + track.elevation[j] * t,
      bank: track.banking[i] * g + track.banking[j] * t,
      hw: (track.width[i] * g + track.width[j] * t) * 0.5,
    };
  };

  /**
   * How far the ground beside the road reaches at an interpolated station.
   *
   * The exact counterpart of `frameLerp`, walking the same node polyline with
   * the same parameter, so a station's width is the same number whichever of
   * the two spans meeting there asks for it. That identity is the whole fix for
   * the hole at the apex: two neighbouring spans that agree at their shared
   * station cannot leave a slot between them.
   */
  const shoulderLerp = (a: number, b: number, f: number, side: -1 | 1): number => {
    const arr = side > 0 ? shoulders.left : shoulders.right;
    const span = ((b - a) % count + count) % count || count;
    const u = f * span;
    const k = Math.min(span - 1, Math.floor(u));
    const t = u - k;
    const i = (a + k) % count;
    const j = (i + 1) % count;
    return arr[i] * (1 - t) + arr[j] * t;
  };

  /** World position at a frame station and a signed lateral offset. */
  const framePt = (
    s: ReturnType<typeof frameLerp>, lat: number, dy: number,
  ): readonly [number, number, number] => [
    s.x + s.nx * lat,
    s.elev + bankHeight(s.bank, lat, s.hw) + dy,
    s.z + s.nz * lat,
  ];

  /**
   * Unit normal of the road surface over one swept station pair.
   *
   * Built from the two directions the surface actually runs in — along the
   * road, from one station's centre to the next, and across it, which tilts
   * with the banking — rather than from the corners of the quad that will be
   * drawn. Those two agree wherever the road is close to planar and disagree
   * badly where it is not, which is exactly where getting it right matters.
   */
  const surfaceNormal = (
    s0: ReturnType<typeof frameLerp>, s1: ReturnType<typeof frameLerp>,
  ): readonly [number, number, number] => {
    // Along the road, including its gradient.
    const ax = s1.x - s0.x, ay = s1.elev - s0.elev, az = s1.z - s0.z;
    // Across it: +1m of lateral drops the surface by tan(bank).
    const bank = s0.bank !== 0 ? Math.tan(s0.bank) : 0;
    const bx = s0.nx, by = -bank, bz = s0.nz;
    let nx2 = ay * bz - az * by;
    let ny2 = az * bx - ax * bz;
    let nz2 = ax * by - ay * bx;
    if (ny2 < 0) { nx2 = -nx2; ny2 = -ny2; nz2 = -nz2; }
    const l = Math.hypot(nx2, ny2, nz2);
    return l > 1e-9 ? [nx2 / l, ny2 / l, nz2 / l] : [0, 1, 0];
  };

  /**
   * How far the drawn road may leave `bankedCarGroundY` between two node rows.
   *
   * `probe:banking` §2's bound is 2mm, and this is the number the sweep is
   * asked to hold so that the bound is met rather than approached. A little
   * under it deliberately: `roadLanes` rounds a continuous estimate up to a
   * whole number of columns, and the estimate is first order.
   */
  const ROAD_LANE_TARGET_M = 0.0015;

  /**
   * Cap on columns across the road, per span.
   *
   * A span needing more than this is a hairpin with a gradient on it, and
   * there are single figures of them on the calendar. The cap costs Monaco's
   * s=336 span — a 9.2m centreline radius on a 10m road, the tightest on the
   * calendar — a residue rather than exactness, and it stops one pathological
   * node turning into thousands of triangles.
   */
  const ROAD_LANE_MAX = 64;

  /**
   * COLUMNS EACH NODE ROW OF THE ROAD CARRIES — issue #71's road half.
   *
   * The road was one quad per node across its FULL width. A quad whose two
   * node rows fan is not planar: take the corners
   *
   *   A = c0 + v0*n0   B = c1 + v0*n1   C = c1 + v1*n1   D = c0 + v1*n0
   *
   * and C sits off the plane of A, B, D by, to first order,
   *
   *   |v1 - v0| * | d(tan bank) - fan * gradient |
   *
   * — the lateral span of the quad, times the change in cross-slope across it,
   * plus the angle the frame turns through times how steeply the road climbs.
   * So it is exactly zero on a straight, exactly zero on the flat, and worst
   * where a tight corner has a gradient on it: measured on the drawn triangles,
   * 88.9mm at Spa's La Source, 85.9mm at Monaco's Loews, 83.7mm at COTA's turn
   * 1 and 57.5mm at the Red Bull Ring — against a mesh whose VERTICES are on
   * the placement rule to the last bit, which is why `probe:banking` reported
   * 0.000m for as long as it only sampled vertex rows.
   *
   * The deviation is LINEAR in the lateral span, so splitting the sweep into
   * `n` columns divides it by `n`. That is the whole fix, and it is the same
   * thing the sweep already does along the road for the same reason (see the
   * per-node sub-quads above): a ribbon has two directions and it was only
   * being tessellated in one of them.
   *
   * ADAPTIVE, because a uniform split would be waste almost everywhere: both
   * factors are zero on a straight and zero on the flat, and most of every lap
   * is one or the other.
   *
   * THE COUNT BELONGS TO THE NODE ROW AND NOT TO THE SPAN, and that is not a
   * detail. Two neighbouring spans meet along a row; if each chose its own
   * number of columns, the row would carry two different chains of vertices
   * that are collinear in double precision and NOT collinear once rounded into
   * a Float32 attribute. That is a T-junction, it opens cracks of about 60
   * microns down every node row of the road, and a crack in the middle of the
   * asphalt shows the ground through it — the "weird black lines" this project
   * has already fixed once. Measured with a per-span count: 386 of 19,000
   * vertex-row rays at the racing offset found no triangle at all. So the count
   * is per ROW, both spans meeting there use it, and the two rows of a span are
   * zipped rather than quadded. See `sweepRoadSpan`.
   */
  const roadLaneAt = (() => {
    /** Columns the span from node `i` to node `i+1` needs on its own account. */
    const need = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const width = Math.max(track.width[i], track.width[j]);
      // The angle the road's own frame turns through over the span.
      const fan = Math.abs(Math.atan2(
        track.nx[i] * track.nz[j] - track.nz[i] * track.nx[j],
        track.nx[i] * track.nx[j] + track.nz[i] * track.nz[j],
      ));
      const run = Math.hypot(track.px[j] - track.px[i], track.pz[j] - track.pz[i]);
      const grade = run > 1e-6 ? Math.abs(track.elevation[j] - track.elevation[i]) / run : 0;
      const dBank = Math.abs(
        (track.banking[j] !== 0 ? Math.tan(track.banking[j]) : 0)
        - (track.banking[i] !== 0 ? Math.tan(track.banking[i]) : 0),
      );
      const twist = width * (fan * grade + dBank);
      need[i] = twist > ROAD_LANE_TARGET_M
        ? Math.min(ROAD_LANE_MAX, Math.ceil(twist / ROAD_LANE_TARGET_M))
        : 1;
    }
    // A row serves the span on either side of it, so it has to satisfy the
    // hungrier of the two.
    const rows = new Int32Array(count);
    for (let i = 0; i < count; i++) rows[i] = Math.max(need[(i - 1 + count) % count], need[i]);
    return rows;
  })();

  /**
   * Columns at the node row a swept station sits on.
   *
   * Every station the ROAD is swept at is a node — `frameLerp(a, b, k / step)`
   * with a span of `step` lands exactly on `a + k` — so this is a lookup and
   * not an interpolation. The kerb, the run-off and the verge sweep at
   * fractional stations and none of them goes through here.
   */
  const laneRowAt = (node: number): number => roadLaneAt[((node % count) + count) % count];

  /**
   * Sweeps one span of the road, zipping two node rows that may carry
   * different numbers of vertices.
   *
   * The two rows are walked together and a triangle emitted against whichever
   * one has the nearer next vertex — the standard merge of two chains. Three
   * properties matter and all three are why it is a zip rather than a grid:
   *
   *  - every vertex of a row is shared EXACTLY with the span on its other
   *    side, because the row's vertex set is the row's own property. No
   *    T-junctions, no cracks;
   *  - the outer boundary is untouched. The first and last vertex of every row
   *    are still the road edge at exactly `+/- halfWidth`, and the strip's two
   *    boundary edges are still the chords between them, so the white lines,
   *    the kerbs and the run-off meet the road exactly where they always did;
   *  - with one column on both rows it emits the same two triangles, in the
   *    same order, with the same winding, as the quad it replaced. That is the
   *    78-97% of a lap where the road is straight or flat, and it is
   *    byte-identical there.
   */
  /** For every corner of the road's triangles, in their order: see `lane`. */
  const lanes: number[] = [];
  const marks = brakingMarks(track);
  const sweepRoadSpan = (
    s0: ReturnType<typeof frameLerp>, s1: ReturnType<typeof frameLerp>,
    nA: number, nB: number, rn: readonly number[], colour: THREE.Color, at: number,
  ): void => {
    let p = 0, q = 0;
    /** Metres along, metres across, metres from the racing line, and how hard they brake here. */
    const lane = (far: 0 | 1, share: number): [number, number, number, number] => {
      const n = (at + far) % count, lat = share * (far ? s1 : s0).hw;
      return [(at + far) * (track.length / count), lat, lat - track.lineOffset[n], marks[n]];
    };
    let la = lane(0, -1), lb = lane(1, -1);
    let a = framePt(s0, -s0.hw, Y_ROAD);
    let b = framePt(s1, -s1.hw, Y_ROAD);
    while (p < nA || q < nB) {
      // Strictly `<`, so a tie advances B. That is what makes the one-column
      // case emit the old quad's own diagonal rather than the other one.
      const takeA = q >= nB || (p < nA && (-1 + (2 * (p + 1)) / nA) < (-1 + (2 * (q + 1)) / nB));
      if (takeA) {
        p++;
        const next = framePt(s0, (-1 + (2 * p) / nA) * s0.hw, Y_ROAD), ln = lane(0, -1 + (2 * p) / nA);
        const turned = road.triUpNormal(
          a[0], a[1], a[2], next[0], next[1], next[2], b[0], b[1], b[2], rn, colour,
        );
        lanes.push(...la, ...(turned ? [...lb, ...ln] : [...ln, ...lb]));
        a = next; la = ln;
      } else {
        q++;
        const next = framePt(s1, (-1 + (2 * q) / nB) * s1.hw, Y_ROAD), ln = lane(1, -1 + (2 * q) / nB);
        const turned = road.triUpNormal(
          a[0], a[1], a[2], next[0], next[1], next[2], b[0], b[1], b[2], rn, colour,
        );
        lanes.push(...la, ...(turned ? [...lb, ...ln] : [...ln, ...lb]));
        b = next; lb = ln;
      }
    }
  };

  /** How far a flat strip this wide between two stations is from the ground it stands for. */
  const warpOf = (s0: ReturnType<typeof frameLerp>, s1: ReturnType<typeof frameLerp>, wide: number): number =>
    0.5 * wide * Math.hypot(s1.nx - s0.nx, s1.nz - s0.nz)
      * Math.abs(s1.elev - s0.elev) / Math.max(0.1, Math.hypot(s1.x - s0.x, s1.z - s0.z));

  /** Whether the ground beside the road from node `a` to `b` is laid in narrow strips. */
  const isCut = (a: number, b: number): boolean => track.banking[a] !== 0 || track.banking[b] !== 0
    || warpOf(frameLerp(a, b, 0), frameLerp(a, b, 1), runoffW) / step > WARP_MAX_M;

  /** Sweeps the kerb section from node `a` to node `b` on one side. */
  const sweepKerb = (a: number, b: number, sign: 1 | -1): void => {
    const colourA = ((a / step) & 1) === 0 ? 0 : 1;
    for (let k = 0; k < KERB_SUB; k++) {
      const f0 = k / KERB_SUB;
      const f1 = (k + 1) / KERB_SUB;
      const s0 = frameLerp(a, b, f0);
      const s1 = frameLerp(a, b, f1);
      // Bands alternate along the kerb, continuing the parity of the node step
      // so two adjacent steps never put two reds side by side.
      const band = (colourA * KERB_SUB + k) & 1;
      const colour = band === 0 ? COLOUR.kerbA : COLOUR.kerbB;

      // World position and outboard/up basis at one station and one offset.
      const at = (s: ReturnType<typeof frameLerp>, off: number, y: number) => {
        const lat = sign * (s.hw + off);
        return [
          s.x + s.nx * lat,
          s.elev + bankHeight(s.bank, lat, s.hw) + y,
          s.z + s.nz * lat,
        ] as const;
      };
      // Outboard direction in world, for turning the 2D section normal into 3D.
      const outX = s0.nx * sign, outZ = s0.nz * sign;
      const nrm = (n: readonly [number, number]) =>
        [outX * n[0], n[1], outZ * n[0]] as const;

      // --- Astroturf ------------------------------------------------------
      //
      // The green mat immediately outboard of the kerb. It is not decoration:
      // it is there to be slippery, so that a driver who runs beyond the kerb
      // gets nothing for it, and it is on the exit of very nearly every corner
      // on the calendar. Bahrain has it at every kerb, which is what the
      // reference footage shows and what the circuit looks like from a car —
      // red and white, then green, then sand.
      //
      // Emitted into the KERB builder rather than into one of its own, so it
      // costs no additional draw call and no additional material on a scene
      // that is already running at 96-106 calls. Two triangles per station per
      // side, against the twenty-two the kerb section itself is: about a tenth,
      // and the automatic kerb threshold moving from 400m to 250m has just
      // taken a fifth of the kerbing off the calendar, so the mesh is smaller
      // than it was before either change.
      //
      // Only where there is genuinely room for it beyond the kerb. Where the
      // shoulder runs out — the inside of a hairpin, a crossover — the mat is
      // simply not laid, exactly as the kerb is not.
      const room0 = shoulderLerp(a, b, f0, sign);
      const room1 = shoulderLerp(a, b, f1, sign);
      const astro = Math.min(
        ASTROTURF_W_M,
        room0 - KERB_OUTER_M - SHOULDER_CLEARANCE_M,
        room1 - KERB_OUTER_M - SHOULDER_CLEARANCE_M,
      );
      if (astro > 0.15) {
        // Where a corner climbs as it turns, the verge quad below is warped and
        // comes up through a mat laid flat on it. Lifted by as much as that warp.
        const cut = isCut(a, b);
        const y = Y_ASTRO + Math.min(MAT_LIFT_MAX_M,
          warpOf(s0, s1, cut ? CUT_M : Math.max(room0, room1)) * (KERB_SUB / step));
        const mats = cut ? 3 : 1;
        for (let m = 0; m < mats; m++) {
          const from = KERB_OUTER_M + astro * m / mats, to = KERB_OUTER_M + astro * (m + 1) / mats;
          const g0 = at(s0, from, y);
          const g1 = at(s1, from, y);
          const h1 = at(s1, to, y);
          const h0 = at(s0, to, y);
          kerbs.quadFlat(
            g0[0], g0[1], g0[2], g1[0], g1[1], g1[2],
            h1[0], h1[1], h1[2], h0[0], h0[1], h0[2],
            COLOUR.astroturf,
          );
        }
      }

      for (let i = 0; i < KERB_SEG.length; i++) {
        const p0 = KERB_PROFILE[i];
        const p1 = KERB_PROFILE[i + 1];
        const n0 = nrm(KERB_SEG[i].n0);
        const n1 = nrm(KERB_SEG[i].n1);
        const a0 = at(s0, p0.off, p0.y);
        const b0 = at(s1, p0.off, p0.y);
        const b1 = at(s1, p1.off, p1.y);
        const a1 = at(s0, p1.off, p1.y);
        // Wound so the outward face is front-facing on either side of the car.
        if (sign > 0) {
          kerbs.quadSmooth(
            a0[0], a0[1], a0[2], n0, b0[0], b0[1], b0[2], n0,
            b1[0], b1[1], b1[2], n1, a1[0], a1[1], a1[2], n1, colour,
          );
        } else {
          kerbs.quadSmooth(
            a1[0], a1[1], a1[2], n1, b1[0], b1[1], b1[2], n1,
            b0[0], b0[1], b0[2], n0, a0[0], a0[1], a0[2], n0, colour,
          );
        }
      }
    }
  };

  for (let a = 0; a < count; a += step) {
    const b = (a + step) % count;

    // --- Asphalt ---------------------------------------------------------
    // A slow, irregular drift in shade along the circuit, so the surface reads
    // as asphalt of varying age rather than as a flat colour.
    //
    // This used to darken every fourth quad, which put a hard-edged transverse
    // band across the full width of the road at an exactly regular 24 metre
    // pitch. Regular is the problem: nothing in a real road surface repeats on
    // a fixed interval, so the eye reads the bands as a rendering artefact
    // rather than as resurfacing — a stripe marching up the track in every
    // chase and onboard shot. It was invisible only because the asphalt used to
    // be so dark that a 5-level difference had nowhere to show; lifting the
    // albedo to something realistic exposed it immediately.
    //
    // Two incommensurate sinusoids give an aperiodic wander instead, and the
    // per-quad step is small enough to be a gradient rather than an edge. The
    // hard-edged patch repairs a real circuit does have are already handled,
    // and handled better, by SurfaceDetail's noise-thresholded patch field,
    // which produces blobs with genuine boundaries in world space.
    const drift = 0.5 + 0.5 * Math.sin(a * 0.0143) * Math.sin(a * 0.0067 + 1.7);
    const shade = COLOUR.asphaltMix.copy(COLOUR.asphaltDark).lerp(COLOUR.asphalt, drift);

    // The asphalt and the white lines at its edge are swept together, one
    // sub-quad per NODE rather than one per step, so both land on the polyline
    // the simulation measures against. See `frameLerp`: a single six-metre quad
    // chords across the node in the middle of it, and at a hairpin that put the
    // painted limit a quarter of a metre inside the enforced one.
    //
    // The extra triangles are the cheapest in the scene — two per node for the
    // road and four for the paint, against eleven profile segments per node,
    // per side, for the kerb sitting immediately outboard of them. Measured in
    // the browser, the whole circuit mesh grows 2.0% at Spa, 2.4% at COTA and
    // 5.6% at Monaco, which is the shortest lap and therefore the one where the
    // road is the largest share of it. Draw calls are unchanged at 94.
    for (let k = 0; k < step; k++) {
      const s0 = frameLerp(a, b, k / step);
      const s1 = frameLerp(a, b, (k + 1) / step);
      // The road's normal is KNOWN — it is the normal of the banked road plane
      // at this station — so it is supplied rather than inferred from the
      // corners of the quad. A quad is flat and a piece of road that turns
      // hard is not: at Monaco's hairpin the sweep bends fifty degrees in
      // three metres, and the face normal that comes back off a quadrilateral
      // that warped is up to seventy-six degrees away from vertical. The white
      // line there shaded as a wall and `validate:world` reported it as one,
      // which for a face pointing that way is a fair description. Every corner
      // on the calendar shades better for this; the hairpins simply stop being
      // wrong.
      const rn = surfaceNormal(s0, s1);

      // ACROSS the width as well as along it — see `roadLaneAt`. One column on
      // both rows is the old single quad, byte for byte, and one column is what
      // comes back everywhere the road is straight or flat.
      sweepRoadSpan(s0, s1, laneRowAt(a + k), laneRowAt(a + k + 1), rn, shade, a + k);

      // --- White lines at the track edge ----------------------------------
      //
      // Painted inboard of the half-width, so the OUTER edge of the paint is
      // exactly `halfWidthAt` — the regulation boundary, and the one
      // `RaceControlManager.checkTrackLimits` judges against.
      //
      // Emitted through `quadFlat`, which decides the winding rather than
      // trusting this loop to get it right on both sides. That is not caution:
      // writing the corners inner-then-outer, as the previous version did, is
      // correct on the left and backwards on the right, and the right-hand line
      // was consequently generated on all eleven circuits and drawn on none of
      // them. See `quadFlat`.
      // Between nodes the paint follows the curve through them. Drawn node to
      // node it showed every joint of a hairpin as a corner in the line.
      const n0 = (a + k) % count, n1 = (n0 + 1) % count;
      const bend = Math.abs(track.nx[n0] * track.nz[n1] - track.nz[n0] * track.nx[n1]);
      const parts = bend > 0.09 ? 4 : bend > 0.03 ? 3 : bend > 0.012 ? 2 : 1;
      const chord = Math.hypot(s1.x - s0.x, s1.z - s0.z);
      for (const side of [-1, 1] as const) {
        const edge = (lat0: number, lat1: number, f: number): readonly [number, number, number] => {
          const p = framePt(s0, side * lat0, Y_LINE), q = framePt(s1, side * lat1, Y_LINE);
          if (f <= 0) return p;
          if (f >= 1) return q;
          const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
          // Cubic through both ends, leaving each along the road's own heading.
          const h1 = f * (1 - f) * (1 - f), h2 = f * f * (1 - f), m = chord > 0 ? run : 0;
          const t = f * f * (3 - 2 * f);
          return [
            p[0] + (q[0] - p[0]) * t + (track.tx[n0] * h1 - track.tx[n1] * h2) * m,
            p[1] + (q[1] - p[1]) * f,
            p[2] + (q[2] - p[2]) * t + (track.tz[n0] * h1 - track.tz[n1] * h2) * m,
          ];
        };
        for (let g = 0; g < parts; g++) {
          const f0 = g / parts, f1 = (g + 1) / parts;
          const a0 = edge(s0.hw - LINE_W, s1.hw - LINE_W, f0), a1 = edge(s0.hw - LINE_W, s1.hw - LINE_W, f1);
          const b1 = edge(s0.hw, s1.hw, f1), b0 = edge(s0.hw, s1.hw, f0);
          lines.quadUp(
            a0[0], a0[1], a0[2], a1[0], a1[1], a1[2],
            b1[0], b1[1], b1[2], b0[0], b0[1], b0[2],
            rn, COLOUR.whiteLine,
          );
        }
      }
    }

    // --- Kerbs -------------------------------------------------------------
    // Lateral is positive to the driver's LEFT.
    //
    // Suppressed wherever the ground beside the road is too narrow to hold one.
    // A kerb reaches 1.185m outboard of the white line, and where the lap folds
    // back on itself that is far enough to lay red-and-white kerbing across the
    // other section's racing surface — which is exactly what it was doing at
    // Monaco's climb out of Sainte Dévote.
    const kerbRoom = KERB_ROOM_M;
    if (track.isCurbLeft[a] && track.isCurbLeft[b]
      && shoulderAt(a, 1) >= kerbRoom && shoulderAt(b, 1) >= kerbRoom) sweepKerb(a, b, 1);
    if (track.isCurbRight[a] && track.isCurbRight[b]
      && shoulderAt(a, -1) >= kerbRoom && shoulderAt(b, -1) >= kerbRoom) sweepKerb(a, b, -1);

    // --- Run-off, verge and skirt ------------------------------------------
    //
    // Three strips outboard of the road, and each of them is closing a hole
    // that was reading as a black line or a black void.
    //
    //  1. RUN-OFF, from the edge of the road outward. It used to start at
    //     half a kerb width — 0.45m outboard of the road edge — because that
    //     is where a kerb ends. But a kerb is only emitted where the corner is
    //     tighter than a 400m radius, which is 13% of the lap at Monza and 29%
    //     at Monaco. Over the other 70-87% nothing at all was drawn in that
    //     0.45m, and what showed through the slot was the ground plane, two
    //     thirds of a metre below and (on every circuit but Bahrain) dark
    //     green. That is a black line down both sides of the road, for the
    //     whole lap, on ten of eleven circuits. It starts at the road edge now
    //     and passes underneath the kerb where there is one.
    //
    //  2. VERGE, from the outer edge of the run-off to the barrier line. There
    //     was nothing here either — about five metres of it — and it worked
    //     only as long as the circuit was flat, because what filled it was
    //     again the ground plane. At Spa the road is up to 58m above that
    //     plane.
    //
    //  3. SKIRT, a vertical face from the outer edge of the verge down to the
    //     ground plane. This is what actually fixes the elevation problem: the
    //     circuit is a ribbon floating over a flat plane, and without a skirt
    //     you can see under it — from the plan views, from the drone camera,
    //     and over the barrier at Eau Rouge.
    //
    // Swept per node like the road, not per step. A six-metre chord across the
    // nodes leaves the run-off's inner edge up to 0.15m inside the road's outer
    // edge at a hairpin, which is a sliver of ground plane between two surfaces
    // that are supposed to meet — the same black line again, in the places the
    // eye is most drawn to.
    //
    // THE HOLE AT THE APEX. Every one of these three strips used to be swept at
    // the NARROWER of its span's two ends — one width for the whole span — and
    // that is what put a hole in the corners. The shoulder is a per-node
    // quantity that is allowed to change by `SHOULDER_SLOPE_M` between
    // neighbours, so a span ending at 5.0m sits next to one ending at 5.6m and
    // the outer edge of the ground is a staircase rather than a curve. Nothing
    // joins the two treads. The skirt below each one is a vertical wall dropping
    // to the ground plane, so between the two walls there is an open slot 0.6m
    // wide and as deep as the circuit is high — and you can see straight through
    // it, which is exactly the "hole at the curve" that was reported.
    //
    // It is worst where the shoulder changes fastest, and the shoulder changes
    // fastest where the road curves hardest, which is why it appeared at "certain
    // corners" and never on a straight. `npm run probe:shoulders` measures both
    // halves of that: 3357 places on the calendar step by more than 0.3m between
    // adjacent nodes, and the mean radius at the nodes where the shoulder runs
    // out entirely is 20 to 26 metres against a lap mean in the thousands.
    //
    // Taking the width at each STATION instead makes the outer edge a
    // continuous polyline: both spans meeting at a station use that station's
    // width, so there is nothing to see through. It also turns the places where
    // the shoulder genuinely runs out — a hairpin whose inside touches the road
    // on the far side of the arc — from a hole with two vertical edges into a
    // point where the strip pinches to zero width and reopens. Same triangle
    // count, same draw calls; it is the same sweep with the width read one level
    // finer.
    for (let k = 0; k < step; k++) {
      const f0 = k / step;
      const f1 = (k + 1) / step;
      const s0 = frameLerp(a, b, f0);
      const s1 = frameLerp(a, b, f1);

      for (const side of [-1, 1] as const) {
        const w0 = shoulderLerp(a, b, f0, side);
        const w1 = shoulderLerp(a, b, f1, side);
        if (w0 <= 0 && w1 <= 0) continue;
        const in0 = Math.min(runoffW, w0);
        const in1 = Math.min(runoffW, w1);

        /** One band, with its own width at each end of the span. */
        const strip = (
          builder: StripBuilder,
          inA: number, inB: number, outA: number, outB: number,
          colour: THREE.Color,
        ): void => {
          const i0 = framePt(s0, side * (s0.hw + inA), Y_RUNOFF);
          const i1 = framePt(s1, side * (s1.hw + inB), Y_RUNOFF);
          const o1 = framePt(s1, side * (s1.hw + outB), Y_RUNOFF);
          const o0 = framePt(s0, side * (s0.hw + outA), Y_RUNOFF);
          if (colour === COLOUR.astroturf) {
            // Folded ground is lit as the flat mat it stands in for.
            builder.quadUp(
              i0[0], i0[1], i0[2], i1[0], i1[1], i1[2],
              o1[0], o1[1], o1[2], o0[0], o0[1], o0[2],
              [0, 1, 0], colour,
            );
            return;
          }
          builder.quadFlat(
            i0[0], i0[1], i0[2], i1[0], i1[1], i1[2],
            o1[0], o1[1], o1[2], o0[0], o0[1], o0[2],
            colour,
          );
        };

        // Grass out to here, then gravel: a trap ends in a curve, not in a straight cut.
        const from0 = Math.min(in0, gravelAt[a] + (gravelAt[b] - gravelAt[a]) * f0);
        const from1 = Math.min(in1, gravelAt[a] + (gravelAt[b] - gravelAt[a]) * f1);
        const gravel = from0 < in0 - 0.05 || from1 < in1 - 0.05;
        if (!isStreet) {
          const out = side * (s0.hw + w0);
          groundTint(look, s0.x + s0.nx * out, s0.z + s0.nz * out, vergeColour);
        }
        // Green all the way to the wall where a street kerb's mat covers what there
        // is, and inside a hairpin, where this ground folds over itself on a climb
        // and no height would keep it under the mat.
        const wide = Math.max(w0, w1);
        const matted = isStreet && (side > 0 ? track.isCurbLeft : track.isCurbRight)[a]
          && (wide < KERB_OUTER_M + ASTROTURF_W_M + SHOULDER_CLEARANCE_M
            || Math.abs(track.curvature[a]) > 0.045);
        const ground = matted ? COLOUR.astroturf : vergeColour;
        // Beside a banked road the camber runs out in a curve. One flat strip
        // across all of it buries the kerb on one side and leaves cars hanging
        // in the air on the other.
        // Nor will one lie on a corner that climbs as it turns.
        const banked = isCut(a, b);
        const cuts = banked ? BANKED_CUTS_M : FLAT_CUTS_M;
        for (let c = 0; c < cuts.length; c++) {
          const from = cuts[c], to = cuts[c + 1] ?? Infinity;
          if (from >= in0 && from >= in1) break;
          if (from < from0 || from < from1) {
            strip(verge, Math.min(from, from0), Math.min(from, from1), Math.min(to, from0), Math.min(to, from1), ground);
          }
          if (gravel && (to > from0 || to > from1)) {
            strip(runoff, clamp(from, from0, in0), clamp(from, from1, in1), clamp(to, from0, in0), clamp(to, from1, in1), runoffColour);
          }
        }
        if (w0 > in0 || w1 > in1) {
          const m0 = banked ? (in0 + w0) / 2 : w0, m1 = banked ? (in1 + w1) / 2 : w1;
          strip(verge, in0, in1, m0, m1, ground);
          if (banked) strip(verge, m0, m1, w0, w1, ground);
        }
        // Nothing grows on the pit lane, its apron or the paddock behind it.
        const lapS = track.dist[a];
        const inPits = side === pitGeom.sign && pitGeom.covers(lapS);
        const pitRoom = (hw: number): number => pitGeom.edgesAt(pitGeom.u(lapS), hw).inner - hw - CREEP_M;
        const scatter = (to: VergePatches, fromA: number, fromB: number, toA: number, toB: number): void => {
          if (inPits) {
            // Between the track and the pit wall it is all paved.
            if (pitGeom.u(lapS) > pitGeom.entryOpenU && pitGeom.u(lapS) < pitGeom.exitU) return;
            toA = Math.min(toA, pitRoom(s0.hw));
            toB = Math.min(toB, pitRoom(s1.hw));
            if (toA <= fromA || toB <= fromB) return;
          }
          (side > 0 ? to.left : to.right).push(
            ...framePt(s0, side * (s0.hw + fromA), Y_RUNOFF), ...framePt(s1, side * (s1.hw + fromB), Y_RUNOFF),
            ...framePt(s1, side * (s1.hw + toB), Y_RUNOFF), ...framePt(s0, side * (s0.hw + toA), Y_RUNOFF));
        };
        if (grass && w0 > in0 && w1 > in1) scatter(grass, in0 - CREEP_M, in1 - CREEP_M, w0, w1);
        if (grass && Math.min(from0, from1) > 1) scatter(grass, 0.5, 0.5, from0 - (gravel ? 0 : CREEP_M), from1 - (gravel ? 0 : CREEP_M));
        const c0 = Math.max(KERB_CLEAR_M, from0), c1 = Math.max(KERB_CLEAR_M, from1);
        if (stones && gravel && in0 > c0 && in1 > c1) {
          scatter(stones, c0, c1, in0, in1);
        }

        // The skirt down to the terrain. Into `verge`, which is drawn
        // double-sided: this is a near-vertical face, `quadFlat`'s
        // upward-winding rule says nothing useful about one, and a skirt that is
        // culled from the side you happen to be looking at is the hole it exists
        // to fill.
        //
        // THE CLIFF AT THE CORNER. This used to drop to a constant y of -0.62 —
        // the height of the single flat quad that was the whole world beyond the
        // circuit. The road is not at -0.62; it is wherever the elevation
        // profile puts it, which is up to 6m at Bahrain, 40m at COTA and 58m at
        // Spa. So this face was as tall as the circuit was high: 4.1m on average
        // at Bahrain, 27.2m at Spa, and it ran continuously around the outside
        // of every corner where the barrier stands far enough back to see past
        // it. That is the "hugee hole" in the second batch of screenshots — a
        // corner on a walled sand plateau with the desert floor far below, which
        // reads as the corner having been excavated.
        //
        // It now drops to `terrain.heightAt` at its own foot, and the ground
        // mesh is built by sampling the same function at its own vertices, so
        // the two meet. What is left is a lip of about a metre.
        const e0: P3 = [...framePt(s0, side * (s0.hw + w0), Y_RUNOFF)];
        const e1: P3 = [...framePt(s1, side * (s1.hw + w1), Y_RUNOFF)];
        //
        // Meets it as DRAWN, that is. Where one road passes above another the
        // drawn ground is held under the lower one, and a foot that asked the
        // field hung metres up in the air.
        const g0 = Math.min(terrain.heightAt(e0[0], e0[2]), groundAt(e0[0], e0[2]) - 0.15);
        const g1 = Math.min(terrain.heightAt(e1[0], e1[2]), groundAt(e1[0], e1[2]) - 0.15);
        if (e0[1] > g0 + 0.02 || e1[1] > g1 + 0.02) {
          // Taller than a bank would stand, it is a retaining wall.
          // Cast a length at a time, and no two lengths came out the same grey.
          const wall = Math.max(e0[1] - g0, e1[1] - g1) > RETAINED_M;
          if (wall && crossed.trim(e0, e1)) continue;
          if (matted && !wall) {
            // Shows through where the ground above it folds.
            verge.quadUp(
              e0[0], e0[1], e0[2], e1[0], e1[1], e1[2],
              e1[0], Math.min(g1, e1[1]), e1[2], e0[0], Math.min(g0, e0[1]), e0[2],
              [0, 1, 0], ground,
            );
            continue;
          }
          (wall ? walls : verge).quad(
            e0[0], e0[1], e0[2],
            e1[0], e1[1], e1[2],
            e1[0], Math.min(g1, e1[1]), e1[2],
            e0[0], Math.min(g0, e0[1]), e0[2],
            wall ? panel.copy(RETAINING).multiplyScalar(0.86 + 0.2 * ((a * 0.137) % 1)) : vergeColour,
          );
        }
      }
    }
  }

  // --- Flyovers ------------------------------------------------------------
  //
  // The deck a road crosses another on. The road's own surface is one sheet seen
  // from above, so from the road below there was nothing overhead but sky.
  for (const f of world.flyovers) {
    const DEEP = DECK_DEEP_M, OUT = DECK_OUT_M, LEAD = 6;
    const at = (k: number, side: -1 | 1, down: number): [number, number, number] => {
      const n = (k + count) % count;
      const off = side * (track.width[n] * 0.5 + Math.max(barrierAt(n, side), 2.2) + OUT);
      return [px(n, off), py(n, off) - down, pz(n, off)];
    };
    for (let k = f.from - LEAD; k < f.to + LEAD; k++) {
      const n = (k + count) % count, m = (k + 1 + count) % count;
      // Underside: seen from below, so it runs the other way round.
      walls.quad(...at(k, -1, DEEP), ...at(k, 1, DEEP), ...at(k + 1, 1, DEEP), ...at(k + 1, -1, DEEP), COLOUR.wallBase);
      for (const side of [-1, 1] as const) {
        // The edge beam, facing out over the road below.
        const lo0 = at(k, side, DEEP), lo1 = at(k + 1, side, DEEP), hi0 = at(k, side, -0.05), hi1 = at(k + 1, side, -0.05);
        if (side > 0) walls.quad(...lo1, ...lo0, ...hi0, ...hi1, COLOUR.wall);
        else walls.quad(...lo0, ...lo1, ...hi1, ...hi0, COLOUR.wall);
        // And the strip of deck between the road and the parapet.
        const e0 = side * track.width[n] * 0.5, e1 = side * track.width[m] * 0.5;
        const top0 = at(k, side, 0.03), top1 = at(k + 1, side, 0.03);
        pit.quadFlat(
          px(n, e0), py(n, e0) - 0.03, pz(n, e0), ...top0, ...top1,
          px(m, e1), py(m, e1) - 0.03, pz(m, e1), COLOUR.asphalt);
      }
    }
  }

  // The abutments it rests on, close behind the boards of the road below.
  for (const [a, b, top] of crossed.abutments) {
    const p = panel.copy(RETAINING).multiplyScalar(0.98);
    walls.quad(b[0], b[1] - 0.4, b[2], a[0], a[1] - 0.4, a[2], a[0], top, a[2], b[0], top, b[2], p);
    walls.quad(a[0], a[1] - 0.4, a[2], b[0], b[1] - 0.4, b[2], b[0], top, b[2], a[0], top, a[2], p);
  }

  // --- Pit lane ------------------------------------------------------------
  //
  // The lane used to be a flat grey ribbon laid between the pit-entry and
  // pit-exit distances: the same width from end to end, no wall, no paint, and
  // both ends simply stopping in the middle of the run-off. Driving it, the
  // circuit was to one side, an invisible barrier to the other, and there was
  // no visible point at which you had joined or left it.
  //
  // A real pit lane is a piece of road with a plan. It leaves the circuit at a
  // marked split, it is separated from the racing surface by a wall for its
  // whole working length, it is divided down the middle by a painted line, and
  // it rejoins over a blend line that converges onto the track edge. All of
  // that is geometry, not decoration — it is what tells a driver where the lane
  // begins, which half of it he may drive on, and where he is allowed to put
  // the car back on the circuit.
  //
  // Everything is written in the lane's own frame: `u` metres from the split,
  // and a MAGNITUDE from the centreline that `pitGeom.sign` puts on the correct
  // side. That is what makes the same code build a left-hand pit lane and a
  // right-hand one without a reflected, inside-out copy of itself.
  {
    const g = pitGeom;
    const sgn = g.sign;

    const nodeM = track.length / count;
    const hwAt = (u: number) => track.width[track.indexAt(g.splitS + u)] * 0.5;
    const edges = (u: number) => g.edgesAt(u, hwAt(u));

    /**
     * World position at a lane parameter and a lateral magnitude, interpolated
     * BETWEEN nodes.
     *
     * Resolving to the nearest node instead — which is what the rest of this
     * file does, because everything else is built node by node — collapses any
     * feature shorter than the ~3m node spacing to zero length. Every
     * transverse marking in a pit lane is shorter than that: the speed-limit
     * lines, the box outlines and the stop bars are all a few centimetres of
     * paint across the lane, and every one of them came out as a degenerate
     * quad that rendered as nothing at all.
     */
    const W = (u: number, m: number, dy: number): [number, number, number] => {
      const w = ((g.splitS + u) % track.length + track.length) % track.length;
      const f = w / nodeM;
      const i = Math.floor(f) % count;
      const j = (i + 1) % count;
      const t = f - Math.floor(f);
      const lat = sgn * m;
      const cx = track.px[i] + (track.px[j] - track.px[i]) * t;
      const cz = track.pz[i] + (track.pz[j] - track.pz[i]) * t;
      const nx = track.nx[i] + (track.nx[j] - track.nx[i]) * t;
      const nz = track.nz[i] + (track.nz[j] - track.nz[i]) * t;
      const ey = track.elevation[i] + (track.elevation[j] - track.elevation[i]) * t;
      const y = ey + bankHeight(track.banking[i], lat, track.width[i] * 0.5) + dy;
      return [cx + nx * lat, y, cz + nz * lat];
    };
    const quadP = (
      b: StripBuilder,
      p0: [number, number, number], p1: [number, number, number],
      p2: [number, number, number], p3: [number, number, number],
      colour: THREE.Color,
    ): void => b.quad(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], colour,
    );

    /**
     * A horizontal strip running along the lane between two magnitudes.
     *
     * The road, paint and kerb meshes are all single-sided, so the winding has
     * to put the smaller SIGNED lateral first. On a right-hand pit lane the
     * larger magnitude is the smaller signed value, and getting this backwards
     * does not produce a wrong-looking lane — it produces no lane at all,
     * because every triangle faces the ground.
     */
    const strip = (
      b: StripBuilder, u0: number, u1: number,
      in0: number, in1: number, out0: number, out1: number,
      y: number, colour: THREE.Color,
    ): void => {
      if (Math.abs(out0 - in0) < 0.01 && Math.abs(out1 - in1) < 0.01) return;
      if (sgn > 0) {
        quadP(b, W(u0, in0, y), W(u1, in1, y), W(u1, out1, y), W(u0, out0, y), colour);
      } else {
        quadP(b, W(u0, out0, y), W(u1, out1, y), W(u1, in1, y), W(u0, in0, y), colour);
      }
    };

    /** A quad with four independent (u, magnitude) corners — for hatching. */
    const patch = (
      b: StripBuilder, corners: readonly [number, number][], y: number, colour: THREE.Color,
    ): void => {
      const p = corners.map(([u, m]) => W(u, m, y));
      if (sgn > 0) quadP(b, p[0], p[1], p[2], p[3], colour);
      else quadP(b, p[3], p[2], p[1], p[0], colour);
    };

    /** A transverse bar across the lane, `len` metres of it. */
    const bar = (
      b: StripBuilder, uc: number, len: number, m0: number, m1: number,
      y: number, colour: THREE.Color,
    ): void => strip(b, uc - len * 0.5, uc + len * 0.5, m0, m0, m1, m1, y, colour);

    /** Subdivides a run of lane so it follows the spline round a curve. */
    const run = (
      u0: number, u1: number, seg: number,
      fn: (a: number, b: number, k: number) => void,
    ): void => {
      const n = Math.max(1, Math.ceil((u1 - u0) / seg));
      const d = (u1 - u0) / n;
      for (let k = 0; k < n; k++) fn(u0 + k * d, u0 + (k + 1) * d, k);
    };

    /** A vertical slab standing on the lane, tapering between two magnitudes. */
    const slab = (
      u0: number, u1: number, mA0: number, mA1: number, mB0: number, mB1: number,
      y0: number, y1: number, face: THREE.Color, lid: THREE.Color,
    ): void => {
      quadP(walls, W(u0, mA0, y0), W(u1, mA1, y0), W(u1, mA1, y1), W(u0, mA0, y1), face);
      quadP(walls, W(u0, mB0, y0), W(u1, mB1, y0), W(u1, mB1, y1), W(u0, mB0, y1), face);
      quadP(walls, W(u0, mA0, y1), W(u1, mA1, y1), W(u1, mB1, y1), W(u0, mB0, y1), lid);
    };

    // --- The road surface --------------------------------------------------
    // Asphalt, the same asphalt as the circuit, with the apron between the
    // track edge and the wall carried in the same pass so there is never a
    // sliver of untextured ground between the two.
    run(0, g.totalU, 4, (a, b2, k) => {
      const ea = edges(a);
      const eb = edges(b2);
      const hwa = Math.min(hwAt(a), ea.inner);
      const hwb = Math.min(hwAt(b2), eb.inner);
      strip(pit, a, b2, hwa, hwb, ea.inner, eb.inner, Y_ROAD, COLOUR.asphaltDark);
      // Same aperiodic drift as the circuit; see the note there for why the
      // regular every-fourth-quad version had to go.
      const podDrift = 0.5 + 0.5 * Math.sin(k * 0.31) * Math.sin(k * 0.13 + 1.7);
      strip(pit, a, b2, ea.inner, eb.inner, ea.outer, eb.outer, Y_ROAD,
        COLOUR.asphaltMix.copy(COLOUR.asphaltDark).lerp(COLOUR.asphalt, podDrift));
    });

    // --- Painted kerbing ---------------------------------------------------
    // Blue and white down the foot of the pit wall, green and white round the
    // outside of the entry and exit roads. Both are what a real pit lane uses,
    // and both are doing a job: the blue marks the edge of the fast lane, and
    // the green marks the edge of a road that is no longer the circuit.
    run(g.entryOpenU, g.exitU, 2.4, (a, b2, k) => {
      strip(kerbs, a, b2, g.laneInner + 0.75, g.laneInner + 0.75, g.laneInner + 1.35,
        g.laneInner + 1.35, Y_LINE + 0.004,
        (k & 1) === 0 ? COLOUR.pitKerbBlue : COLOUR.kerbB);
    });
    const outerKerb = (u0: number, u1: number): void => run(u0, u1, 2.4, (a, b2, k) => {
      const ea = edges(a);
      const eb = edges(b2);
      if (ea.outer - hwAt(a) < 1.8 || eb.outer - hwAt(b2) < 1.8) return;
      strip(kerbs, a, b2, ea.outer - 0.85, eb.outer - 0.85, ea.outer, eb.outer,
        Y_LINE + 0.004, (k & 1) === 0 ? COLOUR.pitKerbGreen : COLOUR.kerbB);
    });
    outerKerb(0, g.entryOpenU);
    outerKerb(g.exitU, g.exitU + PIT_EXIT_MERGE_M);

    // --- The pit entry -----------------------------------------------------
    // The lane peels away from the circuit as a wedge, bounded by a bold solid
    // line, with the widening triangle behind it filled with chevron hatching.
    // Before this there was nothing at all at the entry: the lane simply
    // existed, 16 metres to one side, with no road connecting it to the track.
    run(0, g.entryOpenU, 5, (a, b2) => {
      const ea = edges(a);
      const eb = edges(b2);
      strip(lines, a, b2, ea.inner, eb.inner, ea.inner + 0.34, eb.inner + 0.34,
        Y_LINE, COLOUR.whiteLine);
    });
    const hatchZone = (u0: number, u1: number, every: number): void => {
      for (let u = u0; u < u1; u += every) {
        const e = edges(u);
        const hw = hwAt(u);
        const gap = e.inner - hw - 0.8;
        if (gap < 1.2) continue;
        const skew = Math.min(gap * 0.85, 7);
        patch(lines, [
          [u, hw + 0.4], [u + 2.1, hw + 0.4],
          [u + 2.1 + skew, e.inner - 0.4], [u + skew, e.inner - 0.4],
        ], Y_LINE, COLOUR.whiteLine);
      }
    };
    hatchZone(8, g.entryOpenU - 6, 5);

    // --- The pit exit ------------------------------------------------------
    // The exit road runs on beyond the pit-exit line, converges onto the track
    // edge, and only then narrows away. The solid white blend line follows its
    // inner edge the whole way: the line a rejoining car must not cross, and
    // the visual answer to "where does the pit lane become the circuit again".
    run(g.exitU, g.exitU + PIT_EXIT_MERGE_M * 0.94, 5, (a, b2) => {
      const ea = edges(a);
      const eb = edges(b2);
      strip(lines, a, b2, ea.inner, eb.inner, ea.inner + 0.34, eb.inner + 0.34,
        Y_LINE, COLOUR.whiteLine);
    });
    hatchZone(g.exitU + 6, g.exitU + PIT_EXIT_JOIN_M - 8, 5);

    // --- The speed-limit lines ---------------------------------------------
    // The two lines the limiter is measured between. Bold, full width, and
    // exactly at `entryS` and `exitS`, so the mark you cross is the mark the
    // simulation switches the limiter on and off at.
    for (const u of [PIT_ENTRY_LEAD_M, g.exitU]) {
      const e = edges(u);
      bar(lines, u, 0.55, Math.min(hwAt(u), e.inner) + 0.15, e.outer - 0.15,
        Y_LINE + 0.001, COLOUR.whiteLine);
    }

    // --- The fast lane / working lane divider ------------------------------
    run(g.workingStartU, g.workingEndU, 6, (a, b2) => {
      strip(lines, a, b2, g.divider, g.divider, g.divider + 0.16, g.divider + 0.16,
        Y_LINE, COLOUR.whiteLine);
    });

    // --- Pit boxes ---------------------------------------------------------
    // One marked box per car, in the working lane, laid out from the same
    // anchor the paddock builds its garages from — so the box, the garage
    // behind it and the car parked in it all coincide.
    const boxHalf = PIT_GARAGE_SPACING_M * 0.5 - 0.5;
    for (let slot = 0; slot < PIT_GARAGE_COUNT; slot++) {
      const uu = g.u(g.boxS(slot));
      if (uu < g.workingStartU || uu > g.workingEndU) continue;
      // The box straddles the step at the garage mouth, so each marking is laid
      // in two pieces: one on the working lane's asphalt and one on the apron
      // above it. Painting the whole thing at road level puts most of it
      // underneath the apron, where it cannot be seen at all.
      const apronEdge = g.garageFace - PIT_APRON_DEPTH_M;
      const apronY = PIT_APRON_HEIGHT_M + 0.015;
      const sideLine = (u: number): void => {
        bar(lines, u, 0.18, g.divider + 0.25, apronEdge - 0.05, Y_LINE, COLOUR.whiteLine);
        bar(lines, u, 0.22, apronEdge + 0.05, g.garageFace - 0.45, apronY, COLOUR.pitBoxEdge);
      };
      sideLine(uu - boxHalf);
      sideLine(uu + boxHalf);
      // The stop position: the bar the front wheels are brought up to.
      bar(lines, uu + 1.2, 0.5, apronEdge + 0.3, g.garageFace - 1.0, apronY,
        COLOUR.pitBoxMark);
    }

    // --- The pit wall ------------------------------------------------------
    // From the pit entry to the pit exit, straight past the garages: the teams'
    // timing stands are built against it. The outer edge of the entry and exit
    // roads gets a wall of its own.
    const walledFrom = g.entryOpenU;
    const walledTo = g.exitU;
    const wallA = g.wallMag - g.wallThick * 0.5;
    const wallB = g.wallMag + g.wallThick * 0.5;
    run(walledFrom, walledTo, 6, (a, b2) => {
      slab(a, b2, wallA, wallA, wallB, wallB, 0, PIT_WALL_HEIGHT_M, COLOUR.pitWallFace, COLOUR.pitWallTop);
      for (const [m, side] of [[wallA - 0.012, sgn], [wallB + 0.012, -sgn]] as const) {
        pitBoards.push({ a: W(a, m, 0.1), b: W(b2, m, 0.1), sA: g.splitS + a, sB: g.splitS + b2, side });
      }
    });

    const outerWall = (u0: number, u1: number): void => run(u0, u1, 6, (a, b2) => {
      const ea = edges(a);
      const eb = edges(b2);
      // Only where the road is genuinely clear of the circuit: a wall that
      // followed the wedge all the way in would end up standing on the racing
      // surface.
      if (ea.outer - hwAt(a) < 4 || eb.outer - hwAt(b2) < 4) return;
      slab(a, b2, ea.outer, eb.outer, ea.outer + 0.4, eb.outer + 0.4, 0, 1.1,
        COLOUR.wall, COLOUR.wallStripe);
    });
    outerWall(0, g.workingStartU);
    outerWall(g.workingEndU, g.exitU + PIT_EXIT_MERGE_M);
  }

  // --- Transverse road markings --------------------------------------------
  //
  // The start/finish line and the DRS boards, painted across the road.
  //
  // These were solid slabs SEVEN AND A HALF METRES long, spanning the full
  // width of the circuit — a white one at the start/finish line and a bright
  // teal one at every DRS detection and activation point. A real start line is
  // about half a metre of paint. Standing on the old one at eye level, half the
  // frame is a featureless white plane; from a plan view they are cyan blocks
  // laid across the racing surface. They are a large part of what the eye reads
  // as "blocks on the track".
  //
  // The length was not arbitrary. A previous pass found the markings invisible
  // and diagnosed it correctly — `indexAt` snaps to a node, nodes are about
  // 3m apart, and both ends of a half-metre quad resolve to the same node, so
  // the quad is degenerate — but fixed it by making the marking longer than a
  // node instead of by asking for a position between nodes. `station` does that,
  // interpolating the frame at an arbitrary lap distance exactly as the road's
  // own sweep does.
  const NODE_M = track.length / track.count;
  /** Track frame at an arbitrary lap distance, not snapped to a node. */
  const station = (s: number) => {
    const w = ((s % track.length) + track.length) % track.length;
    const f = w / NODE_M;
    const i = Math.floor(f) % count;
    return frameLerp(i, (i + 1) % count, f - Math.floor(f));
  };
  /** Paints a band of the given width across the full road at lap distance `s`. */
  const crossBand = (
    builder: StripBuilder, s: number, widthM: number, colour: THREE.Color,
  ): void => {
    const s0 = station(s - widthM * 0.5);
    const s1 = station(s + widthM * 0.5);
    const a0 = framePt(s0, -s0.hw, Y_LINE), a1 = framePt(s1, -s1.hw, Y_LINE);
    const b1 = framePt(s1, s1.hw, Y_LINE), b0 = framePt(s0, s0.hw, Y_LINE);
    builder.quadFlat(
      a0[0], a0[1], a0[2], a1[0], a1[1], a1[2],
      b1[0], b1[1], b1[2], b0[0], b0[1], b0[2],
      colour,
    );
  };

  {
    const marks = new StripBuilder();
    crossBand(marks, 0, START_LINE_W_M, COLOUR.startLine);
    const teal = new THREE.Color(0x1fb6c9);
    // Where the gap is measured, and where the wings may open: in a junior car's
    // DRS zones, or on the straights of a 2026 car, which measures once a lap.
    const { drsZones } = track.def;
    for (const zone of junior ? drsZones : drsZones.slice(0, 1)) crossBand(marks, zone.detectionS, DRS_MARK_W_M, teal);
    for (const zone of junior ? drsZones : track.straightZones) crossBand(marks, zone.startS, DRS_MARK_W_M, teal);
    addMesh(root, marks, false, geometries, materials, detail, SURFACES.paint, 2);
  }

  /** Sand, dune and scrub: no lawn anywhere. */
  const bare = isStreet || track.def.scenery === 'desert' || track.def.scenery === 'coastal';
  addMesh(root, road, false, geometries, materials, detail, SURFACES.track, 0, ROAD_MESH_NAME,
    (geo) => { geo.setAttribute('aLane', new THREE.Float32BufferAttribute(lanes, 4)); return undefined; });
  // Biased in the order they are stacked: kerbs over paint over road over
  // run-off, so a depth tie anywhere in that stack resolves the way the
  // millimetres say it should.
  addMesh(root, lines, false, geometries, materials, detail, SURFACES.paint, 2);
  addMesh(root, kerbs, false, geometries, materials, detail, SURFACES.kerb, 4);
  addMesh(root, runoff, false, geometries, materials, detail, SURFACES.runoff);
  // Double-sided: the skirt is a vertical face and is seen from both sides —
  // from outside the circuit at ground level, and from above where the ground
  // falls away underneath a banked or elevated section.
  const land = landSheet();
  addMesh(root, verge, true, geometries, materials, detail,
    isStreet ? SURFACES.wall : bare ? SURFACES.runoff : SURFACES.grass, 0, '',
    land && !isStreet ? (geo) => { layLand(geo, track, look, true); return landMaterial(land, track.def.id); } : undefined);
  addMesh(root, pit, false, geometries, materials, detail, SURFACES.asphalt);
  addMesh(root, walls, true, geometries, materials, detail, SURFACES.wall);

  // --- Barriers ------------------------------------------------------------
  //
  // Placed exactly where RaceEngine.enforceBarriers puts them, so a barrier you
  // can see is a barrier you actually hit. Along the pits the pit wall and the
  // garages are the boundary, and where the circuit doubles back on itself the
  // barrier is pulled in so it does not stand on the other section's road.
  const barriers = buildBarriers({
    count, step, dist: track.dist, length: track.length,
    wall: (n, side) => { const off = barrierAt(n, side); return off > 0 ? track.width[n] * 0.5 + off : 0; },
    at: (n, lat) => [px(n, lat), py(n, lat) + Y_RUNOFF, pz(n, lat)],
  }, isStreet, quality);
  if (barriers) {
    const mesh = new THREE.Mesh(barriers.geometry, barriers.material);
    mesh.name = 'barriers';
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.frustumCulled = false; // one object round the whole circuit
    root.add(mesh);
    geometries.push(barriers.geometry);
    materials.push(barriers.material);
  }

  // --- Catch fencing -------------------------------------------------------
  //
  // The debris fence above the armco. Drawn as a transparent alpha-tested mesh
  // with a generated wire-mesh texture, so you see the crowd and the run-off
  // *through* it — which is the whole point of a fence and the reason a circuit
  // feels open rather than walled in.
  //
  // Blended, and written to no depth buffer. A ten-centimetre link is under a
  // pixel from thirty metres off, and a cutout of something under a pixel is a
  // field of black dots. A blended one averages to an even grey haze, which is
  // what a debris fence looks like from a car. It stands behind everything the
  // race happens in, so drawing it after the opaque scene is sorting enough.
  {
    const FENCE_BOTTOM = WALL_TOP_M - 0.02;
    // In a town it is lower, and stands on the wall and not in front of it.
    const FENCE_TOP = isStreet ? 4.5 : 5.4;
    const FENCE_BEND = isStreet ? 3.9 : 4.7;
    const FENCE_LEAN = isStreet ? 0.55 : 0.75;
    const FENCE_BACK = isStreet ? WALL_DEEP_M / 2 : 0.08;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const fenceStep = Math.max(step, 2);

    for (let a2 = 0; a2 < count; a2 += fenceStep) {
      const b2 = (a2 + fenceStep) % count;
      const hwA2 = track.width[a2] * 0.5;
      const hwB2 = track.width[b2] * 0.5;
      // UV runs with distance so the mesh keeps a constant real-world size
      // instead of stretching around corners.
      const uA = track.dist[a2] / 4;
      const uB = uA + (fenceStep * (track.length / count)) / 4;

      for (const side of [-1, 1] as const) {
        const offA = barrierAt(a2, side);
        const offB = barrierAt(b2, side);
        if (offA <= 0 || offB <= 0) continue;
        const oA = side * (hwA2 + offA + FENCE_BACK);
        const oB = side * (hwB2 + offB + FENCE_BACK);
        const yA = py(a2, oA) + Y_RUNOFF;
        const yB = py(b2, oB) + Y_RUNOFF;
        const x0 = px(a2, oA), z0 = pz(a2, oA);
        const x1 = px(b2, oB), z1 = pz(b2, oB);
        const nx = -track.nx[a2] * side;
        const nz = -track.nz[a2] * side;

        // Upright to the bend, then leaning in over the road to throw debris back.
        const bend = 1 - (FENCE_BEND - FENCE_BOTTOM) / (FENCE_TOP - FENCE_BOTTOM);
        const lxA = -track.nx[a2] * side * FENCE_LEAN, lzA = -track.nz[a2] * side * FENCE_LEAN;
        const lxB = -track.nx[b2] * side * FENCE_LEAN, lzB = -track.nz[b2] * side * FENCE_LEAN;
        const a0 = [x0, yA + FENCE_BOTTOM, z0, uA, 1], b0 = [x1, yB + FENCE_BOTTOM, z1, uB, 1];
        const a1 = [x0, yA + FENCE_BEND, z0, uA, bend], b1 = [x1, yB + FENCE_BEND, z1, uB, bend];
        const a3 = [x0 + lxA, yA + FENCE_TOP, z0 + lzA, uA, 0], b3 = [x1 + lxB, yB + FENCE_TOP, z1 + lzB, uB, 0];
        const quad = side > 0
          ? [a0, b0, b1, a0, b1, a1, a1, b1, b3, a1, b3, a3]
          : [a1, b1, b0, a1, b0, a0, a3, b3, b1, a3, b1, a1];

        for (const v of quad) {
          positions.push(v[0], v[1], v[2]);
          normals.push(nx, 0, nz);
          uvs.push(v[3], v[4]);
        }
      }
    }

    if (positions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeBoundingSphere();

      const tex = makeFenceTexture();
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide, forceSinglePass: true,
        roughness: 0.75,
        metalness: 0.25,
      });
      // Far off a net is nothing at all, and not a grey pane against the sky.
      // Its posts and cables are what is left of it. And a camera that stands
      // right behind one looks through a hole in it, as they do.
      // In a town, where there is one on both sides all the way round, only where
      // there is room for it: laid over the picture twice it costs what it shows.
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFine = isStreet ? fine : { value: 1 };
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFine;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nif (uFine < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
        shader.fragmentShader = matte(shader.fragmentShader).replace('#include <alphamap_fragment>',
          '#include <alphamap_fragment>\nfloat steel = smoothstep(0.42, 0.85, diffuseColor.a);\n'
          + 'diffuseColor.a *= mix(1.0, mix(0.12, 0.8, steel), smoothstep(25.0, 110.0, length(vViewPosition))) * smoothstep(1.2, 6.5, length(vViewPosition));');
      };
      mat.customProgramCacheKey = () => 'fence';
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      // Fencing does not need to catch or cast shadows; it would only produce
      // a shimmering moire on the run-off for no readable gain.
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      root.add(mesh);
      geometries.push(geo);
      materials.push(mat);
      textures.push(tex);
    }
  }

  // --- Trackside hoardings -------------------------------------------------
  // A continuous ribbon along the barrier line, UV-mapped by distance so the
  // repeating texture shows a different board every ~11m. One draw call for the
  // whole circuit's signage.
  {
    const BOARD_H = 1.05;
    // The distance over which the whole strip texture repeats: one board's real
    // width times the number of boards in it. Derived rather than guessed,
    // because the guess (11 metres for twelve boards) made every board narrower
    // than it was tall.
    const BOARD_EVERY_M = BOARD_WIDTH_M * HOARDING_BOARDS;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    /** Metres along and up, for the joints and the dirt. */
    const along: number[] = [];

    const hoardStep = Math.max(step, 2);
    for (let a2 = 0; a2 < count; a2 += hoardStep) {
      const b2 = (a2 + hoardStep) % count;
      const hwA2 = track.width[a2] * 0.5;
      const hwB2 = track.width[b2] * 0.5;
      const uA = track.dist[a2] / BOARD_EVERY_M;
      const uB = (track.dist[a2] + hoardStep * (track.length / count)) / BOARD_EVERY_M;

      for (const side of [-1, 1] as const) {
        const offA = barrierAt(a2, side);
        const offB = barrierAt(b2, side);
        if (offA <= 0 || offB <= 0) continue;
        const oA = side * (hwA2 + offA - 0.05);
        const oB = side * (hwB2 + offB - 0.05);
        const yA = py(a2, oA) + Y_RUNOFF;
        const yB = py(b2, oB) + Y_RUNOFF;

        const x0 = px(a2, oA), z0 = pz(a2, oA);
        const x1 = px(b2, oB), z1 = pz(b2, oB);
        // Face inward, toward the racing surface.
        const nx = -track.nx[a2] * side;
        const nz = -track.nz[a2] * side;

        // The two barriers face opposite ways, so a u that increases with
        // distance runs left-to-right across one of them and right-to-left
        // across the other — and the one it runs backwards across renders every
        // sponsor name mirrored. Negating u for that side is the fix.
        //
        // An earlier attempt at this concluded the UVs were not responsible,
        // because negating u appeared to change nothing. It does change
        // something: what it does not change is the OVERALL look of a long
        // strip of repeating coloured boards, which is identical whichever
        // direction you traverse it. The difference is only legible in the
        // letterforms, and at the resolution the strip used to be drawn at
        // there were no legible letterforms to check.
        const fA = side > 0 ? uA : -uA;
        const fB = side > 0 ? uB : -uB;

        // v runs 1 at the TOP of the board and 0 at the bottom, and getting that
        // the wrong way round is what was still left of the mirrored-signage bug
        // after the u fix above.
        //
        // three uploads a CanvasTexture with flipY on, so v=1 is the top row of
        // the canvas as it was drawn. The strip is drawn with the sponsor's name
        // across the upper half and the plinth band along the bottom. Mapping
        // v=1 to the board's bottom edge therefore hung every board upside down
        // — and upside-down text is mirrored text plus a vertical flip, which at
        // a glance is indistinguishable from the horizontal mirroring the u fix
        // had just dealt with. That is why negating u looked like it had not
        // worked, and why negating it the other way looked like it had: one of
        // the two mirrorings cancelled and the other did not.
        //
        // Two triangles, wound so the inward face is front-facing on each side.
        const v = side > 0
          ? [[x0, yA, z0, fA, 0], [x1, yB, z1, fB, 0], [x1, yB + BOARD_H, z1, fB, 1],
             [x0, yA, z0, fA, 0], [x1, yB + BOARD_H, z1, fB, 1], [x0, yA + BOARD_H, z0, fA, 1]]
          : [[x0, yA + BOARD_H, z0, fA, 1], [x1, yB + BOARD_H, z1, fB, 1], [x1, yB, z1, fB, 0],
             [x0, yA + BOARD_H, z0, fA, 1], [x1, yB, z1, fB, 0], [x0, yA, z0, fA, 0]];

        for (const p of v) {
          positions.push(p[0], p[1], p[2]);
          normals.push(nx, 0, nz);
          uvs.push(p[3], p[4]);
          along.push(Math.abs(p[3]) * BOARD_EVERY_M, p[4] * BOARD_H);
        }
      }
    }

    for (const { a: [x0, yA, z0], b: [x1, yB, z1], sA, sB, side } of pitBoards) {
      const h = 0.86;
      const every = BOARD_EVERY_M * (h / BOARD_H);
      const [fA, fB] = [(side * sA) / every, (side * sB) / every];
      const lo0 = [x0, yA, z0, fA, 0], lo1 = [x1, yB, z1, fB, 0];
      const hi0 = [x0, yA + h, z0, fA, 1], hi1 = [x1, yB + h, z1, fB, 1];
      const len = Math.hypot(x1 - x0, z1 - z0) || 1;
      for (const p of side > 0 ? [lo0, lo1, hi1, lo0, hi1, hi0] : [hi0, hi1, lo1, hi0, lo1, lo0]) {
        positions.push(p[0], p[1], p[2]);
        normals.push((-side * (z1 - z0)) / len, 0, (side * (x1 - x0)) / len);
        uvs.push(p[3], p[4]);
        along.push(Math.abs(p[3]) * BOARD_EVERY_M, p[4] * h);
      }
    }

    if (positions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 2));
      const tex = makeHoardingTexture(quality);
      // The hoardings measured 2.8 display levels of shimmer under a
      // third-of-a-pixel camera move, second only to the fence, and for a
      // duller reason: they are a 6144-pixel-wide strip of high-contrast
      // lettering seen almost edge-on down the length of a straight, and the
      // texture was going out at the default anisotropy of one. A trilinear
      // sample of a footprint stretched thirty to one reads a handful of texels
      // out of hundreds and picks a different handful every frame.
      tex.anisotropy = 16;
      const mat = wearAlong(new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide,
      }), quality, 'boards', BOARD_WIDTH_M);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      root.add(mesh);
      geometries.push(geo);
      materials.push(mat);
      textures.push(tex);
    }
  }

  // --- Start/finish gantry -------------------------------------------------
  // A physical structure over the line. It is the single clearest signal of where
  // a lap begins and ends, and a circuit without one looks like a closed road.
  {
    const i0 = track.indexAt(0);
    const y = track.elevation[i0];
    const heading = Math.atan2(track.tx[i0], track.tz[i0]);

    const group = new THREE.Group();
    const postGeo = trussGeometry(7.6, 0.5, 0.62).rotateZ(Math.PI / 2);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.45, metalness: 0.6 });
    const footGeo = chamferBox(0.56, 0.7, 0.56, 0.04), footMat = new THREE.MeshStandardMaterial({ color: 0x8b8e90, roughness: 0.9 });
    // Each post pushed out independently until it is off the circuit, then the
    // beam spanned across whichever pair that produced. The beam itself is
    // seven metres up and cannot be hit; the posts are the part a car reaches.
    const postLat = {
      left: clearLateral(i0, 1, 1.6, 0.28, 0.28),
      right: clearLateral(i0, -1, 1.6, 0.28, 0.28),
    };
    for (const side of [-1, 1] as const) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(side > 0 ? postLat.left : postLat.right, 3.8, 0);
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(post.position.x, 0.3, 0);
      group.add(post, foot);
    }

    const beamGeo = new THREE.BoxGeometry(postLat.left - postLat.right, 1.5, 0.5);
    const gantryTex = makeGantryTexture(track.def.name);
    const beamMat = new THREE.MeshStandardMaterial({
      map: gantryTex, roughness: 0.5, metalness: 0.2,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 6.9, 0);
    group.add(beam);
    // What carries it, over and under the board.
    const spanGeo = trussGeometry(postLat.left - postLat.right + 0.5, 0.5, 0.8), over = new THREE.Mesh(spanGeo, postMat), under = new THREE.Mesh(spanGeo, postMat);
    over.position.y = 7.92;
    under.position.y = 5.88;
    group.add(over, under);

    group.position.set(track.px[i0], y, track.pz[i0]);
    group.rotation.y = heading;
    root.add(group);
    geometries.push(postGeo, beamGeo, footGeo, spanGeo);
    materials.push(postMat, beamMat, footMat);
    textures.push(gantryTex);
  }

  // --- Braking distance markers -------------------------------------------
  // The 150/100/50 boards on the approach to every named corner. They are what a
  // driver actually uses to find a braking point, so they are functional, not
  // decoration.
  if (track.def.corners && track.def.corners.length > 0) {
    const markerTex = makeMarkerTexture();
    // The hoardings were measured at 2.8 display levels of shimmer and fixed by
    // raising anisotropy to 16. These are the same thing — a high-contrast
    // board seen almost edge-on down a straight — and were left at the default
    // of 1, which is the state the hoardings were in when they were the second
    // worst source of shimmer in the frame.
    markerTex.anisotropy = 16;
    const markerMat = new THREE.MeshStandardMaterial({
      map: markerTex, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide,
    });
    const distances = [150, 100, 50];
    const boards: THREE.BufferGeometry[] = [];
    /** Two legs and a rim, so that a board stands on the ground instead of hanging over it. */
    const stands: THREE.BufferGeometry[] = [];

    for (const corner of track.def.corners) {
      // Only for corners slow enough to need a marker board.
      const ci = track.indexAt(corner.s);
      if (track.targetSpeed[ci] > 52) continue;

      for (let d = 0; d < distances.length; d++) {
        const s = corner.s - distances[d];
        const i = track.indexAt(s);
        const isStreetM = track.def.scenery === 'street';
        // Outside of the corner, which is where a real board goes: the inside
        // is where the cars are. Positive curvature is a right turn, whose
        // outside is the track's left — positive lateral.
        const side: -1 | 1 = track.curvature[ci] > 0 ? 1 : -1;
        const lat = clearLateral(i, side, isStreetM ? 1.4 : 4.2, 0.15, 0.5);

        const g = new THREE.PlaneGeometry(1.0, 1.0);
        // Each board uses the matching third of the stacked texture.
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) {
          uv.setY(k, (uv.getY(k) + (2 - d)) / 3);
        }
        uv.needsUpdate = true;

        const m = new THREE.Matrix4();
        // Facing BACK down the road, at the car that is about to read it.
        //
        // A `PlaneGeometry` faces local +Z, and yawing it by the track heading
        // points that at the corner — so every braking board on the calendar
        // was turned away from the traffic, and what an approaching driver saw
        // was its back through a double-sided material: the number mirrored.
        // Half a turn puts it the right way round.
        //
        // No probe can see this. Two independent sessions found it the same
        // way — by reading a board in an audit screenshot and noticing that
        // Silverstone's "150" said "0S".
        const q = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), Math.atan2(track.tx[i], track.tz[i]) + Math.PI,
        );
        m.compose(
          new THREE.Vector3(
            track.px[i] + track.nx[i] * lat,
            track.elevation[i] + 0.85,
            track.pz[i] + track.nz[i] * lat,
          ),
          q,
          new THREE.Vector3(1, 1, 1),
        );
        g.applyMatrix4(m);
        boards.push(g);

        // Legs long enough to go into the ground on the low side of a camber.
        const parts: [number, number, number, number, number, number][] = [
          [0.05, 1.75, 0.05, -0.36, -0.42, -0.045], [0.05, 1.75, 0.05, 0.36, -0.42, -0.045],
          [1.08, 0.05, 0.05, 0, 0.515, -0.02], [1.08, 0.05, 0.05, 0, -0.515, -0.02],
          [0.05, 1.08, 0.05, -0.515, 0, -0.02], [0.05, 1.08, 0.05, 0.515, 0, -0.02],
        ];
        for (const [w, h, d_, x, y, z] of parts) {
          const part = new THREE.BoxGeometry(w, h, d_);
          part.translate(x, y, z);
          part.applyMatrix4(m);
          stands.push(part);
        }
      }
    }

    if (boards.length > 0) {
      const merged = mergeGeometries(boards, false);
      for (const g of boards) g.dispose();
      if (merged) {
        const mesh = new THREE.Mesh(merged, markerMat);
        mesh.frustumCulled = false;
        root.add(mesh);
        geometries.push(merged);
      }
      const frames = mergeGeometries(stands, false);
      for (const g of stands) g.dispose();
      if (frames) {
        const steel = new THREE.MeshStandardMaterial({ color: 0x8e9297, roughness: 0.5, metalness: 0.6 });
        const mesh = new THREE.Mesh(frames, steel);
        mesh.castShadow = true;
        root.add(mesh);
        geometries.push(frames);
        materials.push(steel);
      }
    }
    materials.push(markerMat);
    textures.push(markerTex);
  }

  // --- Ground --------------------------------------------------------------
  //
  // Was one flat quad at a constant height, which is what made the circuit a
  // mesa: the road climbs 58m at Spa and the world it stands in did not, so the
  // join between them was a vertical wall as tall as the climb. It is now a
  // height field driven by the circuit's own elevation, sampled at exactly the
  // points the skirt's foot is sampled at. Padding is unchanged and generous:
  // looking down a 1km straight, ground that stops 400m past the circuit shows
  // its own edge as a hard horizon line, so it reaches beyond the fog's far
  // distance rather than beyond the track.
  {
    const mat = land ? landMaterial(land, track.def.id) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    // The ground is the single largest surface in the scene, so it is also the
    // one where a flat colour is most obvious.
    if (land) layLand(ground.geometry, track, look);
    else detail.apply(mat, bare ? SURFACES.runoff : SURFACES.grass);
    for (const tile of ground.tiles()) {
      const mesh = new THREE.Mesh(tile, mat);
      mesh.receiveShadow = quality === 'high';
      // Named, so that a probe can tell the ground from what stands on it.
      mesh.name = GROUND_MESH_NAME;
      // After what stands on it: from the road half of it is behind a house, a tree or a wall.
      mesh.renderOrder = 1;
      root.add(mesh);
      geometries.push(tile);
    }
    geometries.push(ground.geometry);
    materials.push(mat);
  }

  // --- Set dressing --------------------------------------------------------
  // Cheap instanced blocks along the outside of the circuit. They exist to give
  // the eye something to measure speed against, which matters far more for the
  // sensation of speed than any amount of surface detail.
  {
    const planting = new Planting(track.def.id, look, (k) => treeSheet(k) !== null, paddockYard(track));
    const fronts = facadeSheet(), houses = fronts ? new Town(quality) : null;
    const around = buildSurroundings(track, world, quality, groundAt, treeCutout, planting, houses);
    root.add(around.root);
    const town = townBehind(track, world);
    // Nothing the circuit placed is drawn standing in the sea, or where a stand is.
    const items = [...world.scenery, ...town].filter((i) => i.kind === 'tree'
      || (toWater(look, i.x, i.z) < -12 && !around.taken(i.x, i.z, Math.max(i.spanX, i.spanZ) / 2)));
    const dressing = buildSceneryInstances(track, quality, items, groundAt, planting, world, houses);
    if (dressing) {
      for (const m of dressing.meshes) root.add(m);
      geometries.push(...dressing.geometries);
      materials.push(...dressing.materials);
      textures.push(...dressing.textures);
    }
    const backdrop = buildBackdrop(
      track, world, quality, groundAt, treeCutout, [...town, ...around.houses], dressing?.firs ?? [], planting);
    if (backdrop) {
      for (const m of backdrop.meshes) root.add(m);
      geometries.push(...backdrop.geometries);
      materials.push(...backdrop.materials);
      textures.push(...backdrop.textures);
    }
    surroundings = around;
    if (houses && houses.count > 0) {
      const built = houses.build(fronts!, track.def.ambience === 'night');
      for (const m of built.meshes) root.add(m);
      geometries.push(...built.meshes.map((m) => m.geometry));
      materials.push(...built.materials);
      textures.push(...built.textures);
    }
    const watching = crowdSheet();
    if (watching) {
      const near = new Distance(track), yard = paddockYard(track), fans = look.stands.fans;
      const people = onBalconies(houses?.ledges ?? [], (x, z) => near.to(x, z, 120), quality, fans);
      if (quality !== 'low' && track.def.scenery !== 'street') {
        const built = items.filter((i) => i.kind !== 'tree').map(footprintOf);
        const free = (x: number, z: number): boolean => !yard(x, z) && toWater(look, x, z) < -4 && !around.taken(x, z, 1)
          && world.keepOut.clearOfBox(x, z, 1, 0, 0.5, 0.5, 6)
          && !built.some((f) => Math.abs((x - f.x) * f.cos - (z - f.z) * f.sin) < f.halfX + 1.5 && Math.abs((x - f.x) * f.sin + (z - f.z) * f.cos) < f.halfZ + 1.5);
        people.push(...alongTheFence(track, world.barrierOffsets, groundAt, free, fans, track.def.scenery === 'desert' ? 0 : 0.5));
      }
      if (people.length > 0) {
        const mat = crowdMaterial(watching, quality, track.def.ambience === 'night'), all = scattered(people, mat);
        for (const m of all) root.add(m);
        geometries.push(...all.map((m) => m.geometry));
        materials.push(mat);
      }
    }
    if (planting.plants.length > 0) {
      trees = new Trees(planting.plants, treeSheet, quality);
      root.add(trees.root);
    }
  }

  return {
    root,
    grass,
    stones,
    trees,
    groundAt,
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      detail.dispose();
      surroundings?.dispose();
      trees?.dispose();
      root.clear();
    },
  };
}

/**
 * How much rubber is left in streaks at each node: a lot where they brake
 * hardest, some where they get back on the power out of a slow corner.
 */
function brakingMarks(track: TrackSpline): Float32Array {
  const { count, targetSpeed: v } = track, step = track.length / count, raw = new Float32Array(count), out = new Float32Array(count);
  const over = Math.max(1, Math.round(12 / step));
  for (let i = 0; i < count; i++) {
    const w = v[(i + over) % count], a = (v[i] * v[i] - w * w) / (2 * over * step);
    raw[i] = a > 0 ? Math.min(1, Math.max(0, (a - 9) / 22)) : Math.min(0.55, Math.max(0, (-a - 5) / 9)) * (v[i] < 45 ? 1 : 0);
  }
  // Nobody starts to brake at the same metre as the driver before.
  const soft = Math.round(18 / step);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -soft; k <= soft; k++) sum += raw[(i + k + count) % count];
    out[i] = sum / (2 * soft + 1);
  }
  return out;
}

function addMesh(
  root: THREE.Group,
  builder: StripBuilder,
  doubleSided: boolean,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  detail: SurfaceDetail,
  profile: SurfaceProfile,
  /**
   * Depth bias toward the camera, for a surface that lies on top of another.
   *
   * The circuit's surfaces are stacked in a few centimetres — run-off at 0,
   * road at 0.02, paint at 0.035, kerb crown at 0.055 — and separation in
   * metres is not what decides a depth test. With a 0.35m near plane and a
   * 4000m far plane the depth buffer resolves about z^2 * 8.5e-8 metres, so
   * 15mm of paint over asphalt starts fighting at 420m and the kerb's outer
   * skirt, which clears the run-off by 1.5mm, fights from 130m — and from 78m
   * in the cockpit, whose near plane is closer still. What that looks like is a
   * dark line crawling along the outside of every kerb and a break-up of the
   * white line at distance, which is exactly the reported "black lines".
   *
   * A polygon offset is the right fix rather than more separation: raising the
   * kerb skirt far enough to win on depth would lift it visibly off the ground.
   */
  depthBias = 0,
  /**
   * Name given to the finished mesh, for the surfaces a probe has to FIND.
   *
   * Empty for everything else. `probe:banking` raycasts the drawn asphalt to
   * check that a car is standing on it, and it cannot ask for "the third
   * vertex-coloured child" — that is an identification a reordering silently
   * inverts. Same reason `Terrain` exports `GROUND_MESH_NAME`.
   */
  name = '',
  /** Finishes the shape, and gives it another material than the usual if it wants one. */
  made?: (geo: THREE.BufferGeometry) => THREE.MeshStandardMaterial | undefined,
): void {
  const geo = builder.build();
  if (!geo) return;
  // Standard rather than Lambert: the road picks up the environment probe, which
  // is what stops asphalt reading as flat paint next to a reflective car.
  const own = made?.(geo);
  const mat = own ?? new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: depthBias !== 0,
    polygonOffsetFactor: -depthBias,
    polygonOffsetUnits: -depthBias,
  });
  // Projected grain, roughness break-up and a bump. Without this every surface
  // is a single flat colour over hundreds of square metres, which no amount of
  // lighting or post-processing disguises.
  if (own) own.side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  else detail.apply(mat, profile);
  const mesh = new THREE.Mesh(geo, mat);
  if (name) mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = profile === SURFACES.wall;
  mesh.frustumCulled = false; // one object spanning the whole circuit
  root.add(mesh);
  geometries.push(geo);
  materials.push(mat);
}

/** Stands are drawn, and choose whether to have a roof, by the square. */
const STAND_SQUARE_M = 160;

/** The deck's half width beyond the parapet line, metres, and how deep it is. */
const DECK_OUT_M = 0.55, DECK_DEEP_M = 1.25;

type P3 = [number, number, number];

/**
 * What a flyover does to the road that runs under it: the walls that hold up
 * the road above have to stop at that road's own barrier, and the deck has to
 * land on something there.
 */
function underFlyovers(track: TrackSpline, world: WorldModel): {
  /** Cuts a wall back to the lower road's barrier. True if none of it is left. */
  trim(a: P3, b: P3): boolean;
  /** Foot, foot and top height of each length of abutment. */
  abutments: [P3, P3, number][];
} {
  const count = track.count;
  const line = (n: number, side: -1 | 1): number =>
    track.width[n] * 0.5 + Math.max(2.2, (side > 0 ? world.drawnOffsets.left : world.drawnOffsets.right)[n]);
  const abutments: [P3, P3, number][] = [];
  const lower: number[] = [];
  for (const f of world.flyovers) {
    const mid = track.elevation[(f.from + f.to) >> 1];
    /** Height of the deck's underside over a point, or null if it is not under it. */
    const deckOver = (x: number, z: number): number | null => {
      let best = Infinity, n = 0;
      for (let k = f.from - 6; k <= f.to + 6; k++) {
        const u = (k + count) % count;
        const d = Math.hypot(track.px[u] - x, track.pz[u] - z);
        if (d < best) { best = d; n = u; }
      }
      const lat = (x - track.px[n]) * track.nx[n] + (z - track.pz[n]) * track.nz[n];
      return Math.abs(lat) < line(n, lat > 0 ? 1 : -1) + DECK_OUT_M ? track.elevation[n] - DECK_DEEP_M + 0.15 : null;
    };
    for (let i = 0; i < count; i++) {
      if (mid - track.elevation[i] < 4) continue;
      let near = Infinity;
      for (let k = f.from; k <= f.to; k++) {
        near = Math.min(near, Math.hypot(track.px[i] - track.px[k], track.pz[i] - track.pz[k]));
      }
      if (near > 45) continue;
      lower.push(i);
      const j = (i + 1) % count;
      for (const side of [-1, 1] as const) {
        const at = (t: number): P3 => {
          const off = side * (line(i, side) * (1 - t) + line(j, side) * t + 0.45);
          const x = (track.px[i] + track.nx[i] * off) * (1 - t) + (track.px[j] + track.nx[j] * off) * t;
          const z = (track.pz[i] + track.nz[i] * off) * (1 - t) + (track.pz[j] + track.nz[j] * off) * t;
          return [x, track.elevation[i] * (1 - t) + track.elevation[j] * t, z];
        };
        for (let q = 0; q < 6; q++) {
          const a = at(q / 6), b = at((q + 1) / 6);
          const top = deckOver((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
          if (top !== null) abutments.push([a, b, top]);
        }
      }
    }
  }
  const inside = (p: P3): boolean => lower.some((n) => {
    const dx = p[0] - track.px[n], dz = p[2] - track.pz[n];
    if (track.elevation[n] > p[1] - 3 || Math.abs(dx * track.tx[n] + dz * track.tz[n]) > 2.5) return false;
    const lat = dx * track.nx[n] + dz * track.nz[n];
    return Math.abs(lat) < line(n, lat > 0 ? 1 : -1) + 0.45;
  });
  return {
    abutments,
    trim(a, b): boolean {
      if (lower.length === 0) return false;
      const ia = inside(a), ib = inside(b);
      if (!ia && !ib) return false;
      if (ia && ib) return true;
      const out: P3 = [...(ia ? b : a)], cut = ia ? a : b;
      let lo = 0, hi = 1;
      const on = (t: number): P3 => [out[0] + (cut[0] - out[0]) * t, out[1] + (cut[1] - out[1]) * t, out[2] + (cut[2] - out[2]) * t];
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (inside(on(m))) hi = m; else lo = m; }
      const end = on(lo);
      cut[0] = end[0]; cut[1] = end[1]; cut[2] = end[2];
      return false;
    },
  };
}

/**
 * Set dressing: trees, grandstands and city blocks as instanced meshes.
 *
 * The first version used boxes, which read exactly as boxes — pale green slabs
 * standing in a field. Scenery is what the eye measures speed against, so it has
 * to at least resolve as *objects* rather than as geometry.
 *
 * Three instanced meshes means three draw calls for several hundred objects. A
 * tree is a trunk plus two offset cones, which is enough to read as a tree in
 * peripheral vision at 300 km/h, and that is the only place it is ever seen.
 *
 * WHERE each object goes is not decided here. It is decided by
 * `buildSceneryLayout`, which tests every candidate footprint against the whole
 * circuit — because this function used to pick a lateral offset from the local
 * node and never look further, and a closed loop that folds back on itself will
 * happily put that offset on top of the road somewhere else. At Monaco that
 * meant a thirty-metre building standing across the racing surface with the
 * player's car inside it. The layout also has to be shared with the simulation,
 * which collides against these objects, and the only way for the drawing and
 * the colliding to agree is for both to read the same list.
 */
function buildSceneryInstances(
  track: TrackSpline,
  quality: 'low' | 'high',
  items: readonly SceneryItem[],
  groundAt: (x: number, z: number) => number,
  planting: Planting,
  world: WorldModel,
  houses: Town | null,
): {
  /** Trees that are conifers here, left for `buildBackdrop` to draw. */
  firs: PlacedTree[];
  meshes: THREE.InstancedMesh[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  /**
   * The textures the materials above sample. Returned SEPARATELY because
   * `material.dispose()` does not dispose a material's textures — that is
   * three.js's contract, not an oversight — and the session-exit regression
   * counts `renderer.info.memory.textures` across an abandon-and-re-enter.
   * The foliage map and the facade atlas leaked exactly this way the day
   * they were added.
   */
  textures: THREE.Texture[];
} | null {
  if (items.length === 0) return null;
  const textures: THREE.Texture[] = [];

  const scenery = track.def.scenery;
  const look = lookOf(track.def.id);
  const night = track.def.ambience === 'night';
  const lamps = night ? new Distance(track) : null;
  const lampShade = (x: number, z: number): number =>
    (night ? 0.045 + 0.13 * (1 - smooth((lamps!.to(x, z, 150) - 25) / 90)) : 1);
  /** The lowest ground under a footprint, so that nothing stands on air. */
  const footing = (item: SceneryItem): number => {
    const c = Math.cos(item.yaw), sn = Math.sin(item.yaw);
    let low = groundAt(item.x, item.z);
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const lx = (u * item.spanX) / 2, lz = (v * item.spanZ) / 2;
      low = Math.min(low, groundAt(item.x + c * lx + sn * lz, item.z - sn * lx + c * lz));
    }
    return low - 0.3;
  };

  // --- Tree ---------------------------------------------------------------
  /**
   * A DESERT CIRCUIT GETS PALMS, NOT SHRUBS.
   *
   * Bahrain and Jeddah were drawing the Silverstone broadleaf tinted brown at
   * half a metre tall. `reference/target/90.png` has date palms as the tallest
   * things in frame after the floodlight towers, and they are most of what
   * makes that skyline read as the Gulf.
   *
   * NOTE THE SCALE CONVENTIONS DIFFER and that is deliberate rather than
   * sloppy: the broadleaf is authored at its real size and instanced around
   * 1.0, the palm is authored at ONE METRE and instanced by its height in
   * metres. Mixing them silently is exactly how the desert got shrubs, so the
   * placement loop below branches on scenery for the scale too.
   */
  const isDesert = scenery === 'desert';
  let treeGeo: THREE.BufferGeometry;
  if (isDesert) {
    treeGeo = makePalmGeometry(quality);
  } else {
    treeGeo = makeBroadleafGeometry(quality);
  }

  // --- Grandstand: a raked seating deck, a cantilever roof, and a crowd ----
  // Vertex-coloured, so one instanced mesh covers every stand on the circuit
  // and each still has seats, steelwork and several hundred people in it.
  // Two sorts, with a roof and without, a neighbourhood of each at a time.
  const standSpec = grandstandPreset('trackside', quality, 11, look.stands);
  const watching = crowdSheet(), standSpecs = [standSpec, { ...standSpec, roof: false, seed: 23 }];
  const standGeos = standSpecs.map((o) => buildGrandstandGeometry(o, !watching));
  const roofed = (item: SceneryItem): boolean =>
    hash(Math.floor(item.x / STAND_SQUARE_M), Math.floor(item.z / STAND_SQUARE_M), 9) < look.stands.roofed;

  // --- Building, for street circuits --------------------------------------
  // A unit cube, scaled per instance. Chamfered on the unit, so a 20m block
  // gets a proportionate reveal at its corners — a raw box silhouette against
  // the sky is the single most obvious tell there is, and on a street circuit
  // these are most of the horizon.
  const buildingGeo = quality === 'low'
    ? new THREE.BoxGeometry(1, 1, 1)
    : chamferBox(1, 1, 1, 0.012);

  /**
   * One material for trunk and canopy both.
   *
   * The trunk shares the canopy's texture, and that is not laziness: the
   * merged geometry has one UV set, the trunk's cylinder unwraps into the
   * texture's dense middle where alpha is solid, and a bark-coloured trunk
   * under a canopy that reaches the ground is not visible from any camera this
   * game has. Splitting them would cost a second draw call per circuit for a
   * detail no shot contains.
   */
  const treeMap = isDesert ? treeCutout(drawFrond()) : makeFoliageTexture();
  textures.push(treeMap);
  const treeMat = new THREE.MeshStandardMaterial({
    map: treeMap,
    alphaTest: FOLIAGE_ALPHA_TEST,
    // Cutout, not blend — same reasoning as the fence: a blended canopy needs
    // sorting against every other tree and flickers as the camera moves.
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0,
    vertexColors: true,
  });
  // LEAVES LET LIGHT THROUGH. Looking toward the sun a canopy is brighter than
  // looking away from it, and yellower: what arrives has been through a leaf.
  treeMat.onBeforeCompile = (shader) => {
    // A canopy is lit as one round mass, so both faces of a card share the
    // canopy's own normal rather than flipping to the card's.
    if (!isDesert) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(vNormal);');
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */`
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 L = directionalLights[0].direction;
        vec3 V = normalize(vViewPosition);
        // The bark is the part of the sheet that is not green.
        float leaf = smoothstep(0.0, 0.03, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        float through = pow(clamp(dot(V, -normalize(L + normal * 0.4)), 0.0, 1.0), 3.0) * 1.3
                      + clamp(-dot(normal, L), 0.0, 1.0) * 0.45;
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb
          * vec3(1.05, 1.15, 0.5) * RECIPROCAL_PI * through * leaf * 1.1;
      }
      #endif
    `);
  };
  treeMat.customProgramCacheKey = () => (isDesert ? 'fronds' : 'leaves');
  const standMat = wear(new THREE.MeshStandardMaterial({
    roughness: 0.75, metalness: 0.05, vertexColors: true,
  }), quality, { top: 'ribs', seats: look.stands.seats });
  /**
   * BUILDINGS WITH FACADES, PROJECTED FROM WORLD SPACE.
   *
   * They were flat untextured boxes, and a flat untextured box at forty metres
   * is the most obviously synthetic object a renderer can put on a horizon —
   * it has a silhouette and nothing else, so the eye reads "grey solid" and
   * never resolves it into a building.
   *
   * ---------------------------------------------------------------------------
   * WHY THE UVs CANNOT BE USED
   * ---------------------------------------------------------------------------
   *
   * These are ONE instanced unit cube scaled per instance — nine metres wide
   * here, forty there. The geometry's UVs are shared, so a window texture
   * mapped through them is stretched by whatever each instance's scale happens
   * to be: the same texture gives two-metre windows on the small block and
   * nine-metre windows on the tower, and a nine-metre window is a garage door.
   * Per-instance UV scaling is not something `InstancedMesh` offers.
   *
   * So the facade is projected from WORLD POSITION instead, in metres, exactly
   * the way `SurfaceDetail` projects the road. Every building then gets windows
   * of the same real size whatever its dimensions, adjacent faces line up at
   * the corners for free, and nothing has to be unwrapped.
   *
   * Vertical faces are projected from XY or ZY depending on which way the
   * normal points, so a facade never smears; the roof takes XZ and gets the
   * plant-room speckle rather than windows, which is what you see from a
   * trackside camera looking slightly up at a distant block.
   */
  const buildingMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
  {
    const facade = scenery === 'street' && track.def.ambience === 'day'
      ? makeTownhouseTexture() : makeFacadeTexture();
    textures.push(facade);
    buildingMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFacade = { value: facade };
      shader.uniforms.uNight = { value: night ? 1 : 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>',
          '#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNrm;\nvarying float vCorner;')
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\n'
          // In the building's own metres, from its own foot, so windows are
          // level and square whichever way it faces.
          + 'vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));\n'
          + 'vWorldPos = (transformed + 0.5) * size;\n'
          + 'vCorner = instanceMatrix[3].x;\n'
          + 'vWorldNrm = objectNormal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>',
          '#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNrm;\nvarying float vCorner;\n'
          + 'uniform sampler2D uFacade; uniform float uNight; float vPane = 0.0; vec3 vPaneTint = vec3(0.0);')
        .replace('#include <color_fragment>', /* glsl */`
          #include <color_fragment>
          vec3 an = abs(vWorldNrm);
          // Whichever axis the face points down decides the projection. The
          // roof (y-dominant) gets XZ and reads as plant and ducting; the walls
          // get the elevation they actually face.
          vec2 fUv = an.y > max(an.x, an.z)
            ? vWorldPos.xz * 0.11
            : (an.x > an.z ? vec2(vWorldPos.z, vWorldPos.y) : vec2(vWorldPos.x, vWorldPos.y)) * 0.11;
          fUv.x += floor(vCorner) * 0.25;
          vec4 fac = an.y > 0.7 ? vec4(0.62, 0.6, 0.58, 1.0) : texture2D(uFacade, fUv);
          // Multiplied, so the instance's own colour still decides the
          // building's overall tone and the texture only ever removes light —
          // the same rule the road's grain follows.
          diffuseColor.rgb *= mix(vec3(1.0), fac.rgb, 0.9);
          if (uNight > 0.5 && an.y < 0.7) {
            // One pane in the picture is an eighth of it wide and a third high.
            vec2 cell = fUv * vec2(8.0, 3.0);
            vec2 id = floor(cell), in2 = fract(cell);
            float whole = floor(vCorner);
            float pick = fract(sin(dot(id, vec2(12.99, 78.23)) + whole * 3.7) * 43758.5);
            // Rooms are lit by the floor as much as one at a time.
            float storey = fract(sin(id.y * 4.1 + whole * 1.3) * 951.1);
            float lit = step(0.8 - storey * 0.4, pick);
            float glass = step(0.1, in2.x) * step(in2.x, 0.9) * step(0.42, in2.y) * step(in2.y, 0.86);
            float blur = clamp(max(fwidth(cell.x), fwidth(cell.y)) * 1.2, 0.0, 1.0);
            vPane = mix(lit * glass, 0.16, blur) * smoothstep(1.5, 3.0, vWorldPos.y);
            vPaneTint = mix(vec3(1.0, 0.72, 0.4), vec3(0.75, 0.88, 1.0), step(0.72, fract(whole * 0.37 + storey)));
          }
        `)
        .replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vPaneTint * vPane * 0.85;');
    };
    buildingMat.customProgramCacheKey = () => 'facade';
  }

  /** The same block as a house, on the level its terrace is laid at. */
  const reach = new Distance(track);
  const raise = (item: SceneryItem, foot: number, top: number): void => {
    const c = Math.cos(item.yaw), sn = Math.sin(item.yaw);
    let high = -Infinity;
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const lx = (u * item.spanX) / 2, lz = (v * item.spanZ) / 2;
      high = Math.max(high, groundAt(item.x + c * lx + sn * lz, item.z - sn * lx + c * lz));
    }
    const level = high + (high - foot - 0.3 < 1.1 ? 0.06 : 0.36), h = Math.max(6.5, top - level);
    const d = reach.to(item.x, item.z, 150) - Math.max(item.spanX, item.spanZ) / 2;
    houses!.raise({
      x: item.x, z: item.z, yaw: item.yaw, w: item.spanX, d: item.spanZ, foot, level, h, a: item.h, b: item.h2, near: d < 62, shade: lampShade(item.x, item.z),
      pave: world.keepOut.clearOfBox(item.x, item.z, c, sn, item.spanX / 2 + 1.7, item.spanZ / 2 + 1.7, 0.5),
      design: scenery !== 'street' ? campus(item.h, item.h2) : night ? gulf(item.h, item.h2, h) : riviera(item.h, item.h2, h),
    });
  };

  const firs: PlacedTree[] = [];
  const isFir = (item: SceneryItem): boolean => !isDesert && hash(item.x, item.z, 8) < look.trees.conifer;
  let treeSlots = 0;
  let standSlots = 0;
  let buildingSlots = 0;
  for (const item of items) {
    if (item.kind === 'tree') treeSlots++;
    else if (item.kind === 'grandstand') standSlots++;
    // The main stands are in the same list — they have to be, so that the
    // simulation collides with them — but the paddock draws them, from a much
    // larger preset. Skipped here rather than filtered out of the list, because
    // the list is the world and this is only one of the two things that read it.
    else if (item.kind === 'mainstand') continue;
    else buildingSlots++;
  }

  // `Math.max(1, n)` here and on `count` below is how a grandstand ended up
  // standing in the middle of the road at Jeddah.
  //
  // Jeddah is a street circuit: 206 buildings, no trees, and no trackside
  // grandstands. Allocating a minimum of one slot and then setting the draw
  // count to that same minimum means an InstancedMesh with nothing to draw
  // draws ONE instance anyway — at the identity matrix, because nothing ever
  // wrote to it. The identity matrix is the world origin, and the world origin
  // at Jeddah is on the racing surface at s=939m. Monaco has the same empty
  // counts and got away with it only because its origin happens to fall off
  // the road.
  //
  // The floor is kept on the allocation, because InstancedMesh rejects a
  // capacity of zero, and removed from the count, which is what actually gets
  // drawn.
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, Math.max(1, treeSlots));
  const stands = standGeos.map((g) => new THREE.InstancedMesh(g, standMat, Math.max(1, standSlots)));
  const buildings = new THREE.InstancedMesh(buildingGeo, buildingMat, Math.max(1, buildingSlots));
  for (const m of [trees, ...stands, buildings]) { m.castShadow = true; m.receiveShadow = m !== trees; }

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const colour = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);

  const roofs: SceneryItem[] = [];
  let treeN = 0;
  const standN = [0, 0];
  let buildingN = 0;

  for (const item of items) {
    if (item.kind === 'mainstand') continue;
    quat.setFromAxisAngle(up, item.yaw);

    if (item.kind === 'building') {
      // The box geometry is a unit cube centred on its origin, so it is lifted
      // by half its height to stand on the ground.
      const foot = footing(item), tall = item.height + Math.max(0, groundAt(item.x, item.z) - foot);
      if (houses) {
        raise(item, foot, foot + tall);
        continue;
      }
      pos.set(item.x, foot + tall * 0.5, item.z);
      scale.set(item.spanX, tall, item.spanZ);
      matrix.compose(pos, quat, scale);
      buildings.setMatrixAt(buildingN, matrix);
      if (scenery === 'street' && track.def.ambience === 'day') {
        // Riviera plaster: cream, ochre, peach, rose, and some plain white.
        const plaster = [0xf2e6cc, 0xe9cf9f, 0xefc3a0, 0xe6b3a0, 0xf4efe6, 0xdcc9b0, 0xf1dcb4];
        colour.setHex(plaster[Math.floor(item.h2 * 6.99)]);
        roofs.push({ ...item, y: foot + tall - item.height });
      } else if (scenery === 'street') colour.setHSL(0.09, 0.2 - item.h2 * 0.14, 0.5 + item.h * 0.32);
      else colour.setHSL(0.58 + item.h2 * 0.05, 0.06, 0.24 + item.h * 0.2);
      // Only what stands near the lamps is lit by them.
      if (night) colour.multiplyScalar(lampShade(item.x, item.z));
      buildings.setColorAt(buildingN, colour);
      buildingN++;
      continue;
    }

    if (item.kind === 'grandstand') {
      pos.set(item.x, standFloor(item, groundAt).floor, item.z);
      scale.set(1, 1, 1);
      matrix.compose(pos, quat, scale);
      const sort = roofed(item) ? 0 : 1;
      stands[sort].setMatrixAt(standN[sort], matrix);
      // Near-white: the stand carries its own colours per vertex, and an
      // instance tint multiplies them, so anything darker greys out the crowd.
      colour.setHSL(0.58, 0.05, 0.86 + item.h * 0.1);
      stands[sort].setColorAt(standN[sort]++, colour);
      continue;
    }

    // The tree geometry is authored around a canopy radius of 1.9m, so the
    // layout's footprint and this scale have to be derived from the same
    // number — see `buildSceneryLayout`.
    // Desert: the palm is authored at one metre, so this IS its height. Date
    // palms along a Gulf circuit run eight to fifteen metres and vary a lot,
    // which is what stops a row of them reading as a fence.
    if (isFir(item)) {
      firs.push({ x: item.x, z: item.z, h: item.h, h2: item.h2 });
      continue;
    }
    const size = isDesert ? 8.0 + item.h * 7.0 : (0.8 + item.h * 0.85) * (look.trees.tall[0] / 10);
    // The drawn crown was 8.5m of tree at a size of one.
    if (planting.put(isDesert ? 'palm' : 'broad', item.x, groundAt(item.x, item.z) - 0.12, item.z,
      isDesert ? size : size * 7.8 * (0.85 + item.h2 * 0.5), item.h, item.h2)) continue;
    pos.set(item.x, isDesert ? groundAt(item.x, item.z) - 0.1 : groundAt(item.x, item.z) - 0.15, item.z);
    // A palm's crown does not widen with its trunk.
    const wide = isDesert ? 9.5 + item.h2 * 3 : size;
    scale.set(wide, size * (isDesert ? 1 : 0.85 + item.h2 * 0.5), wide);
    matrix.compose(pos, quat, scale);
    trees.setMatrixAt(treeN, matrix);
    const [hue, sat, light, wander] = look.trees.broad;
    if (isDesert) colour.setHSL(0.2, 0.12, 0.62 + item.h2 * 0.14);
    else if (look.trees.blossom && item.h2 < look.trees.blossom.share) colour.setHex(look.trees.blossom.colour).multiplyScalar(1.7);
    else colour.setHSL(hue + 0.02 + (item.h - 0.5) * wander * 2, sat * 0.85, light * (0.5 + item.h2 * 0.2));
    trees.setColorAt(treeN, colour);
    treeN++;
  }

  trees.count = treeN;
  stands.forEach((m, k) => { m.count = standN[k]; });
  buildings.count = buildingN;
  for (const m of [trees, ...stands, buildings]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  const meshes: THREE.InstancedMesh[] = [];
  const extraGeo: THREE.BufferGeometry[] = [];
  const extraMat: THREE.Material[] = [];
  if (treeN > 0) meshes.push(...byNeighbourhood(trees, 500));
  if (watching && standN.some((n) => n > 0)) {
    const mat = crowdMaterial(watching, quality, track.def.ambience === 'night');
    extraMat.push(mat);
    stands.forEach((m, k) => {
      if (standN[k] === 0) return;
      const people = crowdGeometry(seated(standSpecs[k], FRONT_ROW_M, quality));
      extraGeo.push(people);
      meshes.push(...fill(m, people, mat, STAND_SQUARE_M));
    });
  }
  stands.forEach((m, k) => { if (standN[k] > 0) meshes.push(...byNeighbourhood(m, STAND_SQUARE_M)); });
  // Buildings were STREET-ONLY, which is why the Bahrain horizon was an empty
  // grey field. A desert circuit has the paddock tower, the pit complex and the
  // hospitality blocks standing well above everything else, and the reference
  // frame is defined by them. Any scenery that placed a building gets to draw
  // it; the layout decides whether to place any.
  if (buildingN > 0) meshes.push(...byNeighbourhood(buildings, 320));
  const shelves = scenery === 'street'
    ? buildTerraces(track, items.filter((i) => i.kind === 'building'), groundAt, lampShade, houses) : null;
  const plinths = buildPlinths(items.filter((i) => i.kind === 'grandstand'), groundAt, lampShade);
  if (plinths) {
    meshes.push(...plinths.meshes);
    extraGeo.push(plinths.geometry);
    extraMat.push(plinths.material);
  }
  if (shelves) {
    if (shelves.stone) {
      meshes.push(...shelves.stone.meshes);
      extraGeo.push(shelves.stone.geometry);
      extraMat.push(shelves.stone.material);
    }
    firs.push(...shelves.planting);
  }
  if (roofs.length > 0) {
    // A tiled hip roof with eaves on every house.
    const hip = new THREE.ConeGeometry(Math.SQRT1_2 * 1.1, 1, 4, 1).toNonIndexed();
    hip.rotateY(Math.PI / 4);
    hip.translate(0, 0.5, 0);
    hip.computeVertexNormals();
    const tiles = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const tops = new THREE.InstancedMesh(hip, tiles, roofs.length);
    roofs.forEach((r, i) => {
      quat.setFromAxisAngle(up, r.yaw);
      pos.set(r.x, r.y + r.height, r.z);
      scale.set(r.spanX, r.height > 34 ? 0.8 : 2.4 + r.h * 1.6, r.spanZ);
      tops.setMatrixAt(i, matrix.compose(pos, quat, scale));
      tops.setColorAt(i, colour.setHSL(0.03 + r.h * 0.02, 0.52, 0.24 + r.h2 * 0.08));
    });
    meshes.push(...byNeighbourhood(tops, 320));
    extraGeo.push(hip);
    extraMat.push(tiles);
  }

  return {
    meshes,
    firs,
    geometries: [treeGeo, ...standGeos, buildingGeo, ...extraGeo],
    materials: [treeMat, standMat, buildingMat, ...extraMat],
    textures,
  };
}


/** Alpha threshold for the catch fence. Shared with its mip chain; see below. */

/**
 * Mip chain for an alpha-tested texture that keeps the same amount of stuff
 * ALIVE at every level.
 *
 * This is the fix for "the entire circuit seems very grainy", and it is worth
 * setting out why, because two previous passes went after the ambient occlusion
 * taps and the grade pass's dither instead and neither made any difference.
 *
 * Measured: freeze the world, pin the camera, render, yaw by a third of a pixel,
 * render again, and take the RMS difference per region in display levels. That
 * is what "grainy" is — the picture is clean in a still and boils the moment
 * anything moves. On a chase frame at Monza:
 *
 *   catch fence   11.4      hiding the fence: 0.15
 *   hoardings      2.8
 *   far asphalt    2.7
 *   grass          1.8
 *   near asphalt   0.4
 *   sky            0.1
 *
 * and turning off the AO taps changed the fence figure from 11.43 to 11.42,
 * the dither changed nothing at all, and turning off FXAA made everything
 * WORSE. The fence was three quarters of the whole effect on its own.
 *
 * The mechanism is the standard alpha-test one. A box-filtered mip of a thin
 * wire grid converges toward the grid's mean coverage — about a quarter here —
 * which is below the 0.45 threshold, so at distance almost every texel fails
 * the test and the surviving ones sit right on the boundary. Every sub-pixel
 * camera movement flips a different set of them. The fence does not fade with
 * distance, it strobes.
 *
 * The fix, from Castano's work on alpha-tested foliage, is to rescale each mip
 * level so that the FRACTION of its texels passing the threshold matches level
 * zero. A binary search on the scale is exact enough in a dozen iterations and
 * runs once, at texture build time. The wire then keeps its apparent density
 * all the way to the horizon instead of dissolving, and because no texel is
 * left balanced on the threshold there is nothing to flip.
 */
function coveragePreservingMips(
  base: Uint8Array, size: number, threshold: number,
): { data: Uint8Array; width: number; height: number }[] {
  const cut = threshold * 255;
  const coverage = (d: Uint8Array, scale: number) => {
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * scale > cut) n++;
    return n / (d.length / 4);
  };

  const levels: { data: Uint8Array; width: number; height: number }[] = [];
  let cur = base;
  let w = size, h = size;
  levels.push({ data: cur, width: w, height: h });
  const target = coverage(cur, 1);

  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const next = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const y0 = Math.min(2 * y, h - 1) * w;
      const y1 = Math.min(2 * y + 1, h - 1) * w;
      for (let x = 0; x < nw; x++) {
        const x0 = Math.min(2 * x, w - 1);
        const x1 = Math.min(2 * x + 1, w - 1);
        const o = (y * nw + x) * 4;
        for (let c = 0; c < 4; c++) {
          next[o + c] = (cur[(y0 + x0) * 4 + c] + cur[(y0 + x1) * 4 + c]
            + cur[(y1 + x0) * 4 + c] + cur[(y1 + x1) * 4 + c] + 2) >> 2;
        }
      }
    }
    // Smallest scale that keeps level zero's coverage. Bounded above so a
    // 1x1 level, whose coverage is either 0 or 1, cannot run away.
    let lo = 1, hi = 24;
    for (let it = 0; it < 14; it++) {
      const mid = (lo + hi) * 0.5;
      if (coverage(next, mid) < target) lo = mid; else hi = mid;
    }
    const s = (lo + hi) * 0.5;
    for (let i = 0; i < next.length; i++) next[i] = Math.min(255, Math.round(next[i] * s));

    levels.push({ data: next, width: nw, height: nh });
    cur = next; w = nw; h = nh;
  }
  return levels;
}

/**
 * A wire-mesh texture for the catch fencing: a grid of thin wires with posts.
 *
 * White on black, used as both the colour map and the alpha map, with the
 * material's own colour tinting it green. Generating it means the wire gauge
 * can be tuned to stay visible at speed — too fine and the fence disappears
 * into aliasing shimmer, too coarse and it reads as a net.
 *
 * The mip chain is built by hand rather than by the driver; see
 * `coveragePreservingMips` for the reason, which is the largest single source
 * of shimmer anywhere in the game.
 */
/**
 * Foliage, as an alpha-cutout canopy texture.
 *
 * ===========================================================================
 * WHY THE TREES WERE THE WORST OBJECT IN THE GAME
 * ===========================================================================
 *
 * A tree was a cylinder trunk and two `ConeGeometry` canopies, smooth-shaded,
 * in one flat green. That is a fine placeholder and it is the single most
 * artificial thing in any wide shot, for a reason worth naming: a real tree has
 * NO SOLID SILHOUETTE. Its outline is thousands of separate leaves against the
 * sky, so the eye reads "tree" from a ragged, semi-transparent edge with light
 * coming through it. A cone has a hard mathematical outline, and no amount of
 * shading rescues that — it will always read as a cone that is the colour of a
 * tree.
 *
 * The fix is the same one every renderer has used for thirty years and it costs
 * nothing here: draw the canopy as a few intersecting ALPHA-CUTOUT CARDS
 * instead of as solid geometry. The silhouette then comes from the texture's
 * alpha rather than from the mesh, which is exactly where a tree's silhouette
 * comes from in life.
 *
 * ===========================================================================
 * GENERATED, NOT DOWNLOADED
 * ===========================================================================
 *
 * There is no foliage photograph in `public/assets/` and this does not need
 * one. Leaf masses are the one natural subject that clustered noise genuinely
 * reproduces: a canopy is a self-similar spray of small elements with a density
 * that falls off toward its edge, which is a handful of lines of canvas work.
 * What a photograph would add is leaf SHAPE, and at the fifteen-to-two-hundred
 * metres these are ever seen from, leaf shape is well under a pixel.
 *
 * One texture for every tree on the circuit, built once.
 */
/**
 * A broadleaf: a trunk, limbs, and sprays of leaves set round a lumpy crown.
 *
 * Each spray is a card, but it carries the crown's normal, not its own, so the
 * whole thing shades as a solid with a lit side and a dark underside. The
 * vertex colour is how deep in the shade of the rest of the crown a spray is.
 */
function makeBroadleafGeometry(quality: 'low' | 'high'): THREE.BufferGeometry {
  let seed = 71;
  const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number, number]): void => {
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  };
  const wood = (g: THREE.BufferGeometry): void => {
    // One leaf-green texel, tinted to bark.
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.02, 0.02);
    paint(g, () => [0.95, 0.42, 0.62]);
    parts.push(g);
  };
  const seg = quality === 'low' ? 5 : 9;
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 3.6, seg);
  trunk.translate(0, 1.8, 0);
  wood(trunk);
  // Lobes: a crown is several rounded masses, not one egg.
  const lobes = [[0, 5.6, 0, 1.9], [1.15, 4.5, 0.4, 1.45], [-1.05, 4.7, 0.65, 1.4], [0.1, 4.3, -1.25, 1.5], [-0.3, 6.7, 0.2, 1.2]];
  for (const [x, y, z] of lobes.slice(1, 4)) {
    const limb = new THREE.CylinderGeometry(0.05, 0.13, 2.1, 5);
    limb.translate(0, 1.05, 0);
    limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y - 2.6, z).normalize()));
    limb.translate(0, 2.6, 0);
    wood(limb);
  }
  const sprays = quality === 'low' ? 5 : 13;
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const middle = new THREE.Vector3(0, 4.7, 0);
  for (const [lx, ly, lz, r] of lobes) {
    for (let i = 0; i < sprays; i++) {
      const up = 1 - (2 * (i + 0.5)) / sprays;
      const a = i * 2.399963 + lx * 3;
      const ring = Math.sqrt(1 - up * up);
      n.set(Math.cos(a) * ring, up, Math.sin(a) * ring);
      const size = r * (quality === 'low' ? 1.9 : 1.35) * (0.85 + rnd() * 0.35);
      const g = new THREE.PlaneGeometry(size, size, 1, 1);
      g.rotateZ(rnd() * Math.PI * 2);
      // Clear of the corner the bark is painted in.
      const uv = g.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.07 + uv.getX(k) * 0.93, 0.07 + uv.getY(k) * 0.93);
      // Mostly facing out, tipped at random so no two lie in one plane.
      v.copy(n).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.3)).normalize();
      g.applyQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v));
      g.translate(lx + n.x * r * 0.62, ly + n.y * r * 0.62, lz + n.z * r * 0.62);
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      for (let k = 0; k < pos.count; k++) {
        v.set(pos.getX(k) - lx, pos.getY(k) - ly, pos.getZ(k) - lz).normalize();
        const m = new THREE.Vector3(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(middle).normalize();
        v.lerp(m, 0.45).normalize();
        nor.setXYZ(k, v.x, v.y, v.z);
      }
      const tint = 0.86 + rnd() * 0.28;
      paint(g, (px, py, pz) => {
        const out = Math.hypot(px / 2.9, (py - 5.1) / 3, pz / 2.9);
        const k = tint * (0.34 + 0.66 * clamp01(out * 0.62 + (py - 4.2) * 0.13));
        return [k, k, k];
      });
      parts.push(g);
    }
  }
  const merged = mergeGeometries(parts, false) ?? trunk;
  for (const g of parts) if (g !== merged) g.dispose();
  return merged;
}

function makeFoliageTexture(): THREE.Texture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, S, S);

  // A deterministic hash, so every circuit gets the same canopy and a
  // screenshot taken twice is the same screenshot.
  let seed = 0x9e3779b9;
  const rnd = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // A solid corner for the bark to take its colour from.
  g.fillStyle = '#6f9a50';
  g.fillRect(0, 0, 32, 32);
  // A spray of real leaf shapes: pointed, creased down the middle, drawn dark
  // ones first so the lit ones lie on top. The colours are albedo, not what a
  // leaf looks like in a photograph, so they are lighter than they seem.
  const LEAVES = 1500;
  for (let i = 0; i < LEAVES; i++) {
    const t = i / LEAVES;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * (0.40 + 0.07 * Math.sin(a * 5) + 0.03 * Math.sin(a * 11));
    const len = 17 + rnd() * 15;
    const wide = len * (0.24 + rnd() * 0.12);
    const l = 25 + t * 22 + rnd() * 9;
    const h = 88 + rnd() * 26;
    g.save();
    g.translate((0.5 + Math.cos(a) * r) * S, (0.5 + Math.sin(a) * r) * S);
    g.rotate(a + (rnd() - 0.5) * 2.2);
    for (const side of [-1, 1]) {
      g.fillStyle = `hsl(${h}, 40%, ${l + side * 4}%)`;
      g.beginPath();
      g.moveTo(-len * 0.5, 0);
      g.quadraticCurveTo(-len * 0.1, side * wide * 1.5, len * 0.5, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  g.globalAlpha = 1;

  const src = g.getImageData(0, 0, S, S).data;
  // The same coverage-preserving chain the fence uses, and for the same reason:
  // a box filter dissolves a cutout as it minifies, so a stand of trees two
  // hundred metres away would fade out instead of merging into a mass.
  return cutoutTexture(new Uint8Array(src), S);
}

/** A drawn tree as a texture: right way up, with no dark fringe round its leaves. */
function treeCutout(canvas: HTMLCanvasElement): THREE.Texture {
  const S = canvas.width;
  const src = canvas.getContext('2d')!.getImageData(0, 0, S, S).data;
  const out = new Uint8Array(src.length);
  const mean = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] > 200) { mean[0] += src[i]; mean[1] += src[i + 1]; mean[2] += src[i + 2]; n++; }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4;
      const solid = src[i + 3] > 0;
      for (let k = 0; k < 3; k++) out[o + k] = solid ? src[i + k] : mean[k] / Math.max(1, n);
      out[o + 3] = src[i + 3];
    }
  }
  return cutoutTexture(out, S);
}

function cutoutTexture(base: Uint8Array, S: number): THREE.Texture {
  const levels = coveragePreservingMips(base, S, FOLIAGE_ALPHA_TEST);
  const tex = new THREE.DataTexture(levels[0].data, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = false;
  tex.mipmaps = levels;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Where a canopy card stops being canopy. Lower than the fence's: foliage is
 * supposed to have soft ragged edges, and a high cut-off squares them off. */
const FOLIAGE_ALPHA_TEST = 0.35;

/**
 * A palm frond, as an alpha cutout.
 *
 * ---------------------------------------------------------------------------
 * WHY THE DESERT NEEDED ITS OWN PLANT
 * ---------------------------------------------------------------------------
 *
 * The desert circuits were drawing the SAME broadleaf tree as Silverstone, at
 * `0.5 + h * 0.4` scale and tinted brown — so metre-high brown shrubs, dotted
 * along a horizon that at Bahrain is defined by date palms eight to fifteen
 * metres tall. `reference/target/90.png` is the evidence: the palms are the
 * tallest things in frame after the floodlight towers and they are what makes
 * the skyline read as the Gulf rather than as anywhere.
 *
 * A palm is the opposite shape from a broadleaf — a bare vertical trunk with
 * everything happening in a crown at the very top — so scaling the broadleaf
 * was never going to get there no matter what number it was given.
 *
 * The frond is drawn as a long tapered blade with the leaflets cut into both
 * edges, which is the whole silhouette: a palm reads as a palm from the
 * ragged comb along each side of an arc.
 */
/**
 * A building elevation: floor bands, window rows, and a bit of grime.
 *
 * Tiled at 0.11 cycles per metre by the projection above, so one tile is about
 * nine metres — three storeys. Drawn once for every building on the circuit.
 */
/** House fronts for a daylight town: plaster, shutters and small balconies. */
function makeTownhouseTexture(): THREE.Texture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d')!;
  let seed = 11;
  const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(110,95,75,${0.015 + rnd() * 0.03})`;
    g.beginPath();
    g.ellipse(rnd() * S, rnd() * S, 8 + rnd() * 50, 12 + rnd() * 80, 0, 0, 6.283);
    g.fill();
  }
  const storey = S / 3, bay = S / 4;
  const shutters = ['#5f7f74', '#7d8f9c', '#8a6f55', '#6d8a6a'];
  for (let f = 0; f < 3; f++) {
    for (let c = 0; c < 4; c++) {
      const x = c * bay + bay / 2, y = f * storey + 34, w = 40, h = 96;
      const shut = rnd() < 0.18;
      g.fillStyle = '#fffdf6'; g.fillRect(x - w / 2 - 6, y - 7, w + 12, h + 12);
      const sky = g.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, '#5d6f7f'); sky.addColorStop(1, '#232c35');
      g.fillStyle = sky; g.fillRect(x - w / 2, y, w, h);
      g.fillStyle = '#efeae0'; g.fillRect(x - 1.5, y, 3, h); g.fillRect(x - w / 2, y + 40, w, 3);
      const sw = 19;
      const leaves = shut ? [x - w / 2, x + 1] : [x - w / 2 - sw - 5, x + w / 2 + 5];
      for (const lx of leaves) {
        g.fillStyle = shutters[c]; g.fillRect(lx, y, shut ? w / 2 - 1 : sw, h);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        for (let k = 4; k < h; k += 6) g.fillRect(lx + 2, y + k, (shut ? w / 2 : sw) - 5, 2);
      }
      if ((c + f) % 2 === 0) {
        g.fillStyle = 'rgba(40,32,24,0.3)'; g.fillRect(x - 46, y + h + 6, 92, 9);
        g.fillStyle = '#e6dfd2'; g.fillRect(x - 46, y + h, 92, 7);
        g.fillStyle = '#2c2f33'; g.fillRect(x - 46, y + 58, 92, 3);
        for (let k = -45; k < 46; k += 6) g.fillRect(x + k, y + 58, 1.6, h - 58);
      }
    }
    g.fillStyle = 'rgba(70,58,44,0.35)'; g.fillRect(0, f * storey + 3, S, 3);
    g.fillStyle = '#fffaf0'; g.fillRect(0, f * storey - 3, S, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeFacadeTexture(): THREE.Texture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d')!;

  let seed = 0x2f3d5b17;
  const rnd = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Concrete base.
  g.fillStyle = '#c8c6c1';
  g.fillRect(0, 0, S, S);
  // Broad soiling, so the wall is not one flat value. Two scales, because one
  // reads as a pattern.
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(120,118,112,${0.02 + rnd() * 0.05})`;
    const r = 12 + rnd() * 90;
    g.beginPath();
    g.ellipse(rnd() * S, rnd() * S, r, r * (0.4 + rnd() * 0.9), rnd() * 3.14, 0, 6.283);
    g.fill();
  }

  // Three storeys per tile. A floor is a band of glazing with a spandrel under
  // it — which is what almost every modern paddock building actually is.
  const FLOORS = 3;
  const floorH = S / FLOORS;
  for (let f = 0; f < FLOORS; f++) {
    const y = f * floorH;
    // Spandrel: the solid strip between one floor's glazing and the next.
    g.fillStyle = '#b4b1ab';
    g.fillRect(0, y + floorH * 0.62, S, floorH * 0.38);
    // The glazing band.
    const bandY = y + floorH * 0.14;
    const bandH = floorH * 0.44;
    const COLS = 8;
    const colW = S / COLS;
    for (let c = 0; c < COLS; c++) {
      // Glass, with a per-pane tint so a facade is not a grid of identical
      // rectangles — real glazing reflects a different amount of sky per pane.
      const lit = rnd();
      const v = 58 + lit * 46;
      g.fillStyle = `rgb(${Math.round(v * 0.86)},${Math.round(v * 0.95)},${Math.round(v * 1.08)})`;
      g.fillRect(c * colW + colW * 0.10, bandY, colW * 0.80, bandH);
      // The mullion's own highlight down the left edge of each pane.
      g.fillStyle = 'rgba(220,220,214,0.55)';
      g.fillRect(c * colW + colW * 0.06, bandY, colW * 0.045, bandH);
    }
    // The floor slab edge, a bright line that catches the sun.
    g.fillStyle = '#d8d5cf';
    g.fillRect(0, y + floorH * 0.60, S, Math.max(1, S / 380));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeFenceTexture(): THREE.Texture {
  // 1024. One texture for the whole circuit, so it costs 4MB and is the only
  // texture in the game allowed to be this size — see the link count below for
  // why it has to be.
  const S = 1024;
  /**
   * THE LINKS WERE SIXTY-SEVEN CENTIMETRES ACROSS.
   *
   * One tile covers four metres of barrier (`uA = track.dist / 4` where the
   * mesh is built) and this used to draw six diamonds into it. Six. So every
   * opening in the debris fence was two feet wide, and since the fence stands
   * between the camera and the run-off on the outside of every corner, that
   * enormous dark diamond lattice was laid across most of the frame in most of
   * the shots this game produces.
   *
   * The previous note here already spotted the shape of the problem — it moved
   * four to six and said "this is not a catch fence, it is a cargo net" — but
   * six is still a cargo net. A real FIA debris fence is roughly a fifty
   * millimetre mesh. The reference frame the whole game is measured against
   * (`reference/target/76.png`) shows exactly what that looks like from a car:
   * a fine grey haze you see straight through and stop noticing within a
   * second, not a lattice.
   *
   * Forty diamonds per four metres is a TEN centimetre link. Still twice life
   * size, and that is deliberate rather than a compromise on realism: at 1024
   * pixels a forty-link tile gives each opening 25 pixels and each wire about
   * three, which is the finest this can be drawn and still have a wire that
   * survives its own mip chain. Eighty links would be a sub-pixel wire in the
   * source texture, which is not a thinner fence, it is a broken one.
   *
   * Minified it converges to an even grey haze, which is what a real one does
   * on television.
   */
  const PITCH = S / 40;
  // A slightly heavier wire as a fraction of the opening, because the openings
  // are now small: real chain-link is a thicker wire relative to its aperture
  // than 13% at this gauge, and a hairline wire at ten centimetres reads as
  // nothing at all rather than as a fence.
  const GAUGE = PITCH * 0.17;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);

  // The diamond weave of real chain-link.
  g.strokeStyle = '#fff';
  g.lineWidth = GAUGE;
  g.beginPath();
  for (let i = -S; i < S * 2; i += PITCH) {
    g.moveTo(i, 0);
    g.lineTo(i + S, S);
    g.moveTo(i + S, 0);
    g.lineTo(i, S);
  }
  g.stroke();

  // What it hangs on: a post every four metres, and steel cables along it. A
  // net with neither reads as a sheet of glass.
  const cover = g.getImageData(0, 0, S, S).data;
  const src = new Uint8Array(S * S * 4);
  const cables = [0.006, 0.18, 0.4, 0.62, 0.84, 0.994];
  for (let y = 0; y < S; y++) {
    const cable = cables.some((v) => Math.abs((y + 0.5) / S - v) < 0.0055);
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const post = Math.abs(x + 0.5 - S / 2) / S;
      const steel = post < 0.013;
      // Colour goes everywhere, gaps included, so that a shrunken copy of the
      // picture never picks up a dark edge.
      // Rounded: light down the middle, dark at the edges.
      const c = steel ? 118 - (post / 0.013) * 52 : cable ? 104 : 124;
      src[i] = c * 0.95; src[i + 1] = c; src[i + 2] = c * 0.97;
      src[i + 3] = steel ? 255 : cable ? 225 : cover[i] * 0.6;
    }
  }
  const tex = new THREE.DataTexture(src, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  // An ordinary box filter: blended, the average IS the right answer.
  tex.generateMipmaps = true;
  // 16, not 8. A fence is seen at a glancing angle from almost every camera in
  // the game, and its footprint is stretched twenty to one along the barrier.
  // three clamps this to whatever the GPU actually offers.
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}
