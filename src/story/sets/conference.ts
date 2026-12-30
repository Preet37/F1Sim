import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPONSORS } from '../../render/Livery';
import { loadCompany, type Guest } from '../people/company';
import type { Mark, Seat } from '../contracts';
import type { Place, TeamLook } from './index';

/**
 * The room for the press conference before a weekend.
 *
 * A low stage with a long table, a printed wall behind it, and rows of people
 * with laptops who look up when you come in. No window, no weather, cold air.
 * It is built here and not in a file: it is boxes, cloth and lamps.
 *
 * x is to the right of whoever looks at the stage from behind it, z towards the
 * people who ask, in metres.
 */

const STAGE = 0.30, FRONT = 1.35, WALL = -1.75, WIDE = 6.2, DEEP = 9.4, HIGH = 3.5;
/** Where the rows of desks are, and how far a desk is along. */
const ROWS = [4.35, 5.75, 7.15], DESK = 1.7;
/** Which chairs are taken, by row. Nobody ever fills a room to the last one. */
const TAKEN = [[0, 1, 3, 5], [1, 2, 4], [0, 3]];
/** From the front of a desk to the feet of whoever sits at it, and their chair. */
const FEET = 0.20, CHAIR: Seat = { high: 0.46, back: 0.29 };
const TABLE = { x: 2.45, z: 0.62, high: STAGE + 0.74 };

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry => g.translate(x, y, z);
const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => at(new THREE.BoxGeometry(w, h, d), x, y, z);
const rod = (r: number, h: number, x: number, y: number, z: number, top = r): THREE.BufferGeometry => at(new THREE.CylinderGeometry(top, r, h, 14), x, y, z);

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** The wall behind anybody who is asked something. The names are the ones on the cars, and nobody's in real life. */
export const wallPrint = (): THREE.CanvasTexture => canvas(2048, 1024, (g) => {
  const f = g.createLinearGradient(0, 0, 0, 1024); f.addColorStop(0, '#22314a'); f.addColorStop(1, '#16202f');
  g.fillStyle = f; g.fillRect(0, 0, 2048, 1024);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let row = 0; row < 7; row++) for (let i = 0; i < 6; i++) {
    const x = (i + (row % 2 ? 0.5 : 0)) * 372 + 96, y = 80 + row * 146, big = (row + i) % 3 === 0;
    g.fillStyle = big ? '#e23b2e' : '#1d2a3d';
    if (big) g.fillRect(x - 142, y - 36, 284, 72);
    g.fillStyle = big ? '#ffffff' : '#b9c6d8'; g.font = `700 ${big ? 40 : 38}px 'Titillium Web', sans-serif`;
    g.fillText(big ? 'RACE WEEKEND' : SPONSORS[(row * 3 + i) % SPONSORS.length], x, y + 2);
  }
});
const deskPrint = (): THREE.CanvasTexture => canvas(2048, 256, (g) => {
  g.fillStyle = '#0c1018'; g.fillRect(0, 0, 2048, 256); g.fillStyle = '#e23b2e'; g.fillRect(0, 0, 2048, 16);
  g.fillStyle = '#eef2f7'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "700 104px 'Titillium Web', sans-serif"; g.letterSpacing = '14px';
  g.fillText('PRESS CONFERENCE', 1024, 140);
});

const along = (i: number): number => (i - 2.5) * 0.9;
/** Everybody who has come to listen, by where they sit. The three who ask stand in front of them. */
const crowd = (): Guest[] => ROWS.flatMap((z, r) => TAKEN[r].map((i): Guest => ({ at: [along(i), z + FEET], turn: Math.PI + Math.atan2(-along(i), z) * -0.35, does: 'write', seat: CHAIR })));

export function loadConference(renderer: THREE.WebGLRenderer, team?: TeamLook): Place {
  const root = new THREE.Group(); root.name = 'conference';
  const gone: (() => void)[] = [], solid: THREE.Mesh[] = [];
  const make = (parts: THREE.BufferGeometry[], m: THREE.Material, hard = true): THREE.Mesh => {
    const g = mergeGeometries(parts), mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
    root.add(mesh); if (hard) solid.push(mesh);
    gone.push(() => { g.dispose(); m.dispose(); });
    return mesh;
  };
  const cloth = (color: number, roughness = 0.95): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness });

  // The shell: carpet, dark walls with panels on them, a ceiling with long lamps in it.
  make([at(new THREE.PlaneGeometry(WIDE * 2, DEEP + 3).rotateX(-Math.PI / 2), 0, 0, DEEP / 2 - 1)], cloth(0x3a4049));
  make([box(WIDE * 2, HIGH, 0.1, 0, HIGH / 2, WALL - 0.75), box(WIDE * 2, HIGH, 0.1, 0, HIGH / 2, DEEP), box(0.1, HIGH, DEEP + 3, -WIDE, HIGH / 2, DEEP / 2 - 1), box(0.1, HIGH, DEEP + 3, WIDE, HIGH / 2, DEEP / 2 - 1)], cloth(0x7d8691));
  const panels: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) for (let z = -1.2; z < DEEP - 0.6; z += 1.3) panels.push(box(0.06, 2.2, 1.16, s * (WIDE - 0.08), 1.65, z + 0.6));
  make(panels, cloth(0x465a78));
  make([at(new THREE.PlaneGeometry(WIDE * 2, DEEP + 3).rotateX(Math.PI / 2), 0, HIGH, DEEP / 2 - 1)], cloth(0x2a2e35), false);
  const lamps: THREE.BufferGeometry[] = []; for (const z of [2.6, 5.0, 7.4]) for (const x of [-3, 0, 3]) lamps.push(box(1.7, 0.03, 0.2, x, HIGH - 0.03, z));
  make(lamps, new THREE.MeshStandardMaterial({ color: 0, emissive: 0xf2f5ff, emissiveIntensity: 3.2 }), false);

  // The stage, its edge, and the wall behind it.
  make([box(WIDE * 1.5, STAGE, FRONT - WALL + 0.4, 0, STAGE / 2, (FRONT + WALL - 0.4) / 2)], cloth(0x1b1f27, 0.8));
  make([box(WIDE * 1.5, 0.03, 0.03, 0, STAGE - 0.015, FRONT + 0.012)], new THREE.MeshStandardMaterial({ color: team?.accent ?? 0xe23b2e, emissive: team?.accent ?? 0xe23b2e, emissiveIntensity: 0.7 }), false);
  const print = wallPrint(), desk = deskPrint(); gone.push(() => { print.dispose(); desk.dispose(); });
  make([box(6.6, 2.75, 0.06, 0, STAGE + 1.375, WALL)], new THREE.MeshStandardMaterial({ map: print, roughness: 0.7 }));

  // The table: a top, a printed front down to the stage, and two ends.
  make([box(TABLE.x * 2, 0.035, 0.66, 0, TABLE.high, TABLE.z + 0.02), box(0.03, 0.72, 0.6, -TABLE.x + 0.03, STAGE + 0.36, TABLE.z), box(0.03, 0.72, 0.6, TABLE.x - 0.03, STAGE + 0.36, TABLE.z)], new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.32 }));
  make([box(TABLE.x * 2, 0.70, 0.02, 0, STAGE + 0.36, TABLE.z + 0.31)], new THREE.MeshStandardMaterial({ map: desk, roughness: 0.6 }));

  // One chair, in the middle: an empty one beside it looks like somebody has not turned up. Microphone, water, a card with a name on it.
  const seats: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], black: THREE.BufferGeometry[] = [], water: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], cards: THREE.BufferGeometry[] = [];
  const named = canvas(512, 160, (g) => {
    g.fillStyle = '#eef1f4'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#10151d'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "700 76px 'Titillium Web', sans-serif"; g.fillText((team?.driver ?? team?.name ?? '').toUpperCase(), 256, 72, 470);
    g.font = "700 34px 'Titillium Web', sans-serif"; g.fillStyle = '#5a6675'; if (team?.driver) g.fillText(team.name.toUpperCase(), 256, 130, 470);
  }); gone.push(() => named.dispose());
  for (const x of [0]) {
    const z = -0.30;
    seats.push(box(0.50, 0.08, 0.48, x, STAGE + 0.43, z), at(new THREE.BoxGeometry(0.48, 0.50, 0.06).rotateX(-0.14), x, STAGE + 0.76, z - 0.27));
    steel.push(rod(0.025, 0.40, x, STAGE + 0.21, z), rod(0.23, 0.02, x, STAGE + 0.012, z));
    const mx = x + 0.17, mz = TABLE.z + 0.12, my = TABLE.high + 0.018;
    black.push(rod(0.05, 0.02, mx, my + 0.01, mz), at(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 8).rotateX(-0.75), mx, my + 0.11, mz - 0.09), at(new THREE.SphereGeometry(0.019, 14, 10).toNonIndexed().scale(1, 1.2, 1), mx, my + 0.21, mz - 0.18));
    water.push(rod(0.031, 0.16, x - 0.34, my + 0.08, mz), rod(0.030, 0.035, x - 0.34, my + 0.178, mz, 0.013)); caps.push(rod(0.014, 0.018, x - 0.34, my + 0.204, mz));
    cards.push(at(new THREE.BoxGeometry(0.34, 0.106, 0.004).rotateX(-0.22), x, my + 0.053, mz + 0.13));
  }
  const even = (g: THREE.BufferGeometry[]): THREE.BufferGeometry[] => g.map((q) => { if (!q.index) q.setIndex([...Array(q.getAttribute('position').count).keys()]); return q; });
  make(seats, cloth(0x2a2f38, 0.6)); make(steel, new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.9, roughness: 0.3 }), false);
  make(even(black), cloth(0x0d0f12, 0.5), false);
  make(water, new THREE.MeshPhysicalMaterial({ color: 0xdfeefa, roughness: 0.08, transparent: true, opacity: 0.42 }), false); make(caps, cloth(0x2c6fb5, 0.5), false);
  make(cards, new THREE.MeshStandardMaterial({ map: named, roughness: 0.8 }), false);

  // The desks of the people who write, with a front on them, and what is on them.
  const tops: THREE.BufferGeometry[] = [], fronts: THREE.BufferGeometry[] = [], books: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], chairs: THREE.BufferGeometry[] = [], feet: THREE.BufferGeometry[] = [];
  ROWS.forEach((z, r) => {
    for (const x of [-1.8, 0, 1.8]) { tops.push(box(DESK, 0.03, 0.5, x, 0.74, z)); fronts.push(box(DESK, 0.62, 0.02, x, 0.42, z - 0.22)); }
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.9;
      chairs.push(box(0.44, 0.05, 0.42, x, 0.455, z + FEET + CHAIR.back), at(new THREE.BoxGeometry(0.42, 0.40, 0.03).rotateX(0.16), x, 0.80, z + FEET + CHAIR.back + 0.245)); for (const a of [-1, 1]) for (const c of [-1, 1]) feet.push(rod(0.011, 0.44, x + a * 0.19, 0.22, z + FEET + CHAIR.back + c * 0.18));
      if (!TAKEN[r].includes(i)) continue;
      books.push(box(0.31, 0.014, 0.21, x, 0.762, z + 0.10), at(new THREE.BoxGeometry(0.31, 0.20, 0.008).rotateX(-0.32), x, 0.862, z - 0.03));
      glow.push(at(new THREE.PlaneGeometry(0.29, 0.18).rotateX(-0.32), x, 0.862, z - 0.024));
    }
  });
  make(chairs, cloth(0x23272e, 0.7)); make(feet, new THREE.MeshStandardMaterial({ color: 0x8f959c, metalness: 0.8, roughness: 0.35 }), false);
  make(tops, cloth(0x6d6257, 0.5)); make(fronts, cloth(0x2b3037)); make(books, new THREE.MeshStandardMaterial({ color: 0x8f959c, metalness: 0.7, roughness: 0.4 }), false);
  make(glow, new THREE.MeshStandardMaterial({ color: 0, emissive: 0xbfd6ff, emissiveIntensity: 0.9 }), false);

  // Two television cameras on legs, one on each side of the rows, and what they hang on.
  const tv: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * 3.5, z = 3.7, y = 1.52, turn = Math.atan2(-x, -z);
    const turned = (g: THREE.BufferGeometry): THREE.BufferGeometry => at(g.rotateY(turn), x, y, z);
    tv.push(turned(new THREE.BoxGeometry(0.20, 0.24, 0.42)), turned(new THREE.BoxGeometry(0.17, 0.17, 0.24).translate(0, 0, 0.33)), turned(new THREE.BoxGeometry(0.05, 0.12, 0.16).translate(-0.13, 0.12, -0.08)));
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; tv.push(at(new THREE.CylinderGeometry(0.018, 0.018, 1.46, 8).rotateX(0.24).rotateY(a), x + Math.sin(a) * 0.17, 0.70, z + Math.cos(a) * 0.17)); }
  }
  make(tv, cloth(0x14161a, 0.6));

  // The lamps over the stage are for the people on it; the rest of the room is half dark.
  const wash = new THREE.HemisphereLight(0xdfe8ff, 0x5a5550, 2.3);
  const spot = (x: number, power: number): THREE.SpotLight => { const l = new THREE.SpotLight(0xfff4e6, power, 0, 0.62, 0.8, 2); l.position.set(x, HIGH - 0.15, 3.1); l.target.position.set(x * 0.3, 1.2, -0.6); root.add(l, l.target); gone.push(() => l.dispose()); return l; };
  root.add(wash); spot(-2.2, 60); spot(2.2, 60);

  const company = loadCompany([...crowd(),
    { at: [-4.2, 2.3], turn: Math.atan2(4.2, -2.5), does: 'photo' }, { at: [4.5, 2.9], turn: Math.atan2(-4.5, -3.1), does: 'photo' }, { at: [3.75, 4.35], turn: Math.atan2(-3.75, -4.4), does: 'listen' }]);
  root.add(company.object);

  // What the room looks like from the stage, for everything that shines in it, eyes included.
  const pmrem = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0c10);
  scene.add(root); root.position.y = -1.4; root.updateMatrixWorld(true);
  const around = pmrem.fromScene(scene, 0.03, 0.1, 40); root.position.y = 0; scene.remove(root); root.updateMatrixWorld(true); pmrem.dispose();

  const chair: Seat = { high: 0.47, back: 0.30 };
  const ask = (x: number, z: number): Mark => ({ x, z, facing: Math.atan2(-x, -z) });
  return {
    id: 'conference', object: root, around: around.texture, sky: null, lamps: [], solid,
    marks: { driver: { x: 0, z: 0, facing: 0, up: STAGE, sit: chair }, a: ask(0.15, 3.05), b: ask(1.35, 3.15), door: { x: -5.2, z: 1.2, facing: Math.PI / 2 } },
    third: ask(-1.15, 3.2), chair: () => null,
    company: [company], light: () => {}, update: (dt) => company.update(dt),
    dispose: () => { company.dispose(); for (const f of gone) f(); around.dispose(); },
  };
}
