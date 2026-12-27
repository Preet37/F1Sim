import * as THREE from 'three';
import type { CircuitLook, SkylineLayer } from '../data/tracks/looks';
import { hash, smooth } from './Relief';

/**
 * What stands on the horizon: mountains, wooded hills, a city.
 *
 * One mesh and one draw call for the whole ring. It stands closer than the real
 * thing would, inside the far plane, so each point carries the distance it
 * should look through the haze, and the ring follows the camera part of the way
 * so that it slides past as slowly as something far off.
 */

/** Share of the camera's movement the ring follows. */
export const FOLLOW = 0.62;
/** How far below the circuit the foot of the ring goes. */
const FOOT_M = 60;

/** Noise along one line, in 0..1. */
function wave(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return hash(i, seed, 11) * (1 - u) + hash(i + 1, seed, 11) * u;
}

class Ring {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly haze: number[] = [];
  /** Metres along and up a wall, for windows. Negative where there are none. */
  readonly wall: number[] = [];
  readonly nor: number[] = [];

  tri(p: readonly number[][], c: readonly THREE.Color[], h: readonly number[], w?: readonly number[][], n?: readonly THREE.Vector3[]): void {
    const flat = n ?? Array(3).fill(new THREE.Vector3().crossVectors(
      new THREE.Vector3(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]),
      new THREE.Vector3(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])).normalize());
    for (let i = 0; i < 3; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.col.push(c[i].r, c[i].g, c[i].b);
      this.haze.push(h[i]);
      this.nor.push(flat[i].x, flat[i].y, flat[i].z);
      this.wall.push(w ? w[i][0] : -9, w ? w[i][1] : -9);
    }
  }
}

function addRidge(ring: Ring, l: SkylineLayer, columns: number, dim: number): void {
  const span = ((l.to - l.from + 360) % 360 || 360) * (Math.PI / 180);
  const from = (l.from * Math.PI) / 180;
  const closed = span > 6.28;
  const n = Math.max(24, Math.round((columns * span) / 6.283));
  const rows = 7, seed = l.seed ?? 1, rough = l.rough ?? 0.5;
  const base = new THREE.Color(l.colour), cap = new THREE.Color(l.cap?.colour ?? l.colour);
  const grid: { p: number[]; c: THREE.Color; h: number }[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = from + t * span;
    // Whole numbers of lumps round a closed ring, so that its ends meet.
    const turn = closed ? (i % n) / n : t * (span / 6.283);
    const k = (f: number, o: number): number => {
      const v = turn * f;
      return closed ? wave(v % f, seed + o) * (1 - smooth((v / f - 0.94) / 0.06)) + wave(0, seed + o) * smooth((v / f - 0.94) / 0.06) : wave(v, seed + o);
    };
    const jag = 1 - Math.abs(2 * k(34, 3) - 1);
    let crest = 0.42 + 0.58 * k(9, 1);
    crest = crest * (1 - rough * 0.55) + (k(21, 2) * 0.5 + jag * 0.5) * rough * 0.62 + (k(90, 4) - 0.5) * 0.09 * rough;
    // The ends run down into the plain.
    if (!closed) crest *= smooth(Math.min(t, 1 - t) / 0.12);
    const col: { p: number[]; c: THREE.Color; h: number }[] = [];
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const fold = (hash(i, j, seed) - 0.5) * (j === rows ? 0 : 1);
      const y = -FOOT_M + (crest * l.height + FOOT_M) * (v + fold * 0.09);
      const r = l.dist + l.height * 1.5 * (v - 1) + (k(26, 5 + j) - 0.5) * l.height * (0.5 + rough) * (1 - v * 0.6) + fold * l.height * 0.12;
      const tone = 0.84 + 0.3 * hash(i, j, seed + 9);
      const c = base.clone();
      if (l.cap) {
        const at = y / l.height + (hash(i, j, seed + 4) - 0.5) * 0.22;
        c.lerp(cap, smooth((at - l.cap.above + 0.08) / 0.16));
      }
      c.multiplyScalar(tone * dim);
      col.push({ p: [Math.sin(a) * r, y, -Math.cos(a) * r], c, h: (l.haze ?? 700) * (1.35 - 0.42 * v) });
    }
    grid.push(col);
  }
  // Lit as slopes and not as facets.
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  const lean = grid.map((col, i) => col.map((_, j) => {
    const w = closed ? (i + 1) % n : Math.min(n, i + 1), e = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
    const P = (q: { p: number[] }): [number, number, number] => [q.p[0], q.p[1], q.p[2]];
    u.set(...P(grid[w][j])).sub(v.set(...P(grid[e][j])));
    const up = new THREE.Vector3(...P(col[Math.min(rows, j + 1)])).sub(v.set(...P(col[Math.max(0, j - 1)])));
    return new THREE.Vector3().crossVectors(up, u).normalize().multiplyScalar(-1);
  }));
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
    for (const t of [[0, 1, 2], [0, 2, 3]]) {
      const q = t.map((k) => grid[at[k][0]][at[k][1]]);
      ring.tri(q.map((x) => x.p), q.map((x) => x.c), q.map((x) => x.h),
        t.map((k) => [-4 - (at[k][0] / n) * span * 40, at[k][1]]), t.map((k) => lean[at[k][0]][at[k][1]]));
    }
  }
}

function addBlocks(ring: Ring, l: SkylineLayer, density: number, dim: number): void {
  const span = ((l.to - l.from + 360) % 360 || 360) * (Math.PI / 180);
  const from = (l.from * Math.PI) / 180, seed = l.seed ?? 1;
  const n = Math.round(((span * l.dist) / 26) * density);
  const colour = new THREE.Color(), wall = new THREE.Color(l.colour);
  for (let i = 0; i < n; i++) {
    const t = (i + hash(i, seed, 1) * 0.9) / n, a = from + t * span;
    // Towns gather: tall in a few places and low between them.
    const heart = Math.pow(wave(t * span * 5, seed), 1.8);
    const one = hash(i, seed, 2);
    const h = l.height * (0.16 + 0.3 * heart + 0.62 * heart * one * one + 0.1 * one);
    const w = 13 + hash(i, seed, 3) * 20 + h * 0.06, d = 12 + hash(i, seed, 4) * 14;
    const r = l.dist + (hash(i, seed, 5) - 0.5) * l.dist * 0.18;
    const cx = Math.sin(a) * r, cz = -Math.cos(a) * r, yaw = a + (hash(i, seed, 6) - 0.5) * 0.9;
    const ux = Math.cos(yaw), uz = Math.sin(yaw), vx = Math.sin(yaw), vz = -Math.cos(yaw);
    const at = (u: number, v: number, y: number): number[] => [cx + ux * u + vx * v, y, cz + uz * u + vz * v];
    const hue = (hash(i, seed, 7) - 0.5) * 0.05;
    colour.copy(wall).offsetHSL(hue, (hash(i, seed, 8) - 0.5) * 0.14, (hash(i, seed, 9) - 0.5) * 0.2).multiplyScalar(dim);
    const haze = l.haze ?? 700, off = Math.floor(hash(i, seed, 10) * 400) * 3;
    const face = (p0: number[], p1: number[], len: number, shade: number): void => {
      const c = colour.clone().multiplyScalar(shade);
      const q0 = [p0[0], h, p0[2]], q1 = [p1[0], h, p1[2]];
      const w0 = [off, 0], w1 = [off + len, 0], w2 = [off + len, h + FOOT_M], w3 = [off, h + FOOT_M];
      ring.tri([p0, p1, q1], [c, c, c], [haze, haze, haze], [w0, w1, w2]);
      ring.tri([p0, q1, q0], [c, c, c], [haze, haze, haze], [w0, w2, w3]);
    };
    const A = at(-w / 2, -d / 2, -FOOT_M), B = at(w / 2, -d / 2, -FOOT_M), C = at(w / 2, d / 2, -FOOT_M), D = at(-w / 2, d / 2, -FOOT_M);
    face(A, B, w, 1); face(B, C, d, 0.9); face(D, A, d, 0.95);
    const top = colour.clone().multiplyScalar(1.08);
    const up = [A, B, C, D].map((p) => [p[0], h, p[2]]);
    ring.tri([up[0], up[1], up[2]], [top, top, top], [haze, haze, haze]);
    ring.tri([up[0], up[2], up[3]], [top, top, top], [haze, haze, haze]);
  }
}

export function buildHorizon(look: CircuitLook, quality: 'low' | 'high', centre: THREE.Vector3, night: boolean, ridges = true): THREE.Mesh | null {
  const layers = look.skyline.filter((l) => ridges || l.kind !== 'ridge');
  if (layers.length === 0) return null;
  const ring = new Ring();
  for (const l of layers) {
    if (l.kind === 'ridge') addRidge(ring, l, quality === 'low' ? 130 : 260, night ? 0.07 : 1);
    else addBlocks(ring, l, quality === 'low' ? 0.7 : 1.15, night ? 0.09 : 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(ring.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(ring.col, 3));
  geo.setAttribute('aHaze', new THREE.Float32BufferAttribute(ring.haze, 1));
  geo.setAttribute('aWall', new THREE.Float32BufferAttribute(ring.wall, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(ring.nor, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = { value: night ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHaze; attribute vec2 aWall; varying vec2 vWall;')
      .replace('#include <fog_vertex>', '#ifdef USE_FOG\nvFogDepth = aHaze;\n#endif\nvWall = aWall;');
    // Miles of air are bluer than the haze over the next field.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        float air = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        vec3 blue = mix(fogColor, vec3(0.5, 0.64, 0.8) * (0.25 + 0.75 * dot(fogColor, vec3(0.333))), vWall.x < -1.0 ? 0.62 * (1.0 - uNight) : 0.2 * (1.0 - uNight));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, blue, air);
      #endif`)
      .replace('#include <common>', '#include <common>\nvarying vec2 vWall; uniform float uNight; float lamp = 0.0;')
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        if (vWall.x > -1.0) {
          vec2 cell = vWall / vec2(3.4, 3.2);
          vec2 id = floor(cell), f = fract(cell);
          float far = clamp(max(fwidth(cell.x), fwidth(cell.y)) * 0.9, 0.0, 1.0);
          float pane = step(0.2, f.x) * step(f.x, 0.82) * step(0.3, f.y) * step(f.y, 0.8);
          diffuseColor.rgb *= 1.0 - 0.42 * mix(pane, 0.3, far) * (1.0 - uNight);
          float on = step(0.6, fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5));
          lamp = mix(pane * on, 0.13, far) * uNight;
        } else {
          // Gullies and stands of trees, too fine to model.
          vec2 q = vWall * vec2(3.0, 1.6);
          vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
          #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5)
          float n = mix(mix(H(vec2(0.0)), H(vec2(1.0, 0.0)), f.x), mix(H(vec2(0.0, 1.0)), H(vec2(1.0)), f.x), f.y);
          diffuseColor.rgb *= 0.78 + 0.44 * n;
        }`)
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.0, 0.7, 0.38), vec3(0.8, 0.9, 1.0), step(0.7, fract(floor(vWall.x / 40.0) * 0.37))) * lamp * 1.6;');
  };
  mat.customProgramCacheKey = () => 'horizon';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'horizon';
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements;
    mesh.matrixWorld.makeTranslation(
      centre.x + (e[12] - centre.x) * FOLLOW, centre.y, centre.z + (e[14] - centre.z) * FOLLOW);
  };
  return mesh;
}
