import * as THREE from 'three';
import {
  CREW_BUILD_STOCK, CREW_DETAIL_LOW, crewColours, makeCrewJoints, poseCrew, writeCrewMatrices,
  type CrewBuild, type CrewDetail, type CrewJoints, type Posture,
} from './CrewFigure';

/**
 * The person inside the overalls: a real human body in a race suit, bent at the
 * ten parts `CrewFigure` poses or the fifteen `CrewPose` solves.
 *
 * Built by `tools/people/crew.py`, twice: `crew`, in helmet and gloves, and
 * `staff`, bare-headed in a cap and headset. Each comes with its panels in
 * `-kit.webp` (red is the team's colour, green the accent, blue the pale trim,
 * black the gloves and boots; on bare skin it is the skin itself) and the folds
 * of the cloth in `-folds.webp`. The crew's kit also says how it shines (alpha),
 * and their folds how deep they are (blue).
 *
 * Two ways of drawing it. `buildCrewRig` bends a whole crew on the GPU, in one
 * draw. `standingCrew` bends people once and merges them, for the ones who only
 * ever stand there.
 */

type Range = [at: number, count: number];
interface Lod {
  verts: number;
  position: Range; normal: Range; uv: Range; slot: Range; share: Range; kit: Range; index: Range;
  /** Where each point goes when the hands close, and how it is then lit. */
  shut?: Range; shutNormal?: Range;
}
type Pair = [number[], number[]];
interface Header {
  rest: Record<'hip' | 'neck', number[]> & Record<'knee' | 'ankle' | 'shoulder' | 'elbow' | 'hand', Pair>
    & Partial<Record<'waist' | 'head', number[]> & Record<'leg' | 'index' | 'middle' | 'little' | 'toe', Pair>>;
  lods: [Lod, Lod];
}

async function load(url: URL): Promise<Uint8Array> {
  if (url.protocol === 'file:') {
    const fs = 'node:fs';
    const { readFileSync } = await import(/* @vite-ignore */ fs) as { readFileSync(u: URL): Uint8Array };
    return readFileSync(url);
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`crew: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}

export type Figure = 'crew' | 'staff';

function unpack(raw: Uint8Array) {
  // Copied so that it starts on a boundary the typed arrays can be laid over.
  const file = raw.slice();
  const jsonBytes = new DataView(file.buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + jsonBytes))) as Header;
  const at = 4 + jsonBytes;
  const lods = header.lods.map((l) => ({
    verts: l.verts,
    position: new Float32Array(file.buffer, at + l.position[0], l.position[1]),
    normal: new Int8Array(file.buffer, at + l.normal[0], l.normal[1]),
    uv: new Uint16Array(file.buffer, at + l.uv[0], l.uv[1]),
    slot: new Uint8Array(file.buffer, at + l.slot[0], l.slot[1]),
    share: new Uint8Array(file.buffer, at + l.share[0], l.share[1]),
    kit: new Uint8Array(file.buffer, at + l.kit[0], l.kit[1]),
    index: new Uint16Array(file.buffer, at + l.index[0], l.index[1]),
    shut: l.shut ? new Int16Array(file.buffer, at + l.shut[0], l.shut[1]) : null,
    shutNormal: l.shutNormal ? new Int8Array(file.buffer, at + l.shutNormal[0], l.shutNormal[1]) : null,
  }));
  return { lods, unrest: unrestOf(header), rest: header.rest };
}

const [crew, staff] = await Promise.all([
  load(new URL('./crew/crew.bin', import.meta.url)), load(new URL('./crew/staff.bin', import.meta.url)),
]);
const bodies = { crew: unpack(crew), staff: unpack(staff) };
const lodFor = (d: CrewDetail, who: Figure = 'crew') => bodies[who].lods[d === CREW_DETAIL_LOW ? 1 : 0];

const restOf = (k: 'hip' | 'neck' | 'waist' | 'head'): THREE.Vector3 => new THREE.Vector3().fromArray(bodies.crew.rest[k]!);
const pairOf = (k: 'knee' | 'ankle' | 'shoulder' | 'elbow' | 'hand' | 'leg' | 'index' | 'middle' | 'little' | 'toe'): [THREE.Vector3, THREE.Vector3] =>
  bodies.crew.rest[k]!.map((a) => new THREE.Vector3().fromArray(a)) as [THREE.Vector3, THREE.Vector3];

/** The joints of the crew's body as it was built, right before left: what `CrewPose` measures from. */
export const CREW_REST = {
  hip: restOf('hip'), waist: restOf('waist'), neck: restOf('neck'), head: restOf('head'),
  leg: pairOf('leg'), knee: pairOf('knee'), ankle: pairOf('ankle'), toe: pairOf('toe'),
  shoulder: pairOf('shoulder'), elbow: pairOf('elbow'), hand: pairOf('hand'),
  index: pairOf('index'), middle: pairOf('middle'), little: pairOf('little'),
};

/** Hands, feet and hips go with the forearms, the shins and the trunk for whoever is posed in ten parts. */
const FOLLOWS = [8, 9, 2, 3, 4];

/** How each part lay when the body was built, undone. */
function unrestOf(header: Header): THREE.Matrix4[] {
  const r = header.rest;
  const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  const pair = (a: [number[], number[]]): [THREE.Vector3, THREE.Vector3] => [v(a[0]), v(a[1])];
  const shoulder = pair(r.shoulder);
  const hip = v(r.hip);
  // The rig puts the shoulders a fixed step beyond the chest, along the spine.
  const chest = hip.clone().lerp(shoulder[0].clone().add(shoulder[1]).multiplyScalar(0.5), 0.40 / 0.515);
  const joints: CrewJoints = {
    hip, chest, shoulder,
    knee: pair(r.knee), ankle: pair(r.ankle), elbow: pair(r.elbow), hand: pair(r.hand),
  };
  const mats = Array.from({ length: 10 }, () => new THREE.Matrix4());
  writeCrewMatrices(joints, mats, CREW_BUILD_STOCK);
  // The trunk is as wide as this body's own shoulders, so the arms stay in them.
  mats[4].scale(new THREE.Vector3(Math.abs(shoulder[1].x) / 0.21, 1, 1));
  return mats.map((m) => m.invert());
}

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _s = new THREE.Vector3();
const _nr = new THREE.Vector3();

/** One person, bent on the CPU. Positions and normals only. */
/**
 * The staff as they were built, with the fingers bent: 0 is the flat hand of the mesh, 1 a fist. Flat and
 * spread is how nobody holds a hand, least of all beside their own ear. For the first LOD.
 */
const curled = new Map<number, Float32Array>();
export function staffHands(grip: number): Float32Array {
  const known = curled.get(grip); if (known) return known;
  const l = bodies.staff.lods[0], out = l.position.slice(), q = new THREE.Vector3(), R = CREW_REST;
  for (const s of [0, 1] as const) {
    const wrist = R.hand[s], knuckle = R.middle[s].distanceTo(wrist), f = R.middle[s].clone().sub(wrist).normalize();
    const palm = R.index[s].clone().sub(wrist).cross(R.little[s].clone().sub(wrist)).normalize().multiplyScalar(wrist.x < 0 ? 1 : -1);
    if (palm.x * wrist.x < 0) palm.negate();
    palm.addScaledVector(f, -palm.dot(f)).normalize();
    let tip = 0; const mine: number[] = [];
    for (let i = 0; i < l.verts; i++) { q.fromArray(out, i * 3).sub(wrist); const t = q.dot(f); if (q.length() < 0.26 && t > knuckle * 0.8 && Math.sign(l.position[i * 3]) === Math.sign(wrist.x)) { mine.push(i); tip = Math.max(tip, t); } }
    const from = knuckle * 0.8, long = tip - from, turn = 3.6 * grip;
    if (turn < 0.01) continue;
    for (const i of mine) {
      q.fromArray(out, i * 3).sub(wrist); const t = q.dot(f), deep = q.dot(palm), a = turn * (t - from) / long, r = long / turn;
      q.addScaledVector(f, -t).addScaledVector(palm, -deep);
      q.addScaledVector(f, from + Math.sin(a) * (r - deep)).addScaledVector(palm, r - Math.cos(a) * (r - deep));
      q.add(wrist).toArray(out, i * 3);
    }
  }
  curled.set(grip, out); return out;
}

export function bendCrew(posture: Posture, build: CrewBuild, detail: CrewDetail, who: Figure = 'crew', from?: Float32Array): { position: Float32Array; normal: Float32Array } {
  const l = lodFor(detail, who);
  const mats = Array.from({ length: 10 }, () => new THREE.Matrix4());
  writeCrewMatrices(poseCrew(posture, makeCrewJoints(), build), mats, build);
  mats.forEach((m, i) => m.multiply(bodies[who].unrest[i]));
  for (const k of FOLLOWS) mats.push(mats[k]);
  const position = new Float32Array(l.verts * 3);
  const normal = new Float32Array(l.verts * 3);
  for (let i = 0; i < l.verts; i++) {
    _p.set(0, 0, 0); _n.set(0, 0, 0);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += l.share[i * 4 + k];
    for (let k = 0; k < 4; k++) {
      const w = l.share[i * 4 + k] / sum;
      if (w === 0) continue;
      const m = mats[l.slot[i * 4 + k]];
      _p.addScaledVector(_s.fromArray(from ?? l.position, i * 3).applyMatrix4(m), w);
      _n.addScaledVector(_nr.set(l.normal[i * 3], l.normal[i * 3 + 1], l.normal[i * 3 + 2]).transformDirection(m), w);
    }
    _p.toArray(position, i * 3);
    _n.normalize().toArray(normal, i * 3);
  }
  return { position, normal };
}

/** What each vertex of a person is coloured in, for anything that cannot read the texture. */
export function crewVertexColours(team: THREE.ColorRepresentation, build: CrewBuild, detail: CrewDetail): Float32Array {
  const l = lodFor(detail);
  const c = crewColours(team, build);
  const out = new Float32Array(l.verts * 3);
  for (let i = 0; i < l.verts; i++) {
    const main = l.slot[i * 4] === 5 ? c.helmet : c.team;
    for (const [k, ch] of (['r', 'g', 'b'] as const).entries()) out[i * 3 + k] = crewShade(detail, i, main[ch], c.accent[ch]);
  }
  return out;
}

/** One channel of a vertex's colour, mixed as the shader mixes it. */
export function crewShade(detail: CrewDetail, vertex: number, main: number, accent: number): number {
  const k = lodFor(detail).kit;
  return (main * k[vertex * 4] + accent * k[vertex * 4 + 1] + PALE * k[vertex * 4 + 2]) / 255 + DARK;
}

/** Triangles of one person, as vertex numbers. */
export const crewIndex = (detail: CrewDetail): Uint16Array => lodFor(detail).index;

/**
 * The things somebody from the pit wall wears, by vertex: 1 is the headset, 2 the peak of the cap,
 * 3 the rest of it, 4 the trousers. The ones on the head are loose pieces of the mesh, told apart by where they are.
 */
export function onTheHead(): Uint8Array {
  const { position: p, index, verts } = bodies.staff.lods[0], same = new Map<string, number>(), up = Int32Array.from({ length: verts }, (_, i) => i);
  const find = (x: number): number => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < verts; i++) { const k = `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`, was = same.get(k); if (was === undefined) same.set(k, i); else up[find(i)] = find(was); }
  for (let t = 0; t < index.length; t += 3) { up[find(index[t])] = find(index[t + 1]); up[find(index[t + 1])] = find(index[t + 2]); }
  const low = new Float32Array(verts).fill(9), high = new Float32Array(verts).fill(-9), front = new Float32Array(verts).fill(-9), back = new Float32Array(verts).fill(9), much = new Uint16Array(verts);
  for (let i = 0; i < verts; i++) { const r = find(i), y = p[i * 3 + 1], z = p[i * 3 + 2]; low[r] = Math.min(low[r], y); high[r] = Math.max(high[r], y); front[r] = Math.max(front[r], z); back[r] = Math.min(back[r], z); much[r]++; }
  return Uint8Array.from({ length: verts }, (_, i) => {
    const r = find(i);
    if (much[r] > 400) return p[i * 3 + 1] < 0.99 && Math.abs(p[i * 3]) < 0.33 ? 4 : 0;
    // What is in front of the mouth goes with the headset.
    if (low[r] < 1.605) return low[r] > 1.58 ? 1 : 0;
    if (front[r] > 0.21) return 2;
    return back[r] < -0.04 ? 3 : 1;
  });
}

const PALE = 0.62;
const DARK = 0.013;

const SKIN = [[1, 1, 1], [0.8, 0.66, 0.56], [0.5, 0.36, 0.29], [0.94, 0.84, 0.74]] as const;

/** Everybody who never moves, as one geometry. */
export interface Standing { posture: Posture; build: CrewBuild; team: number; at: THREE.Matrix4; detail: CrewDetail }

export function standingCrew(people: readonly Standing[], who: Figure = 'crew'): THREE.BufferGeometry {
  let verts = 0;
  let count = 0;
  for (const p of people) { const l = lodFor(p.detail, who); verts += l.verts; count += l.index.length; }
  const position = new Float32Array(verts * 3);
  const normal = new Float32Array(verts * 3);
  const uv = new Uint16Array(verts * 2);
  const main = new Uint8Array(verts * 3);
  const accent = new Uint8Array(verts * 3);
  const bare = new Uint8Array(verts);
  const index = new Uint32Array(count);
  let v = 0;
  let q = 0;
  for (const [n, p] of people.entries()) {
    const l = lodFor(p.detail, who);
    const g = bendCrew(p.posture, p.build, p.detail, who);
    const c = crewColours(p.team, p.build);
    for (let i = 0; i < l.verts; i++) {
      _p.fromArray(g.position, i * 3).applyMatrix4(p.at).toArray(position, (v + i) * 3);
      _n.fromArray(g.normal, i * 3).transformDirection(p.at).toArray(normal, (v + i) * 3);
      const k = who === 'crew' && l.slot[i * 4] === 5 ? c.helmet : c.team;
      const skin = bare[v + i] = l.kit[i * 4 + 3];
      if (skin) main.set(SKIN[(n * 7 + 3) % 5 % 4].map((x) => x * 255), (v + i) * 3);
      else main.set([k.r * 255, k.g * 255, k.b * 255], (v + i) * 3);
      accent.set([c.accent.r * 255, c.accent.g * 255, c.accent.b * 255], (v + i) * 3);
    }
    uv.set(l.uv, v * 2);
    for (let i = 0; i < l.index.length; i++) index[q + i] = l.index[i] + v;
    v += l.verts;
    q += l.index.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  geo.setAttribute('aMain', new THREE.BufferAttribute(main, 3, true));
  geo.setAttribute('aAccent', new THREE.BufferAttribute(accent, 3, true));
  geo.setAttribute('aBare', new THREE.BufferAttribute(bare, 1, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

// --- The cloth ------------------------------------------------------------

const BEND = /* glsl */`
  attribute vec4 aSlot;
  attribute vec4 aShare;
  attribute float aWho;
  uniform highp sampler2D uRig;
  mat4 partAt(float slot) {
    int x = int(slot + 0.5) * 4, y = int(aWho + 0.5);
    return mat4(texelFetch(uRig, ivec2(x, y), 0), texelFetch(uRig, ivec2(x + 1, y), 0),
                texelFetch(uRig, ivec2(x + 2, y), 0), texelFetch(uRig, ivec2(x + 3, y), 0));
  }
  mat4 bent() {
    return (partAt(aSlot.x) * aShare.x + partAt(aSlot.y) * aShare.y
          + partAt(aSlot.z) * aShare.z + partAt(aSlot.w) * aShare.w) / dot(aShare, vec4(1.0));
  }`;

/** The suit itself. `rig` when the figure is bent on the GPU. */
export function crewMaterial(rig: THREE.Texture | null, who: Figure = 'crew'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  const helmeted = who === 'crew';
  if (typeof document !== 'undefined') {
    const read = (url: URL): THREE.Texture => {
      const t = new THREE.TextureLoader().load(url.href);
      t.flipY = false;
      t.anisotropy = 4;
      return t;
    };
    m.map = read(who === 'crew' ? new URL('./crew/crew-kit.webp', import.meta.url) : new URL('./crew/staff-kit.webp', import.meta.url));
    m.normalMap = read(who === 'crew' ? new URL('./crew/crew-folds.webp', import.meta.url) : new URL('./crew/staff-folds.webp', import.meta.url));
    m.normalScale.set(1.2, -1.2);
  }
  m.onBeforeCompile = (s) => {
    if (rig) s.uniforms.uRig = { value: rig };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aMain;
        attribute vec3 aAccent;
        varying vec3 vMain;
        varying vec3 vAccent;
        ${rig ? BEND : 'attribute float aBare;\nvarying float vBare;'}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vMain = aMain;
        vAccent = aAccent;
        ${rig ? '' : 'vBare = aBare;'}
        ${rig ? 'mat4 bend = bent();\nobjectNormal = normalize(mat3(bend) * objectNormal);' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${rig ? 'transformed = (bend * vec4(transformed, 1.0)).xyz;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMain;
varying vec3 vAccent;
float shine = 0.0;
${rig ? '' : 'varying float vBare;'}`)
      .replace('#include <map_fragment>', `
        vec3 kit = vec3(1.0, 0.0, 0.0);
        #ifdef USE_MAP
          vec4 kitAt = texture2D(map, vMapUv);
          kit = kitAt.rgb;
          ${helmeted ? 'shine = clamp(kitAt.a * 2.0 - 1.0, 0.0, 1.0);' : ''}
        #endif
        diffuseColor.rgb = vMain * kit.r + vAccent * kit.g + vec3(${PALE}) * kit.b + vec3(${DARK});
        ${rig ? '' : `
        // Where a cap or a headset is painted on the skin under it, there is only skin. Between nothing and skin: clothes without a team's stripes, and hair.
        if (vBare > 0.7) diffuseColor.rgb = (max(kit.r, max(kit.g, kit.b)) - min(kit.r, min(kit.g, kit.b)) > 0.55 ? vec3(0.87, 0.50, 0.31) : kit.r < 0.45 ? vec3(0.60, 0.30, 0.20) : pow(kit, vec3(2.2))) * vMain;
        else if (vBare > 0.38) diffuseColor.rgb = vMain;
        else if (vBare > 0.12) diffuseColor.rgb = vMain * (kit.r + 0.86 * kit.g + 0.93 * kit.b) + vec3(${DARK});`}
        #if defined(USE_NORMALMAP_TANGENTSPACE) && ${helmeted ? 1 : 0}
          // How deep in a fold it is: the third channel, since a normal needs only two.
          diffuseColor.rgb *= mix(0.32, 1.0, texture2D(normalMap, vNormalMapUv).b);
        #endif`);
    if (!helmeted) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.10, shine);')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0);
          mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        #endif`);
  };
  m.customProgramCacheKey = () => (rig ? 'crew-bent' : helmeted ? 'crew-standing' : 'staff-standing');
  return m;
}

/** A crew bent on the GPU, one draw for all of them. */
export interface CrewRig {
  mesh: THREE.Mesh;
  /** The matrices `solveCrew` made for person `i`, in the frame the mesh sits in, and how shut each hand is. */
  pose(i: number, mats: readonly THREE.Matrix4[], right: number, left: number): void;
  dress(i: number, team: THREE.ColorRepresentation, accent: THREE.ColorRepresentation, lid: THREE.ColorRepresentation): void;
  /** Call once after posing everybody. */
  done(): void;
  dispose(): void;
}

const BONES = 15;
/** Four texels a matrix, and one for the two hands. */
const ROW = BONES * 4 + 1;

const GRIP = /* glsl */`
  attribute vec3 aShut;
  attribute vec3 aShutNormal;
  float shutAt() {
    vec4 g = texelFetch(uRig, ivec2(${BONES * 4}, int(aWho + 0.5)), 0);
    return aSlot.x > 10.5 && aSlot.x < 11.5 ? g.y : aSlot.x > 9.5 && aSlot.x < 10.5 ? g.x : 0.0;
  }`;

export function buildCrewRig(n: number, detail: CrewDetail): CrewRig {
  // The light body stands in the same buffers behind the full one, and it is the
  // one that throws the shadow: that is drawn two or three times a frame, and at
  // the size of a shadow nobody can tell.
  const l = lodFor(detail), shade = lodFor(CREW_DETAIL_LOW), two = shade !== l;
  const both = <T extends Float32Array | Int8Array | Int16Array | Uint8Array | Uint16Array>(a: T, b: T): T => {
    if (!two) return a;
    const out = new (a.constructor as new (n: number) => T)(a.length + b.length);
    out.set(a); out.set(b, a.length);
    return out;
  };
  const data = new Float32Array(n * ROW * 4);
  const rig = new THREE.DataTexture(data, ROW, n, THREE.RGBAFormat, THREE.FloatType);
  rig.needsUpdate = true;

  const geo = new THREE.InstancedBufferGeometry();
  geo.instanceCount = n;
  geo.setAttribute('position', new THREE.BufferAttribute(both(l.position, shade.position), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(both(l.normal, shade.normal), 3, true));
  geo.setAttribute('aShut', new THREE.BufferAttribute(both(l.shut!, shade.shut!), 3, true));
  geo.setAttribute('aShutNormal', new THREE.BufferAttribute(both(l.shutNormal!, shade.shutNormal!), 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(both(l.uv, shade.uv), 2, true));
  geo.setAttribute('aSlot', new THREE.BufferAttribute(both(l.slot, shade.slot), 4));
  geo.setAttribute('aShare', new THREE.BufferAttribute(both(l.share, shade.share), 4, true));
  geo.setAttribute('aWho', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
  const colours = { aMain: new Float32Array(n * 3), aLid: new Float32Array(n * 3), aAccent: new Float32Array(n * 3) };
  for (const [k, a] of Object.entries(colours)) geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3));
  geo.setIndex(new THREE.BufferAttribute(both(l.index, two ? shade.index.map((i) => i + l.verts) : shade.index), 1));
  geo.setDrawRange(0, l.index.length);

  const material = crewMaterial(rig);
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    base.call(material, s, r);
    s.vertexShader = s.vertexShader
      .replace('attribute vec3 aAccent;', `attribute vec3 aAccent;\nattribute vec3 aLid;`)
      .replace('mat4 bent() {', `${GRIP}\nmat4 bent() {`)
      .replace('vMain = aMain;', 'vMain = aSlot.x > 4.5 && aSlot.x < 5.5 ? aLid : aMain;')
      .replace('objectNormal = normalize(mat3(bend) * objectNormal);', 'objectNormal = normalize(mat3(bend) * mix(objectNormal, aShutNormal, shutAt()));')
      .replace('transformed = (bend * vec4(transformed, 1.0)).xyz;', 'transformed = (bend * vec4(transformed + aShut * (0.15 * shutAt()), 1.0)).xyz;');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => {
    s.uniforms.uRig = { value: rig };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BEND}\n${GRIP}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (bent() * vec4(transformed + aShut * (0.15 * shutAt()), 1.0)).xyz;');
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (two) {
    mesh.onBeforeShadow = () => geo.setDrawRange(l.index.length, shade.index.length);
    mesh.onAfterShadow = () => geo.setDrawRange(0, l.index.length);
  }
  // They move every frame and are only drawn when a stop is on.
  mesh.frustumCulled = false;

  const c = new THREE.Color();
  return {
    mesh,
    pose(i, mats, right, left): void {
      const at = i * ROW * 4;
      for (let k = 0; k < BONES; k++) mats[k].toArray(data, at + k * 16);
      data[at + BONES * 16] = right;
      data[at + BONES * 16 + 1] = left;
    },
    dress(i, team, accent, lid): void {
      c.set(team).toArray(colours.aMain, i * 3);
      c.set(lid).toArray(colours.aLid, i * 3);
      c.set(accent).toArray(colours.aAccent, i * 3);
      for (const k of Object.keys(colours)) geo.getAttribute(k).needsUpdate = true;
    },
    done(): void { rig.needsUpdate = true; },
    dispose(): void {
      geo.dispose(); rig.dispose(); depth.dispose();
      material.map?.dispose(); material.normalMap?.dispose(); material.dispose();
    },
  };
}
