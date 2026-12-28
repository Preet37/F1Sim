import * as THREE from 'three';
import type { Prop } from '../types';
import { drawLetter, type Writer } from './letter';
import { seeded } from './motion';

/**
 * Things people hand to each other. In the hand, x runs along the fingers, y
 * out of the palm and z to the thumb. What takes two hands sits between them:
 * x across, y up, z away from the body.
 */
export interface PropModel { object: THREE.Object3D; both: boolean; up?: number; ahead?: number }

const inNode = typeof document === 'undefined';
const kept = new Map<string, THREE.Material>();
const plain = (name: string, colour: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial => { let m = kept.get(name); if (!m) kept.set(name, m = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness })); return m as THREE.MeshStandardMaterial; };

function painted(name: string, w: number, h: number, draw: (c: HTMLCanvasElement, g: CanvasRenderingContext2D) => void, roughness = 0.9): THREE.MeshStandardMaterial {
  let m = kept.get(name) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ roughness, side: THREE.DoubleSide });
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
const letterBy = (by: Writer): PropModel => {
  const o = new THREE.Group(), s = mesh(sheet(0.148, 0.21, 0.05, 0.035), letterMaterial(by)); o.add(s);
  return { object: o, both: true, up: 0.075, ahead: 0.045 };
};

const MAKE: Record<Prop, () => PropModel> = {
  letter: () => letterBy('you'),
  post: () => letterBy('next'),
  card: () => {
    const m = painted('card', 512, 320, (c, g) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#ec5406'; g.fillRect(0, 0, 14, 320); g.fillStyle = '#22252b'; g.font = '600 40px sans-serif'; g.fillText('DOMINIC', 56, 128); g.font = '22px sans-serif'; g.fillStyle = '#5a5f69'; g.fillText('ALBION RACING', 56, 164); g.fillRect(56, 214, 210, 3); g.fillRect(56, 240, 160, 3); void c; }, 0.6);
    const g = new THREE.PlaneGeometry(0.085, 0.053), o = new THREE.Group(), s = mesh(g, m, 0.128, 0.018, 0.004); s.rotation.set(-Math.PI / 2, 0, 0); s.rotation.order = 'YXZ'; s.rotation.set(-Math.PI / 2, 0, Math.PI / 2); o.add(s); return { object: o, both: false };
  },
  pen: () => {
    const o = new THREE.Group(), b = mesh(turned([[0, -0.068], [0.0008, -0.066], [0.0036, -0.054], [0.0042, -0.02], [0.0042, 0.05], [0.0036, 0.066], [0, 0.068]], 14), plain('pen', 0x16263c, 0.3)), c = mesh(new THREE.BoxGeometry(0.0016, 0.034, 0.002), plain('steel', 0xc9ccd2, 0.25, 1), 0.0048, 0.045, 0);
    o.add(b, c); const h = new THREE.Group(); h.add(o); o.position.set(0.105, 0.028, 0.030); o.rotation.set(0.5, 0, -0.9); return { object: h, both: false };
  },
  phone: () => {
    const o = new THREE.Group(), body = mesh(slab(0.071, 0.146, 0.0082, 0.011, 0.0014), plain('phone', 0x16181c, 0.35, 0.4)), face = mesh(new THREE.PlaneGeometry(0.066, 0.140), painted('screen', 256, 540, (c, g) => { const s = g.createLinearGradient(0, 0, 0, 540); s.addColorStop(0, '#0d1c2c'); s.addColorStop(1, '#1d3a55'); g.fillStyle = s; g.fillRect(0, 0, 256, 540); g.fillStyle = '#e8eef5'; g.font = '300 58px sans-serif'; g.textAlign = 'center'; g.fillText('07:42', 128, 130); g.fillStyle = 'rgba(255,255,255,.16)'; for (const y of [300, 372]) g.fillRect(18, y, 220, 58); void c; }, 0.12), 0, 0, 0.0046);
    o.add(body, face); o.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); const h = new THREE.Group(); h.add(o); o.position.set(0.098, 0.026, 0.0); return { object: h, both: false };
  },
  mug: () => {
    const o = new THREE.Group(), glaze = plain('mug', 0x12395a, 0.22), cup = mesh(turned([[0, 0], [0.036, 0], [0.0395, 0.004], [0.0405, 0.05], [0.041, 0.094], [0.0395, 0.0955], [0.0375, 0.094], [0.0365, 0.02], [0.033, 0.008], [0, 0.008]], 32), glaze), tea = mesh(new THREE.CircleGeometry(0.0372, 28), plain('tea', 0x4a2712, 0.12), 0, 0.078, 0), ear = mesh(new THREE.TorusGeometry(0.026, 0.0052, 8, 18, Math.PI * 1.1), glaze, 0.040, 0.050, 0);
    tea.rotation.x = -Math.PI / 2; ear.rotation.z = -Math.PI * 0.55; ear.scale.set(0.85, 1.15, 1); const band = mesh(new THREE.CylinderGeometry(0.0412, 0.0410, 0.010, 32, 1, true), plain('ice', 0x8fd6ff, 0.3), 0, 0.074, 0); o.add(cup, tea, ear, band);
    // The handle is in the fingers, the cup beyond them.
    const h = new THREE.Group(); h.add(o); o.rotation.set(Math.PI / 2, Math.PI, 0); o.position.set(0.090, 0.082, -0.050); o.rotation.set(Math.PI / 2, 0, 0); o.rotateY(Math.PI * 0.5); return { object: h, both: false };
  },
  tin: () => {
    const o = new THREE.Group(), lid = painted('tin', 512, 360, (c, g) => { g.fillStyle = '#7d1f24'; g.fillRect(0, 0, 512, 360); g.strokeStyle = '#d8b46a'; g.lineWidth = 6; g.strokeRect(22, 22, 468, 316); g.lineWidth = 2; g.strokeRect(34, 34, 444, 292); g.fillStyle = '#e6cd95'; g.textAlign = 'center'; g.font = 'italic 600 58px serif'; g.fillText('Assorted', 256, 170); g.font = '600 40px serif'; g.fillText('BISCUITS', 256, 226); for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(40,20,12,${Math.random() * 0.25})`; g.fillRect(Math.random() * 512, Math.random() * 360, 1 + Math.random() * 9, 1 + Math.random() * 2); } void c; }, 0.42);
    const box = mesh(slab(0.235, 0.170, 0.056, 0.018, 0.002), plain('tinside', 0x6d1b20, 0.4, 0.35), 0, 0, 0), top = mesh(slab(0.241, 0.176, 0.016, 0.020, 0.003), plain('tinside', 0x6d1b20, 0.4, 0.35), 0, 0, 0.026), face = mesh(new THREE.PlaneGeometry(0.222, 0.158), lid, 0, 0, 0.0345);
    o.add(box, top, face); o.rotation.x = -Math.PI / 2; const h = new THREE.Group(); h.add(o); return { object: h, both: true, up: 0.042, ahead: 0.055 };
  },
  box: () => {
    const o = new THREE.Group(), card = painted('cardboard', 256, 256, (c, g) => { g.fillStyle = '#a57c52'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 3) { g.fillStyle = `rgba(80,50,25,${0.03 + Math.random() * 0.06})`; g.fillRect(0, i, 256, 1); } g.fillStyle = 'rgba(214,190,150,.8)'; g.fillRect(112, 0, 32, 256); void c; }), flap = painted('cardside', 256, 256, (c, g) => { g.fillStyle = '#9c744c'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(40,25,12,.75)'; g.font = '600 34px sans-serif'; g.fillText('WALT', 30, 80); g.fillRect(30, 96, 90, 3); void c; });
    o.add(mesh(new THREE.BoxGeometry(0.32, 0.20, 0.24), [flap, flap, card, flap, flap, flap])); return { object: o, both: true, up: 0.02, ahead: 0.095 };
  },
  /** The winner's: the same shape, half as big again, with a band of gold. */
  cup: () => {
    const { object } = MAKE.trophy(), o = new THREE.Group(), gold = plain('gold', 0xd8a94a, 0.2, 1); object.scale.setScalar(1.62);
    o.add(object, mesh(turned([[0.1295, 0.452], [0.1345, 0.456], [0.1350, 0.476], [0.1310, 0.480]], 40), gold), mesh(turned([[0.0945, 0.076], [0.0965, 0.080], [0.0935, 0.088]], 40), gold)); return { object: o, both: true, up: -0.27, ahead: 0.02 };
  },
  /** Three litres, held in both hands with the neck pointing away. */
  bottle: () => {
    const o = new THREE.Group(), glass = plain('bottle', 0x0c2415, 0.12), foil = plain('foil', 0xd2a748, 0.34, 0.9), label = painted('label', 256, 128, (c, g) => { g.fillStyle = '#efe7d2'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1c1c20'; g.textAlign = 'center'; g.font = '600 38px serif'; g.fillText('BELVAIR', 128, 62); g.font = 'italic 20px serif'; g.fillText('Grande Réserve', 128, 94); void c; }, 0.6);
    const b = new THREE.Group(); b.add(mesh(turned([[0, -0.17], [0.050, -0.17], [0.058, -0.160], [0.060, -0.13], [0.060, 0.02], [0.054, 0.065], [0.036, 0.115], [0.021, 0.16], [0.018, 0.17]], 32), glass), mesh(turned([[0.0225, 0.135], [0.0195, 0.17], [0.0180, 0.225], [0.0205, 0.232], [0.0205, 0.244], [0, 0.246]], 24), foil));
    const tag = mesh(new THREE.CylinderGeometry(0.0606, 0.0606, 0.09, 24, 1, true, -1.25, 2.5), label, 0, -0.06, 0); b.add(tag); b.rotation.x = 0.92; o.add(b); return { object: o, both: true, up: 0.01, ahead: 0.05 };
  },
  trophy: () => {
    const o = new THREE.Group(), silver = plain('silver', 0xd9dce2, 0.16, 1), wood = plain('wood', 0x2a1710, 0.4), cup = mesh(turned([[0, 0.07], [0.040, 0.07], [0.036, 0.078], [0.014, 0.092], [0.010, 0.118], [0.017, 0.130], [0.012, 0.140], [0.030, 0.158], [0.062, 0.195], [0.076, 0.250], [0.080, 0.300], [0.084, 0.304], [0.080, 0.306], [0.074, 0.298], [0.068, 0.24], [0.03, 0.18], [0, 0.17]], 40), silver), base = mesh(turned([[0, 0], [0.056, 0], [0.058, 0.004], [0.056, 0.05], [0.046, 0.068], [0, 0.07]], 40), wood), plate = mesh(new THREE.CylinderGeometry(0.0578, 0.0582, 0.022, 12, 1, true, -0.5, 1), silver, 0, 0.028, 0);
    for (const s of [-1, 1]) { const a = mesh(new THREE.TorusGeometry(0.040, 0.0052, 8, 20, Math.PI * 1.15), silver, s * 0.076, 0.246, 0); a.rotation.z = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.47; o.add(a); }
    o.add(cup, base, plate); return { object: o, both: true, up: -0.11, ahead: 0.03 };
  },
};
export const makeProp = (p: Prop): PropModel => MAKE[p]();
