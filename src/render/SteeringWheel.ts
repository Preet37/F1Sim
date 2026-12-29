import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased } from './Loft';
import { BOLTS, BUTTONS, DISPLAY, FLAG_LIGHTS, GRIP, GRIP_Z, KNOBS, PADDLE_HINGE, ROLLERS, SHIFT_LIGHTS } from './WheelLayout';
import { frontUV, gripUV, printWheel, swatch, swatchFor, weaveUV, type WheelSwatchName } from './WheelPrint';
import { lampUV, screenUV } from './WheelScreen';

/**
 * The steering wheel, as shapes.
 *
 * Built in millimetres from the driver's side (see `WheelLayout`), then turned round and
 * scaled into the car: the driver's right is the car's -x. Everything that does not move
 * against the rest of it is one mesh with one material.
 */

export type WheelDetail = 'low' | 'medium' | 'high';

/** Segments: round a button, round a knob, along and round a grip, on a bevel, on a corner. */
const FINE: Record<WheelDetail, { cap: number; knob: number; along: number; round: number; bevel: number; corner: number; sheet: number; teeth: boolean }> = {
  high: { cap: 26, knob: 36, along: 44, round: 30, bevel: 3, corner: 7, sheet: 2048, teeth: true },
  medium: { cap: 16, knob: 22, along: 24, round: 18, bevel: 2, corner: 4, sheet: 1024, teeth: true },
  low: { cap: 10, knob: 12, along: 14, round: 12, bevel: 1, corner: 2, sheet: 1024, teeth: false },
};

type UV = (x: number, y: number, z: number, nz: number) => [number, number];
const flat = (n: WheelSwatchName): UV => { const uv = swatch(n); return () => uv; };

/** Collects shapes: each corner of each triangle is told where on the sheet it is. */
class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** `front` prints what faces the driver; `side` is what the rest is made of. */
  add(geo: THREE.BufferGeometry, side: WheelSwatchName | UV, front = false, crease = 34): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    g = creased(g, crease);
    const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
    const else_ = typeof side === 'string' ? flat(side) : side;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      for (const [j, v] of [[i, a], [i + 1, b], [i + 2, c]] as const) {
        const [s, t] = front && n.z > 0.3 ? frontUV(v.x, v.y) : else_(v.x, v.y, v.z, n.z);
        uv[j * 2] = s; uv[j * 2 + 1] = t;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.parts.push(g);
    return this;
  }

  /** A shape that brings its own places on the sheet. */
  take(g: THREE.BufferGeometry): this { this.parts.push(g.index ? g.toNonIndexed() : g); return this; }

  /** One geometry, in the car's frame and in metres. */
  done(): THREE.BufferGeometry {
    const out = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    out.scale(0.001, 0.001, 0.001);
    out.rotateY(Math.PI);
    return out;
  }
}

/** A polygon with its corners rounded: [x, y, radius]. */
function rounded(pts: readonly (readonly [number, number, number])[], into: THREE.Shape | THREE.Path = new THREE.Shape()): THREE.Shape {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i + n - 1) % n], [x, y, r] = pts[i], [qx, qy] = pts[(i + 1) % n];
    const a = Math.hypot(px - x, py - y), b = Math.hypot(qx - x, qy - y), k = Math.min(r, a / 2, b / 2);
    const ax = x + (px - x) / a * k, ay = y + (py - y) / a * k;
    if (i === 0) into.moveTo(ax, ay); else into.lineTo(ax, ay);
    into.quadraticCurveTo(x, y, x + (qx - x) / b * k, y + (qy - y) / b * k);
  }
  into.closePath();
  return into as THREE.Shape;
}
const mirrored = (pts: readonly (readonly [number, number, number])[]): [number, number, number][] =>
  [...pts].reverse().map(([x, y, r]) => [-x, y, r]);
/** Right half of an outline, bottom to top, and the same on the left. */
const whole = (right: readonly (readonly [number, number, number])[]): [number, number, number][] => [...right.map((p) => [...p] as [number, number, number]), ...mirrored(right)];
const block = (l: number, b: number, r: number, t: number, k: number): [number, number, number][] => [[l, b, k], [r, b, k], [r, t, k], [l, t, k]];

/** A plate with every edge rounded over: from `z0` to `z1`, no bigger than its outline. */
function slab(shape: THREE.Shape, z0: number, z1: number, edge: number, f: { bevel: number; corner: number }): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - edge * 2, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge,
    bevelSegments: f.bevel, curveSegments: f.corner,
  });
  return g.translate(0, 0, z0 + edge);
}

/** A turned part standing on the plate: [radius, height] from its foot to its middle. */
function turned(profile: readonly (readonly [number, number])[], seg: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
  return g.rotateX(Math.PI / 2).translate(x, y, z);
}

/** The grip on the driver's right, moulded round the frame: thicker where the palm is, a ledge for the thumb. */
export function gripSurface(along: number, round: number, out: THREE.Vector3): THREE.Vector3 {
  const n = GRIP.length - 1, at = along * n, i = Math.min(n - 1, Math.floor(at)), t = at - i;
  const P = (k: number): readonly [number, number, number, number] => GRIP[Math.max(0, Math.min(n, k))];
  const cr = (j: 0 | 1 | 2 | 3): number => {
    const a = P(i - 1)[j], b = P(i)[j], c = P(i + 1)[j], d = P(i + 2)[j];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
  const slope = (j: 0 | 1): number => {
    const a = P(i - 1)[j], b = P(i)[j], c = P(i + 1)[j], d = P(i + 2)[j];
    return 0.5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t);
  };
  // Outwards across the grip: the spine runs top to bottom, so this points to the right.
  let nx = -slope(1), ny = slope(0);
  const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
  // Round it from the outside, by the front, to the inside (0.5) and home by the back.
  const a = round * Math.PI * 2, co = Math.cos(a), si = Math.sin(a);
  const sup = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.86;
  let across = cr(2) * sup(co), deep = cr(3) * sup(si);
  const bump = (c: number, w: number): number => { const q = (along - c) / w; return Math.exp(-q * q); };
  // The thumb's ledge, on the front and to the inside of the top.
  const ledge = Math.max(0, Math.cos(a - Math.PI * 0.68)) ** 3 * bump(0.27, 0.10);
  across -= 3.2 * ledge; deep += 2.6 * ledge;
  // Shallow places for the fingers round the back.
  const behind = Math.max(0, Math.cos(a - Math.PI * 1.55));
  const wave = 0.9 * behind * Math.sin((along - 0.30) * 38) * (along > 0.3 && along < 0.85 ? 1 : 0);
  across += wave * co; deep += wave * si;
  // Closed over at both ends, inside the plate.
  const close = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - along / 0.05) ** 2)) * Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (1 - along) / 0.05) ** 2));
  return out.set(cr(0) + nx * across * close, cr(1) + ny * across * close, GRIP_Z + deep * close);
}

function grip(side: 1 | -1, along: number, round: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], v = new THREE.Vector3();
  for (let i = 0; i <= along; i++) for (let j = 0; j <= round; j++) {
    // Closer together at the ends, which are the parts that curve.
    const t = i / along, s = t - Math.sin(t * Math.PI * 2) * 0.05;
    gripSurface(s, j / round, v);
    pos.push(v.x * side, v.y, v.z); uv.push(...gripUV(s, j / round));
  }
  const row = round + 1;
  for (let i = 0; i < along; i++) for (let j = 0; j < round; j++) {
    const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
    if (side > 0) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // The seam of the mesh is on the outside, where both edges have the same place: give them one normal.
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= along; i++) {
    const a = i * row, b = a + round;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

export interface WheelShapes {
  /** The wheel, less what moves on it. */
  body: THREE.BufferGeometry;
  /** Shift paddles, the driver's left and right, about their own hinges. */
  paddles: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** The screen's glass and the lenses of the lights. */
  lit: THREE.BufferGeometry;
}
export function buildWheelShapes(detail: WheelDetail): WheelShapes {
  const f = FINE[detail], kit = new Kit();

  // ---- the plate: a frame that runs through the middle of both grips, open between them and the middle
  const plate = rounded(whole([[78, -85, 16], [104, -79, 14], [119, -52, 24], [125, -10, 40], [125, 24, 40], [119, 62, 16], [114, 82, 11], [80, 83, 10], [58, 78.5, 16]]));
  const hole: [number, number, number][] = [[85, -8, 6], [81, -48, 9], [92, -62, 8], [108, -46, 14], [114, -8, 30], [113, 26, 26], [106, 50, 12], [88, 49, 8], [84.5, 26, 8]];
  plate.holes.push(rounded(hole, new THREE.Path()) as THREE.Path, rounded(mirrored(hole), new THREE.Path()) as THREE.Path);
  kit.add(slab(plate, -9, 0, 1.6, f), 'edge', true);

  // ---- behind it: the box the electronics are in, the boss and the quick release
  const shell = rounded(whole([[60, -70, 16], [76, -50, 16], [77, 30, 18], [64, 70, 16]]));
  kit.add(slab(shell, -33, -8, 5, f), (x, y, z) => weaveUV(x + z, y - z));
  kit.add(turned([[0, -20], [29, -20], [31, -18], [31, -7], [28, -5], [28, 0], [0, 0]], f.knob, 0, 4, -36), 'dark');
  if (detail !== 'low') kit.add(turned([[24, -30], [27, -29], [27, -21], [24, -20]], f.knob, 0, 4, -36), 'metal');

  // ---- the display
  const D = DISPLAY;
  const frame = rounded(block(-D.x, D.bottom, D.x, D.top, 7));
  frame.holes.push(rounded(block(-D.glassX - 1.6, D.glassBottom - 1.6, D.glassX + 1.6, D.glassTop + 1.6, 2.4), new THREE.Path()) as THREE.Path);
  kit.add(slab(frame, -1, 6.5, 1.5, f), 'frame', true);

  // ---- buttons: a turned collar, and a cap with a rounded shoulder and a hollow for the fingertip
  for (const b of BUTTONS) {
    const o = b.r + 2.2, side = swatchFor(b.cap);
    kit.add(turned([[o, -0.5], [o, 1.7], [o - 0.8, 2.6], [b.r + 0.6, 2.6], [b.r + 0.35, 1.2]], f.cap, b.x, b.y, 0), 'collar', false);
    kit.add(turned(detail === 'low'
      ? [[b.r, 0], [b.r, 5], [b.r - 0.9, 6], [0, 5.6]]
      : [[b.r, 0], [b.r, 4.7], [b.r - 0.35, 5.6], [b.r - 1.1, 6], [b.r * 0.55, 5.65], [0, 5.4]], f.cap, b.x, b.y, 0), side, true, 50);
  }

  // ---- rotary knobs: a dial, a skirt, and the bar the fingers turn, with its line
  for (const k of KNOBS) {
    kit.add(turned([[k.dial, -0.5], [k.dial, 0.7], [k.dial - 0.5, 1.2], [0, 1.2]], f.knob, k.x, k.y, 0), 'frame', true);
    kit.add(turned([[k.r, 1], [k.r, 4.2], [k.r - 0.9, 5.4], [0, 5.4]], f.knob, k.x, k.y, 0), 'knob', true, 40);
    const bar = rounded([[-3.3, -k.r * 0.86, 2.6], [3.3, -k.r * 0.86, 2.6], [2.6, k.r * 0.7, 2.2], [0, k.r + 1.2, 1.6], [-2.6, k.r * 0.7, 2.2]]);
    const g = slab(bar, 4.6, 14.5, 1.1, f).rotateZ(-k.set * Math.PI / 180).translate(k.x, k.y, 0);
    kit.add(g, 'knob', true, 40);
  }

  // ---- thumb rollers, knurled, on a stub that comes out of the plate
  for (const r of ROLLERS) {
    const teeth = f.teeth ? 22 : 10, s = new THREE.Shape();
    for (let i = 0; i < teeth * 2; i++) {
      const a = i / (teeth * 2) * Math.PI * 2, q = f.teeth ? (i % 2 ? r.r : r.r - 0.75) : r.r;
      if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(q, 0);
    }
    s.closePath();
    const out = Math.sign(r.x);
    kit.add(slab(s, -r.len / 2, r.len / 2, 0.9, f).rotateY(Math.PI / 2).translate(r.x, r.y, -3), 'collar', false, 20);
    kit.add(new THREE.CylinderGeometry(r.r * 0.62, r.r * 0.62, r.len + 7, f.cap).rotateZ(Math.PI / 2).translate(r.x - out * 1.5, r.y, -3), 'dark');
  }

  if (detail !== 'low') for (const [x, y] of BOLTS) kit.add(turned([[2.4, -0.4], [2.4, 0.5], [1.7, 1.2], [0, 1.2]], 10, x, y, 0), 'dark', true);

  // ---- clutch paddles, low down behind, one for each hand
  for (const s of [1, -1] as const) {
    const lever = rounded(([[30, -22, 5], [40, -36, 6], [86, -50, 7], [100, -46, 8], [101, -30, 8], [84, -24, 8]] as const).map(([x, y, r]) => [x * s, y, r] as [number, number, number]));
    kit.add(slab(lever, -46, -42.4, 1.2, f), (x, y) => weaveUV(x, y));
  }
  for (const s of [1, -1] as const) kit.take(grip(s, f.along, f.round));

  // ---- shift paddles: a blade that curls back towards the fingers at its end
  const paddle = (s: 1 | -1): THREE.BufferGeometry => {
    const h = PADDLE_HINGE;
    const blade = rounded(([[-4, -17, 5], [30, -20, 8], [66, -22, 11], [73, 2, 14], [66, 27, 11], [30, 22, 8], [-4, 16, 5]] as const).map(([x, y, r]) => [x * s, y, r] as [number, number, number]));
    const g = slab(blade, -1.8, 1.8, 1.1, { bevel: f.bevel, corner: Math.max(3, f.corner) });
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const q = Math.max(0, Math.abs(p.getX(i)) - 34) / 40; p.setZ(i, p.getZ(i) + 7 * q * q); }
    return new Kit().add(g, (x, y) => weaveUV(x + h.x * s, y + h.y)).done();
  };

  // ---- the glass, and a lens for each light
  const lit: THREE.BufferGeometry[] = [];
  {
    const g = new THREE.PlaneGeometry(D.glassX * 2, D.glassTop - D.glassBottom).translate(0, (D.glassTop + D.glassBottom) / 2, 4.6);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ...screenUV(uv.getX(i), uv.getY(i)));
    lit.push(g.toNonIndexed());
    const seg = detail === 'high' ? 12 : 8, rings = detail === 'high' ? 3 : 2;
    [...SHIFT_LIGHTS, ...FLAG_LIGHTS].forEach((l, i) => {
      const g2 = new THREE.SphereGeometry(l.r, seg, rings, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
      const p = g2.attributes.position as THREE.BufferAttribute, uv2 = g2.attributes.uv as THREE.BufferAttribute;
      for (let j = 0; j < p.count; j++) uv2.setXY(j, ...lampUV(i, p.getX(j) / l.r / 2 + 0.5, p.getY(j) / l.r / 2 + 0.5));
      g2.scale(1, 1, 0.6).translate(l.x, l.y, 6.3);
      lit.push(g2.toNonIndexed());
    });
  }
  const kitLit = new Kit();
  for (const g of lit) kitLit.take(g);

  return { body: kit.done(), paddles: [paddle(-1), paddle(1)], lit: kitLit.done() };
}

/** The wheel's one material. */
export function wheelMaterial(detail: WheelDetail, trim: number): { material: THREE.MeshStandardMaterial; dispose(): void } {
  const sheet = printWheel(FINE[detail].sheet, trim, detail !== 'low');
  const material = new THREE.MeshStandardMaterial({
    map: sheet.map, roughnessMap: sheet.orm, metalnessMap: sheet.orm, roughness: 1, metalness: 1,
    // Down in the tub it sees a slot of sky and not all of it.
    envMapIntensity: 0.55,
  });
  if (sheet.relief) { material.normalMap = sheet.relief; material.normalScale.set(0.9, 0.9); }
  return { material, dispose: () => { material.dispose(); sheet.map.dispose(); sheet.orm.dispose(); sheet.relief?.dispose(); } };
}

/** Something that is not the wheel but is made of the same stuff, in the car's own metres. */
export function plainPart(geo: THREE.BufferGeometry, stuff: WheelSwatchName | 'weave'): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set(stuff === 'weave' ? weaveUV(p.getX(i) * 1000, (p.getY(i) + p.getZ(i)) * 1000) : swatch(stuff), i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
