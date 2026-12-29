import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { trussGeometry } from './ChamferKit';
import { makeGantryTexture } from './Signage';
import { pitLaneGeometry } from '../track/PitGeometry';
import type { WorldModel } from '../track/WorldObstacles';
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
 * One structure: a truss from behind the barrier to the pit wall, the circuit's
 * name on a board over the road, and five pods of two lamps hung under it. There
 * used to be two, four metres apart, with their legs on the run-off. The lamps are unlit emissive geometry, the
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
 * napping. `engine.startLightsLit` counts the pairs, the hold is drawn from the
 * session's seed, and `engine.started` kills the lot. The HUD's own gantry
 * reads the same number, so the two cannot disagree.
 *
 * Nothing per-frame is allocated: the update flips lamp visibility by writing
 * one of two cached colours into the shared instance colour buffer.
 */

const CLEARANCE_M = 5.85;
/** The board with the circuit's name on it, eight to one like its picture. */
const BOARD_W = 17.6, BOARD_H = 2.2;
/** Middle of the span, over the road. */
const SPAN_Y = CLEARANCE_M + 0.95;
const LEG_M = 0.55;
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

export function buildStartGantry(track: TrackSpline, world: WorldModel): StartGantryScene {
  const root = new THREE.Group();
  const disposables: { dispose(): void }[] = [];

  // The frame at the start line. `indexAt(0)` is the line itself; the gantry
  // hangs a few metres past it so pole position stops under it, not behind it.
  const i = track.indexAt(4);
  const px = track.px[i];
  const pz = track.pz[i];
  const y0 = track.elevation[i];
  const heading = Math.atan2(track.tx[i], track.tz[i]);
  /** Behind the barrier, or on the pit wall, whichever there is on that side. */
  const pit = pitLaneGeometry(track.def, track.length), half = track.width[i] * 0.5;
  const leg = (side: -1 | 1): number => {
    const wall = (side > 0 ? world.barrierOffsets.left : world.barrierOffsets.right)[i];
    if (side === pit.sign && pit.covers(track.dist[i])) return side * Math.max(half + 1.2, pit.wallMag);
    return side * (half + (wall > 0 ? wall + 0.75 : 14));
  };
  const left = leg(1), right = leg(-1);
  root.position.set(px, y0, pz);
  root.rotation.y = heading;

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8d949c, roughness: 0.45, metalness: 0.6,
  });
  disposables.push(steel);

  // Legs and truss. The legs go down past the ground, which is lower behind a barrier.
  const tall = SPAN_Y + BOARD_H + 0.2, sunk = 1.6;
  const postGeo = trussGeometry(tall + sunk, LEG_M, 1.1).rotateZ(Math.PI / 2);
  for (const x of [left, right]) {
    const post = new THREE.Mesh(postGeo, steel);
    post.position.set(x, (tall - sunk) / 2, 0);
    post.castShadow = true;
    root.add(post);
  }
  const beamGeo = trussGeometry(left - right + LEG_M, 0.6, 1.5);
  for (const y of [SPAN_Y - 0.1, SPAN_Y + BOARD_H + 0.1]) {
    const beam = new THREE.Mesh(beamGeo, steel);
    beam.position.set((left + right) / 2, y, 0);
    root.add(beam);
  }
  // The name, to be read from either side.
  const faces = [0.34, -0.34].map((z) => new THREE.PlaneGeometry(BOARD_W, BOARD_H).rotateY(z > 0 ? 0 : Math.PI).translate(0, SPAN_Y + BOARD_H / 2, z));
  const boardGeo = mergeGeometries(faces, false);
  for (const g of faces) g.dispose();
  const boardTex = makeGantryTexture(track.def.name);
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5, metalness: 0.1 });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.name = 'gantry-board';
  root.add(board);
  disposables.push(postGeo, beamGeo, boardGeo, boardTex, boardMat);

  // The panel the pods sit on, facing the grid (local -z is the approach).
  const panelGeo = new THREE.BoxGeometry(POD_SPACING_M * 5 + 0.5, 1.35, 0.14);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.8 });
  const panel = new THREE.Mesh(panelGeo, panelMat);
  panel.position.set(0, CLEARANCE_M - 0.35, -0.42);
  root.add(panel);
  disposables.push(panelGeo, panelMat);

  // Ten lamps: five columns of two, instanced, coloured individually.
  const lampGeo = new THREE.SphereGeometry(LAMP_RADIUS_M, 12, 8);
  const lampMat = new THREE.MeshBasicMaterial({});
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 10);
  const m = new THREE.Matrix4();
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 2; row++) {
      // Left to right from the grid, which looks along +z with +x on its left.
      const x = (2 - col) * POD_SPACING_M;
      const y = CLEARANCE_M - 0.08 - row * 0.55;
      m.setPosition(x, y, -0.52);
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
      const want = engine.startLightsLit;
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
