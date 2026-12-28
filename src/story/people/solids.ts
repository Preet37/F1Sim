import * as THREE from 'three';

/**
 * Shapes a hand can close on: each says how far a point is from it, and less
 * than nothing inside. They are the shapes the things are drawn with, so that
 * a finger stops where the thing begins.
 */
export type Solid = (x: number, y: number, z: number) => number;

const over = (x: number): number => (x > 0 ? x : 0);

/** A block with round edges, its middle at `at`. */
export const block = (w: number, h: number, d: number, round = 0, at: readonly [number, number, number] = [0, 0, 0]): Solid => {
  const a = w / 2 - round, b = h / 2 - round, c = d / 2 - round;
  return (x, y, z) => { const p = Math.abs(x - at[0]) - a, q = Math.abs(y - at[1]) - b, r = Math.abs(z - at[2]) - c; return Math.hypot(over(p), over(q), over(r)) + Math.min(0, Math.max(p, q, r)) - round; };
};

/** Turned on a wheel, round y. What is hollow counts as full: no hand goes in there. */
export const wheel = (points: readonly (readonly [number, number])[], size = 1): Solid => {
  const n = points.length - 1, ax: number[] = [], ay: number[] = [], dx: number[] = [], dy: number[] = [], l: number[] = [];
  for (let i = 0; i < n; i++) { ax.push(points[i][0] * size); ay.push(points[i][1] * size); dx.push((points[i + 1][0] - points[i][0]) * size); dy.push((points[i + 1][1] - points[i][1]) * size); l.push(dx[i] * dx[i] + dy[i] * dy[i]); }
  return (x, y, z) => {
    const r = Math.sqrt(x * x + z * z); let near = Infinity, out = 0;
    for (let i = 0; i < n; i++) {
      const p = r - ax[i], q = y - ay[i]; let t = l[i] > 0 ? (p * dx[i] + q * dy[i]) / l[i] : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const e = p - dx[i] * t, f = q - dy[i] * t, d = e * e + f * f; if (d < near) near = d;
      if ((ay[i] <= y) !== (ay[i] + dy[i] <= y)) { const at = ax[i] + dx[i] * (y - ay[i]) / dy[i]; if (at > out) out = at; }
    }
    return r < out ? -Math.sqrt(near) : Math.sqrt(near);
  };
};

/** A bar bent round z in the middle of `at`, wider than high when it has been squeezed. */
export const loop = (at: readonly [number, number, number], radius: number, thick: number, squeeze: readonly [number, number] = [1, 1]): Solid => (x, y, z) => { const p = (x - at[0]) / squeeze[0], q = (y - at[1]) / squeeze[1]; return Math.hypot(Math.hypot(p, q) - radius, z - at[2]) - thick; };

/** A straight bar with round ends. */
export const bar = (a: readonly [number, number, number], b: readonly [number, number, number], thick: number): Solid => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - thick; };
};

/** Paper has no inside. For what must stay on one side of it, everything on the other side is solid: `side` is where it may be, along z. */
export const paper = (w: number, h: number, face: (x: number, y: number) => number, side: 1 | -1): Solid => (x, y, z) => { const p = Math.abs(x) - w / 2, q = Math.abs(y) - h / 2, r = side * (z - face(Math.min(w / 2, Math.max(-w / 2, x)), Math.min(h / 2, Math.max(-h / 2, y)))); return Math.hypot(over(p), over(q), over(r)) + Math.min(0, Math.max(p, q, r)); };

export const both = (...of: Solid[]): Solid => (x, y, z) => { let d = Infinity; for (const s of of) { const e = s(x, y, z); if (e < d) d = e; } return d; };

/** The same thing, turned and put somewhere else. */
export const moved = (s: Solid, m: THREE.Matrix4): Solid => { const e = m.clone().invert().elements; return (x, y, z) => s(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); };
/** Seen in a mirror that stands between left and right. */
export const mirrored = (s: Solid): Solid => (x, y, z) => s(-x, y, z);

/** A skin: points, and the way out at each. How far it is to the surface at the nearest of them, and never more than to the point itself. */
export const skinOf = (p: Float32Array, n: Float32Array): Solid => {
  const at = (x: number, y: number, z: number): number => {
    let best = Infinity, near = 0;
    for (let i = 0; i < p.length; i += 3) { const a = x - p[i], b = y - p[i + 1], c = z - p[i + 2], d = a * a + b * b + c * c; if (d < best) { best = d; near = i; } }
    const off = (x - p[near]) * n[near] + (y - p[near + 1]) * n[near + 1] + (z - p[near + 2]) * n[near + 2], far = Math.sqrt(best);
    // Past the edge of a small piece of skin the plane goes on for ever, and the skin does not.
    return off < 0 ? off : far > 0.02 ? far * 0.7 : Math.max(off, far * 0.35);
  };
  // Asked for the same places again and again: worked out once on a grid of four millimetres, where it is needed.
  const G = 0.004, N = 128, known = new Map<number, number>(), knot = (i: number, j: number, k: number): number => { const key = ((i + N) * 512 + j + N) * 512 + k + N; let d = known.get(key); if (d === undefined) known.set(key, d = at(i * G, j * G, k * G)); return d; };
  return (x, y, z) => {
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 0.4) return at(x, y, z);
    const i = Math.floor(x / G), j = Math.floor(y / G), k = Math.floor(z / G), a = x / G - i, b = y / G - j, c = z / G - k, line = (q: number, r: number): number => knot(i, q, r) * (1 - a) + knot(i + 1, q, r) * a;
    return (line(j, k) * (1 - b) + line(j + 1, k) * b) * (1 - c) + (line(j, k + 1) * (1 - b) + line(j + 1, k + 1) * b) * c;
  };
};
