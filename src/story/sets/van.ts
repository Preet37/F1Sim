import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Mark, Seat } from '../contracts';
import { loadCompany } from '../people/company';
import { seeded } from '../people/motion';
import type { Framing } from '../scene/Shots';
import type { Light, VanAngle, VanCue, VanSeat } from '../types';
import type { Place } from './index';

/**
 * Jet's van, and the road it is on.
 *
 * The other places are files with the light worked out beforehand. This one moves,
 * so it is made here: the van stands still at the origin with its nose to +z, and the
 * country goes past it. Whatever is outside carries its own daylight in its colours,
 * and the van is lit by the sky and by the two lamps of the stage.
 */

/** The floor of the van over the road. */
const FLOOR = 0.52;
const SEAT: Seat = { high: 0.40, back: 0.02, feet: { ahead: 0.40, up: 0.0 } };
const BENCH: Seat = { high: 0.40, back: 0.02, feet: { ahead: 0.36, up: 0.0 } };
/** The one who drives, on the left; the one next to them; and the bench behind. */
export const VAN: Record<VanSeat, Mark> = {
  wheel: { x: 0.44, z: 0.0, facing: -0.10, up: FLOOR, sit: SEAT },
  front: { x: -0.44, z: 0.0, facing: 0.22, up: FLOOR, sit: SEAT },
  back: { x: 0.34, z: -1.32, facing: -0.16, up: FLOOR, sit: BENCH },
  beside: { x: -0.36, z: -1.32, facing: 0.42, up: FLOOR, sit: BENCH },
  /** On the pavement, at the open door. */
  kerb: { x: -2.05, z: -0.62, facing: 1.25 },
  door: { x: -1.42, z: 0.28, facing: -2.35 },
  /** Behind the open door, so that whoever is inside can be seen past them. */
  step: { x: -1.72, z: -2.25, facing: 0.62 },
};

const RIGHT = -1, WIDE = 0.95;
/** Metres after which the country begins again. */
const LOOP = 220;

const paint = (g: THREE.BufferGeometry, colour: number, shade = 0): THREE.BufferGeometry => {
  const c = new THREE.Color(colour), n = g.getAttribute('normal'), out = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    // The sun is up on the left and a little ahead; the rest is sky.
    const sun = Math.max(0, n.getX(i) * 0.50 + n.getY(i) * 0.74 + n.getZ(i) * 0.45), sky = 0.5 + 0.5 * n.getY(i), k = shade ? 1 : 0.30 + 0.28 * sky + 0.72 * sun;
    out[i * 3] = c.r * k * (shade ? 1 : 1.04); out[i * 3 + 1] = c.g * k; out[i * 3 + 2] = c.b * (shade ? 1 : k * 0.94 + 0.03);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);
const soft = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, tip = 0): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 3, r).rotateX(tip).translate(x, y, z);

// ---------------------------------------------------------------------------
// The country
// ---------------------------------------------------------------------------

function blob(r: number, x: number, y: number, z: number, high: number, rand: () => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 16, 11), p = g.getAttribute('position'), a = rand() * 9, b = rand() * 9;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i) / r, Y = p.getY(i) / r, Z = p.getZ(i) / r, k = 1 + 0.15 * Math.sin(X * 5 + a) * Math.sin(Z * 4.3 + b) + 0.08 * Math.sin(Y * 8 + a) + 0.06 * Math.sin(X * 11 + b) * Math.sin(Y * 10 + a) * Math.sin(Z * 12);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * high, p.getZ(i) * k);
  }
  g.computeVertexNormals(); return g.translate(x, y, z);
}

function house(x: number, z: number, w: number, d: number, h: number, wall: number, roof: number): THREE.BufferGeometry[] {
  const top = new THREE.CylinderGeometry(0.01, d * 0.74, d * 0.55, 4, 1).rotateY(Math.PI / 4).scale(w / d, 1, 1).translate(x, h + d * 0.27, z), out = [paint(box(w, h, d, x, h / 2, z), wall), paint(top, roof), paint(box(0.7, 1.5, 0.7, x + w * 0.25, h + d * 0.35, z), wall)];
  for (const s of [-1, 1]) for (const i of [-1, 0, 1]) out.push(paint(box(0.06, 1.1, 0.8, x + s * (w / 2), h * 0.55, z + i * d * 0.3), 0x27323b), paint(box(0.8, 1.1, 0.06, x + i * w * 0.3, h * 0.55, z + s * (d / 2)), 0x27323b));
  return out;
}

/** One length of road and what stands beside it, from z = 0 to LOOP. The van keeps to the right, so the middle of the road is at x = 1.75. */
function country(): THREE.BufferGeometry {
  const r = seeded('two roads'), all: THREE.BufferGeometry[] = [], mid = 1.75, L = LOOP;
  const flat = (w: number, x: number, y: number, c: number): void => { for (let z = 0; z < L; z += 10) all.push(paint(box(w, 0.02, 10, x, y, z + 5), c)); };
  flat(7.2, mid, -0.012, 0x55585c); flat(0.12, mid - 3.3, 0.0, 0xd8d8d2); flat(0.12, mid + 3.3, 0.0, 0xd8d8d2);
  for (let z = 0; z < L; z += 8) all.push(paint(box(0.13, 0.02, 3.2, mid, 0.0, z + 2), 0xe2e2dc));
  // Fields, in strips of two or three greens, and one of stubble.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = i * L / 6; all.push(paint(box(120, 0.02, L / 6, mid + s * 64.2, -0.03, z + L / 12), [0x6f9147, 0x7f9c4c, 0xc2a960, 0x64883f, 0x88a354, 0x5e8240][(i + (s > 0 ? 2 : 0)) % 6])); all.push(paint(box(1.4, 0.03, L / 6, mid + s * 4.5, -0.015, z + L / 12), 0x7d9a4e)); }
  // Hedges, close enough to go by quickly.
  for (const s of [-1, 1]) for (let z = 0; z < L; z += 2.1) { if (Math.sin(z * 0.11 + s) > 0.72) continue; all.push(paint(blob(0.9 + r() * 0.35, mid + s * (6.6 + r() * 0.5), 0.45, z, 0.85, r), [0x4d6b30, 0x587636, 0x456029][Math.floor(r() * 3)])); }
  for (let i = 0; i < 46; i++) {
    const s = i % 2 ? 1 : -1, x = mid + s * (9 + r() * r() * 55), z = r() * L, h = 4 + r() * 5, c = [0x4b6a2e, 0x5a7a36, 0x3f5c2a, 0x71843c][Math.floor(r() * 4)];
    all.push(paint(new THREE.CylinderGeometry(0.13, 0.22, h * 0.6, 7).translate(x, h * 0.3, z), 0x5d4b3a));
    all.push(paint(blob(h * 0.30, x, h * 0.72, z, 1.1, r), c), paint(blob(h * 0.21, x + h * 0.17, h * 0.6, z + h * 0.10, 1, r), c), paint(blob(h * 0.19, x - h * 0.16, h * 0.64, z - h * 0.12, 1, r), c));
  }
  // Poles with a wire, on her side.
  for (let z = 0; z < L; z += L / 5) all.push(paint(new THREE.CylinderGeometry(0.09, 0.12, 7, 7).translate(mid + 5.4, 3.5, z), 0x6b5a48), paint(box(1.5, 0.1, 0.1, mid + 5.4, 6.6, z), 0x6b5a48));
  // Sheep. Church. Bigger church.
  for (let i = 0; i < 13; i++) { const x = mid + 11 + r() * 11, z = 26 + r() * 18, a = r() * 6; all.push(paint(blob(0.44, x, 0.72, z, 0.8, r), 0xe6e0d2), paint(box(0.2, 0.24, 0.34, x + Math.sin(a) * 0.5, 0.92, z + Math.cos(a) * 0.5, a), 0x35302c), paint(box(0.3, 0.5, 0.4, x, 0.25, z), 0x3d3833)); }
  for (const [x, z, k] of [[mid + 27, 78, 1], [mid + 40, 122, 1.7]]) all.push(...house(x, z, 14 * k, 8 * k, 6 * k, 0xc9bfa8, 0x6d4a3c), paint(box(4.4 * k, 15 * k, 4.4 * k, x - 8 * k, 7.5 * k, z), 0xcfc5ae), paint(new THREE.ConeGeometry(3.3 * k, 9 * k, 4).rotateY(Math.PI / 4).translate(x - 8 * k, 19.5 * k, z), 0x4d5a5e));
  all.push(...house(mid - 17, 60, 9, 7, 4.6, 0xd9cfbb, 0x8c4a34), ...house(mid - 21, 74, 8, 7, 4.2, 0xb86f50, 0x4c4a4a), ...house(mid - 25, 150, 11, 8, 5, 0xe0d8c6, 0x9a5238), ...house(mid + 19, 186, 9, 7, 4.4, 0xd2b48c, 0x7b4030));
  // Hills, far enough off that they hardly move.
  const merged = mergeGeometries(all)!; for (const g of all) g.dispose(); return merged;
}

/** The heron, by its ditch. They stand like that all day. */
function heron(): THREE.BufferGeometry {
  const r = seeded('heron'), g = 0x8f9aa3;
  const bird = [paint(new THREE.SphereGeometry(0.2, 12, 9).scale(0.62, 0.72, 1.35).rotateX(0.55).translate(0, 0.86, 0), g), paint(new THREE.CylinderGeometry(0.03, 0.055, 0.5, 8).rotateX(0.12).translate(0, 1.23, 0.21), 0xd9dcdc), paint(new THREE.SphereGeometry(0.062, 10, 8).scale(0.8, 0.85, 1.4).translate(0, 1.50, 0.27), 0xe8e9e6), paint(box(0.05, 0.02, 0.16, 0, 1.535, 0.19), 0x20262c),
    paint(new THREE.ConeGeometry(0.018, 0.2, 6).rotateX(Math.PI / 2).translate(0, 1.49, 0.44), 0xc98f3a), paint(new THREE.CylinderGeometry(0.011, 0.011, 0.66, 5).translate(0.045, 0.36, 0.02), 0x6d5a3c), paint(new THREE.CylinderGeometry(0.011, 0.011, 0.66, 5).translate(-0.045, 0.36, 0.0), 0x6d5a3c), paint(box(0.2, 0.05, 0.34, 0, 0.80, -0.30), 0x4e5962)];
  const water = paint(box(1.5, 0.02, 7, 0.1, 0.02, 0), 0x8fb0c4, 1), reeds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 90; i++) { const a = r() * 6.3, d = 0.8 + r() * 1.5; reeds.push(paint(new THREE.CylinderGeometry(0.004, 0.016, 0.5 + r() * 0.8, 4).rotateZ((r() - 0.5) * 0.4).translate(-0.4 - Math.abs(Math.cos(a)) * d, 0.35, Math.sin(a) * d * 1.8), [0x7d9446, 0x93a04e, 0x68803a][i % 3])); }
  return mergeGeometries([...bird, water, ...reeds])!;
}

/** A bus stop, a pavement and the wall behind it. */
function busStop(): THREE.BufferGeometry {
  const x = -3.9, g = [paint(box(4.2, 0.12, 34, -3.65, 0.05, 0), 0xa9a69e), paint(box(0.2, 0.13, 34, -1.55, 0.055, 0), 0xc4c1b8), paint(box(0.3, 2.3, 34, -6.0, 1.15, 0), 0xb9a184), paint(box(0.42, 0.12, 34, -6.0, 2.34, 0), 0x8b7a66)];
  for (const z of [1.2, 4.2]) for (const dx of [0, -1.3]) g.push(paint(box(0.07, 2.4, 0.07, x + dx, 1.3, z), 0x3c4650));
  g.push(paint(box(1.7, 0.08, 3.4, x - 0.6, 2.52, 2.7), 0x3c4650), paint(box(0.4, 0.06, 2.4, x - 1.0, 0.58, 2.7), 0x9b6b3e), paint(box(0.05, 0.45, 0.05, x - 1.0, 0.34, 1.8), 0x3c4650), paint(box(0.05, 0.45, 0.05, x - 1.0, 0.34, 3.6), 0x3c4650), paint(box(0.05, 1.5, 1.1, x - 1.28, 1.55, 3.0), 0xe8c95a), paint(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8).translate(-2.15, 1.5, 5.4), 0x5a636b), paint(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 20).rotateX(Math.PI / 2).translate(-2.15, 2.8, 5.4), 0xd9b32c));
  for (let z = -16; z < 17; z += 4.7) g.push(paint(blob(1.2, -7.9, 3.1, z, 0.9, seeded('w' + z)), 0x587636));
  return mergeGeometries(g)!;
}

/** Where the other road goes: a wall of windows, a roof to stop under, and the first of two pairs of doors, with the second behind it. */
function hospital(): THREE.Group {
  const o = new THREE.Group(), g = [paint(box(90, 0.02, 60, 0, -0.01, 8), 0x77797a), paint(box(46, 9, 8, 4, 4.5, 14), 0xdcd9cf), paint(box(46.4, 0.5, 8.4, 4, 9.1, 14), 0x8f9698), paint(box(9, 0.28, 6.4, -1.6, 3.5, 7.2), 0x2f6f8f), paint(box(0.24, 3.4, 0.24, -5.7, 1.7, 4.5), 0xc9ccca), paint(box(0.24, 3.4, 0.24, 2.5, 1.7, 4.5), 0xc9ccca), paint(box(5.2, 3.1, 0.12, -1.6, 1.55, 9.97), 0x39464d), paint(box(60, 0.14, 0.3, 0, 0.05, 9.2), 0xc4c1b8)];
  for (const y of [5.4, 7.6]) for (let x = -17; x < 26; x += 2.7) g.push(paint(box(1.7, 1.3, 0.08, x, y, 9.98), (x * 7 + y) % 5 < 1.6 ? 0xffe6ae : 0x4c606c, 1));
  for (let x = -17; x < 26; x += 2.7) if (Math.abs(x + 1.6) > 4) g.push(paint(box(1.7, 1.4, 0.08, x, 2.0, 9.98), 0x5b6f7a, 1));
  // The light inside, the first doors, and the second.
  g.push(paint(box(4.6, 2.7, 0.02, -1.6, 1.42, 9.90), 0xe9f4f2, 1), paint(box(1.7, 2.2, 0.02, -1.6, 1.15, 9.87), 0xa9c6c9, 1), paint(box(0.05, 2.2, 0.02, -1.6, 1.15, 9.85), 0x4b5a60, 1), paint(box(0.4, 0.4, 0.02, -2.02, 1.6, 9.85), 0xf4fbfb, 1), paint(box(0.4, 0.4, 0.02, -1.18, 1.6, 9.85), 0xf4fbfb, 1));
  for (const x of [-3.9, -2.75, -1.6, -0.45, 0.7]) g.push(paint(box(0.08, 2.75, 0.06, x, 1.42, 9.82), 0x2c363b)); g.push(paint(box(4.7, 0.1, 0.06, -1.6, 2.78, 9.82), 0x2c363b));
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const t = c.getContext('2d')!; t.fillStyle = '#1d5f86'; t.fillRect(0, 0, 1024, 128); t.fillStyle = '#fff'; t.font = "800 84px Archivo, sans-serif"; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText('HOSPITAL', 512, 68);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map })); sign.position.set(-1.6, 4.1, 3.97);
  o.add(new THREE.Mesh(mergeGeometries(g)!, new THREE.MeshBasicMaterial({ vertexColors: true })), sign); return o;
}

/** What comes the other way. */
function lorry(): THREE.BufferGeometry {
  const g = [paint(box(2.4, 2.7, 7.4, 0, 2.15, 1), 0xd7d9d6), paint(box(2.42, 0.5, 7.42, 0, 1.6, 1), 0xb4462c), paint(box(2.3, 2.3, 2.0, 0, 1.75, -4.0), 0xb4462c), paint(box(2.1, 0.85, 0.05, 0, 2.2, -5.02), 0x1e262d), paint(box(2.2, 0.3, 9.4, 0, 0.7, 0), 0x2c2f33)];
  for (const z of [-3.9, 1.6, 3.4]) for (const x of [-1.05, 1.05]) g.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.32, 18).rotateZ(Math.PI / 2).translate(x, 0.5, z), 0x1b1c1e));
  return mergeGeometries(g)!;
}

// ---------------------------------------------------------------------------
// The van
// ---------------------------------------------------------------------------

/** z and y of its side, from the back bumper round over the roof. */
const SIDE: readonly [number, number][] = [[-2.62, 0.36], [-2.66, 1.2], [-2.58, 2.05], [-2.45, 2.17], [0.42, 2.17], [0.62, 2.10], [1.40, 1.33], [2.02, 1.12], [2.16, 0.95], [2.18, 0.36],
  ...[1.36, -2.12].flatMap((z) => Array.from({ length: 17 }, (_, i): [number, number] => [z + 0.41 * Math.cos((i / 16) * Math.PI), 0.36 + 0.41 * Math.sin((i / 16) * Math.PI)]))];
const poly = (points: readonly (readonly [number, number])[], to: THREE.Shape | THREE.Path = new THREE.Shape()): THREE.Shape => { points.forEach(([z, y], i) => (i ? to.lineTo(z, y) : to.moveTo(z, y))); to.closePath(); return to as THREE.Shape; };
const FRONT_WINDOW: readonly [number, number][] = [[-0.36, 1.40], [-0.36, 1.99], [0.52, 1.99], [1.10, 1.40]];
const DOOR = { z0: -1.72, z1: -0.52, y0: 0.50, y1: 2.03 };

class Van {
  readonly object = new THREE.Group();
  readonly wheel = new THREE.Group();
  readonly slider = new THREE.Group();
  /** The ledge under the back window, where a hat can look at the road. */
  readonly shelf = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private readonly made: { dispose(): void }[] = [];
  /** The door shut, 0, or all the way back, 1. */
  open = 0;

  constructor(colour: number) {
    const mat = (c: number, roughness: number, metalness = 0, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: c, roughness, metalness, ...more }); this.made.push(m); return m; };
    const white = mat(0xe9e6dc, 0.32, 0.05, { side: THREE.DoubleSide }), lining = mat(0x8d8a80, 0.9), dark = mat(0x23262a, 0.75), black = mat(0x111214, 0.55), cloth = mat(0x3b4a4f, 0.95), piping = mat(0x2a3438, 0.9), rubber = mat(0x17181a, 0.9), steel = mat(0xb9bdc0, 0.35, 0.8), band = mat(colour, 0.35, 0.05), glass = new THREE.MeshBasicMaterial({ color: 0xcfe0e6, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide }); this.made.push(glass);
    const add = (m: THREE.Material, parts: THREE.BufferGeometry[], to: THREE.Object3D = this.object, shadow = false): THREE.Mesh => { const g = mergeGeometries(parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; return q; }))!; this.made.push(g); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = shadow; to.add(mesh); return mesh; };
    const plate = (shape: THREE.Shape, x: number, thick = 0.035): THREE.BufferGeometry => new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 20 }).rotateY(-Math.PI / 2).translate(x + thick / 2, 0, 0);
    // The sides. An extruded shape lies in x and y; turned, its x runs along the van.
    for (const s of [-1, 1]) {
      const shape = poly(SIDE); shape.holes.push(poly(FRONT_WINDOW, new THREE.Path()));
      if (s === RIGHT) shape.holes.push(poly([[DOOR.z0, DOOR.y0], [DOOR.z0, DOOR.y1], [DOOR.z1, DOOR.y1], [DOOR.z1, DOOR.y0]], new THREE.Path()));
      else shape.holes.push(poly([[-1.66, 1.40], [-1.66, 1.97], [-0.62, 1.97], [-0.62, 1.40]], new THREE.Path()));
      shape.holes.push(poly([[-2.50, 1.40], [-2.44, 1.97], [-1.84, 1.97], [-1.84, 1.40]], new THREE.Path()));
      add(white, [plate(shape, s * WIDE)]);
      add(lining, [box(0.02, 0.78, 1.55, s * (WIDE - 0.045), 0.95, 0.42), box(0.05, 0.10, 0.9, s * (WIDE - 0.075), 1.30, 0.18)]);
      add(black, [box(0.03, 0.05, 1.5, s * (WIDE + 0.02), 1.375, 0.4), box(0.02, 0.62, 0.07, s * (WIDE + 0.015), 1.69, -0.42), box(0.03, 0.08, 4.6, s * (WIDE + 0.02), 0.62, -0.25)]);
      add(band, [box(0.012, 0.11, s === RIGHT ? 0.72 : 3.6, s * (WIDE + 0.024), 1.02, s === RIGHT ? -2.24 : -0.6), ...(s === RIGHT ? [box(0.012, 0.11, 1.0, s * (WIDE + 0.024), 1.02, 0.02)] : [])]);
      // The mirror, and the inside of the door.
      add(black, [soft(0.10, 0.26, 0.16, 0.03, s * 1.13, 1.52, 0.98), box(0.16, 0.04, 0.05, s * 1.03, 1.46, 0.98)]);
      add(glass, [box(0.004, 0.57, 0.6, s * WIDE, 1.685, -2.16), ...(s === RIGHT ? [] : [box(0.004, 0.57, 1.04, s * WIDE, 1.685, -1.14)])]);
    }
    // The door that slides.
    { const d = poly([[DOOR.z0, DOOR.y0], [DOOR.z0, DOOR.y1], [DOOR.z1, DOOR.y1], [DOOR.z1, DOOR.y0]]); d.holes.push(poly([[-1.62, 1.40], [-1.62, 1.94], [-0.62, 1.94], [-0.62, 1.40]], new THREE.Path()));
      add(white, [plate(d, RIGHT * WIDE)], this.slider); add(lining, [box(0.02, 0.8, 1.12, RIGHT * (WIDE - 0.035), 0.95, -1.12)], this.slider); add(black, [box(0.03, 0.045, 0.2, RIGHT * (WIDE + 0.03), 1.24, -0.68)], this.slider); add(band, [box(0.012, 0.11, 1.18, RIGHT * (WIDE + 0.024), 1.02, -1.12)], this.slider); add(glass, [box(0.004, 0.54, 1.0, RIGHT * WIDE, 1.67, -1.12)], this.slider); this.object.add(this.slider); }
    // Roof, floor, back, nose.
    const tipped = (w: number, h: number, a: readonly [number, number], b: readonly [number, number]): THREE.BufferGeometry => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]); return new THREE.BoxGeometry(w, h, long).rotateX(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); };
    add(white, [box(1.9, 0.03, 2.92, 0, 2.165, -1.02), tipped(1.9, 0.03, [0.42, 2.165], [0.63, 2.09]), tipped(1.88, 0.03, [1.40, 1.33], [2.02, 1.12]), tipped(1.88, 0.03, [2.02, 1.12], [2.17, 0.93]), box(1.88, 0.55, 0.04, 0, 0.66, 2.17), box(1.88, 1.0, 0.04, 0, 0.86, -2.62)]);
    add(lining, [box(1.84, 0.02, 2.95, 0, 2.135, -1.0), box(1.84, 0.02, 4.0, 0, FLOOR - 0.025, -0.55), box(0.04, 1.6, 0.06, -0.9, 1.3, -0.46), box(0.04, 1.6, 0.06, 0.9, 1.3, -0.46)]);
    add(black, [soft(1.92, 0.24, 0.16, 0.05, 0, 0.45, 2.2), box(1.1, 0.16, 0.03, 0, 0.83, 2.19), soft(1.9, 0.2, 0.14, 0.04, 0, 0.46, -2.68)]);
    const lamp = mat(0xfff6df, 0.2, 0, { emissive: 0xfff0cc, emissiveIntensity: 1.6 }), red = mat(0x9b1c14, 0.3, 0, { emissive: 0x7c120c, emissiveIntensity: 0.6 }); add(lamp, [soft(0.30, 0.16, 0.05, 0.02, -0.72, 0.86, 2.18), soft(0.30, 0.16, 0.05, 0.02, 0.72, 0.86, 2.18)]); add(red, [box(0.12, 0.3, 0.03, -0.86, 1.1, -2.64), box(0.12, 0.3, 0.03, 0.86, 1.1, -2.64)]); add(mat(0xf0ead2, 0.6), [box(0.52, 0.11, 0.02, 0, 0.5, 2.29)]);
    add(glass, [tipped(1.8, 0.004, [0.63, 2.09], [1.40, 1.35]), box(1.6, 0.6, 0.004, 0, 1.7, -2.6)]);
    add(white, [box(0.1, 0.66, 0.04, -0.9, 1.7, -2.61), box(0.1, 0.66, 0.04, 0.9, 1.7, -2.61), box(0.06, 0.66, 0.04, 0, 1.7, -2.61), box(1.9, 0.14, 0.04, 0, 2.09, -2.6)]);
    for (const z of [1.36, -2.12]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.84, 0.34, z); add(rubber, [new THREE.TorusGeometry(0.25, 0.09, 12, 30).rotateY(Math.PI / 2)], w); add(steel, [new THREE.CylinderGeometry(0.19, 0.19, 0.1, 22).rotateZ(Math.PI / 2), ...[0, 1, 2, 3, 4].map((i) => box(0.12, 0.05, 0.05, 0, 0.11, 0).rotateX((i * Math.PI * 2) / 5))], w); this.wheels.push(w); this.object.add(w); }
    for (const z of [1.36, -2.12]) for (const s of [-1, 1]) add(black, [box(0.04, 0.60, 0.92, s * 0.62, 0.52, z), box(0.32, 0.04, 0.92, s * 0.78, 0.80, z)]);
    // The dashboard.
    add(dark, [soft(1.84, 0.30, 0.52, 0.07, 0, 1.17, 0.98, 0.12), soft(1.84, 0.10, 0.42, 0.04, 0, 1.31, 1.12, 0.05), soft(0.46, 0.11, 0.22, 0.05, 0.44, 1.33, 0.86, -0.12), soft(0.36, 0.5, 0.34, 0.05, 0, 0.92, 0.9)]);
    add(black, [box(0.34, 0.07, 0.02, 0, 1.21, 0.705), box(0.20, 0.05, 0.02, 0, 1.11, 0.715), box(0.34, 0.02, 0.02, -0.5, 1.2, 0.71), new THREE.CylinderGeometry(0.012, 0.014, 0.3, 8).rotateX(-0.35).translate(0.04, 0.86, 0.60), new THREE.SphereGeometry(0.032, 12, 9).translate(0.04, 1.01, 0.548)]);
    add(mat(0x9fd0c0, 0.4, 0, { emissive: 0x4c9a86, emissiveIntensity: 0.7 }), [box(0.12, 0.03, 0.005, 0, 1.215, 0.692)]);
    // A paper cup, a cloth, a map of two roads, and a first-aid bag she did not have to give back.
    add(mat(0xf2ece0, 0.8), [new THREE.CylinderGeometry(0.038, 0.029, 0.10, 16).translate(0.13, 1.39, 0.98), box(0.30, 0.006, 0.21, -0.42, 1.365, 1.06, 0.2)]); add(mat(0xc2452d, 0.6), [box(0.17, 0.008, 0.008, -0.42, 1.37, 1.04, 0.7), box(0.14, 0.008, 0.008, -0.38, 1.37, 1.09, -0.5)]);
    add(mat(0x2f6b4c, 0.85), [soft(0.44, 0.30, 0.24, 0.05, 0.62, 0.68, -2.1)]); add(mat(0xf4f4f0, 0.8), [box(0.14, 0.045, 0.01, 0.62, 0.70, -1.977), box(0.045, 0.14, 0.01, 0.62, 0.70, -1.977)]);
    add(mat(0x7c8f9c, 0.95), [soft(0.6, 0.12, 0.34, 0.05, -0.42, 0.60, -2.14), soft(0.56, 0.10, 0.3, 0.045, -0.42, 0.70, -2.14)]);
    // Seats: two in front, a bench behind.
    const seat = (x: number, z: number, w: number, head: readonly number[]): void => {
      add(cloth, [soft(w, 0.15, 0.50, 0.06, x, FLOOR + 0.335, z + 0.02), soft(w, 0.64, 0.14, 0.06, x, FLOOR + 0.70, z - 0.27, -0.16), ...head.map((h) => soft(0.27, 0.19, 0.10, 0.045, x + h, FLOOR + 1.13, z - 0.36, -0.1))]);
      add(piping, [soft(w * 0.94, 0.22, 0.44, 0.03, x, FLOOR + 0.13, z), ...[-1, 1].map((s) => soft(0.07, 0.56, 0.18, 0.03, x + s * (w / 2 - 0.03), FLOOR + 0.68, z - 0.255, -0.16))]);
      add(steel, head.flatMap((h) => [-0.06, 0.06].map((d) => new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6).translate(x + h + d, FLOOR + 1.02, z - 0.34))));
    };
    seat(0.44, -0.02, 0.52, [0]); seat(-0.44, -0.02, 0.52, [0]); seat(0, -1.36, 1.56, [-0.4, 0.4]);
    add(lining, [box(1.7, 0.03, 0.34, 0, 1.37, -2.42)]); this.shelf.position.set(-0.2, 1.432, -2.42); this.object.add(this.shelf);
    // The mirror, and the visors.
    add(black, [soft(0.24, 0.075, 0.03, 0.02, 0, 1.97, 0.60), box(0.02, 0.1, 0.02, 0, 2.04, 0.62)]); add(lining, [soft(0.42, 0.02, 0.17, 0.008, -0.44, 2.10, 0.47), soft(0.42, 0.02, 0.17, 0.008, 0.44, 2.10, 0.47)]);
    // What she steers with. Its middle is where her two hands meet.
    add(black, [new THREE.TorusGeometry(0.185, 0.0145, 12, 48), soft(0.13, 0.10, 0.045, 0.02, 0, -0.005, 0.02), box(0.32, 0.03, 0.016, 0, 0.0, 0.012), box(0.03, 0.17, 0.016, 0, -0.09, 0.012), new THREE.CylinderGeometry(0.03, 0.045, 0.34, 12).rotateX(Math.PI / 2).translate(0, 0, 0.2)], this.wheel);
    this.wheel.position.set(0.44, 1.335, 0.475); this.wheel.rotation.x = 0.42; this.object.add(this.wheel);
  }

  update(dt: number, speed: number, time: number): void {
    for (const w of this.wheels) w.rotation.x += (speed * dt) / 0.34;
    this.slider.position.set(RIGHT * 0.075 * Math.min(1, this.open * 6), 0, -1.16 * this.open);
    this.wheel.rotation.z = speed > 0 ? 0.05 * Math.sin(time * 0.8) + 0.03 * Math.sin(time * 1.9) : 0;
  }
  dispose(): void { for (const m of this.made) m.dispose(); }
}

/** From where the camera sees what. Seats are close together, so nothing here is left to be worked out. */
const ANGLES: Record<VanAngle, [eye: number[], aim: number[], fov: number]> = {
  road: [[5.4, 1.55, 6.4], [0.1, 1.2, 0.2], 27], glass: [[0.02, 1.80, 2.55], [0, 1.52, 0], 33], aisle: [[-0.10, 1.90, -2.40], [0.02, 1.42, 0.6], 50],
  doors: [[4.7, 1.75, -7.2], [-0.9, 1.75, 6], 40], kerb: [[-5.1, 1.66, -1.75], [-0.4, 1.22, -0.78], 37], window: [[0.10, 1.80, 0.55], [6.4, 0.95, 1.6], 21], left: [[-4.6, 1.55, -4.4], [-0.9, 1.25, 6], 38], behind: [[-0.62, 1.86, -5.2], [0.0, 1.50, 0], 22], nose: [[-3.6, 1.4, 6.6], [0.1, 1.25, 0], 27],
};
const v3 = (a: number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);
export function vanAngle(name: VanAngle): Framing { const [e, a, fov] = ANGLES[name], out = name === 'road' || name === 'nose' || name === 'kerb' || name === 'left' || name === 'behind' || name === 'doors'; return { eye: v3(e), aim: v3(a), fov, focus: name === 'window' ? v3(a) : new THREE.Vector3(out ? 0 : a[0], 1.6, name === 'aisle' ? -0.9 : 0), stop: out ? 9 : 4.5, creep: out ? 0.25 : 0.10 }; }

/** Somebody who sits, seen from the middle of the van and in front of them; or past the one next to them. */
const NEAR: readonly [across: number, up: number, ahead: number, fov: number][] = [[0.52, 0.03, 0.86, 26], [0.20, 0.02, 1.02, 22], [0.74, 0.05, 0.50, 27], [0.36, -0.10, 0.92, 25]];
export function vanFace(at: THREE.Vector3, take: number, past: THREE.Vector3 | null): Framing {
  const s = at.x > 0 ? -1 : 1;
  if (past) {
    const eye = new THREE.Vector3(past.x + s * 0.34, past.y + 0.22, past.z - 0.34);
    return { eye, aim: at.clone().add(new THREE.Vector3(-s * 0.02, -0.12, 0)), fov: 27, focus: at, stop: 2.8, creep: 0.06 };
  }
  const [x, y, z, fov] = NEAR[take % NEAR.length];
  return { eye: at.clone().add(new THREE.Vector3(s * x, y, z)), aim: at.clone().add(new THREE.Vector3(s * 0.05, -0.06, 0)), fov, focus: at, stop: 2.4, creep: 0.05 };
}
/** What somebody has in their hands, over their own shoulder, so that it can be read. */
export function vanThing(thing: THREE.Vector3, eyes: THREE.Vector3, yaw: number, wide = false): Framing {
  const s = thing.x > 0 ? -1 : 1;
  return { eye: eyes.clone().add(new THREE.Vector3(s * 0.13, 0.11, 0.08)), aim: thing.clone().add(new THREE.Vector3(0, 0, wide ? 0.05 : -0.03)), fov: wide ? 38 : 34, focus: thing, stop: 6, creep: 0.03, up: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)) };
}

/** What somebody has on their knees, and their face over it, for whoever sits opposite. */
export function vanLap(thing: THREE.Vector3, eyes: THREE.Vector3): Framing {
  const s = thing.x > 0 ? -1 : 1;
  return { eye: new THREE.Vector3(thing.x + s * 0.26, eyes.y - 0.04, thing.z + 0.78), aim: thing.clone().lerp(eyes, 0.36), fov: 60, focus: thing, stop: 5, creep: 0.05 };
}

/** The shadow under it. */
function under(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(12, 14, 40, 100);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.72, depthWrite: false })); m.position.set(0, 0.012, -0.2); m.renderOrder = -2; return m;
}

export interface VanPlace extends Place { cue(name: VanCue): void; /** Nobody comes the other way: the camera is there. */ clear: boolean; readonly van: Van; /** The heron, in the world, while there is one. */ readonly heron: THREE.Object3D }

export function vanPlace(light: Light, around: THREE.Texture, sky: THREE.Texture | null, done: () => void, colour = 0x1f5f8a): VanPlace {
  const root = new THREE.Group(), van = new Van(colour); root.name = 'van'; root.add(van.object, under());
  const day = new THREE.MeshBasicMaterial({ vertexColors: true }); if (light === 'grey') day.color.setRGB(0.66, 0.70, 0.76); if (light === 'dusk') day.color.setRGB(0.86, 0.62, 0.46);
  day.color.multiplyScalar(1.55);
  const land = country(), strips = [-1, 0, 1].map((i) => { const m = new THREE.Mesh(land, day); m.position.z = i * LOOP; m.frustumCulled = false; root.add(m); return m; });
  const stop = new THREE.Mesh(busStop(), day), other = new THREE.Mesh(lorry(), day), bird = new THREE.Mesh(heron(), day); root.add(stop, other, bird); stop.visible = false; bird.visible = false; other.visible = false; bird.position.set(6.4, 0, 1.7); bird.rotation.y = -0.9;
  const clinic = hospital(); clinic.visible = false; root.add(clinic); ((clinic.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(day.color);
  let rolling = 0, speed = 0, to = 0, gone = 0, time = 0, from = 60, away = false, door = 0;
  // One who has just come out with a tray.
  const waiter = loadCompany([{ at: [-2.75, 2.35], turn: 1.75, does: 'cup' }], 8); root.add(waiter.object); waiter.object.visible = false;
  const tray = new THREE.Mesh(mergeGeometries([paint(new THREE.CylinderGeometry(0.19, 0.17, 0.018, 28), 0xc3c8ca), ...[[0.06, 0.04], [-0.07, 0.03], [0.0, -0.08]].map(([x, z]) => paint(new THREE.CylinderGeometry(0.034, 0.026, 0.09, 14).translate(x, 0.05, z), 0xf4efe4))])!, new THREE.MeshBasicMaterial({ vertexColors: true })); tray.position.set(-2.75 + Math.sin(1.75) * 0.36, 1.12, 2.35 + Math.cos(1.75) * 0.36); waiter.object.add(tray);
  // A long white apron, with its strings, so that nobody takes them for one of the team.
  const apron = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.168, 0.225, 0.66, 28, 1, true, -1.35, 2.7).translate(0, 0.72, 0), new THREE.CylinderGeometry(0.168, 0.170, 0.03, 28, 1, true).translate(0, 1.04, 0)])!.scale(1, 1, 0.86), new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.92, side: THREE.DoubleSide })); apron.position.set(-2.75, 0, 2.35); apron.rotation.y = 1.75; waiter.object.add(apron);
  const marks = { driver: VAN.front, a: VAN.wheel, b: VAN.back, door: VAN.kerb };
  const lay = (): void => { const at = ((gone % LOOP) + LOOP) % LOOP; strips.forEach((m, i) => { m.position.z = (i - 1) * LOOP - at; }); };
  gone = 14; lay();
  const place: VanPlace = {
    clear: false, id: 'van', object: root, sky, lamps: [], around, solid: [], marks, third: VAN.beside, chair: () => null, van, heron: bird, light: () => {},
    cue: (name) => {
      if (name !== 'slow') { away = false; rolling = 0; van.object.position.set(0, 0, 0); clinic.visible = name === 'doors'; for (const m of strips) m.visible = name !== 'doors'; }
      if (name === 'doors') { speed = to = 0; door = van.open = 0; stop.visible = false; rolling = 8; van.object.position.z = -8; }
      if (name === 'park') { speed = to = 0; door = van.open = 0; stop.visible = false; }
      if (name === 'stop') { speed = to = 0; door = van.open = 1; stop.visible = true; gone = 23; }
      waiter.object.visible = name === 'stop';
      if (name === 'drive') { speed = to = 15; door = van.open = 0; stop.visible = false; other.visible = true; }
      if (name === 'hurry') { speed = to = 29; door = van.open = 0; stop.visible = false; other.visible = true; from = 45; }
      if (name === 'slow') { to = 0; speed = Math.min(speed, 0.5); }
      if (name === 'away') { away = true; door = 0; speed = to = 0; }
      lay();
    },
    update: (dt) => {
      waiter.update(dt); time += dt; speed += Math.sign(to - speed) * Math.min(Math.abs(to - speed), dt * 7); van.open += Math.sign(door - van.open) * Math.min(Math.abs(door - van.open), dt * 1.7);
      gone += speed * dt; lay();
      // Somebody comes the other way every now and then.
      from -= (speed + 16) * dt; if (from < -60) from = 130 + (time * 37) % 90; other.position.set(3.5, 0, from); other.visible = speed > 0 && !place.clear;
      if (bird.visible) bird.position.z -= speed * dt;
      if (away && van.open < 0.02) van.object.position.z += Math.min(16, (van.object.position.z + 0.4) * 1.1) * dt;
      const roll = Math.min(rolling, Math.max(0.25, rolling * 1.5) * dt); if (rolling > 0) { rolling -= roll; van.object.position.z = -rolling; }
      van.update(dt, away ? van.object.position.z : rolling > 0 ? roll / Math.max(dt, 1e-3) : speed, time);
      // The road is never quite flat.
      const k = speed / 15; van.object.position.y = k * (0.006 * Math.sin(time * 9.1) + 0.004 * Math.sin(time * 14.7)); van.object.rotation.z = k * 0.0035 * Math.sin(time * 2.3);
    },
    dispose: () => { tray.geometry.dispose(); apron.geometry.dispose(); (apron.material as THREE.Material).dispose(); (tray.material as THREE.Material).dispose(); waiter.dispose(); van.dispose(); land.dispose(); for (const m of [stop, other, bird]) m.geometry.dispose(); for (const m of clinic.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.MeshBasicMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); } day.dispose(); done(); },
  };
  return place;
}
