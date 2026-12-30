import * as THREE from 'three';
import '../story/scene/scene.css';
import './podium.css';
import type { HelmetDesign } from '../career/Identity';
import { crowdMaterial, scattered, Wardrobe, type Spectator } from '../render/Crowd';
import { wantCrowd } from '../render/WorldAssets';
import type { Actor } from '../story/contracts';
import { loadActor, releasePictures, type DriverFace } from '../story/people';
import { Air } from '../story/scene/Air';
import type { Framing } from '../story/scene/Shots';
import { Stage } from '../story/scene/Stage';
import { loadPlace } from '../story/sets';
import type { CastId, Light, Prop } from '../story/types';
import { button, el } from '../ui/frontendKit';
import { ANTHEM_S, PodiumSound } from './Anthem';
import { Flags } from './Flags';
import { Champagne, Confetti } from './Showers';

/**
 * The top three, on the steps, in the order it happens on a real Sunday.
 *
 * They are called out one by one, third first and the winner last. They stand
 * still with their hands down while the flags go up. A guest hands the winner
 * their cup, then second, then third. Then the champagne, at each other and at
 * whoever is underneath, and last of all what the player sees from up there.
 * It can be left at any moment, and a device that cannot draw it goes to the page.
 */

export interface PodiumGuest { first: string; last: string; team: string; colour: number; accent: number; number: number; helmet: HelmetDesign; nationality?: string; me: boolean; /** Only ever the player's. */ face?: DriverFace | null }
export interface PodiumOptions {
  /** Winner first. */
  top: readonly PodiumGuest[];
  /** Over their heads, and on the opening picture. */
  place: string; sub: string;
  light: Light; low: boolean;
  sound?: () => { ctx: BaseAudioContext; out: AudioNode } | null;
  /** What draws it. A check plays it without a screen, and puts its own here. */
  screen?: { stage: (canvas: HTMLCanvasElement, low: boolean) => Stage; place: typeof loadPlace };
}

/** Where the steps are: the winner's, then second on their right, then third. */
const STEPS = [{ x: 0, y: 0.765 }, { x: -1.62, y: 0.545 }, { x: 1.62, y: 0.385 }];
const FRONT = -0.45, GROUND = -6.4;
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** White letters are not read on it. */
const pale = (c: number): boolean => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 150;

interface Cue { at: number; run: () => void }

export async function playPodium(app: HTMLElement, options: PodiumOptions): Promise<void> {
  const show = new Ceremony(app, options);
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __podium: unknown }).__podium = show;
  try { await show.load(); await show.run(); } finally { show.dispose(); }
}

class Ceremony {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly caption: HTMLElement;
  private readonly plate: HTMLElement;
  private stage: Stage | null = null;
  private readonly actors: Actor[] = [];
  private readonly bits: { dispose(): void }[] = [];
  private confetti!: Confetti;
  private champagne!: Champagne;
  private flags!: Flags;
  /** Whoever hands over the cups. */
  private guest!: Actor;
  private music: PodiumSound | null = null;
  private air: Air | null = null;
  private frame = 0; private last = 0; private clock = 0; private ends = Infinity;
  private cues: Cue[] = [];
  private done: (() => void) | null = null;
  private left = false;

  constructor(app: HTMLElement, private readonly o: PodiumOptions) {
    this.root = el('div', 'scene-play podium-play screen', app);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Podium, ' + o.place);
    this.canvas = document.createElement('canvas');
    this.root.appendChild(this.canvas);
    el('div', 'scene-bar is-top', this.root);
    const foot = el('div', 'scene-bar is-foot', this.root);
    this.caption = el('div', 'podium-title', this.root);
    el('strong', '', this.caption, o.place);
    el('span', '', this.caption, o.sub);
    el('div', 'scene-loading', this.root, 'Loading');
    this.plate = el('div', 'podium-plate', this.root);
    this.plate.setAttribute('aria-live', 'polite');
    const skip = button('scene-skip', foot, () => this.leave());
    skip.textContent = 'Skip';
    skip.focus({ preventScroll: true });
    window.addEventListener('keydown', this.key, true);
    window.addEventListener('resize', this.size);
  }

  private readonly key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    this.leave();
  };
  private readonly size = (): void => this.stage?.resize();

  /** Fades out, and goes. */
  private leave(): void { if (this.left) return; this.left = true; this.music?.stop(); if (!this.done) return; this.ends = Math.min(this.ends, this.clock + 0.45); this.air?.fade(0.5); }

  async load(): Promise<void> {
    const { top, light, low, place, screen } = this.o, winner = top[0];
    const stage = this.stage = screen ? screen.stage(this.canvas, low) : new Stage(this.canvas, low);
    const [set, sheet, guest, ...people] = await Promise.all([
      (screen?.place ?? loadPlace)('podium', light, stage.renderer, { colour: pale(winner.colour) ? 0x18212e : winner.colour, accent: winner.accent, name: place }),
      wantCrowd().catch(() => null),
      loadActor('backer' as CastId, { seed: 'guest' }),
      ...top.map((g) => loadActor('you', { team: { colour: g.colour, accent: g.accent, name: g.team.toUpperCase(), number: g.number }, helmet: g.helmet, face: g.face ?? undefined, seed: g.last + g.number })),
    ]);
    stage.dress(set, light);
    people.forEach((a, i) => {
      a.object.position.set(STEPS[i].x, STEPS[i].y, FRONT);
      a.feel(i === 0 ? 'amused' : 'proud');
      this.actors.push(a);
      stage.scene.add(a.object);
      stage.ground(a.object);
    });
    this.guest = guest; guest.object.visible = false; guest.object.position.set(0, 0, 1); stage.scene.add(guest.object); stage.ground(guest.object);
    // How to hold a cup and how to hand it over is worked out now: later it would be a jerk in the picture.
    people.forEach((a, i) => { const prop: Prop = i === 0 ? 'cup' : 'trophy'; a.hold(prop); a.hold('bottle'); a.hold(null); guest.practise(prop, a); });
    this.flags = new Flags(top.map((g) => g.nationality ?? ''), STEPS.map((s) => s.x)); this.bits.push(this.flags); stage.scene.add(this.flags.object);
    if (sheet) {
      const fans = [winner.colour, winner.accent, winner.colour, 0xf2f2f2], material = crowdMaterial(sheet, low ? 'low' : 'high', light === 'night');
      material.envMapIntensity = light === 'night' ? 0.5 : 0.9;
      this.bits.push(material);
      for (const m of scattered(this.crowd(fans, low), material, 60)) { this.bits.push(m.geometry); stage.scene.add(m); }
    }
    this.confetti = new Confetti([winner.colour, winner.accent, 0xf5f5f5, 0xe0b44c], low ? 450 : 1500);
    this.champagne = new Champagne(low ? 500 : 1500);
    stage.scene.add(this.confetti.object, this.champagne.object);
    this.bits.push(this.confetti, this.champagne);
    stage.resize();
    this.script();
    this.step(0);
    await stage.warm();
    const sound = this.o.sound?.();
    if (sound && !this.left) { this.air = new Air(sound.ctx, sound.out, 'podium', light); this.music = new PodiumSound(sound.ctx, sound.out); }
  }

  /** The road is open: they came over the wall, and the stand behind them is full. */
  private crowd(fans: number[], low: boolean): Spectator[] {
    const out: Spectator[] = [], w = new Wardrobe(29, fans, 0.5), gap = low ? 1.5 : 0.82;
    for (let z = 16.4; z < 40.5; z += gap) {
      for (let x = -46; x < 46; x += gap) {
        // Thick under the balcony, and thinning out along the road.
        const far = Math.hypot(x * 0.62, z - 16), full = 1.25 - far / 34;
        if (w.next() > full) continue;
        const px = x + (w.next() - 0.5) * gap * 0.8, pz = z + (w.next() - 0.5) * gap * 0.8, l = Math.hypot(px, pz);
        out.push({ x: px, y: GROUND, z: pz, fx: -px / l, fz: -pz / l, standing: true, light: 1, top: w.top() });
      }
    }
    for (let row = 0; row < 14; row++) {
      for (let x = -72; x < 72; x += low ? 1.05 : 0.62) {
        if (w.next() > 0.94 || Math.abs(((x + 96) % 24) - 12) < 0.7) continue;
        const turn = (w.next() - 0.5) * 0.8;
        out.push({ x: x + (w.next() - 0.5) * 0.2, y: GROUND + 1.6 + row * 0.62, z: 45 + row, fx: Math.sin(turn), fz: -Math.cos(turn), standing: w.next() < 0.4, light: 1 - 0.3 * (row / 13), top: w.top() });
      }
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // What happens
  // -------------------------------------------------------------------------

  private script(): void {
    const { top } = this.o, stage = this.stage!, A = this.actors, cues = this.cues;
    let t = 0;
    const at = (more: number, run: () => void): void => { cues.push({ at: t + more, run }); };
    const shot = (eye: THREE.Vector3, aim: THREE.Vector3, fov: number, focus: THREE.Vector3, stop: number, creep: number, facing: THREE.Vector3 | null, broad = false): void => {
      const f: Framing = { eye, aim, fov, focus, stop, creep };
      stage.cut(f, null, facing, broad);
    };
    const look = (i: number, to: THREE.Vector3): void => A[i]?.look(to);
    const head = (i: number): THREE.Vector3 => v(STEPS[i].x, STEPS[i].y + 1.62, FRONT);

    const crowd = (i: number): THREE.Vector3 => v([3, -13, 12][i], -3.5, 24);
    const onStep = (i: number): void => { const a = A[i]; a.object.position.set(STEPS[i].x, STEPS[i].y, FRONT); a.object.rotation.y = 0; };
    const show = (which: readonly number[]): void => A.forEach((a, i) => { a.object.visible = which.includes(i); });

    // From down in the crowd, up at an empty balcony with paper in the air.
    at(0, () => {
      shot(v(-4.6, GROUND + 1.72, 31), v(-0.2, -0.95, 0), 23, v(0, 2, 0), 4, 9, v(0, 1, 20), true);
      show([]); this.confetti.fall();
    });
    at(2.6, () => this.caption.classList.add('is-gone'));
    t += 3.0;

    // Called out one at a time, the winner last. They come in from the side, in front of whoever is there already, with a hand up for the crowd.
    for (const i of [2, 1, 0]) {
      if (!A[i]) continue;
      const s = STEPS[i], win = i === 0, side = i === 1 ? 1 : -1, from = v(s.x + side * 2.9, s.y, FRONT + (win ? 1.5 : i === 1 ? 1.0 : 0.1));
      at(0, () => {
        show([2, 1, 0].filter((j) => j >= i));
        A[i].object.position.copy(from); A[i].object.rotation.y = -side * Math.PI / 2; A[i].update(0.001);
        A[i].look(crowd(i)); A[i].walkTo(v(s.x, s.y, FRONT), 0);
        A.forEach((_, j) => { if (j > i) look(j, head(i)); });
        // Seen from the chest up: the steps they climb to get there are behind the front of it.
        shot(v(s.x - side * 0.9, s.y + 1.42, win ? 3.0 : 2.75), v(s.x + side * 0.42, s.y + 1.40, FRONT), win ? 37 : 35, head(i), 3.2, 0.45, v(s.x, 2, 12));
        this.name(i, top[i]);
      });
      at(1.9, () => { A[i].act('wave'); this.music?.roar(win ? 1.1 : 0.6); if (win) this.confetti.fire(); });
      t += win ? 4.6 : 3.5;
    }

    // The anthem. Nobody moves.
    at(0, () => {
      this.plate.classList.remove('is-on');
      A.forEach((a, i) => { onStep(i); a.still = true; a.act('stand'); a.feel('quiet'); a.look(v(STEPS[i].x * 1.1, 1.9, 14)); });
      this.flags.raise(); this.music?.anthem();
      shot(v(0.25, 0.98, 2.45), v(0, 2.16, -0.9), 66, v(0, 2.2, FRONT), 11, 0.45, v(0, 2, 12), true);
    });
    at(4.4, () => shot(v(-3.15, 2.05, 1.15), v(-0.1, 2.02, FRONT), 31, head(0), 3.4, 0.4, v(0, 2, 12)));
    // Whoever is second looks straight past it.
    at(7.0, () => shot(v(0.55, 2.42, 1.75), v(0, 2.36, FRONT), 24, head(0), 2.2, 0.2, v(0, 2, 12)));
    t += Math.min(ANTHEM_S, 9.6) + 0.3;

    // The cups: the winner's, then second, then third. Somebody hands it over, and it goes up.
    for (const i of [0, 1, 2]) {
      if (!A[i]) continue;
      const s = STEPS[i], win = i === 0, prop: Prop = win ? 'cup' : 'trophy', side = i === 1 ? -1 : 1, guest = this.guest;
      at(0, () => {
        A[i].feel(win ? 'laugh' : 'warm'); A.forEach((a) => { a.still = false; });
        guest.object.visible = true; guest.object.position.set(s.x, s.y - 0.10, FRONT + 0.95); guest.object.rotation.y = Math.PI; guest.act('stand'); guest.feel('warm'); guest.look(head(i));
        look(i, v(s.x, s.y + 1.5, FRONT + 0.95));
        A.forEach((_, j) => { if (j !== i) look(j, head(i)); });
        guest.hold(prop, true); guest.update(0.6); guest.give(A[i]);
        shot(v(s.x + side * 2.05, s.y + 1.56, FRONT + 1.55), v(s.x, s.y + 1.24, FRONT + 0.42), 34, v(s.x, s.y + 1.3, FRONT + 0.4), 4, 0.2, v(s.x, 2, 12));
        this.name(i, top[i]);
      });
      at(2.55, () => {
        guest.object.visible = false; A[i].hold(prop); A[i].act('lift'); look(i, crowd(i)); this.music?.roar(win ? 1.2 : 0.7);
        if (win) { this.confetti.fire(); shot(v(-0.95, 1.55, 2.35), v(0.06, 2.42, FRONT), 41, head(0), 2.8, 0.5, v(0, 2, 12)); }
        else shot(v(s.x - side * 0.75, s.y + 1.12, 2.3), v(s.x - side * 0.05, s.y + 1.46, FRONT), 38, head(i), 2.4, 0.35, v(s.x, 2, 12));
      });
      t += win ? 6.0 : 5.4;
    }

    // Champagne. Shaken first, then at each other, then over the rail.
    at(0, () => {
      this.plate.classList.remove('is-on');
      A.forEach((a, i) => { a.hold('bottle'); a.feel('laugh'); a.object.rotation.y = [0.5, 0.95, -0.95][i]; for (let k = 0; k < 12; k++) a.update(0.06); });
      if (A[0] && A[2]) look(0, head(2));
      if (A[1]) look(1, head(0));
      if (A[2]) look(2, head(0));
      shot(v(2.75, 1.75, 2.35), v(-0.35, 1.72, -0.3), 47, v(0, 2.1, FRONT), 5.6, 0.3, v(0, 2, 12), true);
    });
    A.forEach((_, i) => { at(0.1 + i * 0.16, () => A[i].act('spray')); at(1.5 + i * 0.16, () => { this.champagne.open(i); this.music?.pop(); }); });
    at(3.6, () => {
      A[0].object.rotation.y = -0.5; if (A[1]) look(0, head(1));
      shot(v(-1.9, 1.25, 2.4), v(0.25, 2.05, FRONT), 42, head(0), 4, 0.4, v(0, 2, 12));
    });
    A.forEach((_, i) => at(5.6 + i * 0.1, () => this.champagne.shut(i)));
    // And once more, over the people underneath.
    A.forEach((_, i) => { at(7.0 + i * 0.1, () => { A[i].act('spray'); }); at(8.4 + i * 0.1, () => this.champagne.open(i)); });
    at(6.95, () => { this.music?.roar(1); A.forEach((a, i) => { a.object.rotation.y = [0, 0.28, -0.28][i]; look(i, crowd(i)); }); shot(v(-3.6, -0.6, 7.5), v(0, 1.7, FRONT), 32, v(0, 2, FRONT), 5, 0.8, v(0, 2, 12), true); });
    A.forEach((_, i) => at(11.0, () => this.champagne.shut(i)));
    t += 11.4;

    // And what the player sees.
    const mine = Math.max(0, top.findIndex((g) => g.me)), m = STEPS[Math.min(mine, A.length - 1)];
    at(0, () => {
      A.forEach((a, i) => { a.hold(i === 0 ? 'cup' : 'trophy'); a.object.rotation.y = 0; look(i, v(STEPS[i].x * 2, -3, 24)); });
      shot(v(m.x - 0.62, m.y + 2.02, -2.0), v(m.x + 0.9, -0.55, 14), 50, v(m.x, m.y + 1.6, FRONT), 11, 0.7, v(m.x, 1.5, -6), true);
      this.confetti.fire(); this.flags.object.visible = false; this.music?.roar(1.2);
    });
    A.forEach((_, i) => at(0.35 + i * 0.22, () => A[i].act('lift')));
    t += 5;
    this.ends = t;
    cues.sort((a, b) => a.at - b.at);
  }

  private name(i: number, g: PodiumGuest): void {
    const p = this.plate;
    p.replaceChildren();
    p.classList.remove('is-on');
    void p.offsetWidth;
    p.style.setProperty('--team', '#' + g.colour.toString(16).padStart(6, '0'));
    el('span', 'podium-n', p, String(i + 1));
    const names = el('span', 'podium-names', p);
    el('strong', '', names, (g.first + ' ' + g.last).trim());
    el('span', '', names, g.team);
    p.classList.add('is-on');
  }

  // -------------------------------------------------------------------------

  private step(dt: number): void {
    this.clock += dt;
    while (this.cues.length > 0 && this.cues[0].at <= this.clock) this.cues.shift()!.run();
    for (const a of this.actors) a.update(dt);
    if (this.guest.object.visible) this.guest.update(dt);
    this.flags.update(dt);
    this.actors.forEach((a, i) => { if (a.thing(v0, v1)) this.champagne.from(i, v0, v1); });
    this.confetti.update(dt);
    this.champagne.update(dt);
    const s = this.stage!;
    s.fade = Math.min(1, this.clock / 0.7, Math.max(0, (this.ends - this.clock) / 0.45));
    s.render(dt);
  }

  run(): Promise<void> {
    if (this.left) return Promise.resolve();
    this.clock = 0;
    this.root.classList.add('is-on');
    return new Promise((resolve, reject) => {
      this.done = resolve;
      const tick = (now: number): void => {
        const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
        this.last = now;
        try { this.step(dt); } catch (err) { reject(err as Error); return; }
        if (this.clock >= this.ends) { resolve(); return; }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('keydown', this.key, true);
    window.removeEventListener('resize', this.size);
    this.air?.stop(); this.music?.stop();
    for (const a of this.actors) a.dispose();
    this.guest?.dispose();
    for (const b of this.bits) b.dispose();
    this.stage?.dispose();
    releasePictures();
    this.root.remove();
  }
}

const v0 = v(0, 0, 0), v1 = v(0, 1, 0);
