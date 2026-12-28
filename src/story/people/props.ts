import * as THREE from 'three';
import type { Prop } from '../types';
import type { Hold } from './grasp';
import { drawLetter, type Writer } from './letter';
import { seeded } from './motion';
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

export function letterMaterial(by: Writer = 'you'): THREE.MeshStandardMaterial { return painted('letter-' + by, 1024, 1448, (c) => drawLetter(c, seeded(by === 'you' ? 'nineteen' : 'twenty'), by), 0.92); }

/** Paper with something on both sides, each the right way round for whoever looks at it. `over`: the back is upside down, to be read by somebody it is held out to. */
function printed(g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, over = false): THREE.Object3D {
  const back = g.clone(), uv = back.getAttribute('uv'), o = new THREE.Group(), side = (name: string, of: THREE.Side): THREE.Material => { const k = m.name + name; let q = kept.get(k); if (!q) { q = m.clone(); q.side = of; kept.set(k, q); } return q; };
  for (let i = 0; i < uv.count; i++) uv.setXY(i, over ? uv.getX(i) : 1 - uv.getX(i), over ? 1 - uv.getY(i) : uv.getY(i));
  o.add(mesh(g, side(' front', THREE.FrontSide)), mesh(back, side(' back', THREE.BackSide))); return o;
}

const LETTER = { w: 0.148, h: 0.21, bend: 0.05, fold: 0.035 };
/** Both hands at the edges, a thumb on the side of whoever reads it and the fingers behind. */
const letterBy = (by: Writer): PropModel => {
  const { w, h, bend, fold } = LETTER, face = (x: number, y: number): number => bend * ((x / w) ** 2 * 4 - 0.5) * w - fold * Math.abs(y) - fold * 0.5 * Math.abs(x);
  const hold: Hold = { at: [-0.045, -0.040, 0], fingers: [0.58, 0.72, 0.34], palm: [0, 0, -1], pads: [0.22, 0.36, 0.14], thumbIn: paper(w, h, face, -1), thumbAt: [-0.055, -0.040, -0.004] };
  return { object: printed(sheet(w, h, bend, fold), letterMaterial(by)), solid: paper(w, h, face, 1), holds: [hold, hold], carry: { at: [0, -0.21, 0.34], turn: [0.42, 0, 0], out: 0.30 }, show: { at: [0, -0.12, 0.36], turn: [0.15, 0, 0], out: 0.35 }, offer: { at: [0, 0.19, 0], turn: [0.05, 0, 0], out: 0.25 }, twin: 'y' };
};

const CUP: [number, number][] = [[0, 0.07], [0.040, 0.07], [0.036, 0.078], [0.014, 0.092], [0.010, 0.118], [0.017, 0.130], [0.012, 0.140], [0.030, 0.158], [0.062, 0.195], [0.076, 0.250], [0.080, 0.300], [0.084, 0.304], [0.080, 0.306], [0.074, 0.298], [0.068, 0.24], [0.03, 0.18], [0, 0.17]], FOOT: [number, number][] = [[0, 0], [0.056, 0], [0.058, 0.004], [0.056, 0.05], [0.046, 0.068], [0, 0.07]];
/** Between two hands by its foot, where the stem begins. Slantwise, so that a wrist can still do it with the arms up. */
const onFoot = (size: number): { solid: Solid; holds: readonly [Hold, Hold] } => {
  const hold: Hold = { at: [-0.0565 * size, 0.036 * size + (size - 1) * 0.004, 0], fingers: [0, 0.60, 0.80], palm: [1, 0, 0], along: 0.80, across: 0.02 };
  return { solid: both(wheel(FOOT, size), wheel(CUP, size), loop([0.076 * size, 0.246 * size, 0], 0.040 * size, 0.0052 * size), loop([-0.076 * size, 0.246 * size, 0], 0.040 * size, 0.0052 * size)), holds: [hold, hold] };
};
const BOTTLE: [number, number][] = [[0, -0.17], [0.050, -0.17], [0.058, -0.160], [0.060, -0.13], [0.060, 0.02], [0.054, 0.065], [0.036, 0.115], [0.021, 0.16], [0.018, 0.17]], FOIL: [number, number][] = [[0.0225, 0.135], [0.0195, 0.17], [0.0180, 0.225], [0.0205, 0.232], [0.0205, 0.244], [0, 0.246]];
const WALL: [number, number][] = [[0, 0], [0.036, 0], [0.0395, 0.004], [0.0405, 0.05], [0.041, 0.094], [0.0395, 0.0955], [0.0375, 0.094], [0.0365, 0.02], [0.033, 0.008], [0, 0.008]];

const MAKE: Record<Prop, () => PropModel> = {
  letter: () => letterBy('you'),
  post: () => letterBy('next'),
  card: () => {
    const m = painted('card', 512, 320, (c, g) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#ec5406'; g.fillRect(0, 0, 14, 320); g.fillStyle = '#22252b'; g.font = '600 40px sans-serif'; g.fillText('DOMINIC', 56, 128); g.font = '22px sans-serif'; g.fillStyle = '#5a5f69'; g.fillText('ALBION RACING', 56, 164); g.fillRect(56, 214, 210, 3); g.fillRect(56, 240, 160, 3); void c; }, 0.6);
    const flat = (): number => 0, w = 0.085, h = 0.053;
    // By one corner, between the thumb and the first two fingers. Whoever it is held out to can read it.
    return { object: printed(new THREE.PlaneGeometry(w, h), m, true), solid: paper(w, h, flat, 1), holds: [null, { at: [-0.010, -0.004, 0], fingers: [0.62, 0.62, 0.45], palm: [0, 0, -1], pads: [0.46, 0.42, 0.22], idle: { ring: 0.55, little: 0.6 }, thumbIn: paper(w, h, flat, -1), thumbAt: [-0.018, -0.008, -0.004] }],
      carry: { at: [-0.09, -0.25, 0.30], turn: [0.75, 0.15, 0], out: 0.30 }, show: { at: [-0.08, -0.16, 0.42], turn: [0.30, 0.1, 0], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.20, 0, 0], out: 0.25 }, twin: 'z' };
  },
  pen: () => {
    const o = new THREE.Group(), b = mesh(turned([[0, -0.068], [0.0008, -0.066], [0.0036, -0.054], [0.0042, -0.02], [0.0042, 0.05], [0.0036, 0.066], [0, 0.068]], 14), plain('pen', 0x16263c, 0.3)), c = mesh(new THREE.BoxGeometry(0.0016, 0.034, 0.002), plain('steel', 0xc9ccd2, 0.25, 1), 0.0048, 0.045, 0);
    o.add(b, c);
    return { object: o, solid: bar([0, -0.062, 0], [0, 0.064, 0], 0.0042), holds: [null, { at: [0.018, -0.029, 0.004], fingers: [0.944, 0.330, -0.006], palm: [0.804, 0.015, -0.594], pads: [0.542, 0.713, 0.382], idle: { ring: 0.55, little: 0.6 } }],
      carry: { at: [-0.13, -0.27, 0.24], turn: [-0.5, 0, 0.35], out: 0.35 }, show: { at: [-0.08, -0.20, 0.40], turn: [-0.3, 0, 0.35], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.2, 0, 0], out: 0.25 }, twin: 'z' };
  },
  phone: () => {
    const o = new THREE.Group(), body = mesh(slab(0.071, 0.146, 0.0082, 0.011, 0.0014), plain('phone', 0x16181c, 0.35, 0.4)), face = mesh(new THREE.PlaneGeometry(0.066, 0.140), painted('screen', 256, 540, (c, g) => { const s = g.createLinearGradient(0, 0, 0, 540); s.addColorStop(0, '#0d1c2c'); s.addColorStop(1, '#1d3a55'); g.fillStyle = s; g.fillRect(0, 0, 256, 540); g.fillStyle = '#e8eef5'; g.font = '300 58px sans-serif'; g.textAlign = 'center'; g.fillText('07:42', 128, 130); g.fillStyle = 'rgba(255,255,255,.16)'; for (const y of [300, 372]) g.fillRect(18, y, 220, 58); void c; }, 0.12), 0, 0, -0.0046);
    // Its back lies in the hand, and its face looks at whoever has it.
    face.rotation.y = Math.PI; o.add(body, face);
    return { object: o, solid: block(0.071, 0.146, 0.0082, 0.002), holds: [null, { at: [-0.004, -0.030, 0.0041], fingers: [0.90, 0.44, 0], palm: [0, 0, -1], along: 1.0, thumbAt: [-0.028, 0.020, -0.006] }],
      carry: { at: [-0.08, -0.24, 0.32], turn: [0.55, 0, 0], out: 0.30 }, show: { at: [-0.08, -0.10, 0.40], turn: [0.1, 0, 0], out: 0.35 }, offer: { at: [0, 0, 0], turn: [1.2, 0, 0], out: 0.25 }, twin: 'z' };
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
    const hold: Hold = { at: [-0.080, -0.028, -0.015], fingers: [0.72, 0, 0.69], palm: [0, 1, 0], along: 1.05, thumbAt: [-0.122, 0.020, 0.010] };
    return { object: h, solid: both(block(0.235, 0.056, 0.170, 0.004), block(0.241, 0.016, 0.176, 0.003, [0, 0.026, 0])), holds: [hold, hold], carry: { at: [0, -0.33, 0.35], turn: [0, 0, 0], out: 0.50 }, show: { at: [0, -0.22, 0.42], turn: [-0.15, 0, 0], out: 0.50 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.45 }, twin: 'y' };
  },
  box: () => {
    const o = new THREE.Group(), card = painted('cardboard', 256, 256, (c, g) => { g.fillStyle = '#a57c52'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 3) { g.fillStyle = `rgba(80,50,25,${0.03 + Math.random() * 0.06})`; g.fillRect(0, i, 256, 1); } g.fillStyle = 'rgba(214,190,150,.8)'; g.fillRect(112, 0, 32, 256); void c; }), flap = painted('cardside', 256, 256, (c, g) => { g.fillStyle = '#9c744c'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(40,25,12,.75)'; g.font = '600 34px sans-serif'; g.fillText('WALT', 30, 80); g.fillRect(30, 96, 90, 3); void c; });
    o.add(mesh(new THREE.BoxGeometry(0.32, 0.20, 0.24), [flap, flap, card, flap, flap, flap]));
    // Under the two near corners. The other two are left for somebody else's hands.
    const hold: Hold = { at: [-0.118, -0.10, -0.078], fingers: [0.86, 0, 0.50], palm: [0, 1, 0], along: 1.05, thumbAt: [-0.163, -0.060, -0.060] };
    return { object: o, solid: block(0.32, 0.20, 0.24), holds: [hold, hold], carry: { at: [0, -0.27, 0.36], turn: [0, 0, 0], out: 0.55 }, show: { at: [0, -0.20, 0.38], turn: [0, 0, 0], out: 0.55 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.5 }, twin: 'y' };
  },
  /** The winner's: the same shape, half as big again, with a band of gold. */
  cup: () => {
    const { object } = MAKE.trophy(), o = new THREE.Group(), gold = plain('gold', 0xd8a94a, 0.2, 1); object.scale.setScalar(1.62);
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
  trophy: () => {
    const o = new THREE.Group(), silver = plain('silver', 0xd9dce2, 0.16, 1), wood = plain('wood', 0x2a1710, 0.4), plate = mesh(new THREE.CylinderGeometry(0.0578, 0.0582, 0.022, 12, 1, true, -0.5, 1), silver, 0, 0.028, 0);
    for (const s of [-1, 1]) { const a = mesh(new THREE.TorusGeometry(0.040, 0.0052, 8, 20, Math.PI * 1.15), silver, s * 0.076, 0.246, 0); a.rotation.z = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.47; o.add(a); }
    o.add(mesh(turned(CUP, 40), silver), mesh(turned(FOOT, 40), wood), plate);
    return { object: o, ...onFoot(1), carry: { at: [0, -0.33, 0.31], turn: [0, 0, 0], out: 0.45 }, show: { at: [0, -0.22, 0.39], turn: [0, 0, 0], out: 0.45 }, offer: { at: [0, 0, 0], turn: [0, 0, 0], out: 0.4 }, twin: 'y' };
  },
};
export const makeProp = (p: Prop): PropModel => MAKE[p]();

/** What somebody finds who takes it from the other side: the same thing, turned round. */
export function turnedRound(m: PropModel): { solid: Solid; holds: PropModel['holds'] } {
  const r = new THREE.Matrix4(); if (m.twin === 'y') r.makeRotationY(Math.PI); else r.makeRotationZ(Math.PI);
  // Paper has one side for the fingers and one for the thumb, and standing up they change places.
  const swap = m.twin === 'y', of = (h: Hold | null): Hold | null => h && { ...h, thumbIn: h.thumbIn && moved(swap ? m.solid : h.thumbIn, r) }, first = m.holds[1].thumbIn;
  return { solid: moved(swap && first ? first : m.solid, r), holds: [of(m.holds[0]), of(m.holds[1])!] };
}
