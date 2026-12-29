import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildDriverArms, reachFor, reachToward, resting, type Pressed, type Reach } from './DriverArms';
import { loft, section, strut } from './Loft';
import { buildWheelShapes, plainPart, wheelMaterial, type WheelDetail } from './SteeringWheel';
import { PADDLE_HINGE } from './WheelLayout';
import { WheelScreen, type ScreenState } from './WheelScreen';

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
 * Coordinates: +x to the driver's left, +y up, +z toward the nose. The origin is the contact
 * patch plane at the centre of the car.
 *
 * The coarse wheel, gloves and shoulders every other camera sees are part of the
 * sculpted car (`CarModel`); this is the reverse view, of one car, from one seat.
 */

/**
 * Where the cockpit camera sits, car-local. The camera is put exactly here.
 *
 * Just over the crown of the helmet. The line from here past the brow of it (y 0.904,
 * z 0.33) reaches the bottom of the steering wheel and no lower, so the whole wheel and
 * both hands are in the picture and the helmet is only a crescent along the foot of it.
 * From further back, on the roll hoop, the helmet hides the wheel altogether.
 * `npm run probe:framing` projects the halo, helmet, wheel and mirrors through
 * the real rig on every circuit and says where each lands.
 */
export const EYE_X = 0;
export const EYE_Y = 1.140;
export const EYE_Z = 0.125;

/** Downward tilt of the cockpit camera, radians: the horizon a third of the way down, as onboards carry it. */
export const EYE_PITCH = 0.182;

/**
 * The DRIVER'S OWN EYE, car-local. A different camera from `EYE_*` above.
 *
 * Behind the visor, where the eye is; the helmet and the headrest are left out of the shell
 * for this one view (`fromInside` in CarModel). The halo's crown is just overhead, the wheel's top edge ten degrees
 * below, and the road is between them. It cannot come further forward: the mirrors
 * would leave the sides of a 16:9 picture.
 */
export const DRIVER_EYE_X = 0;
export const DRIVER_EYE_Y = 0.830;
export const DRIVER_EYE_Z = 0.210;

/**
 * Downward tilt of the driver's-eye camera, radians. Nearly level: a driver's head is held
 * level and their eyes do the looking down, so the horizon sits just above the middle.
 */
export const DRIVER_EYE_PITCH = 0.020;

/**
 * Centre of the steering wheel, car-local, and its rake.
 *
 * `tools/cockpit/driver.py` and `tools/car/driver.py` have copies: the hands are sculpted to it.
 */
export const WHEEL_X = 0;
export const WHEEL_Y = 0.632;
export const WHEEL_Z = 0.800;
/** Rake of the wheel: its face looks up the column at the driver's eye. */
export const WHEEL_TILT = 0.26;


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
export const MIRROR_TARGET_X = 3.0;
export const MIRROR_TARGET_Y = 0.85;
export const MIRROR_TARGET_Z = -25;

/**
 * The eye a mirror is AIMED for, car-local.
 *
 * A pane has one angle and three cameras look into it, so it is aimed for a point midway
 * between the driver's eye and the camera over the helmet. That leaves the driver 10 degrees
 * off the piece of road the mirror is for, that camera 8 and the T-cam 12; `probe:framing`
 * prints the angle per mode, on every circuit.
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

export interface CockpitState extends ScreenState {
  /** Road-wheel angle in radians. The rim turns by RACK_RATIO times this. */
  steerRad: number;
  /** What the car is shaking with: a kerb, a rough patch. 0..1. */
  buzz?: number;
}

/** The wheel's centre and the axis it turns about, for the hands. */
export const WHEEL = {
  centre: new THREE.Vector3(WHEEL_X, WHEEL_Y, WHEEL_Z),
  axis: new THREE.Vector3(0, -Math.sin(WHEEL_TILT), Math.cos(WHEEL_TILT)),
};
/** How far a paddle is pulled, so long after the start of it: quick in, quick out. */
const pulled = (t: number): number => t < 0.04 ? t / 0.04 : t < 0.10 ? 1 : t < 0.20 ? 1 - (t - 0.10) / 0.10 : 0;

/** One press of a button, seconds from the start of it: over it, on it, off it, and away. */
const OVER_S = 0.12, ON_S = 0.24, OFF_S = 0.31;

/** Which buttons a driver has touched, worked out from what they do, and where each thumb is because of it. */
class Thumbs {
  readonly left = resting();
  readonly right = resting();
  private readonly hands = [{ now: this.left, word: null as Pressed | null, t: 9, next: null as Pressed | null },
    { now: this.right, word: null as Pressed | null, t: 9, next: null as Pressed | null }];
  private readonly poses = new Map<string, Reach>();
  private readonly rest = resting();
  private was: { mode: string; bias: number; x: boolean; limiter: boolean } | null = null;

  press(word: Pressed): void {
    const hand = this.hands[LEFT_THUMB.has(word) ? 0 : 1];
    // The same button again: from just over it, not from the grip. Another: once this one is down.
    if (hand.word === word && hand.t < 0.7) hand.t = hand.t < OVER_S ? hand.t : OVER_S * 0.55;
    else if (hand.t < ON_S) hand.next = word;
    else { hand.word = word; hand.t = 0; }
  }

  /** What has changed since the last frame, as the button that changes it. */
  watch(s: ScreenState): void {
    const d = s.data;
    if (!d) return;
    const now = { mode: d.ersMode, bias: d.brakeBias, x: s.drsOpen, limiter: d.alert === 'pit-limiter' };
    const { was } = this;
    this.was = now;
    if (!was) return;
    // Full power is a button held down, unless it was reached the long way round, one mode at a time.
    if (now.mode !== was.mode) {
      if (now.mode === 'overtake') this.press(was.mode === 'push' ? 'ERS' : 'OT');
      else if (was.mode !== 'overtake' || now.mode === 'harvest') this.press('ERS');
    }
    if (Math.abs(now.bias - was.bias) > 1e-4) this.press(now.bias > was.bias ? '+1' : '−1');
    if (now.x && !was.x) this.press('X·Z');
    if (now.limiter !== was.limiter) this.press('PIT');
  }

  /** Nobody was looking: what changed meanwhile is not news. */
  forget(): void { this.was = null; }

  update(dt: number, wheel: typeof WHEEL): void {
    for (const h of this.hands) {
      h.t += dt;
      if (h.next && h.t >= ON_S) { h.word = h.next; h.next = null; h.t = 0; }
      const to = !h.word || h.t > OFF_S ? this.rest : this.pose(wheel, h.word, h.t >= OVER_S && h.t < ON_S);
      // Quick on to the button, a little slower home.
      reachToward(h.now, to, 1 - Math.exp(-dt * (to === this.rest ? 15 : 30)));
    }
  }

  private pose(wheel: typeof WHEEL, word: Pressed, down: boolean): Reach {
    const key = word + down;
    let p = this.poses.get(key);
    if (!p) this.poses.set(key, p = reachFor(wheel, word, down));
    return p;
  }
}
const LEFT_THUMB: ReadonlySet<Pressed> = new Set<Pressed>(['−1', 'BOX', 'OK', 'X·Z']);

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
  /** A thumb goes to a button that nothing on the car would show: the radio, a call answered. */
  press(word: Pressed): void;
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
// Assembly
// ===========================================================================

/**
 * Builds the cockpit furniture for one car.
 *
 * @param accentColour the team's accent, used for the glove cuffs and the wheel
 *                     grip flashes so the view is liveried like the car is.
 */
export function buildCockpit(accentColour: number, suitColour: number, detail: WheelDetail = 'high'): CockpitVisual {
  const root = new THREE.Group();
  root.name = 'cockpit';
  root.visible = false;
  // Never let the cockpit cast shadows onto the road: it is inches from the
  // camera and would produce a large, obviously wrong smear on the track.
  root.matrixAutoUpdate = true;

  const owned: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = root): THREE.Mesh => {
    const m = new THREE.Mesh(geo, material);
    owned.push(geo);
    m.castShadow = false;
    // The halo and the cockpit sides shade it, which is most of what says it is down in there.
    m.receiveShadow = detail === 'high';
    parent.add(m);
    return m;
  };

  // --- Mirrors ------------------------------------------------------------
  // The housing is part of the shell, because every car needs one. What only the
  // driver needs is the reflection. Until the first feed arrives the glass is a
  // plain mirror of the sky.
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: 0xc8d2e0, metalness: 1.0, roughness: 0.045, envMapIntensity: 2.4 });
  const paint = wheelMaterial(detail, accentColour);
  materials.push(mirrorGlass);
  const mirrorPanes: THREE.Mesh[] = [];
  const mirrorNormals = ([-1, 1] as const).map((side) => mirrorPaneBasis(side).normal);
  const still: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const g = add(mirrorGlassGeometry(), mirrorGlass);
    const basis = mirrorPaneBasis(side);
    g.position.copy(basis.position);
    g.quaternion.copy(basis.quaternion);
    mirrorPanes.push(g);
    still.push(plainPart(mirrorFrameGeometry().applyQuaternion(basis.quaternion).translate(basis.position.x, basis.position.y, basis.position.z), 'frame'));
  }

  // --- What does not move: the mirrors' frames, the bulkhead and the column ---
  still.push(plainPart(loft([
    section(0.940, 0.185, 0.585, 0.640, 0.45),
    section(1.000, 0.180, 0.585, 0.645, 0.42),
    section(1.060, 0.150, 0.590, 0.640, 0.55),
  ], 24, true, 0.04), 'weave'));
  still.push(plainPart(strut(0, WHEEL_Y - 0.016, WHEEL_Z + 0.055, 0, 0.606, 0.99, 0.024), 'dark'));
  const stillGeo = mergeGeometries(still, false);
  for (const g of still) g.dispose();
  add(stillGeo, paint.material);

  // --- Steering wheel -----------------------------------------------------
  // `wheelPivot` holds the position and rake; `wheelSpin` is the only thing that turns
  // with the steering, so the rake never gets into the steering axis.
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(WHEEL_X, WHEEL_Y, WHEEL_Z);
  wheelPivot.rotation.x = WHEEL_TILT;
  root.add(wheelPivot);
  const wheelSpin = new THREE.Group();
  wheelPivot.add(wheelSpin);

  const shapes = buildWheelShapes(detail);
  add(shapes.body, paint.material, wheelSpin);
  // The driver's left is the car's +x.
  const paddles = shapes.paddles.map((g, i) => {
    const m = add(g, paint.material, wheelSpin);
    m.position.set((i ? -1 : 1) * PADDLE_HINGE.x / 1000, PADDLE_HINGE.y / 1000, -PADDLE_HINGE.z / 1000);
    return m;
  });
  const screen = new WheelScreen();
  // Glass over a lit panel: black, and it still shows a little of the sky.
  const glass = new THREE.MeshStandardMaterial({
    color: 0x040506, roughness: 0.22, metalness: 0, envMapIntensity: 0.35,
    emissive: 0xffffff, emissiveMap: screen.texture, emissiveIntensity: 1.1,
  });
  materials.push(glass);
  add(shapes.lit, glass, wheelSpin);

  const arms = buildDriverArms(detail, WHEEL, suitColour, accentColour, root);
  arms.mesh.receiveShadow = detail === 'high';
  /** The gear last seen, and how long ago each paddle was pulled, seconds: left down, right up. */
  let gear = 0, last = performance.now();
  const since = [9, 9];
  const thumbs = new Thumbs();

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
  const mirrorFeeds: THREE.MeshBasicMaterial[] = [];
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
      const m = new THREE.MeshBasicMaterial({ map: target.texture });
      materials.push(m);
      mirrorFeeds.push(m);
    }
  };

  return {
    root,
    press: (word) => { if (root.visible) thumbs.press(word); },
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

      // Sampling a pane's picture while writing it is undefined, so the panes come out; and
      // with them the wheel and the arms, which nobody could make out in a mirror this size.
      root.visible = false;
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
      root.visible = true;
      // Only now: a pane with an empty feed is a black one.
      pane.material = mirrorFeeds[i];
    },
    mirrorTarget(side): THREE.WebGLRenderTarget | null {
      // `mirrorPanes` is built over `[-1, 1]`, so index 0 is the pane on the
      // car's local -x.
      return mirrorTargets[side > 0 ? 1 : 0] ?? null;
    },
    setVisible(v: boolean): void {
      if (root.visible === v) return;
      root.visible = v;
      thumbs.forget();
    },
    update(state: CockpitState): void {
      if (!root.visible) return;
      // A positive steer is a right turn, and so is a positive turn about the wheel's +z,
      // which points away from the driver.
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      thumbs.watch(state);
      thumbs.update(dt, WHEEL);
      const next = state.gearLabel === 'R' ? -1 : Number(state.gearLabel) || 0;
      if (next !== gear) { since[next > gear ? 1 : 0] = 0; gear = next; }
      const pull = since.map((t, i) => { since[i] = t + dt; return pulled(t); });
      paddles.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * 0.10 * pull[i]; });
      // A kerb comes up through the column into the hands and elbows. Under a degree.
      const buzz = Math.min(1, state.buzz ?? 0), shiver = buzz * (Math.sin(now * 0.157) + 0.6 * Math.sin(now * 0.263 + 1));
      const angle = state.steerRad * RACK_RATIO + shiver * 0.007;
      wheelSpin.rotation.z = angle;
      arms.update(angle, pull[0], pull[1], shiver * 0.0018, thumbs.left, thumbs.right);
      screen.update(state);
    },
    dispose(): void {
      for (const g of owned) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of mirrorTargets) t.dispose();
      mirrorTargets.length = 0;
      screen.dispose();
      paint.dispose();
      arms.dispose();
    },
  };
}
