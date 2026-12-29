import * as THREE from 'three';
import { matte } from './Finish';
import type { CircuitLook, SkylineLayer } from '../data/tracks/looks';
import { hash, smooth } from './Relief';

/**
 * Hills and mountains on the horizon.
 *
 * Their shape comes from one square of land that streams have cut
 * (`tools/world/hills.py`), laid round the circuit at whatever size the range
 * wants to be, and lifted from the plain to a crest. The mesh carries what shows
 * against the sky; the same square, read again for every pixel, gives the spurs
 * and gullies between, so that light falls on them as it would on the real slope.
 * Woods grow up to a line, rock stands out where it is steep, snow stays where
 * it is not.
 */

export interface HillSheet { height: Uint8ClampedArray; size: number; slopes: THREE.Texture }

/** How far below the circuit the foot of a range goes. */
const FOOT_M = 34;
/** The slope of the square in its own measure that a full tilt in the picture stands for. */
const TILT = 0.36;

function wave(t: number, seed: number, wrap: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return hash(i % wrap, seed, 11) * (1 - u) + hash((i + 1) % wrap, seed, 11) * u;
}

export function buildRanges(
  look: CircuitLook, sheet: HillSheet, quality: 'low' | 'high', centre: THREE.Vector3, night: boolean, follow: number,
): THREE.Mesh | null {
  const layers = look.skyline.filter((l) => l.kind === 'ridge');
  if (layers.length === 0) return null;
  const pos: number[] = [], col: number[] = [], cap: number[] = [], haze: number[] = [], lean: number[] = [], uv: number[] = [], tall: number[] = [], index: number[] = [];
  const N = sheet.size, H = sheet.height;
  const at = (u: number, v: number): number => {
    const x = (((u % 1) + 1) % 1) * N - 0.5, y = (((v % 1) + 1) % 1) * N - 0.5;
    const i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j;
    const g = (a: number, b: number): number => H[((((j + b) % N) + N) % N * N + (((i + a) % N) + N) % N) * 4];
    return ((g(0, 0) * (1 - p) + g(1, 0) * p) * (1 - q) + (g(0, 1) * (1 - p) + g(1, 1) * p) * q) / 255;
  };
  const one = (l: SkylineLayer): void => {
    const span = ((l.to - l.from + 360) % 360 || 360) * (Math.PI / 180), from = (l.from * Math.PI) / 180, closed = span > 6.28;
    const n = Math.max(40, Math.round(((quality === 'low' ? 260 : 640) * span) / 6.283)), rows = quality === 'low' ? 10 : 22;
    const seed = l.seed ?? 1, rough = l.rough ?? 0.5;
    const flat = 0.72 - rough * 0.5, wide = Math.max(1500, l.height * 2.4), shift = hash(seed, 3, 5);
    const front = l.height * 1.7 + 260, back = l.height * 0.7 + 120, r0 = l.dist - front;
    const base = new THREE.Color(l.colour), top = new THREE.Color(l.cap?.colour ?? l.colour), dim = night ? 0.07 : 1;
    // How high the range would be here if it were smooth.
    const crest = (a: number, t: number): number => {
      const turn = a / 6.283185, k = 0.66 + 0.34 * wave(turn * 9, seed, 9) + (wave(turn * 23, seed + 2, 23) - 0.5) * 0.3 * rough;
      return k * (closed ? 1 : smooth(Math.min(t, 1 - t) / 0.12));
    };
    const rise = (r: number): number => smooth((r - r0) / front) ** 1.15;
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = from + t * span, around = ((a % 6.283185) + 6.283185) % 6.283185, k = crest(around, t);
      for (let j = 0; j <= rows; j++) {
        const r = r0 + ((front + back) * j) / rows, x = Math.sin(a) * r, z = -Math.cos(a) * r;
        const u = x / wide + shift, v = z / wide + shift * 1.7, e = rise(r);
        const high = l.height * k * e, land = at(u, v);
        const y = high * (flat + (1 - flat) * land * 1.25) - FOOT_M * (1 - e);
        pos.push(x, y, z);
        // The lie of the whole slope, away from the circuit, and how much of the square's own slope to add.
        const dr = (l.height * k * (rise(r + 4) - rise(r - 4))) / 8 * (flat + (1 - flat) * land);
        lean.push(Math.sin(a) * dr, -Math.cos(a) * dr, (high * (1 - flat) * 1.25) / wide / TILT);
        uv.push(u, v);
        tall.push(y);
        col.push(base.r * dim, base.g * dim, base.b * dim);
        cap.push(top.r * dim, top.g * dim, top.b * dim, l.cap ? y / l.height - l.cap.above : -1);
        haze.push((l.haze ?? 700) * (0.92 - 0.38 * Math.min(1, y / l.height)));
        if (i < n && j < rows) {
          const o = first + i * (rows + 1) + j;
          index.push(o, o + rows + 1, o + 1, o + 1, o + rows + 1, o + rows + 2);
        }
      }
    }
  };
  // Furthest first, so that nearer hills simply cover them.
  for (const l of [...layers].sort((a, b) => b.dist - a.dist)) one(l);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 4));
  geo.setAttribute('aHaze', new THREE.Float32BufferAttribute(haze, 1));
  geo.setAttribute('aLean', new THREE.Float32BufferAttribute(lean, 3));
  geo.setAttribute('aSquare', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aTall', new THREE.Float32BufferAttribute(tall, 1));
  geo.setIndex(index);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uSlopes = { value: sheet.slopes };
    s.uniforms.uNight = { value: night ? 1 : 0 };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHaze; attribute vec4 aCap; attribute vec3 aLean; attribute vec2 aSquare; attribute float aTall; varying float vTall; varying vec4 vCap; varying vec3 vLean; varying vec2 vSquare;')
      .replace('#include <fog_vertex>', '#ifdef USE_FOG\nvFogDepth = aHaze;\n#endif\nvCap = aCap; vLean = aLean; vSquare = aSquare; vTall = aTall;');
    s.fragmentShader = matte(s.fragmentShader)
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSlopes; uniform float uNight; varying float vTall; varying vec4 vCap; varying vec3 vLean; varying vec2 vSquare; vec3 gSlope = vec3(0.0, 1.0, 0.0);')
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec3 land = texture2D(uSlopes, vSquare).xyz, grain = texture2D(uSlopes, vSquare * 7.0 + 0.31).xyz, wide = texture2D(uSlopes, vSquare.yx * 0.63 + 0.17).xyz;
        float leaf = texture2D(uSlopes, vSquare * 26.0 + 0.57).z;
        vec2 tip = land.xy * 2.0 - 1.0;
        tip /= sqrt(max(0.06, 1.0 - dot(tip, tip)));
        vec2 fine = (grain.xy * 2.0 - 1.0) * 0.32;
        // Trees fill the small gullies in: a wooded slope is rounder than the ground under it.
        gSlope = normalize(vec3(-vLean.xy + tip * vLean.z * 0.5 + fine * min(1.0, vLean.z + 0.15), 1.0).xzy);
        float steep = 1.0 - gSlope.y, gully = land.z;
        // Woods, crown by crown, and meadows on the easy ground.
        // A wood ends at a line, and is darker than grass by half: without that a mountain is a green cloth.
        vec3 wood = diffuseColor.rgb * mix(vec3(0.24, 0.31, 0.27), vec3(0.42, 0.45, 0.3), smoothstep(0.4, 0.62, wide.z * 0.6 + grain.z * 0.4)) * (0.35 + 1.3 * leaf) * (0.7 + 0.6 * grain.z);
        // Fields lie at the foot of it. Let up along the crests, they were pale lines that made it cloth again.
        float open = smoothstep(0.49, 0.53, wide.z * 0.56 + grain.z * 0.36 + (leaf - 0.5) * 0.16 + 0.06) * smoothstep(0.34, 0.14, steep) * smoothstep(150.0, 60.0, vTall + (wide.z - 0.5) * 90.0);
        wood = mix(wood, diffuseColor.rgb * vec3(1.35, 1.22, 0.92) * (0.85 + 0.3 * leaf), open);
        if (vCap.a > -0.9) {
          float snow = smoothstep(0.55, 0.75, vCap.g / (1.0 - 0.93 * uNight));
          float up = vCap.a + (grain.z - 0.5) * 0.12 + (gully - 0.5) * 0.12 + (wide.z - 0.5) * 0.3;
          vec3 stone = mix(vCap.rgb, vec3(0.13, 0.125, 0.12) * (1.0 - 0.93 * uNight), snow) * (0.72 + 0.56 * leaf) * (0.86 + 0.28 * grain.z);
          // Scrub keeps to the gullies and thins out on the way up.
          wood = mix(wood, stone, smoothstep(-0.34, 0.12, up + (steep - 0.3) * 0.5));
          wood = mix(wood, vCap.rgb, snow * smoothstep(-0.05, 0.12, up) * smoothstep(0.92, 0.34, steep));
        }
        diffuseColor.rgb = wood * (0.78 + 0.22 * smoothstep(0.1, 0.62, gully));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * gSlope);')
      // Miles of air are bluer than the haze over the next field.
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        float air = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        vec3 blue = mix(fogColor, vec3(0.5, 0.64, 0.8) * (0.25 + 0.75 * dot(fogColor, vec3(0.333))), 0.62 * (1.0 - uNight));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, blue, air);
      #endif`);
  };
  mat.customProgramCacheKey = () => 'ranges';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ranges';
  // Behind everything, so last: what a house hides is never worked out.
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements;
    mesh.matrixWorld.makeTranslation(centre.x + (e[12] - centre.x) * follow, centre.y, centre.z + (e[14] - centre.z) * follow);
  };
  return mesh;
}
