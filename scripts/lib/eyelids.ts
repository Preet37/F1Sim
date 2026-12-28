/**
 * What a camera sees of an eye while it shuts: the same sums as the vertex shaders of skin and eyes in
 * `src/story/people/skin.ts`, drawn into a small picture of depths.
 */
import * as THREE from 'three';
import { Body } from '../../src/story/people/body';
import { lids } from '../../src/story/people/face';
import type { Figure } from '../../src/story/people/figure';
import { MOST, SHAPES, TEMPERS, type Shape } from '../../src/story/people/moods';
import type { Mood } from '../../src/story/types';

/** Pixels of a quarter of a millimetre, over an eye and the skin round it. */
const PX = 0.00025, W = 136, H = 104;
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Seen {
  /** Pixels of the ball, of the lid, and of neither: a hole into the head. */
  ball: number; lid: number; hole: number;
  /** Pixels of skin with ball both above and below them: an eye that comes through a lid. */
  through: number;
  /** How far the lid that is seen goes into the ball, in metres. */
  into: number;
  /** Most that the light on the lid turns away from the surface it is on, and share of it that turns sharply from one pixel to the next. */
  bent: number; rough: number;
}

/** The shapes of a face in a mood, `shut` of the way through a blink. */
export function blinking(mood: Mood, shut: number): Record<Shape, number> {
  const T = TEMPERS[mood], n = Object.fromEntries(SHAPES.map((s) => [s, Math.min(T.face[s] ?? 0, MOST[s] ?? 1)])) as Record<Shape, number>; lids(n, T.lids, T.lids, shut); return n;
}

/** Corners of the triangles that have one near the eye. */
function near(index: ArrayLike<number>, p: ArrayLike<number>, c: THREE.Vector3): number[] {
  const out: number[] = [], by = (i: number): boolean => Math.abs(p[i * 3] - c.x) < 0.045 && Math.abs(p[i * 3 + 1] - c.y) < 0.045 && p[i * 3 + 2] > c.z - 0.010;
  for (let t = 0; t < index.length; t += 3) if (by(index[t]) || by(index[t + 1]) || by(index[t + 2])) out.push(index[t], index[t + 1], index[t + 2]);
  return out;
}

/** One eye of somebody, left or right, to look at from `yaw` with the shapes of their face at `n`. */
export function eyeOf(f: Figure, side: 0 | 1): (n: Record<Shape, number>, yaw: number) => Seen {
  const c = new Body(f.header.bones).standing(side ? 'eyeR' : 'eyeL').clone(), r = f.header.eyes.r, out = r + 0.0003, [up, low] = f.header.eyes.lids[side];
  const head = f.parts.get('head')!, g = head.geometry, rest = g.getAttribute('position').array, bare = g.getAttribute('normal'), extra = g.getAttribute('extra'), skin = near(g.index!.array, rest, c), used = [...new Set(skin)];
  const eye = f.parts.get('eyes')!.geometry, b = eye.getAttribute('position').array, globe = near(eye.index!.array, b, c), slid = g.morphAttributes.position![head.shapes.indexOf(side ? 'blinkR' : 'blinkL')].array;
  const p = new Float32Array(rest.length), nor = new Float32Array(rest.length), o = new Float32Array(b.length), depth = new Float32Array(W * H), what = new Uint8Array(W * H), normal = new Float32Array(W * H * 3), far = new Float32Array(W * H), bend = new Float32Array(W * H);
  // What lies behind the eye slides too, and is no lid.
  const slides = (i: number): boolean => (extra?.getZ(i) ?? 0) < 0.5 && Math.hypot(slid[i * 3], slid[i * 3 + 1], slid[i * 3 + 2]) > 0.0015, lid = skin.map(slides);

  const draw = (idx: readonly number[], q: Float32Array, cy: number, sy: number, isSkin: boolean): void => {
    for (let t = 0; t < idx.length; t += 3) {
      const A = idx[t] * 3, B = idx[t + 1] * 3, C = idx[t + 2] * 3;
      const ax = (q[A] * cy - q[A + 2] * sy) / PX + W / 2, bx = (q[B] * cy - q[B + 2] * sy) / PX + W / 2, cx = (q[C] * cy - q[C + 2] * sy) / PX + W / 2, ay = -q[A + 1] / PX + H / 2, by = -q[B + 1] / PX + H / 2, ey = -q[C + 1] / PX + H / 2;
      const area = (bx - ax) * (ey - ay) - (cx - ax) * (by - ay); if (area >= 0) continue; // seen from behind, and not drawn
      const az = q[A] * sy + q[A + 2] * cy, bz = q[B] * sy + q[B + 2] * cy, cz = q[C] * sy + q[C + 2] * cy, kind = !isSkin ? 2 : lid[t] && lid[t + 1] && lid[t + 2] ? 3 : 1;
      const x1 = q[B] - q[A], y1 = q[B + 1] - q[A + 1], z1 = q[B + 2] - q[A + 2], x2 = q[C] - q[A], y2 = q[C + 1] - q[A + 1], z2 = q[C + 2] - q[A + 2], gx = y1 * z2 - z1 * y2, gy = z1 * x2 - x1 * z2, gz = x1 * y2 - y1 * x2, gl = Math.hypot(gx, gy, gz);
      for (let j = Math.max(0, Math.ceil(Math.min(ay, by, ey))), jm = Math.min(H - 1, Math.max(ay, by, ey)); j <= jm; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), im = Math.min(W - 1, Math.max(ax, bx, cx)); i <= im; i++) {
        const u = ((bx - i) * (ey - j) - (cx - i) * (by - j)) / area, v = ((cx - i) * (ay - j) - (ax - i) * (ey - j)) / area, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue;
        const at = j * W + i, z = u * az + v * bz + w * cz; if (z <= depth[at]) continue; depth[at] = z; what[at] = kind; if (kind !== 3) continue;
        const nx = u * nor[A] + v * nor[B] + w * nor[C], ny = u * nor[A + 1] + v * nor[B + 1] + w * nor[C + 1], nz = u * nor[A + 2] + v * nor[B + 2] + w * nor[C + 2], l = Math.hypot(nx, ny, nz) || 1;
        normal[at * 3] = nx / l; normal[at * 3 + 1] = ny / l; normal[at * 3 + 2] = nz / l; bend[at] = (nx * gx + ny * gy + nz * gz) / (l * gl);
        far[at] = Math.hypot(u * q[A] + v * q[B] + w * q[C], u * q[A + 1] + v * q[B + 1] + w * q[C + 1], u * q[A + 2] + v * q[B + 2] + w * q[C + 2]);
      }
    }
  };

  return (n, yaw) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), shut = side ? n.blinkR : n.blinkL, on = head.shapes.map((s, k) => [n[s as Shape] ?? 0, g.morphAttributes.position![k].array, g.morphAttributes.normal![k].array] as const).filter(([w]) => w !== 0);
    // The skin, as it is pushed about and kept out of the ball.
    for (const i of used) {
      const e = i * 3; for (let s = 0; s < 3; s++) { let a = rest[e + s] - c.getComponent(s), m = bare.getComponent(i, s); for (const [w, d, k] of on) { a += w * d[e + s]; m += w * k[e + s]; } p[e + s] = a; nor[e + s] = m; }
      const l = Math.hypot(p[e], p[e + 1], p[e + 2]); if (p[e + 2] <= 0 || l > out) continue;
      const k = 1 + (out - l) / l * (1 - (extra ? extra.getZ(i) : 0) * (1 - smooth(0.0115, 0.0135, Math.abs(p[e])))); p[e] *= k; p[e + 1] *= k; p[e + 2] *= k;
    }
    // The ball, drawn back where a lid covers it.
    const top = up + (low - up) * shut + 0.0022 * n.stare, foot = low + 0.0016 * n.squint;
    for (let i = 0; i < b.length; i += 3) { const x = b[i] - c.x, y = b[i + 1] - c.y, z = b[i + 2] - c.z, k = 1 - 0.16 * smooth(0.0008, 0.0050, Math.max(y - top, foot - y) + 0.0035 * smooth(0.0125, 0.0165, Math.abs(x)) + 0.0060 * (1 - smooth(0, 0.0014, top - foot))); o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; }
    depth.fill(-Infinity); what.fill(0); draw(skin, p, cy, sy, true); draw(globe, o, cy, sy, false);

    const seen: Seen = { ball: 0, lid: 0, hole: 0, through: 0, into: 0, bent: 0, rough: 0 }; let sharp = 0, pairs = 0;
    for (let i = 0; i < W; i++) {
      let first = H, last = 0; for (let j = 0; j < H; j++) if (what[j * W + i] === 2) { first = Math.min(first, j); last = j; }
      for (let j = 0; j < H; j++) {
        const at = j * W + i, k = what[at];
        if (k === 0) { if (yaw === 0 && Math.hypot(i - W / 2, j - H / 2) * PX < 0.015) seen.hole++; continue; }
        if (k === 2) seen.ball++; else if (j > first && j < last) seen.through++;
        if (k !== 3) continue;
        seen.lid++; seen.into = Math.max(seen.into, r - far[at]); if (bend[at] < 0.62) seen.bent++;
        for (const next of [at + 1, at + W]) if (what[next] === 3 && Math.abs(depth[next] - depth[at]) < 0.0008) { pairs++; const s = at * 3, e = next * 3; if (normal[s] * normal[e] + normal[s + 1] * normal[e + 1] + normal[s + 2] * normal[e + 2] < 0.99) sharp++; }
      }
    }
    seen.bent /= Math.max(1, seen.lid); seen.rough = sharp / Math.max(1, pairs); return seen;
  };
}
