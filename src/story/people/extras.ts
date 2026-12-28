import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { crewMaterial, standingCrew, type Standing } from '../../render/CrewBody';
import { CREW_DETAIL_HIGH, crewBuild, makeCrewJoints, poseCrew, POSTURES, type Posture } from '../../render/CrewFigure';
import { KESTREL } from './team';

/**
 * People in the background, who stand there and say nothing. They are the
 * figures of the pit wall, so they cost no files, and all of them together are
 * two draw calls. Good from five metres on; nobody should be cut in close to.
 */

export interface Extra {
  at: [x: number, z: number];
  /** Which way they face, in radians: 0 is +z, as for everybody else. */
  turn: number;
  /** `camera` is a photographer, with the camera up. */
  does?: 'stand' | 'wait' | 'camera';
  /** The colour of the shirt. */
  colour?: number;
}

const POSES: Record<NonNullable<Extra['does']>, Posture> = {
  stand: POSTURES.stand,
  wait: { ...POSTURES.stand, armPitch: 0.34, elbowBend: 1.25, armSpread: 0.02, asymArm: 0.10, spineLean: 0 },
  camera: { ...POSTURES.stand, stance: 1.25, armPitch: 1.12, elbowBend: 2.05, armSpread: -0.30, asymArm: 0, spineLean: 0.08 },
};

function camera(at: THREE.Vector3): THREE.BufferGeometry {
  const barrel = (r: number, long: number, z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r * 0.92, long, 14).rotateX(Math.PI / 2).translate(0, 0, z);
  return mergeGeometries([new THREE.BoxGeometry(0.145, 0.10, 0.07), new THREE.BoxGeometry(0.06, 0.035, 0.06).translate(0, 0.062, 0), barrel(0.040, 0.13, 0.095), barrel(0.050, 0.09, 0.20)]).translate(at.x, at.y, at.z);
}

export function loadExtras(them: readonly Extra[]): { object: THREE.Object3D; dispose(): void } {
  const object = new THREE.Group(), people: Standing[] = [], cameras: THREE.BufferGeometry[] = []; object.name = 'extras';
  for (const [n, x] of them.entries()) {
    const posture = { ...POSES[x.does ?? 'stand'] }, build = crewBuild(n * 3 + 2), at = new THREE.Matrix4().makeRotationY(x.turn).setPosition(x.at[0], 0, x.at[1]);
    people.push({ posture, build, team: x.colour ?? (x.does === 'camera' ? 0x3b3f45 : KESTREL.colour), at, detail: CREW_DETAIL_HIGH });
    if (x.does === 'camera') { const j = poseCrew(posture, makeCrewJoints(), build); cameras.push(camera(j.hand[0].clone().add(j.hand[1]).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.075, -0.05))).applyMatrix4(at)); }
  }
  const cloth = crewMaterial(null, 'staff'), body = new THREE.Mesh(standingCrew(people, 'staff'), cloth), black = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.45 }); body.castShadow = body.receiveShadow = true; object.add(body);
  const kit = cameras.length > 0 ? new THREE.Mesh(mergeGeometries(cameras), black) : null; if (kit) { kit.castShadow = true; object.add(kit); } for (const g of cameras) g.dispose();
  return { object, dispose: () => { body.geometry.dispose(); kit?.geometry.dispose(); cloth.map?.dispose(); cloth.normalMap?.dispose(); cloth.dispose(); black.dispose(); } };
}
