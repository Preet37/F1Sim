import * as THREE from 'three';
import type { Figure } from './figure';

/**
 * The shape of the helmet, made to fit the head and the neck it is on.
 *
 * The one in the files was an open bowl: from below one looked into it, and at
 * the back its edge and the neck were in the same place. This one is as wide as
 * the head needs, stands off the neck all the way round, and is shut below by a
 * thick roll that lies against the hood. Its picture is laid out as before, see
 * `lid.ts`: bearing across, height up, and the lining along the bottom.
 */

export const LINING = 0.06;
/** Up the shell, in metres from the middle of the head. */
export const heightOf = (up: number): number => -0.140 + 0.268 * Math.sin(Math.PI / 2 * up);
const step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Metres inside the opening for the eyes, less than nothing outside it. `wide` is the bearing either way. */
export function opening(wide: number, y: number): number {
  const top = 0.046 - 0.012 * step(0.5, 1.3, wide), low = -0.040 + 0.012 * step(0.4, 1.3, wide), r = 0.020;
  const x = (wide - 1.34) * 0.135 + r, h = (top - low) / 2, z = Math.abs(y - (top + low) / 2) - h + r; return r - Math.hypot(Math.max(x, 0), Math.max(z, 0)) - Math.min(Math.max(x, z), 0);
}

const ROUND = 96, UP = 40;
type P3 = [number, number, number];

function shell(turn: number, up: number): P3 {
  const y = heightOf(up), high = Math.max(y, 0) / 0.128, down = Math.max(-y, 0) / 0.14, sn = Math.sin(turn), cs = Math.cos(turn), front = Math.max(0, cs), back = Math.max(0, -cs), wide = Math.abs(turn);
  const size = Math.max(0, 1 - Math.min(1, high) ** 2.3) ** (1 / 2.12), sq = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / 2.2), side = 1 - 0.19 * down ** 1.8, tail = 1 - 0.23 * down ** 1.6;
  const q: P3 = [0.1245 * sq(sn) * size * side, y, (cs > 0 ? 0.146 * side : 0.150 * tail) * sq(cs) * size];
  q[2] += 0.026 * front ** 2 * step(0, 0.75, down) - 0.010 * front * high ** 2;
  const out = -0.0014 * step(-0.001, 0.003, opening(wide, y)) + 0.0024 * Math.exp(-(((y - 0.058) / 0.005) ** 2)) * step(1.25, 0.9, wide) - 0.004 * Math.exp(-(((y + 0.092) / 0.010) ** 2)) * step(1.1, 0.5, wide) + 0.008 * Math.exp(-(((y - 0.072) / 0.014) ** 2)) * step(2.2, 2.9, wide);
  q[0] += sn * out; q[2] += cs * out;
  // The edge is lower at the chin, and higher at the back, where the neck is when somebody looks up.
  q[1] += (0.031 * back ** 1.5 - 0.004 * front ** 2) * step(0.6, 1, down); return q;
}

/** The hood inside it, round the neck: middle and half its size, ahead and across, from the middle of the head. */
const NECK = { z: -0.012, ahead: 0.096, across: 0.081 };
/** And well inside the hood, so that nobody looks past it. */
const UNDER = { z: -0.004, ahead: 0.074, across: 0.058 };
/** From the edge inwards: how far towards the hood, how much higher, and how much of it goes with the neck. */
const ROLL: [number, number, number][] = [[0.03, -0.0035, 0], [0.12, -0.0060, 0], [0.30, -0.0055, 0], [0.52, 0.0005, 0], [0.72, 0.0085, 0.1], [0.92, 0.0190, 0.2], [1, 0.0400, 0.35]];

function built(mid: THREE.Vector3, head: number, neck: number): THREE.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [], bone: number[] = [], share: number[] = [], row = ROUND + 1;
  const ring = (point: (turn: number) => P3, v: number, soft: number): void => { for (let i = 0; i <= ROUND; i++) { const u = i / ROUND, q = point(2 * Math.PI * u - Math.PI); at.push(q[0] + mid.x, q[1] + mid.y, q[2] + mid.z); uv.push(u, v); bone.push(head, neck, 0, 0); share.push(1 - soft, soft, 0, 0); } };
  for (let k = ROLL.length - 1; k >= 0; k--) { const [f, up, soft] = ROLL[k], n = f < 1 ? NECK : UNDER; ring((turn) => { const e = shell(turn, 0); return [e[0] + (n.across * Math.sin(turn) - e[0]) * f, e[1] + up, e[2] + (n.z + n.ahead * Math.cos(turn) - e[2]) * f]; }, LINING * 0.5 * (1 - k / ROLL.length), soft); }
  // Closer together where the eyes are, for a clean edge there.
  const rows = [...Array.from({ length: UP }, (_, i) => i / (UP - 1)), 0.379, 0.392, 0.405, 0.655, 0.668, 0.681].sort((a, b) => a - b); for (const up of rows) ring((turn) => shell(turn, up), LINING + (1 - LINING) * up, 0);
  const n = ROLL.length + rows.length; for (let j = 0; j + 1 < n; j++) for (let i = 0; i < ROUND; i++) { const a = j * row + i, b = a + row; index.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(share, 4)); g.setIndex(index); g.computeVertexNormals();
  // The two edges at the back are one, and the top is one point.
  const m = g.getAttribute('normal'), v = new THREE.Vector3(), w = new THREE.Vector3(); for (let j = 0; j < n; j++) { v.fromBufferAttribute(m, j * row).add(w.fromBufferAttribute(m, j * row + ROUND)).normalize(); m.setXYZ(j * row, v.x, v.y, v.z); m.setXYZ(j * row + ROUND, v.x, v.y, v.z); } for (let i = 0; i <= ROUND; i++) m.setXYZ((n - 1) * row + i, 0, 1, 0);
  return g;
}

/** Puts the helmet that fits on somebody who wears one, once. */
export function fitted(f: Figure): Figure {
  const lid = f.parts.get('lid'); if (!lid || lid.geometry.userData.fits) return f;
  const g = lid.geometry, box = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute), uv = g.getAttribute('uv'), at = g.getAttribute('position'), names = f.header.bones.map((b) => b[0]);
  // The middle of the old one is under the point on top, seen from the side.
  let z = 0; for (let i = 0; i < uv.count; i++) if (uv.getY(i) > 0.999 && Math.abs(uv.getX(i) - 0.25) < 0.01) z = at.getZ(i);
  const fit = built(new THREE.Vector3(0, box.max.y - 0.128, z), names.indexOf('head'), names.indexOf('neck')); fit.userData.fits = true; g.dispose();
  f.parts.set('lid', { geometry: fit, shapes: [], tris: fit.index!.count / 3 }); return f;
}
