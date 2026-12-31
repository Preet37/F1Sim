import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Mark, Seat } from '../contracts';
import type { Light } from '../types';
import { countryside, LOOP, type countrySheets } from './countryside';
import type { Place } from './index';

/**
 * Two places next to the road that Jet's van goes along: the bench at the bus stop,
 * and the car park, where somebody has left a small car across two spaces.
 */
export type Roadside = 'stop' | 'carpark';
export const isRoadside = (id: string): id is Roadside => id === 'stop' || id === 'carpark';

const BENCH: Seat = { high: 0.485, back: 0.02, feet: { ahead: 0.42, up: 0 } };
/** Where the country is put, so that the people are in the middle of the scene and stand on nought. */
const AT: Record<Roadside, THREE.Vector3> = { stop: new THREE.Vector3(4.9, -0.115, -2.7), carpark: new THREE.Vector3(12, 0, 0) };
/** The car, and how it was parked. */
const CAR = { x: -2.55, z: -0.75, turn: 0.13 };

/** What a camera and somebody's legs run into, and where people are. No screen is needed for it. */
export function openRoadside(id: Roadside): Pick<Place, 'solid' | 'marks' | 'third' | 'chair'> & { wide: NonNullable<Place['wide']> } {
  const solid = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): THREE.Mesh => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z)); m.visible = false; return m; };
  if (id === 'stop') {
    const marks: Record<'driver' | 'a' | 'b' | 'door', Mark> = {
      driver: { x: 0, z: -0.58, facing: Math.PI / 2 - 0.32, sit: BENCH }, a: { x: 0, z: 0.58, facing: Math.PI / 2 + 0.32, sit: BENCH },
      b: { x: 1.35, z: 0.45, facing: -Math.PI / 2 - 0.5 }, door: { x: 1.6, z: 7.5, facing: Math.PI },
    };
    return {
      marks, third: { x: 1.5, z: -0.6, facing: -Math.PI / 2 }, chair: () => null, wide: [[5.6, -2.5, 1.35], [-0.2, 0.15, 1.05], 34],
      solid: [solid(0.5, 2.4, 36, -1.08, 1.1, -2.7), solid(1.75, 0.1, 3.5, 0.4, 2.44, 0), ...[-1.5, 1.5].flatMap((z) => [-0.3, 1.0].map((x) => solid(0.08, 2.4, 0.08, x, 1.2, z))), solid(0.3, 2.9, 0.06, 2.75, 1.5, 2.7)],
    };
  }
  return {
    marks: { driver: { x: 0.05, z: 1.05, facing: Math.PI }, a: { x: -0.1, z: -0.75, facing: 0 }, b: { x: 0.95, z: -0.9, facing: -0.4 }, door: { x: -2.4, z: -4.9, facing: 0.5 } },
    third: { x: 1.2, z: 0.2, facing: -1.6 }, chair: () => null, wide: [[4.4, -3.3, 1.55], [-1.3, 0.35, 0.95], 27],
    solid: [solid(1.66, 1.42, 3.75, CAR.x, 0.71, CAR.z, CAR.turn), solid(1.7, 1.45, 3.9, -7.6, 0.72, -0.7), solid(0.14, 5, 0.14, 3.4, 2.5, -4.6)],
  };
}

export function roadside(id: Roadside, light: Light, around: THREE.Texture, sky: THREE.Texture, sheets: Awaited<ReturnType<typeof countrySheets>>, done: () => void): Place {
  const root = new THREE.Group(), day = new THREE.Color(1, 1, 1), { solid, marks, third, chair, wide } = openRoadside(id); root.name = id;
  if (light === 'grey') day.setRGB(0.66, 0.70, 0.76); if (light === 'dusk') day.setRGB(0.86, 0.62, 0.46);
  const outside = countryside(sheets, day.multiplyScalar(1.55), id), land = new THREE.Group(), made: { dispose(): void }[] = []; root.add(land); land.position.copy(AT[id]);
  outside.strips.forEach((m, i) => { m.position.z = (i - 1) * LOOP - 23; land.add(m); });
  land.add(id === 'stop' ? outside.stop : outside.carpark);
  if (id === 'carpark') {
    const cars: readonly (readonly [x: number, z: number, turn: number, colour: number])[] = [[CAR.x, CAR.z, CAR.turn, 0xd9b04a], [-7.6, -0.7, 0.02, 0x8b9299], [-10.1, -0.6, Math.PI, 0x7b2f2a], [2.4, -11.4, Math.PI, 0xdfe0dc], [-5.1, -11.5, 0.03, 0x33506b], [-7.6, -11.3, Math.PI, 0x474c4f], [-12.6, -11.4, 0, 0xa9b7a4], [4.9, 11.2, 0, 0x6b7780], [-2.6, 11.4, Math.PI, 0xe4e1d6]];
    for (const [x, z, turn, colour] of cars) { const c = smallCar(colour, made); c.position.set(x, 0, z); c.rotation.y = turn; root.add(c); }
  }
  return {
    id, object: root, sky, lamps: [], around, solid, marks, third, chair, wide, light: () => {},
    update: (dt) => outside.update(dt),
    dispose: () => { for (const m of [...made, ...solid.map((s) => s.geometry)]) m.dispose(); outside.dispose(); done(); },
  };
}

/** A small car with round lamps, a good twenty years old. Its nose is at +z. */
function smallCar(colour: number, made: { dispose(): void }[]): THREE.Group {
  const car = new THREE.Group(), mat = (c: number, roughness: number, metalness = 0, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: c, roughness, metalness, ...more }); made.push(m); return m; };
  const add = (m: THREE.Material, parts: THREE.BufferGeometry[]): void => { const g = mergeGeometries(parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }))!; made.push(g); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; car.add(o); };
  const soft = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, tip = 0): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 3, r).rotateX(tip).translate(x, y, z), box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const paint = mat(colour, 0.34, 0.05, { side: THREE.DoubleSide }), glass = mat(0x27343a, 0.05, 0.1, { transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }), black = mat(0x15171a, 0.7), plastic = mat(0x34383b, 0.75), chrome = mat(0xc9cdd0, 0.2, 0.9), lamp = mat(0xf3f1e6, 0.12, 0.1), red = mat(0x9b1c14, 0.25), amber = mat(0xd9862a, 0.3), cloth = mat(0x5a5247, 0.95), white = mat(0xe9e6dc, 0.6), seam = mat(0x1d1c1a, 0.9);
  // The body, one slice after another from the tail to the nose: how far along, how wide, and how high it is there.
  const slices: readonly (readonly [z: number, w: number, top: number, low: number])[] = [[-1.86, 0.02, 0.62, 0.56], [-1.86, 0.62, 0.80, 0.34], [-1.82, 0.70, 0.86, 0.27], [-1.66, 0.755, 0.895, 0.235], [-1.2, 0.785, 0.905, 0.22], [-0.5, 0.80, 0.905, 0.22], [0.2, 0.80, 0.905, 0.22], [0.72, 0.795, 0.90, 0.22], [1.1, 0.785, 0.865, 0.225], [1.45, 0.765, 0.825, 0.235], [1.70, 0.73, 0.775, 0.26], [1.80, 0.68, 0.72, 0.30], [1.85, 0.58, 0.66, 0.36], [1.85, 0.02, 0.56, 0.50]];
  const ring = (w: number, top: number, low: number): [number, number][] => { const h = top - low, half: [number, number][] = [[0.90, low], [0.975, low + h * 0.10], [1.0, low + h * 0.34], [1.0, low + h * 0.55], [0.985, low + h * 0.78], [0.955, low + h * 0.92], [0.88, top - h * 0.015], [0.62, top + 0.006], [0.0, top + 0.014]]; return [...half.map(([x, y]): [number, number] => [x * w, y]), ...half.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x * w, y])]; };
  const at: number[] = [], index: number[] = [], n = ring(1, 1, 0).length;
  slices.forEach(([z, w, top, low]) => { for (const [x, y] of ring(w, top, low)) at.push(x, y, z); });
  for (let i = 0; i < slices.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + n; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shell.setIndex(index); shell.computeVertexNormals(); add(paint, [shell]);
  // The windows: four corners at the waist, four at the roof, and what is between them.
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z), pane = (...p: THREE.Vector3[]): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => p[i].toArray()), 3)); g.computeVertexNormals(); return g; };
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 8);
  const roof = 1.395, W = 0.715, R = 0.575, zs = { a: 0.80, b: -0.36, c: -1.70 }, zr = { a: 0.13, b: -0.42, c: -1.38 };
  add(glass, [pane(V(-W, 0.90, zs.a), V(W, 0.90, zs.a), V(R, roof, zr.a), V(-R, roof, zr.a)), pane(V(W, 0.90, zs.c), V(-W, 0.90, zs.c), V(-R, roof, zr.c), V(R, roof, zr.c)), ...[-1, 1].flatMap((s) => [pane(V(s * W, 0.90, zs.a), V(s * W, 0.90, zs.b), V(s * R, roof, zr.b), V(s * R, roof, zr.a)), pane(V(s * W, 0.90, zs.b), V(s * W, 0.90, zs.c), V(s * R, roof, zr.c), V(s * R, roof, zr.b))])]);
  const top: number[] = [], ti: number[] = []; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 8; i++) { const u = i / 4 - 1, v = j / 5 - 1, edge = (1 - u * u) * (1 - v ** 4); top.push(u * (R + 0.012), roof - 0.012 + 0.052 * edge ** 0.6, zr.c - 0.03 + (zr.a - zr.c + 0.06) * j / 10); } for (let j = 0; j < 10; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; ti.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); }
  const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); cap.setIndex(ti); cap.computeVertexNormals();
  add(paint, [cap, ...[-1, 1].flatMap((s) => [bar(V(s * W, 0.89, zs.a), V(s * R, roof, zr.a), 0.030), bar(V(s * W, 0.89, zs.b), V(s * R, roof, zr.b), 0.030), bar(V(s * W, 0.89, zs.c), V(s * R, roof, zr.c), 0.048), bar(V(s * R, roof, zr.a), V(s * R, roof, zr.c), 0.026)]), bar(V(-R, roof, zr.a), V(R, roof, zr.a), 0.026), bar(V(-R, roof, zr.c), V(R, roof, zr.c), 0.03)]);
  add(seam, [...[-1, 1].flatMap((s) => [box(0.006, 0.60, 0.010, s * 0.799, 0.59, 0.70), box(0.006, 0.60, 0.010, s * 0.799, 0.59, zs.b), box(0.006, 0.010, 1.06, s * 0.799, 0.29, 0.17), bar(V(s * W, 0.90, zs.a), V(s * W, 0.90, zs.c), 0.011)]), bar(V(-W, 0.90, zs.a), V(W, 0.90, zs.a), 0.012), box(1.28, 0.004, 0.010, 0, 0.912, 0.86), box(1.26, 0.012, 0.006, 0, 0.83, -1.862)]);
  // Bumpers, lamps, a grille, plates, handles, mirrors, a strip along the side; and the wipers.
  add(plastic, [soft(1.50, 0.13, 0.16, 0.05, 0, 0.42, 1.84), soft(1.50, 0.13, 0.16, 0.05, 0, 0.42, -1.86), ...[-1, 1].flatMap((s) => [box(0.014, 0.05, 2.0, s * 0.803, 0.56, -0.2), soft(0.10, 0.10, 0.15, 0.035, s * 0.86, 0.97, 0.52)])]);
  add(black, [soft(0.86, 0.13, 0.03, 0.012, 0, 0.615, 1.852), ...[-1, 1].map((s) => soft(0.018, 0.028, 0.13, 0.008, s * 0.805, 0.80, -0.22)), box(1.2, 0.02, 3.0, 0, 0.21, 0), new THREE.CylinderGeometry(0.004, 0.003, 0.5, 6).rotateX(-0.7).translate(0.4, 1.60, -0.05)]);
  add(chrome, [...[-1, 1].flatMap((s) => [new THREE.TorusGeometry(0.098, 0.012, 10, 28).translate(s * 0.53, 0.625, 1.855)]), ...[0.585, 0.615, 0.645].map((y) => box(0.82, 0.007, 0.01, 0, y, 1.87)), new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10).rotateX(Math.PI / 2).translate(-0.45, 0.29, -1.83)]);
  add(lamp, [-1, 1].map((s) => new THREE.SphereGeometry(0.095, 20, 12).scale(1, 1, 0.42).translate(s * 0.53, 0.625, 1.835))); add(red, [-1, 1].map((s) => soft(0.13, 0.21, 0.05, 0.02, s * 0.60, 0.68, -1.852))); add(amber, [...[-1, 1].map((s) => soft(0.10, 0.06, 0.04, 0.015, s * 0.56, 0.50, 1.86)), ...[-1, 1].map((s) => soft(0.13, 0.06, 0.055, 0.015, s * 0.60, 0.76, -1.853))]);
  add(white, [soft(0.50, 0.11, 0.012, 0.004, 0, 0.42, 1.927), soft(0.50, 0.11, 0.012, 0.004, 0, 0.58, -1.87)]);
  const screen = Math.atan2(zs.a - zr.a, roof - 0.90), wiper = (x: number, lean: number): THREE.BufferGeometry[] => [new THREE.CylinderGeometry(0.006, 0.006, 0.44, 6).translate(0, 0.22, 0.012).rotateZ(lean).rotateX(-screen).translate(x, 0.905, 0.815), box(0.013, 0.36, 0.010, 0, 0.32, 0.008).rotateZ(lean).rotateX(-screen).translate(x, 0.905, 0.815)]; add(black, [...wiper(-0.42, -1.18), ...wiper(0.16, -1.18)]);
  // Inside: four seats, a wheel, and something tartan on the back one that the dog has had.
  add(cloth, [-0.34, 0.34].flatMap((x) => [soft(0.46, 0.14, 0.46, 0.05, x, 0.62, -0.10), soft(0.46, 0.60, 0.12, 0.05, x, 0.90, -0.36, -0.2), soft(0.24, 0.15, 0.08, 0.03, x, 1.22, -0.44, -0.2)]).concat([soft(1.2, 0.14, 0.46, 0.05, 0, 0.62, -1.0), soft(1.2, 0.48, 0.12, 0.05, 0, 0.86, -1.26, -0.2)])); add(red, [soft(0.62, 0.02, 0.5, 0.008, -0.2, 0.70, -1.0)]);
  add(black, [new THREE.TorusGeometry(0.17, 0.013, 10, 30).rotateX(-0.45).translate(0.34, 0.97, 0.30), soft(1.34, 0.20, 0.30, 0.06, 0, 0.84, 0.58)]);
  for (const z of [1.16, -1.16]) for (const s of [-1, 1]) {
    add(black, [new THREE.CylinderGeometry(0.335, 0.335, 0.012, 32, 1, false, 0, Math.PI * 2).rotateZ(Math.PI / 2).translate(s * 0.792, 0.33, z), new THREE.TorusGeometry(0.205, 0.075, 14, 32).rotateY(Math.PI / 2).translate(s * 0.755, 0.28, z)]);
    add(chrome, [new THREE.CylinderGeometry(0.158, 0.165, 0.05, 28).rotateZ(Math.PI / 2).translate(s * 0.790, 0.28, z), new THREE.SphereGeometry(0.055, 14, 10).scale(0.5, 1, 1).translate(s * 0.812, 0.28, z)]); add(paint, [new THREE.TorusGeometry(0.345, 0.016, 8, 26, Math.PI * 1.02).rotateY(Math.PI / 2).translate(s * 0.795, 0.33, z)]);
  }
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; g.filter = 'blur(6px)'; g.fillStyle = '#000'; g.fillRect(13, 13, 38, 102);
  const shade = new THREE.CanvasTexture(c), dark = new THREE.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0.8, depthWrite: false }), under = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.7).rotateX(-Math.PI / 2), dark); under.position.y = 0.016; under.renderOrder = -1; made.push(shade, dark, under.geometry); car.add(under);
  return car;
}
