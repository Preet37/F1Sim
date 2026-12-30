import * as THREE from 'three';
import { loadExtras, type Extra } from './people/extras';
import type { Place } from './sets';
import { wallPrint } from './sets/conference';
import type { Mark } from './contracts';

/**
 * The rail in the paddock where drivers stop on the way back from a race.
 *
 * You on one side, still in your suit, with a printed board at your back so that
 * every picture of you has the same names in it. On the other, shoulder to
 * shoulder, three people with one microphone each, clipped to the top bar so that
 * nobody has to hold it, and behind them the cameras and their lamps. The next
 * driver stands two metres along the same rail, being asked the same things.
 */

/** Metres: how far the three stand from the driver, how far apart, and where the rail is between them. */
const AWAY = 1.72, APART = 0.78, RAIL = 0.62, HIGH = 1.06, WIDE = 7.0;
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

  // The boards, one for each place at the rail, and what holds them up. Local -z is behind the reporters.
  const print = wallPrint(), behind = AWAY - RAIL;
  const board = new THREE.MeshStandardMaterial({ map: print, roughness: 0.75, emissive: 0xffffff, emissiveMap: print, emissiveIntensity: 0.10 });
  for (const x of [0, -2.7, 2.7]) {
    const turn = -Math.sign(x) * 0.12, z = behind + 0.95 - Math.abs(x) * 0.05, face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.25), board), back = new THREE.Mesh(new THREE.BoxGeometry(2.64, 2.29, 0.05), black);
    // They look towards the cameras.
    face.position.set(x, 1.27, z - 0.03); face.rotation.y = Math.PI + turn; back.position.set(x, 1.27, z); back.rotation.y = turn;
    back.castShadow = face.receiveShadow = true; rail.add(face, back);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.03, 0.8), black, x + s * 1.1, 0.016, z + 0.1);
  }
  // A lamp on a stand on either side of the cameras, for faces and not for looks.
  const lit = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xfff3e0, emissiveIntensity: 5 });
  for (const x of [-1.5, 1.6]) {
    add(tube(0.014, 2.0), black, x, 1.0, -1.75);
    for (let k = 0; k < 3; k++) { const leg = add(tube(0.011, 0.62), black, x + Math.sin(k * 2.1) * 0.2, 0.22, -1.75 + Math.cos(k * 2.1) * 0.2); leg.rotation.set(-Math.cos(k * 2.1) * 0.75, 0, Math.sin(k * 2.1) * 0.75); }
    const head = new THREE.Group(), panel = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), lit), box = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.26, 0.05), black);
    panel.position.z = 0.027; head.add(panel, box); head.position.set(x, 2.06, -1.75); head.rotation.set(0.28, -x * 0.32, 0, 'YXZ'); rail.add(head);
  }
  rail.position.set(driver.x + to.x * (AWAY - RAIL), 0, driver.z + to.z * (AWAY - RAIL));
  rail.rotation.y = Math.atan2(-to.x, -to.z);
  scene.add(rail);

  // The first look at it: over the shoulders of the cameras, with everybody's back to you and one face.
  rail.updateMatrixWorld(true);
  const from = rail.localToWorld(new THREE.Vector3(1.35, 2.35, -4.3)), on = rail.localToWorld(new THREE.Vector3(-0.25, 1.25, 0.9));
  place.wide = [[from.x, -from.z, from.y], [on.x, -on.z, on.y], 26];

  // Who else is at the rail, in its own metres.
  const them: Extra[] = [
    { at: [-0.62, -1.62], turn: 0.32, does: 'camera', guest: true, colour: 0x2d333b }, { at: [0.55, -1.75], turn: -0.26, does: 'camera', guest: true, colour: 0x59616b },
    { at: [-0.02, -2.25], turn: 0.05, does: 'camera', guest: true, colour: 0x3c2a26 }, { at: [-1.95, -1.55], turn: 0.7, does: 'phone', guest: true, colour: 0x4b5a49 },
    { at: [-2.45, behind], turn: Math.PI - 0.1, does: 'talk', colour: 0x8a1f1f }, { at: [-2.75, -0.62], turn: 0.1, does: 'listen', guest: true, colour: 0x8b8577 }, { at: [-3.35, -0.75], turn: 0.4, does: 'wait', guest: true, colour: 0x24364f },
    { at: [2.75, behind + 0.1], turn: Math.PI + 0.12, does: 'wait', colour: 0x1c6b52 }, { at: [2.55, -0.65], turn: 0, does: 'talk', guest: true, colour: 0x51404f }, { at: [3.25, -0.7], turn: -0.35, does: 'camera', guest: true, colour: 0x30353c },
  ];
  const extras = loadExtras(them), update = place.update.bind(place), dispose = place.dispose.bind(place);
  rail.add(extras.object);
  place.update = (dt) => { update(dt); extras.update(dt); };
  place.dispose = () => { extras.dispose(); print.dispose(); board.dispose(); lit.dispose(); dispose(); };
}
