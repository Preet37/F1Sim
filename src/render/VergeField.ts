import * as THREE from 'three';
import { matte } from './Finish';
import { lumps } from './Relief';

/**
 * What lies beside the road: grass on the verges, loose stones on the gravel.
 * One tuft or one stone, drawn many thousands of times on the GPU.
 *
 * They are scattered over the ground's own quads when the circuit loads, so
 * neither can stand on the road, and are cut into chunks along the lap. Only
 * the few chunks near the camera are ever drawn; the vertex shader turns,
 * sizes, bends and fades each one from a single random number.
 */

const KIND = {
  /** `deep` is how far out from the inner edge is worth filling. */
  grass: { perM2: 9, deep: 7, near: 34, far: 62 },
  /** Those that stand proud of the bed. The bed itself is in the ground's own picture. */
  stone: { perM2: 13, deep: 9, near: 9, far: 24 },
} as const;
const CHUNK_PATCHES = 14;
const BLADES = 6;

/** Ground quads: inner start, inner end, outer end, outer start. */
export type VergePatches = { left: number[]; right: number[]; colour: THREE.Color };

export class VergeField {
  readonly root = new THREE.Group();
  readonly count: number;
  private readonly chunks: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly time = { value: 0 };

  constructor(patches: VergePatches, private readonly kind: keyof typeof KIND) {
    const K = KIND[kind];
    const grass = kind === 'grass';
    this.root.name = kind;
    const base = grass ? tuft() : stone();
    const c = patches.colour;
    this.material = new THREE.MeshStandardMaterial({
      color: c, roughness: 0.9, side: grass ? THREE.DoubleSide : THREE.FrontSide, flatShading: !grass,
    });
    this.material.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', /* glsl */`#include <common>
          attribute vec4 aTuft;
          uniform float uTime;
          varying float vUp;
          varying float vTone;`)
        .replace('#include <begin_vertex>', /* glsl */`
          float r1 = fract(aTuft.w * 17.13);
          float r2 = fract(aTuft.w * 91.7);
          float turn = aTuft.w * 6.2832;
          float grow = 1.0 - smoothstep(${K.near.toFixed(1)}, ${K.far.toFixed(1)}, distance(aTuft.xyz, cameraPosition));
          vec3 transformed = position * vec3(1.0, 0.65 + r1 * 0.8, 1.0) * ${grass ? '(0.85 + r2 * 0.5)' : '(0.42 + r2 * r2 * r2 * 1.0)'};
          transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz;
          transformed.y *= grow;
          vUp = uv.y;
          vTone = r2;
          float sway = sin(uTime * 2.1 + aTuft.x * 0.35 + aTuft.z * 0.23) + 0.5 * sin(uTime * 5.3 + aTuft.w * 40.0);
          ${grass ? '' : 'sway = 0.0;'}
          transformed.xz += vec2(0.8, 0.5) * sway * 0.018 * uv.y * uv.y;
          transformed += aTuft.xyz;`);
      s.fragmentShader = matte(s.fragmentShader)
        .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying float vTone;')
        .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
          diffuseColor.rgb *= ${grass
            ? 'mix(0.6, 1.55, vUp) * mix(vec3(0.85, 0.95, 0.9), vec3(1.25, 1.08, 0.8), vTone)'
            : 'mix(vec3(0.62, 0.62, 0.64), vec3(1.16, 1.1, 1.0), fract(vTone * 7.3)) * mix(vec3(1.05, 0.98, 0.88), vec3(0.95, 1.0, 1.06), fract(vTone * 23.1))'};`)
        // Lit as the ground it stands on, not as a thousand tiny cards.
        .replace('#include <normal_fragment_maps>', grass
          ? '#include <normal_fragment_maps>\nnormal = normalize(vNormal);' : '#include <normal_fragment_maps>');
    };
    this.material.customProgramCacheKey = () => `verge-${kind}`;

    let count = 0;
    let seed = 90210;
    const rand = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (const q of [patches.left, patches.right]) {
      for (let start = 0; start < q.length; start += CHUNK_PATCHES * 12) {
        const out: number[] = [];
        const box = new THREE.Box3();
        const p = new THREE.Vector3();
        for (let o = start; o < Math.min(q.length, start + CHUNK_PATCHES * 12); o += 12) {
          const d = (a: number, b: number): number => Math.hypot(q[o + a] - q[o + b], q[o + a + 2] - q[o + b + 2]);
          const deep = (d(0, 9) + d(3, 6)) / 2;
          if (deep < 0.2) continue;
          const keep = Math.min(1, K.deep / deep);
          const want = ((d(0, 3) + d(9, 6)) / 2) * deep * keep * K.perM2;
          for (let n = Math.floor(want + rand()); n > 0; n--) {
            const u = rand();
            const v = rand() * keep;
            const at = (k: number): number =>
              (q[o + k] * (1 - u) + q[o + 3 + k] * u) * (1 - v) + (q[o + 9 + k] * (1 - u) + q[o + 6 + k] * u) * v;
            p.set(at(0), at(1), at(2));
            // They lie where the last car threw them and the rake left them, in drifts.
            if (!grass && lumps(p.x, p.z, 2.6) * 0.6 + lumps(p.x, p.z, 9) * 0.4 < 0.3 + rand() * 0.36) continue;
            box.expandByPoint(p);
            out.push(p.x, p.y, p.z, rand());
          }
        }
        if (!out.length) continue;
        const geo = new THREE.InstancedBufferGeometry();
        geo.index = base.index;
        for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.getAttribute(k));
        geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(out), 4));
        geo.instanceCount = out.length / 4;
        geo.boundingBox = box;
        geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        geo.boundingSphere.radius += 0.5;
        const m = new THREE.Mesh(geo, this.material);
        m.receiveShadow = true;
        m.visible = false;
        this.chunks.push(m);
        this.root.add(m);
        count += geo.instanceCount;
      }
    }
    this.count = count;
  }

  update(dt: number, eye: THREE.Vector3): void {
    this.time.value = (this.time.value + dt) % 1000;
    for (const m of this.chunks) {
      const s = m.geometry.boundingSphere!;
      m.visible = s.center.distanceTo(eye) < s.radius + KIND[this.kind].far;
    }
  }

  dispose(): void {
    for (const m of this.chunks) m.geometry.dispose();
    this.material.dispose();
    this.root.clear();
  }
}

/** Six leaning blades, wide at the foot and a point at the tip. */
function tuft(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const a = (i / BLADES) * Math.PI * 2 + i * 0.7;
    const x = Math.cos(a), z = Math.sin(a);
    const r = 0.03 + (i % 3) * 0.035;
    const h = 0.1 + ((i * 5) % 4) * 0.02;
    const w = 0.009;
    const v = pos.length / 3;
    const ring = (out: number, y: number, half: number, up: number): void => {
      pos.push(x * out - z * half, y, z * out + x * half, x * out + z * half, y, z * out - x * half);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(0, up, 1, up);
    };
    ring(r, -0.01, w, 0);
    ring(r + 0.018, h * 0.6, w * 0.75, 0.6);
    pos.push(x * (r + 0.065), h, z * (r + 0.065)); nor.push(0, 1, 0); uv.push(0.5, 1);
    idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A lump, half sunk. */
function stone(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(0.02, 0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.25 * Math.sin(x * 310 + z * 130 + 0.6) * Math.cos(y * 250 + 0.4);
    p.setXYZ(i, (x * 0.94 + z * 0.34) * k * 1.3, y * k * 0.75 + 0.004, (z * 0.94 - x * 0.34) * k);
  }
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  return g;
}
