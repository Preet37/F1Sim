import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { installCanvasStub } from './domStub';
import type { PodiumOptions } from '../../src/podium/PodiumScene';
import type { SceneOptions } from '../../src/story/ScenePlayer';
import type { Framing } from '../../src/story/scene/Shots';
import type { Stage } from '../../src/story/scene/Stage';
import type { Place } from '../../src/story/sets';
import type { Flag, Scene, SetId } from '../../src/story/types';

/**
 * Plays a scene without a screen: the real player, the real people and the
 * real rooms, with a clock that runs as fast as it is asked to.
 *
 * Only what draws is left out. Whoever calls this is told about every picture
 * that would have been drawn, just when it would have been.
 */

type Listener = (e: unknown) => void;

/** As much of an element as the scene player and the car's paint ask for. */
class Element {
  className = ''; textContent = ''; type = ''; tabIndex = 0; width = 1; height = 1;
  readonly clientWidth = 1600; readonly clientHeight = 900;
  readonly style = { setProperty(): void {} };
  children: Element[] = [];
  parent: Element | null = null;
  private readonly heard = new Map<string, Set<Listener>>();
  readonly classList = {
    add: (c: string): void => { this.className += ' ' + c; },
    remove: (c: string): void => { this.className = this.className.split(' ').filter((x) => x !== c).join(' '); },
    toggle: (c: string, on: boolean): void => { this.classList.remove(c); if (on) this.classList.add(c); },
  };
  constructor(readonly tag: string) {}
  setAttribute(): void {}
  focus(): void {}
  appendChild(e: Element): Element { e.remove(); e.parent = this; this.children.push(e); return e; }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  replaceChildren(): void { for (const c of [...this.children]) c.remove(); }
  addEventListener(kind: string, f: Listener): void { if (!this.heard.has(kind)) this.heard.set(kind, new Set()); this.heard.get(kind)!.add(f); }
  removeEventListener(kind: string, f: Listener): void { this.heard.get(kind)?.delete(f); }
  closest(tag: string): Element | null { return this.tag === tag ? this : this.parent?.closest(tag) ?? null; }
  click(): void { for (let at: Element | null = this; at; at = at.parent) for (const f of [...at.heard.get('click') ?? []]) f({ target: this }); }
  all(cls: string): Element[] { return [...(this.className.split(' ').includes(cls) ? [this] : []), ...this.children.flatMap((c) => c.all(cls))]; }
}

/** Whether somebody's head or feet are in the picture. */
export function inPicture(f: Framing, o: THREE.Object3D): boolean {
  const cam = new THREE.PerspectiveCamera(f.fov, 1.78, 0.08, 100), v = new THREE.Vector3();
  cam.position.copy(f.eye); cam.lookAt(f.aim); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  return [0.1, 0.9, 1.65].some((y) => { v.set(o.position.x, y, o.position.z).project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; });
}

/** Whoever sits in the van goes along with it, and so does what they hold. They are not furniture, and one can see through its windows. */
const persons = new WeakSet<THREE.Object3D>();
function furniture(o: THREE.Object3D, out: THREE.Object3D[] = []): THREE.Object3D[] {
  if (persons.has(o)) return out;
  const m = o as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) out.push(o);
  for (const c of o.children) furniture(c, out);
  return out;
}

/** Whether the camera sees a point: it is in the picture, and no furniture is in front of it. */
export function inSight(f: Framing, at: THREE.Vector3, room: THREE.Object3D | null): boolean {
  const cam = new THREE.PerspectiveCamera(f.fov, 1.78, 0.08, 100); cam.position.copy(f.eye); cam.lookAt(f.aim); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const v = at.clone().project(cam); if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) return false; if (!room) return true;
  const way = at.clone().sub(f.eye), far = way.length(); room.updateMatrixWorld(true); return new THREE.Raycaster(f.eye, way.normalize(), 0.08, far - 0.01).intersectObjects(furniture(room), false).length === 0;
}

let frames: ((now: number) => void)[] = [];

let player: typeof import('../../src/story/ScenePlayer'), sets: typeof import('../../src/story/sets'), roads: typeof import('../../src/story/sets/roadside'), vans: typeof import('../../src/story/sets/van');

/** The people are imported first: they look for a document to know where they are. */
export async function openStage(): Promise<void> {
  registerHooks({ load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context) });
  player = await import('../../src/story/ScenePlayer'); sets = await import('../../src/story/sets'); roads = await import('../../src/story/sets/roadside'); vans = await import('../../src/story/sets/van');
  installCanvasStub();
  const g = globalThis as unknown as Record<string, unknown> & { document: { createElement: (tag: string) => unknown } }, canvas = g.document.createElement;
  g.document.createElement = (tag: string) => {
    const e = new Element(tag);
    return tag === 'canvas' ? Object.assign(e, { getContext: (canvas('canvas') as { getContext: unknown }).getContext, toDataURL: () => '' }) : e;
  };
  g.ImageData ??= class { readonly data: Uint8ClampedArray; constructor(readonly width: number, readonly height: number) { this.data = new Uint8ClampedArray(width * height * 4); } };
  g.window = { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1 };
  g.requestAnimationFrame = (f: (now: number) => void) => { frames.push(f); return frames.length; };
  g.cancelAnimationFrame = () => { frames = []; };
}

export interface Picture {
  scene: THREE.Scene;
  place: Place;
  /** Everybody there is, seen or not. */
  people: readonly THREE.Object3D[];
  shot: Framing;
  /** The first picture after a cut. The same view again is not one. */
  cut: boolean;
  /** Seconds since the scene began. */
  t: number;
  dt: number;
}

export interface Way { flags?: Flag[]; /** Which answer, counted round. */ pick?: number; /** Presses on after this many seconds, all the time. */ hurry?: number; /** Presses Skip once a second. */ skip?: boolean; fps?: number; options?: SceneOptions }

const opened = new Map<SetId, ArrayBuffer>();
export function fileOf(id: SetId): ArrayBuffer {
  if (!opened.has(id)) {
    const raw = readFileSync(join(process.cwd(), 'public', 'assets', 'story', 'sets', id + '.bin')), plain = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
    opened.set(id, new Uint8Array(plain).buffer as ArrayBuffer);
  }
  return opened.get(id)!;
}

/** Plays it to the end. `seen` is called for each picture. Seconds it took, on its own clock. */
export async function playThrough(scene: Scene, way: Way, seen: (p: Picture) => void): Promise<number> {
  const app = new Element('div'), people: THREE.Object3D[] = [];
  let time = 0, shotAt = 0, cut = false, shot: Framing | null = null;
  let place: Place | null = null;
  const world = new THREE.Scene();
  const stage = {
    scene: world, renderer: {}, fade: 0,
    get held() { return time - shotAt; },
    resize() {}, dispose() {}, warm: async () => {},
    dress(place: { object: THREE.Object3D }) { world.add(place.object); },
    ground(o: THREE.Object3D) { people.push(o); persons.add(o); },
    cut(f: Framing) { cut ||= !shot || shot.eye.distanceTo(f.eye) > 0.4 || shot.aim.clone().sub(shot.eye).angleTo(f.aim.clone().sub(f.eye)) > 0.3; shot = f; shotAt = time; },
    render(dt: number) {
      time += dt;
      // Black: getting ready, and fading out.
      if (stage.fade > 0 && shot) seen({ scene: world, place: place!, people, shot, cut, t: time, dt });
      if (stage.fade > 0) cut = false;
    },
  };
  let over = false, failed: unknown = null;
  frames = [];
  void player.playStaged(app as unknown as HTMLElement, scene, way.flags ?? [], {
    ...way.options,
    screen: {
      stage: () => stage as unknown as Stage,
      place: async (id) => {
        // The van is made in the browser too. Here it is only without its pictures, and without the hedges going by.
        if (id === 'van') {
          const van = vans.vanPlace(scene.light, new THREE.Texture(), null, { lawn: null, road: null, walls: null, paving: null }, () => {});
          van.object.clear().add(van.van.object, van.heron); return place = van;
        }
        const { solid, marks, third, chair } = roads.isRoadside(id) ? roads.openRoadside(id) : sets.openPlace(id, fileOf(id)), object = new THREE.Group();
        for (const m of solid) object.add(m);
        return place = { id, object, solid, marks, third, chair, sky: null, around: null, lamps: [], light() {}, update() {}, dispose() { for (const m of solid) m.geometry.dispose(); } };
      },
    },
  }).then(() => { over = true; }, (err: unknown) => { over = true; failed = err; });

  const step = 1000 / (way.fps ?? 30);
  let now = performance.now() + 1000, asked = 0, pressed = 0, picks = 0;
  while (!over) {
    await new Promise((r) => setImmediate(r));
    const due = frames; frames = [];
    if (due.length === 0) continue;
    now += step;
    for (const f of due) f(now);
    if (time > 600) throw new Error(`${scene.id} does not end`);
    const answers = app.all('scene-answer');
    if (answers.length === 0) asked = time;
    else if (time - asked > (way.hurry ?? 1.5)) { answers[((way.pick ?? 0) + picks++) % answers.length].click(); asked = time; }
    if (way.skip && time - pressed > 1) { pressed = time; app.all('scene-skip')[0]?.click(); }
    if (way.hurry && time - pressed > way.hurry) { pressed = time; app.all('scene-next')[0]?.click(); }
  }
  if (failed) throw failed;
  return time;
}

export interface Lifted { scene: THREE.Scene; people: readonly THREE.Object3D[]; shot: Framing; cut: boolean; t: number; dt: number }
/** The top three on their steps, the same way. */
export async function playCeremony(options: PodiumOptions, seen: (p: Lifted) => void, fps = 30): Promise<number> {
  const podium = await import('../../src/podium/PodiumScene'), app = new Element('div'), people: THREE.Object3D[] = [], world = new THREE.Scene();
  let time = 0, cut = false, shot: Framing | null = null;
  const stage = {
    scene: world, renderer: {}, fade: 0, resize() {}, dispose() {}, warm: async () => {}, dress() {},
    ground(o: THREE.Object3D) { people.push(o); },
    cut(f: Framing) { cut = true; shot = f; },
    render(dt: number) { time += dt; if (shot && stage.fade > 0) { seen({ scene: world, people, shot, cut, t: time, dt }); cut = false; } },
  };
  let over = false, failed: unknown = null;
  frames = [];
  void podium.playPodium(app as unknown as HTMLElement, { ...options, screen: { stage: () => stage as unknown as Stage, place: (async () => ({ object: new THREE.Group() })) as unknown as typeof sets.loadPlace } }).then(() => { over = true; }, (err: unknown) => { over = true; failed = err; });
  let now = performance.now() + 1000;
  while (!over) { await new Promise((r) => setImmediate(r)); const due = frames; frames = []; now += due.length > 0 ? 1000 / fps : 0; for (const f of due) f(now); }
  if (failed) throw failed;
  return time;
}
