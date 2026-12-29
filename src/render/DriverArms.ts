import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { WheelDetail } from './SteeringWheel';
import { BUTTONS, GRIP, GRIP_Z } from './WheelLayout';

/**
 * The driver's arms: gloves on the grips of the wheel, sleeves behind them to the shoulders.
 *
 * Sculpted by `tools/cockpit/driver.py`, thinned by `tools/cockpit/bake.mjs`, and shipped as
 * the right arm at rest. The left is the right in a mirror, both in shape and in movement: an
 * arm on the left at one angle of the wheel is an arm on the right at the opposite one.
 *
 * The fingers never leave the grips. The thumbs do, to press what is on the face of the wheel:
 * see `Reach`. The elbow goes where a two-bone arm of the right length
 * puts it, and what is left of the turn is shared out along the forearm, as it is in a person.
 */

type P3 = [number, number, number];
interface Stream { at: number; bytes: number }
interface Rig {
  bones: string[]; shoulder: P3; elbow: P3; wrist: P3; upper: number; fore: number;
  fingers: Record<'index' | 'middle' | 'ring' | 'little' | 'thumb', P3[]>;
}
interface Header { scale: number; rig: Rig; levels: Record<WheelDetail, { vertices: number; indices: number; v: Stream; i: Stream }> }

async function load(): Promise<Uint8Array> {
  const url = new URL('./car/driver.bin', import.meta.url);
  if (url.protocol === 'file:') {
    // Probes run this under Node, where fetch does not open files.
    const fs = 'node:fs';
    const { readFileSync } = await import(/* @vite-ignore */ fs) as { readFileSync(u: URL): Uint8Array };
    return readFileSync(url);
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`driver.bin: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}
const [file] = await Promise.all([load(), MeshoptDecoder.ready]);
const headerBytes = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
const header = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + headerBytes))) as Header;
const body = file.subarray(4 + headerBytes);
/** Three joints of the thumb, which the file has as one piece with the hand. They go in before the seat, which stays last. */
const rig = header.rig, FILED = rig.bones.length, BONES = FILED + 3, THUMB = FILED - 1, SEAT = BONES - 1;

/** The thumb's joints and how thick it is at each, metres, as `tools/cockpit/driver.py` has them. */
const THUMB_AT = rig.fingers.thumb.map((p) => new THREE.Vector3(...p));
const THUMB_R = [0.0150, 0.0128, 0.0109, 0.0089];
const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of a point on the hand goes with each joint of the thumb. All nought is the hand itself. */
function thumbShare(p: THREE.Vector3, out: [number, number, number]): void {
  out.fill(0);
  let best = Infinity, at = 0;
  for (let i = 0; i < 3; i++) {
    const from = THUMB_AT[i], dx = THUMB_AT[i + 1].x - from.x, dy = THUMB_AT[i + 1].y - from.y, dz = THUMB_AT[i + 1].z - from.z;
    const t = Math.min(1, Math.max(0, ((p.x - from.x) * dx + (p.y - from.y) * dy + (p.z - from.z) * dz) / (dx * dx + dy * dy + dz * dz)));
    const off = Math.hypot(p.x - from.x - dx * t, p.y - from.y - dy * t, p.z - from.z - dz * t) - (THUMB_R[i] + (THUMB_R[i + 1] - THUMB_R[i]) * t);
    if (off < best) { best = off; at = i + t; }
  }
  // Cloth between the thumb and the palm belongs to both.
  const mine = (1 - smooth(0.002, 0.012, best)) * smooth(0.05, 0.75, at);
  const second = smooth(0.8, 1.2, at), third = smooth(1.82, 2.18, at);
  out[0] = mine * (1 - second); out[1] = mine * second * (1 - third); out[2] = mine * third;
}

/** Both arms as one shape: the right one as baked, and its mirror image on the left. */
export function armsGeometry(detail: WheelDetail): THREE.BufferGeometry {
  const L = header.levels[detail], n = L.vertices, raw = new Uint8Array(n * 24), index = new Uint32Array(L.indices);
  MeshoptDecoder.decodeVertexBuffer(raw, n, 24, body.subarray(L.v.at, L.v.at + L.v.bytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), L.indices, 4, body.subarray(L.i.at, L.i.at + L.i.bytes));
  const s = new Int16Array(raw.buffer), u = new Uint16Array(raw.buffer);
  const position = new Float32Array(n * 6), normal = new Float32Array(n * 6), uv = new Float32Array(n * 4);
  const bone = new Uint8Array(n * 8), share = new Uint8Array(n * 8);
  const point = new THREE.Vector3(), of: [number, number, number] = [0, 0, 0], held = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    let x = s[o + 3] / 32767, y = s[o + 4] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = q; }
    const k = 1 / Math.hypot(x, y, z);
    held.clear();
    for (let b = 0; b < 4; b++) {
      const w = raw[i * 24 + 20 + b], from = raw[i * 24 + 16 + b];
      if (w) held.set(from === FILED - 1 ? SEAT : from, (held.get(from) ?? 0) + w);
    }
    const hand = held.get(0) ?? 0;
    if (hand) {
      thumbShare(point.set(s[o] / header.scale, s[o + 1] / header.scale, s[o + 2] / header.scale), of);
      let left = hand;
      for (let b = 0; b < 3; b++) { const w = Math.round(hand * of[b]); if (w) { held.set(THUMB + b, w); left -= w; } }
      if (left > 0) held.set(0, left); else held.delete(0);
    }
    // Four at most, the heaviest, and they still come to one.
    const four = [...held].sort((p, q) => q[1] - p[1]).slice(0, 4);
    four[0][1] += 255 - four.reduce((t, f) => t + f[1], 0);
    for (const [j, side] of [[i, 1], [n + i, -1]] as const) {
      position.set([s[o] / header.scale * side, s[o + 1] / header.scale, s[o + 2] / header.scale], j * 3);
      normal.set([x * k * side, y * k, z * k], j * 3);
      uv.set([u[o + 6] / 65535, u[o + 7] / 65535], j * 2);
      for (let b = 0; b < 4; b++) { bone[j * 4 + b] = (four[b]?.[0] ?? 0) + (side < 0 ? BONES : 0); share[j * 4 + b] = four[b]?.[1] ?? 0; }
    }
  }
  const both = new Uint32Array(index.length * 2);
  both.set(index);
  for (let i = 0; i < index.length; i += 3) both.set([index[i] + n, index[i + 2] + n, index[i + 1] + n], index.length + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4, true));
  g.setIndex(new THREE.BufferAttribute(both, 1));
  return g;
}

const V = (p: P3): THREE.Vector3 => new THREE.Vector3(...p);
const S = V(rig.shoulder), E = V(rig.elbow), W = V(rig.wrist);
const UP = E.clone().sub(S).normalize(), FORE = W.clone().sub(E).normalize();
/** Across the elbow: what the forearm hinges about. */
const hinge = (up: THREE.Vector3, fore: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => out.crossVectors(up, fore).normalize();
const HINGE = hinge(UP, FORE, new THREE.Vector3());
/** How much of the wrist's turn each quarter of the forearm takes, wrist first. */
const SHARE = [0.94, 0.66, 0.33, 0.04];
/** Which way an elbow hangs, wheel straight: down, and a little out. */
const HANG = new THREE.Vector3(-0.16, -1, 0).normalize();

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), h = new THREE.Vector3();
const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), hang = new THREE.Vector3();
const basis = new THREE.Matrix4(), rest = new THREE.Matrix4(), m = new THREE.Matrix4();
const q = new THREE.Quaternion(), qr = new THREE.Quaternion(), qt = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);

/** The turn that carries one direction and its hinge onto another. */
function carry(from: THREE.Vector3, fromHinge: THREE.Vector3, to: THREE.Vector3, toHinge: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  rest.makeBasis(from, fromHinge, c.crossVectors(from, fromHinge));
  basis.makeBasis(to, toHinge, d.crossVectors(to, toHinge));
  return out.setFromRotationMatrix(basis.multiply(rest.transpose()));
}
/** Turns by `turn` and takes `from` to `to`. */
function about(turn: THREE.Quaternion, from: THREE.Vector3, to: THREE.Vector3, out: THREE.Matrix4): void {
  out.makeRotationFromQuaternion(turn).setPosition(a.copy(from).applyQuaternion(turn).negate().add(to));
}

export interface Wheel { centre: THREE.Vector3; axis: THREE.Vector3 }

/**
 * Where a thumb is, against where it rests: how far the hand has rolled in round the grip,
 * radians, and how far each of the thumb's three joints has turned, in the hand's own frame.
 */
export interface Reach { roll: number; joints: [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion] }
export const resting = (): Reach => ({ roll: 0, joints: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] });

/** Goes `k` of the way from where a thumb is to where it is wanted. */
export function reachToward(now: Reach, to: Reach, k: number): void {
  now.roll += (to.roll - now.roll) * k;
  for (let i = 0; i < 3; i++) now.joints[i].slerp(to.joints[i], k);
}

/** Buttons a thumb presses, by the word on them. */
export type Pressed = 'ERS' | 'OT' | 'R' | 'PIT' | '+1' | '−1' | 'BOX' | 'OK' | 'X·Z';
/** How far over the cap the middle of the thumb's end is, millimetres: about to press, and pressing. */
const HOVER = 19, DOWN = 13.6;

/** A point on the wheel, its own millimetres, where the resting arms are. `wheel` leans by its axis. */
function onWheel(wheel: Wheel, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const { centre, axis } = wheel;
  // Across is the car's -x, towards the driver is against the axis, and up is square to both.
  return out.set(centre.x - x / 1000, centre.y + (y * axis.z - z * axis.y) / 1000, centre.z + (-y * axis.y - z * axis.z) / 1000);
}

/** The grip under the palm, which the hand rolls round. */
let line: { of: Wheel; at: THREE.Vector3; along: THREE.Vector3 } | null = null;
function gripLine(wheel: Wheel): NonNullable<typeof line> {
  if (line?.of === wheel) return line;
  const at = onWheel(wheel, GRIP[3][0], GRIP[3][1], GRIP_Z, new THREE.Vector3());
  return line = { of: wheel, at, along: onWheel(wheel, GRIP[2][0], GRIP[2][1], GRIP_Z, new THREE.Vector3()).sub(at).normalize() };
}

const LONG = [0, 1, 2].map((i) => THUMB_AT[i].distanceTo(THUMB_AT[i + 1]));
/** How far a hand rolls round a grip before it is letting go of it. */
const MOST_ROLL = 0.42;

/**
 * Finds the pose that puts a thumb on a button. The hand rolls in only as far as the thumb
 * is short of it, and the joints are then found by pulling the chain from each end in turn.
 */
export function reachFor(wheel: Wheel, word: Pressed, down: boolean): Reach {
  const b = BUTTONS.find((x) => x.word === word);
  if (!b) throw new Error(`no button ${word}`);
  const goal = onWheel(wheel, Math.abs(b.x), b.y, down ? DOWN : HOVER, new THREE.Vector3()), grip = gripLine(wheel);
  const out = resting(), back = new THREE.Quaternion(), to = new THREE.Vector3();
  const p = THUMB_AT.map((v) => v.clone()), span = (LONG[0] + LONG[1] + LONG[2]) * 0.965;
  // Rolling the hand and bringing the button back the other way are the same thing.
  const seen = (roll: number): THREE.Vector3 => to.copy(goal).sub(grip.at).applyQuaternion(back.setFromAxisAngle(grip.along, -roll)).add(grip.at);
  const inward = seen(0.1).distanceTo(p[0]) < seen(-0.1).distanceTo(p[0]) ? 1 : -1;
  while (Math.abs(out.roll) < MOST_ROLL && seen(out.roll).distanceTo(p[0]) > span) out.roll += inward * 0.01;
  seen(out.roll);
  const root = p[0].clone(), step = new THREE.Vector3();
  for (let n = 0; n < 60; n++) {
    p[3].copy(to);
    for (let i = 2; i >= 0; i--) p[i].copy(step.copy(p[i]).sub(p[i + 1]).setLength(LONG[i]).add(p[i + 1]));
    p[0].copy(root);
    for (let i = 0; i < 3; i++) p[i + 1].copy(step.copy(p[i + 1]).sub(p[i]).setLength(LONG[i]).add(p[i]));
  }
  // Each joint's turn is what is left of the bone's own once the joints before it have had theirs.
  const sum = new THREE.Quaternion(), was = new THREE.Vector3(), is = new THREE.Vector3();
  for (let i = 0; i < 3; i++) {
    was.copy(THUMB_AT[i + 1]).sub(THUMB_AT[i]).normalize();
    is.copy(p[i + 1]).sub(p[i]).normalize().applyQuaternion(back.copy(sum).invert());
    out.joints[i].setFromUnitVectors(was, is);
    sum.multiply(out.joints[i]);
  }
  return out;
}

/** Moves the right arm for a wheel turned `angle` to the right; `pull` is a finger on the paddle, 0..1. */
function pose(out: THREE.Matrix4[], wheel: Wheel, angle: number, pull: number, shake: number, thumb: Reach | null): void {
  const hand = q.setFromAxisAngle(wheel.axis, angle).clone();
  about(hand, wheel.centre, wheel.centre, out[0]);
  if (thumb && Math.abs(thumb.roll) > 1e-5) {
    const grip = gripLine(wheel);
    qr.setFromAxisAngle(grip.along, thumb.roll);
    about(qr, grip.at, grip.at, m);
    out[0].multiply(m);
    hand.multiply(qr);
  }
  for (let i = 0; i < 3; i++) {
    out[THUMB + i].copy(out[i ? THUMB + i - 1 : 0]);
    if (thumb) { about(thumb.joints[i], THUMB_AT[i], THUMB_AT[i], m); out[THUMB + i].multiply(m); }
  }
  wrist.copy(W).applyMatrix4(out[0]);

  // The shoulder comes forward for what the arm cannot reach.
  shoulder.copy(S);
  const reach = (rig.upper + rig.fore) * 0.975;
  d.copy(wrist).sub(shoulder);
  let L = d.length();
  if (L > reach) { shoulder.addScaledVector(d, (L - reach) / L); d.copy(wrist).sub(shoulder); L = d.length(); }
  d.divideScalar(L);
  // An arm going over the top lifts its elbow out of the way; one going under keeps its own off the thigh.
  const over = Math.max(0, -Math.sin(angle)), under = Math.max(0, Math.sin(angle));
  hang.copy(HANG).applyAxisAngle(Z, -0.55 * over - 1.05 * under * under);
  const along = (rig.upper ** 2 - rig.fore ** 2 + L * L) / (2 * L);
  h.copy(hang).addScaledVector(d, -hang.dot(d)).normalize();
  elbow.copy(shoulder).addScaledVector(d, along).addScaledVector(h, Math.sqrt(Math.max(0, rig.upper ** 2 - along * along)) + shake);

  const up = a.copy(elbow).sub(shoulder).normalize().clone(), fore = b.copy(wrist).sub(elbow).normalize().clone();
  const bend = hinge(up, fore, h).clone();
  about(carry(UP, HINGE, up, bend, qr), S, shoulder, out[9]);
  out[SEAT].identity();
  carry(FORE, HINGE, fore, bend, qr);
  // What the hand has turned beyond that, about the forearm.
  const left = qr.clone().invert().multiply(hand);
  let twist = 2 * Math.atan2(left.x * FORE.x + left.y * FORE.y + left.z * FORE.z, left.w);
  if (twist > Math.PI) twist -= Math.PI * 2; else if (twist < -Math.PI) twist += Math.PI * 2;
  for (let i = 0; i < 4; i++) about(qt.copy(qr).multiply(q.setFromAxisAngle(FORE, twist * SHARE[i])), W, wrist, out[5 + i]);

  // Two fingers on the paddle: a little at the knuckle, more at the middle joint.
  for (const [k, f, much] of [[1, FINGER.index, 1], [3, FINGER.middle, 0.9]] as const) {
    about(q.setFromAxisAngle(f.axis, 0.085 * pull * much), f.knuckle, f.knuckle, m);
    out[k].multiplyMatrices(out[0], m);
    about(q.setFromAxisAngle(f.axis, 0.13 * pull * much), f.joint, f.joint, m);
    out[k + 1].multiplyMatrices(out[k], m);
  }
}
const finger = (p: P3[]): { knuckle: THREE.Vector3; joint: THREE.Vector3; axis: THREE.Vector3 } => {
  const knuckle = V(p[0]), joint = V(p[1]), tip = V(p[3]).sub(knuckle);
  const axis = V(rig.fingers.little[0]).sub(V(rig.fingers.index[0])).normalize();
  // Closing brings the tip back towards the driver.
  if (axis.clone().cross(tip).z > 0) axis.negate();
  return { knuckle, joint, axis };
};
const FINGER = { index: finger(rig.fingers.index), middle: finger(rig.fingers.middle) };

/** Bone matrices for both arms, rest to pose, in the car's frame. For the skin, and for the probe. */
export function poseArms(out: THREE.Matrix4[], wheel: Wheel, angle: number, pullLeft: number, pullRight: number, shake = 0,
  thumbLeft: Reach | null = null, thumbRight: Reach | null = null): void {
  pose(out, wheel, angle, pullRight, shake, thumbRight);
  for (let i = 0; i < BONES; i++) spare[i].copy(out[i]);
  pose(out, wheel, -angle, pullLeft, -shake, thumbLeft);
  for (let i = 0; i < BONES; i++) {
    // Mirrored: across, and back.
    const e = out[BONES + i].copy(out[i]).elements;
    e[1] = -e[1]; e[2] = -e[2]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12];
    out[i].copy(spare[i]);
  }
}
const spare = Array.from({ length: BONES }, () => new THREE.Matrix4());
export const ARM_BONES = BONES * 2;

let sheets: { map: THREE.Texture; relief: THREE.Texture } | null = null;
/** The sheet says how light, how much of the team's colour, and how much white. */
function armsMaterial(suit: number, trim: number, relief: boolean): THREE.MeshStandardMaterial {
  if (!sheets) {
    const loader = new THREE.TextureLoader();
    sheets = { map: loader.load(new URL('./car/driver.webp', import.meta.url).href), relief: loader.load(new URL('./car/driverRelief.webp', import.meta.url).href) };
    for (const t of [sheets.map, sheets.relief]) t.anisotropy = 8;
  }
  const out = new THREE.MeshStandardMaterial({ map: sheets.map, roughness: 0.92, metalness: 0, envMapIntensity: 0.5 });
  if (relief) { out.normalMap = sheets.relief; out.normalScale.set(1, 1); }
  const uniforms = { uSuit: { value: new THREE.Color(suit) }, uTrim: { value: new THREE.Color(trim) }, uGlove: { value: new THREE.Color(0x24262b) } };
  out.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    // Less daylight the deeper in the tub: the legs are in the dark, the hands are not.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDeep;')
      .replace('#include <project_vertex>', 'vDeep = mix( 0.30, 1.0, smoothstep( 0.44, 0.70, transformed.y ) );\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDeep;\nuniform vec3 uSuit;\nuniform vec3 uTrim;\nuniform vec3 uGlove;')
      .replace('#include <map_fragment>', `
        vec3 told = texture2D( map, vMapUv ).rgb;
        vec3 cloth = mix( vMapUv.x > 0.5705 ? uSuit : uGlove, vec3( 0.72, 0.73, 0.75 ), told.b );
        diffuseColor.rgb = mix( cloth, uTrim, told.g ) * told.r * told.r;`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= vDeep;\n#include <opaque_fragment>');
  };
  out.customProgramCacheKey = () => 'driver-arms';
  return out;
}

export interface DriverArms {
  mesh: THREE.SkinnedMesh;
  update(angle: number, pullLeft: number, pullRight: number, shake: number, thumbLeft?: Reach | null, thumbRight?: Reach | null): void;
  dispose(): void;
}

export function buildDriverArms(detail: WheelDetail, wheel: Wheel, suit: number, trim: number, parent: THREE.Object3D): DriverArms {
  const geometry = armsGeometry(detail), material = armsMaterial(suit, trim, detail !== 'low');
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'driver arms';
  mesh.frustumCulled = false;
  // Each bone holds the whole move from rest to pose, so there is nothing to undo first.
  const bones = Array.from({ length: ARM_BONES }, () => { const o = new THREE.Bone(); o.matrixAutoUpdate = false; parent.add(o); return o; });
  const matrices = bones.map((o) => o.matrix);
  parent.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  const update = (angle: number, pullLeft: number, pullRight: number, shake: number, thumbLeft: Reach | null = null, thumbRight: Reach | null = null): void => {
    poseArms(matrices, wheel, angle, pullLeft, pullRight, shake, thumbLeft, thumbRight);
    for (const o of bones) o.matrixWorldNeedsUpdate = true;
  };
  update(0, 0, 0, 0);
  return { mesh, update, dispose: () => { geometry.dispose(); material.dispose(); mesh.skeleton.dispose(); } };
}
