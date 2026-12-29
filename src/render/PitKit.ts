import * as THREE from 'three';
import { PartsBin, chamferBox, chamferCylinder, trussGeometry } from './ChamferKit';
import { WHEEL_AT, TYRE_RADIUS_M, looseWheel, type CarTier } from './CarMesh';
import { sidewallMaterial, wheelMaterial } from './TyreTexture';
import type { CompoundId } from '../data/tires';

/**
 * What the crew work with: the guns and their hoses, the two jacks, the wheels
 * off the car, and the gantry over the box with the light on it.
 */

// --- The gun -----------------------------------------------------------------
//
// Its mouth is at the origin and it points along +z, at the nut.

/** The pistol grip under its tail: where the fist is, and which way the thumb lies. */
export const GUN_GRIP = { at: new THREE.Vector3(0, -0.118, -0.285), thumb: new THREE.Vector3(0, 1, 0.22).normalize() };
/** The hoop over its back, across it: the other hand. */
export const GUN_HOOP = { at: new THREE.Vector3(0, 0.122, -0.185) };
/** Where the air goes in. */
export const GUN_AIR = new THREE.Vector3(0, -0.20, -0.315);
/** From the hub to the mouth of a gun that is on its nut, metres out along the axle. */
export const NUT_AT = { front: 0.098, rear: 0.153 };

const grey = (k: number): THREE.Color => new THREE.Color(k, k, k);

export function gunGeometry(fine: boolean): THREE.BufferGeometry {
  const bin = new PartsBin();
  const n = fine ? 28 : 12;
  const turned = (profile: [number, number][], colour: THREE.Color): void => {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n).toNonIndexed();
    g.deleteAttribute('uv');
    bin.addAt(g, colour, new THREE.Matrix4().makeRotationX(Math.PI / 2));
    g.dispose();
  };
  // Socket: open at the mouth, so the nut goes into it.
  turned([[0.040, -0.050], [0.040, 0], [0.046, 0.003], [0.053, -0.004], [0.053, -0.062], [0.046, -0.074], [0.040, -0.110], [0.040, -0.120]], grey(0.34));
  // Gearbox, barrel and tail.
  turned([[0.044, -0.112], [0.062, -0.120], [0.066, -0.132], [0.066, -0.168], [0.062, -0.176]], grey(0.62));
  turned([[0.060, -0.172], [0.063, -0.180], [0.063, -0.262], [0.060, -0.268]], grey(0.075));
  turned([[0.0635, -0.205], [0.0655, -0.208], [0.0655, -0.222], [0.0635, -0.225]], new THREE.Color(0.75, 0.10, 0.04));
  turned([[0.061, -0.262], [0.066, -0.270], [0.066, -0.318], [0.056, -0.338], [0.030, -0.346], [0, -0.346]], grey(0.30));
  // The grip, its trigger and the plug the hose goes in.
  const tilt = new THREE.Matrix4().makeRotationX(0.21);
  const at = (x: number, y: number, z: number): THREE.Matrix4 => tilt.clone().setPosition(x, y, z);
  const grip = chamferCylinder(0.021, 0.135, fine ? 14 : 8, 0.006); bin.addAt(grip, grey(0.045), at(0, -0.118, -0.285)); grip.dispose();
  const boss = chamferBox(0.052, 0.040, 0.075, 0.012); bin.add(boss, grey(0.16), 0, -0.060, -0.280); boss.dispose();
  const trigger = chamferBox(0.014, 0.040, 0.014, 0.004); bin.add(trigger, new THREE.Color(0.65, 0.06, 0.03), 0, -0.098, -0.250); trigger.dispose();
  const plug = chamferCylinder(0.017, 0.045, fine ? 12 : 6, 0.004); bin.addAt(plug, grey(0.5), at(0, -0.196, -0.305)); plug.dispose();
  // The hoop.
  const hoop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.056, 0.030, -0.185), new THREE.Vector3(-0.082, 0.075, -0.185), new THREE.Vector3(-0.062, 0.117, -0.185),
    new THREE.Vector3(0, 0.122, -0.185), new THREE.Vector3(0.062, 0.117, -0.185), new THREE.Vector3(0.082, 0.075, -0.185), new THREE.Vector3(0.056, 0.030, -0.185),
  ]);
  const tube = new THREE.TubeGeometry(hoop, fine ? 28 : 10, 0.0135, fine ? 10 : 5).toNonIndexed(); tube.deleteAttribute('uv');
  bin.addRaw(tube, grey(0.05));
  return bin.merge()!;
}

// --- The hoses -----------------------------------------------------------------

const HOSE_R = 0.0125;

/** Air lines, drawn afresh each frame between a point on the gantry and a gun. */
export class Hoses {
  readonly mesh: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly nor: Float32Array;
  private readonly geo = new THREE.BufferGeometry();

  constructor(n: number, private readonly steps: number, private readonly round: number, material: THREE.Material) {
    const ring = round, count = n * (steps + 1) * ring;
    this.pos = new Float32Array(count * 3); this.nor = new Float32Array(count * 3);
    const index: number[] = [];
    for (let h = 0; h < n; h++) for (let i = 0; i < steps; i++) for (let k = 0; k < ring; k++) {
      const a = (h * (steps + 1) + i) * ring + k, b = (h * (steps + 1) + i) * ring + (k + 1) % ring;
      index.push(a, a + ring, b, b, a + ring, b + ring);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(index);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** From `a`, straight down out of the gantry, to `b`, which it leaves along `out`. */
  set(i: number, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3): void {
    const { steps, round, pos, nor } = this;
    const drop = Math.max(0.5, (a.y - b.y) * 0.62);
    _p1.copy(a); _p1.y -= drop;
    _p2.copy(b).addScaledVector(out, 0.42); _p2.y -= 0.16;
    let o = i * (steps + 1) * round * 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t;
      _c.set(0, 0, 0).addScaledVector(a, c0).addScaledVector(_p1, c1).addScaledVector(_p2, c2).addScaledVector(b, c3);
      _t.set(0, 0, 0).addScaledVector(a, -u * u).addScaledVector(_p1, u * u - 2 * u * t).addScaledVector(_p2, 2 * u * t - t * t).addScaledVector(b, t * t).normalize();
      _u.set(0.3, 0.1, 0.95).addScaledVector(_t, -(0.3 * _t.x + 0.1 * _t.y + 0.95 * _t.z)).normalize();
      _w.crossVectors(_t, _u);
      for (let k = 0; k < round; k++) {
        const f = (k / round) * Math.PI * 2, x = Math.cos(f), y = Math.sin(f);
        const nx = _u.x * x + _w.x * y, ny = _u.y * x + _w.y * y, nz = _u.z * x + _w.z * y;
        pos[o] = _c.x + nx * HOSE_R; pos[o + 1] = _c.y + ny * HOSE_R; pos[o + 2] = _c.z + nz * HOSE_R;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
        o += 3;
      }
    }
  }
  done(): void { this.geo.getAttribute('position').needsUpdate = true; this.geo.getAttribute('normal').needsUpdate = true; }
  dispose(): void { this.geo.dispose(); }
}
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();

// --- The jacks -----------------------------------------------------------------

/**
 * One lever on a little trolley. The short arm is under the car, the long one is
 * in somebody's hands, and pushing one down lifts the other.
 */
export interface JackPlan {
  /** Height of the axle it turns about, and the length of the lifting arm. */
  pivotY: number; arm: number;
  /** Angle between the arm and the handle, less a straight line. */
  crank: number;
  /** Where it lifts: along the car from the middle, and the height of the car's underside there. */
  z: number; underside: number;
  /** +1 when the operator stands ahead of the car. */
  dir: 1 | -1;
}
export const FRONT_JACK: JackPlan = { pivotY: 0.075, arm: 0.24, crank: 1.20, z: 2.90, underside: 0.118, dir: 1 };
export const REAR_JACK: JackPlan = { pivotY: 0.20, arm: 0.27, crank: 1.25, z: -2.26, underside: 0.252, dir: -1 };
export const JACK_HANDLE_M = 1.18;
/** Half the width of the bar at the end of the handle. */
const BAR_HALF = 0.25;
/** Where on that bar the hands are. */
export const JACK_HANDS_M = 0.17;

/** The lever, about its axle: the lifting arm towards -z, the handle up and towards +z. */
export function jackLever(plan: JackPlan, fine: boolean): THREE.BufferGeometry {
  const bin = new PartsBin();
  const n = fine ? 16 : 8;
  const steel = new THREE.Color(0.70, 0.71, 0.72), black = grey(0.05);
  for (const s of [-1, 1]) {
    const arm = chamferBox(0.022, 0.048, plan.arm + 0.03, 0.007); bin.add(arm, steel, s * 0.085, 0, -plan.arm / 2); arm.dispose();
  }
  const cradle = chamferBox(0.30, 0.030, 0.075, 0.010); bin.add(cradle, steel, 0, -0.012, -plan.arm); cradle.dispose();
  const pad = chamferBox(0.27, 0.018, 0.065, 0.006); bin.add(pad, black, 0, 0.010, -plan.arm); pad.dispose();
  const axle = chamferCylinder(0.024, 0.24, n, 0.004); bin.addAt(axle, grey(0.4), new THREE.Matrix4().makeRotationZ(Math.PI / 2)); axle.dispose();
  // The handle: two tubes that run together into one, and the bar across the top.
  const up = new THREE.Matrix4().makeRotationX(Math.PI / 2 - plan.crank);
  const H = JACK_HANDLE_M;
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, colour: THREE.Color): void => {
    const d = b.clone().sub(a), g = chamferCylinder(r, d.length(), n, 0.004);
    bin.addAt(g, colour, up.clone().multiply(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))));
    g.dispose();
  };
  for (const s of [-1, 1]) tube(new THREE.Vector3(s * 0.085, 0, 0), new THREE.Vector3(s * 0.020, H * 0.55, 0), 0.016, steel);
  tube(new THREE.Vector3(0, H * 0.50, 0), new THREE.Vector3(0, H, 0), 0.022, steel);
  tube(new THREE.Vector3(-0.055, H * 0.30, 0), new THREE.Vector3(0.055, H * 0.30, 0), 0.012, steel);
  tube(new THREE.Vector3(-BAR_HALF, H, 0), new THREE.Vector3(BAR_HALF, H, 0), 0.0175, black);
  return bin.merge()!;
}

/** What the axle stands on: two cheeks, two wheels. */
export function jackBase(plan: JackPlan, fine: boolean): THREE.BufferGeometry {
  const bin = new PartsBin();
  const n = fine ? 20 : 10, r = Math.min(0.065, plan.pivotY);
  const tyre = chamferCylinder(r, 0.035, n, 0.008), hub = chamferCylinder(r * 0.55, 0.040, n, 0.004);
  for (const s of [-1, 1]) {
    const side = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.145, r - plan.pivotY, 0.02);
    bin.addAt(tyre, grey(0.04), side); bin.addAt(hub, grey(0.55), side);
    if (plan.pivotY > 0.1) { const cheek = chamferBox(0.016, plan.pivotY - 0.03, 0.09, 0.005); bin.add(cheek, grey(0.6), s * 0.115, -plan.pivotY / 2 + 0.02, 0.01); cheek.dispose(); }
  }
  tyre.dispose(); hub.dispose();
  const bar = chamferCylinder(0.012, 0.29, n, 0.003); bin.addAt(bar, grey(0.5), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, r - plan.pivotY, 0.02)); bar.dispose();
  return bin.merge()!;
}

/** How far the lever is turned when its pad is `lift` above the car's underside at rest. */
export const jackAngle = (plan: JackPlan, lift: number): number =>
  Math.asin(Math.max(-0.95, Math.min(0.95, (plan.underside - 0.019 + lift - plan.pivotY) / plan.arm)));

// --- A driver for the wing --------------------------------------------------------

/** A long-nosed driver for the front flap. The tip is the origin and it points along +z. */
export const DRIVER_GRIP = { at: new THREE.Vector3(0, -0.075, -0.40), thumb: new THREE.Vector3(0, 1, 0.15).normalize() };
export function driverGeometry(fine: boolean): THREE.BufferGeometry {
  const bin = new PartsBin();
  const n = fine ? 14 : 8, lie = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const shaft = chamferCylinder(0.007, 0.30, n, 0.002); bin.addAt(shaft, grey(0.7), lie.clone().setPosition(0, 0, -0.15)); shaft.dispose();
  const body = chamferCylinder(0.030, 0.17, n, 0.010); bin.addAt(body, new THREE.Color(0.55, 0.42, 0.02), lie.clone().setPosition(0, 0, -0.37)); body.dispose();
  const grip = chamferCylinder(0.018, 0.11, n, 0.005); bin.add(grip, grey(0.05), 0, -0.075, -0.40); grip.dispose();
  const cell = chamferBox(0.055, 0.045, 0.085, 0.010); bin.add(cell, grey(0.07), 0, -0.145, -0.39); cell.dispose();
  return bin.merge()!;
}

// --- Loose wheels ------------------------------------------------------------------

/**
 * Eight of them: the four coming off, corner by corner, and the four going on.
 * They are the car's own wheels, so that nothing changes as one is taken off.
 */
export class LooseWheels {
  readonly root = new THREE.Group();
  readonly wheels: THREE.Group[] = [];
  private readonly worn = new Map<CompoundId, THREE.MeshStandardMaterial>();
  private readonly fitted: (CompoundId | null)[] = [null, null];
  private readonly px: number;

  constructor(quality: CarTier) {
    this.px = looseWheel(false, quality).px;
    for (let i = 0; i < 8; i++) {
      const rear = i % 4 > 1, { wheel, band } = looseWheel(rear, quality);
      const g = new THREE.Group();
      const tyre = new THREE.Mesh(wheel), ring = new THREE.Mesh(band);
      tyre.castShadow = true; tyre.receiveShadow = true;
      g.add(tyre, ring);
      // The detailed face is on +x; the other side of the car wears it turned round.
      if (i % 2) tyre.rotation.y = Math.PI;
      g.visible = false;
      this.wheels.push(g); this.root.add(g);
    }
    this.wear('medium', 'medium');
  }

  /** What is coming off and what is going on. */
  wear(old: CompoundId, fresh: CompoundId): void {
    if (this.fitted[0] === old && this.fitted[1] === fresh) return;
    this.fitted[0] = old; this.fitted[1] = fresh;
    for (let i = 0; i < 8; i++) {
      const [tyre, ring] = this.wheels[i].children as THREE.Mesh[];
      tyre.material = i < 4 ? this.wornMaterial(old) : wheelMaterial(fresh, this.px);
      ring.material = sidewallMaterial(i < 4 ? old : fresh);
    }
  }

  /** Twenty laps old: the shine gone off the tread, and picked-up rubber on it. */
  private wornMaterial(id: CompoundId): THREE.MeshStandardMaterial {
    let m = this.worn.get(id);
    if (!m) {
      m = wheelMaterial(id, this.px).clone();
      m.color.setRGB(1.55, 1.47, 1.40);
      m.envMapIntensity = 0.55;
      m.normalScale.multiplyScalar(1.8);
      this.worn.set(id, m);
    }
    return m;
  }

  dispose(): void { for (const m of this.worn.values()) m.dispose(); }
}

// --- The gantry ----------------------------------------------------------------------

export const GANTRY_Y = 3.22;
/** Where the hoses come down, out from the middle of the box and along it. */
export const HOSE_DROP = { x: 2.05, front: 1.55, rear: -1.95 };
/** The light, ahead of the driver and to the garage side, clear of a camera behind the car. */
export const LIGHT_AT = new THREE.Vector3(0.95, 2.10, 4.30);

/**
 * Two beams out of the garage over the car, a rail down each side to hang the
 * air lines from, and an arm to the light. The garage is towards +x, or towards
 * -x when `side` is -1.
 */
export function gantryGeometry(reachM: number, accent: THREE.ColorRepresentation, side = 1): THREE.BufferGeometry {
  const bin = new PartsBin();
  const dark = grey(0.055), far = -HOSE_DROP.x - 0.12;
  const part = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, x: number, y: number, z: number, turned = false): void => {
    const m = turned ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4();
    bin.addAt(g, c, m.setPosition(x * side, y, z)); g.dispose();
  };
  // Every garage has two of these over the lane, so what is thin and high up is a plain bar.
  const bar = (w: number, h: number, d: number): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); return g; };
  for (const z of [HOSE_DROP.front, HOSE_DROP.rear]) {
    const beam = trussGeometry(reachM - far, 0.5, 0.52).toNonIndexed().scale(1, 0.44, 0.44); beam.deleteAttribute('uv');
    part(beam, dark, (far + reachM) / 2, GANTRY_Y, z);
    part(chamferBox(0.03, 0.24, 0.24, 0.01), accent, far - 0.02, GANTRY_Y, z);
    // Up to the canopy.
    for (const x of [-0.9, 1.6]) part(bar(0.05, 1.95, 0.05), dark, x, GANTRY_Y + 1.02, z);
    for (const x of [-HOSE_DROP.x, HOSE_DROP.x]) {
      // The balancer each gun hangs from.
      part(chamferCylinder(0.095, 0.07, 12, 0.012), accent, x, GANTRY_Y - 0.27, z, true);
      part(bar(0.03, 0.10, 0.05), dark, x, GANTRY_Y - 0.20, z);
    }
  }
  for (const x of [-HOSE_DROP.x, HOSE_DROP.x]) part(bar(0.07, 0.09, HOSE_DROP.front - HOSE_DROP.rear + 0.7), dark, x, GANTRY_Y - 0.14, (HOSE_DROP.front + HOSE_DROP.rear) / 2);
  const { x, y, z } = LIGHT_AT;
  part(bar(0.08, 0.10, z - HOSE_DROP.front + 0.1), dark, x, GANTRY_Y, (z + HOSE_DROP.front) / 2);
  part(bar(0.05, GANTRY_Y - y - 0.12, 0.05), dark, x, (GANTRY_Y + y) / 2 + 0.05, z);
  part(chamferBox(0.58, 0.30, 0.11, 0.018), grey(0.03), x, y, z);
  part(chamferBox(0.62, 0.025, 0.24, 0.008), grey(0.03), x, y + 0.165, z - 0.09);
  return bin.merge()!;
}

/** Where a wheel sits on the car, corner by corner (FL FR RL RR), before anything is lifted. */
export const HUBS = [
  { x: WHEEL_AT.frontX, z: WHEEL_AT.frontZ, w: WHEEL_AT.frontW, nut: NUT_AT.front },
  { x: -WHEEL_AT.frontX, z: WHEEL_AT.frontZ, w: WHEEL_AT.frontW, nut: NUT_AT.front },
  { x: WHEEL_AT.rearX, z: WHEEL_AT.rearZ, w: WHEEL_AT.rearW, nut: NUT_AT.rear },
  { x: -WHEEL_AT.rearX, z: WHEEL_AT.rearZ, w: WHEEL_AT.rearW, nut: NUT_AT.rear },
] as const;
export const HUB_Y = TYRE_RADIUS_M;
