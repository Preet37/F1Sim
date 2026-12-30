import * as THREE from 'three';
import type { Prop } from '../types';
import type { Hold } from './grasp';
import { TEAMS } from '../../data/teams';
import { drawBack, drawEnvelope, drawFelt, drawPageOne, drawToJet, scrawl } from './letter';
import { steering } from './vennPrints';
import { seeded } from './motion';
import { YOUR_LETTER, type Inside, type Papers, type Print } from './papers';
import { bar, block, both, loop, moved, paper, wheel, type Solid } from './solids';

/**
 * Things people hand to each other, and how each is held.
 *
 * All of them are made the way they sit in front of whoever has them: x across,
 * to the left, y up, z away from the body. A hold says where on the thing a hand
 * goes; `grasp.ts` closes the fingers on it.
 */

/** Where a thing is held: from between the shoulders, in metres for an arm of half a metre; how it is tipped forward, turned and rolled; and how far the elbows are out. */
export interface Carry { at: readonly [number, number, number]; turn: readonly [number, number, number]; out: number }
export interface PropModel {
  object: THREE.Object3D;
  /** Its shape, for the fingers. */
  solid: Solid;
  /** The left hand and the right one, each told as if it were a right one. */
  holds: readonly [Hold | null, Hold];
  carry: Carry; show: Carry;
  /** Held out to somebody. `twin` is the way it looks the same from their side: turned round standing up, or lying flat. */
  offer: Carry; twin: 'y' | 'z';
  /** Held up to be read by whoever has it. Only for what there is to read. */
  read?: Carry;
  /** Turns the writing round, for somebody who takes it from the other side: whoever holds a page out holds it so that the other one can read it. */
  face?(other: boolean): void;
}

const inNode = typeof document === 'undefined';
const kept = new Map<string, THREE.Material>();
const plain = (name: string, colour: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial => { let m = kept.get(name); if (!m) kept.set(name, m = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness })); return m as THREE.MeshStandardMaterial; };

function painted(name: string, w: number, h: number, draw: (c: HTMLCanvasElement, g: CanvasRenderingContext2D) => void, roughness = 0.9): THREE.MeshStandardMaterial {
  let m = kept.get(name) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ roughness, side: THREE.DoubleSide }); m.name = name;
    if (!inNode) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c, c.getContext('2d')!); m.map = new THREE.CanvasTexture(c); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8; }
    kept.set(name, m);
  }
  return m;
}

/** A sheet that is not quite flat. */
function sheet(w: number, h: number, bend: number, fold: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 12, 16), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w, y = p.getY(i) / h; p.setZ(i, bend * (x * x * 4 - 0.5) * w - fold * Math.abs(y) * h - fold * 0.5 * Math.abs(x) * w); }
  g.computeVertexNormals(); return g;
}
const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const turned = (pts: [number, number][], seg = 32): THREE.LatheGeometry => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
function slab(w: number, h: number, d: number, r: number, bevel: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - bevel, y = h / 2 - bevel; r = Math.max(0.0005, r - bevel);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -d / 2 + bevel); return g;
}

/** Paper with something on both sides, each the right way round for whoever looks at it. `over`: the back is upside down, to be read by somebody it is held out to. */
function printed(g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, over = false): THREE.Object3D {
  const back = g.clone(), uv = back.getAttribute('uv'), o = new THREE.Group(), side = (name: string, of: THREE.Side): THREE.Material => { const k = m.name + name; let q = kept.get(k); if (!q) { q = m.clone(); q.side = of; kept.set(k, q); } return q; };
  for (let i = 0; i < uv.count; i++) uv.setXY(i, over ? uv.getX(i) : 1 - uv.getX(i), over ? 1 - uv.getY(i) : uv.getY(i));
  o.add(mesh(g, side(' front', THREE.FrontSide)), mesh(back, side(' back', THREE.BackSide))); return o;
}

const LETTER = { w: 0.148, h: 0.21, bend: 0.05, fold: 0.035 };
/** One sheet, with writing on the side of whoever has it and nothing on the other. Both hands at the edges, a thumb on the writing and the fingers behind. Held out it lies flat, and the other one takes the far end of it. */
const letterOf = (print: Print): PropModel => {
  const { w, h, bend, fold } = LETTER, face = (x: number, y: number): number => bend * ((x / w) ** 2 * 4 - 0.5) * w - fold * Math.abs(y) - fold * 0.5 * Math.abs(x);
  const front = painted(print.key, 1024, 1448, (c) => print.draw(c), 0.92), back = painted(print.key + ' back', 256, 362, (c) => { if (front.map) drawBack(c, seeded('back'), front.map.image as CanvasImageSource); }, 0.92), page = sheet(w, h, bend, fold), other = page.clone(), uv = page.getAttribute('uv');
  // He who reads it is on the side of minus z, and his left is x.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), uv.getY(i)); front.side = THREE.BackSide; back.side = THREE.FrontSide; page.translate(0, 0, -0.0012);
  const both_ = new THREE.Group(), o = new THREE.Group(); both_.add(mesh(page, front), mesh(other, back)); o.add(both_);
  const hold: Hold = { at: [-0.045, -0.040, 0], fingers: [0.76, 0.54, 0.34], palm: [0, 0, -1], pads: [0.22, 0.36, 0.14], thumbIn: paper(w, h, (x, y) => face(x, y) - 0.0012, -1), thumbAt: [-0.055, -0.040, -0.005] };
  return { object: o, solid: paper(w, h, face, 1), holds: [hold, hold], carry: { at: [0, -0.21, 0.34], turn: [0.42, 0, 0], out: 0.30 }, read: { at: [0, -0.165, 0.355], turn: [0.60, 0, 0], out: 0.30 }, show: { at: [0, -0.12, 0.36], turn: [0.15, 0, 0], out: 0.35 }, offer: { at: [0, 0.02, 0], turn: [1.45, 0.28, 0], out: 0.05 }, twin: 'z', face: (away) => { both_.rotation.z = away ? Math.PI : 0; } };
};

/** What lies in an open box, from its floor up. */
const FILL: Record<Inside, (o: THREE.Group) => void> = {
  // Nineteen typed letters, that nobody reads out.
  copies: (o) => { const r = seeded('copies'); for (let i = 0; i < 19; i++) { const m = mesh(new THREE.PlaneGeometry(0.21, 0.29), typed('typed', null)); m.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + (r() - 0.5) * 0.14); m.position.set((r() - 0.5) * 0.008, 0.012 + i * 0.0022, (r() - 0.5) * 0.008); m.scale.setScalar(0.94); o.add(m); } },
  // Most of it is pens.
  pens: (o) => { const r = seeded('pens'), colours = [0x16263c, 0x7d1f24, 0x1d4a2c, 0x222222, 0xc9ccd2, 0x2a4f9c]; for (let i = 0; i < 34; i++) { const m = mesh(new THREE.CylinderGeometry(0.0042, 0.0036, 0.134, 8), plain('pen' + (i % 6), colours[i % 6], 0.35)); m.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.12, 0, (r() - 0.5) * 2.4); m.position.set((r() - 0.5) * 0.17, 0.010 + 0.0022 * i, (r() - 0.5) * 0.09); o.add(m); } const cup = mesh(turned(WALL, 24), plain('mug', 0x12395a, 0.22)); cup.position.set(0.10, 0.0, -0.05); o.add(cup); },
  // What people send in: standing up in rows, and some on top.
  post: (o) => {
    const r = seeded('post');
    for (let i = 0; i < 30; i++) { const m = mesh(new THREE.PlaneGeometry(0.14, 0.098), envelope(Math.floor(r() * 5))); m.position.set((i % 2 ? 0.075 : -0.075) + (r() - 0.5) * 0.012, 0.062 + r() * 0.02, -0.098 + Math.floor(i / 2) * 0.0135); m.rotation.set(-0.16 + (r() - 0.5) * 0.10, Math.PI, (r() - 0.5) * 0.10); o.add(m); }
    for (let i = 0; i < 4; i++) { const m = mesh(new THREE.PlaneGeometry(0.14, 0.098), envelope(i)); m.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.2, 0, Math.PI + (r() - 0.5) * 1.6); m.position.set((r() - 0.5) * 0.12, 0.128 + i * 0.004, (r() - 0.5) * 0.08); o.add(m); }
  },
  // Everything that was on one desk: a mug of pencils, a plant, a picture in a frame, and the shoebox that he was supposed to throw away.
  desk: (o) => {
    const cup = mesh(turned(WALL, 24), plain('hismug', 0xe6dcc3, 0.3)), pot = mesh(turned([[0, 0], [0.032, 0], [0.044, 0.070], [0.047, 0.072], [0.044, 0.076], [0.038, 0.070], [0, 0.066]], 20), plain('pot', 0xa4552f, 0.85)), box = mesh(new THREE.BoxGeometry(0.15, 0.10, 0.10), plain('shoebox', 0x2c5a4a, 0.75), 0.070, 0.080, -0.050), frame = mesh(slab(0.09, 0.12, 0.010, 0.004, 0.001), plain('frame', 0x3a2415, 0.4), 0.04, 0.120, 0.075);
    cup.position.set(-0.10, 0.045, 0.055); for (let i = 0; i < 5; i++) { const p = mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.15, 6), plain('pencil', 0xe0a020, 0.5), -0.10 + Math.cos(i * 1.3) * 0.016, 0.135, 0.055 + Math.sin(i * 1.3) * 0.016); p.rotation.set(Math.sin(i * 1.3) * 0.18, 0, -Math.cos(i * 1.3) * 0.18); o.add(p); }
    pot.position.set(-0.085, 0.050, -0.055); const leaf = plain('leaf', 0x3d7a3a, 0.7); leaf.side = THREE.DoubleSide; for (let i = 0; i < 11; i++) { const m = mesh(new THREE.CircleGeometry(0.030, 8), leaf), a = i * 2.4, up = 0.150 + (i % 4) * 0.022; m.scale.set(0.55, 1.35, 1); m.position.set(-0.085 + Math.cos(a) * 0.030, up, -0.055 + Math.sin(a) * 0.030); m.rotation.set(-0.7, Math.PI / 2 - a, 0, 'YXZ'); o.add(m); }
    const lid = mesh(new THREE.BoxGeometry(0.156, 0.022, 0.106), plain('shoelid', 0x376f5b, 0.75), 0.070, 0.136, -0.050); frame.rotation.x = -0.25; o.add(cup, pot, box, lid, frame);
  },
  // One from every team in the book, each on its own paper.
  answers: (o) => { const r = seeded('answers'); for (let i = 0; i < 19; i++) { const t = TEAMS[(i * 7 + 2) % TEAMS.length], m = mesh(new THREE.PlaneGeometry(0.148, 0.21), typed('head ' + t.id, t)); m.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.5); m.position.set((i % 2 ? 0.055 : -0.055) + (r() - 0.5) * 0.03, 0.03 + i * 0.0048, (r() - 0.5) * 0.02); m.scale.setScalar(0.90); o.add(m); } },
};
/** The end of an envelope, or its face with a stamp on it. */
const envelope = (i: number): THREE.MeshStandardMaterial => painted('envelope' + i, 220, 154, (_, g) => {
  const r = seeded('envelope' + i); g.fillStyle = ['#f3efe4', '#b9d3ea', '#efe3c8', '#f6f4ef', '#e9d2cf'][i]; g.fillRect(0, 0, 220, 154); g.strokeStyle = 'rgba(60,50,40,.35)'; g.lineWidth = 3; g.strokeRect(1, 1, 218, 152);
  g.fillStyle = ['#b3392f', '#2c6e49', '#30589c', '#7a4a9a', '#b3392f'][i]; g.fillRect(178, 12, 28, 34); g.fillStyle = 'rgba(30,32,60,.8)'; for (let k = 0; k < 4; k++) g.fillRect(58, 66 + k * 18, 50 + r() * 60, 5);
});

/** A page out of a machine, seen from too far off to be read: only whose paper it is can be. */
const typed = (key: string, team: { name: string; colour: number } | null): THREE.MeshStandardMaterial => painted(key, 420, 594, (_, g) => {
  const r = seeded(key); g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 420, 594); let y = 70;
  if (team) { const css = '#' + team.colour.toString(16).padStart(6, '0'); g.fillStyle = css; g.fillRect(0, 0, 420, 14); g.font = '700 30px sans-serif'; g.fillText(team.name.toUpperCase(), 36, 66, 350); g.fillRect(36, 80, 348, 3); y = 128; }
  g.fillStyle = 'rgba(40,42,50,.62)'; for (const n of [1, 0, 6, 5, 1]) { for (let i = 0; i < n; i++, y += 19) { let x = 36; const end = n === 1 ? 170 : i === n - 1 ? 220 : 380; while (x < end) { const w = 10 + r() * 38; g.fillRect(x, y, Math.min(w, end - x), 6); x += w + 7; } } y += 20; }
});

const CUP: [number, number][] = [[0, 0.07], [0.040, 0.07], [0.036, 0.078], [0.014, 0.092], [0.010, 0.118], [0.017, 0.130], [0.012, 0.140], [0.030, 0.158], [0.062, 0.195], [0.076, 0.250], [0.080, 0.300], [0.084, 0.304], [0.080, 0.306], [0.074, 0.298], [0.068, 0.24], [0.03, 0.18], [0, 0.17]], FOOT: [number, number][] = [[0, 0], [0.056, 0], [0.058, 0.004], [0.056, 0.05], [0.046, 0.068], [0, 0.07]];
/** Between two hands by its foot, where the stem begins. Slantwise, so that a wrist can still do it with the arms up. */
const onFoot = (size: number): { solid: Solid; holds: readonly [Hold, Hold] } => {
  const hold: Hold = { at: [-0.0565 * size, 0.036 * size + (size - 1) * 0.004, 0], fingers: [0, 0.60, 0.80], palm: [1, 0, 0], along: 0.80, across: 0.02 };
  return { solid: both(wheel(FOOT, size), wheel(CUP, size), loop([0.076 * size, 0.246 * size, 0], 0.040 * size, 0.0052 * size), loop([-0.076 * size, 0.246 * size, 0], 0.040 * size, 0.0052 * size)), holds: [hold, hold] };
};
const BOTTLE: [number, number][] = [[0, -0.17], [0.050, -0.17], [0.058, -0.160], [0.060, -0.13], [0.060, 0.02], [0.054, 0.065], [0.036, 0.115], [0.021, 0.16], [0.018, 0.17]], FOIL: [number, number][] = [[0.0225, 0.135], [0.0195, 0.17], [0.0180, 0.225], [0.0205, 0.232], [0.0205, 0.244], [0, 0.246]];
const WALL: [number, number][] = [[0, 0], [0.036, 0], [0.0395, 0.004], [0.0405, 0.05], [0.041, 0.094], [0.0395, 0.0955], [0.0375, 0.094], [0.0365, 0.02], [0.033, 0.008], [0, 0.008]];

/** Her book, shut: as wide, as high and as thick as it is. */
const BOOK = { w: 0.142, h: 0.196, d: 0.030 };
/** Green cloth, worn pale along the edges, with a paper label. The label is hers. */
const cloth = (label: boolean): THREE.MeshStandardMaterial => painted(label ? 'book front' : 'book cloth', 512, 714, (c, g) => {
  const r = seeded('book'), W = c.width, H = c.height; g.fillStyle = '#1f3d30'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < W; i += 2) { g.fillStyle = `rgba(${r() < 0.5 ? '10,24,18' : '92,128,106'},${r() * 0.10})`; g.fillRect(i, 0, 1, H); } for (let i = 0; i < H; i += 2) { g.fillStyle = `rgba(${r() < 0.5 ? '10,24,18' : '92,128,106'},${r() * 0.10})`; g.fillRect(0, i, W, 1); }
  for (let i = 0; i < 420; i++) { const e = r() * 14 * r(), along = r(), s = Math.floor(r() * 4), x = s === 0 ? e : s === 1 ? W - e : along * W, y = s === 2 ? e : s === 3 ? H - e : along * H; g.fillStyle = `rgba(158,156,124,${0.10 + r() * 0.25})`; g.fillRect(x - 5, y - 5, 3 + r() * 14, 3 + r() * 12); }
  const ring = g.createRadialGradient(350, 540, 58, 350, 540, 72); ring.addColorStop(0, 'rgba(8,16,12,0)'); ring.addColorStop(0.5, 'rgba(8,16,12,.35)'); ring.addColorStop(1, 'rgba(8,16,12,0)'); if (!label) return; g.fillStyle = ring; g.fillRect(270, 460, 160, 160);
  g.fillStyle = '#d9cfb4'; g.fillRect(126, 150, 260, 128); g.strokeStyle = 'rgba(120,52,44,.8)'; g.lineWidth = 3; g.strokeRect(136, 160, 240, 108); scrawl(g, r, 'J. Kuiper', 154, 232, { ink: '#1d2c55', size: 21, thick: 4 });
}, 0.86);
/** A board with that cloth over all of it. */
const board = (w: number, h: number): THREE.BufferGeometry => { const g = slab(w, h, 0.0030, 0.004, 0.0008), p = g.getAttribute('position'), uv = g.getAttribute('uv'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w * 0.88 + 0.5, p.getY(i) / h * 0.88 + 0.5); return g; };
/** Black, with two ears, over the front cover and what is under it. Its middle is where the edge of the book is. */
function clip(): THREE.Object3D {
  const o = new THREE.Group(), iron = plain('iron', 0x15171b, 0.38, 0.65), jaw = mesh(slab(0.040, 0.017, 0.0016, 0.003, 0.0005), iron, 0, -0.0055, -0.0015), roll = mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.040, 14), iron, 0, 0.0046, 0.0032); roll.rotation.z = Math.PI / 2; o.add(jaw, roll);
  for (const [z, tip] of [[-0.0035, -0.42], [0.0098, 0.42]] as const) { const ear = mesh(slab(0.024, 0.019, 0.0014, 0.007, 0.0005), iron, 0, 0.0150, z); ear.rotation.x = tip; o.add(ear); } return o;
}
/** How the open book lies, away from whoever reads it: down into the middle, up again, and out to the edge. */
const OPEN = { w: 0.272, h: 0.188 }, leaf = (x: number): number => { const u = Math.min(1, Math.abs(x) / (OPEN.w / 2)); return 0.004 - 0.016 * (1 - Math.exp(-u * 9)) * (1 - 0.55 * u * u); };

/** A soft hat with a brim all round, that has been sat on. From the middle of the top outwards, and then down. */
const HAT: [number, number][] = [[0, 0.046], [0.052, 0.046], [0.074, 0.043], [0.081, 0.036], [0.086, 0.010], [0.091, -0.018], [0.094, -0.024], [0.112, -0.034], [0.134, -0.044]];
const sat = (p: THREE.BufferAttribute): void => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z), top = Math.max(0, (y + 0.02) / 0.066); p.setXYZ(i, x * 0.94, y + 0.0040 * Math.sin(3 * a + 0.7) * (q / 0.134) ** 2 - top * (0.012 * Math.exp(-(((x - 0.018) / 0.042) ** 2) - ((z + 0.01) / 0.05) ** 2) + 0.003 * Math.sin(2 * a)), z * 1.08); } };
/** Whoever holds it has the number on the far side, where the other one can read it. `number` is the player's. */
export function hatMesh(number: number | string = 19): THREE.Object3D {
  const o = new THREE.Group(), W = 1024, H = 512, name = 'hat ' + number, r = seeded('hat');
  const cotton = painted(name, W, H, (_, g) => {
    g.fillStyle = '#c3b48d'; g.fillRect(0, 0, W, H); for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '96,80,48' : '236,226,196'},${r() * 0.16})`; g.fillRect(r() * W, r() * H, 1 + r() * 5, 1 + r() * 2); }
    // Stitches round the brim, and where it has been on his head on hot days. The picture goes round it once, and from the middle of the top (0) to the edge.
    g.strokeStyle = 'rgba(92,74,42,.55)'; g.lineWidth = 2; g.setLineDash([7, 5]); for (const y of [0.800, 0.855, 0.910, 0.965]) { g.beginPath(); g.moveTo(0, y * H); g.lineTo(W, y * H); g.stroke(); } g.setLineDash([]); g.fillStyle = 'rgba(88,66,34,.20)'; g.fillRect(0, 0.66 * H, W, 0.08 * H);
    // Twice as many dots along as down, for the same distance on the cloth.
    g.save(); g.translate(W * 0.5, 0.665 * H); g.scale(1, 1.30); drawFelt(g, seeded('felt'), String(number), 0, 0, 40); g.restore();
  }, 0.95);
  // Told by how far it is along the cloth, so that the writing is not pulled.
  const g = turned(HAT, 72), uv = g.getAttribute('uv'), far = [0]; for (let i = 1; i < HAT.length; i++) far.push(far[i - 1] + Math.hypot(HAT[i][0] - HAT[i - 1][0], HAT[i][1] - HAT[i - 1][1])); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - far[i % HAT.length] / far[HAT.length - 1]);
  // The seam goes to the back, so that the middle of the picture is in front.
  g.rotateY(Math.PI); sat(g.getAttribute('position') as THREE.BufferAttribute); g.computeVertexNormals(); o.add(mesh(g, cotton)); return o;
}

/** A rim, a middle and three spokes. */
export function steeringWheel(m: THREE.Material): THREE.Group {
  const o = new THREE.Group(); o.add(mesh(new THREE.TorusGeometry(0.185, 0.0145, 12, 48), m), mesh(slab(0.13, 0.10, 0.045, 0.02, 0.006), m, 0, -0.005, 0.03), mesh(new THREE.BoxGeometry(0.34, 0.028, 0.016), m, 0, 0, 0.012), mesh(new THREE.BoxGeometry(0.03, 0.17, 0.016), m, 0, -0.09, 0.012)); return o;
}

const MAKE: Record<Prop, (papers: Papers) => PropModel> = {
  trace: () => letterOf(steering),
  letter: ({ letter }) => letterOf(letter ?? YOUR_LETTER),
  post: ({ post, letter }) => letterOf(post ?? letter ?? YOUR_LETTER),
  card: ({ card }) => {
    const m = card ? painted(card.key, 512, 320, (c) => card.draw(c), 0.35) : painted('card', 512, 320, (c, g) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#ec5406'; g.fillRect(0, 0, 14, 320); g.fillStyle = '#22252b'; g.font = '600 40px sans-serif'; g.fillText('DOMINIC', 56, 128); g.font = '22px sans-serif'; g.fillStyle = '#5a5f69'; g.fillText('ALBION RACING', 56, 164); g.fillRect(56, 214, 210, 3); g.fillRect(56, 240, 160, 3); void c; }, 0.6);
    const flat = (): number => 0, w = 0.085, h = 0.053;
    // By one corner, between the thumb and the first two fingers. Whoever it is held out to can read it.
    return { object: printed(new THREE.PlaneGeometry(w, h), m, true), solid: paper(w, h, flat, 1), holds: [null, { at: [-0.010, -0.004, 0], fingers: [0.62, 0.62, 0.45], palm: [0, 0, -1], pads: [0.46, 0.42, 0.22], idle: { ring: 0.55, little: 0.6 }, thumbIn: paper(w, h, flat, -1), thumbAt: [-0.018, -0.008, -0.004] }],
      carry: { at: [-0.09, -0.25, 0.30], turn: [0.75, 0.15, 0], out: 0.30 }, show: { at: [-0.08, -0.16, 0.42], turn: [0.30, 0.1, 0], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.50, 0.45, 0], out: 0.05 }, twin: 'z' };
  },
  /** A car key on a leather tag, held by the tag. */
  key: () => {
    const flat = (): number => 0, w = 0.085, h = 0.053, o = new THREE.Group(), steel = plain('keysteel', 0xb9bdc4, 0.28, 1), tag = mesh(slab(0.052, 0.030, 0.0026, 0.008, 0.0008), plain('tag', 0x6b3418, 0.7), -0.018, -0.004, 0), ring = mesh(new THREE.TorusGeometry(0.0115, 0.0012, 6, 22), steel, 0.018, -0.006, 0), head = mesh(slab(0.026, 0.030, 0.0075, 0.009, 0.0012), plain('keyhead', 0x17181b, 0.45), 0.034, -0.026, 0), blade = mesh(slab(0.0085, 0.040, 0.0022, 0.001, 0.0004), steel, 0.046, -0.056, 0);
    head.rotation.z = 0.35; blade.rotation.z = 0.35; o.add(tag, ring, head, blade);
    return { object: o, solid: paper(w, h, flat, 1), holds: [null, { at: [-0.010, -0.004, 0], fingers: [0.62, 0.62, 0.45], palm: [0, 0, -1], pads: [0.46, 0.42, 0.22], idle: { ring: 0.55, little: 0.6 }, thumbIn: paper(w, h, flat, -1), thumbAt: [-0.018, -0.008, -0.004] }],
      carry: { at: [-0.09, -0.25, 0.30], turn: [0.55, 0.15, 0], out: 0.30 }, show: { at: [-0.08, -0.16, 0.42], turn: [0.20, 0.1, 0], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.20, 0, 0], out: 0.25 }, twin: 'z' };
  },
  pen: () => {
    const o = new THREE.Group(), b = mesh(turned([[0, -0.068], [0.0008, -0.066], [0.0036, -0.054], [0.0042, -0.02], [0.0042, 0.05], [0.0036, 0.066], [0, 0.068]], 14), plain('pen', 0x16263c, 0.3)), c = mesh(new THREE.BoxGeometry(0.0016, 0.034, 0.002), plain('steel', 0xc9ccd2, 0.25, 1), 0.0048, 0.045, 0);
    o.add(b, c);
    return { object: o, solid: bar([0, -0.062, 0], [0, 0.064, 0], 0.0042), holds: [null, { at: [0.023, -0.038, -0.004], fingers: [0.976, -0.22, 0], palm: [-0.108, -0.48, -0.871], pads: [0.224, 0.625, 0.372], idle: { ring: 0.55, little: 0.65 } }],
      // As for writing: between the thumb and two fingers, with its other end back over the hand.
      carry: { at: [-0.07, -0.25, 0.29], turn: [-0.54, -0.89, -0.14], out: 0.35 }, show: { at: [-0.05, -0.19, 0.35], turn: [-0.54, -0.77, -0.04], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.40, -0.60, 0], out: 0.05 }, twin: 'z' };
  },
  phone: ({ phone }) => {
    const o = new THREE.Group(), body = mesh(slab(0.071, 0.146, 0.0082, 0.011, 0.0014), plain('phone', 0x16181c, 0.35, 0.4)), face = mesh(new THREE.PlaneGeometry(0.066, 0.140), painted('screen ' + (phone?.key ?? ''), phone ? 512 : 256, phone ? 1080 : 540, (c, g) => { if (phone) { phone.draw(c); return; } const s = g.createLinearGradient(0, 0, 0, 540); s.addColorStop(0, '#0d1c2c'); s.addColorStop(1, '#1d3a55'); g.fillStyle = s; g.fillRect(0, 0, 256, 540); g.fillStyle = '#e8eef5'; g.font = '300 58px sans-serif'; g.textAlign = 'center'; g.fillText('07:42', 128, 130); g.fillStyle = 'rgba(255,255,255,.16)'; for (const y of [300, 372]) g.fillRect(18, y, 220, 58); void c; }, 0.12), 0, 0, -0.0046);
    // Its back lies in the hand, and its face looks at whoever has it.
    face.rotation.y = Math.PI; o.add(body, face);
    return { object: o, solid: block(0.071, 0.146, 0.0082, 0.002), holds: [null, { at: [-0.008, -0.022, 0.0041], fingers: [0.60, 0.80, 0], palm: [0, 0, -1], along: 0.92, thumbAt: [-0.024, 0.030, -0.006] }],
      carry: { at: [-0.10, -0.085, 0.28], turn: [0.70, -0.32, 0], out: 0.06 }, show: { at: [-0.08, -0.04, 0.38], turn: [0.30, -0.28, 0], out: 0.12 }, offer: { at: [0, 0, 0], turn: [1.50, 0.25, 0], out: 0.05 }, read: { at: [-0.08, -0.025, 0.29], turn: [0.62, -0.30, 0], out: 0.06 }, twin: 'z' };
  },
  mug: () => {
    const o = new THREE.Group(), glaze = plain('mug', 0x12395a, 0.22), cup = mesh(turned(WALL, 32), glaze), tea = mesh(new THREE.CircleGeometry(0.0372, 28), plain('tea', 0x4a2712, 0.12), 0, 0.078, 0), ear = mesh(new THREE.TorusGeometry(0.026, 0.0052, 8, 18, Math.PI * 1.1), glaze, 0.040, 0.050, 0);
    tea.rotation.x = -Math.PI / 2; ear.rotation.z = -Math.PI * 0.55; ear.scale.set(0.85, 1.15, 1); const band = mesh(new THREE.CylinderGeometry(0.0412, 0.0410, 0.010, 32, 1, true), plain('ice', 0x8fd6ff, 0.3), 0, 0.074, 0); o.add(cup, tea, ear, band);
    // Round the mug, with the handle on the far side of it: a glove does not go through that.
    return { object: o, solid: both(wheel(WALL), loop([0.040, 0.050, 0], 0.026, 0.0052, [1.15, 0.85])), holds: [null, { at: [-0.0405, 0.046, 0], fingers: [0, 0.10, 1], palm: [1, 0, 0], along: 0.78 }],
      carry: { at: [-0.075, -0.34, 0.33], turn: [0, 0.15, 0], out: 0.35 }, show: { at: [-0.05, -0.24, 0.40], turn: [0, 0.1, 0], out: 0.35 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.3 }, twin: 'y' };
  },
  tin: () => {
    const o = new THREE.Group(), lid = painted('tin', 512, 360, (c, g) => { g.fillStyle = '#7d1f24'; g.fillRect(0, 0, 512, 360); g.strokeStyle = '#d8b46a'; g.lineWidth = 6; g.strokeRect(22, 22, 468, 316); g.lineWidth = 2; g.strokeRect(34, 34, 444, 292); g.fillStyle = '#e6cd95'; g.textAlign = 'center'; g.font = 'italic 600 58px serif'; g.fillText('Assorted', 256, 170); g.font = '600 40px serif'; g.fillText('BISCUITS', 256, 226); for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(40,20,12,${Math.random() * 0.25})`; g.fillRect(Math.random() * 512, Math.random() * 360, 1 + Math.random() * 9, 1 + Math.random() * 2); } void c; }, 0.42);
    const box = mesh(slab(0.235, 0.170, 0.056, 0.018, 0.002), plain('tinside', 0x6d1b20, 0.4, 0.35), 0, 0, 0), top = mesh(slab(0.241, 0.176, 0.016, 0.020, 0.003), plain('tinside', 0x6d1b20, 0.4, 0.35), 0, 0, 0.026), face = mesh(new THREE.PlaneGeometry(0.222, 0.158), lid, 0, 0, 0.0345);
    o.add(box, top, face); o.rotation.x = -Math.PI / 2; const h = new THREE.Group(); h.add(o);
    // On the fingers of both hands, with the thumbs up its sides.
    const hold: Hold = { at: [-0.1205, -0.012, -0.01], fingers: [0.20, -0.10, 0.97], palm: [1, 0.45, 0], along: 0.85 };
    return { object: h, solid: both(block(0.235, 0.056, 0.170, 0.004), block(0.241, 0.016, 0.176, 0.003, [0, 0.026, 0])), holds: [hold, hold], carry: { at: [0, -0.33, 0.35], turn: [0, 0, 0], out: 0.30 }, show: { at: [0, -0.22, 0.42], turn: [-0.15, 0, 0], out: 0.50 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.3 }, twin: 'y' };
  },
  box: ({ box }) => {
    const o = new THREE.Group(), paint = (name: string, words = ''): THREE.MeshStandardMaterial => painted(name + words, 256, 256, (_, g) => { const r = seeded(name); g.fillStyle = '#a57c52'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 3) { g.fillStyle = `rgba(80,50,25,${0.03 + r() * 0.06})`; g.fillRect(0, i, 256, 1); } if (name === 'boxlid') { g.fillStyle = 'rgba(214,190,150,.8)'; g.fillRect(112, 0, 32, 256); } if (words) { g.fillStyle = 'rgba(40,25,12,.75)'; g.font = '600 34px sans-serif'; g.fillText(words, 30, 80); g.fillRect(30, 96, 90, 3); } });
    const side = paint('boxside'), named = box?.name ? paint('boxside', box.name) : side, W = 0.32, H = 0.20, D = 0.24, T = 0.004, wall = (w: number, h: number, d: number, x: number, y: number, z: number, m = side): void => { o.add(mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z)); };
    if (!box) o.add(mesh(new THREE.BoxGeometry(W, H, D), [side, side, paint('boxlid'), side, side, side]));
    else {
      // Open, so that one sees what it is all about.
      wall(W, T, D, 0, -H / 2 + T / 2, 0); wall(W, H, T, 0, 0, D / 2 - T / 2, named); wall(W, H, T, 0, 0, -D / 2 + T / 2); wall(T, H, D - 2 * T, W / 2 - T / 2, 0, 0); wall(T, H, D - 2 * T, -W / 2 + T / 2, 0, 0);
      const inside = new THREE.Group(); FILL[box.inside](inside); inside.position.y = box.inside === 'copies' ? 0.03 : box.inside === 'pens' ? 0.0 : -0.03; const under = mesh(new THREE.BoxGeometry(W - 2 * T, inside.position.y + H / 2 - T, D - 2 * T), side, 0, (inside.position.y - H / 2 + T) / 2, 0); o.add(under, inside);
    }
    // Under the two near corners. The other two are left for somebody else's hands.
    const hold: Hold = { at: [-0.118, -0.10, -0.078], fingers: [0.88, 0, 0.47], palm: [0.2, 1, 0], along: 1.05, thumbAt: [-0.163, -0.060, -0.060] };
    return { object: o, solid: block(0.32, 0.20, 0.24), holds: [hold, hold], carry: { at: [0, -0.27, 0.36], turn: [0, 0, 0], out: 0.55 }, show: { at: [0, -0.235, 0.37], turn: [0, 0, 0], out: 0.45 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.5 }, twin: 'y' };
  },
  /** Jet's, with every drive in it. Lying in both hands with the cover up, and the thumbs on it: nobody else opens it. */
  book: () => {
    const { w, h, d } = BOOK, o = new THREE.Group(), whole = new THREE.Group(), green = cloth(false), front = mesh(new THREE.PlaneGeometry(w - 0.006, h - 0.004), cloth(true), -0.002, 0, -d / 2 - 0.0002), pages = plain('pages', 0xcbbf9f, 0.95), held = clip(); front.rotation.y = Math.PI;
    const spine = mesh(new THREE.CylinderGeometry(d / 2, d / 2, h, 16, 1, false, 0, Math.PI), plain('spine', 0x1c382c, 0.86), w / 2 - 0.006, 0, 0); spine.scale.x = 0.55; whole.add(o);
    o.add(mesh(board(w, h), green, 0, 0, -d / 2 + 0.0015), mesh(board(w, h), green, 0, 0, d / 2 - 0.0015), mesh(new THREE.BoxGeometry(w - 0.010, h - 0.010, d - 0.0052), pages, 0.001, 0, 0), spine, front);
    held.position.set(-0.034, h / 2, -d / 2); o.add(held);
    const hold: Hold = { at: [-0.043, -0.046, d / 2], fingers: [0.74, 0.66, 0], palm: [0, 0, -1], along: 0.98, thumbAt: [-0.058, -0.030, -d / 2 - 0.003] };
    return { object: whole, solid: block(w, h, d, 0.003), holds: [hold, hold], carry: { at: [0, -0.285, 0.33], turn: [0.98, 0, 0], out: 0.40 }, show: { at: [0, -0.20, 0.40], turn: [0.80, 0, 0], out: 0.40 }, offer: { at: [0, 0, 0], turn: [1.15, 0, 0], out: 0.30 }, twin: 'z', face: (away) => { o.rotation.z = away ? Math.PI : 0; } };
  },
  /** The same one, open where the clip was. */
  page: () => {
    const { w, h } = OPEN, o = new THREE.Group(), whole = new THREE.Group(), green = cloth(false), back = 0.0165, page = new THREE.PlaneGeometry(w, h, 56, 1); page.rotateY(Math.PI);
    const p = page.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, leaf(p.getX(i)) - 0.0004); page.computeVertexNormals();
    const across = new THREE.Shape(); across.moveTo(-w / 2, -back); for (let i = 0; i <= 48; i++) { const x = -w / 2 + (w * i) / 48; across.lineTo(x, -leaf(x)); } across.lineTo(w / 2, -back); across.closePath();
    const block_ = new THREE.ExtrudeGeometry(across, { depth: h - 0.001, bevelEnabled: false }); block_.translate(0, 0, -(h - 0.001) / 2); block_.rotateX(-Math.PI / 2);
    const paper_ = plain('pages both', 0xcbbf9f, 0.95); paper_.side = THREE.DoubleSide; const ink = painted('page one', 2048, 1418, (c) => drawPageOne(c, seeded('page one')), 0.93); ink.side = THREE.FrontSide;
    whole.add(o); o.add(mesh(block_, paper_), mesh(page, ink), mesh(board(w + 0.012, h + 0.010), green, 0, 0, back + 0.0013));
    const hold: Hold = { at: [-0.097, -0.052, back + 0.003], fingers: [0.62, 0.76, 0], palm: [0, 0, -1], along: 0.98, thumbAt: [-0.121, -0.046, -0.006] };
    return { object: whole, solid: block(w + 0.012, h + 0.010, back + 0.008, 0.003, [0, 0, (back - 0.002) / 2]), holds: [hold, hold], carry: { at: [0, -0.245, 0.335], turn: [0.78, 0, 0], out: 0.42 }, read: { at: [0, -0.185, 0.350], turn: [0.60, 0, 0], out: 0.40 }, show: { at: [0, -0.17, 0.37], turn: [0.50, 0, 0], out: 0.42 }, offer: { at: [0, 0, 0], turn: [1.15, 0, 0], out: 0.30 }, twin: 'z', face: (away) => { o.rotation.z = away ? Math.PI : 0; } };
  },
  /** Round the brim with both hands, as somebody holds a hat that is not theirs. */
  hat: ({ number }) => {
    // By the brim, from the sides, with the thumbs on top of it.
    const hold: Hold = { at: [-0.094, -0.049, -0.055], fingers: [0.228, 0.227, 0.663], palm: [0.792, 1.123, -0.103], along: 1.074, thumbAt: [-0.121, -0.023, -0.005] };
    return { object: hatMesh(number), solid: both(wheel(HAT.slice(0, 7)), wheel([[0, -0.030], [0.094, -0.026], [0.126, -0.040], [0.126, -0.046], [0, -0.046]])), holds: [hold, hold], carry: { at: [0, -0.285, 0.385], turn: [0.10, 0, 0], out: 0.45 }, show: { at: [0, -0.20, 0.40], turn: [0.22, 0, 0], out: 0.45 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.45 }, twin: 'y' };
  },
  /** One page, held in front of what it came in: she reads it, and the other one sees who it was to. */
  lady: () => {
    const m = letterOf({ key: 'to jet', draw: (c) => drawToJet(c, seeded('to jet')) }), cover = mesh(sheet(0.172, 0.122, 0.03, 0.01), painted('envelope', 1024, 726, (c) => drawEnvelope(c, seeded('envelope')), 0.92), 0.004, 0.034, 0.0045), o = new THREE.Group(), whole = new THREE.Group(); cover.rotation.z = 0.05; o.add(m.object, cover); whole.add(o);
    return { ...m, object: whole, face: (away) => { o.rotation.z = away ? Math.PI : 0; }, read: undefined, carry: { at: [0, -0.20, 0.35], turn: [0.16, 0, 0], out: 0.32 }, show: { at: [0, -0.13, 0.38], turn: [-0.06, 0, 0], out: 0.35 } };
  },
  /** A steering wheel, at a quarter to three. `sets/van.ts` has the same one for when nobody holds it. */
  wheel: () => {
    const o = steeringWheel(plain('rim', 0x141518, 0.6)), hold: Hold = { at: [-0.196, 0.030, 0.0], fingers: [0.10, 0.30, 1], palm: [1, 0, 0], along: 0.86 };
    return { object: o, solid: loop([0, 0, 0], 0.185, 0.0145), holds: [hold, hold], carry: { at: [0, -0.165, 0.43], turn: [0.42, 0, 0], out: 0.42 }, show: { at: [0, -0.165, 0.43], turn: [0.42, 0, 0], out: 0.42 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.4 }, twin: 'y' };
  },
  /** The winner's: the same shape, half as big again, with a band of gold. */
  cup: () => {
    const { object } = MAKE.trophy({}), o = new THREE.Group(), gold = plain('gold', 0xd8a94a, 0.2, 1); object.scale.setScalar(1.62);
    o.add(object, mesh(turned([[0.1295, 0.452], [0.1345, 0.456], [0.1350, 0.476], [0.1310, 0.480]], 40), gold), mesh(turned([[0.0945, 0.076], [0.0965, 0.080], [0.0935, 0.088]], 40), gold));
    return { object: o, ...onFoot(1.62), carry: { at: [0, -0.40, 0.33], turn: [0, 0, 0], out: 0.55 }, show: { at: [0, -0.32, 0.38], turn: [0, 0, 0], out: 0.55 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.5 }, twin: 'y' };
  },
  /** Three litres: one hand round the neck, the thumb over the mouth of it, the other under the far end. */
  bottle: () => {
    const o = new THREE.Group(), glass = plain('bottle', 0x0c2415, 0.12), foil = plain('foil', 0xd2a748, 0.34, 0.9), label = painted('label', 256, 128, (c, g) => { g.fillStyle = '#efe7d2'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1c1c20'; g.textAlign = 'center'; g.font = '600 38px serif'; g.fillText('BELVAIR', 128, 62); g.font = 'italic 20px serif'; g.fillText('Grande Réserve', 128, 94); void c; }, 0.6);
    o.add(mesh(turned(BOTTLE, 32), glass), mesh(turned(FOIL, 24), foil)); const tag = mesh(new THREE.CylinderGeometry(0.0606, 0.0606, 0.09, 24, 1, true, Math.PI - 1.25, 2.5), label, 0, -0.06, 0); o.add(tag);
    return { object: o, solid: both(wheel(BOTTLE), wheel(FOIL)), holds: [{ at: [-0.030, -0.105, 0.051], fingers: [0.85, 0, 0.50], palm: [0.50, 0, -0.85], along: 0.80 }, { at: [0.006, 0.175, 0.020], fingers: [0.93, 0.15, -0.32], palm: [-0.30, 0, -0.95], along: 0.92, thumbAt: [0, 0.235, -0.018] }],
      carry: { at: [0.03, -0.285, 0.268], turn: [0.46, 0, 0.28], out: 0.50 }, show: { at: [0.02, -0.28, 0.28], turn: [0.6, 0, 0], out: 0.5 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.4 }, twin: 'y' };
  },
  /** One hand on the grip with a finger over the button, the other under the lens. Up at the eye, or down to see what is on the back of it. */
  camera: () => {
    const o = new THREE.Group(), black = plain('camera', 0x16171a, 0.62), glass = plain('lens', 0x0a0f1c, 0.08, 0.4), rubber = plain('rubber', 0x0c0c0d, 0.95), y = 0.004;
    const barrel = (r: number, far: number, z: number, m: THREE.Material): THREE.Mesh => { const o_ = mesh(turned([[0, -far / 2], [r, -far / 2], [r, far / 2], [0, far / 2]], 28), m, 0.008, y, z); o_.rotation.x = Math.PI / 2; return o_; }, screen = mesh(new THREE.PlaneGeometry(0.074, 0.050), painted('camera back', 96, 64, (_, g) => { g.fillStyle = '#2a3f55'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#d8b48f'; g.beginPath(); g.arc(50, 26, 9, 0, 7); g.fill(); g.fillStyle = '#c4362c'; g.fillRect(34, 36, 32, 28); }, 0.25), 0.014, -0.010, -0.0372);
    screen.rotation.y = Math.PI;
    o.add(mesh(slab(0.138, 0.098, 0.072, 0.014, 0.004), black), mesh(slab(0.054, 0.034, 0.066, 0.010, 0.004), black, 0.008, 0.060, -0.002), mesh(slab(0.036, 0.094, 0.052, 0.012, 0.004), rubber, -0.066, -0.002, 0.030), mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 14), plain('steel', 0xc9ccd2, 0.25, 1), -0.066, 0.050, 0.040),
      barrel(0.036, 0.060, 0.062, black), barrel(0.040, 0.110, 0.146, rubber), barrel(0.0403, 0.006, 0.150, plain('steel', 0xc9ccd2, 0.25, 1)), barrel(0.043, 0.075, 0.236, black), barrel(0.037, 0.002, 0.2735, glass), screen, mesh(slab(0.034, 0.024, 0.014, 0.006, 0.002), rubber, 0.008, 0.058, -0.040));
    const solid = both(block(0.138, 0.098, 0.072, 0.010), block(0.036, 0.094, 0.052, 0.012, [-0.066, -0.002, 0.030]), moved(wheel([[0, 0.035], [0.036, 0.035], [0.036, 0.091], [0.040, 0.0915], [0.040, 0.198], [0.043, 0.1985], [0.043, 0.2735], [0, 0.2735]]), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0.008, y, 0)));
    return { object: o, solid, holds: [{ at: [-0.020, -0.034, 0.150], fingers: [0.16, 0.32, 0.93], palm: [0.7, 1, 0], along: 0.80 }, { at: [-0.084, -0.010, 0.014], fingers: [0.05, 0.574, 0.819], palm: [1, 0, -0.10], along: 0.80, idle: { index: 0.05 } }],
      carry: { at: [-0.030, 0.185, 0.236], turn: [0, 0, 0], out: 0.21 }, read: { at: [-0.01, -0.12, 0.30], turn: [0.40, 0, 0], out: 0.20 }, show: { at: [0, -0.16, 0.32], turn: [0.3, 0, 0], out: 0.30 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.4 }, twin: 'y' };
  },
  trophy: () => {
    const o = new THREE.Group(), silver = plain('silver', 0xd9dce2, 0.16, 1), wood = plain('wood', 0x2a1710, 0.4), plate = mesh(new THREE.CylinderGeometry(0.0578, 0.0582, 0.022, 12, 1, true, -0.5, 1), silver, 0, 0.028, 0);
    for (const s of [-1, 1]) { const a = mesh(new THREE.TorusGeometry(0.040, 0.0052, 8, 20, Math.PI * 1.15), silver, s * 0.076, 0.246, 0); a.rotation.z = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.47; o.add(a); }
    o.add(mesh(turned(CUP, 40), silver), mesh(turned(FOOT, 40), wood), plate);
    return { object: o, ...onFoot(1), carry: { at: [0, -0.33, 0.31], turn: [0, 0, 0], out: 0.45 }, show: { at: [0, -0.22, 0.39], turn: [0, 0, 0], out: 0.45 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.4 }, twin: 'y' };
  },
};
export const makeProp = (p: Prop, papers: Papers = {}): PropModel => MAKE[p](papers);

/** What somebody finds who takes it from the other side: the same thing, turned round. */
export function turnedRound(m: PropModel): { solid: Solid; holds: PropModel['holds'] } {
  const r = new THREE.Matrix4(); if (m.twin === 'y') r.makeRotationY(Math.PI); else r.makeRotationZ(Math.PI);
  // Paper has one side for the fingers and one for the thumb, and standing up they change places.
  const swap = m.twin === 'y', of = (h: Hold | null): Hold | null => h && { ...h, thumbIn: h.thumbIn && moved(swap ? m.solid : h.thumbIn, r) }, first = m.holds[1].thumbIn;
  return { solid: moved(swap && first ? first : m.solid, r), holds: [of(m.holds[0]), of(m.holds[1])!] };
}
