import * as THREE from 'three';
import {
  PartsBin, chamferBox, chamferCylinder, quadXY, rand, structureMaterial,
} from './ChamferKit';
import {
  BONE,
  CREW_DETAIL_HIGH, CREW_DETAIL_LOW, POSTURES, crewBuild,
  type CrewDetail, type PostureName,
} from './CrewFigure';
import { crewMaterial, standingCrew, type Standing } from './CrewBody';
import { crowdGeometry, crowdMaterial, fill, seated } from './Crowd';
import { buildGrandstandGeometry, FRONT_ROW_M, grandstandPreset } from './Grandstands';
import { crowdSheet } from './WorldAssets';
import { wear } from './Wear';
import { lookOf } from '../data/tracks/looks';
import { buildPlinths, standFloor } from './Terraces';
import { TEAMS, type Team } from '../data/teams';
import { getCompound } from '../data/tires';
import { gantryGeometry } from './PitKit';
import { coveredCar, noseCone } from './GarageKit';
import { Vec2 } from '../core/MathUtils';
import {
  isPaddockGround,
  pitLaneGeometry,
  PIT_APRON_HEIGHT_M,
  PIT_BAY_PITCH_M,
  PIT_GARAGE_COUNT,
  PIT_GARAGE_DEPTH_M,
  PIT_WALL_HEIGHT_M,
} from '../track/PitGeometry';
import { buildKeepOutField, CAR_REACH_M } from '../track/WorldObstacles';
import type { WorldModel } from '../track/WorldObstacles';
import type { TrackSpline } from '../track/TrackSpline';

/**
 * The paddock: pit garages, the pit building above them, team hospitality and
 * transporters behind, the crew standing at the boxes, and the main grandstand
 * facing the whole thing across the track.
 *
 * A session that starts in the garage opens looking at this, so it is the first
 * thing anyone sees. Before it existed the pit lane was a grey strip with cars
 * on it and open grass behind — which is not what a pit lane is. A pit lane is
 * a *street*: a wall on one side, a continuous two-storey building on the
 * other, ten open boxes lit from inside, equipment on the apron, and forty
 * people standing around in team kit. The buildings are the reason it feels
 * enclosed, and the people are the reason it feels occupied.
 *
 * Everything here is built once at session load and never moves, so it is all
 * merged down to a handful of draw calls:
 *
 *   1. every opaque structure in the paddock — garages, pit building,
 *      hospitality, transporters, equipment and the crew — as one merged,
 *      vertex-coloured buffer,
 *   2. the team boards, sharing one generated texture atlas,
 *   3. the glazing,
 *   4. the garage interior lights,
 *   5. the main grandstands, as one instanced mesh.
 *
 * THE PEOPLE HERE ARE THE ONES WHO NEVER MOVE.
 *
 * A couple of mechanics inside each box and the engineers on each pit wall
 * stand — the population of a pit lane between stops. They are merged into the
 * buffer above and then cost nothing at all, for ever, which is the whole
 * reason for merging rather than instancing them.
 *
 * The twenty-three who actually work on a car are NOT here. They are in
 * `PitCrew.ts`, instanced and animated, and there is exactly one such crew:
 * they come over the wall when their car is on its way in and go back
 * afterwards. This file used to build them too — eleven figures at each of ten
 * garages, frozen mid-task, permanently, whether or not anything was happening
 * — which is a hundred and ten people performing a pit stop on twenty cars that
 * were not there, all race.
 *
 * The figure itself lives in `CrewFigure.ts` and is shared with the working
 * crew, so the mechanic leaning on a bench and the gunman on a wheel nut are
 * the same person built two different ways.
 */

export interface PaddockScene {
  root: THREE.Group;
  dispose(): void;
}

/**
 * Garage bay pitch: one bay per team, and a team runs two cars, so a bay is two
 * pit boxes wide. Taking it from the shared pit geometry rather than picking a
 * number is what puts the garage opening around the two cars that actually park
 * in it.
 */
const BAY_PITCH = PIT_BAY_PITCH_M;
const _at = new Vec2();
/** Garages in the row, whether or not there is a team for every one of them. */
const BAYS = PIT_GARAGE_COUNT / 2;
/**
 * Depth of a garage box from the opening to the back wall, metres.
 *
 * Shared with the pit lane's plan, because the race engine parks a car that
 * takes no further part in a qualifying segment inside this bay and has to
 * agree with the buildings about how deep it is.
 */
const BAY_DEPTH = PIT_GARAGE_DEPTH_M;
/** Height of the garage opening's soffit, metres. */
const BAY_CLEAR = 4.4;
/** The garage floor, a coat of paint above the apron. */
const FLOOR_TOP = PIT_APRON_HEIGHT_M + 0.004;
/** Ground-floor height of the pit building, metres. */
const FLOOR_H = 5.3;

const CONCRETE = 0xb0b4b9;
const CONCRETE_DARK = 0x6e737a;
const STEEL = 0x9aa2ac;
const STEEL_DARK = 0x3c424a;
const APRON = 0x5f656b;
const FLOOR = 0x565c64;
const TARMAC = 0x33363c;
const RUBBER = 0x141518;
/**
 * Tinted architectural glazing.
 *
 * `0x24404f` until 2026-08-03, chosen against `metalness: 0.7`. It is the
 * DIFFUSE half of the window — the dark interior seen through the tint — and
 * the reflection is the material's Fresnel term, not this. Rescaled by 0.306
 * when the metalness came down to the dielectric floor, so that the diffuse
 * term lands where it already was instead of jumping 3.3x; the derivation is on
 * the glazing material at the bottom of this file.
 */
const GLAZING_TINT = 0x11222b;
/**
 * The other two surfaces drawn with the glazing material.
 *
 * `0x0a1a26` and `0x0d2430` until 2026-08-03. They are not windows — they are
 * the monitors on a garage's back wall and the screens on the pit-wall stand —
 * but they are in the same merged bin and therefore take the same BRDF, so the
 * metalness correction below moves them too and their albedos have to move
 * with it or they would triple in lightness for free. Rescaled by the SAME
 * 0.306, which is the whole rule: the material's metalness changed, so every
 * vertex colour feeding it is scaled so the diffuse term lands where it was.
 * A dark screen is a dark screen either way.
 */
const MONITOR_TINT = 0x030a12;

/**
 * Re-exported for the circuit builder, which suppresses trackside furniture
 * along the paddock. It lives with the rest of the pit lane's plan now, so the
 * headless simulation can use it without pulling in Three.js.
 */
export { isPaddockGround };

/** Says whether a spot is in the yard behind the garages, where nothing grows. */
export function paddockYard(track: TrackSpline): (x: number, z: number) => boolean {
  if (track.def.scenery === 'street') return () => false;
  const pit = pitLaneGeometry(track.def, track.length), bays = PIT_GARAGE_COUNT / 2;
  const i = track.indexAt((((pit.rowAnchorS - ((bays - 1) * BAY_PITCH) / 2) % track.length) + track.length) % track.length);
  return (x, z) => {
    const dx = x - track.px[i], dz = z - track.pz[i];
    const out = (dx * track.nx[i] + dz * track.nz[i]) * pit.sign, along = dx * track.tx[i] + dz * track.tz[i];
    return out > pit.garageFace - 4 && out < pit.garageFace + BAY_DEPTH + 72 && Math.abs(along) < (BAY_PITCH * bays + 46) / 2;
  };
}

/**
 * The team boards over each garage, as one texture atlas.
 *
 * One row per team, so all ten boards are a single draw call and a single
 * texture. Drawn in the visual language of a real pit-lane fascia: a flat field
 * of the team's colour, a hard accent flash, the entry code set large, and the
 * full name in condensed caps beside it.
 */
function makeTeamBoardAtlas(teams: readonly Team[]): THREE.Texture {
  const w = 512;
  const h = 96;
  const n = BAYS;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h * n;
  const ctx = canvas.getContext('2d')!;

  teams.forEach((team, i) => {
    const y = i * h;
    const col = '#' + team.colour.toString(16).padStart(6, '0');
    const acc = '#' + team.accent.toString(16).padStart(6, '0');

    ctx.fillStyle = col;
    ctx.fillRect(0, y, w, h);

    // Accent flash across the right-hand third.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, w, h);
    ctx.clip();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.moveTo(w * 0.74, y);
    ctx.lineTo(w, y);
    ctx.lineTo(w, y + h);
    ctx.lineTo(w * 0.62, y + h);
    ctx.closePath();
    ctx.fill();
    // A shadow line under the top edge: fascias are extruded panels, and the
    // line is what says so.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, y, w, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + h - 6, w, 6);
    ctx.restore();

    // Pick text colours that survive on either field.
    const lum = ((team.colour >> 16 & 255) * 0.299 + (team.colour >> 8 & 255) * 0.587 + (team.colour & 255) * 0.114) / 255;
    ctx.fillStyle = lum > 0.6 ? '#14171c' : '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '800 58px Helvetica, Arial, sans-serif';
    ctx.fillText(team.code, 22, y + h * 0.52);
    // Clear of the short name before it, and done before the accent begins.
    const nameX = 22 + ctx.measureText(team.code).width + 20;

    ctx.font = '700 34px Helvetica, Arial, sans-serif';
    let size = 34;
    const name = team.name.toUpperCase();
    while (ctx.measureText(name).width > w * 0.64 - nameX && size > 14) {
      size -= 1;
      ctx.font = '700 ' + size + 'px Helvetica, Arial, sans-serif';
    }
    ctx.fillText(name, nameX, y + h * 0.54);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * A board quad for team `index`, sized `w` x `h`, facing -Z in the local frame.
 *
 * The UVs run along -X because the board is read by someone standing in front
 * of it looking down +Z: in a right-handed frame that viewer's right hand
 * points along -X, so text laid out along +X comes out mirrored. This is the
 * same trap the trackside hoardings fell into.
 */
/**
 * The garage telemetry screens, as one three-page atlas.
 *
 * The monitors above the benches were `MONITOR_TINT` — a dark tint in the
 * glazing bin, i.e. switched off, in every garage, all weekend. A working
 * garage is built around its screens; six dead rectangles over the benches
 * read as a showroom after hours.
 *
 * Three pages — a lap-trace plot, a timing page, a track map with sectors — so
 * adjacent monitors differ the way a real bench does. Drawn with bars and
 * traces rather than legible text: the largest of these screens is 0.85m wide
 * and is seen from the pit lane several metres away, so what the eye can
 * actually resolve is the STRUCTURE of a page (rows, a bright trace, a loop
 * with coloured sectors) and a page drawn at that level is honest at every
 * distance, whereas rendered text would alias into noise exactly where it is
 * most looked at.
 *
 * The material is unlit, like the ceiling strips, so the pages glow through
 * the bloom pass — which is most of what "the screens are on" looks like from
 * outside a real garage at night.
 *
 * STATIC, deliberately. Live-updating these means a canvas upload per second
 * for pixels nobody can resolve into figures; what sells the screens is that
 * they are lit and structured, not that the numbers move. The one screen in
 * the game whose numbers must move is the timing tower, and it is HUD.
 */
function makeTelemetryAtlas(): THREE.Texture {
  const w = 256;
  const rowH = 144;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = rowH * 3;
  const g = canvas.getContext('2d')!;

  let seed = 0x1234abcd;
  const rnd = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // --- Page 0: the lap traces --------------------------------------------
  {
    const y0 = 0;
    g.fillStyle = '#081018';
    g.fillRect(0, y0, w, rowH);
    g.strokeStyle = 'rgba(90,110,140,0.25)';
    g.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.moveTo(0, y0 + (rowH / 6) * i);
      g.lineTo(w, y0 + (rowH / 6) * i);
      g.stroke();
    }
    // Speed: a smooth line that dives for the corners.
    g.strokeStyle = '#6fd7ff';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const t = x / w;
      const v = 0.25 + 0.45 * Math.abs(Math.sin(t * 9.4)) * (0.6 + 0.4 * Math.sin(t * 3.1));
      const y = y0 + rowH * (0.92 - v * 0.75);
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // Throttle: green, saturating flat-out then collapsing.
    g.strokeStyle = '#39d353';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let x = 0; x <= w; x += 3) {
      const t = x / w;
      const th = Math.sin(t * 9.4) > 0.1 ? 0.98 : 0.08 + rnd() * 0.1;
      const y = y0 + rowH * (0.92 - th * 0.28);
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // The header strip.
    g.fillStyle = '#12233a';
    g.fillRect(0, y0, w, 14);
    g.fillStyle = '#9fd8ff';
    g.fillRect(6, y0 + 5, 42, 4);
  }

  // --- Page 1: the timing page --------------------------------------------
  {
    const y0 = rowH;
    g.fillStyle = '#060c14';
    g.fillRect(0, y0, w, rowH);
    g.fillStyle = '#12233a';
    g.fillRect(0, y0, w, 16);
    g.fillStyle = '#cfe6ff';
    g.fillRect(6, y0 + 6, 58, 4);
    for (let r = 0; r < 8; r++) {
      const ry = y0 + 20 + r * 15;
      if (r % 2 === 0) {
        g.fillStyle = 'rgba(120,150,190,0.06)';
        g.fillRect(0, ry - 2, w, 15);
      }
      // Position block, name bar, gap bar. Row three is "us", highlighted.
      g.fillStyle = r === 2 ? '#ffd21f' : '#3c516b';
      g.fillRect(6, ry, 10, 9);
      g.fillStyle = r === 2 ? '#ffe98a' : '#8aa3c2';
      g.fillRect(22, ry + 2, 52 + rnd() * 26, 5);
      g.fillStyle = r === 2 ? '#fff' : '#5f7896';
      g.fillRect(w - 66, ry + 2, 44, 5);
    }
  }

  // --- Page 2: the map with live sectors ----------------------------------
  {
    const y0 = rowH * 2;
    g.fillStyle = '#081018';
    g.fillRect(0, y0, w, rowH);
    const cx = w * 0.5;
    const cy = y0 + rowH * 0.54;
    // A circuit-ish loop: an ellipse warped by two harmonics, drawn three
    // times in the three sector colours.
    const SECTORS = ['#c04dff', '#00d95f', '#ffd21f'];
    for (let sct = 0; sct < 3; sct++) {
      g.strokeStyle = SECTORS[sct];
      g.lineWidth = 2.5;
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = ((sct * 40 + i) / 120) * Math.PI * 2;
        const r = 46 + 12 * Math.sin(a * 3.2) + 6 * Math.sin(a * 5.1);
        const x = cx + Math.cos(a) * r * 1.35;
        const y = cy + Math.sin(a) * r * 0.78;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#12233a';
    g.fillRect(0, y0, w, 14);
    g.fillStyle = '#9fd8ff';
    g.fillRect(6, y0 + 5, 34, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A screen quad mapped to one page of the telemetry atlas, facing +Z. */
function telemetryQuad(page: number, w: number, h: number): THREE.BufferGeometry {
  const g = quadXY(w, h);
  const v0 = 1 - (page + 1) / 3;
  const v1 = 1 - page / 3;
  g.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, v0, 1, v0, 1, v1,
    0, v0, 1, v1, 0, v1,
  ], 2));
  return g;
}

function boardQuad(index: number, w: number, h: number): THREE.BufferGeometry {
  const g = quadXY(w, h);
  const n = BAYS;
  const v0 = 1 - (index + 1) / n;
  const v1 = 1 - index / n;
  g.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, v0, 1, v0, 1, v1,
    0, v0, 1, v1, 0, v1,
  ], 2));
  // quadXY faces +Z; turn it to face -Z. The turn is what puts u = 1 on the
  // reader's right; laying the UVs out mirrored *and* turning the quad cancels
  // out and prints the team's name backwards.
  g.rotateY(Math.PI);
  return g;
}

/**
 * Tessellation for the whole paddock, chosen once per session.
 *
 * Module-level rather than threaded, because the paddock is assembled by about
 * thirty small builders and every one of them would otherwise have to carry a
 * parameter it makes no other use of. `buildPaddock` sets this before it builds
 * anything and the whole assembly is synchronous, so there is no window in
 * which two tiers could be live at once.
 *
 * Before this existed the quality tier controlled the crowd COUNT and nothing
 * else — every radial segment and every chamfer in the file was a literal, so
 * the high tier rendered exactly the same faceting as a phone did.
 */
interface PaddockDetail {
  /** Radial segments on a lathe: tyres, drums, poles, wheels. */
  round: number;
  /** Chamfer applied to the small parts that used to have none, in metres. */
  trim: number;
  /** How finely the people are tessellated. */
  crew: CrewDetail;
}

const DETAIL_HIGH: PaddockDetail = { round: 20, trim: 0.012, crew: CREW_DETAIL_HIGH };
const DETAIL_LOW: PaddockDetail = { round: 8, trim: 0, crew: CREW_DETAIL_LOW };
let D: PaddockDetail = DETAIL_HIGH;

/** A four-cornered block standing on `foot`, whose corners carry the ground's own height. */
function prism(foot: readonly THREE.Vector3[], y0: number, y1: number): THREE.BufferGeometry {
  const lo = foot.map((p) => p.clone().setY(p.y + y0));
  const hi = foot.map((p) => p.clone().setY(p.y + y1));
  const out: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void => {
    for (const p of [a, b, c, a, c, d]) out.push(p.x, p.y, p.z);
  };
  for (let i = 0; i < 4; i++) quad(lo[(i + 1) % 4], lo[i], hi[i], hi[(i + 1) % 4]);
  quad(hi[0], hi[3], hi[2], hi[1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** A roll cabinet: drawers with handles, a steel worktop, four castors. */
function toolCabinet(bin: PartsBin, colour: THREE.Color, x: number, y: number, z: number): void {
  const put = (w: number, h: number, d: number, c: THREE.ColorRepresentation, dx: number, dy: number, dz: number): void => {
    const g = chamferBox(w, h, d, D.trim);
    bin.add(g, c, x + dx, y + dy, z + dz);
    g.dispose();
  };
  put(1.5, 0.78, 0.56, 0x23272d, 0, 0.52, 0);
  put(1.56, 0.05, 0.62, 0xaab0b7, 0, 0.94, 0);
  const rows = [0.12, 0.12, 0.17, 0.24];
  let top = 0.89;
  for (const h of rows) {
    for (const dx of [-0.37, 0.37]) {
      put(0.7, h - 0.015, 0.03, colour, dx, top - h / 2, -0.29);
      put(0.56, 0.018, 0.03, 0xc4c9cf, dx, top - 0.03, -0.312);
    }
    top -= h;
  }
  for (const dx of [-0.62, 0.62]) for (const dz of [-0.2, 0.2]) put(0.05, 0.13, 0.13, RUBBER, dx, 0.065, dz);
}

/** Somebody who stands or sits here all weekend, none of them quite like the next. */
function person(team: number, pose: PostureName, seed: number, at: THREE.Matrix4, detail: CrewDetail): Standing {
  const posture = { ...POSTURES[pose] };
  const r = rand(team * 0.017 + seed * 3.1 + 7);
  posture.spineLean += (r - 0.5) * 0.16;
  posture.armPitch += (rand(seed * 1.7 + 3) - 0.5) * 0.3;
  posture.armSpread += (rand(seed * 2.3 + 11) - 0.5) * 0.12;
  posture.stance += (rand(seed * 0.9 + 5) - 0.5) * 0.2;
  return { posture, build: crewBuild(seed + 1), team, at, detail };
}

/** A stack of tyres, as they sit at the back of every garage. */
function tyreStack(bin: PartsBin, x: number, y: number, z: number, n: number, band: number): void {
  const tyre = chamferCylinder(0.36, 0.31, D.round, 0.05);
  const stripe = chamferCylinder(0.362, 0.06, D.round, 0.02);
  for (let i = 0; i < n; i++) {
    const yy = y + 0.155 + i * 0.325;
    bin.add(tyre, RUBBER, x, yy, z);
    bin.add(stripe, band, x, yy + 0.1, z);
  }
  tyre.dispose();
  stripe.dispose();
}

/**
 * Builds the whole paddock for a circuit.
 *
 * `quality` halves the crowd, the crew and the tyre stacks and drops the
 * transporters, because on a phone the paddock is 30% of the frame for the
 * first ten seconds of a session and nothing after that.
 */
export function buildPaddock(
  track: TrackSpline, quality: 'low' | 'high', world: WorldModel,
  groundAt?: (x: number, z: number) => number,
  /**
   * Whose garages these are, in the order of the entry list. A Formula 3 race
   * is not run out of McLaren's garage, and the team a player owns has one.
   */
  teams: readonly Team[] = TEAMS,
): PaddockScene {
  const root = new THREE.Group();
  root.name = 'paddock';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const low = quality === 'low';
  // Set before anything is built; see the note on PaddockDetail.
  D = low ? DETAIL_LOW : DETAIL_HIGH;

  // The pit complex's cross-section, shared with the circuit builder and the
  // race engine: where the wall stands, where the fast lane runs, and where the
  // garage frontage is. Building the garages off the same numbers is what keeps
  // the opening lined up with the box the car actually stops in.
  const pit = pitLaneGeometry(track.def, track.length);
  /** +1 if the pit lane is left of the centreline, -1 if right. */
  const dir = pit.sign;
  /** Local z of the pit wall's centre: negative, because it is track-side. */
  const wallZ = pit.wallMag - pit.garageFace;

  // Bins are per material, and there are only four of them for the whole
  // paddock.
  const solid = new PartsBin();
  const boards = new PartsBin();
  const glass = new PartsBin();
  const lights = new PartsBin();

  /**
   * The frame for a structure standing beside the pit lane at lap distance `s`.
   *
   *   +X runs along the lane, +Y is up, +Z points away from the track.
   *
   * `-dir` on the tangent keeps the basis right-handed whichever side of the
   * circuit the pit lane is on; without it the basis is a reflection on
   * right-hand pit lanes, every triangle winds backwards, and the entire
   * paddock renders inside-out.
   *
   * The floor follows the hill for `reach` metres either way. Laid flat, one end
   * of a garage at Zandvoort was half a metre under the grass. Walls stay upright.
   */
  const frameAt = (s: number, lateral: number, reach = BAY_PITCH / 2): THREE.Matrix4 => {
    const i = track.indexAt(s);
    const tx = track.tx[i], tz = track.tz[i];
    const nx = track.nx[i], nz = track.nz[i];
    // Where the boxes are painted, and not at the last node of the track before that: those are three metres apart.
    const { x: ox, y: oz } = track.toWorld(s, lateral, _at);
    const heightAt = (at: number): number => track.elevationAt(at);
    const climb = reach > 0 ? -dir * (heightAt(s + reach) - heightAt(s - reach)) / (2 * reach) : 0;
    const m = new THREE.Matrix4();
    m.set(
      -dir * tx, 0, dir * nx, ox,
      climb, 1, 0, heightAt(s),
      -dir * tz, 0, dir * nz, oz,
      0, 0, 0, 1,
    );
    return m;
  };

  // ---------------------------------------------------------------------------
  // Garage row
  // ---------------------------------------------------------------------------
  //
  // One bay per team, centred on that team's two pit boxes, so the car you are
  // sitting in at a garage start is sitting in its own team's garage.
  // The row is as long as the biggest grid needs. A smaller one leaves the last
  // garages with their shutters down.
  const bayCount = BAYS;
  const boardTex = makeTeamBoardAtlas(teams);
  const screens = new PartsBin();
  const people: Standing[] = [];
  const telemetryTex = makeTelemetryAtlas();
  const frontLat = dir * pit.garageFace;
  /**
   * Lap distance of the centre of team `k`'s bay: the midpoint of the team's
   * two pit boxes, off the same anchor the painted boxes are laid out from.
   */
  const bayS = (k: number) => pit.rowAnchorS - k * BAY_PITCH;

  /** A garage nobody has this season: bare concrete and a shutter. */
  const emptyBay = (k: number): void => {
    const bay = new PartsBin();
    const half = BAY_PITCH / 2;
    const box = (w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z: number): void => {
      const g = chamferBox(w, h, d, 0.05);
      bay.add(g, c, x, y, z);
      g.dispose();
    };
    box(BAY_PITCH, 0.14, 3.4, APRON, 0, PIT_APRON_HEIGHT_M - 0.07, -1.6);
    for (const x of [-half + 0.55, half - 0.55]) {
      box(1.1, FLOOR_H, BAY_DEPTH + 0.6, CONCRETE_DARK, x, FLOOR_H * 0.5, BAY_DEPTH * 0.5);
    }
    box(BAY_PITCH - 2.2, FLOOR_H, 0.4, CONCRETE_DARK, 0, FLOOR_H * 0.5, BAY_DEPTH + 0.2);
    box(BAY_PITCH, FLOOR_H - BAY_CLEAR, 1.5, CONCRETE, 0, (FLOOR_H + BAY_CLEAR) * 0.5, -0.3);
    // Slats, so it reads as a shutter and not as a wall.
    const slats = 8;
    for (let i = 0; i < slats; i++) {
      box(BAY_PITCH - 2.2, BAY_CLEAR / slats - 0.05, 0.16, 0xaeb4bb, 0, (i + 0.5) * BAY_CLEAR / slats, 0.3);
    }
    box(BAY_PITCH - 2.2, BAY_CLEAR, 0.08, STEEL_DARK, 0, BAY_CLEAR * 0.5, 0.36);
    const g = bay.merge();
    if (g) { g.applyMatrix4(frameAt(bayS(k), frontLat)); solid.addPrepared(g); }
  };

  for (let k = 0; k < bayCount; k++) {
    const team = teams[k];
    if (!team) { emptyBay(k); continue; }
    const s = bayS(k);
    const m = frameAt(s, frontLat);
    const bay = new PartsBin();
    const bayGlass = new PartsBin();
    const bayBoards = new PartsBin();
    const bayScreens = new PartsBin();
    const bayLights = new PartsBin();

    const colour = new THREE.Color(team.colour);
    const accent = new THREE.Color(team.accent);
    const wallDark = colour.clone().multiplyScalar(0.42);
    const half = BAY_PITCH / 2;
    const z0 = 0;                      // garage opening, on the frontage line
    const z1 = z0 + BAY_DEPTH;         // back wall

    // The concrete apron in front of the boxes, level with the lane, with a
    // painted edge in the team's colour. A real pit lane is coloured: the run of
    // different liveries down one wall is most of what says Grand Prix.
    const apron = chamferBox(BAY_PITCH, 0.14, 3.4, 0.012);
    bay.add(apron, APRON, 0, PIT_APRON_HEIGHT_M - 0.07, -1.6);
    apron.dispose();
    const edge = chamferBox(BAY_PITCH, 0.02, 0.26, 0.004);
    bay.add(edge, colour.getHex(), 0, PIT_APRON_HEIGHT_M - 0.004, -3.14);
    edge.dispose();

    // Garage floor: pale epoxy, and it reads as *lit* because everything else
    // around it is dark.
    const floor = chamferBox(BAY_PITCH - 2.2, 0.12, BAY_DEPTH, 0.03);
    bay.add(floor, FLOOR, 0, FLOOR_TOP - 0.06, (z0 + z1) * 0.5);
    floor.dispose();

    // Dividing piers between bays, with the team's accent down the front face
    // of each. The accent strip is what turns a row of grey columns into ten
    // separate garages seen from up the lane.
    const pier = chamferBox(1.1, FLOOR_H, BAY_DEPTH + 0.6, 0.08);
    bay.add(pier, CONCRETE_DARK, -half + 0.55, FLOOR_H * 0.5, (z0 + z1) * 0.5);
    bay.add(pier, CONCRETE_DARK, half - 0.55, FLOOR_H * 0.5, (z0 + z1) * 0.5);
    pier.dispose();
    const pierFace = chamferBox(1.16, BAY_CLEAR - 0.4, 0.1, D.trim);
    for (const sx of [-half + 0.55, half - 0.55]) {
      bay.add(pierFace, accent.getHex(), sx, (BAY_CLEAR - 0.4) * 0.5, z0 - 0.35);
    }
    pierFace.dispose();

    // Side walls, in the team's colour, so the inside of the box is liveried.
    const sideWall = chamferBox(0.25, BAY_CLEAR, BAY_DEPTH, 0.04);
    bay.add(sideWall, wallDark, -half + 1.2, BAY_CLEAR * 0.5, (z0 + z1) * 0.5);
    bay.add(sideWall, wallDark, half - 1.2, BAY_CLEAR * 0.5, (z0 + z1) * 0.5);
    sideWall.dispose();

    // Back wall and its livery panel.
    const back = chamferBox(BAY_PITCH - 2.2, FLOOR_H, 0.4, 0.05);
    bay.add(back, wallDark, 0, FLOOR_H * 0.5, z1 + 0.2);
    back.dispose();
    const stripe = chamferBox(BAY_PITCH - 3.4, 0.5, 0.1, D.trim);
    bay.add(stripe, accent.getHex(), 0, 3.7, z1 - 0.05);
    stripe.dispose();
    // The livery panel on the back wall of the box, facing out into the lane.
    bayBoards.addAt(boardQuad(k, 9.5, 1.6), 0xffffff,
      new THREE.Matrix4().makeTranslation(0, 2.5, z1 - 0.15));

    // Soffit over the box, and the header beam carrying the fascia.
    const soffit = chamferBox(BAY_PITCH - 2.2, 0.3, BAY_DEPTH + 0.4, 0.05);
    bay.add(soffit, 0xdfe3e8, 0, BAY_CLEAR + 0.15, (z0 + z1) * 0.5);
    soffit.dispose();
    const header = chamferBox(BAY_PITCH, FLOOR_H - BAY_CLEAR, 1.5, 0.09);
    bay.add(header, colour.getHex(), 0, (FLOOR_H + BAY_CLEAR) * 0.5, z0 - 0.3);
    header.dispose();

    // The team board on the header.
    bayBoards.addAt(boardQuad(k, 17.5, 0.72), 0xffffff,
      new THREE.Matrix4().makeTranslation(0, (FLOOR_H + BAY_CLEAR) * 0.5, z0 - 1.06));

    // Roller shutter housing across the top of the opening.
    const shutter = chamferCylinder(0.34, BAY_PITCH - 2.6, D.round, 0.05);
    const rot = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
    bay.addAt(shutter, STEEL_DARK, new THREE.Matrix4().makeTranslation(0, BAY_CLEAR - 0.25, z0 + 0.35).multiply(rot));
    shutter.dispose();

    // Strip lights in the ceiling. Unlit geometry, so they glow through the
    // bloom pass and make the box read as an interior rather than a recess.
    const strip = chamferBox(BAY_PITCH - 6, 0.1, 0.34, D.trim);
    bayLights.add(strip, 0xfff3d8, 0, BAY_CLEAR - 0.08, z0 + 3.2);
    bayLights.add(strip, 0xfff3d8, 0, BAY_CLEAR - 0.08, z0 + 8.4);
    strip.dispose();

    // --- Kit inside the box ------------------------------------------------
    // Benches down both sides with monitors above them.
    const bench = chamferBox(0.9, 0.95, 6.5, D.trim);
    bay.add(bench, 0x2b2f36, -half + 1.9, 0.55, z0 + 5.5);
    bay.add(bench, 0x2b2f36, half - 1.9, 0.55, z0 + 5.5);
    bench.dispose();
    const monitor = chamferBox(0.08, 0.5, 0.85, D.trim);
    for (let i = 0; i < 3; i++) {
      bayGlass.add(monitor, MONITOR_TINT, -half + 1.5, 2.1, z0 + 3.6 + i * 1.7);
      bayGlass.add(monitor, MONITOR_TINT, half - 1.5, 2.1, z0 + 3.6 + i * 1.7);
      // The page each housing shows, proud of its inward face. Left and right
      // walls face each other across the bay, so the quads turn opposite ways;
      // the page index walks so neighbouring monitors differ, the way a real
      // bench has traces on one screen and timing on the next.
      const zq = z0 + 3.6 + i * 1.7;
      const left = telemetryQuad((k + i) % 3, 0.78, 0.44);
      left.rotateY(Math.PI / 2);
      bayScreens.addAt(left, 0xffffff, new THREE.Matrix4().makeTranslation(-half + 1.55, 2.1, zq));
      const right = telemetryQuad((k + i + 1) % 3, 0.78, 0.44);
      right.rotateY(-Math.PI / 2);
      bayScreens.addAt(right, 0xffffff, new THREE.Matrix4().makeTranslation(half - 1.55, 2.1, zq));
    }
    monitor.dispose();

    // A spare car under a dust sheet. The strongest single cue that
    // a garage is a garage and not an alcove: something car-shaped, with
    // the crew's kit around it. In the middle: the two that race park either side.
    if (!low) {
      const cover = coveredCar();
      bay.add(cover, 0x59606a, 0, FLOOR_TOP, z0 + 7.3, Math.PI);
      cover.dispose();
      // Its nose is off, and on a stand of its own.
      const nose = noseCone(), stand = chamferBox(0.42, 0.62, 0.3, D.trim), top = chamferBox(0.6, 0.05, 0.5, D.trim);
      bay.add(nose, accent.getHex(), 2.5, FLOOR_TOP + 0.86, z0 + 8.6, Math.PI * 0.8);
      bay.add(stand, STEEL_DARK, 2.73, FLOOR_TOP + 0.31, z0 + 8.28);
      bay.add(top, STEEL_DARK, 2.73, FLOOR_TOP + 0.65, z0 + 8.28);
      for (const g of [nose, stand, top]) g.dispose();
    }

    toolCabinet(bay, accent, -half + 6.9, FLOOR_TOP, z1 - 0.6);
    toolCabinet(bay, colour, half - 3.4, FLOOR_TOP, z1 - 0.6);

    // Tyre stacks at the back of the box, the compound bands showing.
    //
    // Read from the compound table rather than eyeballed. These four literals
    // used to be near-misses of the real values, so a stack in the garage was a
    // slightly different red from the sidewall on the car and the dot in the
    // timing tower — three shades of "soft" on one screen.
    const stacks = low ? 2 : 3;
    const bands = (['soft', 'medium', 'hard', 'wet'] as const).map((id) => getCompound(id).colour);
    for (let t = 0; t < stacks; t++) {
      tyreStack(
        bay,
        -half + 3.0 + t * 1.05,
        FLOOR_TOP,
        z1 - 2.6,
        low ? 2 : 3,
        bands[t % bands.length],
      );
    }

    // --- Over each of its two boxes ------------------------------------------
    // The gantry the guns hang from, with the light at the end of it.
    for (const slot of low ? [] : [k * 2, k * 2 + 1]) {
      const at = pit.boxS(slot), i = track.indexAt(at), lat = dir * (pit.divider + pit.garageFace) / 2;
      const [nx, nz, tx, tz] = [track.nx[i], track.nz[i], track.tx[i], track.tz[i]];
      const side = tz * nx * dir - tx * nz * dir >= 0 ? 1 : -1, { x, y: z } = track.toWorld(at, lat, _at);
      const g = gantryGeometry(2.6, accent.getHex(), side);
      g.applyMatrix4(new THREE.Matrix4().set(
        tz, 0, tx, x, 0, 1, 0, track.elevationAt(at) + PIT_APRON_HEIGHT_M, -tx, 0, tz, z, 0, 0, 0, 1,
      ));
      solid.addPrepared(g);
    }

    // --- Kit out on the apron ----------------------------------------------
    //
    // Trolleys at the ends of the bay, back from the mouth where a front wing is
    // carried in and out, and NOTHING between them. The two pit
    // boxes sit at x = ±5.5 with a car in each, and a jack and a wheel gun used
    // to be parked permanently on the paint between them at every one of the
    // ten garages — twenty jacks lying in the road with nobody near them, all
    // race. The jacks and the guns belong to the crew, and the crew are in
    // `PitCrew.ts` now, so they arrive when the car does and leave with it.
    for (const [cx, cz] of [[-9.6, z0 + 4.6], [9.6, z0 + 4.6]]) toolCabinet(bay, colour, cx, FLOOR_TOP, cz);

    // --- Who is actually standing here -------------------------------------
    //
    // "insane amount of pit crews", and they were right twice over.
    //
    // There were eleven figures at every one of the ten garages — a hundred and
    // ten people — and seven of each eleven were arranged AROUND THE PIT BOXES
    // in working poses: crouched over wheel guns, shouldering tyres, bent over
    // jacks. Twenty crews performing a pit stop on twenty cars that were not
    // there, for the whole race. It is not what a pit lane looks like and it is
    // not what a pit crew does: between stops the crew is inside the garage,
    // and they come over the wall when their car is on its way in.
    //
    // So what is left here is the people who really are always there — a couple
    // of mechanics inside the box, and the engineers on the pit wall stand —
    // and the twenty-three who do the work arrive with the car. See `PitCrew.ts`.
    const inside: [number, number, PostureName, number][] = [
      // Between the spare car and the two that race: those stand here in a session.
      [-2.8, 5.4, 'stand', 0.35],
      [2.8, 5.9, 'stand', -0.5],
      [-half + 3.6, z1 - 2.2, 'ready', 2.4],
    ];
    const crewN = low ? 1 : inside.length;
    for (let c = 0; c < crewN; c++) {
      const [sx, sz, pose, heading] = inside[c];
      const r1 = rand(k * 31.7 + c * 5.3);
      const fm = new THREE.Matrix4()
        // The figure faces its own +Z and the pit lane is at -Z — the garage
        // runs back into the building — so the half turn is what has a mechanic
        // looking out of the box rather than at the back wall.
        .makeRotationY(Math.PI + heading + (r1 - 0.5) * 0.4)
        .setPosition(sx + (r1 - 0.5) * 0.6, FLOOR_TOP, sz);
      people.push(person(team.colour, pose, k * 7 + c, fm.premultiply(m), CREW_DETAIL_LOW));
    }

    // --- The team's timing stand on the pit wall -----------------------------
    //
    // The wall itself belongs to the circuit's pit-lane surface; what sits on
    // top of it is the team's, and it is one of the most recognisable objects
    // at a Grand Prix: a two-tier gantry in the team's colours with the
    // engineers on the top deck facing the track.
    //
    // It is a raised step against the wall, with a desk along the wall's top,
    // two rows of screens over that, high stools behind, and a thin canopy.
    {
      const cx = -1.5;
      const deckY = 0.5;
      const seatY = 1.3;
      const near = wallZ + 0.24;
      const add = (w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, b = D.trim): void => {
        const g = chamferBox(w, h, d, b);
        bay.add(g, c, cx + x, y, z);
        g.dispose();
      };
      // The step, its tread, and the team's name along the front of it.
      add(6.6, deckY - 0.04, 1.4, STEEL_DARK, 0, (deckY - 0.04) / 2, near + 0.72, 0.04);
      add(6.7, 0.05, 1.5, 0x4a5058, 0, deckY, near + 0.74, 0.02);
      add(6.5, 0.4, 0.04, colour.getHex(), 0, 0.25, near + 1.44);
      const name = boardQuad(k, 6.2, 0.3);
      name.rotateY(Math.PI);
      bayBoards.addAt(name, 0xffffff, new THREE.Matrix4().makeTranslation(cx, 0.25, near + 1.47));
      // The desk, over the top of the wall, and the bank it carries.
      add(6.5, 0.06, 0.95, 0x22262c, 0, PIT_WALL_HEIGHT_M + 0.12, wallZ + 0.12, 0.02);
      add(6.5, 0.5, 0.05, colour.getHex(), 0, PIT_WALL_HEIGHT_M - 0.12, near + 0.34);
      add(6.4, 0.98, 0.06, STEEL_DARK, 0, PIT_WALL_HEIGHT_M + 0.72, wallZ - 0.13);
      const back = boardQuad(k, 6.2, 0.62);
      bayBoards.addAt(back, 0xffffff, new THREE.Matrix4().makeTranslation(cx, PIT_WALL_HEIGHT_M + 0.72, wallZ - 0.18));
      for (let row = 0; row < (low ? 1 : 2); row++) {
        for (let i = 0; i < 7; i++) {
          const x = cx + (i - 3) * 0.9;
          const y = PIT_WALL_HEIGHT_M + 0.42 + row * 0.5;
          const shell = chamferBox(0.84, 0.46, 0.05, D.trim);
          bay.add(shell, 0x14171b, x, y, wallZ - 0.07);
          shell.dispose();
          bayScreens.addAt(telemetryQuad((k + i + row * 2) % 3, 0.78, 0.4), 0xffffff,
            new THREE.Matrix4().makeTranslation(x, y, wallZ - 0.035));
        }
      }
      // Four slim uprights and the canopy, higher at the front, lit underneath.
      for (const x of [-3.25, 3.25]) {
        add(0.07, 2.6, 0.07, STEEL, x, 1.3, near + 0.05);
        add(0.07, 2.3, 0.07, STEEL, x, deckY + 1.15, near + 1.38);
        add(0.05, 0.05, 1.3, STEEL, x, deckY + 0.95, near + 0.72);
      }
      const canopy = chamferBox(7.0, 0.09, 1.95, 0.03);
      const tilt = new THREE.Matrix4().makeRotationX(-0.07);
      bay.addAt(canopy, 0xe6e9ed, tilt.clone().setPosition(cx, 2.74, near + 0.62));
      canopy.dispose();
      const lip = chamferBox(7.04, 0.24, 0.06, D.trim);
      bay.add(lip, colour.getHex(), cx, 2.78, near + 1.6);
      bay.add(lip, accent.getHex(), cx, 2.66, near - 0.36);
      lip.dispose();
      const glow = chamferBox(5.8, 0.03, 0.07, D.trim);
      bayLights.add(glow, 0xfff3d8, cx, 2.66, near + 0.7);
      glow.dispose();
      add(0.03, 1.3, 0.03, STEEL_DARK, -2.9, 3.4, near);
      add(0.03, 0.9, 0.03, STEEL_DARK, -2.6, 3.2, near);

      const post = chamferCylinder(0.03, seatY - deckY - 0.05, D.round, 0.005);
      const pad = chamferCylinder(0.19, 0.07, D.round, 0.02);
      for (let e = 0; e < 4; e++) {
        const x = cx - 2.4 + e * 1.6;
        bay.add(post, STEEL, x, (seatY + deckY) / 2 - 0.03, near + 0.92);
        bay.add(pad, 0x1c1f24, x, seatY - 0.08, near + 0.92);
        // The figure stands with its origin at its feet, so a seated one goes a
        // shin below the seat it is on.
        if (!low && e !== (k * 3) % 4) {
          const fm = new THREE.Matrix4().makeRotationY(Math.PI + (rand(k * 9 + e) - 0.5) * 0.5)
            .setPosition(x, seatY - (BONE.shin + 0.05), near + 1.0);
          people.push(person(team.colour, 'sit', k * 3 + e, fm.premultiply(m), D.crew));
        }
      }
      post.dispose();
      pad.dispose();
    }

    // Transform the finished bay into world space.
    const mergeInto = (from: PartsBin, to: PartsBin) => {
      const g = from.merge();
      if (g) {
        g.applyMatrix4(m);
        to.addPrepared(g);
      }
    };
    mergeInto(bay, solid);
    mergeInto(bayGlass, glass);
    mergeInto(bayBoards, boards);
    mergeInto(bayScreens, screens);
    mergeInto(bayLights, lights);
  }

  // Where the straight bends, two square bays leave a wedge open between them,
  // with grass and trees showing through the pit building. Close it.
  for (let k = 0; k + 1 < bayCount; k++) {
    const [ma, mb] = [frameAt(bayS(k), frontLat), frameAt(bayS(k + 1), frontLat)];
    const h = BAY_PITCH / 2;
    const at = (m: THREE.Matrix4, x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(m);
    // Bay k + 1 is up the lane from bay k; which end of it that is depends on the side.
    const e = at(ma, h, 0).distanceTo(at(mb, -h, 0)) < at(ma, -h, 0).distanceTo(at(mb, h, 0)) ? 1 : -1;
    const wedge = (z0: number, z1: number, y0: number, y1: number, c: THREE.ColorRepresentation): void => {
      const foot = [at(ma, e * h, z0), at(mb, -e * h, z0), at(mb, -e * h, z1), at(ma, e * h, z1)];
      if (Math.max(foot[0].distanceTo(foot[1]), foot[2].distanceTo(foot[3])) < 0.04) return;
      if (e < 0) foot.reverse();
      solid.addRaw(prism(foot, y0, y1), c);
    };
    wedge(-3.3, -0.3, 0, PIT_APRON_HEIGHT_M, APRON);
    wedge(-0.3, BAY_DEPTH + 0.3, 0, FLOOR_H, CONCRETE_DARK);
    wedge(-1.05, BAY_DEPTH + 0.3, FLOOR_H, FLOOR_H + 4.4, CONCRETE);
  }

  // ---------------------------------------------------------------------------
  // Pit building: the storey above the garages
  // ---------------------------------------------------------------------------
  //
  // Built as one continuous run rather than per bay, because that is what it is
  // — the boxes are the ground floor of a single building, and the continuity
  // of the parapet and the glazing along its whole length is exactly what says
  // "pit complex" instead of "ten sheds".
  {
    const upper = new PartsBin();
    const upperGlass = new PartsBin();
    const segLen = BAY_PITCH;
    const y0 = FLOOR_H;
    const storey = 3.9;

    for (let k = 0; k < bayCount; k++) {
      const s = bayS(k);
      const m = frameAt(s, frontLat);
      const seg = new PartsBin();
      const segGlass = new PartsBin();
      const segLights = new PartsBin();

      // Floor slab, cantilevered forward over the apron as a canopy.
      const slab = chamferBox(segLen, 0.55, BAY_DEPTH + 5.4, 0.07);
      seg.add(slab, CONCRETE, 0, y0 + 0.27, BAY_DEPTH * 0.5 - 0.6);
      slab.dispose();
      // A soffit under it. The canopy hangs over the lane at eye level for
      // most of the opening seconds of a session, and a bare slab underside
      // lit only by bounce comes back as a blank white ceiling filling the
      // top of the frame.
      const soffitPanel = chamferBox(segLen - 0.3, 0.14, BAY_DEPTH + 5.0, D.trim);
      seg.add(soffitPanel, 0x7d848c, 0, y0 - 0.06, BAY_DEPTH * 0.5 - 0.6);
      soffitPanel.dispose();
      const downlight = chamferBox(segLen - 5, 0.06, 0.3, D.trim);
      segLights.add(downlight, 0xfff0d4, 0, y0 - 0.14, -1.4);
      downlight.dispose();

      // Glazed front wall, set back behind a balcony.
      const balconyZ = 1.0;
      const glazing = chamferBox(segLen - 0.4, storey - 0.9, 0.16, D.trim);
      segGlass.add(glazing, GLAZING_TINT, 0, y0 + 0.55 + (storey - 0.9) * 0.5, balconyZ + 2.4);
      glazing.dispose();
      const mullion = chamferBox(0.16, storey - 0.9, 0.3, D.trim);
      for (let i = 0; i <= 7; i++) {
        seg.add(mullion, STEEL, (i / 7 - 0.5) * (segLen - 0.6), y0 + 0.55 + (storey - 0.9) * 0.5, balconyZ + 2.4);
      }
      mullion.dispose();

      // Balcony railing along the front edge.
      const rail = chamferBox(segLen, 0.09, 0.09, D.trim);
      seg.add(rail, STEEL, 0, y0 + 1.55, balconyZ - 1.5);
      seg.add(rail, STEEL, 0, y0 + 1.05, balconyZ - 1.5);
      rail.dispose();
      const post = chamferBox(0.09, 1.1, 0.09, D.trim);
      for (let i = 0; i <= 10; i++) {
        seg.add(post, STEEL, (i / 10 - 0.5) * (segLen - 0.2), y0 + 1.1, balconyZ - 1.5);
      }
      post.dispose();

      // Parapet and cornice: the top edge of the building, chamfered, with a
      // shadow gap under it. Cheap, and it is what stops the roofline reading
      // as a cut in the sky.
      const cornice = chamferBox(segLen, 0.4, BAY_DEPTH + 5.6, 0.08);
      seg.add(cornice, CONCRETE, 0, y0 + storey + 0.75, BAY_DEPTH * 0.5 - 0.7);
      cornice.dispose();
      const parapet = chamferBox(segLen, 0.95, 0.3, 0.06);
      seg.add(parapet, 0xdadde1, 0, y0 + storey + 1.4, balconyZ - 1.7);
      parapet.dispose();
      const gap = chamferBox(segLen, 0.22, 0.22, D.trim);
      seg.add(gap, STEEL_DARK, 0, y0 + storey + 0.45, balconyZ - 1.65);
      gap.dispose();

      // --- Roof ---------------------------------------------------------
      // Seen from the grandstand opposite, the roof is a third of the
      // building's visible area, and a bare slab up there undoes the
      // articulation everywhere else. Plant, ducting and a handrail run
      // along it, and a media centre stands over the middle bays: real
      // circuits put race control and the press on the top floor above the
      // start line, and the step in the roofline is the pit complex's one
      // landmark from anywhere on the lap.
      const roofY = y0 + storey + 0.95;
      if (k % 2 === 1) {
        const plant = chamferBox(3.2, 1.1, 2.4, 0.08);
        seg.add(plant, 0x8d939b, -3.5, roofY + 0.55, 9.5);
        plant.dispose();
        const duct = chamferBox(0.9, 0.7, 5.5, 0.06);
        seg.add(duct, 0xb6bcc2, 3.2, roofY + 0.35, 7.5);
        duct.dispose();
      }
      // The handrail runs along the BACK EDGE OF THE ROOF DECK, and where that
      // edge is comes from the deck rather than from a number of its own.
      //
      // It used to be at BAY_DEPTH + 4.0, which is 1.9m beyond the deck: the
      // cornice is `BAY_DEPTH + 5.6` deep centred at `BAY_DEPTH * 0.5 - 0.7`,
      // so the roof stops at BAY_DEPTH + 2.1 and the railing was hanging in
      // mid-air behind the building. Invisible from the pit straight, which is
      // where the pit complex is normally looked at from — and at Zandvoort the
      // circuit climbs into the dunes behind the paddock and passes the pit
      // building at roof height, so those floating posts were the 445 vertices
      // `validate:world` reported standing on the racing surface at s=858m.
      const roofBackZ = BAY_DEPTH * 0.5 - 0.7 + (BAY_DEPTH + 5.6) * 0.5;
      const railZ = roofBackZ - 0.25;
      const railTop = chamferBox(segLen, 0.07, 0.07, D.trim);
      seg.add(railTop, STEEL, 0, roofY + 1.0, railZ);
      railTop.dispose();
      const railPost = chamferBox(0.07, 1.0, 0.07, D.trim);
      for (let i = 0; i <= 6; i++) {
        seg.add(railPost, STEEL, (i / 6 - 0.5) * (segLen - 0.3), roofY + 0.5, railZ);
      }
      railPost.dispose();

      if (k === 4 || k === 5) {
        const towerH = 4.6;
        const shell = chamferBox(segLen, towerH, 11.5, 0.12);
        seg.add(shell, 0xd7dae0, 0, roofY + towerH * 0.5, 4.2);
        shell.dispose();
        const towerGlass = chamferBox(segLen - 0.5, 2.3, 0.2, D.trim);
        segGlass.add(towerGlass, GLAZING_TINT, 0, roofY + 2.5, -1.5);
        towerGlass.dispose();
        const brow = chamferBox(segLen + 0.6, 0.42, 12.4, 0.1);
        seg.add(brow, 0x8f959c, 0, roofY + towerH + 0.2, 4.2);
        brow.dispose();
        const mast = chamferBox(0.18, 5.5, 0.18, D.trim);
        seg.add(mast, STEEL_DARK, k === 4 ? -8 : 8, roofY + towerH + 2.9, 8.5);
        mast.dispose();
      }

      const g = seg.merge();
      if (g) { g.applyMatrix4(m); upper.addPrepared(g); }
      const gg = segGlass.merge();
      if (gg) { gg.applyMatrix4(m); upperGlass.addPrepared(gg); }
      const gl = segLights.merge();
      if (gl) { gl.applyMatrix4(m); lights.addPrepared(gl); }
    }

    const g = upper.merge();
    if (g) solid.addPrepared(g);
    const gg = upperGlass.merge();
    if (gg) glass.addPrepared(gg);
  }

  // ---------------------------------------------------------------------------
  // Paddock behind the pit building
  // ---------------------------------------------------------------------------
  {
    const back = new PartsBin();
    const backGlass = new PartsBin();
    const rowLen = BAY_PITCH * bayCount;
    const centreS = pit.rowAnchorS - ((bayCount - 1) * BAY_PITCH) / 2;
    const m = frameAt(centreS, frontLat, 0);

    // -----------------------------------------------------------------------
    // Everything from here back has to be checked against the circuit.
    //
    // The paddock is laid out in one rigid frame taken at the middle of the pit
    // straight, and it reaches eighty metres behind the garage face. That is
    // fine on a permanent circuit built round a paddock. It is not fine on a
    // lap that folds back on itself: at Monaco the road behind the pits is
    // inside that eighty metres, so the yard, the hospitality units and the
    // transporters were laid straight across it — five metres of them on the
    // racing surface, between ground level and nine metres up, which is exactly
    // the height a car occupies. Nothing tested it and nothing collided with
    // it, so cars drove through the back of the paddock every lap.
    //
    // Interlagos and Zandvoort had the same defect in less obvious forms: at
    // Interlagos the transporters hang eleven to sixteen metres ABOVE a piece
    // of road, which cannot be hit but reads as a row of articulated lorries
    // parked in the sky over the circuit.
    //
    // So each structure back here is now tested where it will actually stand
    // and dropped if it stands on the road — the same rule `buildSceneryLayout`
    // applies to a grandstand, applied to the largest structures in the game.
    // -----------------------------------------------------------------------
    const backKeepOut = buildKeepOutField(track);
    const backMargin = (track.def.scenery === 'street' ? 2.5 : 14) + CAR_REACH_M;
    const centreIdx = track.indexAt(centreS);
    // The paddock frame's axes as `clearOfBox` wants them: its local +X runs
    // along the pit lane, which is the box's "along track" axis, and its local
    // +Z runs away from the circuit, which is the box's "across" axis.
    const backCos = -dir * track.tz[centreIdx];
    const backSin = -dir * track.tx[centreIdx];

    /** True when a box in paddock-local plan coordinates is clear of the lap. */
    const backClear = (
      localX: number, localZ: number, halfAlong: number, halfDeep: number,
    ): boolean => {
      const v = new THREE.Vector3(localX, 0, localZ).applyMatrix4(m);
      return backKeepOut.clearOfBox(
        v.x, v.z, backCos, backSin, halfDeep, halfAlong, backMargin,
      );
    };

    // The paddock apron itself: tarmac, with a painted edge line.
    //
    // Shortened rather than dropped where it will not fit. A paddock with no
    // ground under it is a worse artefact than a shallow one, and the apron is
    // the only piece back here whose size is free to give.
    const YARD_DEEP_M = 62;
    let yardDepth = YARD_DEEP_M;
    while (yardDepth > 8 && !backClear(0, BAY_DEPTH + 7 + yardDepth * 0.5, (rowLen + 40) * 0.5, yardDepth * 0.5)) {
      yardDepth -= 4;
    }
    if (yardDepth > 8) {
      const wide = rowLen + 40, z0 = BAY_DEPTH + 7;
      const yard = chamferBox(wide, 0.1, yardDepth, 0.05);
      back.add(yard, TARMAC, 0, 0.03, z0 + yardDepth * 0.5);
      yard.dispose();
      // Where the hill falls away the yard stands on a wall, and has a railing.
      const v = new THREE.Vector3();
      const fall = (x: number, z: number): number => {
        v.set(x, 0, z).applyMatrix4(m);
        return groundAt ? v.y - groundAt(v.x, v.z) : 0;
      };
      const edge = (x0: number, za: number, x1: number, zb: number): void => {
        const length = Math.hypot(x1 - x0, zb - za), n = Math.max(1, Math.round(length / 6)), along = x0 !== x1;
        for (let i = 0; i < n; i++) {
          const a = i / n, b = (i + 1) / n, deep = Math.max(fall(x0 + (x1 - x0) * a, za + (zb - za) * a), fall(x0 + (x1 - x0) * b, za + (zb - za) * b));
          if (deep < 0.25) continue;
          const x = x0 + (x1 - x0) * (a + b) / 2, z = za + (zb - za) * (a + b) / 2, l = length / n, shade = 0.86 + 0.14 * rand(i * 3.7 + length);
          const put = (w: number, h: number, d: number, y: number, colour: number): void => {
            const g = chamferBox(along ? w : d, h, along ? d : w, D.trim * 2);
            back.add(g, new THREE.Color(colour).multiplyScalar(shade).getHex(), x, y, z);
            g.dispose();
          };
          put(l - 0.03, deep + 0.8, 0.5, 0.05 - (deep + 0.8) / 2, CONCRETE_DARK);
          put(l, 0.22, 0.72, 0.12, CONCRETE);
          if (deep > 1) {
            put(l, 0.06, 0.06, 1.25, STEEL);
            put(l, 0.04, 0.04, 0.72, STEEL);
            put(0.07, 1.1, 0.07, 0.7, STEEL_DARK);
          }
        }
      };
      edge(-wide / 2, z0 + yardDepth, wide / 2, z0 + yardDepth);
      edge(-wide / 2, z0, -wide / 2, z0 + yardDepth);
      edge(wide / 2, z0, wide / 2, z0 + yardDepth);
    }

    // Hospitality units, one per team: a two-storey motorhome with a glazed
    // ground floor and an awning over a terrace.
    for (let k = 0; k < bayCount; k++) {
      const team = teams[k];
      if (!team) continue;
      const colour = new THREE.Color(team.colour);
      const x = (k - (bayCount - 1) / 2) * BAY_PITCH;
      const z = BAY_DEPTH + 22;
      // The unit is 17.2m along the lane and reaches from its terrace awning at
      // z-9.9 to its glazing at z+4.85 — so it is centred 2.5m short of `z` and
      // is 14.75m deep. Tested as it is built, not as a nominal block.
      if (!backClear(x, z - 2.5, 8.6, 7.4)) continue;
      const unit = new PartsBin();

      const body = chamferBox(16.5, 7.2, 9.5, 0.14);
      unit.add(body, colour.clone().multiplyScalar(0.5).getHex(), 0, 3.6, 0);
      body.dispose();
      const band = chamferBox(16.7, 0.7, 9.7, 0.06);
      unit.add(band, colour.getHex(), 0, 4.0, 0);
      band.dispose();
      const roof = chamferBox(17.2, 0.45, 10.2, 0.09);
      unit.add(roof, 0xd2d6da, 0, 7.35, 0);
      roof.dispose();

      // Glazing front and back: a hospitality unit is mostly window, and the
      // back of it is what the whole paddock looks at.
      const win = chamferBox(14.5, 2.0, 0.2, D.trim);
      backGlass.add(win, 0x1e3947, x, 1.9, z - 4.85);
      backGlass.add(win, 0x1e3947, x, 5.5, z - 4.85);
      backGlass.add(win, 0x1e3947, x, 5.5, z + 4.85);
      win.dispose();

      // Roof terrace: a handrail round the edge, the plant every one of these
      // carries, and a pair of parasols.
      const rrail = chamferBox(17.0, 0.06, 0.06, D.trim);
      unit.add(rrail, STEEL, 0, 8.5, -5.0);
      unit.add(rrail, STEEL, 0, 8.5, 5.0);
      rrail.dispose();
      const rpost = chamferBox(0.06, 0.9, 0.06, D.trim);
      for (let i = 0; i <= 8; i++) {
        const rx = (i / 8 - 0.5) * 16.6;
        unit.add(rpost, STEEL, rx, 8.05, -5.0);
        unit.add(rpost, STEEL, rx, 8.05, 5.0);
      }
      rpost.dispose();
      const ac = chamferBox(2.2, 0.8, 1.6, 0.06);
      unit.add(ac, 0x9aa0a6, -5.5, 7.95, 2.4);
      unit.add(ac, 0x9aa0a6, 5.5, 7.95, 2.4);
      ac.dispose();
      const parasol = chamferCylinder(1.5, 0.12, D.round, 0.05);
      const stem = chamferBox(0.09, 2.2, 0.09, D.trim);
      for (const px3 of [-4, 4]) {
        unit.add(parasol, 0xf2f4f6, px3, 9.6, -1.5);
        unit.add(stem, STEEL_DARK, px3, 8.7, -1.5);
      }
      parasol.dispose();
      stem.dispose();

      // Terrace: an awning on posts, with a couple of parasols and tables.
      const awning = chamferBox(15, 0.22, 5.5, 0.07);
      unit.add(awning, 0xe6e9ec, 0, 3.6, -7.4);
      awning.dispose();
      const apost = chamferBox(0.16, 3.5, 0.16, D.trim);
      for (const px2 of [-7, -2.3, 2.3, 7]) unit.add(apost, STEEL, px2, 1.75, -9.9);
      apost.dispose();
      const table = chamferCylinder(0.5, 0.06, D.round, 0.02);
      const leg = chamferBox(0.09, 0.72, 0.09, D.trim);
      for (let t = 0; t < 3; t++) {
        const tx2 = -5 + t * 5;
        unit.add(table, 0xdfe3e8, tx2, 0.78, -8.4);
        unit.add(leg, STEEL_DARK, tx2, 0.36, -8.4);
      }
      table.dispose();
      leg.dispose();

      const g = unit.merge();
      if (g) {
        g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, 0, z));
        back.addPrepared(g);
      }
    }

    // Transporters, backed up in a row at the far side of the paddock.
    if (!low) {
      for (let k = 0; k < bayCount; k++) {
        const team = teams[k];
        if (!team) continue;
        const x = (k - (bayCount - 1) / 2) * BAY_PITCH + 4;
        const z = BAY_DEPTH + 46;
        // Rotated a quarter turn, so the 13.6m trailer plus its cab lies ALONG
        // the lane and the 2.6m width runs back from it.
        if (!backClear(x, z, 8.8, 1.6)) continue;
        const truck = new PartsBin();
        const trailer = chamferBox(2.6, 3.4, 13.6, 0.1);
        truck.add(trailer, 0xe8ebee, 0, 2.4, 0);
        trailer.dispose();
        const livery = chamferBox(2.65, 1.5, 13.0, D.trim);
        truck.add(livery, team.colour, 0, 2.9, 0);
        livery.dispose();
        const cab = chamferBox(2.5, 2.6, 2.6, 0.12);
        truck.add(cab, team.colour, 0, 1.9, 8.1);
        cab.dispose();
        const wheel = chamferCylinder(0.52, 0.32, D.round, 0.05);
        const wrot = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
        for (const wz of [-5.2, -3.9, 6.2, 8.6]) {
          for (const wx of [-1.25, 1.25]) {
            truck.addAt(wheel, RUBBER, new THREE.Matrix4().makeTranslation(wx, 0.52, wz).multiply(wrot));
          }
        }
        wheel.dispose();
        const g = truck.merge();
        if (g) {
          g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(x, 0, z));
          back.addPrepared(g);
        }
      }
    }

    const g = back.merge();
    if (g) { g.applyMatrix4(m); solid.addPrepared(g); }
    const gg = backGlass.merge();
    if (gg) { gg.applyMatrix4(m); glass.addPrepared(gg); }
  }

  // ---------------------------------------------------------------------------
  // Publish the merged meshes
  // ---------------------------------------------------------------------------
  const publish = (bin: PartsBin, mat: THREE.Material) => {
    // Tracked for disposal whether or not it ends up on screen: a material
    // created and then dropped because its bin was empty still holds a GL
    // program.
    materials.push(mat);
    const geo = bin.merge();
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    root.add(mesh);
    geometries.push(geo);
  };

  publish(solid, wear(structureMaterial({ roughness: 0.78, metalness: 0.1 }), quality, { top: 'slabs' }));
  for (const who of ['staff', 'crew'] as const) {
    const these = people.filter((p) => (p.posture.kneel > 0 ? 'crew' : 'staff') === who);
    if (these.length === 0) continue;
    const suits = crewMaterial(null, who);
    const geo = standingCrew(these, who);
    const mesh = new THREE.Mesh(geo, suits);
    mesh.receiveShadow = true;
    root.add(mesh);
    geometries.push(geo);
    materials.push(suits);
    for (const t of [suits.map, suits.normalMap]) if (t) textures.push(t);
  }
  /**
   * GLASS IS A DIELECTRIC. Metalness 0.70 until 2026-08-03, and it was the
   * worst half-metal left in the scene (PROJECT.md section 7).
   *
   * At 0.70 the shader deleted 70% of the glazing's diffuse term and turned it
   * into a specular lobe tinted with the glass's own blue: F0 was (0.024,
   * 0.048, 0.067) — a BLUE mirror at between two and seven percent — and the
   * diffuse that remained was (0.005, 0.015, 0.023), essentially nothing. So
   * every window in the paddock was a dim blue mirror rather than a dark
   * interior behind tinted glass, and it reflected the sky in its own hue.
   *
   * Soda-lime glass has n = 1.52, which is F0 = **0.040, neutral**, and that is
   * not a choice — it is Fresnel's equation at normal incidence. Metalness 0.02
   * puts it there (0.0392 + a rounding of the tint) and, crucially, makes the
   * reflection WHITE and steeply angle-dependent, which is the whole reason
   * glazing reads as glazing: dark head-on, mirror at a glancing angle.
   * `Livery.ts` already writes the same rule for the one other transparent
   * thing in the game — the visor swatch, `glass: [0.05, 0.02]`, commented
   * *"Dielectric — it is polycarbonate with a tint, and its reflection is
   * white."*
   *
   * THE ALBEDO MOVED WITH IT, and here the target is to hold the diffuse term
   * where it was rather than to raise it: at 0.70 metal the drawn diffuse was
   * old_linear x 0.30, and at 0.02 it is new_linear x 0.98, so the vertex
   * colour was scaled by 0.306 — `0x24404f` to `0x11222b`, linear (0.0054,
   * 0.0157, 0.0239). That is the correct target for this surface and NOT the
   * one used on the safety car's paint, for a stated reason: what this diffuse
   * term stands for is the dark interior seen through a tint, and it was
   * already a defensible value for that, whereas the safety car's was a white
   * paint being drawn at half the reflectance of white paint. Carrying it over
   * unscaled would have made every paddock window 3.3x lighter overnight.
   *
   * Total apparent reflectance at normal incidence is now ~5.4% rising steeply
   * off-axis, against the 8-12% visible reflectance quoted for solar-control
   * architectural glazing — the right order, and honestly on the dark side,
   * which is what a dark interior behind tint should be. Roughness unchanged.
   */
  publish(glass, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.14, metalness: 0.02,
  }));
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide });
  publish(boards, boardMat);
  textures.push(boardTex);
  // Unlit, like the ceiling strips: the pages glow through the bloom pass,
  // which is most of what "the screens are on" looks like from the lane.
  publish(screens, new THREE.MeshBasicMaterial({ map: telemetryTex }));
  textures.push(telemetryTex);
  publish(lights, new THREE.MeshBasicMaterial({ vertexColors: true }));

  // ---------------------------------------------------------------------------
  // Main grandstands, facing the pits across the track
  // ---------------------------------------------------------------------------
  {
    // WHERE they stand is not decided here any more.
    //
    // It used to be, and that was the bug: the paddock placed three
    // seventy-four-metre grandstands, tested them against the circuit, drew
    // them, and told nothing else in the game they existed. They were the
    // largest structures on every circuit and not one of them was solid, so a
    // car that ran wide opposite the pits went through the main grandstand and
    // out the other side. The layout lives in `buildMainStands` now, in the
    // world model both the renderer and the race engine read.
    const items = world.scenery.filter((it) => it.kind === 'mainstand');
    const opts = grandstandPreset('main', quality, 3, lookOf(track.def.id).stands);
    const watching = crowdSheet();
    const geo = buildGrandstandGeometry(opts, !watching);
    const mat = wear(structureMaterial({ roughness: 0.8, metalness: 0.06 }), quality, { top: 'ribs', seats: opts.seatColour });
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
    const m = new THREE.Matrix4();
    let placed = 0;
    for (const item of items) {
      // The item's yaw is the stand's own heading; rebuild the basis from it so
      // the drawn stand sits exactly on the box that was tested and is collided.
      // Local +X away from the track, +Z along it.
      const c = Math.cos(item.yaw);
      const sn = Math.sin(item.yaw);
      m.set(
        c, 0, sn, item.x,
        0, 1, 0, groundAt ? standFloor(item, groundAt).floor : item.y,
        -sn, 0, c, item.z,
        0, 0, 0, 1,
      );
      mesh.setMatrixAt(placed++, m);
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    geometries.push(geo);
    materials.push(mat);
    if (watching && placed > 0) {
      const people = crowdGeometry(seated(opts, FRONT_ROW_M, quality)), dress = crowdMaterial(watching, quality, track.def.ambience === 'night');
      root.add(...fill(mesh, people, dress, 60));
      geometries.push(people);
      materials.push(dress);
    }
    const plinths = groundAt ? buildPlinths(items, groundAt, () => (track.def.ambience === 'night' ? 0.4 : 1)) : null;
    if (plinths) {
      root.add(...plinths.meshes);
      geometries.push(plinths.geometry);
      materials.push(plinths.material);
    }
  }

  return {
    root,
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      root.clear();
    },
  };
}
