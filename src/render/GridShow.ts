import * as THREE from 'three';
import type { Beat, ShotKind } from '../commentary/PreRace';
import { clamp01, lerp, smoothstep, Vec2 } from '../core/MathUtils';
import type { RaceEngine } from '../race/RaceEngine';
import type { StartingGrid } from '../ui/StartingGrid';
import type { CameraShot } from './CameraDirector';

/** A subject is on the screen this long, longer while somebody is talking about it, and never longer than this. */
const LEAST_S = 3.4, MOST_S = 16, BREATH_S = 0.35;
/** With nobody talking, a list wants reading. */
const PER_ROW_S = 0.45;
/** Nothing ends it this soon: that is the press that started the race. */
const GUARD_S = 0.7;
const SAID_TOP = 'calc(18px + env(safe-area-inset-top,0px))';

export interface GridShowSpec {
  host: HTMLElement;
  engine: RaceEngine;
  beats: readonly Beat[];
  /** Says it, and answers whether anybody will be heard. */
  say(b: Beat): void;
  talking(): boolean;
  paused(): boolean;
  /** The screen for the beat with `lineUp`. */
  lineUp: StartingGrid;
  onDone(skipped: boolean): void;
}

/**
 * The show before the race: the circuit from the air, the sky, the grid, the player's car.
 *
 * The race has not begun and does not move while it is on. Each subject has a picture and
 * a card, and lasts as long as two people need to say it. Enter, Space, Escape, A or B on a
 * pad, a click or a tap goes straight to the lights.
 */
export class GridShow {
  private t = 0;
  private at = -1;
  private since = 0;
  private quiet = 0;
  private over = false;
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly title: HTMLElement;
  private readonly rows: HTMLElement;
  private readonly said = document.createElement('div');
  private readonly corner: number;
  private readonly p = new Vec2();

  constructor(private readonly spec: GridShowSpec) {
    const { track } = spec.engine;
    // The tightest corner that is not the one after the line.
    let best = 0, where = track.length / 2;
    for (let s = track.length * 0.15; s < track.length * 0.88; s += 10) {
      const k = Math.abs(track.curvature[track.indexAt(s)]);
      if (k > best) { best = k; where = s; }
    }
    this.corner = where;

    this.root = document.createElement('div');
    this.root.className = 'grid-show';
    this.root.style.cssText = 'position:fixed;inset:0;z-index:58;cursor:pointer;touch-action:manipulation';
    this.card = document.createElement('div');
    this.card.style.cssText = 'position:absolute;left:calc(24px + env(safe-area-inset-left,0px));'
      + 'bottom:calc(64px + env(safe-area-inset-bottom,0px));max-width:70vw;padding:12px 18px;'
      + 'background:rgba(8,10,15,0.82);border-left:5px solid #e0261c;color:#f4f6f8;'
      + 'font-family:var(--font-ui, system-ui, sans-serif);transition:opacity .3s, transform .3s';
    this.title = document.createElement('div');
    this.title.style.cssText = 'font-weight:800;font-size:clamp(19px,3vw,32px);line-height:1.1';
    this.rows = document.createElement('div');
    this.rows.style.cssText = 'margin-top:5px;font-size:clamp(13px,1.6vw,17px);line-height:1.45;opacity:0.9;font-variant-numeric:tabular-nums';
    this.card.append(this.title, this.rows);
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.textContent = window.matchMedia('(hover: hover)').matches ? 'Skip · Enter' : 'Skip';
    skip.style.cssText = 'position:absolute;right:calc(20px + env(safe-area-inset-right,0px));'
      + 'bottom:calc(20px + env(safe-area-inset-bottom,0px));min-height:44px;padding:10px 22px;border-radius:9px;'
      + 'border:1px solid rgba(255,255,255,0.3);background:rgba(8,10,15,0.7);color:#f4f6f8;font:600 15px system-ui,sans-serif';
    this.said.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);'
      + 'width:max-content;box-sizing:border-box;padding:8px 18px;border-radius:8px;text-align:center;text-wrap:balance;'
      + 'background:rgba(8,10,15,0.62);color:#fff;font:500 clamp(15px,1.7vw,20px)/1.35 var(--font-ui, system-ui, sans-serif);opacity:0;transition:opacity .15s';
    spec.lineUp.root.style.display = 'none';
    this.root.append(spec.lineUp.root, this.card, this.said, skip);
    this.root.addEventListener('click', () => { if (this.t >= GUARD_S && !spec.paused()) this.finish(true); });
    window.addEventListener('keydown', this.onKey, true);
    spec.host.append(this.root);
    skip.focus({ preventScroll: true });
    this.next();
  }

  /** What they are saying, in writing. The race display is hidden, so it is here. */
  caption(s: { speaker: string; text: string } | null): void {
    this.said.style.opacity = s ? '1' : '0';
    if (s) this.said.textContent = s.text;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || this.t < GUARD_S || this.spec.paused() || !['Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.finish(true);
  };

  private next(): void {
    this.at++;
    this.since = 0;
    this.quiet = 0;
    const b = this.spec.beats[this.at];
    if (!b) { this.finish(false); return; }
    this.card.style.opacity = b.card ? '1' : '0';
    this.spec.lineUp.root.style.display = b.lineUp ? '' : 'none';
    // The words go under the order and not across its title.
    this.said.style.top = b.lineUp ? 'auto' : SAID_TOP;
    this.said.style.bottom = b.lineUp ? 'calc(12px + env(safe-area-inset-bottom,0px))' : 'auto';
    this.said.style.maxWidth = b.lineUp ? 'min(620px, 56vw)' : 'min(760px, 86vw)';
    if (b.card) {
      this.title.textContent = b.card.title;
      this.rows.replaceChildren(...b.card.rows.map((r) => { const d = document.createElement('div'); d.textContent = r; return d; }));
    }
    this.spec.say(b);
  }

  update(dt: number): void {
    if (this.over || this.spec.paused()) return;
    const step = Math.min(dt, 0.1);
    this.t += step;
    this.since += step;
    if (this.padPressed() && this.t >= GUARD_S) { this.finish(true); return; }
    this.quiet = this.spec.talking() ? 0 : this.quiet + step;
    const { lineUp } = this.spec, b = this.spec.beats[this.at], rows = b?.card?.rows.length ?? 0;
    if (b?.lineUp) lineUp.update(this.since); else lineUp.prepare(step);
    const least = b?.lineUp ? lineUp.seconds : LEAST_S + Math.max(0, rows - 1) * PER_ROW_S;
    if (this.since >= Math.max(MOST_S, least) || (this.quiet >= BREATH_S && this.since >= least)) this.next();
  }

  private padWas = true;
  private padPressed(): boolean {
    const now = [...(navigator.getGamepads?.() ?? [])]
      .some((p) => p?.mapping === 'standard' && (p.buttons[0]?.pressed || p.buttons[1]?.pressed));
    const fresh = now && !this.padWas;
    this.padWas = now;
    return fresh;
  }

  /** A point `up` metres over the road, `side` of the middle of it. */
  private put(s: number, side: number, up: number, out: THREE.Vector3): THREE.Vector3 {
    const { track } = this.spec.engine;
    track.toWorld(s, side, this.p);
    return out.set(this.p.x, track.elevationAt(s) + up, this.p.y);
  }

  private readonly shots: Record<ShotKind, (eye: THREE.Vector3, look: THREE.Vector3, t: number, b: Beat) => number> = {
    // Down out of the sky, up the straight to the back of the grid.
    arrive: (eye, look, t) => {
      const k = smoothstep(0, 1, t / 11);
      this.put(lerp(-330, -205, k), lerp(10, 3, k), lerp(44, 13, k), eye);
      this.put(lerp(-120, -70, k), 0, 0, look);
      return 44;
    },
    // From the clouds to the cars waiting under them.
    sky: (eye, look, t) => {
      const k = smoothstep(0, 1, t / 4.5);
      this.put(26, 2.5, 2.4, eye);
      this.put(-34, 0, lerp(26, 2.5, k), look);
      return 46;
    },
    // Along the road and over the tightest corner of it.
    circuit: (eye, look, t) => {
      const s = this.corner - 210 + Math.min(t, 14) * 17;
      // Between the houses of a town rather than over them, where they stand in the picture.
      const town = this.spec.engine.track.def.scenery === 'street';
      this.put(s, 0, town ? 9 : 30, eye);
      this.put(s + (town ? 38 : 95), 0, town ? 1 : 0, look);
      return 52;
    },
    // Low, across the front row from the first car to the second.
    front: (eye, look, t, b) => {
      const [a, c] = this.spec.engine.standings, k = smoothstep(0, 1, (t - 1.6) / 4), y = this.spec.engine.track.elevationAt(0);
      const from = b.car ?? a, to = c ?? a;
      look.set(lerp(from.renderX, to.renderX, k), y + 0.55, lerp(from.renderZ, to.renderZ, k));
      const h = from.renderHeading;
      eye.set(look.x + Math.sin(h) * 6.8 + Math.cos(h) * 1.6, y + 0.95, look.z + Math.cos(h) * 6.8 - Math.sin(h) * 1.6);
      return 40;
    },
    // Back over the heads of all of them.
    grid: (eye, look, t) => {
      const s = lerp(14, -95, clamp01(t / 13));
      this.put(s, 0, 6.5, eye);
      this.put(s - 34, 0, 0.5, look);
      return 46;
    },
    // Round one car.
    car: (eye, look, t, b) => {
      const c = b.car ?? this.spec.engine.standings[0], y = this.spec.engine.track.elevationAt(c.s);
      // Twice running is once from each side.
      const side = this.at % 2 ? 1 : -1;
      const angle = c.renderHeading + side * lerp(0.45, 1.5, smoothstep(0, 1, t / 9));
      look.set(c.renderX, y + 0.5, c.renderZ);
      eye.set(c.renderX + Math.sin(angle) * 5.9, y + lerp(1.0, 1.5, clamp01(t / 9)), c.renderZ + Math.cos(angle) * 5.9);
      return 40;
    },
    // The whole field, from where they are all looking.
    line: (eye, look, t) => {
      this.put(lerp(9, 2, clamp01(t / 5)), 0, 1.5, eye);
      this.put(-40, 0, 0.9, look);
      return 30;
    },
  };

  readonly shot: CameraShot = (eye, look) => {
    const i = Math.min(this.at, this.spec.beats.length - 1), b = this.spec.beats[i];
    return { fov: this.shots[b.shot](eye, look, this.since, b), solid: false, cut: i };
  };

  finish(skipped: boolean): void {
    if (this.over) return;
    this.dispose();
    this.spec.onDone(skipped);
  }

  dispose(): void {
    this.over = true;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }
}
