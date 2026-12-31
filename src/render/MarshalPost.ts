import * as THREE from 'three';
import { SAFE_COLOURS } from './Comfort';
import { crewArm, crewMaterial, standingCrew } from './CrewBody';
import { CREW_BUILD_STOCK, CREW_DETAIL_HIGH, CREW_DETAIL_LOW, POSTURES, makeCrewJoints, poseCrew, type CrewDetail, type CrewJoints } from './CrewFigure';
import { Model } from './Model';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { berths } from '../track/Berths';
import { buildWorldModel, type WorldModel } from '../track/WorldObstacles';
import type { FlagSignal, RaceControlManager } from '../race/RaceControlManager';
import type { TrackSpline } from '../track/TrackSpline';
import { wear } from './Wear';

/**
 * Trackside marshal posts: the FIA light panels, in the world.
 *
 * A flag state that only exists on a map in the corner of the screen is a flag
 * state the driver does not have while driving. Real circuits solve this by
 * putting a lit panel at every marshalling post, on the driver's side, angled
 * back down the road — so you see the panel for the sector you are ENTERING
 * before you get there, which is the entire purpose of the yellow flag system.
 * This is that, one post per marshalling sector boundary.
 *
 * Construction notes
 *
 * Two panels per post, stacked, because the double yellow is signalled by two
 * flags and modelling it as "the same panel, a bit oranger" throws away the
 * distinction the regulations spend two articles drawing (2025 Art. 26.1a vs
 * 26.1b / 2026 B1.8.4a vs B1.8.4b). One lit panel is a single waved yellow. Two,
 * taking turns, is a double.
 *
 * Every signal also has its own SHAPE: letters for the two safety cars, bars for
 * red, a cross for yellow, one small lamp for green. Red and green look alike to
 * one man in twelve, and he is reading this at 300 km/h.
 *
 * The panels are `MeshBasicMaterial` rather than a lit material. That is not a
 * shortcut, it is what they are: a light panel emits, it does not reflect, and
 * a Bahrain night race is the case that proves it.
 *
 * Everything is instanced: one draw for every post, platform and marshal, one
 * for every panel, and one for the flags while there are any out.
 */

/** The pictures a panel can show, top to bottom of the atlas. */
const CELLS = ['off', 'green', 'yellow', 'red', 'sc', 'vsc', 'chequer', 'plain'] as const;
type Cell = typeof CELLS[number];

const SIGNAL_CELL: Record<FlagSignal, Cell> = {
  green: 'green', yellow: 'yellow', 'double-yellow': 'yellow', red: 'red',
  'safety-car': 'sc', vsc: 'vsc', chequered: 'chequer',
};

/** Panel colours per signal. Green is dim; everything else is meant to shout. */
const SIGNAL_COLOUR: Record<FlagSignal, number> = {
  green: 0x1f9c3a,
  chequered: 0xdedede,
  vsc: 0xd8e6ff,
  'safety-car': 0xff8c1a,
  yellow: 0xffd21f,
  'double-yellow': 0xffd21f,
  red: 0xd8102a,
};

/** Green, for somebody who cannot tell it from red. */
const GREEN_AS_BLUE = 0x2a74ff;

/** Colour a panel that is NOT lit — dark, but still visibly a panel. */
const UNLIT = 0x181c22;

/** The cloth that goes with a panel. The safety car has a board and no flag. */
const FLAG_COLOUR: Partial<Record<FlagSignal, number>> = {
  yellow: 0xffd21f, 'double-yellow': 0xffd21f, red: 0xd8102a, chequered: 0xffffff,
};

const LED_W = 40, LED_H = 24;
/** Five by seven, a row to a number, for the three letters a panel ever spells. */
const LETTERS: Record<string, readonly number[]> = {
  S: [15, 16, 16, 14, 1, 1, 30], C: [15, 16, 16, 16, 16, 16, 15], V: [17, 17, 17, 17, 17, 10, 4],
};

/** Drawn a lamp at a time rather than on a canvas, because that is what a panel is. */
function ledAtlas(): THREE.DataTexture {
  const data = new Uint8Array(LED_W * LED_H * CELLS.length * 4);
  const put = (cell: number, x: number, y: number, c: number): void => {
    if (x < 0 || y < 0 || x >= LED_W || y >= LED_H) return;
    const at = ((cell * LED_H + (LED_H - 1 - y)) * LED_W + x) * 4;
    data[at] = c >> 16; data[at + 1] = (c >> 8) & 255; data[at + 2] = c & 255; data[at + 3] = 255;
  };
  const spell = (cell: number, word: string, ink: number): void => {
    const size = 2, wide = (word.length * 6 - 1) * size;
    [...word].forEach((ch, n) => LETTERS[ch].forEach((row, ry) => {
      for (let rx = 0; rx < 5; rx++) {
        if (!(row & (16 >> rx))) continue;
        for (let k = 0; k < size * size; k++) {
          put(cell, ((LED_W - wide) >> 1) + (n * 6 + rx) * size + (k % size), 5 + ry * size + ((k / size) | 0), ink);
        }
      }
    }));
  };
  CELLS.forEach((cell, n) => {
    for (let y = 0; y < LED_H; y++) for (let x = 0; x < LED_W; x++) {
      const edge = x < 1 || y < 1 || x >= LED_W - 1 || y >= LED_H - 1;
      const dx = Math.abs(x - LED_W / 2 + 0.5), dy = Math.abs(y - LED_H / 2 + 0.5);
      // In greys: the instance supplies the colour, the picture only the shape.
      const DARK = 0x3a3a3a, LIT = 0xffffff;
      let c = cell === 'sc' || cell === 'vsc' || cell === 'green' ? DARK : LIT;
      if (cell === 'chequer') c = ((x / 5 | 0) + (y / 6 | 0)) % 2 ? LIT : 0x101010;
      else if (cell === 'green' && dx * dx + dy * dy < 34) c = LIT;
      // A dark cross on yellow and dark bars on red: a shape as well as a colour.
      else if (cell === 'yellow' && Math.abs(dx - dy * 1.6) < 1.7) c = DARK;
      else if (cell === 'red' && y % 8 >= 5) c = DARK;
      if (edge && cell !== 'plain' && cell !== 'chequer') c = 0x181818;
      put(n, x, y, c);
    }
    if (cell === 'sc') spell(n, 'SC', 0xffffff);
    if (cell === 'vsc') spell(n, 'VSC', 0xffffff);
  });
  const tex = new THREE.DataTexture(data, LED_W, LED_H * CELLS.length, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Points a material at one cell of the atlas per instance, blinking if asked. */
function useCells(material: THREE.Material, clock: { value: number }, vertex = '', back = ''): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = clock;
    shader.vertexShader = 'attribute vec2 aCell;\nuniform float uClock;\nvarying vec2 vCell;\n'
      + shader.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCell = aCell;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex);
    shader.fragmentShader = 'uniform float uClock;\nvarying vec2 vCell;\n'
      + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        // Two a second: hard to miss, and well short of what hurts anybody.
        float on = vCell.y == 0.0 ? 1.0 : step(0.5, fract(uClock * 2.0 + (vCell.y > 1.5 ? 0.5 : 0.0)));
        vec2 at = vec2(vMapUv.x, (mix(0.0, floor(vCell.x + 0.5), on) + clamp(vMapUv.y, 0.01, 0.99)) / ${CELLS.length}.0);
        diffuseColor *= texture2D(map, at);
        diffuseColor.rgb *= mix(0.05, 1.0, on);
        ${back}
      `);
  };
}

/** Larger than life by a third, because it hangs over the barrier and is read from the far side of a run-off. */
const PANEL_W = 1.9;
const PANEL_H = 1.05;
const POST_H = 4.42;
/** Up to the lower edge of the lower panel, which clears a car against the barrier. */
const PANEL_FOOT_M = 2.15;
/** The pole stands this far behind the face of the barrier, behind the fence. */
const POLE_BACK_M = 0.5;
/** And carries the panels in front of the wire, this far toward the road. */
const PANEL_OUT_M = POLE_BACK_M + PANEL_W / 2 + 0.05;
/** The marshal's platform, high enough to see and be seen over the barrier. */
const STAND_H = 1.15;
const STAND_ASIDE_M = 1.5;
/** From the pole to the back of the platform, and its length along the road. */
const DEEP_M = STAND_ASIDE_M + 0.75, LONG_M = 2;
/** The ground behind a barrier is lower than the road as often as not. */
const FOOT_M = 2.6;

/** Pole and platform, in one piece. */
function postGeometry(): THREE.BufferGeometry {
  const m = new Model(6);
  m.box(0, -FOOT_M, 0, 0.14, POST_H + FOOT_M, 0.14, 0x8a9098);
  m.box(0, -FOOT_M, 0, 0.5, FOOT_M + 0.22, 0.5, 0x8d8f8c);
  // Two arms through the wire, with a panel hung on each pair.
  for (let p = 0; p < 2; p++) for (const up of [0.2, PANEL_H - 0.2]) {
    m.box(-(PANEL_OUT_M + PANEL_W / 2 - 0.1) / 2, PANEL_FOOT_M + p * (PANEL_H + 0.1) + up, 0, PANEL_OUT_M + PANEL_W / 2 - 0.1, 0.06, 0.06, 0x3a4048);
  }
  // Beside the panels and not behind them. The whole post is turned about where
  // this would put the marshal between the panels and the road.
  m.at(STAND_ASIDE_M, 0, 0, 0, () => {
    // Two cast blocks, one on the other, a step up the back, and a rail of tube round the top.
    m.box(0, -FOOT_M, 0, 1.3, FOOT_M + 0.58, 1.1, 0x8f918e);
    m.box(0, 0.6, 0, 1.26, STAND_H - 0.6, 1.06, 0x9b9d99);
    m.box(0, -FOOT_M, -0.68, 0.7, FOOT_M + 0.55, 0.26, 0x83857f);
    const pipe = 0xc4c9ce, x = 0.6, z = 0.5;
    for (const sx of [-x, x]) for (const sz of [-z, z]) m.box(sx, STAND_H, sz, 0.045, 1.02, 0.045, pipe);
    for (const y of [0.52, 0.98]) {
      for (const sx of [-x, x]) m.box(sx, STAND_H + y, 0, 0.04, 0.04, 2 * z, pipe);
      m.box(0, STAND_H + y, z, 2 * x, 0.04, 0.04, pipe);
    }
    // A board at its feet, orange and white.
    for (let k = 0; k < 5; k++) m.box(-0.48 + k * 0.24, STAND_H, z + 0.03, 0.24, 0.22, 0.025, k % 2 ? 0xe4e4e0 : 0xd9601c);
  });
  return m.solidGeometry();
}

/** One arm out in front with the flag and the other at the side. */
const WAVING = { ...POSTURES.stand, armPitch: 0.72, asymArm: 1.25, elbowBend: 0.62, armSpread: 0.2 };
/** The same in the other hand: the flag is always waved clear of the panels. */
const waving = (hand: number) => ({ ...WAVING, asymArm: WAVING.asymArm * hand });
/** Overalls every marshal in the world wears. */
const OVERALLS = 0xef6a14;

/** The arm swings from the shoulder and the hand from the wrist, side to side, and the stick with them. Radians. */
const ARM_SWING = 0.3, HAND_SWING = 0.52, HAND_TIP = 0.2, BEAT = 5.2;
/** Without a flag the arm hangs. */
const ARM_DOWN = 0.95;
/** Radius of the ring the fingers make round the stick, and the length of the hand that stays flat. */
const FIST_R = 0.03, PALM_M = 0.088;
/** How far the heel of the hand is up the sleeve. */
const SLEEVE_M = 0.02;
/** Where the thumb leaves the hand, and the ring it makes. */
const THUMB_H = 0.045, THUMB_U = 0.055, THUMB_R = 0.036;

/** What one marshal does with one arm: where it turns, and how the stick lies in the fist. */
interface Grasp { shoulder: THREE.Vector3; wrist: THREE.Vector3; stick: THREE.Matrix4 }

/**
 * Shuts one hand of a person who was built with both open, and says where a
 * stick goes through it. The fingers are wound round a ring in front of the
 * palm; the stick is the middle of the ring.
 */
function grasp(people: THREE.BufferGeometry, detail: CrewDetail, side: 0 | 1, joints: CrewJoints): Grasp {
  const shoulder = joints.shoulder[side], wrist = joints.hand[side];
  const { arm, fore } = crewArm(detail, 'staff', side);
  const at = people.getAttribute('position') as THREE.BufferAttribute, lit = people.getAttribute('normal') as THREE.BufferAttribute;
  // The hand: along the forearm, across the row of fingers with the thumb on top, and out of the palm. The right palm faces left.
  const along = wrist.clone().sub(joints.elbow[side]).normalize();
  const across = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
  const palm = new THREE.Vector3().crossVectors(across, along).multiplyScalar(side === 0 ? 1 : -1);
  // The hand was made to stop short of the sleeve. It goes up it, in the middle of the cuff.
  const bare = people.getAttribute('aBare'), skin = (i: number): boolean => fore[i] > 0.5 && bare.getX(i) > 0.5;
  const mid = (of: (i: number, u: number) => boolean): THREE.Vector3 => {
    const sum = new THREE.Vector3(), q = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i < fore.length; i++) if (of(i, q.fromBufferAttribute(at, i).sub(wrist).dot(along))) { sum.add(q); k++; }
    return sum.divideScalar(Math.max(k, 1));
  };
  let heel = Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < fore.length; i++) if (skin(i)) heel = Math.min(heel, v.fromBufferAttribute(at, i).sub(wrist).dot(along));
  const cuff = mid((i, u) => fore[i] > 0.5 && !skin(i) && u > -0.05);
  const moved = cuff.sub(mid((i, u) => skin(i) && u < heel + 0.03)).addScaledVector(along, -SLEEVE_M);
  const from = wrist.clone().add(moved);
  const ring = from.clone().addScaledVector(along, PALM_M).addScaledVector(palm, FIST_R);
  const limb = new Float32Array(arm.length * 3), p = new THREE.Vector3(), n = new THREE.Vector3(), axis = new THREE.Vector3().crossVectors(along, palm);
  for (let i = 0; i < arm.length; i++) {
    p.fromBufferAttribute(at, i);
    if (skin(i)) at.setXYZ(i, ...p.add(moved).toArray());
    p.sub(from);
    const u = p.dot(along), h = p.dot(palm), w = p.dot(across);
    limb.set([arm[i], fore[i] * THREE.MathUtils.smoothstep(u, -0.2, -0.02), side], i * 3);
    if (!skin(i)) continue;
    let turn = 0;
    if (h > THUMB_H && w > 0 && u < 0.125) {
      // The thumb comes round the other way and lies over the fingers.
      turn = -Math.min((h - THUMB_H) / THUMB_R, 2);
      const r = Math.max(THUMB_R - (u - THUMB_U - (h - THUMB_H) * 0.8), 0.014);
      p.set(0, 0, 0).addScaledVector(along, THUMB_U + THUMB_R - r * Math.cos(turn)).addScaledVector(palm, THUMB_H - r * Math.sin(turn)).addScaledVector(across, w).add(from);
    } else if (u > PALM_M) {
      turn = Math.min((u - PALM_M) / FIST_R, 4.2);
      const r = Math.max(FIST_R - h * (1 - Math.min(turn, 1) * 0.5), 0.016);
      p.copy(ring).addScaledVector(along, r * Math.sin(turn)).addScaledVector(palm, -r * Math.cos(turn)).addScaledVector(across, w);
    } else continue;
    at.setXYZ(i, p.x, p.y, p.z);
    lit.setXYZ(i, ...n.fromBufferAttribute(lit, i).applyAxisAngle(axis, turn).toArray());
  }
  people.setAttribute('aLimb', new THREE.BufferAttribute(limb, 3));
  // The cloth flies away from the body.
  const out = new THREE.Vector3(shoulder.x < 0 ? -1 : 1, 0, 0).addScaledVector(across, -across.x * (shoulder.x < 0 ? -1 : 1)).normalize();
  const stick = new THREE.Matrix4().makeBasis(out, across, new THREE.Vector3().crossVectors(out, across)).setPosition(ring);
  return { shoulder: shoulder.clone(), wrist: wrist.clone(), stick };
}
const _turn = new THREE.Matrix4(), _step = new THREE.Matrix4(), _tip = new THREE.Matrix4();

/** The same movement the shader gives the arm, for the stick in its hand. */
function swung(g: Grasp, clock: number, into: THREE.Matrix4): THREE.Matrix4 {
  const { shoulder: s, wrist: w } = g, beat = clock * BEAT;
  into.makeTranslation(s).multiply(_turn.makeRotationZ(ARM_SWING * Math.sin(beat))).multiply(_step.makeTranslation(w.x - s.x, w.y - s.y, w.z - s.z));
  return into.multiply(_turn.makeRotationZ(HAND_SWING * Math.sin(beat - 0.35))).multiply(_tip.makeRotationX(HAND_TIP * Math.sin(beat * 2)))
    .multiply(_step.makeTranslation(-w.x, -w.y, -w.z)).multiply(g.stick);
}

/** Moves the arm of a standing marshal, who is otherwise a statue. */
function waves(cloth: THREE.MeshStandardMaterial, clock: { value: number }, grasps: readonly Grasp[]): void {
  const base = cloth.onBeforeCompile;
  cloth.onBeforeCompile = (s, r) => {
    base.call(cloth, s, r);
    s.uniforms.uClock = clock;
    s.uniforms.uShoulder = { value: grasps.map((g) => g.shoulder) };
    s.uniforms.uWrist = { value: grasps.map((g) => g.wrist) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute vec3 aLimb;
        attribute float aWave;
        uniform float uClock;
        uniform vec3 uShoulder[2];
        uniform vec3 uWrist[2];
        mat3 aboutZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
        mat3 aboutX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        mat3 armTurn() { return aboutX(${ARM_DOWN.toFixed(2)} * (1.0 - aWave) * aLimb.x) * aboutZ(${ARM_SWING.toFixed(3)} * sin(uClock * ${BEAT.toFixed(2)}) * aWave * aLimb.x); }
        mat3 handTurn() { return aboutZ(${HAND_SWING.toFixed(3)} * sin(uClock * ${BEAT.toFixed(2)} - 0.35) * aWave * aLimb.y) * aboutX(${HAND_TIP.toFixed(3)} * sin(uClock * ${(BEAT * 2).toFixed(2)}) * aWave * aLimb.y); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = armTurn() * handTurn() * objectNormal;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        int of = int(aLimb.z + 0.5);
        transformed = uWrist[of] + handTurn() * (transformed - uWrist[of]);
        transformed = uShoulder[of] + armTurn() * (transformed - uShoulder[of]);`);
  };
}

/** A stick and a cloth, which the shader ripples. The hand that holds it does the rest. */
function flagGeometry(): THREE.BufferGeometry {
  const cloth = new THREE.PlaneGeometry(1.0, 0.76, 8, 3);
  cloth.translate(0.5, 0.82, 0);
  const stick = new THREE.CylinderGeometry(0.014, 0.014, 1.36, 5);
  stick.translate(0, 0.56, 0);
  const shaded = ([[cloth, 1], [stick, 0.09]] as const).map(([g, shade]) => {
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(shade), 3));
    return g;
  });
  const g = mergeGeometries(shaded);
  for (const s of shaded) s.dispose();
  return g;
}

const _flag = new THREE.Matrix4();

export class MarshalPosts {
  readonly root = new THREE.Group();

  private readonly panels: THREE.InstancedMesh;
  private readonly posts: THREE.InstancedMesh;
  private readonly flags: THREE.InstancedMesh;
  private readonly marshals: THREE.InstancedMesh[] = [];
  private readonly atlas = ledAtlas();
  private readonly clock = { value: 0 };
  /** Which picture each panel shows, and how it blinks: 0 steady, 1 and 2 in turns. */
  private readonly panelCells: THREE.InstancedBufferAttribute;
  private readonly flagCells: THREE.InstancedBufferAttribute;
  /** Per post: which way round its marshal is, where they stand, and which one of their mesh they are. */
  private readonly stood: { hand: 0 | 1; at: THREE.Matrix4; n: number }[] = [];
  private readonly waving: THREE.InstancedBufferAttribute[] = [];
  private readonly grasps: Grasp[];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  /** Signal each post is currently showing, so colours are written on change. */
  private readonly shown: FlagSignal[] = [];
  private readonly colour = new THREE.Color();
  private safe = SAFE_COLOURS.value;

  readonly count: number;

  constructor(track: TrackSpline, sectorCount: number, low = false, world: WorldModel = buildWorldModel(track)) {
    this.count = sectorCount;

    const panelGeo = new THREE.PlaneGeometry(PANEL_W, PANEL_H);
    const postGeo = postGeometry();
    const flagGeo = flagGeometry();
    this.geometries.push(panelGeo, postGeo, flagGeo);
    this.panelCells = new THREE.InstancedBufferAttribute(new Float32Array(sectorCount * 4), 2);
    this.flagCells = new THREE.InstancedBufferAttribute(new Float32Array(sectorCount * 2), 2);
    panelGeo.setAttribute('aCell', this.panelCells);
    flagGeo.setAttribute('aCell', this.flagCells);

    const panelMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, map: this.atlas });
    // Lamps on one side of it and a plain sheet of metal on the other.
    useCells(panelMat, this.clock, '', 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.012);');
    const flagMat = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, roughness: 0.9, vertexColors: true, map: this.atlas, emissive: 0xffffff, emissiveIntensity: 0.0,
    });
    // The cloth trails the stick.
    useCells(flagMat, this.clock, /* glsl */`
      float far = clamp(position.x, 0.0, 1.1);
      float beat = uClock * ${BEAT.toFixed(2)};
      float swing = 0.8 * (sin(beat - far * 0.55) - sin(beat));
      transformed.z += sin(position.x * 5.0 - uClock * 13.0) * 0.11 * far;
      transformed = vec3(
        transformed.x * cos(swing) - transformed.y * sin(swing),
        transformed.x * sin(swing) + transformed.y * cos(swing),
        transformed.z);
    `);
    const postMat = wear(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }), low ? 'low' : 'high', { top: 'slabs', panel: [9, 9] });
    this.materials.push(panelMat, postMat, flagMat);

    // Two panels per post; one post structure per marshalling sector.
    this.panels = new THREE.InstancedMesh(panelGeo, panelMat, sectorCount * 2);
    this.posts = new THREE.InstancedMesh(postGeo, postMat, sectorCount);
    this.panels.frustumCulled = false;
    this.posts.frustumCulled = false;
    this.flags = new THREE.InstancedMesh(flagGeo, flagMat, sectorCount);
    this.flags.frustumCulled = false;
    this.flags.count = 0;
    this.flags.visible = false;
    for (let i = 0; i < sectorCount; i++) this.flags.setColorAt(i, this.colour.setHex(0xffffff));
    this.root.add(this.panels, this.posts, this.flags);

    const cloth = crewMaterial(null, 'staff');
    this.materials.push(cloth);
    const build = { ...CREW_BUILD_STOCK, accentSleeves: false };
    this.grasps = ([-1, 1] as const).map((hand) => {
      const people = standingCrew([{
        posture: waving(hand), build, team: OVERALLS, at: new THREE.Matrix4(), detail: low ? CREW_DETAIL_LOW : CREW_DETAIL_HIGH,
      }], 'staff');
      this.geometries.push(people);
      const lit = new THREE.InstancedBufferAttribute(new Float32Array(sectorCount), 1);
      people.setAttribute('aWave', lit);
      this.waving.push(lit);
      const side = hand > 0 ? 1 : 0, joints = poseCrew(waving(hand), makeCrewJoints(), build);
      const mesh = new THREE.InstancedMesh(people, cloth, sectorCount);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.marshals.push(mesh);
      this.root.add(mesh);
      return grasp(people, low ? CREW_DETAIL_LOW : CREW_DETAIL_HIGH, side, joints);
    });
    waves(cloth, this.clock, this.grasps);

    const places = berths(track, world);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion(), turned = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const euler = new THREE.Euler();

    for (let i = 0; i < sectorCount; i++) {
      // The post stands at the START of the sector it signals, so a driver
      // reads it on the way in. A post at the exit would be telling you about
      // a hazard you have already hit.
      const from = (i / sectorCount) * track.length;
      const near = track.indexAt(from);

      // Which side of the road? The outside of the corner, where the marshals
      // actually stand, because the inside is where the cars are. Sign of the
      // normal against the racing line offset gives that for free: the line
      // hugs the inside, so the far side from the line is the outside.
      const wanted = Math.sign(track.lineOffset[near]) < 0 ? -1 : 1;

      // Behind the barrier, with the panels held out over it. Never in front of it:
      // out in the gravel is where the cars end up.
      const berth = places.find(from, wanted, POLE_BACK_M - 0.25, DEEP_M, LONG_M)
        ?? places.find(from, wanted, POLE_BACK_M - 0.25, DEEP_M, LONG_M, 400);
      if (berth) places.take(berth, POLE_BACK_M - 0.25, DEEP_M, LONG_M);
      const s = berth?.s ?? from, idx = berth?.node ?? near, side = berth?.side ?? wanted;
      const off = side * ((berth?.wall ?? track.width[idx] * 0.5 + 14) + POLE_BACK_M);

      const x = track.px[idx] + track.nx[idx] * off;
      const z = track.pz[idx] + track.nz[idx] * off;
      const y = track.elevationAt(s);

      // Face back down the road, so the panel is square-on to an approaching
      // car rather than edge-on.
      const heading = Math.atan2(track.tx[idx], track.tz[idx]);
      euler.set(0, heading + Math.PI, 0);
      q.setFromEuler(euler);

      // Which way is away from the road, in the post's own frame.
      const outward = Math.cos(heading + Math.PI) * track.nx[idx] * side - Math.sin(heading + Math.PI) * track.nz[idx] * side;
      pos.set(x, y, z);
      turned.setFromAxisAngle(up, heading + (outward > 0 ? Math.PI : 0));
      m.compose(pos, turned, scale);
      this.posts.setMatrixAt(i, m);

      // On the platform, looking back at the cars the way the panels do.
      const hand = outward > 0 ? 1 : 0;
      const stood = new THREE.Matrix4().compose(new THREE.Vector3(STAND_ASIDE_M, STAND_H, 0).applyMatrix4(m), q, scale);
      const who = this.marshals[hand];
      this.stood.push({ hand, at: stood, n: who.count });
      who.setMatrixAt(who.count++, stood);

      for (let p = 0; p < 2; p++) {
        // In front of the wire, on the driver's side of the arms that carry it.
        const hung = -side * PANEL_OUT_M;
        pos.set(x + track.nx[idx] * hung - track.tx[idx] * 0.06, y + PANEL_FOOT_M + PANEL_H * (1.5 - p) + 0.1 * (1 - p), z + track.nz[idx] * hung - track.tz[idx] * 0.06);
        m.compose(pos, q, scale);
        this.panels.setMatrixAt(i * 2 + p, m);
      }

      this.shown.push('green');
      this.setPanels(i, 'green');
    }

    for (const who of this.marshals) {
      who.visible = who.count > 0;
      who.instanceMatrix.needsUpdate = true;
    }
    this.posts.instanceMatrix.needsUpdate = true;
    this.panels.instanceMatrix.needsUpdate = true;
    if (this.panels.instanceColor) this.panels.instanceColor.needsUpdate = true;
  }

  private setPanels(post: number, sig: FlagSignal): void {
    // Behind the safety car, real or not, the letters are above and a yellow lamp blinks below them.
    const car = sig === 'safety-car' || sig === 'vsc';
    const both = sig === 'double-yellow' || sig === 'red' || car;
    const blinks = sig === 'yellow' || sig === 'double-yellow';
    for (let p = 0; p < 2; p++) {
      const lit = p === 0 || both;
      const shows: FlagSignal = car && p === 1 ? 'yellow' : sig;
      this.panelCells.setXY(post * 2 + p, CELLS.indexOf(lit ? SIGNAL_CELL[shows] : 'off'), lit && (blinks || shows !== sig) ? 1 + p : 0);
      // A lamp, not paint: bright enough to glow. Green is on all lap, so not that.
      this.colour.setHex(!lit ? UNLIT : sig === 'green' && SAFE_COLOURS.value ? GREEN_AS_BLUE : SIGNAL_COLOUR[shows]);
      if (lit && sig !== 'green') this.colour.multiplyScalar(2.4);
      this.panels.setColorAt(post * 2 + p, this.colour);
    }
  }

  /**
   * Shows what race control is showing.
   *
   * Called once per rendered frame, but the buffers are only uploaded when a
   * post actually changed — which across a whole green-flag lap is never.
   *
   * @param finishing the chequered flag is out at the line, whatever else is.
   */
  update(rc: RaceControlManager, dt = 1 / 60, finishing = false): void {
    this.clock.value = (this.clock.value + dt) % 600;
    let dirty = false;
    const recolour = this.safe !== SAFE_COLOURS.value;
    this.safe = SAFE_COLOURS.value;
    for (let i = 0; i < this.count; i++) {
      const sig = finishing && i === 0 ? 'chequered' : rc.signalForSector(i);
      if (sig === this.shown[i] && !recolour) continue;
      this.shown[i] = sig;
      this.setPanels(i, sig);
      dirty = true;
    }
    if (dirty) {
      this.panelCells.needsUpdate = true;
      if (this.panels.instanceColor) this.panels.instanceColor.needsUpdate = true;
    }
    if (!dirty && this.flags.count === 0) return;

    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const cloth = FLAG_COLOUR[this.shown[i]];
      // There is one chequered flag, and it is waved at the line.
      const { hand, at, n: who } = this.stood[i], waved = cloth !== undefined && (this.shown[i] !== 'chequered' || i === 0);
      if (dirty) this.waving[hand].setX(who, waved ? 1 : 0);
      if (!waved) continue;
      this.flags.setMatrixAt(n, swung(this.grasps[hand], this.clock.value, _flag).premultiply(at));
      this.flags.setColorAt(n, this.colour.setHex(cloth));
      this.flagCells.setXY(n, CELLS.indexOf(this.shown[i] === 'chequered' ? 'chequer' : 'plain'), 0);
      n++;
    }
    this.flags.count = n;
    this.flags.visible = n > 0;
    this.flags.instanceMatrix.needsUpdate = true;
    if (!dirty) return;
    for (const w of this.waving) w.needsUpdate = true;
    this.flagCells.needsUpdate = true;
    if (this.flags.instanceColor) this.flags.instanceColor.needsUpdate = true;
  }

  /** Where the marshal at this post holds a flag, in the world. */
  handAt(post: number, into: THREE.Vector3): THREE.Vector3 {
    const { hand, at } = this.stood[post];
    return into.setFromMatrixPosition(this.grasps[hand].stick).applyMatrix4(at);
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.atlas.dispose();
    this.panels.dispose();
    this.flags.dispose();
    this.posts.dispose();
    for (const who of this.marshals) {
      who.dispose();
      const cloth = who.material as THREE.MeshStandardMaterial;
      cloth.map?.dispose();
      cloth.normalMap?.dispose();
    }
  }
}
