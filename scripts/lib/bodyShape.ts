import * as THREE from 'three';

/**
 * A person as a handful of thick lines, for asking what they are standing in.
 *
 * Each is as thick as the body is at its thinnest there, in the clothes, so that
 * what touches one of these is inside the person and not only near them.
 */

type V = THREE.Vector3;
export type Part = 'trunk' | 'head' | 'arm' | 'hand' | 'leg' | 'foot';
export interface Limb { part: Part; name: string; a: V; b: V; r: number }

const bone = (o: THREE.Object3D): Map<string, THREE.Bone> => {
  let m = o.userData.bones as Map<string, THREE.Bone> | undefined;
  if (!m) { m = new Map(); o.traverse((b) => { if ((b as THREE.Bone).isBone) m!.set(b.name, b as THREE.Bone); }); o.userData.bones = m; }
  return m;
};

/** Everything of one person in the world, now. */
export function shapeOf(o: THREE.Object3D): Limb[] {
  o.updateMatrixWorld(true);
  const B = bone(o), at = (n: string, x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z).applyMatrix4(B.get(n)!.matrixWorld), out: Limb[] = [];
  const add = (part: Part, name: string, a: V, b: V, r: number): void => { out.push({ part, name, a, b, r }); };
  // The back is behind the middle of the body.
  add('trunk', 'trunk', at('spine', 0, 0.02, 0.045), at('upper', 0, 0.10, 0.045), 0.13);
  add('trunk', 'hips', at('hips', 0.06, 0, 0.02), at('hips', -0.06, 0, 0.02), 0.085);
  add('head', 'head', at('head', 0, 0.04, 0.01), at('head', 0, 0.11, 0.01), 0.09);
  for (const s of ['L', 'R']) {
    const side = s === 'L' ? 'left' : 'right', knuckle = at('middle' + s), tip = at('middleTip' + s), more = tip.clone().add(tip.clone().sub(knuckle).setLength(0.035));
    add('arm', side + ' upper arm', at('arm' + s), at('fore' + s), 0.05); add('arm', side + ' forearm', at('fore' + s), at('hand' + s), 0.034);
    add('hand', side + ' hand', at('hand' + s).lerp(knuckle, 0.35), knuckle, 0.024); add('hand', side + ' fingers', tip, more, 0.01);
    add('leg', side + ' thigh', at('thigh' + s).lerp(at('shin' + s), 0.15), at('shin' + s), 0.062); add('leg', side + ' shin', at('shin' + s), at('foot' + s).lerp(at('shin' + s), 0.12), 0.042);
    add('foot', side + ' foot', at('foot' + s, 0, -0.03, -0.02), at('toe' + s, 0, 0.02, 0.03), 0.032);
  }
  return out;
}

const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
/** The gap between two lines. */
export function apart(p: Limb, q: Limb): number {
  u.copy(p.b).sub(p.a); v.copy(q.b).sub(q.a); w.copy(p.a).sub(q.a);
  const a = u.lengthSq(), e = v.lengthSq(), f = v.dot(w), c = u.dot(w), b = u.dot(v), d = a * e - b * b, cl = (x: number): number => Math.min(1, Math.max(0, x));
  let s = a < 1e-9 ? 0 : d > 1e-9 ? cl((b * f - c * e) / d) : 0, t = e < 1e-9 ? 0 : (b * s + f) / e;
  if (t < 0 || t > 1) { t = cl(t); s = a < 1e-9 ? 0 : cl((b * t - c) / a); }
  return w.addScaledVector(u, s).addScaledVector(v, -t).length();
}
