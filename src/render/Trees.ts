import * as THREE from 'three';
import { matte } from './Finish';

/**
 * Trees made from scans.
 *
 * `tools/world/trees.mjs` turns a scanned tree of a few million triangles into
 * two things. The far tree is a picture of it from eight sides and two heights:
 * one card, turned to the eye, that mixes the two nearest pictures and is lit by
 * the scan's own normals. The near tree is its trunk and a hundred or so cards,
 * each a picture of the leaves that grew there, so it has the scan's gaps, limbs
 * and outline and moves properly as a car goes by.
 *
 * Every tree is in both lists. Each vertex shader works out how far its tree is
 * from the driver and one of the two folds itself away; over a few metres they
 * dissolve into each other. The near list is cut into small squares, and only
 * the squares the eye is close to are drawn at all.
 *
 * Sunlight that reaches the inside of a crown is baked into the pictures, so
 * trees cast shadows but do not receive them.
 */

export type TreeKind = 'ash' | 'oak' | 'spruce' | 'pine' | 'cypress' | 'umbrella' | 'olive' | 'palm' | 'bush';

export interface TreeSheet {
  kind: TreeKind;
  /** Metres, as baked. Everything is placed relative to this. */
  height: number;
  /** Half width and half height of a picture, for each height it was taken from. */
  frames: [number, number][];
  far: THREE.Texture;
  normal: THREE.Texture | null;
  near: { map: THREE.Texture; geometry: THREE.BufferGeometry } | null;
}

export interface Plant {
  kind: TreeKind;
  x: number; y: number; z: number;
  /** Metres from the ground to the top. */
  tall: number;
  /** Width against the scan's own proportions. */
  wide: number;
  turn: number;
  tint: THREE.Color;
}

/** Metres over which the near tree gives way to the far one. */
const DISSOLVE_M = 14;
const FAR_SQUARE_M = 480, NEAR_SQUARE_M = 90;

const DITHER = /* glsl */`
  float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;

/** The low side of a crown sees more sky than a solid ball's would. */
const OPEN = 'normal = normalize(normal + mat3(viewMatrix) * vec3(0.0, 0.55 * (1.0 - normal.y * 0.5), 0.0));';

/** A cherry's pink is for its blossom. On its grey bark the same tint is violet. */
const TINTED = /* glsl */`
  vec3 tinted(vec3 c, vec3 tint) { return c * mix(min(tint, vec3(1.0)), tint, smoothstep(0.3, 0.55, 1.0 - c.b / max(c.g, 0.001))); }`;

/** Leaves let light through: brighter and yellower toward the sun. */
const THROUGH = /* glsl */`
  #include <lights_fragment_end>
  // Leaves are a thousand small mirrors facing every way, not one facing the sky.
  reflectedLight.indirectSpecular *= 0.2;
  reflectedLight.directSpecular *= 0.35;
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 L = directionalLights[0].direction, V = normalize(vViewPosition);
    float leaf = smoothstep(0.0, 0.02, diffuseColor.g - max(diffuseColor.r * 0.96, diffuseColor.b));
    float through = pow(clamp(dot(V, -normalize(L + normal * 0.4)), 0.0, 1.0), 3.0) * 1.2 + clamp(-dot(normal, L), 0.0, 1.0) * 0.5;
    reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.1, 1.12, 0.5) * RECIPROCAL_PI * through * leaf;
  }
  #endif`;

const FAR_VERTEX = /* glsl */`
  vec3 foot = aAt.xyz;
  float tall = aAt.w, wide = aAt.w * aHow.y;
  vec3 middle = foot + vec3(0.0, uTall * tall * 0.5, 0.0);
  vec3 toEye = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - (modelMatrix * vec4(middle, 1.0)).xyz;
  toEye.y = max(toEye.y, 0.0);
  vec3 facing = normalize(toEye + vec3(1e-4, 0.0, 0.0));
  vec3 right = normalize(vec3(facing.z, 0.0, -facing.x));
  vec3 upward = cross(facing, right);
  float row = step(0.36, facing.y);
  vec2 frame = row > 0.5 ? uFrames.zw : uFrames.xy;
  float seen = fract((atan(facing.x, facing.z) - aHow.x) / 6.2831853 + 1.0) * 8.0;
  float first = floor(seen);
  vMix = smoothstep(0.2, 0.8, seen - first);
  vec2 q = position.xy * 0.4975 + 0.5;
  vSheet = (vec4(first, row, mod(first + 1.0, 8.0), row) + q.xyxy) * vec4(0.125, 0.5, 0.125, 0.5);
  float shown = 1.0;
  #ifdef DISSOLVES
    shown = uNear < 1.0 ? 1.0 : smoothstep(uNear - ${DISSOLVE_M.toFixed(1)}, uNear, distance(uEye.xz, foot.xz));
    vShown = shown;
    vFacing = mat3(viewMatrix) * facing;
    vRight = mat3(viewMatrix) * right;
    vTint = aTint;
  #endif
  vec3 transformed = middle + (right * position.x * frame.x * wide + upward * position.y * frame.y * tall) * step(0.001, shown);`;
const FAR_HEAD = /* glsl */`#include <common>
  attribute vec4 aAt; attribute vec2 aHow; attribute vec3 aTint;
  uniform vec3 uEye; uniform float uNear, uTall; uniform vec4 uFrames;
  varying vec4 vSheet; varying float vMix, vShown; varying vec3 vFacing, vRight, vTint;`;
const FAR_SAMPLE = /* glsl */`
  vec4 leafA = texture2D(uSheet, vSheet.xy, -0.7), leafB = texture2D(uSheet, vSheet.zw, -0.7);
  float cover = mix(leafA.a, leafB.a, vMix);
  vec4 leaves = vec4((leafA.rgb * leafA.a * (1.0 - vMix) + leafB.rgb * leafB.a * vMix) / max(cover, 1e-3), cover);
  // A small picture of leaves averages to less than the cut-off: keep the tree as full as it was.
  vec2 texel = fwidth(vSheet.xy) * vec2(2048.0, 512.0);
  leaves.a *= 1.0 + max(0.0, log2(max(texel.x, texel.y)) - 0.7) * 0.1;`;

type Uniforms = Record<string, THREE.IUniform>;

function farMaterials(sheet: TreeSheet, shared: Uniforms, smooth: boolean): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const [a, b] = [sheet.frames[0], sheet.frames[1] ?? sheet.frames[0]];
  const uniforms: Uniforms = {
    ...shared, uSheet: { value: sheet.far }, uBumps: { value: sheet.normal }, uTall: { value: sheet.height },
    uFrames: { value: new THREE.Vector4(a[0], a[1], b[0], b[1]) },
  };
  const mat = new THREE.MeshStandardMaterial({ alphaTest: 0.46, roughness: 1, metalness: 0, alphaToCoverage: smooth });
  mat.defines = { ...mat.defines, DISSOLVES: '', ...(sheet.normal ? { BUMPS: '' } : {}) };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', FAR_HEAD).replace('#include <begin_vertex>', FAR_VERTEX);
    s.fragmentShader = matte(s.fragmentShader)
      .replace('#include <common>', `#include <common>
        uniform sampler2D uSheet, uBumps; varying vec4 vSheet; varying float vMix, vShown; varying vec3 vFacing, vRight, vTint;${DITHER}${TINTED}`)
      .replace('#include <color_fragment>', `if (vShown < 0.999 && grain() >= vShown) discard;
        ${FAR_SAMPLE}
        diffuseColor = vec4(tinted(leaves.rgb, vTint), leaves.a);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 across = normalize(vRight), toward = normalize(vFacing), over = cross(toward, across);
        #ifdef BUMPS
          vec3 bent = texture2D(uBumps, vMix < 0.5 ? vSheet.xy : vSheet.zw).xyz * 2.0 - 1.0;
          normal = normalize(across * bent.x + over * bent.y + toward * max(bent.z, 0.05));
        #else
          normal = normalize(over * 0.6 + toward);
        #endif
        ${OPEN}`)
      .replace('#include <lights_fragment_end>', THROUGH);
  };
  mat.customProgramCacheKey = () => `tree-far-${sheet.normal ? 1 : 0}`;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.42 });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', FAR_HEAD).replace('#include <begin_vertex>', FAR_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSheet; varying vec4 vSheet; varying float vMix;')
      .replace('#include <map_fragment>', `${FAR_SAMPLE}\ndiffuseColor.a = leaves.a;`);
  };
  depth.customProgramCacheKey = () => 'tree-far-depth';
  return [mat, depth];
}

function nearMaterial(sheet: TreeSheet, shared: Uniforms, smooth: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: sheet.near!.map, alphaTest: 0.46, side: THREE.DoubleSide, roughness: 1, metalness: 0, vertexColors: true, alphaToCoverage: smooth,
  });
  const uniforms: Uniforms = { ...shared, uTall: { value: sheet.height } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aAt; attribute vec2 aHow; attribute vec3 aTint;
        uniform vec3 uEye; uniform float uNear, uTall, uTime; varying float vShown; varying vec3 vTint;`)
      .replace('#include <beginnormal_vertex>', `
        mat2 turned = mat2(cos(aHow.x), -sin(aHow.x), sin(aHow.x), cos(aHow.x));
        vec3 objectNormal = normal; objectNormal.xz = turned * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `
        vShown = 1.0 - smoothstep(uNear - ${DISSOLVE_M.toFixed(1)}, uNear, distance(uEye.xz, aAt.xz));
        vTint = aTint;
        vec3 transformed = position * vec3(aHow.y, 1.0, aHow.y);
        transformed.xz = turned * transformed.xz;
        float up = clamp(position.y / uTall, 0.0, 1.0);
        float sway = sin(uTime * 1.3 + aAt.x * 0.21 + aAt.z * 0.17) + 0.45 * sin(uTime * 3.7 + position.x * 1.3 + position.y * 0.9 + aHow.x * 9.0);
        transformed.xz += vec2(0.8, 0.5) * sway * 0.0045 * uTall * up * up;
        transformed = aAt.xyz + transformed * aAt.w * step(0.001, vShown);`);
    s.fragmentShader = matte(s.fragmentShader)
      .replace('#include <common>', `#include <common>\nvarying float vShown; varying vec3 vTint;${DITHER}${TINTED}`)
      .replace('#include <color_fragment>', `if (vShown < 0.999 && grain() < 1.0 - vShown) discard;
        #include <color_fragment>
        diffuseColor.rgb = tinted(diffuseColor.rgb, vTint);
        vec2 texel = fwidth(vMapUv) * 1024.0;
        diffuseColor.a *= 1.0 + max(0.0, log2(max(texel.x, texel.y))) * 0.1;
        // A card seen from its edge is a line. Bark is the strip down the side of the sheet, and is solid.
        if (vMapUv.x > 0.066) {
          vec3 board = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= smoothstep(0.08, 0.3, abs(dot(board, normalize(vViewPosition))));
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(vNormal);\n${OPEN}`)
      .replace('#include <lights_fragment_end>', THROUGH);
  };
  mat.customProgramCacheKey = () => 'tree-near';
  return mat;
}

/** Groups plants by ground square. */
function squares(plants: readonly Plant[], size: number): Plant[][] {
  const bins = new Map<string, Plant[]>();
  for (const p of plants) {
    const key = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    const bin = bins.get(key);
    if (bin) bin.push(p); else bins.set(key, [p]);
  }
  return [...bins.values()];
}

function spread(base: THREE.BufferGeometry, plants: readonly Plant[], sheet: TreeSheet): THREE.InstancedBufferGeometry {
  const at = new Float32Array(plants.length * 4), how = new Float32Array(plants.length * 2), tint = new Float32Array(plants.length * 3);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const reach = Math.max(...sheet.frames.map((f) => f[0])) / sheet.height;
  plants.forEach((p, i) => {
    at.set([p.x, p.y, p.z, p.tall / sheet.height], i * 4);
    how.set([p.turn, p.wide], i * 2);
    p.tint.toArray(tint, i * 3);
    const r = reach * p.tall * p.wide;
    box.expandByPoint(v.set(p.x - r, p.y - 0.5, p.z - r)).expandByPoint(v.set(p.x + r, p.y + p.tall * 1.05, p.z + r));
  });
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  geo.setAttribute('aHow', new THREE.InstancedBufferAttribute(how, 2));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geo.instanceCount = plants.length;
  geo.boundingBox = box;
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return geo;
}

export class Trees {
  readonly root = new THREE.Group();
  readonly count: number;
  private readonly close: THREE.Mesh[] = [];
  private readonly shared = { uEye: { value: new THREE.Vector3() }, uNear: { value: 0 }, uTime: { value: 0 } };
  private readonly rubbish: { dispose(): void }[] = [];

  /** `cards`: far trees only, for the lowest tier. */
  constructor(plants: readonly Plant[], sheetOf: (k: TreeKind) => TreeSheet | null, quality: 'low' | 'high') {
    this.root.name = 'trees';
    const card = new THREE.PlaneGeometry(2, 2);
    this.rubbish.push(card);
    let count = 0;
    for (const kind of new Set(plants.map((p) => p.kind))) {
      const sheet = sheetOf(kind);
      if (!sheet) continue;
      const mine = plants.filter((p) => p.kind === kind);
      count += mine.length;
      const [far, depth] = farMaterials(sheet, this.shared, quality === 'high');
      this.rubbish.push(far, depth);
      for (const group of squares(mine, FAR_SQUARE_M)) {
        const mesh = new THREE.Mesh(spread(card, group, sheet), far);
        mesh.name = 'trees-far';
        mesh.customDepthMaterial = depth;
        mesh.castShadow = true;
        this.root.add(mesh); this.rubbish.push(mesh.geometry);
      }
      if (quality === 'low' || !sheet.near) continue;
      const near = nearMaterial(sheet, this.shared, true);
      this.rubbish.push(near);
      for (const group of squares(mine, NEAR_SQUARE_M)) {
        const mesh = new THREE.Mesh(spread(sheet.near.geometry, group, sheet), near);
        mesh.name = 'trees-near';
        mesh.visible = false;
        this.close.push(mesh); this.root.add(mesh); this.rubbish.push(mesh.geometry);
      }
    }
    this.count = count;
  }

  /** `reach`: how far out the near trees are drawn, metres. */
  update(dt: number, eye: THREE.Vector3, reach: number): void {
    const near = this.close.length > 0 ? reach : 0;
    this.shared.uEye.value.copy(eye);
    this.shared.uNear.value = near;
    this.shared.uTime.value = (this.shared.uTime.value + dt) % 1000;
    for (const m of this.close) {
      const s = m.geometry.boundingSphere!;
      m.visible = near > 0 && Math.hypot(s.center.x - eye.x, s.center.z - eye.z) < s.radius + near;
    }
  }

  dispose(): void {
    for (const r of this.rubbish) r.dispose();
    this.root.clear();
  }
}
