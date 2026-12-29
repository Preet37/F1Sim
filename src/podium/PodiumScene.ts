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
import type { Light, Prop } from '../story/types';
import { button, el } from '../ui/frontendKit';
import { Champagne, Confetti } from './Showers';

/**
 * The top three, on the steps.
 *
 * Half a minute at the most, and it can be left at any moment: a wave from the
 * balcony, the cups from third to first, the champagne, and last of all what the
 * player sees from up there. A device that cannot draw it goes to the page.
 */

export interface PodiumGuest { first: string; last: string; team: string; colour: number; accent: number; number: number; helmet: HelmetDesign; me: boolean; /** Only ever the player's. */ face?: DriverFace | null }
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
  private leave(): void { if (this.left) return; this.left = true; if (!this.done) return; this.ends = Math.min(this.ends, this.clock + 0.45); this.air?.fade(0.5); }

  async load(): Promise<void> {
    const { top, light, low, place, screen } = this.o, winner = top[0];
    const stage = this.stage = screen ? screen.stage(this.canvas, low) : new Stage(this.canvas, low);
    const [set, sheet, ...people] = await Promise.all([
      (screen?.place ?? loadPlace)('podium', light, stage.renderer, { colour: winner.colour, accent: winner.accent, name: place }),
      wantCrowd().catch(() => null),
      ...top.map((g) => loadActor('you', { team: { colour: g.colour, accent: g.accent, name: g.team.toUpperCase(), number: g.number }, helmet: g.helmet, face: g.face ?? undefined, seed: g.last + g.number })),
    ]);
    stage.dress(set, light);
    people.forEach((a, i) => {
      a.object.position.set(STEPS[i].x, STEPS[i].y, FRONT);
      a.feel('proud');
      this.actors.push(a);
      stage.scene.add(a.object);
      stage.ground(a.object);
    });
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
    if (sound && !this.left) this.air = new Air(sound.ctx, sound.out, 'podium', light);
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

    // From down in the crowd, up at the balcony.
    at(0, () => {
      shot(v(-4.6, GROUND + 1.72, 31), v(-0.2, -0.95, 0), 23, v(0, 2, 0), 4, 9, v(0, 1, 20), true);
      A.forEach((a, i) => { a.look(v([4, -14, 12][i], -4, 24)); });
      this.confetti.fall();
    });
    A.forEach((_, i) => at(0.4 + i * 0.37, () => A[i].act('wave')));
    at(3.6, () => this.caption.classList.add('is-gone'));
    t += 4.8;

    // The cups, from the lowest step to the highest.
    for (const i of [2, 1, 0]) {
      if (!A[i]) continue;
      const g = top[i], s = STEPS[i], win = i === 0, side = i === 2 ? -1 : 1, prop: Prop = win ? 'cup' : 'trophy';
      at(0, () => {
        A[i].hold(prop);
        look(i, v(s.x * 1.4, 0.5, 14));
        A.forEach((_, j) => { if (j !== i) look(j, head(i)); });
        if (win) shot(v(-0.95, 1.55, 2.35), v(0.06, 2.42, FRONT), 41, head(0), 2.8, 0.5, v(0, 2, 12));
        else shot(v(s.x + side * 0.75, s.y + 1.12, 2.3), v(s.x + side * 0.08, s.y + 1.42, FRONT), 36, head(i), 2.4, 0.35, v(s.x, 2, 12));
        this.name(i, g);
      });
      at(win ? 0.5 : 0.35, () => { A[i].act('lift'); });
      if (win) at(0.95, () => this.confetti.fire());
      t += win ? 4.6 : 3.3;
    }

    // Champagne.
    at(0, () => {
      this.plate.classList.remove('is-on');
      A.forEach((a, i) => { a.hold('bottle'); a.object.rotation.y = [-0.55, 0.95, -0.95][i]; });
      if (A[0] && A[1]) { look(0, head(1)); look(1, head(0)); }
      if (A[2]) look(2, head(0));
      shot(v(2.75, 1.75, 2.35), v(-0.35, 1.72, -0.3), 47, v(0, 2.1, FRONT), 5.6, 0.3, v(0, 2, 12), true);
    });
    A.forEach((_, i) => { at(0.1 + i * 0.12, () => A[i].act('spray')); at(1.65 + i * 0.12, () => this.champagne.open(i)); });
    at(3.5, () => { shot(v(-1.9, 1.25, 2.4), v(0.25, 2.05, FRONT), 40, head(0), 4, 0.4, v(0, 2, 12)); });
    A.forEach((_, i) => at(5.6, () => this.champagne.shut(i)));
    t += 5.9;

    // And what the player sees.
    const mine = Math.max(0, top.findIndex((g) => g.me)), m = STEPS[Math.min(mine, A.length - 1)];
    at(0, () => {
      A.forEach((a, i) => { a.hold(i === 0 ? 'cup' : 'trophy'); a.object.rotation.y = 0; look(i, v(STEPS[i].x * 2, -3, 24)); });
      shot(v(m.x - 0.62, m.y + 2.02, -2.0), v(m.x + 0.9, -0.55, 14), 50, v(m.x, m.y + 1.6, FRONT), 11, 0.7, v(m.x, 1.5, -6), true);
      this.confetti.fire();
    });
    A.forEach((_, i) => at(0.35 + i * 0.5, () => A[i].act('lift')));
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
    this.air?.stop();
    for (const a of this.actors) a.dispose();
    for (const b of this.bits) b.dispose();
    this.stage?.dispose();
    releasePictures();
    this.root.remove();
  }
}

const v0 = v(0, 0, 0), v1 = v(0, 1, 0);
