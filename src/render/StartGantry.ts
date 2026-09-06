import * as THREE from 'three';
import type { TrackSpline } from '../track/TrackSpline';
import type { RaceEngine } from '../race/RaceEngine';

/**
 * The start-light gantry over the line.
 *
 * ===========================================================================
 * THE MOST FAMOUS OBJECT IN A RACE START DID NOT EXIST
 * ===========================================================================
 *
 * The engine counts a standing start down (`startLights`, five seconds), race
 * control logs "Lights out and away we go", the HUD prints the countdown and
 * the post chain flashes on the release — and there was nothing over the
 * track. The five red lights ARE a Formula 1 start: every driver's eyes are on
 * them, every broadcast frames them, and a grid launching itself off a HUD
 * banner reads as a menu event rather than a race beginning.
 *
 * One structure: two posts either side of the road at the start line, a truss
 * across, five pods of two lamps. The lamps are unlit emissive geometry, the
 * same trick as the paddock's ceiling strips, so a lit pair glows through the
 * bloom pass — which at night is most of what a start gantry looks like.
 *
 * ===========================================================================
 * THE SEQUENCE IS THE REAL ONE, FROM THE ENGINE'S OWN CLOCK
 * ===========================================================================
 *
 * Real procedure: the five pairs come on ONE PER SECOND, left to right; they
 * hold; and the race starts when they all go OUT — the gap after the fifth
 * pair is at the starter's discretion, which is why a field can be caught
 * napping. `startLights` runs 5 -> 0, so pair k lights when the countdown has
 * consumed its second (`5 - t >= k+1`), all five are lit through the last
 * second, and `engine.started` kills the lot. The HUD's "LIGHTS OUT IN n"
 * reads `Math.ceil` of the same field, so the two cannot disagree.
 *
 * Nothing per-frame is allocated: the update flips lamp visibility by writing
 * one of two cached colours into the shared instance colour buffer.
 */

const CLEARANCE_M = 5.2;
const POD_SPACING_M = 1.15;
const LAMP_RADIUS_M = 0.135;

/** Unlit red of a lamp that is ON, bright enough to bloom. */
const LIT = new THREE.Color(0xff1a1a).multiplyScalar(4.5);
/** A lamp that is off is a dark lens, not a black hole. */
const OFF = new THREE.Color(0x1c0505);

export interface StartGantryScene {
  root: THREE.Group;
  update(engine: RaceEngine): void;
  dispose(): void;
}

export function buildStartGantry(track: TrackSpline): StartGantryScene {
  const root = new THREE.Group();
  const disposables: { dispose(): void }[] = [];

  // The frame at the start line. `indexAt(0)` is the line itself; the gantry
  // hangs a few metres past it so pole position stops under it, not behind it.
  const i = track.indexAt(4);
  const px = track.px[i];
  const pz = track.pz[i];
  const y0 = track.elevation[i];
  const heading = Math.atan2(track.tx[i], track.tz[i]);
  const halfW = track.width[i] * 0.5 + 2.2;

  root.position.set(px, y0, pz);
  root.rotation.y = heading;

  const steel = new THREE.MeshStandardMaterial({
    color: 0x2e3238, roughness: 0.55, metalness: 0.7,
  });
  disposables.push(steel);

  // Posts and truss.
  const postGeo = new THREE.BoxGeometry(0.32, CLEARANCE_M + 0.9, 0.32);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, steel);
    post.position.set(side * halfW, (CLEARANCE_M + 0.9) / 2, 0);
    root.add(post);
  }
  const beamGeo = new THREE.BoxGeometry(halfW * 2 + 0.32, 0.5, 0.5);
  const beam = new THREE.Mesh(beamGeo, steel);
  beam.position.set(0, CLEARANCE_M + 0.55, 0);
  root.add(beam);
  disposables.push(postGeo, beamGeo);

  // The panel the pods sit on, facing the grid (local -z is the approach).
  const panelGeo = new THREE.BoxGeometry(POD_SPACING_M * 5 + 0.5, 1.35, 0.14);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.8 });
  const panel = new THREE.Mesh(panelGeo, panelMat);
  panel.position.set(0, CLEARANCE_M - 0.35, -0.18);
  root.add(panel);
  disposables.push(panelGeo, panelMat);

  // Ten lamps: five columns of two, instanced, coloured individually.
  const lampGeo = new THREE.SphereGeometry(LAMP_RADIUS_M, 12, 8);
  const lampMat = new THREE.MeshBasicMaterial({});
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 10);
  const m = new THREE.Matrix4();
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 2; row++) {
      const x = (col - 2) * POD_SPACING_M;
      const y = CLEARANCE_M - 0.08 - row * 0.55;
      m.setPosition(x, y, -0.28);
      lamps.setMatrixAt(col * 2 + row, m);
      lamps.setColorAt(col * 2 + row, OFF);
    }
  }
  lamps.instanceMatrix.needsUpdate = true;
  root.add(lamps);
  disposables.push(lampGeo, lampMat);

  /** How many pairs were lit last frame, so a frame with no change costs two
   * comparisons and no buffer upload. -1 forces the first write. */
  let litPairs = -1;

  return {
    root,
    update(engine: RaceEngine): void {
      // Lit pairs: one per elapsed second of the countdown; zero once started
      // (lights OUT is the start) and zero in any session with no countdown.
      const t = engine.startLights;
      const want = engine.started || t <= 0
        ? 0
        : Math.min(5, Math.max(0, Math.floor(5 - t) + 1));
      if (want === litPairs) return;
      litPairs = want;
      for (let col = 0; col < 5; col++) {
        const c = col < want ? LIT : OFF;
        lamps.setColorAt(col * 2, c);
        lamps.setColorAt(col * 2 + 1, c);
      }
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    },
    dispose(): void {
      for (const d of disposables) d.dispose();
      root.clear();
    },
  };
}
