import * as THREE from 'three';
import { patchLightingChunks } from './Cascades';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft, section, setFlatUV } from './Loft';
import {
  buildLivery, disposeLiveryCache, suitColour, panelDetailMap,
} from './Livery';
import { clamp01 } from '../core/MathUtils';
import { carBucket, carPieces, emptySeat, fromInside, type Bucket, type CarLevel } from './CarModel';
import {
  BODY_PART_IDS as DAMAGE_BODY_PART_IDS, type BodyPartId as DamageBodyPartId,
} from '../race/DamageModel';
import {
  wheelMaterial, wheelSwatchUV, disposeTyreCache, TYRE_BAND,
  buildSidewallBands, sidewallMaterial, tyreProfile, wheelPhase,
} from './TyreTexture';
import type { CompoundId } from '../data/tires';
import { buildCockpit, MIRROR_GLASS_Z, MIRROR_X, MIRROR_Y, type CockpitVisual } from './CockpitMesh';
import type { WheelDetail } from './SteeringWheel';
import { carbonWeaveMap, disposeDetailMaps } from './DetailMaps';

patchLightingChunks();

/**
 * A Formula 1 car: the sculpted shape from `CarModel`, put together so it can be
 * driven, steered, damaged, dirtied and looked at from inside.
 *
 * PERFORMANCE. Every car on the grid shares one copy of the geometry per level of
 * detail. Identity comes from the livery sheet bound to its material, so there is
 * one bodywork material per driver and no geometry per team. Everything static on
 * a car, driver included, is one mesh; what moves or comes off is its own.
 *
 * AXES. x is the car's left, y is up from the road, z is forward, and the origin
 * is on the ground midway between the axles. The buckets called L are at -x.
 *
 * MATERIALS. Painted bodywork is a dielectric under a clear lacquer: metalness 0,
 * and two specular lobes. The only real metals on the car are the wheel nut, the
 * rim's lip and the halo under its fairing.
 */

export interface CarVisual {
  root: THREE.Group;
  /**
   * What stays on the road while the body moves on its springs: the four wheels
   * and the shadow. A child of the root, turned back by the renderer by exactly
   * the lean the root was given.
   */
  planted: THREE.Group;
  /** The bodywork's paint, for the renderer to hand reflections to. */
  paint: THREE.MeshPhysicalMaterial;
  /**
   * Front wheels are a STEER group containing a SPIN group.
   *
   * They cannot be the same object. With Euler XYZ order, applying steer about Y
   * to an object that has already accumulated spin about X means the steering
   * axis is no longer vertical, so the wheels visibly tilt and wobble instead of
   * turning. Nesting keeps the two rotations independent.
   */
  frontLeftSteer: THREE.Object3D;
  frontRightSteer: THREE.Object3D;
  /**
   * The rear hubs, which do not steer but do collapse.
   *
   * They are here for the same reason the fronts are: a broken suspension
   * corner drops the wheel and throws it out of camber, and that has to be
   * applied to the group the wheel hangs from rather than to the spinning
   * wheel itself, or the camber rotates away as the wheel turns.
   */
  rearLeftSteer: THREE.Object3D;
  rearRightSteer: THREE.Object3D;
  frontLeftSpin: THREE.Object3D;
  frontRightSpin: THREE.Object3D;
  rearLeftSpin: THREE.Object3D;
  rearRightSpin: THREE.Object3D;
  /** The rear wing's DRS flap, on a pivot at its leading edge. */
  drsFlap: THREE.Object3D;
  /**
   * The two upper front-wing elements, on their X/Z-mode hinge.
   *
   * Driven from the same signal as `drsFlap`, and deliberately so: the point of
   * active aero is that the whole car goes low-drag at once, and a front wing
   * that flattened on a different trigger from the rear flap would read as a
   * bug rather than as a system.
   */
  frontFlaps: THREE.Object3D;
  brakeGlow: THREE.Mesh[];
  /**
   * This car's active-aero actuation, so the renderer can drive the flaps to
   * this team's own travel and rate rather than to one generic mechanism.
   */
  actuation: Actuation;
  /**
   * The three regulation rear lights: one central, two in the endplate bodies.
   *
   * NOT brake lights. An F1 car does not have brake lights and never has —
   * "brake light" appears nowhere in the 2025 or 2026 Technical or Sporting
   * Regulations. These are rain lights, and Sporting Art. B1.5.5(a) (2025:
   * Art. 26.11) requires them lit "at all times when using intermediate or
   * wet-weather tyres". See `setRainLight`.
   */
  rainLights: THREE.Mesh[];
  /**
   * Switches all three rear lights. `brightness` is 0..1.
   *
   * WHEN the lamp is on, and when it flashes, is decided by `RearLight.ts` —
   * not here and not by the caller. See that file for the articles.
   */
  setRainLight(on: boolean, brightness: number): void;
  /** The amber lights on the mirrors of a 2026 car. */
  setMirrorLights(on: boolean): void;
  /** The bodywork that can be knocked off, by name. */
  bodyParts: Record<BodyPartId, BodyPart>;
  /** Rolling radius, so the renderer knows the wheel's resting height. */
  tyreRadiusM: number;
  /** Knocks a piece of bodywork off, or puts it back after a repair. */
  setPartAttached(id: BodyPartId, attached: boolean): void;
  /**
   * The coarse steering wheel and gloves, and the roll-hoop camera pod.
   *
   * Hidden for the car the cockpit camera is inside, and nothing else is. The
   * wheel and gloves go because CockpitMesh draws a detailed pair in the same
   * place for that one view; the pod goes because the pod IS that camera, and
   * a 68mm housing 300mm in front of the lens is a dark dome across the middle
   * of the frame.
   *
   * The HELMET is deliberately not in here any more. The camera sits behind and
   * above the crown rather than inside the shell, so the helmet is part of the
   * shot — see EYE_Y in CockpitMesh.
   */
  onboardHidden: THREE.Object3D;
  /** Contact shadow under the car, scaled with speed for a little squash. */
  shadow: THREE.Mesh;
  /**
   * Cockpit furniture, or null if this car was not built for the inside view.
   * Only ever non-null for the car the cockpit camera can sit in.
   */
  cockpit: CockpitVisual | null;
  /**
   * Chooses a geometry tier for this car from its distance to the camera.
   *
   * Every level is the SHARED cached geometry, so a swap is one pointer per mesh.
   * An `intact` car, with every part on it and its wheels straight, is drawn in
   * one piece once it is far enough away.
   */
  updateDetail(distance: number, intact?: boolean): void;
  /** Whether its own parts cast its shadow, or `CarShadows` does it for the field. */
  setCasts(on: boolean): void;
  /** Drawn plainly for a moment, for its reflection in another car's paint. */
  setMirrored(on: boolean): void;
  /**
   * Shows or hides the cockpit interior.
   *
   * Hiding the pod and the coarse wheel is NOT done here, because the two are
   * not the same decision: the cockpit interior belongs to whichever car is
   * being watched from inside, whereas those have to disappear only for the car
   * the camera is actually inside. The renderer owns that, via `onboardHidden`.
   */
  setCockpitVisible(v: boolean): void;
  /** The camera is the driver's own eye, so their helmet and headrest are not drawn. */
  setSeenFromInside(on: boolean): void;
  /**
   * Swaps the tyres to a compound.
   *
   * Two things change, and both are material swaps: the wheel material, which
   * carries the compound stripe painted into the tyre texture, and the raised
   * sidewall band's material. Nothing is tinted at draw time and no geometry is
   * rebuilt. Materials are shared across the field by compound, so the whole
   * grid on softs costs one of each.
   *
   * Cheap and idempotent — it returns immediately if the compound has not
   * changed — so the renderer can simply call it every frame with
   * `car.compound` rather than needing the race engine to notify it when a pit
   * stop fits a new set. Nothing in the pit-stop path knows the render layer
   * exists, and it should stay that way.
   */
  setCompound(id: CompoundId): void;
  /**
   * How dirty this car is, 0..1. Grime on the lower bodywork.
   *
   * Written by the renderer every frame from `totalDistance` and off-track
   * excursions; a shared-material design would smear one car's gravel trip
   * across its teammate, which is why the shell material is cached per DRIVER
   * (the key carries the race number) and each visual owns its own uniform.
   */
  setDirt(d: number): void;
  /**
   * Renderer-owned scratch: dirt accumulated from off-track excursions.
   *
   * Lives on the visual because the visual is the one object with the same
   * lifetime as the thing being remembered — a session's worth of grime — and
   * the renderer's sync loop is the only writer.
   */
  dirtExcursion?: number;
  dispose(): void;
}

export interface CarOptions {
  /** Race number painted on the nose and engine cover. */
  number?: number;
  /** Driver's three-letter code. */
  code?: string;
  /** Renderer quality tier; drives segment counts and texture size. */
  quality?: 'low' | 'high';
  /**
   * Build the cockpit interior — wheel, dash, mirrors, hands — for this car.
   *
   * Worth doing only for the car the cockpit camera can be inside. Twenty
   * steering wheels and twenty pairs of gloves nobody will ever see is not a
   * good trade, and unlike the shell this geometry cannot be shared: the wheel
   * dash is a live canvas texture per car.
   */
  withCockpit?: boolean;
  /** How finely that interior is made. It is nearer the camera than anything else in the game. */
  cockpitDetail?: WheelDetail;
  /** Nobody in it: the driver is standing beside it. For a parked car, which is always near. */
  empty?: boolean;
  /** Compound to fit at build time. Changed later via `setCompound`. */
  compound?: CompoundId;
  /** Which rear-wing actuation this team runs. See `ACTUATION`. */
  actuation?: ActuationId;
  /**
   * The team's id, forwarded to the livery painter and used for nothing else
   * here.
   *
   * It is the key to `public/brand/<team-id>/` — the asset slots for the badge,
   * the sponsor decal and a replacement livery (issue #36). Absent, the car is
   * painted from the generated marks exactly as it was before slots existed,
   * which is what every probe and both audit harnesses get.
   */
  team?: string;
  /** What is written across the back of the rear wing: the team's own name. */
  wing?: string;
}

// --- Active aero, and how teams differ ------------------------------------
//
// "THE WINGS SHOULD HAVE THE FLAPS RIGHT, LIKE WHEN THEY GET THE EXTRA BOOST
//  AND BATTERY THE FLAPS OPEN UP, AND RESEARCH ON THAT CUZ FERRARI OPENS UP
//  DIFFERENTLY THAN MERCEDES DOES WHICH IS DIFFERENT THAN RED BULL ETC."
//
// This is right, but only for the season this game is set in, and it is worth
// recording why — because for the four seasons BEFORE it, it was false, and
// building visible per-team differences into a 2022-2025 car would have been
// inventing them.
//
// UNDER THE DRS RULES (2022-2025) TEAMS COULD NOT DIFFER, BY REGULATION.
// Technical Art. 3.10.10 required the actuator "inboard of Y=25" — a single
// central unit, so no endplate actuators and no twin actuators. 3.10.10(b)
// fixed the axis of rotation in the top-rear corner of the reference volume.
// 3.10.10(c) forbade "relative movement between the constituent parts", so
// designed spanwise twist was illegal. Every car opened to the same maximum
// 85mm slot (3.10.10(g)), measured with the same spherical gauge. And the
// actuator itself is an OPEN SOURCE COMPONENT — Appendix 5, row 2C, "Rear wing
// adjuster (DRS)... DRS actuator including linkages" — whose design and IP
// Art. 17.6 requires be "made available to all Competitors" on an FIA server.
// The teams were running the same mechanism to the same limit.
//
// (Endplate-region packaging WAS legal once: the 2016-2021 rules allowed the
// associated bodywork "either less than 25mm from the longitudinal centre line
// or more than 350mm" — 450mm from 2018. 2022 closed it to the centreline.)
//
// UNDER THE 2026 RULES THEY GENUINELY DIVERGE, and that is what this models.
// DRS is gone; the car has active aero at both ends, in two positions the
// regulations name "Corner Mode" and "Straight Mode":
//
//   C3.11.6  Rear Wing Adjuster System: "(b) Adjustment of RW Flap is about a
//            fixed axis of rotation, which must be aligned with the Y-Axis";
//            "(c) ... a 'Corner Mode' position ... a 'Straight Mode' position
//            that, when compared to the Corner Mode position, results in a
//            decrease in incidence"; "(d) maximum transition time ... does not
//            exceed 400ms"; "(e) be driven by a single actuator"; "(k)
//            Physical stops must be provided."
//   C3.10.10 Front Wing Adjuster System: the same two-mode architecture, but
//            with up to two movable elements (FW Primary Flap and FW Secondary
//            Flap, on the Primary and Secondary Axes) and, unlike the rear,
//            "(p) be driven by up to two actuators".
//
// What the regulations DO NOT constrain any more is where along the chord the
// axis sits or how far the flap travels — and that is exactly where the grid
// has separated. Reported from 2026 testing: cars whose flap ends up BELOW the
// endplate line, having rotated past vertical so the section inverts (the
// "flip-flop" wing — because the flap's upper surface has less area than its
// underside, inverting it opens a bigger gap than merely flattening it would);
// cars whose flap instead rises ABOVE the endplates for the same reason; and a
// real spread of pivot positions — trailing edge, central, and up at the
// mainplane leading edge — which trades deployment speed against retraction
// speed.
//
// So the four archetypes below are the four real solutions, mapped onto this
// game's fictional teams. Each is legal under C3.11.6: one actuator, one fixed
// Y-aligned axis, two positions, and a transition inside 400ms.
// WHAT IS DELIBERATELY NOT MODELLED, having tried it and measured the result.
//
// The most striking 2026 solutions reported from testing are the "flip-flop"
// wings, where the flap rotates PAST VERTICAL so the section turns over — one
// team's finishing below the endplate line, another's rising above it. Both were
// built here first, and `probe:activeaero` rejected both: at this car's flap
// chord an inverting flap puts its leading edge at y = 1.025, which is 80mm
// above the 0.945 ceiling the entire rear wing assembly is dimensioned backwards
// from, and above the airbox. The flap would stand proud of the roll hoop.
//
// The ceiling is real but its provenance is 2022-2025: rear wing profiles capped
// at Z=910. The 2026 rules govern bodywork by reference volumes instead, and a
// deployed flap leaving the closed-position volume is precisely what makes those
// wings possible — but I could not confirm which article grants the deployed
// allowance or how much of one, and the honest response to an unconfirmed
// allowance is not to spend it. So all four archetypes below stay inside the
// authored box, and differentiate by axis position and travel within it. The
// probe asserts the ceiling so this cannot regress silently.
export type ActuationId = 'trailing' | 'forward' | 'leading' | 'central';

export interface Actuation {
  /**
   * Where the axis sits along the flap chord: 0 at the leading edge, 1 at the
   * trailing edge. The regulations fix the axis for a given car; they no longer
   * say where it has to be.
   */
  pivotChordFrac: number;
  /**
   * Rotation from Corner Mode to Straight Mode, radians. Negative lays the flap
   * down and forward. Past about -1.5 the section passes vertical and inverts,
   * which is the "flip-flop" solution.
   */
  openRad: number;
  /**
   * Transition time, seconds. C3.11.6(d) caps this at 400ms for everyone; where
   * a team lands inside that is a design choice, and a leading-edge pivot
   * deploys fast and retracts slowly while a trailing-edge one is the reverse.
   */
  travelS: number;
  /** Front wing travel, radians. Front and rear are commanded together. */
  frontOpenRad: number;
}

// Slot gaps below are the measured output of `probe:activeaero`, not targets.
export const ACTUATION: Record<ActuationId, Actuation> = {
  // Axis at the flap's trailing edge, so the leading edge swings up and forward
  // and the flap ends lying almost flat. The largest opening on the grid — 150mm
  // against a 17mm closed slot — and the one that reads most clearly from
  // behind. Slowest of the four, because the leading edge travels furthest.
  trailing: { pivotChordFrac: 1.00, openRad: -0.66, travelS: 0.32, frontOpenRad: -0.20 },
  // Axis mid-forward. The flap tips more than it lies down, and the opening is
  // both smaller and further forward. 66mm.
  forward: { pivotChordFrac: 0.35, openRad: -0.76, travelS: 0.25, frontOpenRad: -0.22 },
  // Mid-chord: the balanced compromise, and the closest to the old DRS motion.
  // 90mm.
  central: { pivotChordFrac: 0.55, openRad: -0.70, travelS: 0.28, frontOpenRad: -0.18 },
  // Axis right up at the mainplane's leading edge. Quickest to deploy of the
  // four, and it buys the least: the flap pivots about its own nose, so the slot
  // barely widens. 27mm. This is the trade the real solution makes — deployment
  // speed against opening — and it is why it is not the obvious choice.
  leading: { pivotChordFrac: 0.12, openRad: -0.60, travelS: 0.22, frontOpenRad: -0.15 },
};

/**
 * Which team runs which. Eleven teams over four solutions, which is roughly how
 * a real grid distributes when a rule opens up: a couple of distinct extremes
 * and a cluster in the middle.
 *
 * THIS TABLE WAS KEYED ON TEAM IDS THAT NO LONGER EXIST, AND SO IT REACHED
 * NOBODY. Issue #19 is *"Ferrari opens up differently than Mercedes does which
 * is different than Red Bull etc."*, the four archetypes above were built for
 * it, `probe:activeaero` measured all four — and every car on the grid ran
 * `central`, because the keys here were `apex`, `scuderia-rosso`, `meridian`,
 * `albion`, `aurora`, `vantage`, `northstar`, `lumen`, `kestrel` and `brava`,
 * the fictional grid this project carried before the real roster landed in
 * `src/data/roster/`. `actuationForTeam('ferrari')` matched nothing and fell
 * through to the `?? 'central'` default, eleven times out of eleven.
 *
 * The probe could not catch it because it iterated `ACTUATION` — the four
 * archetypes — rather than asking what the GRID runs. That is PROJECT.md §3.2
 * exactly: a probe a broken feature passes. `probe:effects` §5 now asks
 * `actuationForTeam` for every id in the real roster and counts the distinct
 * answers.
 *
 * The fictional ids are kept below the real ones. A save made against the old
 * grid, or a My Team career whose custom id happens to match, still resolves
 * rather than silently reverting to the default — which is the failure this
 * table just spent its whole life demonstrating.
 */
const TEAM_ACTUATION: Record<string, ActuationId> = {
  // The 2026 grid, from `src/data/roster/f1-2026.ts`.
  'red-bull': 'trailing',
  'ferrari': 'forward',
  'mercedes': 'central',
  'mclaren': 'trailing',
  'aston-martin': 'leading',
  'alpine': 'central',
  'williams': 'forward',
  'racing-bulls': 'leading',
  'haas': 'central',
  'audi': 'trailing',
  'cadillac': 'forward',
  // The pre-roster fictional grid, kept so old saves resolve.
  'apex': 'trailing',
  'scuderia-rosso': 'forward',
  'meridian': 'central',
  'albion': 'trailing',
  'aurora': 'leading',
  'vantage': 'central',
  'northstar': 'forward',
  'lumen': 'leading',
  'kestrel': 'central',
  'brava': 'trailing',
};

/** The actuation a team runs, defaulting to the mid-grid solution. */
export function actuationForTeam(teamId: string): ActuationId {
  return TEAM_ACTUATION[teamId] ?? 'central';
}

/**
 * Every team id this table names, for `probe:effects`.
 *
 * Exported so the probe can assert against the table's own keys rather than
 * against a second copy of them — the copy is what would drift.
 */
export function actuationTeamIds(): string[] {
  return Object.keys(TEAM_ACTUATION);
}

// --- Principal dimensions, in metres, from the current technical regulations --
//
// These four numbers set the car's whole stance, and the previous set had the
// wheelbase 200mm short. A short wheelbase on a full-width car is exactly the
// proportion an early-2000s car had, and it is most of why this model read as
// the wrong generation next to the reference: the wheels sat too close together
// inside a body that was too wide, so the tyres looked small and the flanks
// looked fat. 3.6m between the axles on a 2.0m track is the current article.
//
// HALF_WIDTH is the regulation limit, not a part of any shape: nothing on the
// car may pass it, and the widest things that come near it are the front wing
// endplates and the rear tyres. See `checkWidth`.
const FRONT_AXLE_Z = 1.80;
const REAR_AXLE_Z = -1.80;

// ===========================================================================
// The halo
// ===========================================================================

/**
 * The halo's centreline, car-local, from where it leaves the coaming on one
 * side to where it meets it on the other.
 *
 * The numbers `film/src/car_shape.py` lofts it along, exported so `probe:framing`
 * can project the real hoop through the real camera rig instead of judging a
 * screenshot.
 */
export const HALO_PATH: readonly [number, number, number][] = [
  [-0.281, 0.785, 0.215], [-0.292, 0.812, 0.32], [-0.272, 0.862, 0.58],
  [-0.175, 0.888, 0.80], [-0.070, 0.893, 0.915], [0.000, 0.893, 0.937],
  [0.070, 0.893, 0.915], [0.175, 0.888, 0.80], [0.272, 0.862, 0.58],
  [0.292, 0.812, 0.32], [0.281, 0.785, 0.215],
];
/** Half the hoop's width, and its thickness as a fraction of that. */
export const HALO_R = 0.0268;
export const HALO_SQUASH = 0.027 / 0.040;
export function haloRadiusAt(_u: number): number { return 1; }
/** How far a face of the hoop has to look up to be painted: the crown. */
export const HALO_PAINT_MIN_NY = 0.55;

export const HALO_PILLAR: readonly [number, number, number][] = [[0, 0.885, 0.945], [0, 0.690, 1.100]];
/** Half its depth fore and aft, and its thickness across the driver's view as a fraction of that. */
export const HALO_PILLAR_R = 0.040;
export const HALO_PILLAR_SQUASH = 0.013 / 0.040;

/** What the player's quality setting asks for. */
export type CarTier = 'low' | 'high';

/**
 * Metres at which each level of detail gives way to the next.
 *
 * Set from the error each was thinned to (`tools/car/bake.mjs`): at these ranges
 * on a 1080-line frame it is under a pixel, so the swap is not a visible event.
 */
const LOD_M: Record<CarTier, readonly [CarLevel, number][]> = {
  high: [['l0', 11], ['l1', 38], ['l2', 95], ['l3', Infinity]],
  low: [['l1', 16], ['l2', 50], ['l3', Infinity]],
};
/** A car sitting on a boundary has to go this much past it to change back. */
const LOD_HYSTERESIS = 1.12;

/** The lens of a rear light that is off: still visibly a red lens. */
const RAIN_LIGHT_OFF_RGB: readonly [number, number, number] = [0.16, 0.020, 0.016];
const RAIN_LIGHT_OFF = new THREE.Color(...RAIN_LIGHT_OFF_RGB);

/**
 * The three rear lamps: lens size, and where each one sits in the car's frame.
 *
 * ONE TABLE, read by `buildCar` — which draws them — and by
 * `carPartsForProbe` — which hands them to `probe:carrig`. That matters more
 * than it looks. Until this existed the lenses were built inside `buildCar` and
 * nowhere else, which put them in the same blind spot issue #47 lost the
 * over-wheel cover in: **`probe:carrig` could not see them**, so three parts
 * bolted to nothing sat on the back of every car on the grid and the probe that
 * exists to catch exactly that reported 141 parts in 1 cluster. The two
 * endplate lenses were genuinely floating — 72mm quads on a plate 20mm thick,
 * 8mm behind its trailing edge — and that is the second half of issue #34,
 * *"the front tire cover thing seems to be floatng"*, on a different part.
 *
 * They are in the parts list now and the rig probe holds them to the same rule
 * as everything else: a part must INTERSECT the part it is bolted to.
 *
 * Regulation bands, both asserted by `probe:effects` §4:
 *   C14.3.2  central lamp centre between Z=295 and Z=305 above the reference
 *            plane — y 0.330 to 0.340 in this frame.
 *   C14.3.3  the outer pair "in its entirety between Z=700 and Z=870" — y
 *            0.735 to 0.905.
 */
export const REAR_LAMPS: readonly {
  name: string; w: number; h: number; d: number; x: number; y: number; z: number;
}[] = [
  // Central, on the end of the crash structure.
  { name: 'rain light lens C', w: 0.100, h: 0.088, d: 0.014, x: 0, y: 0.335, z: -2.350 },
  // A strip down the trailing edge of each endplate.
  { name: 'rain light lens L', w: 0.013, h: 0.130, d: 0.014, x: -0.504, y: 0.815, z: -2.464 },
  { name: 'rain light lens R', w: 0.013, h: 0.130, d: 0.014, x: 0.504, y: 0.815, z: -2.464 },
];

const TYRE_R = 0.36;
/**
 * The tyre's rolling radius, exported for `probe:carrig`.
 *
 * It is also the height of every wheel's centre in the car's own frame, which
 * is the whole reason the contact patch is at y = 0 and the whole reason the
 * probe can assert that it is.
 */
export const TYRE_RADIUS_M = TYRE_R;
/** Tread widths. Only the width differs front to rear. */
const FRONT_TYRE_W = 0.33;
const REAR_TYRE_W = 0.44;
/** Half the inner lip's diameter: where the tyre stops and the wheel starts. */
const RIM_R = 0.235;

/** The width of the car is the front wing's: 1.0m either side, and nothing passes it. */
const FRONT_HUB_X = 0.800;
const REAR_HUB_X = 0.780;

/**
 * One suspension member: the two joints it runs between and its fairing's
 * section. The shape is lofted along these same points by
 * `film/src/car_shape.py`; they are here so the probes can hold each end to
 * something on the car.
 */
export interface SuspensionMember {
  readonly name: string;
  readonly a: readonly [number, number, number];
  readonly b: readonly [number, number, number];
  /** Fore and aft, and vertically, metres. */
  readonly chord: number;
  readonly thick: number;
}

type P3 = readonly [number, number, number];
const mirrored = (side: 1 | -1, list: readonly [string, P3, P3, number, number][]): SuspensionMember[] =>
  list.map(([name, a, b, chord, thick]) => ({
    name, chord, thick, a: [a[0] * side, a[1], a[2]], b: [b[0] * side, b[1], b[2]],
  }));

/** Two wishbones, a pushrod and a trackrod: Article 10.3.2's six members and no more. */
export function frontMembers(side: 1 | -1): SuspensionMember[] {
  return mirrored(side, [
    ['upper-front', [0.150, 0.465, 2.12], [0.630, 0.505, 1.83], 0.068, 0.019],
    ['upper-rear', [0.200, 0.545, 1.50], [0.630, 0.505, 1.79], 0.068, 0.019],
    ['lower-front', [0.130, 0.285, 2.10], [0.630, 0.215, 1.83], 0.068, 0.019],
    ['lower-rear', [0.200, 0.295, 1.42], [0.630, 0.215, 1.79], 0.068, 0.019],
    ['pushrod', [0.175, 0.515, 1.74], [0.600, 0.245, 1.80], 0.052, 0.020],
    ['trackrod', [0.150, 0.400, 1.98], [0.630, 0.405, 1.945], 0.052, 0.016],
  ]);
}

export function rearMembers(side: 1 | -1): SuspensionMember[] {
  return mirrored(side, [
    ['upper-front', [0.150, 0.470, -1.42], [0.560, 0.505, -1.78], 0.068, 0.019],
    ['upper-rear', [0.060, 0.440, -2.02], [0.560, 0.505, -1.82], 0.068, 0.019],
    // Inboard ends at the skin it goes in through: the gearbox is open underneath.
    ['lower-front', [0.300, 0.240, -1.477], [0.560, 0.215, -1.78], 0.068, 0.019],
    ['lower-rear', [0.060, 0.300, -2.05], [0.560, 0.215, -1.82], 0.068, 0.019],
    ['pullrod', [0.130, 0.300, -1.60], [0.540, 0.470, -1.79], 0.048, 0.020],
    ['toelink', [0.060, 0.360, -1.98], [0.560, 0.370, -1.95], 0.048, 0.016],
  ]);
}

// ===========================================================================
// The moving wings
// ===========================================================================

/**
 * The rear flap, shut: its trailing edge, its chord and its incidence.
 *
 * Placed by `tools/car/prepare.py`, which moves the sculpted wing to where a
 * 2026 one has to be: 12mm of slot behind the main plane when shut, and nothing
 * above y = 0.945 (Z = 910) open or closed.
 */
export const DRS_FLAP_CHORD = 0.165;
export const DRS_CLOSED_RAD = (33 + 5) * Math.PI / 180;
const FLAP_LEADING = { y: 0.800, z: -2.2905 };
export const DRS_PIVOT_Y = FLAP_LEADING.y + DRS_FLAP_CHORD * Math.sin(DRS_CLOSED_RAD);
export const DRS_PIVOT_Z = FLAP_LEADING.z - DRS_FLAP_CHORD * Math.cos(DRS_CLOSED_RAD);
/** The highest point of the shut assembly: the flap's tips, which rise with the endplates. */
export const REAR_WING_TOP_Y = 0.945;
/** The main plane's trailing edge on the centreline: one side of the slot. */
export const MAINPLANE_TRAILING = { y: 0.790, z: -2.2965 };

/** The hinge of the two upper front elements. */
const FRONT_FLAP_PIVOT_Y = 0.165;
const FRONT_FLAP_PIVOT_Z = 2.690;

// ===========================================================================
// Levels of detail
// ===========================================================================

interface Tiers {
  /** Segments round a tyre, and profile rings across it. */
  wheel: number;
  tyreRings: number;
  /** Vertices round a lamp's lens. */
  detail: number;
}

const TIERS: Record<CarLevel, Tiers> = {
  l0: { wheel: 56, tyreRings: 6, detail: 20 },
  l1: { wheel: 36, tyreRings: 5, detail: 12 },
  l2: { wheel: 22, tyreRings: 3, detail: 8 },
  l3: { wheel: 14, tyreRings: 3, detail: 8 },
};

/**
 * Edge of the livery sheet, pixels.
 *
 * The sheet is 5.7m wide, so 1024 is 5.6mm to the pixel: a sponsor's name on a
 * sidepod is 19 pixels tall. The car being driven or shown off gets 2048.
 */
const SHEET_PX: Record<CarTier, number> = { high: 1024, low: 512 };
const WHEEL_PX: Record<CarTier, number> = { high: 1024, low: 256 };

/**
 * The bodywork a car can lose in an accident.
 *
 * Re-exported from the damage model, not declared again here: the simulation
 * files debris against a part by its INDEX in this list.
 */
export type BodyPartId = DamageBodyPartId;
export const BODY_PART_IDS = DAMAGE_BODY_PART_IDS;

/** A detachable piece of bodywork, and where it sits in the car's own frame. */
export interface BodyPart {
  readonly id: BodyPartId;
  readonly mesh: THREE.Mesh;
  /** Centre of the part in car-local space, for throwing debris from. */
  readonly origin: THREE.Vector3;
  /** Bounding size in car-local space, so the debris is scaled to the part. */
  readonly size: THREE.Vector3;
  /** False once the part has been knocked off. */
  attached: boolean;
}

/**
 * A lamp's lens: a rounded bar, lit from its middle.
 *
 * The falloff rides in vertex colour, which the material multiplies by, so all
 * three lamps can share one material and one switch.
 */
function lensGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = loft([
    section(-d / 2, w / 2, -h / 2, h / 2, 0.3),
    section(d / 2, w / 2, -h / 2, h / 2, 0.3),
  ], 14);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // The face you see points rearward, at z = -d/2.
    const face = clamp01((-pos.getZ(i) - d * 0.18) / (d * 0.32));
    const r = Math.hypot(pos.getX(i) / (w / 2), pos.getY(i) / (h / 2));
    const v = 0.22 + 0.78 * face * (1 - 0.55 * clamp01((r - 0.30) / 0.70));
    col.fill(v, i * 3, i * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/**
 * One wheel: a crowned tyre with a real sidewall, and a rim with a brake disc
 * and caliper visible behind it.
 *
 * This is the most-looked-at object on an open-wheel car. From almost every
 * camera angle the four tyres cover more of the frame than the bodywork does,
 * and until they carry a sidewall, a compound stripe and something behind the
 * spokes they are four black holes that no amount of work elsewhere makes up
 * for.
 *
 * The tyre carries a real parameterisation rather than a flat swatch UV: u runs
 * once around the circumference, v across the profile from the inboard bead to
 * the outboard one. That is what lets `TyreTexture` paint the compound band,
 * the repeating sidewall lettering and the tread striation, and it is why the
 * wheel is on its own material instead of sharing the livery atlas — the
 * compound changes at a pit stop, and the livery does not.
 *
 * The detailed face is on +X, and the left-hand wheels carry a half-turn about Y
 * on the mesh itself so that both sides of the car show their outboard face. The
 * rotation goes on the mesh rather than on the spin group, because the group's X
 * axis is the axis the renderer spins about.
 */
function buildWheel(rear: boolean, level: CarLevel): THREE.BufferGeometry {
  const t = TIERS[level];
  const width = rear ? REAR_TYRE_W : FRONT_TYRE_W;
  const radial = t.wheel;
  const parts: THREE.BufferGeometry[] = [];

  // --- Tyre ---------------------------------------------------------------
  // A surface of revolution: bead, sidewall, shoulder radius, crowned tread, and
  // back again. Each station carries the v it maps to, which is what puts the
  // compound stripe on the sidewall and not across the tread.
  //
  // The cross-section itself lives in TyreTexture, next to the paint that has to
  // land on it and next to the raised compound band that has to sit exactly on
  // top of it. Two copies of these numbers would drift the moment either was
  // tuned, and the failure mode is the band z-fighting through the carcass —
  // which reads as the tyre flickering, not as a mis-set constant.
  const profile = tyreProfile(width, TYRE_R, RIM_R, t.tyreRings);

  const rings = profile.length;
  // One extra column duplicating the seam, so u can reach 1.0 instead of
  // wrapping back to 0 across the last quad and smearing the whole texture
  // backwards along one strip.
  const cols = radial + 1;
  const positions = new Float32Array(rings * cols * 3);
  const uvs = new Float32Array(rings * cols * 2);
  // Phased so a vertex lands at the bottom of the wheel and the contact patch
  // is where TYRE_R says it is. See `wheelPhase`; the compound band shares it.
  const phase = wheelPhase(radial);
  for (let pi = 0; pi < rings; pi++) {
    const v = TYRE_BAND.v0 + profile[pi].v * (TYRE_BAND.v1 - TYRE_BAND.v0);
    for (let i = 0; i < cols; i++) {
      const a = (i / radial) * Math.PI * 2 + phase;
      const o = (pi * cols + i) * 3;
      // Wheel axis along X so a rotation about X spins it.
      positions[o] = profile[pi].x;
      positions[o + 1] = Math.sin(a) * profile[pi].r;
      positions[o + 2] = Math.cos(a) * profile[pi].r;
      const uo = (pi * cols + i) * 2;
      // u runs the OPPOSITE way round the tyre to the vertex order, for exactly
      // the reason `loft` does the same thing: it is what makes the (u, v) frame
      // right-handed against the outward normal. Running it with the vertex
      // order put every letter on both sidewalls of all four wheels back to
      // front — "OЯITOTOЯP" — which is legible enough in a screenshot to be
      // embarrassing and invisible enough in motion to survive a long time.
      uvs[uo] = 1 - i / radial;
      uvs[uo + 1] = v;
    }
  }
  const idx: number[] = [];
  for (let pi = 0; pi < rings - 1; pi++) {
    const a = pi * cols;
    const b = (pi + 1) * cols;
    for (let i = 0; i < radial; i++) {
      idx.push(a + i, b + i, b + i + 1);
      idx.push(a + i, b + i + 1, a + i + 1);
    }
  }
  const tyre = new THREE.BufferGeometry();
  tyre.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  tyre.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  tyre.setIndex(idx);
  tyre.computeVertexNormals();
  // The seam column duplicates a position, so its averaged normal only saw half
  // the surface and draws a visible crease down the tyre.
  {
    const n = tyre.attributes.normal as THREE.BufferAttribute;
    for (let pi = 0; pi < rings; pi++) {
      const a = pi * cols;
      const b = a + radial;
      const nx = n.getX(a) + n.getX(b);
      const ny = n.getY(a) + n.getY(b);
      const nz = n.getZ(a) + n.getZ(b);
      const len = Math.hypot(nx, ny, nz) || 1;
      n.setXYZ(a, nx / len, ny / len, nz / len);
      n.setXYZ(b, nx / len, ny / len, nz / len);
    }
    n.needsUpdate = true;
  }
  parts.push(tyre);

  // Barrel, so nothing shows through behind the cover.
  const barrel = new THREE.CylinderGeometry(RIM_R * 0.985, RIM_R * 0.985, width * 0.90, t.wheel, 1, true);
  barrel.rotateZ(Math.PI / 2);
  const [iu, iv] = wheelSwatchUV('inner');
  setFlatUV(barrel, iu, iv);
  const inside = barrel.index!;
  for (let i = 0; i < inside.count; i += 3) {
    const a = inside.getX(i);
    inside.setX(i, inside.getX(i + 1));
    inside.setX(i + 1, a);
  }
  const n = barrel.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  parts.push(barrel);

  // Cover, lip, accent ring and nut. Baked with the axle along x and the
  // outer face at +x, which is the way the car's x > 0 side wears it.
  parts.push(carBucket(level, rear ? 'wheelR' : 'wheelF'));
  return mergeParts(parts);
}

function mergeParts(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(list, false);
  if (!merged) throw new Error('CarMesh: parts do not share attributes');
  if (merged !== parts[0]) for (const g of parts) g.dispose();
  return merged;
}

/**
 * Edge of one tile of the shared surface-detail map, in metres.
 *
 * The map is sixteen carbon tows across, so a 75mm tile makes each tow a little
 * under five millimetres — which is the real thing, and small enough that at any
 * distance past a metre or two it stops being a pattern and becomes the slightly
 * broken specular that separates a moulded composite part from a smooth one.
 * At 100mm the crosshatch was still legible as a crosshatch in a close-up of a
 * painted flank, which is a diorama rather than a car.
 */
const DETAIL_TILE_M = 0.075;

/**
 * Gives a geometry a SECOND UV set, box-projected from object space.
 *
 * The car's first UV set is an atlas: every painted panel occupies a rectangle
 * of it and every flat-coloured part is pinned to a single texel of it. That is
 * exactly what a livery needs and exactly what surface detail cannot use — a
 * wishbone whose entire UV is one point has nowhere to put a weave, and the
 * atlas panels are stretched to fit their rectangles rather than to any
 * consistent physical scale.
 *
 * So detail gets its own parameterisation, derived from the position and the
 * normal: project each vertex onto whichever of the three axis planes its
 * normal faces most directly, and divide by a tile size in METRES. Two
 * consequences, both of them the point:
 *
 *  - the weave is the same physical size everywhere on the car, on a wishbone
 *    and on a floor alike;
 *  - it costs nothing per frame. This runs once, on the shared geometry, for
 *    the whole field.
 *
 * The seams where the dominant axis changes are invisible for a fine, roughly
 * isotropic pattern, which is what this map is and the only kind of map this
 * projection is suitable for.
 */
function addDetailUV(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  const nrm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!pos || !nrm) return;
  const uv = new Float32Array(pos.count * 2);
  const k = 1 / DETAIL_TILE_M;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u: number, v: number;
    if (ax >= ay && ax >= az) { u = z; v = y; }
    else if (ay >= az) { u = x; v = z; }
    else { u = x; v = y; }
    uv[i * 2] = u * k;
    uv[i * 2 + 1] = v * k;
  }
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv, 2));
}


type MeshKey =
  | 'shell' | 'onboardHidden' | 'bare'
  | 'frontWheel' | 'rearWheel' | 'frontBand' | 'rearBand' | 'disc'
  | 'frontUprightL' | 'frontUprightR' | 'rearUprightL' | 'rearUprightR'
  | 'flap' | 'frontFlap' | 'shadow';

interface CachedGeometry extends Record<MeshKey, THREE.BufferGeometry> {
  /** The four pieces of bodywork an accident can take off. */
  bodyParts: Record<BodyPartId, THREE.BufferGeometry>;
}

/** One entry per level of detail, and that is the whole field's geometry. */
const geometryCache = new Map<CarLevel, CachedGeometry>();

/** A baked bucket, moved to its own origin and given the weave's UVs. */
function bucket(level: CarLevel, name: Bucket, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = carBucket(level, name);
  if (x || y || z) g.translate(x, y, z);
  if (name === 'core') liftDiffuser(g);
  addDetailUV(g);
  return g;
}

/**
 * The diffuser's fences as modelled run down to the road, and from behind they
 * read as spikes hanging off the car. Behind the rear axle the floor sweeps up.
 */
function liftDiffuser(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const z = p.getZ(i);
    // Seven centimetres under the floor above them, which is still climbing at the tail.
    const under = 0.16 + Math.max(0, -2.05 - z) * 0.4;
    if (y >= under) continue;
    const back = Math.min(1, Math.max(0, (-1.6 - z) / 0.4));
    if (back > 0) p.setY(i, y + (under - y) * 0.9 * back);
  }
}

/** The other side of the car: mirrored about x, and turned the right way out again. */
function mirrorX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone();
  for (const name of ['position', 'normal']) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, a);
  }
  return g;
}

/** The same points with fewer triangles between them. */
function without(g: THREE.BufferGeometry, index: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.setIndex(index);
  return out;
}

const insideCache = new Map<CarLevel, THREE.BufferGeometry>();
function shellFromInside(level: CarLevel): THREE.BufferGeometry {
  let g = insideCache.get(level);
  if (!g) insideCache.set(level, g = without(geometryFor(level).shell, fromInside(level)));
  return g;
}

function geometryFor(level: CarLevel): CachedGeometry {
  const hit = geometryCache.get(level);
  if (hit) return hit;
  const t = TIERS[level];

  const shadow = new THREE.PlaneGeometry(1, 1);
  shadow.rotateX(-Math.PI / 2);

  const frontUprightR = bucket(level, 'uprightF');
  const rearUprightR = bucket(level, 'uprightR');
  const built: CachedGeometry = {
    shell: bucket(level, 'core'),
    onboardHidden: bucket(level, 'onboardHidden'),
    bare: bucket(level, 'bare'),
    bodyParts: {
      frontWing: bucket(level, 'frontWing'),
      rearWing: bucket(level, 'rearWing'),
      sidepodL: bucket(level, 'sidepodL'),
      sidepodR: bucket(level, 'sidepodR'),
    },
    frontWheel: buildWheel(false, level),
    rearWheel: buildWheel(true, level),
    frontUprightR,
    frontUprightL: mirrorX(frontUprightR),
    rearUprightR,
    rearUprightL: mirrorX(rearUprightR),
    // The same tessellation as the carcass they sit on, so the lift clears it.
    frontBand: buildSidewallBands(FRONT_TYRE_W, TYRE_R, RIM_R, t.wheel, t.tyreRings),
    rearBand: buildSidewallBands(REAR_TYRE_W, TYRE_R, RIM_R, t.wheel, t.tyreRings),
    // Heat in the gap between the brake drum and the rim, which is the only
    // place a covered wheel lets it out: a ring of orange from behind.
    disc: (() => {
      const d = new THREE.CylinderGeometry(0.227, 0.227, 0.070, t.wheel, 1, true);
      d.rotateZ(Math.PI / 2);
      return d;
    })(),
    // Authored about the car's origin; `buildCar` hangs them on their hinges.
    flap: bucket(level, 'flap'),
    frontFlap: bucket(level, 'frontFlap', 0, -FRONT_FLAP_PIVOT_Y, -FRONT_FLAP_PIVOT_Z),
    shadow,
  };
  geometryCache.set(level, built);
  return built;
}

/**
 * The car in one piece, standing straight: for when it is too far away to see
 * that it is made of twenty-four.
 */
interface WholeCar { body: THREE.BufferGeometry; wheels: THREE.BufferGeometry; bands: THREE.BufferGeometry }
const wholeCache = new Map<CarLevel, WholeCar>();

function wholeCar(level: CarLevel): WholeCar {
  const hit = wholeCache.get(level);
  if (hit) return hit;
  const g = geometryFor(level);
  const join = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const some = parts.filter((q) => q.getAttribute('position').count > 0);
    const out = mergeGeometries(some, false);
    if (!out) throw new Error(`the car's parts do not join at ${level}`);
    for (const q of parts) if (!shared.has(q)) q.dispose();
    return out;
  };
  const shared = new Set<THREE.BufferGeometry>([g.shell, g.onboardHidden, g.flap, ...Object.values(g.bodyParts)]);
  const at = (key: MeshKey, side: 1 | -1, z: number, rear: boolean, turn: boolean): THREE.BufferGeometry => {
    const c = g[key].clone();
    if (turn && side < 0) c.rotateY(Math.PI);
    const h = hubAt(side, z, rear);
    return c.translate(h.x, h.y, h.z);
  };
  const built: WholeCar = {
    body: join([
      g.shell, g.onboardHidden, g.flap, ...Object.values(g.bodyParts),
      g.frontFlap.clone().translate(0, FRONT_FLAP_PIVOT_Y, FRONT_FLAP_PIVOT_Z),
      ...HUBS.map(([side, z, rear]) => at(rear ? (side < 0 ? 'rearUprightL' : 'rearUprightR')
        : (side < 0 ? 'frontUprightL' : 'frontUprightR'), side, z, rear, false)),
    ]),
    wheels: join(HUBS.map(([side, z, rear]) => at(rear ? 'rearWheel' : 'frontWheel', side, z, rear, true))),
    bands: join(HUBS.map(([side, z, rear]) => at(rear ? 'rearBand' : 'frontBand', side, z, rear, false))),
  };
  wholeCache.set(level, built);
  return built;
}

/** Everything about the car that stops the light, as one shape. The caller owns it. */
export function carSilhouette(level: CarLevel): THREE.BufferGeometry {
  const { body, wheels } = wholeCar(level);
  // Plain numbers, one index each: the body is packed small and the wheels are not.
  const bare = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const from = g.getAttribute('position');
    const at = new Float32Array(from.count * 3);
    for (let i = 0; i < from.count; i++) {
      at[i * 3] = from.getX(i);
      at[i * 3 + 1] = from.getY(i);
      at[i * 3 + 2] = from.getZ(i);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(at, 3));
    out.setIndex(g.index ? Array.from(g.index.array) : Array.from(at.subarray(0, from.count), (_, i) => i));
    return out;
  };
  const out = mergeGeometries([bare(body), bare(wheels)], false);
  if (!out) throw new Error('no silhouette');
  return out;
}

/** One named piece of the car, before it is a bucket. */
export interface CarPart {
  /** What the part is, in the words a complaint about it would use. */
  name: string;
  bucket: string;
  geometry: THREE.BufferGeometry;
  /** Where the mesh carrying this part sits, or null for the car's own origin. */
  offset: THREE.Vector3 | null;
}

const HUBS: readonly [side: 1 | -1, z: number, rear: boolean][] = [
  [-1, FRONT_AXLE_Z, false], [1, FRONT_AXLE_Z, false], [-1, REAR_AXLE_Z, true], [1, REAR_AXLE_Z, true],
];
const hubAt = (side: 1 | -1, z: number, rear: boolean): THREE.Vector3 =>
  new THREE.Vector3(side * (rear ? REAR_HUB_X : FRONT_HUB_X), TYRE_R, z);

/** Every part of the car, named, in the car's own frame. For probes: builds a throwaway copy. */
export function carPartsForProbe(quality: CarTier): CarPart[] {
  const level: CarLevel = quality === 'high' ? 'l0' : 'l1';
  const out: CarPart[] = [];
  for (const [from, to] of [
    ['core', 'shell'], ['frontWing', 'frontWing'], ['frontFlap', 'frontFlap'], ['rearWing', 'rearWing'],
    ['flap', 'flap'], ['sidepodL', 'sidepodL'], ['sidepodR', 'sidepodR'], ['onboardHidden', 'onboardHidden'],
  ] as const) {
    for (const p of carPieces(level, from)) out.push({ name: p.name, bucket: to, geometry: p.geometry, offset: null });
  }
  for (const lamp of REAR_LAMPS) {
    const lens = lensGeometry(lamp.w, lamp.h, lamp.d);
    lens.translate(lamp.x, lamp.y, lamp.z);
    out.push({ name: lamp.name, bucket: 'lamp', geometry: lens, offset: null });
  }
  for (const [side, z, rear] of HUBS) {
    const wheel = buildWheel(rear, level);
    if (side < 0) wheel.rotateY(Math.PI);
    out.push({
      name: `${rear ? 'rear' : 'front'} wheel ${side < 0 ? 'L' : 'R'}`,
      bucket: 'wheel', geometry: wheel, offset: hubAt(side, z, rear),
    });
    const upright = carBucket(level, rear ? 'uprightR' : 'uprightF');
    out.push({
      name: `${rear ? 'rear' : 'front'} upright ${side < 0 ? 'L' : 'R'}`,
      bucket: 'upright', geometry: side < 0 ? mirrorX(upright) : upright, offset: hubAt(side, z, rear),
    });
  }
  return out;
}

/** One front corner at a steering angle, which is the only thing on the car that sweeps. For probes. */
export function frontCornerForProbe(quality: CarTier, side: 1 | -1, steerRad: number): CarPart[] {
  const level: CarLevel = quality === 'high' ? 'l0' : 'l1';
  const offset = hubAt(side, FRONT_AXLE_Z, false);
  const wheel = buildWheel(false, level);
  if (side < 0) wheel.rotateY(Math.PI);
  const upright = side < 0 ? mirrorX(carBucket(level, 'uprightF')) : carBucket(level, 'uprightF');
  const tag = side < 0 ? 'L' : 'R';
  // The renderer's own sign: `frontLeftSteer.rotation.y = -steer`.
  for (const g of [wheel, upright]) g.rotateY(-steerRad);
  return [
    { name: `front wheel ${tag}`, bucket: 'wheel', geometry: wheel, offset },
    { name: `front upright ${tag}`, bucket: 'upright', geometry: upright, offset },
  ];
}

/** Just clear of the road it is on. */
export const CONTACT_SHADOW_Y = 0.026;
let shadowTexture: THREE.CanvasTexture | null = null;

/**
 * The soft blob under the car.
 *
 * The shadow map handles the sharp, sun-cast shadow. What it cannot do at any
 * affordable resolution is the CONTACT shadow — the near-black band in the few
 * centimetres between the floor and the road, where almost no ambient light
 * reaches. That band is what tells the eye the car is resting on the ground
 * rather than hovering a hand's width above it, and it is the single cue whose
 * absence makes a rendered vehicle look pasted onto a photograph.
 *
 * Painted as a squared-off radial falloff rather than a plain ellipse: a car's
 * floor is a rectangle, so its contact shadow is a rectangle with soft edges,
 * and a pure ellipse leaves the corners of the floor visibly unsupported.
 */
function contactShadowTexture(): THREE.CanvasTexture {
  if (shadowTexture) return shadowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1)) * 2 - 1;
      // A superellipse distance: |u|^4 + |v|^4 gives a rounded rectangle,
      // which is the shape of the shadow a floor actually casts.
      const d = Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4);
      // Opaque and tight in the middle, feathering to nothing at the boundary.
      const k = Math.max(0, 1 - Math.pow(Math.min(1, d), 0.55));
      const c = Math.round(Math.max(0, Math.min(1, k)) * 255);
      const o = (y * size + x) * 4;
      img.data[o] = c;
      img.data[o + 1] = c;
      img.data[o + 2] = c;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  // An alpha mask is a coverage value, not a colour: no sRGB decode.
  tex.colorSpace = THREE.NoColorSpace;
  // Clamped: a repeating shadow would tile a grid of dark patches across the
  // circuit anywhere the UVs stray outside the quad.
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  shadowTexture = tex;
  return tex;
}

const sharedMaterials: Record<string, THREE.Material> = {};

function material(key: string, make: () => THREE.Material): THREE.Material {
  const existing = sharedMaterials[key];
  if (existing) return existing;
  const m = make();
  sharedMaterials[key] = m;
  return m;
}

/**
 * One material per livery, shared by every part of that car.
 *
 * Roughness and metalness come from a map rather than from constants, which is
 * what gives the car a satin engine cover against wet-looking flanks, matte
 * rubber, and a rim that actually looks like machined metal — all in one draw
 * call. The multipliers are left at 1 so the map is in sole charge.
 */
/**
 * METALLIC FLAKE, under the lacquer.
 *
 * Aluminium flakes a millimetre across, each lying at its own slight angle, so
 * the paint sparkles as the car turns while the clear coat over it stays a
 * smooth mirror. Flakes smaller than a pixel would flicker, so the cell doubles
 * in size with distance and fades as it does.
 */
const FLAKE_PARS = /* glsl */`
  varying vec3 vShellP;
  float flakeOn = 0.0;
  vec3 flakeTilt = vec3(0.0);
  vec3 flakeHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
`;
const FLAKE_NORMAL = /* glsl */`
  {
    float px = max(length(dFdx(vShellP)), length(dFdy(vShellP)));
    float oct = max(log2(px * 1.3 / 0.0008), 0.0);
    float base = floor(oct);
    vec3 a = flakeHash(floor(vShellP / (0.0008 * exp2(base))) + 200.0) - 0.5;
    vec3 b = flakeHash(floor(vShellP / (0.0008 * exp2(base + 1.0))) + 200.0) - 0.5;
    flakeTilt = mix(a, b, smoothstep(0.35, 0.65, fract(oct)));
    // Bare carbon has none; it is the dark part of the sheet.
    float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    flakeOn = smoothstep(0.012, 0.05, lum) * (1.0 - smoothstep(0.5, 3.6, oct)) * (1.0 - uDirt * 0.6);
    normal = normalize(normal + flakeTilt * 0.16 * flakeOn);
  }
`;
const FLAKE_GLINT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  if (flakeOn > 0.0) {
    vec3 fn = normalize(nonPerturbedNormal + flakeTilt * 0.5);
    vec3 fh = normalize(directionalLights[0].direction + normalize(vViewPosition));
    float glint = pow(clamp(dot(fn, fh), 0.0, 1.0), 240.0);
    reflectedLight.directSpecular += directionalLights[0].color * sunShadow * glint * flakeOn
      * mix(vec3(1.0), diffuseColor.rgb, 0.6) * 0.32;
  }
  #endif
`;

function shellMaterial(
  colour: number, accent: number, number: number, code: string, size: number,
  detail: boolean, team: string, wing: string,
): THREE.Material {
  const key = `shell:${colour}:${accent}:${number}:${code}:${size}:${detail ? 'd' : ''}:${team}:${wing}`;
  return material(key, () => {
    const livery = buildLivery({ colour, accent, number, code, team, wing }, size);
    /**
     * PAINT, NOT PLASTIC — and the difference is one layer.
     *
     * =======================================================================
     * WHAT WAS WRONG
     * =======================================================================
     *
     * This was a `MeshStandardMaterial`. Standard shading is a SINGLE lobe: one
     * roughness, one specular response, tinted by the base colour where the
     * surface is metallic. There is no such physical object as a Formula 1 car
     * painted that way.
     *
     * Automotive paint is two layers and always has been. A pigmented basecoat
     * — which is where the red, the blue, the flake and the livery live — and
     * over it a CLEAR LACQUER, perhaps 50 microns of it, polished. Those two
     * layers reflect independently:
     *
     *   - The lacquer gives a sharp, bright, ACHROMATIC highlight. It is clear,
     *     so what it reflects is the sky's own colour, not the car's. This is
     *     the long white smear you see running down the flank of every real car
     *     in every photograph ever taken of one.
     *   - The basecoat underneath gives the broad, coloured, softer response
     *     that carries the actual hue.
     *
     * A single-lobe material has to be one or the other. Set it glossy and the
     * whole car goes mirror-like and the livery disappears into the reflection;
     * set it matte — which is what was happening here, because the livery's
     * roughness map is generous — and you get exactly what was reported: a car
     * that looks like coloured clay. No amount of environment map, tone
     * mapping or texture resolution fixes it, because the missing thing is not
     * detail, it is a second specular lobe.
     *
     * =======================================================================
     * WHY THE NUMBERS ARE WHAT THEY ARE
     * =======================================================================
     *
     * `clearcoat: 1` — the lacquer covers the whole shell. It is not a partial
     * effect; every painted panel has it.
     *
     * `clearcoatRoughness: 0.035` — a polished race car is very smooth but not
     * a mirror. Zero gives a perfectly sharp reflection that looks like chrome
     * and aliases badly on a curved panel at distance; a few hundredths keeps
     * the highlight compact while giving it an edge the mip chain can filter.
     *
     * NO `clearcoatNormalMap`, deliberately. The carbon weave below is applied
     * to the base normal, which is right — the weave reads through the paint in
     * raking light, and that note is already written a few lines down. But
     * lacquer LEVELS: it is a liquid that flowed before it cured, so its own
     * surface is smoother than what is underneath it. Giving the clearcoat the
     * weave normal too would put a woven pattern in the sharp highlight, which
     * is what a bare dry-carbon panel looks like, not a painted one.
     *
     * Cost is one extra lobe in the fragment shader on the car shell only.
     */
    const mat = new THREE.MeshPhysicalMaterial({
      map: livery.map,
      roughnessMap: livery.surface,
      metalnessMap: livery.surface,
      roughness: 1,
      metalness: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      // 0.92, not 1.15.
      //
      // This is a multiplier on everything the car takes from the environment
      // probe, and the probe is not a neutral studio: it carries a sun disc at
      // 220x the radiance of its sky specifically so that a gloss panel gets a
      // compact hot highlight (see EnvProbe). Multiplying that by 1.15 on top of
      // a scene exposure of 1.35 put the specular peak on a curved flank a long
      // way past the point ACES can roll off, so it clipped — flat white, no
      // gradient in it, no livery visible through it. Slightly UNDER unity is
      // the honest number anyway: a car is not in an open field, it is
      // surrounded by other cars, barriers and grandstands that occlude a good
      // part of the dome it is being handed.
      //
      // This is a CAR-LOCAL knob, deliberately. The scene's exposure and the
      // bloom threshold belong to the renderer and are somebody else's to tune;
      // what this file is entitled to say is how much of the sky its own paint
      // is allowed to reflect.
      envMapIntensity: 0.92,
    });
    // The carbon weave, through the box-projected second uv set.
    //
    // It is applied to the WHOLE car, painted panels included, and that is not
    // a shortcut. Formula 1 bodywork is paint over laid-up cloth, and in raking
    // light the weave reads straight through the lacquer — it is one of the
    // things that makes a photograph of a real car look like a photograph
    // rather than like a render. What it is really buying is that the specular
    // highlight stops being a clean geometric sweep across a mathematically
    // perfect surface, which is the single strongest tell of a procedural
    // model, and starts breaking up the way a real one does.
    //
    // The amplitude is small on purpose. Cranked up it becomes a pattern, and a
    // visible weave across a whole car is a diorama, not a race car.
    const weave = detail ? carbonWeaveMap() : null;
    if (weave) {
      mat.normalMap = weave;
      // uv1, not uv. See `addDetailUV`.
      mat.normalMap.channel = 1;
      // Read through lacquer, not printed on it: any stronger and it moires.
      mat.normalScale = new THREE.Vector2(0.09, 0.09);
    }

    /**
     * THE SHUTLINES, IN THE LACQUER.
     *
     * See `buildPanelDetail` in `Livery.ts` for what is drawn and why it is
     * placed in metres. What matters here is which slot it goes in.
     *
     * `normalMap` is taken by the carbon weave above, on the box-projected
     * second UV set — the weave has to be world-ish scaled, so it cannot live
     * on the livery atlas. The panel lines are the opposite: they are at fixed
     * places on specific panels, so they MUST be on the atlas, channel 0.
     *
     * `clearcoatNormalMap` is therefore both the only free slot and the
     * physically correct one. A panel gap is not a texture of the paint, it is
     * a hole in the bodywork, and what it does optically is interrupt the clear
     * coat: in any photograph of a real car the shutline is the dark line that
     * cuts straight through the long highlight down the flank. Putting it in
     * the clearcoat lobe reproduces that exactly — the line is invisible where
     * there is no highlight to break, and sharp where there is, which is what a
     * real one does and what an albedo stripe never would.
     *
     * Skipped on the low tier along with the weave, for the same reason: one
     * more sampler and one more fetch per fragment on the devices least able to
     * pay for it.
     */
    if (detail) {
      mat.clearcoatNormalMap = panelDetailMap(size);
      mat.clearcoatNormalMap.channel = 0;
      // Stronger than the weave's 0.24, and it should be: a weave is a
      // micro-texture that only has to break the highlight up, whereas a
      // shutline is a real gap that has to read as one.
      mat.clearcoatNormalScale = new THREE.Vector2(0.85, 0.85);
    }

    /**
     * GRIME. A race car gets dirtier for the whole of a race — rubber spray,
     * brake dust, oil haze, and whatever the gravel threw at it — and it
     * gathers on the LOWER bodywork: floor edge, lower sidepod, the wing
     * endplates, everything in the wheels' spray line. `uDirt` is written per
     * frame by the renderer (see `setDirt`); the mask is model-space height,
     * which the vertex shader already has for free.
     *
     * Dust is not paint: it dulls as well as darkens, so roughness comes up
     * with it and the grime tint is a dusty warm grey rather than black.
     */
    const dirtUniform = { value: 0 };
    (mat.userData as { dirt?: { value: number } }).dirt = dirtUniform;
    /**
     * 1 while the paint reflects nothing but a photographed sky.
     *
     * Those pictures have haze below the horizon, half as bright as the sky itself.
     * A car over it was lit from underneath like a lamp, and with nothing round it
     * to reflect its colour drowned in white. A road gives back about a sixth, and
     * what stands beside it hides the bottom of the sky.
     */
    const skyUniform = { value: 0 };
    mat.userData.bareSky = skyUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBareSky = skyUniform;
      // The uniform OBJECT the renderer writes must be the one the program
      // reads, so the shared record is aliased in rather than recreated.
      shader.uniforms.uDirt = dirtUniform as { value: number };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vShellY;\nvarying vec3 vShellP;')
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvShellY = transformed.y;\nvShellP = transformed;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>',
          '#include <common>\nvarying float vShellY;\nuniform float uDirt;\nuniform float uBareSky;\n' + FLAKE_PARS)
        .replace('#include <color_fragment>', /* glsl */`
          #include <color_fragment>
          // Heavy below the floor line, gone by the cockpit rim. The noise-free
          // vertical ramp is right here: spray settles by height, and the panel
          // detail and weave already break the surface up.
          float grime = uDirt * smoothstep(0.62, 0.10, vShellY);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.50, 0.46) + vec3(0.045, 0.042, 0.036), grime * 0.85);
        `)
        .replace('#include <roughnessmap_fragment>', /* glsl */`
          #include <roughnessmap_fragment>
          roughnessFactor = min(1.0, roughnessFactor + uDirt * smoothstep(0.62, 0.10, vShellY) * 0.35);
        `)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (detail ? FLAKE_NORMAL : ''))
        // Bare carbon carries a thin satin coat, not show lacquer: with the full
        // one the sun turns the black floor white.
        .replace('#include <lights_physical_fragment>', /* glsl */`
          #include <lights_physical_fragment>
          material.clearcoat *= mix(0.12, 1.0, smoothstep(0.010, 0.045, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))));
        `)
        .replace('#include <lights_fragment_maps>', /* glsl */`
          #include <lights_fragment_maps>
          #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          {
            vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            float soft = material.roughness * 0.5;
            radiance *= mix(1.0, mix(0.18, 0.8, smoothstep(-0.05 - soft, 0.5 + soft, seen.y)), uBareSky);
            #ifdef USE_CLEARCOAT
              seen = inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix);
              clearcoatRadiance *= mix(1.0, mix(0.18, 0.8, smoothstep(-0.05, 0.5, seen.y)), uBareSky);
            #endif
            float up = inverseTransformDirection(geometryNormal, viewMatrix).y * 0.5 + 0.5;
            iblIrradiance *= mix(1.0, mix(0.35, 0.92, up), uBareSky);
          }
          #endif
        `)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (detail ? FLAKE_GLINT : ''));
    };
    mat.customProgramCacheKey = () => (detail ? 'shell-flake' : 'shell-grime');
    return mat;
  });
}

// ===========================================================================
// Assembly
// ===========================================================================

export function buildCar(
  bodyColour: number,
  accentColour: number,
  opts: CarOptions = {},
): CarVisual {
  const quality = opts.quality ?? 'high';
  const lod = LOD_M[quality];
  let step = 0;
  const geo = geometryFor(lod[0][0]);
  const sheet = opts.withCockpit && quality === 'high' ? 2048 : SHEET_PX[quality];
  const root = new THREE.Group();

  // The low tier skips the detail normal map entirely: it is an extra sampler
  // and an extra texture fetch per fragment, on the devices that can least
  // afford either, for a surface break-up nobody sees on a phone screen.
  const shellMat = shellMaterial(
    bodyColour, accentColour, opts.number ?? 0, opts.code ?? '', sheet,
    quality === 'high', opts.team ?? '', opts.wing ?? '',
  );
  const shadowMat = material('shadow', () => new THREE.MeshBasicMaterial({
    color: 0x000000,
    // Black at full strength in the middle, feathering to nothing at the edge.
    //
    // Carried on the ALPHA rather than as a multiply blend. Multiplying is the
    // physically apt operation, but this frame buffer is linear half-float and
    // is still carrying values well above 1.0 from the floodlights; multiplying
    // into it lands the result in territory the bloom threshold reads as an
    // emitter, and the shadow comes out as a bright quadrilateral on the road.
    // Alpha towards black is well behaved at any exposure.
    alphaMap: contactShadowTexture(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  }));

  const shell = new THREE.Mesh(geo.shell, shellMat);
  shell.castShadow = true;
  root.add(shell);

  // The bodywork that can come off. Same material and same group as the shell,
  // so an intact car looks exactly as it did when this was one merged mesh.
  const bodyParts = {} as Record<BodyPartId, BodyPart>;
  for (const id of BODY_PART_IDS) {
    const g = geo.bodyParts[id];
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox!;
    const mesh = new THREE.Mesh(g, shellMat);
    mesh.castShadow = true;
    root.add(mesh);
    bodyParts[id] = {
      id,
      mesh,
      origin: box.getCenter(new THREE.Vector3()),
      size: box.getSize(new THREE.Vector3()),
      attached: true,
    };
  }

  const onboardHidden = new THREE.Mesh(geo.onboardHidden, shellMat);
  onboardHidden.castShadow = true;
  root.add(onboardHidden);

  // Meshes whose geometry the distance LOD swaps, and which one each wears.
  const swappable: { mesh: THREE.Mesh; key: MeshKey }[] = [];
  if (opts.empty) {
    shell.geometry = without(geo.shell, emptySeat(lod[0][0], 'core'));
    onboardHidden.geometry = without(geo.onboardHidden, emptySeat(lod[0][0], 'onboardHidden'));
  } else swappable.push({ mesh: shell, key: 'shell' }, { mesh: onboardHidden, key: 'onboardHidden' });

  let insideOut = false;

  // What a lost sidepod uncovers. Drawn only once one has gone.
  const bare = new THREE.Mesh(geo.bare, shellMat);
  bare.visible = false;
  root.add(bare);
  swappable.push({ mesh: bare, key: 'bare' });

  // Everything only the driver can see. Parented to the car root, so it inherits
  // the chassis' position, heading, roll and pitch for free.
  // The suit colour is the shell's own `suit` swatch — the body colour darkened
  // by 0.4, see `swatchColour` in Livery — because the cockpit's articulated
  // arms stand in for the shell's static pair and the camera swaps between them.
  const cockpit = opts.withCockpit
    ? buildCockpit(accentColour, suitColour(bodyColour), opts.cockpitDetail ?? quality)
    : null;
  if (cockpit) root.add(cockpit.root);

  // Contact shadow: a cheap dark ellipse that grounds the car even with real
  // shadows disabled on low-power devices.
  const shadow = new THREE.Mesh(geo.shadow, shadowMat);
  // Slightly wider than the floor and a little longer, because the penumbra
  // spreads past the object casting it.
  shadow.scale.set(2.5, 1, 5.6);
  // Above the road surface, not below it. Y_ROAD is 0.02 in TrackMesh, so the
  // old 0.012 put the whole thing inside the tarmac and left it to z-fighting
  // to decide whether any of it was visible.
  shadow.position.y = CONTACT_SHADOW_Y;
  shadow.renderOrder = -1;
  const planted = new THREE.Group();
  root.add(planted);
  planted.add(shadow);

  // The rear flap, on this team's axis. See `ACTUATION` for why the axis is a
  // per-team quantity in 2026 and was not one under the DRS rules.
  const act = ACTUATION[opts.actuation ?? 'central'];
  const flapPivot = new THREE.Group();
  // THE AXIS MOVES; THE CLOSED FLAP DOES NOT.
  //
  // This is the part that is easy to get wrong and would have been a real bug.
  // Moving the hinge forward along the chord must change how the flap OPENS,
  // not where it sits when shut — every car's wing is in the same place in
  // Corner Mode, and `REAR_WING_Y`/`DRS_PIVOT_Y` are derived from the Z=910
  // height limit, so a flap that drifted with the hinge would leave the
  // regulation box on some cars and not others.
  //
  // So the pivot group is placed at the AXIS's world position, computed by
  // walking back from the flap's trailing edge — which stays pinned at
  // (DRS_PIVOT_Y, DRS_PIVOT_Z) — along the chord. With the flap built at
  // incidence `DRS_CLOSED_RAD`, the unit vector from trailing edge to leading
  // edge is (0, -sin, cos), and the axis sits (1-f) chords along it.
  const backFromTrailing = DRS_FLAP_CHORD * (1 - act.pivotChordFrac);
  flapPivot.position.set(
    0,
    DRS_PIVOT_Y - backFromTrailing * Math.sin(DRS_CLOSED_RAD),
    DRS_PIVOT_Z + backFromTrailing * Math.cos(DRS_CLOSED_RAD),
  );
  const flap = new THREE.Mesh(geo.flap, shellMat);
  // The flap is modelled where it sits when shut, so it hangs from the axis by minus the axis.
  flap.position.copy(flapPivot.position).negate();
  flap.castShadow = true;
  flapPivot.add(flap);
  root.add(flapPivot);
  swappable.push({ mesh: flap, key: 'flap' });

  // The two upper front-wing elements, on their X/Z-mode hinge. Same
  // arrangement as the DRS flap: one pivot group, one mesh, and it disappears
  // with the front wing rather than being left hanging in the air.
  const frontFlapPivot = new THREE.Group();
  frontFlapPivot.position.set(0, FRONT_FLAP_PIVOT_Y, FRONT_FLAP_PIVOT_Z);
  const frontFlap = new THREE.Mesh(geo.frontFlap, shellMat);
  frontFlap.castShadow = true;
  frontFlapPivot.add(frontFlap);
  root.add(frontFlapPivot);
  swappable.push({ mesh: frontFlap, key: 'frontFlap' });

  const brakeGlow: THREE.Mesh[] = [];
  const wheels: THREE.Mesh[] = [];
  const bands: THREE.Mesh[] = [];
  /** Compound currently fitted; see `setCompound`. */
  let fittedCompound: CompoundId = opts.compound ?? 'medium';
  let wheelMat = wheelMaterial(fittedCompound, WHEEL_PX[quality]);

  /**
   * Builds a wheel as steer group -> spin group -> meshes.
   * The nesting is required; see the note on CarVisual.
   */
  const makeWheel = (x: number, z: number, rear: boolean): { steer: THREE.Group; spin: THREE.Group } => {
    const steer = new THREE.Group();
    steer.position.set(x, TYRE_R, z);

    const spin = new THREE.Group();
    steer.add(spin);

    const wheel = new THREE.Mesh(rear ? geo.rearWheel : geo.frontWheel, wheelMat);
    wheel.castShadow = true;
    // Turn the left-hand wheels around so their covered face points outboard.
    if (x < 0) wheel.rotation.y = Math.PI;
    spin.add(wheel);

    // The brake drum and the winglet over the tyre ride on the STEER group: they
    // turn with the wheel and do not spin with it.
    const corner: MeshKey = rear ? (x < 0 ? 'rearUprightL' : 'rearUprightR') : (x < 0 ? 'frontUprightL' : 'frontUprightR');
    const upright = new THREE.Mesh(geo[corner], shellMat);
    upright.castShadow = true;
    steer.add(upright);
    swappable.push({ mesh: upright, key: corner });
    wheels.push(wheel);
    swappable.push({ mesh: wheel, key: rear ? 'rearWheel' : 'frontWheel' });

    // Compound band. It MUST go on the spin group, not the steer group.
    //
    // The band is a surface of revolution, so spinning it changes nothing you
    // can see and hanging it off the steer group looks like a free saving. It is
    // not. Both the band and the tyre are prisms sampled at the same angles,
    // which is what makes a six-millimetre offset enough to keep one clear of
    // the other — but only while they stay in phase. Leave the band stationary
    // and the spinning carcass's vertices sweep past its flat facets and poke
    // through, and the solid ring becomes a ring of dashes that flickers as the
    // wheel turns.
    const band = new THREE.Mesh(rear ? geo.rearBand : geo.frontBand, sidewallMaterial(fittedCompound));
    spin.add(band);
    bands.push(band);
    // Swapped with the carcass, and for the same reason: the two have to be
    // built from the same section or the lift no longer clears it.
    swappable.push({ mesh: band, key: rear ? 'rearBand' : 'frontBand' });

    // Brake disc glows under load. Unlit so it reads at night.
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x1a1210,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const disc = new THREE.Mesh(geo.disc, discMat);
    const inboard = -((rear ? REAR_TYRE_W : FRONT_TYRE_W) * 0.5 - 0.020);
    disc.position.x = x > 0 ? inboard : -inboard;
    swappable.push({ mesh: disc, key: 'disc' });
    // On the steer group, not the spin group: a brake disc does rotate with the
    // wheel, but the glow is what matters and a static disc avoids strobing.
    steer.add(disc);
    brakeGlow.push(disc);

    planted.add(steer);
    return { steer, spin };
  };

  const fl = makeWheel(-FRONT_HUB_X, FRONT_AXLE_Z, false);
  const fr = makeWheel(FRONT_HUB_X, FRONT_AXLE_Z, false);
  const rl = makeWheel(-REAR_HUB_X, REAR_AXLE_Z, true);
  const rr = makeWheel(REAR_HUB_X, REAR_AXLE_Z, true);

  // The same car in three draws, for when it is far away and all there.
  const farBody = new THREE.Mesh(geo.shell, shellMat);
  const farWheels = new THREE.Mesh(geo.frontWheel, wheelMat);
  const farBands = new THREE.Mesh(geo.frontBand, sidewallMaterial(fittedCompound));
  farBody.visible = farWheels.visible = farBands.visible = false;
  const parts: THREE.Object3D[] = [
    shell, onboardHidden, flapPivot, frontFlapPivot, fl.steer, fr.steer, rl.steer, rr.steer,
    ...BODY_PART_IDS.map((id) => bodyParts[id].mesh),
  ];
  root.add(farBody);
  planted.add(farWheels, farBands);
  wheels.push(farWheels);
  bands.push(farBands);
  const casters: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.castShadow) casters.push(o); });
  let casts = true;
  /** The level it is being drawn at in one piece, or null when it is in parts. */
  let joined: CarLevel | null = null;
  let before: CarLevel | null = null;
  let canJoin = false;
  const join = (level: CarLevel | null): void => {
    if (level === joined) return;
    if (level) {
      const w = wholeCar(level);
      farBody.geometry = w.body;
      farWheels.geometry = w.wheels;
      farBands.geometry = w.bands;
    }
    if (!level !== !joined) {
      farBody.visible = farWheels.visible = farBands.visible = !!level;
      for (const o of parts) o.visible = !level;
      if (!level) {
        // It may have lost something since.
        for (const id of BODY_PART_IDS) bodyParts[id].mesh.visible = bodyParts[id].attached;
        flapPivot.visible = bodyParts.rearWing.attached;
        frontFlapPivot.visible = bodyParts.frontWing.attached;
      }
    }
    joined = level;
  };

  // --- Rear lights ---------------------------------------------------------
  //
  // THREE of them, because the regulations say three. F1 Technical Regulations
  // 2026 Art. C14.3.1: "All cars must have three rear lights which... b. Are
  // clearly visible from the rear. c. Can be switched on by the driver when
  // seated normally in the car."
  //
  //   C14.3.2  the first light: rear face at least 750mm behind XDIF=0, its
  //            centre on Y=0, and between Z=295 and Z=305. That is the one on
  //            the crash structure, already modelled in the shell above.
  //   C14.3.3  "Two further lights must be fitted, one on each side of the
  //            car", within the rear wing endplate body, lying "in its entirety
  //            between Z=700 and Z=870". (The 2025 band was Z=500..870; 2026
  //            narrows it, and this car is a 2026 car.)
  //
  // These are NOT part of the merged livery shell, and they cannot be: the
  // shell shares one material across the whole field, and a light has to be
  // switchable per car. They are separate meshes with their own unlit material,
  // exactly as the brake discs are, so `setRainLight` can drive them.
  //
  // Unlit, because a rain light in the spray is the brightest thing in the
  // frame and a lit material would have it dim in its own shadow.
  const rainLights: THREE.Mesh[] = [];
  // ONE material for all three lamps — they are one circuit on a real car and
  // `setRainLight` switches it once rather than three times. It is opaque now:
  // the lens is a solid, and a transparent solid with `depthWrite: false` sorts
  // its own back faces in front of its front faces from half the angles it is
  // seen from. An unlit lens is a piece of red plastic, which is opaque.
  //
  // `vertexColors` is what carries the falloff — see `lensGeometry`.
  const rainLightMat = new THREE.MeshBasicMaterial({
    color: RAIN_LIGHT_OFF,
    vertexColors: true,
  });
  // One geometry per distinct lens SIZE, so the two endplate lamps share, and
  // both are disposed with the car. See `dispose`.
  const lensCache = new Map<string, THREE.BufferGeometry>();
  for (const lamp of REAR_LAMPS) {
    const key = `${lamp.w}:${lamp.h}:${lamp.d}`;
    let geo = lensCache.get(key);
    if (!geo) { geo = lensGeometry(lamp.w, lamp.h, lamp.d); lensCache.set(key, geo); }
    const m = new THREE.Mesh(geo, rainLightMat);
    m.position.set(lamp.x, lamp.y, lamp.z);
    root.add(m);
    rainLights.push(m);
  }

  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.0, 0.05) });
  const amberGeo = new THREE.BoxGeometry(0.018, 0.05, 0.012);
  const mirrorLights = new THREE.Group();
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(amberGeo, amberMat);
    m.position.set(side * (MIRROR_X + 0.075), MIRROR_Y, MIRROR_GLASS_Z);
    mirrorLights.add(m);
  }
  mirrorLights.visible = false;
  root.add(mirrorLights);

  return {
    paint: shellMat as THREE.MeshPhysicalMaterial,
    updateDetail(distance: number, intact = false): void {
      let want = step;
      while (want < lod.length - 1 && distance > lod[want][1] * LOD_HYSTERESIS) want++;
      while (want > 0 && distance < lod[want - 1][1] / LOD_HYSTERESIS) want--;
      const level = lod[want][0];
      canJoin = intact;
      join(intact && (level === 'l2' || level === 'l3') ? level : null);
      if (joined) onboardHidden.visible = false;
      if (want === step) return;
      step = want;
      const set = geometryFor(level);
      for (const s of swappable) s.mesh.geometry = set[s.key];
      if (insideOut) shell.geometry = shellFromInside(level);
      for (const id of BODY_PART_IDS) bodyParts[id].mesh.geometry = set.bodyParts[id];
      // The heat ring and the lamps' housings are under a pixel by now.
      const near = level !== 'l3';
      for (const d of brakeGlow) d.visible = near;
    },
    setSeenFromInside(on: boolean): void {
      if (on === insideOut || opts.empty) return;
      insideOut = on;
      const level = lod[step][0];
      shell.geometry = on ? shellFromInside(level) : geometryFor(level).shell;
    },
    setMirrored(on: boolean): void {
      if (on) {
        before = joined;
        if (canJoin) join('l3');
      } else {
        join(before);
      }
    },
    setCasts(on: boolean): void {
      if (on === casts) return;
      casts = on;
      for (const o of casters) o.castShadow = on;
    },
    root,
    planted,
    frontLeftSteer: fl.steer,
    frontRightSteer: fr.steer,
    rearLeftSteer: rl.steer,
    rearRightSteer: rr.steer,
    frontLeftSpin: fl.spin,
    frontRightSpin: fr.spin,
    rearLeftSpin: rl.spin,
    rearRightSpin: rr.spin,
    drsFlap: flapPivot,
    frontFlaps: frontFlapPivot,
    brakeGlow,
    actuation: act,
    rainLights,
    setMirrorLights(on: boolean): void { mirrorLights.visible = on; },
    setRainLight(on: boolean, brightness: number): void {
      // One material, three lenses — they are one circuit on a real car too.
      //
      // WHEN it is on and WHEN it flashes are not decided here: that rule, and
      // the articles behind it, live in `RearLight.ts` so `probe:effects` can
      // drive the real thing. This end just paints what it is handed.
      //
      // The second argument used to be a free-running 2Hz sine phase and this
      // line used to be `on ? 0.55 + 0.45 * phase : 0` — i.e. the lamp pulsed
      // for as long as it was lit and had no other state. It is a brightness
      // now, 0..1, and it is 1 when the lamp is merely on.
      const level = on ? clamp01(brightness) : 0;
      // 2.2, not 3.4. The first pass drove red to 3.7, which is far enough past
      // the tone mapper's shoulder that the lens clipped to white and the lights
      // photographed as pale pink bars — a blown highlight rather than a red
      // lamp. 2.4 peak still clears the 1.55 bloom threshold comfortably, so it
      // glows and throws a halo, while staying on the red side of the clip. The
      // green and blue terms are deliberately tiny: any real amount of either
      // desaturates it towards the same white.
      rainLightMat.color.setRGB(
        RAIN_LIGHT_OFF_RGB[0] + level * 2.2,
        RAIN_LIGHT_OFF_RGB[1] + level * 0.07,
        RAIN_LIGHT_OFF_RGB[2] + level * 0.05,
      );
    },
    onboardHidden,
    shadow,
    cockpit,
    bodyParts,
    tyreRadiusM: TYRE_R,
    setPartAttached(id: BodyPartId, attached: boolean): void {
      const part = bodyParts[id];
      if (part.attached === attached) return;
      part.attached = attached;
      part.mesh.visible = attached;
      // The DRS flap hangs off the rear wing, so it leaves with it. Without this
      // a car that has lost its rear wing still carries a flap in mid-air. The
      // movable front elements are in exactly the same position relative to the
      // front wing, and were exactly the same bug waiting to happen.
      bare.visible = !bodyParts.sidepodL.attached || !bodyParts.sidepodR.attached;
      if (id === 'rearWing') flapPivot.visible = attached;
      if (id === 'frontWing') frontFlapPivot.visible = attached;
    },
    setCockpitVisible(v: boolean): void {
      cockpit?.setVisible(v);
    },
    setDirt(d: number): void {
      const u = (shellMat.userData as { dirt?: { value: number } }).dirt;
      if (u) u.value = d < 0 ? 0 : d > 1 ? 1 : d;
    },
    setCompound(id: CompoundId): void {
      if (id === fittedCompound) return;
      fittedCompound = id;
      wheelMat = wheelMaterial(id, WHEEL_PX[quality]);
      for (const w of wheels) w.material = wheelMat;
      const bandMat = sidewallMaterial(id);
      for (const b of bands) b.material = bandMat;
    },
    dispose(): void {
      cockpit?.dispose();
      for (const d of brakeGlow) (d.material as THREE.Material).dispose();
      // The rear lights own both their lens geometry and their material — one
      // of each per car, shared across that car's three lenses. `regress:exit`
      // counts live geometries across a session teardown and caught this the
      // moment it was added, which is exactly what it is for.
      rainLightMat.dispose();
      amberMat.dispose();
      amberGeo.dispose();
      for (const g of lensCache.values()) g.dispose();
      // The band materials are shared across the whole field and owned by
      // TyreTexture's cache, so they are emphatically NOT disposed here.
    },
  };
}

/** A wheel off the car: the same one, so that nothing changes as it comes off or goes on. Shared; do not dispose. */
export function looseWheel(rear: boolean, quality: CarTier): { wheel: THREE.BufferGeometry; band: THREE.BufferGeometry; px: number } {
  const g = geometryFor(quality === 'high' ? 'l0' : 'l2');
  return { wheel: rear ? g.rearWheel : g.frontWheel, band: rear ? g.rearBand : g.frontBand, px: WHEEL_PX[quality] };
}

/** Where the wheels are on the car, metres: out from the middle, and along. */
export const WHEEL_AT = {
  frontX: FRONT_HUB_X, rearX: REAR_HUB_X, frontZ: FRONT_AXLE_Z, rearZ: REAR_AXLE_Z,
  frontW: FRONT_TYRE_W, rearW: REAR_TYRE_W,
} as const;

export function disposeCarGeometryCache(): void {
  for (const w of wholeCache.values()) for (const g of Object.values(w) as THREE.BufferGeometry[]) g.dispose();
  wholeCache.clear();
  for (const set of geometryCache.values()) {
    const { bodyParts, ...meshes } = set;
    for (const g of [...Object.values(meshes), ...Object.values(bodyParts)]) g.dispose();
  }
  geometryCache.clear();
  for (const g of insideCache.values()) g.dispose();
  insideCache.clear();
  for (const key of Object.keys(sharedMaterials)) {
    sharedMaterials[key].dispose();
    delete sharedMaterials[key];
  }
  disposeLiveryCache();
  disposeTyreCache();
  disposeDetailMaps();
  shadowTexture?.dispose();
  shadowTexture = null;
}
