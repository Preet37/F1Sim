import * as THREE from 'three';
import './scene/scene.css';
import { estimateSpeechMs } from '../audio/TeamRadio';
import { TEAMS } from '../data/teams';
import { buildCar, type CarVisual } from '../render/CarMesh';
import type { HelmetDesign } from '../career/Identity';
import { button, el } from '../ui/frontendKit';
import { CAST } from './cast';
import type { Actor, Mark, PlayScene, Speak, Spoken } from './contracts';
import { inSeasonTwo } from './index';
import { loadActor, releasePictures, type DriverFace } from './people';
import { papersOf, type Papers } from './people/papers';
import { hatMesh, makeProp } from './people/props';
import { ALBION, KESTREL } from './people/team';
import { allowed } from './only';
import { plainScenes } from './plainScene';
import { Air } from './scene/Air';
import { Room } from './scene/Room';
import { Score } from './scene/Score';
import { Floor, type Spot } from './scene/Floor';
import { alike, Shots, shows, type Framing } from './scene/Shots';
import { route, stand, wings, type Route, type Walk } from './scene/Walks';
import { Stage } from './scene/Stage';
import { loadPlace, type Place, type TeamLook } from './sets';
import { VAN, vanAngle, vanFace, vanLap, vanThing, type VanPlace } from './sets/van';
import type { Act, Answer, Beat, CastId, Flag, Line, Prop, Scene, Shot } from './types';

/**
 * Plays a scene: a room, the people in it, a camera, voices, and the answers.
 *
 * The script says who speaks and what to look at. Everything else a scene needs
 * is worked out here: who stands where, who looks at whom, where the camera can
 * go, when to cut. A device that cannot draw it gets the words alone.
 *
 * Lines go on by themselves. Enter, Space, a tap or A on a pad goes on sooner;
 * Escape goes to the next thing to answer, or to the end.
 */

interface Person {
  id: CastId; actor: Actor; mark: Mark | null; here: boolean;
  /** When somebody who has gone is out of the door. */
  leaves: number;
  /** When somebody who is on the way will have got there, and whether the player pressed on before that. At the next cut a late one is there. */
  until: number; late: boolean;
  /** When somebody who sits down has sat. */
  down: number;
  /** When they are done with what they do with somebody else's hands. */
  busy: number;
}

/** The number of letters, and the number on the car. */
const NUMBER = 19;

export interface SceneOptions {
  speak?: Speak;
  low?: () => boolean;
  /** Where the sound of a place goes. Null when there is no sound yet. */
  sound?: () => { ctx: BaseAudioContext; out: AudioNode } | null;
  /** Whose people and whose rooms these are. Left out, they are Kestrel's. */
  team?: TeamLook & { number: number };
  /** The helmet the player designed, if they did. */
  helmet?: () => HelmetDesign | undefined;
  /** The face they chose. Without one they keep the helmet on. */
  face?: () => DriverFace | null | undefined;
  /** For somebody who is not in the story's own cast. */
  name?: (id: string) => string | undefined;
  /** The player's own name, for the first thing they say in a scene. */
  you?: () => string | undefined;
  /** Moves the furniture before anybody comes in: where people stand, and what stands between them. */
  arrange?: (place: Place, scene: THREE.Scene) => void;
  /** What an answer leads to, when only the game knows. */
  answered?: (index: number) => { lines: (Line | Act)[]; notes: readonly { label: string; good: boolean }[] };
  /** What draws it. A check plays a scene without a screen, and puts its own here. */
  screen?: { stage: (canvas: HTMLCanvasElement, low: boolean) => Stage; place: typeof loadPlace };
}

/** One scene, from the first frame to the last. Rejects, having shown nothing, when it cannot be drawn. */
export async function playStaged(app: HTMLElement, scene: Scene, flags: readonly Flag[], options: SceneOptions = {}, hold?: Promise<void>): Promise<Flag[]> {
  const play = new ScenePlay(app, scene, new Set(flags), options);
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __scene: unknown }).__scene = play;
  try {
    await play.load();
    await hold;
    return await play.run();
  } finally { play.dispose(); }
}

export function stagedScenes(app: HTMLElement, options: SceneOptions = {}): PlayScene {
  const plain = plainScenes(app, options.speak);
  return async (chapter, which, save, hold) => {
    const scene = chapter[which];
    if (!scene) return [];
    try {
      return await playStaged(app, scene, save.flags, options, hold);
    } catch (err) {
      console.warn(`The scene ${scene.id} cannot be staged`, err);
      return plain(chapter, which, save, hold);
    }
  };
}

/**
 * How somebody comes in: `on` walks into the picture that is there already,
 * `cut` is seen in a new one for the last few steps, and `near` is nearly there
 * in it, because nobody wants to look at the place where somebody will be.
 */
type Entrance = 'on' | 'cut' | 'near';
/** Metres between two people who give each other something, or shake hands. */
const REACH = 0.90;
interface WayIn { mark: Mark; way: Route; at: number; how: Entrance }

/** What is looked at past whoever holds it, because only they can read it. */
const READ: ReadonlySet<Prop> = new Set<Prop>(['trace', 'letter', 'post', 'phone', 'page']);

const facingOf = (a: Actor): { x: number; z: number } => ({ x: Math.sin(a.object.rotation.y), z: Math.cos(a.object.rotation.y) });

class ScenePlay {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly caption: HTMLElement;
  private slips: HTMLElement | null = null;
  private readonly words: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly skip: HTMLButtonElement;
  private stage: Stage | null = null;
  private place!: Place;
  private shots!: Shots;
  /** Where people can walk. Only for a scene in which somebody does. */
  private floor: Floor | null = null;
  private view: Framing | null = null;
  private car: CarVisual | null = null;
  private air: Air | null = null;
  private score: Score | null = null;
  private readonly people = new Map<CastId, Person>();
  private readonly given: Flag[] = [];
  private readonly met = new Set<CastId>();
  private readonly voices = new Map<Line, Promise<Spoken | null>>();

  private frame = 0;
  private last = 0;
  private clock = 0;
  private waits: { until: number; done: () => void }[] = [];
  private fadeTo = 1;
  private fadeS = 1.1;
  private skipping = false;
  private gone = false;

  private speaking: { person: Person; voice: ReturnType<Spoken['play']> | null; spoken: Spoken | null } | null = null;
  private shotKey = '';
  private listener: CastId | null = null;
  private holding = new Map<CastId, Prop>();
  /** Two who have come within reach of each other, until the next cut. */
  private pair: Person[] = [];
  /** Who said something last, and to whom. */
  private spoke: [CastId, CastId] | null = null;

  constructor(app: HTMLElement, private readonly scene: Scene, private readonly flags: Set<Flag>, private readonly options: SceneOptions) {
    this.root = el('div', 'scene-play screen' + (scene.brisk ? ' is-brisk' : ''), app);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', scene.caption);
    this.canvas = document.createElement('canvas');
    this.root.appendChild(this.canvas);
    el('div', 'scene-bar is-top', this.root);
    const foot = el('div', 'scene-bar is-foot', this.root);
    this.caption = el('div', 'scene-caption', this.root, scene.caption);
    if (scene.slips?.length) {
      this.slips = el('dl', 'scene-slips', this.root);
      for (const s of scene.slips) { const d = el('div', '', this.slips); el('dt', '', d, s.label); el('dd', '', d, s.value); }
    }
    el('div', 'scene-loading', this.root, 'Loading');
    this.words = el('div', 'scene-words', this.root);
    this.words.setAttribute('aria-live', 'polite');
    this.skip = button('scene-skip', foot, () => this.jump());
    this.skip.textContent = 'Skip';
    this.next = button('scene-next', foot, () => this.go());
    this.next.textContent = 'Next';
    this.next.focus({ preventScroll: true });
    this.root.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('button')) this.go(); });
    window.addEventListener('keydown', this.key, true);
    window.addEventListener('resize', this.size);
  }

  private readonly key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.jump();
  };
  private readonly size = (): void => this.stage?.resize();

  // -------------------------------------------------------------------------
  // Getting ready
  // -------------------------------------------------------------------------

  async load(): Promise<void> {
    const { scene } = this; this.papers = { ...papersOf(scene, this.flags), number: this.options.team?.number };
    const { screen } = this.options, low = this.options.low?.() ?? false;
    const stage = this.stage = screen ? screen.stage(this.canvas, low) : new Stage(this.canvas, low);
    stage.resize();
    const cast = new Set<CastId>(['you', ...scene.there]);
    const lines: Line[] = [], held: [CastId, Prop | null, CastId?][] = [];
    const read = (beats: readonly Beat[]): void => {
      for (const b of beats) {
        if ('ask' in b) { for (const a of b.ask) read(a.then); continue; }
        if ('text' in b) for (const [who, thing] of Object.entries(b.van?.hands ?? {})) if (thing) held.push([who as CastId, thing]);
        if (!('text' in b && b.off)) cast.add(b.who); if (b.prop) held.push([b.who, b.prop, 'act' in b && b.act === 'give' ? 'you' : undefined]);
        if ('text' in b) { lines.push(b); if (!b.off) this.spoke = [b.who, b.on ?? 'you']; } else if (b.act === 'handshake') held.push([b.who, null, this.partner(b.who)]);
      }
    };
    read(scene.beats); this.spoke = null;

    const [place, ...actors] = await Promise.all([
      (screen?.place ?? loadPlace)(scene.set, scene.light, stage.renderer, this.options.team),
      ...[...cast].map(async (id) => [id, await this.cast(id)] as const),
    ]);
    if (this.gone) { place.dispose(); return; }
    this.place = place;
    stage.dress(place, scene.light);
    this.options.arrange?.(place, stage.scene);
    await Promise.all((place.company ?? []).map((c) => c.ready));
    if (this.gone) return;
    for (const [id, actor] of actors) {
      if (!actor) continue;
      this.people.set(id, { id, actor, mark: null, here: false, leaves: Infinity, until: 0, late: false, down: 0, busy: 0 });
      stage.scene.add(actor.object);
      stage.ground(actor.object);
    }
    for (const [who, prop, to] of held) this.people.get(who)?.actor.practise(prop, to && this.people.get(to)?.actor);
    if (scene.carrying) {
      const p = this.people.get(scene.carrying.who);
      if (p) this.give(p, scene.carrying.prop);
    }
    if (scene.set === 'garage') this.park(stage);
    this.put('you', place.marks.driver);
    for (const id of scene.there) this.put(id, this.free()!);
    for (const b of scene.beats) if ('act' in b) {
      const p = this.people.get(b.who), seat = b.act === 'sit' && p?.mark && !p.mark.sit ? place.chair(p.mark) : null;
      if (seat) p!.actor.seat = seat;
    }
    const opens = scene.beats[0]; if (opens && 'text' in opens && opens.van) { this.begun = opens; this.inVan(opens.van); this.angle = opens.van.from ?? null; }
    // After the furniture has been moved.
    // Somebody may only go once they have had their answer.
    const walks = (b: Beat): boolean => ('ask' in b ? b.ask.some((q) => q.then.some(walks)) : 'act' in b && (b.act === 'enter' || b.act === 'leave'));
    if (scene.beats.some(walks)) {
      const people = actors.map(([, a]) => a?.object), rest = stage.scene.children.filter((o) => o !== place.object && !people.includes(o));
      this.floor = new Floor([...place.solid, ...rest], [...Object.values(place.marks), place.third]);
    }
    // Asked for a way once while the screen is black: the first time takes the longest.
    this.floor?.way(place.marks.door, place.marks.a);
    for (const p of this.people.values()) for (let i = 0; i < 40; i++) p.actor.update(0.05);

    this.shots = new Shots(place, new Room(place));
    // Whoever comes in first is looked for where they will stand.
    const first = scene.there[0], come = place.marks.b;
    this.shots.settle(this.eyes('you'), first ? this.eyes(first) : new THREE.Vector3(come.x, 1.6, come.z));
    this.listener = first ?? null;
    this.face();

    // The voices of the first lines have to be here; the rest arrive as it plays.
    const { speak } = this.options;
    if (speak) {
      for (const l of lines) this.voices.set(l, speak(l).catch(() => null));
      await Promise.race([Promise.all(lines.slice(0, 3).map((l) => this.voices.get(l))), new Promise((r) => setTimeout(r, 4000))]);
    }
    this.show(scene.openingShot ?? 'wide', first ?? 'you', null);
    // Everybody is seen once while the screen is still black, so that nobody's entrance is a stutter.
    await stage.warm();
    const hidden = [...this.people.values()].filter((p) => !p.here);
    for (const p of hidden) p.actor.object.visible = true;
    stage.render(0.016);
    for (const p of hidden) p.actor.object.visible = false;
  }

  /** The car, where a garage keeps it: nose to the pit lane. */
  private park(stage: Stage): void {
    const kestrel = TEAMS.find((t) => t.id === 'kestrel')!, team = this.options.team ?? { ...kestrel, number: NUMBER }, low = this.options.low?.() ?? false;
    const car = this.car = buildCar(team.colour, team.accent, { quality: low ? 'low' : 'high', number: team.number, compound: 'medium', empty: true, wing: team.name });
    car.setCockpitVisible(false);
    car.root.position.set(1.35, 0, 0.6);
    stage.scene.add(car.root);
  }

  private papers: Papers = {};
  private async cast(id: CastId): Promise<Actor | null> {
    const { team, helmet, face } = this.options;
    // In the second season his arm is better, and he and Rory have changed teams.
    const second = inSeasonTwo(this.scene.id), moved = second ? { rory: { ...KESTREL, number: ALBION.number }, ivan: { ...ALBION, number: 12 } }[id as string] : undefined;
    const look = { intercom: id === this.scene.intercom, sling: id === 'ivan' && !second && !this.scene.id.startsWith('two'), team: team ? { ...team, name: team.name.toUpperCase() } : moved, helmet: helmet?.(), face: (id === 'you' && face?.()) || undefined, papers: this.papers };
    try {
      return await loadActor(id, look);
    } catch (err) {
      if (id === 'you') return null;
      // While they are being made, somebody stands in for them.
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) return loadActor('owen', look);
      throw err;
    }
  }

  private get empty(): Mark[] {
    const taken = [...this.people.values()].map((p) => p.mark);
    return [this.place.marks.a, this.place.marks.b, this.place.third].filter((m) => !taken.includes(m));
  }
  private free(): Mark | null { return this.empty[0] ?? null; }

  private spot(m: Mark): THREE.Vector3 {
    // Somebody who sits down does it a step behind where they stand.
    const f = m.sit?.back ?? 0;
    return new THREE.Vector3(m.x + Math.sin(m.facing) * f, m.up ?? 0, m.z + Math.cos(m.facing) * f);
  }

  private put(id: CastId, m: Mark): void {
    const p = this.people.get(id);
    if (!p) return;
    p.mark = m;
    p.here = true;
    p.actor.object.position.copy(this.spot(m));
    p.actor.object.rotation.y = m.facing;
    p.actor.object.visible = true;
    if (m.sit) { p.actor.seat = m.sit; p.actor.act('sit'); }
  }

  // -------------------------------------------------------------------------
  // Who looks where
  // -------------------------------------------------------------------------

  /** Where somebody's eyes are, or will be once they have got there. */
  private eyes(id: CastId, out = new THREE.Vector3()): THREE.Vector3 {
    const p = this.people.get(id);
    if (!p) {
      const m = this.place.marks.driver, s = this.spot(m);
      return out.set(s.x, m.sit ? 1.2 : 1.62, s.z);
    }
    p.actor.eyes(out);
    if (p.mark && p.leaves === Infinity && Math.hypot(p.actor.object.position.x - p.mark.x, p.actor.object.position.z - p.mark.z) > 0.6) {
      const s = this.spot(p.mark);
      out.x = s.x; out.z = s.z;
    }
    if (this.clock < p.down) { const { x, z } = facingOf(p.actor), { back } = p.actor.seat; out.x -= x * back; out.z -= z * back; }
    return out;
  }

  private others(...not: CastId[]): THREE.Vector3[] {
    return [...this.people.values()].filter((p) => p.here && !not.includes(p.id)).map((p) => this.eyes(p.id));
  }

  /** Everybody turns to whoever is speaking, and the speaker to whoever it is said to. */
  private face(who: CastId | null = null, to: CastId = 'you', mood: Line['mood'] = 'plain'): void {
    if (who && this.people.get(who)?.here) for (const c of this.place.company ?? []) c.hear(this.eyes(who), mood);
    for (const p of this.people.values()) {
      if (!p.here) continue;
      const at = p.id === who ? to : who ?? (p.id === 'you' ? this.listener : 'you');
      p.actor.look(at && at !== p.id ? this.eyes(at) : null);
    }
  }

  // -------------------------------------------------------------------------
  // The camera
  // -------------------------------------------------------------------------

  private readonly takes = new Map<CastId, number>();
  /** Those who talk most are looked at in more ways. */
  private take(who: CastId): number { const n = this.takes.get(who) ?? 0; this.takes.set(who, n + 1); return who === 'you' ? n : [0, 0, 1, 0, 2][n % 5]; }

  /** What is shown is only on its way up when the shot begins. */
  private raising = false;
  /** Where the camera is in the van, when a line says so. */
  private angle: NonNullable<Line['van']>['from'] | null = null;
  private show(shot: Shot, who: CastId, on: CastId | null, holder?: CastId, still = false, between?: CastId): void {
    const stage = this.stage!;
    const listener = this.listener && this.people.get(this.listener)?.here ? this.listener : this.scene.there[0];
    const partner: CastId = who === 'you' ? listener : on && on !== who ? on : 'you';
    if (!this.people.has('you') && (shot === 'you' || (shot === 'close' && who === 'you'))) { shot = 'react'; on = listener; }
    if (who === 'you' && shot === 'close') shot = 'you';
    if (shot === 'insert' && !this.people.has(holder ?? who)) shot = 'react';
    const subject: CastId = shot === 'you' ? 'you' : shot === 'react' ? on ?? listener : shot === 'over' && who === 'you' && !this.people.has('you') ? listener : who;
    const key = `${this.angle ?? shot}|${subject}|${shot === 'insert' ? holder ?? who : ''}`;
    // The same shot again is the same shot going on.
    if (key === this.shotKey && stage.held < 14) return;
    this.shotKey = key;
    // From two hands there is always a cut. Both have to be back before it is worked out where to look.
    if (this.pair.length > 0 && !between) { this.arrive(); this.part(); }

    let f: Framing, facing: THREE.Vector3 | null = null, broad = false;
    let follow: ((out: THREE.Vector3) => THREE.Vector3) | null = this.people.has(subject) ? (out) => this.people.get(subject)!.actor.eyes(out) : null;
    if (this.scene.set === 'van') (this.place as VanPlace).clear = this.angle === 'road';
    const sits = this.scene.set === 'van' && !!this.people.get(shot === 'insert' ? holder ?? who : subject)?.mark?.sit;
    if (this.angle && this.scene.set === 'van') { f = vanAngle(this.angle); broad = true; follow = null; facing = null; }
    else if (sits && shot === 'two') { f = vanAngle('glass'); broad = true; follow = null; }
    else if (sits && shot === 'insert') {
      const h = this.people.get(holder ?? who)!, thing = h.actor.thing(new THREE.Vector3()) ?? this.eyes(h.id).add(new THREE.Vector3(0, -0.4, 0.35));
      f = this.holding.get(h.id) === 'hat' ? vanLap(thing, this.eyes(h.id)) : vanThing(thing, this.eyes(h.id), h.actor.object.rotation.y, this.holding.get(h.id) === 'page'); follow = null;
    } else if (sits && shot !== 'wide') {
      const at = this.eyes(subject), next = this.people.get(subject === 'you' ? listener : 'you');
      const past = shot === 'over' && next?.mark?.sit && Math.abs(next.mark.z - this.people.get(subject)!.mark!.z) < 0.5 ? this.eyes(next.id) : null;
      f = vanFace(at, this.take(subject), past); facing = this.eyes(subject === 'you' ? listener : 'you');
    } else if (shot === 'wide') { f = this.shots.wide(); broad = true; follow = null; facing = this.eyes('you'); }
    else if (shot === 'two') { f = this.shots.two(this.eyes(who), this.eyes(partner), this.others(who, partner)); broad = true; follow = null; facing = this.eyes(partner); }
    else if (shot === 'insert') {
      const h = this.people.get(holder ?? who)!, yaw = h.actor.object.rotation.y;
      // Where it will be. It is on its way there, or is still in a drawer, when the shot begins.
      const reads = READ.has(this.holding.get(h.id)!), off = reads && !between ? 0.28 : 0.42, there = this.eyes(h.id).add(new THREE.Vector3(Math.sin(yaw) * off, off === 0.42 ? -0.42 : -0.39, Math.cos(yaw) * off));
      // On the held shot of a trophy, follow the bowl above the hands.
      const up = !between && !this.raising && this.holding.get(h.id) === 'trophy' ? new THREE.Vector3() : undefined;
      const find = (out: THREE.Vector3): THREE.Vector3 => {
        const at = h.actor.thing(out, up);
        if (!at || at.distanceTo(there) >= 0.6) return out.copy(there);
        return up ? at.addScaledVector(up, 0.13) : at;
      };
      const thing = this.raising && reads ? there.clone() : find(new THREE.Vector3());
      f = between ? this.shots.hands(this.eyes(h.id), this.eyes(between), this.others(h.id, between)) : reads ? this.shots.reading(thing, yaw) : this.shots.insert(thing, h.id === 'you' ? this.eyes(listener) : this.eyes('you'), this.holding.get(h.id) === 'box');
      // All five columns: it is the last one that matters, and it is at the top on the right.
      if (this.holding.get(h.id) === 'page' && !between) { f.fov = 41; f.aim.add(new THREE.Vector3(Math.sin(yaw) * 0.075, 0, Math.cos(yaw) * 0.075)); }
      if (up) f.fov = 43;
      follow = between ? null : find;
      facing = null;
    } else {
      const from: CastId = subject === 'you' ? listener : shot === 'react' && who !== subject ? (who === 'you' ? 'you' : 'you') : partner === subject ? 'you' : partner;
      const at = this.eyes(subject), to = this.eyes(from);
      f = shot === 'medium' ? this.shots.medium(at, to, this.others(subject, from), from === 'you')
        : shot === 'over' && from !== subject ? this.shots.over(at, to, this.others(subject, from), from === 'you')
        : this.shots.close(at, to, this.others(subject, from), from === 'you', this.take(subject));
      facing = to;
    }
    if (this.view && !alike(this.view, f)) this.arrive();
    this.view = f;
    stage.cut(f, still ? null : follow, facing, broad);
  }

  /** How far apart two people stand who give each other something. */
  private near(p: Person, q: Person): { spots: [THREE.Vector3, THREE.Vector3]; facing: number } {
    const a = p.actor.object.position, b = q.actor.object.position, way = b.clone().sub(a).setY(0), far = way.length(), step = Math.max(0, far - REACH) / 2; way.divideScalar(far || 1);
    return { spots: [a.clone().addScaledVector(way, step), b.clone().addScaledVector(way, -step)], facing: Math.atan2(way.x, way.z) };
  }
  /** They are back where they stood. Only behind a cut. */
  private part(): void {
    for (const p of this.pair) {
      if (!p.here || !p.mark || p.mark.sit) continue;
      for (let left = p.busy - this.clock; left > 0; left -= 0.05) p.actor.update(0.05);
      p.actor.object.position.copy(this.spot(p.mark)); p.actor.object.rotation.y = p.mark.facing; for (let i = 0; i < 12; i++) p.actor.update(0.05);
    }
    this.pair = [];
  }

  /**
   * A cut hides what nobody wants to wait for: whoever is late has got there, and
   * whoever has gone is gone. The time that takes goes by for everybody on their
   * way, so that nobody arrives where somebody is only just getting up.
   */
  private arrive(): void {
    const people = [...this.people.values()], skip = Math.max(0, ...people.filter((p) => p.late && p.here).map((p) => p.until - this.clock));
    for (const p of people) {
      if (skip > 0 && p.until > this.clock) { for (let t = 0; t < skip; t += 0.05) p.actor.update(0.05); p.until -= skip; p.leaves -= skip; }
      if (p.leaves < Infinity && (p.late || this.clock > p.leaves)) { p.actor.object.visible = false; p.leaves = Infinity; }
      p.late = false;
      for (let i = 0; i < 20 && p.here && p.actor.fetching; i++) p.actor.update(0.05);
    }
  }

  // -------------------------------------------------------------------------
  // Time
  // -------------------------------------------------------------------------

  private readonly loop = (now: number): void => {
    if (this.gone) return;
    this.frame = requestAnimationFrame(this.loop);
    // A tab that was put away carries on where it was.
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.clock += dt;
    const { stage } = this;
    if (!stage) return;
    stage.fade += Math.sign(this.fadeTo - stage.fade) * Math.min(Math.abs(this.fadeTo - stage.fade), dt / this.fadeS);
    const s = this.speaking;
    if (s?.voice && s.spoken) s.person.actor.mouth(s.spoken.mouthAt(s.voice.at()));
    // With nothing to hear, a moving mouth is only somebody chewing. The words are on the screen.
    else if (s) s.person.actor.mouth({ closed: 0.2 });
    for (const p of this.people.values()) {
      if (!p.actor.object.visible) continue;
      p.actor.update(dt);
      const at = p.actor.object;
      if (this.clock > p.leaves && !(this.view && shows(this.view, at.position.x, at.position.z, this.stage!.wide))) { at.visible = false; p.leaves = Infinity; }
    }
    const heat = this.arguing; if (heat) { const t = this.clock; heat.actor.mouth({ open: 0.55 * Math.max(0, Math.sin(t * 13)) * Math.max(0, Math.sin(t * 2.1) + 0.5), wide: 0.3 * Math.max(0, Math.sin(t * 7.3)) }); }
    this.place.update(dt); this.steer();
    stage.render(dt);
    const due = this.waits.filter((w) => w.until <= this.clock);
    if (due.length > 0) {
      this.waits = this.waits.filter((w) => w.until > this.clock);
      for (const w of due) w.done();
    }
  };

  private goOn: (() => void) | null = null;
  private go(): void { const f = this.goOn; this.goOn = null; f?.(); }
  private jump(): void { this.skipping = true; this.leave?.(); this.go(); }
  /** Walks away from a question. Only a brisk scene can be left in the middle of one. */
  private leave: (() => void) | null = null;

  /** Until the time is up, or the player has had enough. True when it was the player. */
  private wait(seconds: number): Promise<boolean> {
    return new Promise((r) => {
      const w = { until: this.clock + seconds, done: () => { this.goOn = null; r(false); } };
      this.waits.push(w);
      this.goOn = () => { this.waits = this.waits.filter((q) => q !== w); r(true); };
    });
  }

  // -------------------------------------------------------------------------
  // The scene
  // -------------------------------------------------------------------------

  async run(): Promise<Flag[]> {
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
    this.root.classList.add('is-on');
    const sound = this.options.sound?.();
    if (sound) {
      this.air = new Air(sound.ctx, sound.out, this.scene.set, this.scene.light);
      this.score = new Score(sound.ctx, sound.out);
      void this.score.ready();
    }
    // Long enough to be read, whatever it says.
    await this.wait(this.scene.brisk ? 1.2 : Math.max(2.2, 1 + this.scene.caption.split(' ').length * 0.24));
    this.caption.classList.add('is-gone');
    this.slips?.classList.add('is-on');
    await this.play(this.scene.beats);
    this.words.replaceChildren();
    this.skipping = false;
    this.fadeTo = 0;
    this.fadeS = 0.7;
    this.root.classList.add('is-off');
    this.air?.fade(0.8);
    this.score?.fade(2.4);
    await this.wait(0.9);
    return this.given;
  }

  private async play(beats: readonly Beat[]): Promise<void> {
    for (const [i, b] of beats.entries()) {
      if (this.gone || (this.scene.brisk && this.skipping)) return;
      if (this.scene.brisk && 'text' in b && 'ask' in (beats[i + 1] ?? {})) continue;
      if ('ask' in b) {
        const line = this.scene.brisk ? beats[i - 1] : undefined;
        if (allowed(b.only, this.flags)) await this.ask(b.ask, line && 'text' in line ? line : undefined);
      } else if (allowed(b.only, this.flags)) {
        if ('text' in b) await this.say(b); else await this.act(b);
      }
      const you = this.people.get('you');
      if (you?.mark?.sit) { you.actor.act('sit'); }
    }
  }

  /** The van pulls away, or stops, and people are in other seats than before. Nobody is seen getting there. */
  private inVan(v: NonNullable<Line['van']>): void {
    const place = this.place as VanPlace; if (!place.van) return;
    this.shotKey = '';
    if (v.does) place.cue(v.does);
    if (v.heron) place.heron.visible = true;
    if (v.shelf && place.van.shelf.children.length === 0) place.van.shelf.add(hatMesh(this.papers.number));
    for (const [id, mood] of Object.entries(v.feels ?? {})) this.people.get(id as CastId)?.actor.feel(mood!);
    if (v.argues) this.arguing = this.people.get(v.argues as CastId) ?? null;
    for (const [id, thing] of Object.entries(v.hands ?? {})) { const p = this.people.get(id as CastId); if (!p) continue; if (thing) for (const [who, had] of this.holding) if (had === thing) { this.holding.delete(who); this.people.get(who)?.actor.hold(null); } p.actor.hold(thing ?? null); if (thing) this.holding.set(p.id, thing); else this.holding.delete(p.id); for (let i = 0; i < 40; i++) p.actor.update(0.05); }
    for (const [id, seat] of Object.entries(v.seats ?? {})) this.sitIn(id as CastId, VAN[seat!]);
    // Whoever is in it goes where it goes.
    for (const p of this.people.values()) (p.mark?.sit ? place.van.object : this.stage!.scene).add(p.actor.object);
  }
  /** The first line, when the van is where it says already. */
  private begun: Line | null = null;
  /** Somebody who is heard by the others and not by us. */
  private arguing: Person | null = null;
  private sitIn(id: CastId, m: Mark): void {
    const p = this.people.get(id); if (!p) return;
    if (!m.sit) p.actor.act('stand');
    this.put(id, m); for (let i = 0; i < 50; i++) p.actor.update(0.05);
  }

  private async say(l: Line, line: Line = l): Promise<void> {
    if (this.skipping) { if (l.van) this.inVan(l.van); return; }
    if (l.off) { await this.announce(l); return; }
    if (l.van && l !== this.begun) this.inVan(l.van);
    const p = this.people.get(l.who);
    if (l.who !== 'you') this.listener = l.who;
    this.spoke = [l.who, l.on ?? 'you'];
    // The tune is for the letters, and for what is hard to say.
    if (l.prop === 'letter' || l.prop === 'post' || (l.wait && l.wait >= 0.5 && (l.mood === 'quiet' || l.mood === 'sad' || l.mood === 'warm'))) this.score?.play();
    if (l.wait) { this.words.replaceChildren(); await this.wait(l.wait); if (this.skipping) return; }
    const to: CastId = l.on && l.shot !== 'react' ? l.on : 'you';
    if (l.prop && p) this.give(p, l.prop);
    this.face(l.who, l.who === 'you' ? this.listener! : to, l.mood);
    if (l.car && this.car) p?.actor.look(this.car.root.position.clone().setY(0.55));
    if (l.reaction) this.people.get(to)?.actor.feel(l.reaction);
    for (const q of this.people.values()) q.actor.read(q === p && !!l.prop && this.holding.get(q.id) === l.prop);
    const holder = l.prop ? [...this.holding].find(([, q]) => q === l.prop)?.[0] : undefined;
    this.angle = l.van?.from ?? null;
    this.show(l.shot ?? 'close', l.who, l.on ?? null, holder);
    p?.actor.feel(l.mood ?? 'plain');
    if (!l.text) { this.words.replaceChildren(); await this.wait(l.van?.hold ?? 2); return; }

    const spoken = await this.voiceOf(line);
    if (this.skipping) return;
    if (l.gesture) p?.actor.act(l.gesture);
    this.write(l);
    if (l.radioClicks) this.air?.radioClicks();
    p?.actor.talking(true);
    const voice = spoken?.play() ?? null;
    if (p) this.speaking = { person: p, voice, spoken };
    await this.wait(spoken ? spoken.seconds : estimateSpeechMs(l.text) / 1000);
    voice?.stop();
    p?.actor.mouth({});
    p?.actor.talking(false);
    this.speaking = null;
    if (!this.skipping) await this.wait(0.28);
  }

  /**
   * The recording of a line. They are all asked for while the scene is made ready, and the
   * sound may have been asleep just then: a tab in the background, headphones being changed.
   * So whoever has no voice by their turn is asked for once more.
   */
  private async voiceOf(l: Line): Promise<Spoken | null> {
    return await this.voices.get(l) ?? await this.options.speak?.(l).catch(() => null) ?? null;
  }

  /** Somebody nobody sees, over the loudspeakers. Everybody listens, and the picture is of the room. */
  private async announce(l: Line): Promise<void> {
    this.show(l.shot ?? 'wide', this.scene.there[0], null);
    const spoken = await this.voiceOf(l);
    if (this.skipping) return;
    this.words.replaceChildren();
    el('span', 'scene-who', this.words, l.off!);
    el('span', 'scene-line', this.words, l.text);
    const voice = spoken?.play() ?? null;
    await this.wait(spoken ? spoken.seconds : estimateSpeechMs(l.text) / 1000);
    voice?.stop();
    if (!this.skipping) await this.wait(0.28);
  }

  /** There is one steering wheel: the one in her hands, or the one she has let go of. */
  private steer(): void { const v = (this.place as VanPlace).van; if (v) v.wheel.visible = ![...this.holding.values()].includes('wheel'); }

  private give(p: Person, prop: Prop): void {
    if ([...this.holding.values()].includes(prop)) return;
    if (this.scene.papers && this.holding.get(p.id) === 'box') this.setDown(p);
    p.actor.hold(prop);
    this.holding.set(p.id, prop);
    // The hand has to have come up before the camera looks for what is in it.
    for (let i = 0; i < 30; i++) p.actor.update(0.03);
  }

  /** A box is too big to go back into a pocket. It is on the floor beside them. */
  private setDown(p: Person): void {
    const box = makeProp('box', this.papers).object, { x, z } = facingOf(p.actor), at = p.actor.object.position;
    box.position.set(at.x + x * 0.10 + z * 0.46, 0.10, at.z + z * 0.10 - x * 0.46); box.rotation.y = p.actor.object.rotation.y + 0.2;
    this.stage!.scene.add(box);
  }

  private write(l: Line): void {
    this.words.replaceChildren();
    this.words.classList.toggle('is-you', l.who === 'you');
    const known = this.options.name?.(l.who), first = !this.met.has(l.who) && (l.who === 'you' ? !!this.options.you?.() : !known);
    // The first time in a scene somebody has a whole name, and a reason to be there.
    this.met.add(l.who);
    const who = el('span', 'scene-who' + (first ? ' is-new' : ''), this.words, l.who === 'you' ? (first ? this.options.you!()! : 'You') : known ?? (first ? CAST[l.who].name : CAST[l.who].name.split(' ')[0]));
    if (first) el('span', 'scene-role', who, l.who === 'you' ? 'You' : CAST[l.who].role);
    el('span', 'scene-line', this.words, l.text);
  }

  private async act(a: Act): Promise<void> {
    const p = this.people.get(a.who);
    if (!p) return;
    this.words.replaceChildren();
    let secs = a.secs ?? 0, walk = 0;
    if (a.act === 'enter') {
      const wide = (a.shot ?? 'wide') === 'wide', again = wide && this.shotKey.startsWith('wide') && !this.skipping;
      let come = await this.wayIn(p, !again ? 'cut' : [...this.people.values()].some((q) => q.late) ? 'near' : 'on', a.prop ? 0.5 : 0); // What they carry is in the picture before they are.
      if (await this.letPass(come.at - this.clock)) come = await this.wayIn(p, again ? 'near' : 'cut');
      const { mark: m, way } = come;
      p.mark = m; p.leaves = Infinity;
      p.here = true;
      if (a.prop) { p.actor.hold(a.prop); this.holding.set(a.who, a.prop); }
      p.actor.object.visible = true;
      walk = p.actor.walkTo(this.spot(m), way.facing, way.by);
      if (m.sit) secs = walk; else secs ||= Math.max(1.2, walk - 0.7);
      this.listener = a.who;
      this.face(a.who);
      // They walk into a picture that is there already, and it goes on. If they had to come out of nowhere it would be another one.
      if (!again || come.how === 'near') this.show(again && this.people.has('you') ? 'over' : a.shot ?? 'wide', a.who, null, undefined, wide);
    } else if (a.act === 'leave') {
      const { x, z } = this.place.marks.door, out = (): Route => route(this.floor!, p.actor, { x, z }, null, this.standing(p), this.walking(p));
      let way = out();
      if (await this.letPass(way.wait)) way = out();
      walk = p.actor.walkTo(new THREE.Vector3(x, 0, z), way.facing, way.by);
      p.mark = null; p.here = false; p.leaves = this.clock + walk;
      p.actor.look(null);
      if (this.listener === a.who) this.listener = [...this.people.values()].find((q) => q.here && q.id !== 'you')?.id ?? null;
      this.show(a.shot ?? 'wide', a.who, null);
      secs ||= Math.min(2, walk);
    } else {
      const other = a.act === 'give' ? this.people.get('you') : a.act === 'handshake' ? this.people.get(this.partner(a.who)) : undefined;
      if (other && other !== p && other.here) secs = await this.together(p, other, a);
      else {
        const long = p.actor.act(a.act, a.prop);
        if (a.act === 'sit') p.down = this.clock + long;
        if (a.prop) this.holding.set(a.who, a.prop);
        this.raising = a.act === 'show'; this.show(a.shot ?? 'two', a.who, null, a.who); this.raising = false;
        secs ||= Math.min(long, 2.2);
      }
    }
    if (walk > 0) p.until = this.clock + walk;
    if (this.skipping || await this.wait(secs)) p.late = walk > 0;
    if (a.act === 'enter' && p.mark?.sit) { if (p.late) this.arrive(); p.actor.seat = p.mark.sit; p.actor.act('sit'); }
  }

  /** Whom somebody has just talked to. */
  private partner(who: CastId): CastId { const s = this.spoke; return s?.[0] === who ? s[1] : s?.[1] === who ? s[0] : who === 'you' ? this.listener! : 'you'; }

  /** Something two people do with their hands. They have to stand closer for it: behind a cut they do already, and if there is none they come. Seconds until it can go on. */
  private async together(p: Person, q: Person, a: Act): Promise<number> {
    const shot = a.shot ?? 'two', both = [p, q], cut = shot === 'insert' || this.shotKey !== `${shot}|${p.id}|`;
    if (a.act === 'give' && a.prop) { this.holding.delete(p.id); this.holding.set(q.id, a.prop); }
    if (this.skipping) { if (a.prop) { p.actor.hold(null); q.actor.hold(a.prop); } return 0; }
    if (cut) this.part();
    if (a.act === 'give' && a.prop) p.actor.hold(a.prop, true);
    const { spots, facing } = this.near(p, q);
    if (cut) both.forEach((r, i) => { r.actor.object.position.copy(spots[i]); r.actor.object.rotation.y = facing + i * Math.PI; for (let k = 0; k < 20; k++) r.actor.update(0.05); });
    this.show(shot, p.id, q.id, p.id, false, q.id);
    for (const r of both) r.actor.look(this.eyes(r === p ? q.id : p.id));
    this.pair = both;
    if (!cut) { const secs = both.map((r, i) => r.actor.walkTo(spots[i], facing + i * Math.PI)); await this.wait2(Math.max(...secs)); if (this.gone) return 0; } else await this.wait2(0.25);
    const long = a.act === 'give' ? p.actor.give(q.actor) : p.actor.shake(q.actor);
    for (const r of both) r.busy = this.clock + long;
    return a.secs ?? long - 0.35;
  }

  /** Waits for somebody to be out of the way. True when the player pressed on instead: then the next cut takes them out of it. */
  private async letPass(seconds: number): Promise<boolean> {
    if (seconds < 0.05 || this.skipping || !await this.wait(seconds)) return false;
    for (const q of this.people.values()) q.late ||= this.clock < q.until;
    return true;
  }

  // Who is in whose way.
  private standing(p: Person): Spot[] { return [...this.people.values()].filter((q) => q !== p && q.here && q.mark && (q.late || this.clock >= q.until)).map((q) => q.late ? this.spot(q.mark!) : q.actor.ahead(0)); }
  private walking(p: Person): Walk[] { return [...this.people.values()].filter((q) => q !== p && !q.late && this.clock < q.until && q.actor.object.visible).map((q) => ({ seconds: q.until - this.clock, at: (t) => q.actor.ahead(t), leaves: q.leaves < Infinity })); }

  /**
   * Where somebody who comes in goes to stand, and how, and when they set off.
   * Nobody who has just come in sits down in somebody's chair.
   */
  private async wayIn(p: Person, how: Entrance, ahead = 0): Promise<WayIn> {
    const { door, b } = this.place.marks, empty = this.empty, free = empty.filter((m) => !m.sit), many = this.walking(p).length > 0;
    let best: WayIn | null = null, least = Infinity, asked = 0;
    // With somebody else on the way out, a place further from them can be the quicker one.
    for (const [i, mark] of (free.length > 0 ? free : empty.length > 0 ? empty : [b]).slice(0, many ? 3 : 1).entries()) {
      const to = this.spot(mark), from = how === 'on' ? wings(this.floor!, this.view!, door, to, this.scene.set === 'paddock', this.stage!.wide, ahead) : [door];
      for (const [k, start] of from.entries()) {
        // One in each picture, so that thinking about it is not a stutter.
        if (asked++ > 0) await this.wait2(0);
        const way = route(this.floor!, p.actor, to, mark.facing, this.standing(p), this.walking(p), start, how === 'on' ? Infinity : how === 'near' ? 0.9 : 3.4), at = this.clock + way.wait, cost = at + way.seconds * 0.5 + i * 0.8 + k * 0.3;
        if (cost < least && (how !== 'on' || way.long < 5.2)) { least = cost; best = { mark, way, at, how }; }
      }
    }
    if (!best) return this.wayIn(p, 'near');
    stand(p.actor, best.way.by);
    return best;
  }

  /** A wait the player cannot cut short. */
  private wait2(seconds: number): Promise<void> {
    return new Promise((done) => { this.waits.push({ until: this.clock + seconds, done }); });
  }

  /** With a line, whoever says it is still saying it while the answers are there. */
  private async ask(answers: Answer[], line?: Line): Promise<void> {
    if (this.skipping) this.arrive();
    this.skipping = false;
    if (line) this.listener = line.who;
    this.angle = null;
    if (this.listener) { this.face(this.listener); this.show(line?.shot ?? 'over', this.listener, null); }
    this.words.replaceChildren();
    const list = el('div', 'scene-answers' + (line ? ' with-question' : ''), this.root);
    const hush = line ? this.asking(line, list) : null;
    const picked = await new Promise<Answer | null>((done) => {
      if (line) this.leave = () => done(null);
      const all = answers.map((a, i) => {
        const b = button('scene-answer', list, () => done(a));
        el('span', 'scene-answer-n', b, String(i + 1));
        const text = el('span', 'scene-answer-text', b, a.say);
        if (a.hint) el('span', 'scene-answer-hint', text, a.hint);
        return b;
      });
      const pick = (e: KeyboardEvent): void => {
        const n = Number(e.key);
        if (n >= 1 && n <= all.length) { e.preventDefault(); all[n - 1].click(); }
      };
      window.addEventListener('keydown', pick);
      this.root.classList.add('is-asking');
      this.offAsk = () => window.removeEventListener('keydown', pick);
      all[0].focus({ preventScroll: true });
    });
    this.offAsk();
    this.offAsk = () => {};
    this.leave = null;
    hush?.();
    // A second Escape was for the question, not for what is said back.
    this.skipping = false;
    this.root.classList.remove('is-asking');
    this.slips?.classList.remove('is-on');
    list.remove();
    this.next.focus({ preventScroll: true });
    if (!picked) { this.skipping = true; return; }
    for (const f of picked.sets ?? []) { this.flags.add(f); this.given.push(f); }
    const said: Line = { who: 'you', text: picked.say, shot: 'you', ...(line && { mood: line.mood === 'worried' ? 'plain' : 'dry' }), ...(picked.aloud && { aloud: picked.aloud }) };
    const { speak } = this.options;
    if (speak) this.voices.set(said, speak(said).catch(() => null));
    const led = this.options.answered?.(answers.indexOf(picked));
    if (speak) for (const l of led?.lines ?? []) if ('text' in l) this.voices.set(l, speak(l).catch(() => null));
    if (line) {
      // Said out loud, with what it did above it. Pressing on goes straight to the next question.
      const row = this.notes(led?.notes ?? []);
      await this.say(said);
      if (!this.skipping && row.childElementCount > 0) await this.wait(0.5);
      row.remove();
      if (!this.skipping) await this.play(led?.lines ?? []);
      return;
    }
    await this.say(said);
    await this.play(led ? led.lines : picked.then);
    if (!led?.notes.length) return;
    // What came of it stays up until it has been read.
    this.words.replaceChildren();
    const notes = this.notes(led.notes);
    this.skipping = false;
    await this.wait(2.2 + led.notes.length * 0.8);
    notes.classList.add('is-gone');
  }
  private offAsk: () => void = () => {};

  /** Asks out loud, over the answers. Returns what stops it. */
  private asking(l: Line, list: HTMLElement): () => void {
    const p = this.people.get(l.who), asked = el('div', 'scene-asked', list);
    el('span', 'scene-who', asked, this.options.name?.(l.who) ?? l.who);
    if (l.lead) el('span', 'scene-lead', asked, l.lead);
    if (l.quote) el('span', 'scene-lead', asked, 'You said: “' + l.quote + '”');
    el('span', 'scene-line', asked, l.text);
    p?.actor.feel(l.mood ?? 'plain');
    p?.actor.talking(true);
    let over = false, voice: ReturnType<Spoken['play']> | null = null;
    const stop = (): void => {
      if (over) return;
      over = true;
      voice?.stop();
      p?.actor.mouth({});
      p?.actor.talking(false);
      this.speaking = null;
    };
    void (this.voices.get(l) ?? Promise.resolve(null)).then((spoken) => {
      if (over || this.gone) return;
      voice = spoken?.play() ?? null;
      if (p) this.speaking = { person: p, voice, spoken };
      void this.wait2(spoken ? spoken.seconds : estimateSpeechMs((l.lead ?? '') + l.text) / 1000).then(stop);
    });
    return stop;
  }

  /** What an answer did, for as long as it is left there. */
  private notes(notes: readonly { label: string; good: boolean }[]): HTMLElement {
    const row = el('div', 'scene-notes', this.root);
    for (const n of notes) el('span', 'scene-note ' + (n.good ? 'good' : 'bad'), row, n.label);
    return row;
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.offAsk();
    window.removeEventListener('keydown', this.key, true);
    window.removeEventListener('resize', this.size);
    this.speaking?.voice?.stop();
    for (const p of this.people.values()) p.actor.dispose();
    this.car?.dispose();
    this.air?.stop();
    this.score?.stop();
    this.stage?.dispose();
    releasePictures();
    this.root.remove();
  }
}
