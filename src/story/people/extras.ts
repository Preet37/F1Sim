import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { onTheHead, staffHands, bendCrew, crewMaterial, standingCrew, type Standing } from '../../render/CrewBody';
import { CREW_DETAIL_HIGH, crewBuild, makeCrewJoints, poseCrew, POSTURES, type CrewBuild, type Posture } from '../../render/CrewFigure';
import { KESTREL } from './team';

/**
 * People in the background, who have something to do with one another and say
 * nothing that can be heard. They are the figures of the pit wall, so they cost
 * no files. All who stand are two draw calls, and move between two poses on the
 * graphics card; whoever walks is one more. Good from five metres on; nobody
 * should be cut in close to.
 */

export type Doing = 'stand' | 'wait' | 'camera' | 'talk' | 'listen' | 'phone' | 'cup' | 'lean' | 'walk';
export interface Extra {
  at: [x: number, z: number];
  /** Which way they face, in radians: 0 is +z, as for everybody else. */
  turn: number;
  /** `camera` is a photographer, with the camera up. `walk` goes from `at` to `to`, is out of sight for a while, and comes back. */
  does?: Doing;
  to?: [x: number, z: number];
  /** The colour of the shirt. */
  colour?: number;
  /** Not from a team: no headset, and hair where the others have a cap. */
  guest?: true;
}

type Side = Partial<Posture>;
/** What the two arms do, left and right, and what they change to. The trunk is the same for both. */
interface Pose { trunk?: Side; left: Side; right: Side; then?: { left?: Side; right?: Side }; tip?: number; thing?: 'phone' | 'cup' | 'camera' }
const DOWN: Side = { armPitch: 0.06, elbowBend: 0.30, armSpread: 0.07 }, FRONT: Side = { armPitch: 0.34, elbowBend: 1.25, armSpread: 0.02 }, UP: Side = { armPitch: 1.12, elbowBend: 2.05, armSpread: -0.30 };
const POSES: Record<Exclude<Doing, 'walk'>, Pose> = {
  stand: { left: DOWN, right: { ...DOWN, armPitch: 0.16, elbowBend: 0.42 } },
  wait: { left: FRONT, right: { ...FRONT, armPitch: 0.42 } },
  camera: { trunk: { stance: 1.25, spineLean: 0.08 }, left: UP, right: UP, thing: 'camera' },
  talk: { left: DOWN, right: { armPitch: 0.34, elbowBend: 1.15, armSpread: 0.16 }, then: { right: { armPitch: 0.62, elbowBend: 1.45, armSpread: 0.30 }, left: { armPitch: 0.20, elbowBend: 0.55, armSpread: 0.10 } } },
  listen: { trunk: { stance: 1.2 }, left: FRONT, right: DOWN, then: { left: { ...FRONT, armPitch: 0.42, elbowBend: 1.4 } } },
  phone: { trunk: { spineLean: 0.09 }, left: { armPitch: 0.10, elbowBend: 0.40, armSpread: 0.06 }, right: { armPitch: 0.48, elbowBend: 1.62, armSpread: -0.02 }, then: { right: { armPitch: 0.54, elbowBend: 1.72, armSpread: -0.02 } }, thing: 'phone' },
  cup: { left: { armPitch: -0.05, elbowBend: 0.62, armSpread: 0.10 }, right: { armPitch: 0.24, elbowBend: 1.55, armSpread: 0.06 }, then: { right: { armPitch: 0.66, elbowBend: 2.15, armSpread: 0.10 } }, thing: 'cup' },
  lean: { trunk: { stance: 0.9, spineLean: 0.10 }, tip: -0.13, left: { armPitch: -0.05, elbowBend: 0.30, armSpread: 0.10 }, right: { armPitch: 0.42, elbowBend: 1.66, armSpread: 0 }, then: { right: { armPitch: 0.48, elbowBend: 1.76, armSpread: 0 } }, thing: 'phone' },
};

interface Cloud { position: Float32Array; normal: Float32Array }
const whole = (p: Side): Posture => ({ ...POSTURES.stand, asymArm: 0, ...p });
let rest: Float32Array | null = null;
/** Two postures in one body: the left side of the first and the right side of the second. What is in the middle is the same in both. */
function sides(trunk: Side, left: Side, right: Side, build: CrewBuild, hold: [left: number, right: number] = [0.24, 0.24]): Cloud {
  rest ??= bendCrew(whole({ stance: 1.3, armSpread: 0.3 }), crewBuild(2), CREW_DETAIL_HIGH, 'staff').position.slice();
  const take = (p: Side, grip: number): Cloud => { const c = bendCrew(whole({ ...trunk, ...p }), build, CREW_DETAIL_HIGH, 'staff', staffHands(grip)); return { position: c.position.slice(), normal: c.normal.slice() }; }, a = take(left, hold[0]), b = take(right, hold[1]);
  for (let i = 0; i < a.position.length; i += 3) if (rest[i] < 0) for (let k = 0; k < 3; k++) { a.position[i + k] = b.position[i + k]; a.normal[i + k] = b.normal[i + k]; }
  return a;
}

/** What is in the right hand, or in both of them. */
function thing(kind: NonNullable<Pose['thing']>, at: THREE.Vector3): THREE.BufferGeometry {
  const barrel = (r: number, long: number, z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r * 0.92, long, 14).rotateX(Math.PI / 2).translate(0, 0, z);
  const g = kind === 'camera' ? mergeGeometries([new THREE.BoxGeometry(0.17, 0.115, 0.08), new THREE.BoxGeometry(0.07, 0.04, 0.07).translate(0, 0.072, 0), barrel(0.040, 0.13, 0.095), barrel(0.050, 0.09, 0.20)])
    : kind === 'phone' ? new THREE.BoxGeometry(0.075, 0.15, 0.010).rotateX(-0.75).translate(0, 0.045, 0.01) : new THREE.CylinderGeometry(0.041, 0.030, 0.105, 12).translate(0, 0.035, 0.02);
  return g.translate(at.x, at.y, at.z);
}

/** Moves every vertex of somebody who stands by `aOther`, as far as that person is into the other pose. */
function alive(m: THREE.Material, much: { value: number[] }, n: number, name: string): void {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.uMuch = much; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aOther;\nuniform float uMuch[${n}];`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aOther.xyz * uMuch[int(aOther.w + 0.5)];'); };
  m.customProgramCacheKey = () => `${name}-${key}-${n}`;
}

/** What is left of a cap without its peak, in the colours that hair has. */
const HAIR: readonly [number, number, number][] = [[0.05, 0.04, 0.035], [0.16, 0.10, 0.06], [0.02, 0.018, 0.018], [0.36, 0.26, 0.15], [0.30, 0.30, 0.31]];

const TROUSERS: readonly [number, number, number][] = [[0.03, 0.035, 0.05], [0.05, 0.045, 0.04], [0.025, 0.03, 0.035], [0.10, 0.09, 0.075]];

const STEPS = 24, SWING = 0.40;
/** One whole pair of steps, without the way they go: a straight leg under the body, a bent one that comes past it, and the arms the other way round. */
function stride(build: CrewBuild): { frames: Cloud[]; long: number } {
  const frames: Cloud[] = [], hip = poseCrew(whole({}), makeCrewJoints(), build).hip.y; sides({}, {}, {}, build);
  for (let n = 0; n < STEPS; n++) {
    const legs = [0, 0.5].map((off) => { const u = (n / STEPS + off) % 1, down = u < 0.5, x = down ? u * 2 : u * 2 - 1; return { turn: down ? SWING * (1 - 2 * x) : -SWING * Math.cos(Math.PI * x), knee: down ? 0.10 + 0.22 * x * x * x : 0.32 * (1 - x) + 0.95 * Math.sin(Math.PI * x) ** 1.3 + 0.06 }; });
    const arm = (i: 0 | 1): Side => ({ kneeBend: legs[i].knee, hipPitch: 0, armPitch: 0.06 - 0.95 * legs[i].turn, elbowBend: 0.34 + 0.45 * Math.max(0, -legs[i].turn), armSpread: 0.05 }), high = [0, 1].map((i) => poseCrew(whole(arm(i as 0 | 1)), makeCrewJoints(), build).hip.y);
    const c = sides({ spineLean: 0.05 }, arm(0), arm(1), build), p = c.position, q = c.normal; let low = Infinity;
    for (let i = 0; i < p.length; i += 3) {
      const s = rest![i] < 0 ? 1 : 0, y = p[i + 1] - high[s], hand = Math.abs(rest![i]) > 0.24 && rest![i + 1] > 0.5, by = hand ? 0 : 1 - THREE.MathUtils.smoothstep(y, -0.13, 0.05), a = legs[s].turn * by, cos = Math.cos(a), sin = Math.sin(a), z = p[i + 2], ny = q[i + 1], nz = q[i + 2];
      p[i + 1] = hip + y * cos + z * sin; p[i + 2] = by > 0 ? z * cos - y * sin : z; q[i + 1] = ny * cos + nz * sin; q[i + 2] = nz * cos - ny * sin; if (p[i + 1] < low) low = p[i + 1];
    }
    for (let i = 1; i < p.length; i += 3) p[i] -= low; frames.push(c);
  }
  return { frames, long: 4 * hip * Math.sin(SWING) };
}

export interface Extras { object: THREE.Object3D; update(dt: number): void; dispose(): void }
export function loadExtras(them: readonly Extra[]): Extras {
  const object = new THREE.Group(), stands = them.filter((x) => x.does !== 'walk'), people: Standing[] = [], bodies: Cloud[] = [], others: Float32Array[] = [], things: THREE.BufferGeometry[] = [], much = { value: stands.map(() => 0) }, frame = new THREE.Matrix4(), v = new THREE.Vector3(); object.name = 'extras';
  const colour = (x: Extra): number => x.colour ?? (x.does === 'camera' ? 0x3b3f45 : KESTREL.colour);
  for (const [n, x] of stands.entries()) {
    const pose = POSES[(x.does ?? 'stand') as Exclude<Doing, 'walk'>], build = crewBuild(n * 3 + 2), trunk = pose.trunk ?? {}, at = new THREE.Matrix4().makeRotationY(x.turn).multiply(frame.makeRotationX(pose.tip ?? 0)).setPosition(x.at[0], 0, x.at[1]);
    const hold: [number, number] = pose.thing === 'camera' ? [0.62, 0.62] : pose.thing ? [0.24, 0.6] : [0.24, 0.24];
    const a = sides(trunk, pose.left, pose.right, build, hold), b = sides(trunk, { ...pose.left, ...pose.then?.left }, { ...pose.right, ...pose.then?.right }, build, hold), other = new Float32Array(a.position.length / 3 * 4);
    // The weight goes over a little as well: the higher up, the further.
    for (let i = 0, j = 0; i < a.position.length; i += 3, j += 4) { const y = Math.max(0, a.position[i + 1] - 0.1); v.set(b.position[i] - a.position[i] + 0.028 * y, b.position[i + 1] - a.position[i + 1], b.position[i + 2] - a.position[i + 2]).transformDirection(at).multiplyScalar(Math.hypot(b.position[i] - a.position[i] + 0.028 * y, b.position[i + 1] - a.position[i + 1], b.position[i + 2] - a.position[i + 2])); other[j] = v.x; other[j + 1] = v.y; other[j + 2] = v.z; other[j + 3] = n; }
    people.push({ posture: whole(trunk), build, team: colour(x), at, detail: CREW_DETAIL_HIGH }); bodies.push(a); others.push(other);
    if (pose.thing) {
      const hand = (p: Side): THREE.Vector3 => { const j = poseCrew(whole({ ...trunk, ...p }), makeCrewJoints(), build); return (j.hand[0].x < 0 ? j.hand[0] : j.hand[1]).clone(); }, from = hand(pose.right), to = hand({ ...pose.right, ...pose.then?.right });
      if (pose.thing === 'camera') from.set(0, from.y + 0.075, from.z - 0.05), to.copy(from);
      const g = thing(pose.thing, from).applyMatrix4(at), count = g.getAttribute('position').count, far = to.sub(from).length(), d = to.transformDirection(at).multiplyScalar(far), more = new Float32Array(count * 4); for (let i = 0; i < count; i++) more.set([d.x, d.y, d.z, n], i * 4);
      const tone = new THREE.Color(pose.thing === 'cup' ? 0xe9e4da : 0x101113), paint = new Float32Array(count * 3); for (let i = 0; i < count; i++) tone.toArray(paint, i * 3);
      g.setAttribute('aOther', new THREE.BufferAttribute(more, 4)); g.setAttribute('color', new THREE.BufferAttribute(paint, 3)); things.push(g);
    }
  }
  const gone: (() => void)[] = [], cloth = (): THREE.MeshStandardMaterial => { const m = crewMaterial(null, 'staff'); gone.push(() => { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }); return m; };
  /** The figures that `standingCrew` colours, in the poses made here. */
  const dressed = (who: readonly Standing[], in_: readonly Cloud[]): THREE.BufferGeometry => {
    const g = standingCrew(who, 'staff'), p = g.getAttribute('position') as THREE.BufferAttribute, q = g.getAttribute('normal') as THREE.BufferAttribute; let i = 0;
    in_.forEach((c, n) => { for (let j = 0; j < c.position.length; j += 3, i++) { v.fromArray(c.position, j).applyMatrix4(who[n].at); p.setXYZ(i, v.x, v.y, v.z); v.fromArray(c.normal, j).transformDirection(who[n].at); q.setXYZ(i, v.x, v.y, v.z); } });
    gone.push(() => g.dispose()); return g;
  };
  /** Takes the headsets and the caps off those who are not from a team. What was under the cap becomes hair. */
  const plain = (g: THREE.BufferGeometry): void => {
    const kind = onTheHead(), n = kind.length, index = g.index!, i = index.array as Uint32Array, left = new Uint32Array(i.length), main = g.getAttribute('aMain') as THREE.BufferAttribute; let to = 0;
    for (let t = 0; t < i.length; t += 3) { const k = kind[i[t] % n]; if (stands[Math.floor(i[t] / n)].guest && (k === 1 || k === 2)) continue; left[to] = i[t]; left[to + 1] = i[t + 1]; left[to + 2] = i[t + 2]; to += 3; }
    g.setIndex(new THREE.BufferAttribute(left.slice(0, to), 1));
    const bare = g.getAttribute('aBare') as THREE.BufferAttribute;
    for (let j = 0; j < main.count; j++) {
      const who = Math.floor(j / n), k = kind[j % n]; if (!stands[who].guest || bare.getX(j) > 0.7) continue;
      if (k === 3 || k === 4) { const h = k === 3 ? HAIR[(who * 5 + 1) % HAIR.length] : TROUSERS[(who * 3) % TROUSERS.length]; main.setXYZ(j, h[0], h[1], h[2]); }
      bare.setX(j, k === 3 ? 0.5 : 0.25);
    }
  };
  if (stands.length > 0) {
    const g = dressed(people, bodies); if (stands.some((x) => x.guest)) plain(g);
    const all = new Float32Array(others.reduce((s, o) => s + o.length, 0)); let i = 0; for (const o of others) { all.set(o, i); i += o.length; } g.setAttribute('aOther', new THREE.BufferAttribute(all, 4));
    const m = cloth(); alive(m, much, stands.length, 'extras'); const body = new THREE.Mesh(g, m); body.castShadow = body.receiveShadow = true; object.add(body);
    if (things.length > 0) { const kit = mergeGeometries(things), k = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }); alive(k, much, stands.length, 'extras-kit'); object.add(new THREE.Mesh(kit, k)); gone.push(() => { kit.dispose(); k.dispose(); }); for (const t of things) t.dispose(); }
  }

  const walks = them.filter((x) => x.does === 'walk' && x.to), build = crewBuild(5), gait = walks.length > 0 ? stride(build) : null, skin = gait && cloth();
  const walkers = walks.map((x, n) => {
    const g = dressed([{ posture: whole({}), build, team: colour(x), at: new THREE.Matrix4(), detail: CREW_DETAIL_HIGH }], [gait!.frames[0]]), mesh = new THREE.Mesh(g, skin!), far = Math.hypot(x.to![0] - x.at[0], x.to![1] - x.at[1]); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; object.add(mesh);
    // Not everybody sets off at once.
    return { x, mesh, far, gone: 0.22 * far + n * 5.5, beat: 1.02 + 0.07 * n };
  });
  let t = 0;
  const update = (dt: number): void => {
    t += dt;
    stands.forEach((x, n) => { const slow = 0.5 + 0.5 * Math.sin(t * (0.31 + 0.05 * (n % 4)) + n * 2.1), quick = 0.5 + 0.5 * Math.sin(t * 2.3 + n) * Math.sin(t * 1.07 + n * 1.7); much.value[n] = x.does === 'talk' ? (slow > 0.35 ? quick : 0.15 * slow) : x.does === 'cup' ? THREE.MathUtils.smoothstep(Math.sin(t * 0.42 + n), 0.80, 0.97) : slow; });
    for (const w of walkers) {
      const speed = gait!.long / w.beat, once = w.far + 7, went = (w.gone + t * speed) % (once * 2), back = went > once, on = Math.min(back ? went - once : went, w.far), k = back ? 1 - on / w.far : on / w.far, [ax, az] = w.x.at, [bx, bz] = w.x.to!; w.mesh.visible = on < w.far;
      w.mesh.position.set(ax + (bx - ax) * k, 0, az + (bz - az) * k); w.mesh.rotation.y = Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0);
      const f = ((t / w.beat) % 1) * STEPS, i = Math.floor(f) % STEPS, a = gait!.frames[i], b = gait!.frames[(i + 1) % STEPS], u = f - Math.floor(f), p = w.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, q = w.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute, pa = p.array as Float32Array, qa = q.array as Float32Array;
      for (let j = 0; j < pa.length; j++) { pa[j] = a.position[j] + (b.position[j] - a.position[j]) * u; qa[j] = a.normal[j] + (b.normal[j] - a.normal[j]) * u; } p.needsUpdate = q.needsUpdate = true;
    }
  };
  update(0);
  return { object, update, dispose: () => { for (const f of gone) f(); } };
}
