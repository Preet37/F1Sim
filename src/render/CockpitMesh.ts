import * as THREE from 'three';
import { buildCarbonTexture } from './Livery';
import { creased, loft, section, setPanelUV, tube } from './Loft';
import { gloveNomexMap } from './DetailMaps';
import type { ErsMode } from '../physics/VehiclePhysics';
import { BATTERY_MODES, LIMITER_SHARE, type WheelAlert, type WheelData } from '../race/WheelData';

/**
 * Everything a driver actually sees from inside the car.
 *
 * A cockpit camera that is only a viewpoint is not a cockpit view. What makes an
 * onboard shot read as an onboard shot is the stuff that never moves relative to
 * your head: the halo arcing overhead, the wheel turning in your hands, the
 * mirrors twitching at the edge of vision, and the chassis framing the bottom of
 * the frame. Without them the "cockpit" is indistinguishable from a very low
 * bumper cam.
 *
 * All of this geometry is CAR-LOCAL — it is parented to the car root, so it
 * inherits the chassis' position, heading, roll and pitch for free — and it is
 * only ever attached to the player's car, and only made visible while the
 * cockpit camera is selected. Twenty cars' worth of steering wheels and gloves
 * would be a lot of triangles nobody can see.
 *
 * Coordinates: +x right, +y up, +z toward the nose. The origin is the contact
 * patch plane at the centre of the car.
 *
 * The coarse wheel, gloves and shoulders every other camera sees are part of the
 * sculpted car (`CarModel`); this is the reverse view, of one car, from one seat.
 */

/**
 * Where the cockpit camera sits, car-local. The camera is put exactly here.
 *
 * On the roll hoop, where a real onboard is: behind and above the helmet, whose
 * crown (y 0.904, z 0.33) fills the bottom of the frame, and high
 * enough that the airbox's lip (y 0.98, z 0) stays under the sightline to it.
 * `npm run probe:framing` projects the halo, helmet, wheel and mirrors through
 * the real rig on every circuit and says where each lands.
 */
export const EYE_X = 0;
export const EYE_Y = 1.19;
export const EYE_Z = -0.62;

/**
 * Downward tilt of the cockpit camera, radians.
 *
 * 3.04 degrees, and it is a measurement: `probe:framing` reports the horizon at
 * 41 per cent of frame height with it, which is where the reference onboards
 * carry it. It used to be 7.8, which put the horizon at 30 — see EYE_Y for what
 * that does to the picture and why the eye had to move with it.
 */
export const EYE_PITCH = 0.049;

/**
 * The DRIVER'S OWN EYE, car-local. A different camera from `EYE_*` above.
 *
 * Behind the visor, where the eye is. Nothing has to be hidden for it: the helmet
 * is a closed shell, so from inside every face of it is a back face and is culled
 * (and `tools/car/prepare.py` leaves the visor's inner skin out for the same
 * reason). The halo's crown is five degrees overhead, the wheel's top bar ten
 * below, and the road is between them.
 */
export const DRIVER_EYE_X = 0;
export const DRIVER_EYE_Y = 0.830;
export const DRIVER_EYE_Z = 0.210;

/**
 * Downward tilt of the driver's-eye camera, radians. 1.83 degrees.
 *
 * Nearly level, and that is the difference between a driver and a camera
 * operator: a driver's head is held level and their eyes do the looking down,
 * so the horizon sits just above the middle of what they see. `probe:framing`
 * puts it at 47 per cent of frame height with this value. The roll-hoop camera
 * above needs nearly twice as much (see EYE_PITCH) because it is looking over
 * the driver's head from behind and has to get the nose of the car into shot.
 */
export const DRIVER_EYE_PITCH = 0.0346;

/**
 * Centre of the steering wheel, car-local, and its rake.
 *
 * Three and a half centimetres above the sculpted car's own wheel, so the display clears the
 * coaming from the driver's eye. The two are never drawn together.
 */
export const WHEEL_X = 0;
export const WHEEL_Y = 0.635;
export const WHEEL_Z = 0.860;
/** Rake of the wheel: its face looks up the column at the driver's eye. */
export const WHEEL_TILT = 0.26;

/** Where the hands grip the rim, in wheel-local x. */
export const GRIP_X = 0.122;

const WHEEL_HALF_W = 0.138;
const WHEEL_HALF_H = 0.100;

/** Mirror housings, as sculpted, and the plane their glass sits in. */
export const MIRROR_X = 0.575;
export const MIRROR_Y = 0.735;
export const MIRROR_Z = 0.905;
export const MIRROR_GLASS_Z = 0.845;

/**
 * The point on the road each mirror is aimed at, car-local.
 *
 * A mirror is not aimed at your eye — a pane facing the driver square on is a
 * retroreflector and shows him himself, which is exactly what the first version
 * of the live feed did: the reflected sightline came straight back down the
 * line it arrived on and the mirror rendered the roll hoop.
 *
 * What sets a mirror's angle is the pair of directions it has to join. The
 * normal BISECTS the line to the eye and the line to whatever the mirror is
 * supposed to show, and that is the whole of mirror aiming. Twenty-five metres
 * back and three metres out is the piece of road a car appears from when it is
 * setting up a move, which is the question the mirrors exist to answer.
 */
/**
 * The driver's arm skeleton, car-local, for the side on +x.
 *
 * The wrist is the point the glove's cuff sits on, so the forearm ends inside
 * the hand rather than beside it.
 */
export const ARM_SHOULDER = [0.150, 0.600, 0.270] as const;
export const ARM_ELBOW = [0.165, 0.530, 0.480] as const;
export const ARM_WRIST = [GRIP_X, WHEEL_Y - 0.012, WHEEL_Z - 0.062] as const;
/** Upper-arm radii, shoulder end then elbow end. */
export const UPPER_ARM_R = [0.056, 0.046] as const;
/** Forearm radii, elbow end then wrist end. */
export const FOREARM_R = [0.049, 0.034] as const;

export const MIRROR_TARGET_X = 3.0;
export const MIRROR_TARGET_Y = 0.85;
export const MIRROR_TARGET_Z = -25;

/**
 * The eye a mirror is AIMED for, car-local.
 *
 * A pane has one angle and this game now looks into it from three places, and
 * the three do not agree. Solving the bisector against the roll-hoop eye — which
 * is what this did, because that was the only eye there was — leaves the pane
 * looking 24 degrees OUTBOARD from the driver's own eye 0.58m further forward
 * and 0.21m lower, which spends half the glass on the barrier. Solving it
 * against the driver instead swings it 13 degrees INBOARD from the roll-hoop
 * camera, where it looks at the car's own gearbox. Neither is a mirror that
 * works in all three views.
 *
 * So it is aimed at the point midway between them, which is the honest answer
 * to a pane that genuinely has to serve both: the roll-hoop cameras come out
 * within about a degree of straight back and the driver's eye within 18 degrees
 * of the piece of road the mirror is for, against 24. `probe:framing` reports
 * that angle per mode, per side, on every circuit, so this cannot drift.
 *
 * NOT weighted further toward the driver, and the arithmetic is why: at 70 per
 * cent driver the driver's error falls to 11 degrees and the roll-hoop camera's
 * rises to 15, which is worse in total and worse for the mode most people play.
 */
const AIM_EYE_X = (EYE_X + DRIVER_EYE_X) * 0.5;
const AIM_EYE_Y = (EYE_Y + DRIVER_EYE_Y) * 0.5;
const AIM_EYE_Z = (EYE_Z + DRIVER_EYE_Z) * 0.5;

/**
 * Where one pane sits and which way it faces, car-local.
 *
 * Pulled out of `buildCockpit` so that `probe:framing` can project the pane's
 * actual corners rather than a point at its centre — the same discipline
 * `HALO_PATH` is exported under, and for the same reason. A mirror's problem
 * has never been where its centre is; it is how big it reads and whether the
 * halo is across it, and neither of those is a question about a point. Anything
 * that measures the panes and anything that builds them now runs the same six
 * lines, so the measurement and the geometry cannot drift apart.
 *
 * @param side +1 for the pane on the car's local +x, which is its LEFT.
 */
export function mirrorPaneBasis(side: 1 | -1): {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  normal: THREE.Vector3;
} {
  const position = new THREE.Vector3(side * MIRROR_X, MIRROR_Y, MIRROR_GLASS_Z + 0.002);
  const toEye = new THREE.Vector3(
    AIM_EYE_X - side * MIRROR_X,
    AIM_EYE_Y - MIRROR_Y,
    AIM_EYE_Z - MIRROR_GLASS_Z,
  ).normalize();
  const toRoad = new THREE.Vector3(
    side * MIRROR_TARGET_X - side * MIRROR_X,
    MIRROR_TARGET_Y - MIRROR_Y,
    MIRROR_TARGET_Z - MIRROR_GLASS_Z,
  ).normalize();
  const normal = toEye.add(toRoad).normalize();
  // The glass lies flat in the housing, square to the car. The angle a mirror is
  // set to is in `normal`, which is what the picture in it is worked out from.
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  return { position, quaternion, normal };
}

/** A point on the glass's outline, -0.5..0.5 each way, `i` of `n` round it. */
function mirrorOutline(i: number, n: number): [number, number] {
  const a = (i / n) * Math.PI * 2;
  const round = (t: number): number => Math.sign(t) * Math.abs(t) ** 0.5 * 0.5;
  return [round(Math.cos(a)), round(Math.sin(a))];
}

/**
 * The frame round the glass. The housing's back curves away from its rim, so
 * without a frame standing up to the glass its outer edge hangs in the air.
 */
function mirrorFrameGeometry(): THREE.BufferGeometry {
  const n = 40;
  const pos: number[] = [];
  const index: number[] = [];
  // How far beyond the glass, and how far proud of it (+z is out of the pane).
  for (const [grow, z] of [[0, -0.001], [0.0012, 0.004], [0.0045, 0.004], [0.0060, 0.001], [0.0060, -0.034]]) {
    for (let i = 0; i < n; i++) {
      const [x, y] = mirrorOutline(i, n);
      pos.push(x * (PANE_W + grow * 2), y * (PANE_H + grow * 2), z);
    }
  }
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(r * n + i, (r + 1) * n + i, (r + 1) * n + j, r * n + i, (r + 1) * n + j, r * n + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The glass: a rounded pane that follows the housing's own opening. */
function mirrorGlassGeometry(): THREE.BufferGeometry {
  const n = 40;
  const pos = [0, 0, 0];
  const uv = [0.5, 0.5];
  const nor = [0, 0, 1];
  const index: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = mirrorOutline(i, n);
    pos.push(x * PANE_W, y * PANE_H, 0);
    uv.push(x + 0.5, y + 0.5);
    nor.push(0, 0, 1);
    index.push(0, i + 1, ((i + 1) % n) + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** The four corners of one pane, car-local, anticlockwise from bottom left. */
export function mirrorPaneCorners(side: 1 | -1): THREE.Vector3[] {
  const { position, quaternion } = mirrorPaneBasis(side);
  const out: THREE.Vector3[] = [];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    out.push(
      new THREE.Vector3(u * PANE_W * 0.5, v * PANE_H * 0.5, 0)
        .applyQuaternion(quaternion).add(position),
    );
  }
  return out;
}

export interface CockpitState {
  /** Road-wheel angle in radians. The rim turns by RACK_RATIO times this. */
  steerRad: number;
  gearLabel: string;
  speedKph: number;
  rpmFraction: number;
  drsOpen: boolean;
  ersPercent: number;
  /** The rest of the wheel's screen. Left out where there is no race to read it from. */
  data?: WheelData;
}

/**
 * Steering rack ratio.
 *
 * A real F1 rack is roughly 3:1 — a little under a full turn lock to lock for
 * about ±20 degrees of road wheel. Turning the rim by the road-wheel angle, as
 * a naive implementation does, makes the driver look like they are steering with
 * their fingertips.
 */
export const RACK_RATIO = 5.5;

export interface CockpitVisual {
  root: THREE.Group;
  setVisible(v: boolean): void;
  update(state: CockpitState): void;
  /**
   * Draws what is actually behind the car into the mirror panes.
   *
   * Called by the renderer, once per frame, BEFORE the main scene render and
   * only while the cockpit is on screen. Everything it needs — the renderer,
   * the scene and the eye it is being looked at from — is passed in rather than
   * held, because this module has no business owning any of them.
   *
   * Not calling it is a complete opt-out: the render targets are allocated on
   * the first call, so a session that never selects the cockpit, and the whole
   * low quality tier, pay nothing at all.
   */
  renderMirrors(
    renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera,
    stride: number,
  ): void;
  /**
   * The render target behind one pane, or null before the first feed has run.
   *
   * Exposed for the audit harness. A pane is a few dozen pixels across in the
   * finished frame with the halo over part of it, so a photograph of one
   * answers "can you see the mirror" and barely answers "does the mirror show
   * traffic" — and that second question is the whole of the report. Reading the
   * feed itself answers it with nothing in the way.
   *
   * @param side +1 for the pane on the car's local +x.
   */
  mirrorTarget(side: 1 | -1): THREE.WebGLRenderTarget | null;
  dispose(): void;
}

/**
 * Mirror feed resolution.
 *
 * The panes sit between 0.83m and 1.52m from the eye depending on which onboard
 * is selected, which is fifty to a hundred pixels across on a 1280-wide frame.
 * 256 across is already more than that resolves; the point of the extra is that
 * the mirror is minified rather than magnified, so a car in it is filtered
 * instead of blocky.
 *
 * THE ASPECT RATIO IS NOT FREE. It has to be the PANE's aspect, or the feed is
 * stretched on its way onto the glass and everything in the mirror is the wrong
 * shape. The pane is now 150 by 46, so 300 by 92 — 75:23 on both, exactly. The
 * pane doubled in width and the target went up by a sixth, because what the
 * extra width buys is magnification on the glass rather than more pixels: see
 * `MIRROR_FOV`, which came DOWN to hold the same lens. Two of them in half-float
 * come to 441KB, seven kilobytes less than the pair they replace.
 */
const MIRROR_W = 288;
const MIRROR_H = 96;

/**
 * Reflective area of one pane, metres.
 *
 * SIZED TO THE HOUSING, and that is a constraint rather than a preference.
 *
 * IT USED TO BE SIZED TO THE WRONG END OF IT. CarMesh lofted the pod so that it
 * tapered REARWARD — 117mm across at z = 0.794 down to 72mm at its back face,
 * z = 0.764 — which put the wide end of the fairing at the end nobody looks at
 * and the narrow end facing the driver. The aperture at the glass station was
 * about 77 by 37, so the glass was capped at 74 by 32 against a regulation
 * MINIMUM of 150 by 50 (Article 14.3), and even that stood 5mm a side proud of
 * the housing it was in. That is "the mirrors are into the car and there is
 * some black piece sticking out"; the other half of it was the roll, below.
 *
 * The housing is now built the way a real one is: its widest, flattest station
 * IS the face the glass sits in, and it tapers forward from there into a nose.
 * It is also built in the PANE'S OWN FRAME rather than square to the car, so
 * the fairing points where the mirror points and a 150mm pane yawed 10.6
 * degrees no longer has a corner hanging 14mm out through the side of its pod.
 *
 * 150mm across is the regulation figure exactly. 46 rather than 50 tall is the
 * one dimension still short, and the reason is measured rather than guessed:
 * the sidepod's crown under the housing is at y = 0.540, `MIRROR_Y` is pinned
 * at 0.578 by halo occlusion (above), and a 50mm pane centred there needs the
 * housing's underside at 0.549 — nine millimetres off the bodywork, which from
 * any shallow angle closes up and puts the mirror back to reading as a lump
 * moulded into the pod. 46mm leaves 12.5mm of daylight. Reflective area goes
 * from 2400mm2 to 6900mm2, which is 2.9x, and the aspect ratio is unchanged.
 */
export const PANE_W = 0.1780;
export const PANE_H = 0.062;

/**
 * How many frames apart two consecutive mirror renders are.
 *
 * The panes alternate, so a stride of N refreshes each pane every 2N frames.
 * This is the entire cost control and it is a schedule rather than a switch,
 * because the previous arrangement — a switch, off below the high tier — is why
 * no phone has ever had a working mirror.
 *
 * MEASURED, in draw calls and triangles rather than in milliseconds, because
 * the sweep runs on a software rasteriser whose milliseconds describe the
 * machine and not the phone. At Silverstone, with a car ten metres behind so
 * the schedule is at full rate, `npm run probe:cockpit` reports:
 *
 *   chase, no mirror     120 draw calls   558k triangles
 *   at stride 1, 200m    207              1038k      (+87, +480k)
 *   at stride 2, 120m    174               800k      (+54, +242k)
 *
 * A 73 per cent increase in draw calls was not something to ship on a device
 * already at 19 to 30fps. Two changes brought it to 45: this stride, which
 * halves how often the pass runs and still refreshes each pane at a quarter of
 * the frame rate, and `MIRROR_FAR`, which cuts what falls in the frustum at
 * all. `Renderer.trafficBehind` then drops the whole schedule to a quarter rate
 * whenever there is nobody close behind — which is most of a race, and takes
 * the common case to about a tenth of what it started at.
 */
const MIRROR_STRIDE_HIGH = 2;
const MIRROR_STRIDE_LOW = 3;
export { MIRROR_STRIDE_HIGH, MIRROR_STRIDE_LOW };

/**
 * Vertical field of view of a mirror, degrees.
 *
 * A real F1 mirror is narrow and a driver aims it at the piece of road a
 * passing car appears from. This is deliberately wider than the real article,
 * because the pane on screen is small and a narrow lens would show a passing
 * car for a fraction of a second. The question being answered is "is anybody
 * there", and a wide answer is more useful than a precise one.
 *
 * 39, NOT 42, AND THE COMMENT USED TO BE WRONG. It claimed "42 vertical is
 * about 78 across"; at the old 256x96 target that is an aspect of 2.667 and 42
 * vertical is 91 degrees across, not 78. A 91-degree lens squeezed into a pane
 * fifty pixels wide puts a car twenty-five metres back at under four pixels,
 * which is the difference between a mirror you can read and a mirror you cannot.
 * 39 vertical on the 2.286 target was 78.4 across — what the comment always
 * claimed — and magnified everything in the pane by 1.16.
 *
 * 28 NOW, AND IT IS THE SAME LENS. The pane went from 74x32 to 150x46, so its
 * aspect went from 2.284 to 3.261; holding 39 vertical on that would have opened
 * the lens to 98 degrees across and thrown away the whole point of the bigger
 * glass. 28 vertical on 3.261 is 78.2 across — the same horizontal angle, on a
 * pane twice as wide, which is what magnification means. A car twenty-five
 * metres back is now about 2.1 times the on-glass size it was.
 */
const MIRROR_FOV = 30;

/**
 * How far a mirror can see, metres.
 *
 * Short on purpose, and 120 rather than 200 because the cost was measured. A
 * mirror feed is a second view frustum over the whole scene and the only thing
 * that keeps it cheap is how little of the world falls inside it; at 200m the
 * feed was costing 87 draw calls and 480 thousand triangles against a frame
 * that is otherwise 120 and 558 thousand, which is not a rounding error on a
 * device already running at 19 to 30fps.
 *
 * 120m is still four seconds of closing speed at a realistic delta and well
 * beyond the range at which anything is about to happen. A car further back
 * than that is under two pixels in a 256-wide feed.
 */
export const MIRROR_FAR = 120;

// ===========================================================================
// Small geometry helpers
// ===========================================================================

/**
 * Segment counts for everything in here.
 *
 * NOTHING else in the scene is viewed from this range. The wheel rim sits
 * 540mm from the eye and fills a third of the frame, so a 23mm grip at ten
 * segments is a visible decagon and an eight-sided steering column is a
 * visible octagon — counts that are entirely reasonable on a wishbone two
 * metres away are not reasonable here. These are deliberately the largest
 * numbers in the project, and they are affordable because exactly one car in
 * the field is ever built with a cockpit.
 */
const SEG = {
  /** Round sections: grips, the column, knobs, the wrist cuff. */
  round: 24,
  /** Curve resolution on the extruded wheel rim outline. */
  rimCurve: 20,
  /** Rings around a lofted bolster or dash. */
  loftRing: 24,
  /** Ring spacing along a lofted bolster, metres. */
  loftStep: 0.04,
};

/**
 * The onboard hand: the largest numbers in the project, deliberately.
 *
 * A finger is 10mm across and 500mm from the eye — about the same angular size
 * as a wing endplate at two metres, which gets fourteen — and it is curved
 * along its whole length, so the count ALONG the sweep matters as much as the
 * count around it. At twelve radial the section is a visible dodecagon in a
 * specular highlight; at twenty it is round. Two hands at this detail is about
 * five thousand triangles on the ONE car in the field that has a cockpit,
 * which is a fraction of a single tyre's.
 */
const COCKPIT_HAND: HandDetail = { ring: 26, along: 20, radial: 20 };

/** A capsule-ish strut between two car-local points. */
function strut(
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  r0: number, r1 = r0,
): THREE.BufferGeometry {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 1e-4;
  const g = new THREE.CylinderGeometry(r1, r0, len, SEG.round, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(dx / len, dy / len, dz / len),
  );
  g.applyQuaternion(q);
  g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  return g;
}

/**
 * A block with every edge rounded — a grip flash, a shift paddle, a switch cap.
 *
 * These were `BoxGeometry`. A box has infinitely sharp edges and nothing at
 * this range does; the corner radius is what puts a curved highlight on the
 * part and tells the eye it is a moulded object of a particular size. `w` runs
 * x, `h` runs y, `d` runs z, and `r` is the corner radius.
 */
function roundedBlock(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const round = Math.max(0.1, Math.min(0.9, (r * 2) / Math.max(1e-4, Math.min(w, h))));
  // The two end caps are inset by the radius and blended in, so the ends are
  // rounded too rather than being flat discs on a rounded bar.
  const inset = Math.min(r, d * 0.4);
  return loft([
    section(-d / 2, w / 2 - inset * 0.7, -h / 2 + inset * 0.7, h / 2 - inset * 0.7, Math.min(1, round + 0.25)),
    section(-d / 2 + inset, w / 2, -h / 2, h / 2, round),
    section(d / 2 - inset, w / 2, -h / 2, h / 2, round),
    section(d / 2, w / 2 - inset * 0.7, -h / 2 + inset * 0.7, h / 2 - inset * 0.7, Math.min(1, round + 0.25)),
  ], SEG.loftRing);
}

function roundedRect(
  path: THREE.Shape | THREE.Path,
  x: number, y: number, w: number, h: number, r: number,
): void {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
}

// ===========================================================================
// The driver's hands
// ===========================================================================

/**
 * "The hand still looks like a lego piece — what happened to actual fingers."
 *
 * The old hand was a squashed sphere with four identical straight capsules
 * poking out of it at a fixed angle, a fifth for a thumb, and a cylinder for a
 * cuff. Every one of those is a defensible primitive somewhere on this car and
 * not one of them is defensible HERE, because the hands sit about 500mm from
 * the cockpit camera and a human hand is — with the driver's helmet — one of
 * the two objects in the scene every viewer has a complete internal model of.
 * The specific tells were: fingers of constant diameter (a real one tapers by a
 * third from knuckle to tip), no joints (three of them, each a visible swelling),
 * no curl (a hand on a rim is wrapped nearly the whole way round it, not laid
 * against it), a thumb that was just a fifth finger, and hard-edged primitives
 * meeting at intersections instead of a continuous surface.
 *
 * WHAT IT IS NOW. Every finger is a single swept tube through an arc that wraps
 * the grip, so it is one continuous smoothly-shaded surface from knuckle to
 * fingertip rather than a stack of parts. The sweep's radius profile does three
 * jobs at once: it tapers the finger toward the tip, it swells at the three
 * joints, and it closes the tip over a radius. Segment counts are the highest
 * in the project, because so is the magnification.
 *
 * HANDEDNESS. One hand is built and the other is its MIRROR — not a copy, not a
 * rotation. A right hand rotated about the grip is still a right hand and reads
 * instantly as wrong, and this is the only place in the project where that
 * distinction exists.
 */

/** Radius of the rim upright the hands are wrapped around. */
const GRIP_R = 0.022;

/**
 * Where a hand sits relative to the wheel's centre, in wheel-local space.
 *
 * Exported so a probe can put the same hands in the same place: the detailed
 * pair and the shared pair are the SAME geometry at two tessellations, and if
 * the two disagreed by a centimetre the swap between them would be visible
 * every time the camera changed.
 */
export const HAND_X = GRIP_X;
export const HAND_Y = -0.005;

/** How finely to build a hand. See `SEG` for why the cockpit's are so high. */
export interface HandDetail {
  /** Rings around the hand's own loft, and around a wrist or cuff. */
  ring: number;
  /** Segments along a finger's sweep. */
  along: number;
  /** Segments around a finger's section. */
  radial: number;
}

/** One piece of a hand, and whether it wants the cuff's accent colour. */
export interface HandPart {
  geo: THREE.BufferGeometry;
  accent: boolean;
}

/**
 * Bands of the glove map. Contract with `gloveNomex` in
 * scripts/generateTextures.mjs — if one moves, both move.
 */
const GLOVE_PANEL = {
  /** Plain knit. Fingers, thumb, wrist. */
  field: [0.02, 0.44] as const,
  /** Knit plus padded pads with stitched borders. The hand itself. */
  palm: [0.48, 0.76] as const,
  /** Knit plus elastic ribbing and a double-stitched hem. */
  cuff: [0.80, 0.99] as const,
};

/**
 * A parabolic bump, 1 at `c` and 0 outside `c ± w`. Used for knuckles.
 *
 * Parabolic rather than Gaussian because it reaches zero at a known place: a
 * joint swelling has to stop, or the taper it is added to stops being a taper.
 */
function bump(t: number, c: number, w: number): number {
  const d = (t - c) / w;
  return Math.max(0, 1 - d * d);
}

/**
 * Maps a swept tube's UVs into a band of the glove map.
 *
 * `TubeGeometry` gives u along the sweep and v around the section, which is
 * already the right parameterisation — this only rescales it into the band and
 * repeats it along the part so the knit lands at a constant physical size
 * whether the part is a 20mm cuff or an 80mm finger.
 */
function setTubeUV(
  geo: THREE.BufferGeometry, band: readonly [number, number], repeat: number,
): THREE.BufferGeometry {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeat, band[0] + uv.getY(i) * (band[1] - band[0]));
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * The mirror image of a geometry across the car's centreline.
 *
 * `scale` runs the positions through `applyMatrix4`, which also transforms the
 * normals by the inverse transpose — so those come out right on their own. The
 * winding does NOT: a reflection reverses it, and left alone the entire left
 * hand renders inside out. Swapping two indices of every triangle is the whole
 * fix and it is easy to forget, which is why it is here rather than inline.
 */
export function mirroredX(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.clone();
  g.scale(-1, 1, 1);
  const idx = g.index;
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, a);
    }
    idx.needsUpdate = true;
  }
  return g;
}

/**
 * One finger, swept through an arc around the grip.
 *
 * ANGLE CONVENTION, in hand-local space with the grip's axis on y:
 * a = 0 is the far side of the rim, a = pi/2 outboard, a = pi the near side —
 * the side the driver looks at. A right hand's knuckles therefore sit at about
 * 2.3 radians, out where the back of the hand is, and the finger sweeps DOWN in
 * a, round the far side, until the tip comes back inboard.
 *
 * @param y0     height of the knuckle on the grip
 * @param a0     knuckle angle
 * @param length arc length of the finger, metres
 * @param r0     radius at the knuckle
 * @param drift  how far the tip drifts in y, so the fingers converge as a real
 *               hand's do rather than staying in four parallel planes
 */
function finger(
  y0: number, a0: number, length: number, r0: number, drift: number, d: HandDetail,
): THREE.BufferGeometry {
  // A swept tube is open at both ends. The tip is closed by the radius profile
  // below; the BASE is closed by burying it — the sweep starts a quarter radian
  // further round, inside the back of the hand, so the open end is never on the
  // outside of anything. Without it the knuckle end sits within a millimetre or
  // two of the hand's own surface and every finger has a hole in the end of it.
  const BURY = 0.34;
  const sweep = length / (GRIP_R + r0);
  const total = sweep + BURY;
  // Where along the swept curve the finger actually leaves the hand. Everything
  // shaped below is measured from THERE, so the joints stay put whatever the
  // burial costs.
  const v0 = BURY / total;
  const out = (t: number): number => Math.max(0, (t - v0) / (1 - v0));

  // Centreline radius: the grip plus the finger's own thickness, so the finger
  // rests ON the rim instead of inside it. It creeps outward toward the tip
  // because the tip does not close all the way onto the rim.
  const N = d.along;
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = out(t);
    const a = a0 + BURY - total * t;
    const r = GRIP_R + r0 * (1.0 + 0.35 * u * u);
    pts.push([Math.sin(a) * r, y0 + drift * u * u, Math.cos(a) * r]);
  }
  // The radius profile: taper toward the tip, three joint swellings on the way,
  // and a closing radius at the very end so the finger has a fingertip rather
  // than a sawn-off cylinder.
  const taper = (t: number): number => {
    const u = out(t);
    const shape = 1 - 0.34 * u;
    const joints = 0.11 * bump(u, 0.05, 0.11)
      + 0.14 * bump(u, 0.40, 0.13)
      + 0.11 * bump(u, 0.72, 0.11);
    // Quarter-circle close over the last 8 per cent.
    const close = u > 0.92 ? Math.sqrt(Math.max(0, 1 - ((u - 0.92) / 0.08) ** 2)) : 1;
    return (shape + joints) * close;
  };
  return setTubeUV(tube(pts, r0, d.along, d.radial, taper), GLOVE_PANEL.field, 2);
}

/**
 * Everything of one hand, built for the RIGHT-hand grip. The left is this
 * mirrored; see `mirroredX`.
 *
 * Returns geometry tagged with which material it wants, because the cuff is the
 * team's accent and the rest is glove.
 */
export function buildHandParts(d: HandDetail): HandPart[] {
  const out: HandPart[] = [];

  // --- The hand itself ----------------------------------------------------
  // A flattened slab wrapping the outboard-and-near quadrant of the grip, so
  // the driver sees the BACK of his hand and the fingers disappearing round the
  // far side of the rim. Lofted along z with the section's lateral and vertical
  // centres drifting, which is what carries it outward and downward toward the
  // wrist without it having to be a separate part.
  //
  // halfWidth is the hand's THICKNESS — 30mm through the knuckles — and height
  // is its BREADTH across the four fingers. Getting those two the wrong way
  // round is what makes a modelled hand look like a paddle.
  out.push({
    geo: setPanelUV(loft([
      section(-0.004, 0.0140, -0.038, 0.040, 0.62, { xc: 0.0225 }),
      section(-0.020, 0.0160, -0.040, 0.042, 0.52, { xc: 0.0270 }),
      section(-0.040, 0.0158, -0.046, 0.034, 0.55, { xc: 0.0315 }),
      section(-0.058, 0.0142, -0.050, 0.022, 0.70, { xc: 0.0340 }),
      section(-0.070, 0.0120, -0.048, 0.010, 0.85, { xc: 0.0350 }),
    ], d.ring, true, 0.008), 0, GLOVE_PANEL.palm[0], 1, GLOVE_PANEL.palm[1]),
    accent: false,
  });

  // --- Fingers ------------------------------------------------------------
  // Index at the top down to the little finger, each shorter and thinner than
  // the last but the middle finger longest, which is the proportion the eye
  // checks. They converge downward toward the middle of the grip as a closed
  // hand's do.
  const FINGERS: [number, number, number, number, number][] = [
    // y0,     a0,   length, r0,     drift
    [0.0325, 2.36, 0.077, 0.0104, -0.0055],
    [0.0115, 2.30, 0.083, 0.0107, -0.0020],
    [-0.0095, 2.28, 0.077, 0.0100, 0.0022],
    [-0.0290, 2.32, 0.062, 0.0088, 0.0058],
  ];
  for (const [y0, a0, len, r0, drift] of FINGERS) {
    out.push({ geo: finger(y0, a0, len, r0, drift, d), accent: false });
  }

  // --- Thumb --------------------------------------------------------------
  // A thumb is not a fifth finger and modelling it as one is half of why the
  // old hand read as a mitten. It comes off the SIDE of the hand at the base of
  // the index finger, has two phalanges rather than three, is appreciably
  // thicker, and on a wheel it lies UP the near face of the grip toward the
  // rim's centre rather than wrapping it.
  {
    const pts: [number, number, number][] = [
      [0.0300, 0.0180, -0.0250],
      [0.0268, 0.0292, -0.0298],
      [0.0192, 0.0400, -0.0316],
      [0.0090, 0.0476, -0.0300],
      [-0.0010, 0.0516, -0.0268],
    ];
    const taper = (t: number): number => {
      const shape = 1 - 0.30 * t;
      const joints = 0.12 * bump(t, 0.08, 0.14) + 0.13 * bump(t, 0.52, 0.16);
      const close = t > 0.90 ? Math.sqrt(Math.max(0, 1 - ((t - 0.90) / 0.10) ** 2)) : 1;
      return (shape + joints) * close;
    };
    out.push({
      geo: setTubeUV(
        tube(pts, 0.0128, d.along, d.radial, taper),
        GLOVE_PANEL.field, 2,
      ),
      accent: false,
    });
  }

  // --- Wrist and cuff -----------------------------------------------------
  // The forearm behind this is NOT built here: the arm code below runs a real
  // arm from the shoulder to this exact point for every car on the grid, and a
  // second one starting at the wrist reads as a third limb. What is here is the
  // last 40mm of it, so the hand does not end in a hole.
  {
    const pts: [number, number, number][] = [
      [0.0335, -0.0300, -0.0620],
      [0.0370, -0.0390, -0.0790],
      [0.0405, -0.0470, -0.0960],
      [0.0435, -0.0540, -0.1120],
    ];
    out.push({
      geo: setTubeUV(
        tube(pts, 0.0270, 4, d.ring, (t) => 1 - 0.06 * t),
        GLOVE_PANEL.field, 1,
      ),
      accent: false,
    });
    // The cuff proper: a ribbed elastic band bound over the end of the sleeve,
    // in the team's accent. Slightly proud of the wrist it sits on.
    out.push({
      geo: setTubeUV(
        tube([
          [0.0385, -0.0420, -0.0850],
          [0.0410, -0.0475, -0.0970],
          [0.0432, -0.0530, -0.1090],
        ], 0.0300, 4, d.ring, (t) => 1 + 0.05 * Math.sin(t * Math.PI)),
        GLOVE_PANEL.cuff, 1,
      ),
      accent: true,
    });
  }

  return out;
}

/**
 * A length of sleeve from `a` to `b`: a tapering limb with loose cloth on it.
 * The creases run round the arm, more of them where it bends, and none of them
 * goes all the way round.
 */
function sleeve(a: readonly number[], b: readonly number[], r0: number, r1: number, seed: number): THREE.BufferGeometry {
  const from = new THREE.Vector3().fromArray(a);
  const axis = new THREE.Vector3().fromArray(b).sub(from);
  const len = axis.length();
  const g = new THREE.CylinderGeometry(1, 1, 1, 28, 42, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const u = Math.atan2(p.getZ(i), p.getX(i));
    const bend = 0.35 + 0.65 * t * t;
    const wave = Math.sin(t * 34 + 1.7 * Math.sin(u + seed) + 0.9 * Math.sin(2 * u - 1 + t * 5));
    const some = 0.5 + 0.5 * Math.sin(u * 1.0 + t * 7 + seed * 2);
    const soft = 0.022 * Math.sin(t * 9 + 2 * u + seed) + 0.018 * Math.sin(3 * u + t * 13);
    const r = (r0 + (r1 - r0) * t) * (1.04 + soft + 0.045 * bend * some * (Math.abs(wave) ** 0.7 * 1.6 - 0.8));
    p.setXYZ(i, Math.cos(u) * r, t * len, Math.sin(u) * r);
  }
  g.computeVertexNormals();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  g.translate(from.x, from.y, from.z);
  return g;
}

// ===========================================================================
// The wheel's own dash display
// ===========================================================================

const MODE_COLOUR: Record<ErsMode, string> = {
  harvest: '#3ddc84', balanced: '#ffffff', push: '#ffb13d', overtake: '#ff5a4a',
};
const ALERTS: Record<WheelAlert, { word: string; colour: string; ink: string }> = {
  'red-flag': { word: 'RED FLAG', colour: '#e0261c', ink: '#ffffff' },
  chequered: { word: 'FINISHED', colour: '#f2f4f7', ink: '#0b0e13' },
  'pit-limiter': { word: 'PIT LIMITER', colour: '#2f7dff', ink: '#ffffff' },
  'safety-car': { word: 'SAFETY CAR', colour: '#ffb400', ink: '#0b0e13' },
  'virtual-safety-car': { word: 'VIRTUAL SAFETY CAR', colour: '#ffb400', ink: '#0b0e13' },
  'double-yellow': { word: 'DOUBLE YELLOW', colour: '#ffd400', ink: '#0b0e13' },
  yellow: { word: 'YELLOW FLAG', colour: '#ffd400', ink: '#0b0e13' },
  'blue-flag': { word: 'BLUE FLAG', colour: '#1f63e0', ink: '#ffffff' },
};

/**
 * The little screen in the middle of the wheel.
 *
 * Drawn into a canvas rather than assembled from meshes: it is a screen, so a
 * texture is not a cheat, and fifteen individually-lit LED quads would cost more
 * than the whole rest of the cockpit. Redrawn only when a displayed value
 * actually changes, which at a steady speed is a handful of times a second.
 */
class WheelDash {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private lastKey = '';
  private flash = false;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 393;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.draw({
      steerRad: 0, gearLabel: 'N', speedKph: 0, rpmFraction: 0,
      drsOpen: false, ersPercent: 0,
    });
  }

  update(s: CockpitState): void {
    const lit = Math.round(clamp01((s.rpmFraction - 0.45) / 0.55) * 15);
    const d = s.data;
    // The lights flash on the limiter, as they do on the screen.
    this.flash = !!d?.onLimiter && Math.floor(performance.now() / 70) % 2 === 0;
    const key = s.gearLabel + '|' + Math.round(s.speedKph) + '|' + lit + '|' +
      (s.drsOpen ? '1' : '0') + '|' + Math.round(s.ersPercent * 50) + '|' + (this.flash ? '1' : '0')
      + (d ? `|${d.ersMode}|${d.position}|${d.lap}|${d.totalLaps}|${d.tyreFront}|${d.tyreRear}|${d.alert}|`
        + `${d.lapDeltaS === null ? '' : d.lapDeltaS.toFixed(1)}|${d.fuelSpareLaps === null ? '' : d.fuelSpareLaps.toFixed(1)}|`
        + `${(d.brakeBias * 100).toFixed(1)}` : '');
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.draw(s);
    this.texture.needsUpdate = true;
  }

  private draw(s: CockpitState): void {
    const c = this.ctx;
    const W = 640, H = 393;
    const face = '"Helvetica Neue", Helvetica, Arial, sans-serif';
    const text = (t: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'center'): void => {
      c.font = `700 ${size}px ${face}`;
      c.fillStyle = colour;
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.fillText(t, x, y);
    };
    c.fillStyle = '#04060a';
    c.fillRect(0, 0, W, H);

    // Shift lights across the top: green, red, blue, all white at the limiter.
    const lit = Math.round(clamp01((s.rpmFraction - 0.45) / 0.55) * 15);
    const limiter = s.rpmFraction > LIMITER_SHARE;
    for (let i = 0; i < 15; i++) {
      c.fillStyle = limiter ? (this.flash ? '#1b2028' : '#ffffff') : i < lit ? (i < 5 ? '#2ee36a' : i < 10 ? '#ff3b3b' : '#4f7dff') : '#1b2028';
      c.beginPath();
      c.arc(32 + i * 41.2, 30, 13, 0, Math.PI * 2);
      c.fill();
    }

    // Gear, centre and enormous: the one thing read in peripheral vision.
    c.strokeStyle = '#2a313c';
    c.lineWidth = 3;
    c.strokeRect(224, 66, 192, 218);
    text(s.gearLabel, W / 2, 180, 212, '#ffffff');

    const d = s.data;
    if (!d) {
      text(String(Math.round(s.speedKph)), 112, 136, 88, '#ffffff');
      text('KM/H', 112, 200, 30, '#8b96a8');
      text(Math.round(s.ersPercent * 100) + '%', W - 112, 136, 76, '#ffd83d');
      text('BATTERY', W - 112, 200, 30, '#8b96a8');
      c.fillStyle = '#1b2028';
      c.fillRect(W - 202, 236, 180, 26);
      c.fillStyle = '#ffd83d';
      c.fillRect(W - 202, 236, 180 * clamp01(s.ersPercent), 26);
      c.fillStyle = s.drsOpen ? '#3ddc84' : '#12161d';
      c.fillRect(18, 306, W - 36, 68);
      text('DRS', W / 2, 342, 46, s.drsOpen ? '#06210f' : '#4a5565');
      return;
    }

    // Left: speed, and the lap against the driver's best.
    text(String(Math.round(s.speedKph)), 112, 104, 78, '#ffffff');
    const delta = d.lapDeltaS;
    text(delta === null ? '--.-' : (delta > 0 ? '+' : delta < 0 ? '\u2212' : '') + Math.abs(delta).toFixed(1),
      112, 192, 60, delta === null ? '#4a5565' : delta > 0 ? '#ffd83d' : '#3ddc84');
    text('BEST LAP', 112, 238, 27, '#8b96a8');
    // The four tyres, blue when cold and red when hot.
    for (const [x, heat] of [[62, d.tyreFront], [118, d.tyreRear]] as const) {
      c.fillStyle = heat === 'hot' ? '#ff5a4a' : heat === 'cold' ? '#4f9dff' : '#3ddc84';
      c.fillRect(x, 262, 44, 11);
      c.fillRect(x, 278, 44, 11);
    }

    // Right: the battery, what it is being used for, and the brakes.
    text(Math.round(s.ersPercent * 100) + '%', W - 112, 104, 70, '#ffd83d');
    c.fillStyle = '#1b2028';
    c.fillRect(W - 202, 146, 180, 16);
    c.fillStyle = '#ffd83d';
    c.fillRect(W - 202, 146, 180 * clamp01(s.ersPercent), 16);
    const mode = BATTERY_MODES[d.ersMode].toUpperCase();
    text(mode, W - 112, 198, mode.length > 8 ? 31 : mode.length > 6 ? 35 : 42, MODE_COLOUR[d.ersMode]);
    text('BRAKES ' + (d.brakeBias * 100).toFixed(1), W - 112, 246, 30, '#c3ccd9');
    if (d.fuelSpareLaps !== null) {
      text('FUEL ' + (d.fuelSpareLaps >= 0 ? '+' : '\u2212') + Math.abs(d.fuelSpareLaps).toFixed(1), W - 112, 280, 30,
        d.fuelSpareLaps < 0 ? '#ff7a6b' : '#c3ccd9');
    }

    // Along the bottom: what the driver must know now, or place, DRS and lap.
    const alert = d.alert ? ALERTS[d.alert] : null;
    if (alert) {
      c.fillStyle = alert.colour;
      c.fillRect(0, 300, W, H - 300);
      c.lineWidth = 12;
      c.strokeStyle = alert.colour;
      c.strokeRect(224, 66, 192, 218);
      text(alert.word, W / 2, 348, alert.word.length > 13 ? 52 : 62, alert.ink);
      return;
    }
    text('P' + d.position, 112, 344, 66, '#ffffff');
    c.fillStyle = s.drsOpen ? '#3ddc84' : '#12161d';
    c.fillRect(224, 308, 192, 70);
    text('DRS', W / 2, 344, 50, s.drsOpen ? '#06210f' : '#4a5565');
    text(d.totalLaps > 0 ? `${d.lap}/${d.totalLaps}` : 'L' + d.lap, W - 112, 344, 56, '#ffffff');
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// ===========================================================================
// Assembly
// ===========================================================================

/**
 * Builds the cockpit furniture for one car.
 *
 * @param accentColour the team's accent, used for the glove cuffs and the wheel
 *                     grip flashes so the view is liveried like the car is.
 */
export function buildCockpit(accentColour: number, suitColour: number): CockpitVisual {
  const root = new THREE.Group();
  root.name = 'cockpit';
  root.visible = false;
  // Never let the cockpit cast shadows onto the road: it is inches from the
  // camera and would produce a large, obviously wrong smear on the track.
  root.matrixAutoUpdate = true;

  const owned: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => { owned.push(g); return g; };
  const mat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  // The cockpit surround, the wheel frame and the dash are all bare laminate,
  // and they are the surfaces closest to the camera in the view most of the
  // game is played from. A flat dark grey at half a metre reads as painted
  // board; the weave is what makes it read as a moulded composite tub.
  //
  // Metalness 0.05, not 0.35. Carbon is resin over black cloth. At a third
  // metallic it borrows the environment's colour and comes out looking like
  // sandblasted aluminium, which is exactly what the cockpit used to look like.
  const carbonWeave = buildCarbonTexture();
  // Box and cylinder UVs run 0..1 per face whatever the face's real size, so
  // the repeat is a compromise across parts from 50mm to 600mm across. Four
  // tiles of an eight-cell weave puts the cell somewhere between 1.5 and 20mm,
  // which reads correctly over the whole range at cockpit distance.
  carbonWeave.map.repeat.set(4, 4);
  carbonWeave.surface.repeat.set(4, 4);
  const carbon = mat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: carbonWeave.map,
    roughnessMap: carbonWeave.surface,
    metalnessMap: carbonWeave.surface,
    // Well under 1, because the cockpit is a hole. The environment probe is a
    // full sphere of unoccluded sky and floodlight, and a tub whose opening is
    // a slot between the halo and the rim sees almost none of it — applying the
    // probe at full strength put a blown white highlight across the dash and
    // the wheel that no real onboard shot has. Screen-space AO cannot correct
    // this: it darkens the diffuse result, not the specular lobe.
    metalness: 1, roughness: 1, envMapIntensity: 0.45,
  }));
  const faceplate = mat(new THREE.MeshStandardMaterial({
    color: 0x2b2f35, metalness: 0.0, roughness: 0.55, envMapIntensity: 0.6,
  }));
  const rubberGrip = mat(new THREE.MeshStandardMaterial({
    color: 0x0a0b0e, metalness: 0.0, roughness: 0.88, envMapIntensity: 0.4,
  }));
  // Nomex. The map is the whole reason this is a separate material from the
  // rest of the dark furniture: at 500mm a flat surface at roughness 0.72 is
  // moulded rubber whatever colour it is, and cloth is the one thing the eye
  // identifies by its fine relief rather than by its shade. `normalScale` is
  // well under one because the map was authored with the pads and the ribbing
  // at full strength and the knit is a tenth of their depth.
  const gloveNormal = gloveNomexMap();
  const glove = mat(new THREE.MeshStandardMaterial({
    color: 0x1b1e26, metalness: 0.0, roughness: 0.82, envMapIntensity: 0.55,
    normalMap: gloveNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
  }));
  // Painted trim in the team's colour: the wheel's accent bands and the tub's
  // coloured edges. A DIELECTRIC — metalness 0.02, the same Fresnel floor the
  // bodywork uses in `Livery.ts`, not the 0.20 this carried. Twenty per cent
  // metal deletes a fifth of the diffuse and tints a fifth of the specular with
  // the team's own hue, which at `envMapIntensity: 0.9` inside a cockpit lit by
  // a sun disc at 220x sky radiance is precisely the recipe PROJECT.md §6
  // records as "blown out white plastic". Roughness is untouched.
  const accent = mat(new THREE.MeshStandardMaterial({
    color: accentColour, metalness: 0.02, roughness: 0.5, envMapIntensity: 0.9,
  }));
  // The race suit, for the arms. Nomex like the gloves, so it takes the same
  // relief map — at 0.3m from the lens a flat surface at roughness 0.8 is
  // moulded rubber whatever colour it is, and this is the closest thing to the
  // camera in the driver's-eye view after the wheel itself. The colour matches
  // the `suit` swatch on the shared shell (Livery.ts: the body colour darkened
  // by 0.4), because the shell's arms and these are the same arms and the
  // camera swaps between them.
  const suit = mat(new THREE.MeshStandardMaterial({
    color: suitColour, metalness: 0.0, roughness: 0.80, envMapIntensity: 0.55,
    normalMap: gloveNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
  }));
  // The cuff is the same cloth in the team's colour, so it takes the same map.
  const cuffAccent = mat(new THREE.MeshStandardMaterial({
    color: accentColour, metalness: 0.0, roughness: 0.78, envMapIntensity: 0.6,
    normalMap: gloveNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
  }));
  // A mirror is a mirror because it reflects: a fully metallic, near-zero
  // roughness surface picks up the environment map and reads instantly as glass,
  // where a flat grey quad reads as a sticker.
  const mirrorGlass = mat(new THREE.MeshStandardMaterial({
    color: 0xc8d2e0, metalness: 1.0, roughness: 0.045, envMapIntensity: 2.4,
  }));

  const add = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = root): THREE.Mesh => {
    const m = new THREE.Mesh(track(geo), material);
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };

  // Dash bulkhead under the front lip of the opening, where the column comes through.
  {
    const dash = loft([
      section(0.940, 0.185, 0.585, 0.640, 0.45),
      section(1.000, 0.180, 0.585, 0.645, 0.42),
      section(1.060, 0.150, 0.590, 0.640, 0.55),
    ], SEG.loftRing, true, SEG.loftStep);
    add(dash, carbon);
    add(strut(0, WHEEL_Y - 0.040, WHEEL_Z + 0.030, 0, 0.612, 0.98, 0.026), carbon);
  }

  // --- Mirrors ------------------------------------------------------------
  // The stalk and the housing are part of the shell (see CarMesh) because every
  // car needs them. What only the driver needs is the reflection: a fully
  // metallic, near-zero-roughness pane picks up the environment map and reads
  // instantly as glass, where the shell's flat dark swatch reads as a sticker.
  // It is laid a couple of millimetres proud of the shell's pane so it wins the
  // depth test without z-fighting.
  const mirrorPanes: THREE.Mesh[] = [];
  const mirrorFrame = mat(new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5, metalness: 0 }));
  const mirrorNormals = ([-1, 1] as const).map((side) => mirrorPaneBasis(side).normal);
  for (const side of [-1, 1] as const) {
    const g = add(mirrorGlassGeometry(), mirrorGlass);
    const basis = mirrorPaneBasis(side);
    g.position.copy(basis.position);
    g.quaternion.copy(basis.quaternion);
    mirrorPanes.push(g);
    const frame = add(mirrorFrameGeometry(), mirrorFrame);
    frame.position.copy(basis.position);
    frame.quaternion.copy(basis.quaternion);
  }

  // --- Steering wheel -----------------------------------------------------
  // pivot holds the position and rake; spin is the only thing that rotates with
  // steering input, so the rake never contaminates the steering axis.
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(WHEEL_X, WHEEL_Y, WHEEL_Z);
  wheelPivot.rotation.x = WHEEL_TILT;
  root.add(wheelPivot);

  const wheelSpin = new THREE.Group();
  wheelPivot.add(wheelSpin);

  const dash = new WheelDash();

  {
    // A modern F1 wheel is a squared-off frame, not a circle: two vertical
    // grips, and between them a broad body carrying the display and its switches.
    const shape = new THREE.Shape();
    roundedRect(shape, -WHEEL_HALF_W, -WHEEL_HALF_H, WHEEL_HALF_W * 2, WHEEL_HALF_H * 2, 0.042);
    for (const x of [-0.106, 0.070]) {
      const hole = new THREE.Path();
      roundedRect(hole, x, -0.055, 0.036, 0.104, 0.016);
      shape.holes.push(hole);
    }
    const rim = new THREE.ExtrudeGeometry(shape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 4,
      curveSegments: SEG.rimCurve,
    });
    rim.translate(0, 0, -0.012);
    // Smoothed across the corner radii, hard where a face meets an edge.
    add(creased(rim, 32), carbon, wheelSpin);

    // The faceplate: satin black, standing off the frame, everything mounted on it.
    const plate = roundedBlock(0.132, 0.172, 0.012, 0.012);
    plate.translate(0, -0.002, -0.020);
    add(plate, faceplate, wheelSpin);

    // Rubber grips over the two uprights, with a flash of the team's colour.
    for (const side of [-1, 1] as const) {
      const grip = new THREE.CylinderGeometry(0.022, 0.022, 0.112, SEG.round);
      grip.translate(side * GRIP_X, -0.004, 0);
      add(grip, rubberGrip, wheelSpin);
      const flash = roundedBlock(0.046, 0.010, 0.044, 0.004);
      flash.translate(side * GRIP_X, 0.059, 0);
      add(flash, accent, wheelSpin);
    }

    // Shift paddles, on the far side of the rim from the driver.
    for (const side of [-1, 1] as const) {
      const paddle = roundedBlock(0.015, 0.074, 0.052, 0.006);
      paddle.translate(side * 0.089, -0.005, 0.042);
      const p = add(paddle, carbon, wheelSpin);
      p.rotation.y = side * 0.22;
    }

    // The display, in a bezel, with the shift lights along its top edge.
    const bezel = roundedBlock(0.122, 0.078, 0.006, 0.006);
    bezel.translate(0, 0.034, -0.0275);
    add(bezel, rubberGrip, wheelSpin);
    const dashPlane = new THREE.PlaneGeometry(0.114, 0.070);
    dashPlane.rotateY(Math.PI);
    dashPlane.translate(0, 0.034, -0.0312);
    const dashMat = mat(new THREE.MeshBasicMaterial({ map: dash.texture, toneMapped: false }));
    add(dashPlane, dashMat, wheelSpin);

    // Push buttons: a dark collar and a coloured cap. The colours are how a
    // driver finds one, so they are bright and no two neighbours match.
    const caps = [0xe5342b, 0xf2c12e, 0x2f8fe8, 0x35b558, 0xf07c22, 0xe9ecef, 0x9a4fd0, 0x23b9b4]
      .map((c) => mat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, emissive: c, emissiveIntensity: 0.10 })));
    const disc = (r0: number, r1: number, h: number, x: number, y: number, z: number, m: THREE.Material): void => {
      const g = new THREE.CylinderGeometry(r1, r0, h, SEG.round);
      g.rotateX(-Math.PI / 2);
      g.translate(x, y, z - h / 2);
      add(g, m, wheelSpin);
    };
    const buttons: [number, number][] = [
      [0.052, -0.018], [-0.052, -0.018], [0.052, -0.040], [-0.052, -0.040],
      [0.090, 0.079], [-0.090, 0.079], [0.090, -0.079], [-0.090, -0.079],
    ];
    buttons.forEach(([x, y], i) => {
      const z = Math.abs(x) > 0.07 ? -0.017 : -0.025;
      disc(0.0098, 0.0092, 0.004, x, y, z, rubberGrip);
      disc(0.0072, 0.0066, 0.008, x, y, z, caps[i]);
    });
    // Rotary switches, each with the white line that shows where it is set.
    const pointer = caps[5];
    for (const [x, y, turn, r] of [[0, -0.030, 0.5, 0.0145], [0.028, -0.062, -0.7, 0.0125], [-0.028, -0.062, 0.2, 0.0125]] as const) {
      disc(r + 0.004, r + 0.0035, 0.003, x, y, -0.025, accent);
      disc(r, r * 0.86, 0.013, x, y, -0.025, rubberGrip);
      const tick = roundedBlock(0.0022, r * 0.9, 0.0012, 0.0005);
      tick.translate(0, r * 0.42, 0);
      tick.rotateZ(turn);
      tick.translate(x, y, -0.0385);
      add(tick, pointer, wheelSpin);
    }
  }

  // --- Hands --------------------------------------------------------------
  // Parented to the spin group: a driver's hands do not slide around the rim in
  // the ninety degrees of lock an F1 car has, so they turn with it.
  //
  // Built once for the right and MIRRORED for the left. See `handParts`.
  const forearms: THREE.Object3D[] = [];
  {
    const right = buildHandParts(COCKPIT_HAND);
    for (const side of [-1, 1] as const) {
      const hand = new THREE.Group();
      hand.position.set(side * HAND_X, HAND_Y, 0);
      wheelSpin.add(hand);
      forearms.push(hand);
      for (const part of right) {
        add(side > 0 ? part.geo : mirroredX(part.geo), part.accent ? cuffAccent : glove, hand);
      }
    }
  }

  // --- Arms ---------------------------------------------------------------
  //
  // "It looks like the hands are turning from the steering wheel but there is
  // blue lego hands on the cockpit makes it seems like the hands are detached."
  //
  // The arms were merged into the shared shell, which is geometry that cannot
  // move, so the gloves turned with the rim and the arms stayed where they
  // were. From outside the car that never showed. The driver's-eye camera puts
  // the player's own arms 0.3m from the lens across the bottom of the frame,
  // and there the mismatch is the loudest thing in the shot: at the fourteen
  // degrees of road-wheel lock a corner actually uses, a 3:1 rack swings each
  // grip through 42 degrees and 90mm, and the arm attached to nothing follows
  // none of it.
  //
  // So the shell's gloves are hidden for this one car (`onboardHidden`) and
  // these two chains take their place:
  //
  //  - the FOREARM is a child of the hand group, so it turns with the rim
  //    exactly as the glove does. This is not a cheat: a driver's forearm
  //    genuinely does rotate with the grip it is holding;
  //  - the UPPER ARM is a bone. Its shoulder end is fixed in the car and its
  //    elbow end is wherever the forearm has just put it, so it is re-aimed and
  //    re-stretched every frame. That is the one piece of articulation on the
  //    whole car and it is four triangles' worth of state.
  //
  // Cost: two meshes per side on ONE car — the same car that already pays for a
  // live dash and two mirror feeds. Nothing changes for the other twenty-one.
  const upperArms: { bone: THREE.Object3D; elbow: THREE.Object3D }[] = [];
  const armElbow = new THREE.Vector3();
  const armShoulder = new THREE.Vector3();
  {
    // Elbow, in the hand group's frame. The wrist is the hand group's own
    // origin, so the forearm runs from there back and inboard to the elbow;
    // taking the vector in CAR space and rotating it into wheel space by the
    // rake is what keeps the arm pointing at the driver rather than at the sky.
    const rake = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -WHEEL_TILT);
    const seg = Math.max(8, COCKPIT_HAND.radial);
    for (let i = 0; i < forearms.length; i++) {
      const side = i === 0 ? -1 : 1;
      const hand = forearms[i];
      const elbowCar = new THREE.Vector3(side * ARM_ELBOW[0], ARM_ELBOW[1], ARM_ELBOW[2]);
      const wristCar = new THREE.Vector3(side * ARM_WRIST[0], ARM_WRIST[1], ARM_WRIST[2]);
      const localElbow = elbowCar.sub(wristCar).applyQuaternion(rake);

      const elbow = new THREE.Object3D();
      elbow.position.copy(localElbow);
      hand.add(elbow);

      add(sleeve([0, 0, 0], localElbow.toArray(), FOREARM_R[1], FOREARM_R[0], side), suit, hand);

      // The upper arm: a unit-length taper along +z, so aiming it is a lookAt
      // and lengthening it is one scale.
      const bone = new THREE.Object3D();
      bone.position.set(side * ARM_SHOULDER[0], ARM_SHOULDER[1], ARM_SHOULDER[2]);
      root.add(bone);
      add(sleeve([0, 0, 0], [0, 0, 1], UPPER_ARM_R[0], UPPER_ARM_R[1], side), suit, bone);
      // Shoulder and elbow, so the two segments do not meet in a visible mitre.
      const cap = new THREE.SphereGeometry(UPPER_ARM_R[0], seg, 8);
      cap.translate(side * ARM_SHOULDER[0], ARM_SHOULDER[1], ARM_SHOULDER[2]);
      add(cap, suit);
      add(new THREE.SphereGeometry(FOREARM_R[0] * 0.96, seg, 8), suit, elbow);

      upperArms.push({ bone, elbow });
    }
  }

  // The halo, the roll hoop and the driver's own body are NOT built here. They
  // live on the shared shell (see CarModel), because they have to
  // be there for the outside views anyway, and two of anything in the same place
  // would z-fight. What the cockpit adds is only what nobody can see from
  // outside: a mirror that actually reflects, a wheel with a live dash, and the
  // hands on it.

  const dashRef = dash;

  // --- Live mirror feeds ---------------------------------------------------
  //
  // "The mirrors on the cars should actually be doing something. If a car is
  // behind you and is trying to pass you should be able to see it." An
  // environment-mapped pane cannot do that: the probe is a sky and a ground and
  // it has never heard of the other nineteen cars. The only thing that shows
  // traffic is a second render of the actual scene.
  //
  // Three things keep that affordable:
  //
  //  - ONE mirror per frame. They alternate, so each pane refreshes at half the
  //    frame rate. At 60fps that is 30Hz into a pane twenty-five pixels wide,
  //    which nobody can tell from 60, and the cost is one extra scene render
  //    per frame rather than two.
  //  - A SMALL, SHORT frustum. 256x96 is a thirty-seventh of the pixels of a
  //    1280x720 frame, and a 200m far plane frustum-culls most of the circuit
  //    before a draw call is issued.
  //  - NO SHADOW PASS. Shadow map regeneration is disabled around the mirror
  //    render, so it reuses the map the previous frame built. A shadow drawn
  //    one frame late, in a mirror, is not observable.
  //
  // Allocation is lazy, so the low tier and every session that never selects
  // the cockpit pay nothing.
  const mirrorTargets: THREE.WebGLRenderTarget[] = [];
  const mirrorCams: THREE.PerspectiveCamera[] = [];
  let mirrorTick = 0;
  const mDir = new THREE.Vector3();
  const mNormal = new THREE.Vector3();
  const mPos = new THREE.Vector3();
  const mLook = new THREE.Vector3();
  /** The renderer's own clear colour, saved and restored around the feed. */
  const mClear = new THREE.Color();

  const initMirrors = (): void => {
    for (let i = 0; i < mirrorPanes.length; i++) {
      const target = new THREE.WebGLRenderTarget(MIRROR_W, MIRROR_H, {
        // Half float, so a floodlight or a brake disc in the mirror carries the
        // same radiance it does everywhere else and reaches the bloom pass as
        // something above white rather than clipped to it.
        type: THREE.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false,
      });
      // A mirror reverses handedness, and a camera pointed backwards does not.
      // Flipping u is the whole of the difference between a mirror and a
      // reversing camera, and getting it wrong sends a car that is passing on
      // the left to the right of the pane.
      target.texture.wrapS = THREE.ClampToEdgeWrapping;
      target.texture.repeat.x = -1;
      target.texture.offset.x = 1;
      mirrorTargets.push(target);

      const cam = new THREE.PerspectiveCamera(MIRROR_FOV, MIRROR_W / MIRROR_H, 0.3, MIRROR_FAR);
      mirrorCams.push(cam);

      // The pane stops being a reflective swatch and becomes a screen. Basic,
      // not standard: the feed is already a fully lit render of the world and
      // lighting it a second time would be wrong twice over.
      const m = mat(new THREE.MeshBasicMaterial({ map: target.texture }));
      mirrorPanes[i].material = m;
    }
  };

  return {
    root,
    renderMirrors(renderer, scene, eye, stride): void {
      if (!root.visible) return;
      if (mirrorTargets.length === 0) initMirrors();

      // Skipped frames still leave the last feed on the pane, so a mirror that
      // is only redrawn every third frame shows a slightly stale car rather
      // than an empty one.
      const tick = mirrorTick++;
      if (stride > 1 && tick % stride !== 0) return;
      const i = Math.floor(tick / Math.max(1, stride)) % mirrorPanes.length;
      const pane = mirrorPanes[i];
      pane.updateWorldMatrix(true, false);
      pane.getWorldPosition(mPos);
      mNormal.copy(mirrorNormals[i]).transformDirection(root.matrixWorld);

      // Reflect the eye's line of sight about the mirror plane. A car mirror is
      // not a portal: what it shows is where a ray from your eye goes after it
      // bounces, and that is a different direction from "backwards" by however
      // much the pane is toed in.
      mDir.copy(mPos).sub(eye.position).normalize();
      mDir.addScaledVector(mNormal, -2 * mDir.dot(mNormal));
      mLook.copy(mPos).add(mDir);

      const cam = mirrorCams[i];
      cam.position.copy(mPos);
      cam.up.set(0, 1, 0);
      cam.lookAt(mLook);
      cam.updateMatrixWorld();

      // Both panes come out, not just this one: the other is textured with a
      // render target of its own and sampling one while writing the other is
      // fine, but sampling THIS one while writing it is undefined.
      for (const p of mirrorPanes) p.visible = false;
      const prevTarget = renderer.getRenderTarget();
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      const prevAlpha = renderer.getClearAlpha();
      renderer.getClearColor(mClear);

      // THE SKY IS NOT IN THIS FRUSTUM, AND THAT IS WHY EVERY MIRROR EVER
      // PHOTOGRAPHED IN THIS PROJECT HAS HAD A BLACK RECTANGLE FOR A SKY.
      //
      // The sky is a dome of radius 3600 parented to nothing and dropped onto
      // the main camera each frame (`Renderer.buildSky`, and the
      // `sky.position.copy(cam.position)` in the frame loop). A mirror's far
      // plane is `MIRROR_FAR` — 120, and 200 before that — so every triangle of
      // the dome is beyond it and clipped away. What is left is the renderer's
      // clear colour, which is 0x0a0c10: near black. So the top half of both
      // panes, which is where a mirror aimed slightly down at the road puts the
      // sky, has been solid black in daylight for as long as the feed has
      // existed.
      //
      // That single fact does more to make a mirror read as dead than anything
      // else in this file, and none of the previous passes could have found it,
      // because every one of them was checking whether the feed CONTAINED
      // anything. It did. It was a strip of road under a black void.
      //
      // Clearing to the scene's fog colour instead is exact rather than
      // approximate: the fog colour is chosen to match the horizon (see
      // `Renderer.applyAmbience`), and at 120m the fog has already carried
      // everything in the pane most of the way to it. So the background is not
      // a stand-in for the sky — it is the same haze the far end of the pane is
      // already fading into, with no seam where the two meet. It costs two
      // state changes and no draw calls, and it is right at night as well,
      // where the fog colour is dark because the sky is.
      const fog = scene.fog as { color?: THREE.Color } | null;
      if (fog?.color) renderer.setClearColor(fog.color, 1);

      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mirrorTargets[i]);
      renderer.render(scene, cam);
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setClearColor(mClear, prevAlpha);
      for (const p of mirrorPanes) p.visible = true;
    },
    mirrorTarget(side): THREE.WebGLRenderTarget | null {
      // `mirrorPanes` is built over `[-1, 1]`, so index 0 is the pane on the
      // car's local -x.
      return mirrorTargets[side > 0 ? 1 : 0] ?? null;
    },
    setVisible(v: boolean): void {
      if (root.visible !== v) root.visible = v;
    },
    update(state: CockpitState): void {
      if (!root.visible) return;
      // 3:1 rack, signed to match the road wheels.
      //
      // The road wheels take `rotation.y = -steer`, which points them at a
      // heading of (car heading - steer): a positive steer input is a RIGHT
      // turn. The wheel's own +z axis points at the nose, so the driver is
      // looking down it, and a positive rotation about it carries the rim's
      // twelve o'clock to the driver's right. Same sign, therefore, as the
      // steer input itself.
      wheelSpin.rotation.z = state.steerRad * RACK_RATIO;
      // The upper arms follow the elbows the rim has just moved. The matrices
      // are refreshed here rather than left to the renderer's own pass, because
      // the elbows hang off `wheelSpin` and would otherwise be one frame stale —
      // which shows on screen as the arms lagging the hands while turning.
      root.updateMatrixWorld(true);
      for (const { bone, elbow } of upperArms) {
        elbow.getWorldPosition(armElbow);
        bone.getWorldPosition(armShoulder);
        // `Object3D.lookAt` points +z at the target for anything that is not a
        // camera, and the segment is built along +z from 0 to 1, so aiming it is
        // the lookAt and lengthening it is the one scale.
        bone.lookAt(armElbow);
        bone.scale.set(1, 1, Math.max(1e-3, armShoulder.distanceTo(armElbow)));
      }
      dashRef.update(state);
    },
    dispose(): void {
      for (const g of owned) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of mirrorTargets) t.dispose();
      mirrorTargets.length = 0;
      dashRef.dispose();
    },
  };
}
