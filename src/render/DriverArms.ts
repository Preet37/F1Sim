import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { WheelDetail } from './SteeringWheel';

/**
 * The driver's arms: gloves on the grips of the wheel, sleeves behind them to the shoulders.
 *
 * Sculpted by `tools/cockpit/driver.py`, thinned by `tools/cockpit/bake.mjs`, and shipped as
 * the right arm at rest. The left is the right in a mirror, both in shape and in movement: an
 * arm on the left at one angle of the wheel is an arm on the right at the opposite one.
 *
 * The hands never leave the grips. The elbow goes where a two-bone arm of the right length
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
const rig = header.rig, BONES = rig.bones.length;

/** Both arms as one shape: the right one as baked, and its mirror image on the left. */
export function armsGeometry(detail: WheelDetail): THREE.BufferGeometry {
  const L = header.levels[detail], n = L.vertices, raw = new Uint8Array(n * 24), index = new Uint32Array(L.indices);
  MeshoptDecoder.decodeVertexBuffer(raw, n, 24, body.subarray(L.v.at, L.v.at + L.v.bytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), L.indices, 4, body.subarray(L.i.at, L.i.at + L.i.bytes));
  const s = new Int16Array(raw.buffer), u = new Uint16Array(raw.buffer);
  const position = new Float32Array(n * 6), normal = new Float32Array(n * 6), uv = new Float32Array(n * 4);
  const bone = new Uint8Array(n * 8), share = new Uint8Array(n * 8);
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    let x = s[o + 3] / 32767, y = s[o + 4] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = q; }
    const k = 1 / Math.hypot(x, y, z);
    for (const [j, side] of [[i, 1], [n + i, -1]] as const) {
      position.set([s[o] / header.scale * side, s[o + 1] / header.scale, s[o + 2] / header.scale], j * 3);
      normal.set([x * k * side, y * k, z * k], j * 3);
      uv.set([u[o + 6] / 65535, u[o + 7] / 65535], j * 2);
      for (let b = 0; b < 4; b++) { bone[j * 4 + b] = raw[i * 24 + 16 + b] + (side < 0 ? BONES : 0); share[j * 4 + b] = raw[i * 24 + 20 + b]; }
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

/** Moves the right arm for a wheel turned `angle` to the right; `pull` is a finger on the paddle, 0..1. */
function pose(out: THREE.Matrix4[], wheel: Wheel, angle: number, pull: number, shake: number): void {
  const hand = q.setFromAxisAngle(wheel.axis, angle).clone();
  about(hand, wheel.centre, wheel.centre, out[0]);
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
  out[10].identity();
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
export function poseArms(out: THREE.Matrix4[], wheel: Wheel, angle: number, pullLeft: number, pullRight: number, shake = 0): void {
  pose(out, wheel, angle, pullRight, shake);
  for (let i = 0; i < BONES; i++) spare[i].copy(out[i]);
  pose(out, wheel, -angle, pullLeft, -shake);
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
  update(angle: number, pullLeft: number, pullRight: number, shake: number): void;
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
  const update = (angle: number, pullLeft: number, pullRight: number, shake: number): void => {
    poseArms(matrices, wheel, angle, pullLeft, pullRight, shake);
    for (const o of bones) o.matrixWorldNeedsUpdate = true;
  };
  update(0, 0, 0, 0);
  return { mesh, update, dispose: () => { geometry.dispose(); material.dispose(); mesh.skeleton.dispose(); } };
}
