import * as THREE from 'three';
import type { Place } from './sets';
import type { Mark } from './contracts';

/**
 * The rail in the paddock where drivers stop on the way back from a race.
 *
 * You on one side. On the other, shoulder to shoulder, three people with one
 * microphone each, clipped to the top bar so that nobody has to hold it.
 */

/** Metres: how far the three stand from the driver, how far apart, and where the rail is between them. */
const AWAY = 1.72, APART = 0.78, RAIL = 0.62, HIGH = 1.06, WIDE = 4.2;
/** One colour for each paper, left to right as the driver sees them. */
const FOAM = [0xd9a441, 0x2f6f9f, 0xb8322e];

const tube = (r: number, long: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, long, 14, 1);

/** Puts the three behind a rail in front of the driver, and builds the rail. The scene keeps it, and throws it away. */
export function pressRail(place: Place, scene: THREE.Scene): void {
  const { driver, a } = place.marks;
  const to = new THREE.Vector3(a.x - driver.x, 0, a.z - driver.z).normalize(), side = new THREE.Vector3(-to.z, 0, to.x);
  const spot = (along: number, across: number): Mark => {
    const x = driver.x + to.x * along + side.x * across, z = driver.z + to.z * along + side.z * across;
    return { x, z, facing: Math.atan2(driver.x - x, driver.z - z) };
  };
  // The outer two stand a little closer, so that all three can be heard.
  Object.assign(place.marks, { a: spot(AWAY, 0), b: spot(AWAY - 0.12, APART) });
  Object.assign(place, { third: spot(AWAY - 0.12, -APART) });

  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bfc6, metalness: 0.85, roughness: 0.36 });
  const black = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.2, roughness: 0.55 });
  const rail = new THREE.Group();
  rail.name = 'press-rail';
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, lie = false): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (lie) m.rotation.z = Math.PI / 2;
    m.castShadow = m.receiveShadow = true;
    rail.add(m);
    return m;
  };
  const bar = tube(0.021, WIDE), post = tube(0.021, HIGH), thin = tube(0.0075, HIGH - 0.27);
  add(bar, steel, 0, HIGH, 0, true);
  add(bar, steel, 0, 0.2, 0, true);
  for (const x of [-WIDE / 2, 0, WIDE / 2]) add(post, steel, x, HIGH / 2, 0);
  for (let x = -WIDE / 2 + 0.14; x < WIDE / 2; x += 0.14) if (Math.abs(x) > 0.05) add(thin, steel, x, 0.2 + (HIGH - 0.2) / 2, 0);
  for (const x of [-WIDE / 2, 0, WIDE / 2]) add(new THREE.BoxGeometry(0.05, 0.02, 0.6), steel, x, 0.012, 0);

  // Local +z is towards the driver.
  FOAM.forEach((colour, i) => {
    const mic = new THREE.Group();
    const stalk = new THREE.Mesh(tube(0.006, 0.2), black), body = new THREE.Mesh(tube(0.013, 0.13), black);
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.044, 0.048), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 }));
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 14), new THREE.MeshStandardMaterial({ color: colour, roughness: 1 }));
    stalk.position.y = 0.1; body.position.y = 0.22; cube.position.y = 0.26; foam.position.y = 0.31;
    for (const m of [stalk, body, cube, foam]) { m.castShadow = true; mic.add(m); }
    mic.position.set((i - 1) * 0.17, HIGH, 0.02);
    mic.rotation.set(0.62, 0, (1 - i) * 0.12);
    rail.add(mic);
  });
  rail.position.set(driver.x + to.x * (AWAY - RAIL), 0, driver.z + to.z * (AWAY - RAIL));
  rail.rotation.y = Math.atan2(-to.x, -to.z);
  scene.add(rail);
}
