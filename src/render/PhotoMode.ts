import * as THREE from 'three';
import { clamp } from '../core/MathUtils';
import { OBSTACLE_HEIGHT_M, type WorldModel } from '../track/WorldObstacles';
import type { CarEntry } from '../race/CarEntry';
import type { CameraShot } from './CameraDirector';

/** As far as a photographer may walk from the car, metres. */
const REACH_M = 60;
/** Focal lengths on a full frame, millimetres. */
const LENS = { min: 14, max: 300, start: 50 } as const;
/** Half the height of that frame. */
const HALF_FRAME_MM = 12;

export interface PhotoSpec {
  host: HTMLElement;
  car: CarEntry;
  world: WorldModel;
  /** Height of the ground, so nobody photographs the inside of a hill. */
  groundAt: (x: number, z: number) => number;
  /** Where the picture was being taken from when it was stopped. */
  from: THREE.PerspectiveCamera;
  /** This frame as a file. */
  picture: () => Promise<Blob | null>;
  /** What to call the file, without the ending. */
  name: string;
  onClose: () => void;
}

/**
 * The race stands still and the player walks round it with a camera.
 *
 * Mouse, touch, keys or a pad. Nothing here moves a car.
 */
export class PhotoMode {
  private readonly pos = new THREE.Vector3();
  private yaw: number;
  private pitch: number;
  private lens: number = LENS.start;
  private last = performance.now();
  private readonly keys = new Set<string>();
  private readonly touches = new Map<number, { x: number; y: number }>();
  private readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly slider: HTMLInputElement;
  private readonly lensText: HTMLElement;
  private readonly note: HTMLElement;
  private closed = false;
  private readonly hits: number[] = [];

  constructor(private readonly spec: PhotoSpec) {
    this.pos.copy(spec.from.position);
    const look = spec.from.getWorldDirection(new THREE.Vector3());
    this.yaw = Math.atan2(look.x, look.z);
    this.pitch = Math.asin(clamp(look.y, -1, 1));
    // From inside the cockpit, step out to beside the car first.
    if (Math.hypot(this.pos.x - spec.car.renderX, this.pos.z - spec.car.renderZ) < 3) {
      const a = spec.car.renderHeading + 0.7;
      this.pos.set(spec.car.renderX + Math.sin(a) * 6.5, this.pos.y + 0.4, spec.car.renderZ + Math.cos(a) * 6.5);
      this.yaw = a + Math.PI;
      this.pitch = -0.12;
    }

    this.root = document.createElement('div');
    this.root.className = 'photo-mode';
    this.root.style.cssText = 'position:fixed;inset:0;z-index:60;touch-action:none;cursor:grab;outline:none';
    this.root.tabIndex = -1;
    this.bar = document.createElement('div');
    this.bar.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;'
      + 'bottom:calc(16px + env(safe-area-inset-bottom,0px));display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;'
      + 'justify-content:center;padding:12px 16px;border-radius:12px;background:rgba(8,10,15,0.84);color:#f0f3f7;'
      + 'font:500 14px/1.35 system-ui,sans-serif;cursor:default';
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;gap:10px;align-items:center;min-height:44px';
    this.lensText = document.createElement('span');
    this.lensText.style.cssText = 'min-width:62px;font-variant-numeric:tabular-nums';
    this.slider = document.createElement('input');
    this.slider.type = 'range';
    this.slider.min = '0';
    this.slider.max = '100';
    this.slider.setAttribute('aria-label', 'Focal length');
    this.slider.style.width = 'min(180px, 34vw)';
    this.slider.addEventListener('input', () => {
      this.lens = LENS.min * Math.pow(LENS.max / LENS.min, Number(this.slider.value) / 100);
      this.showLens();
    });
    label.append('Lens', this.slider, this.lensText);
    const btn = (text: string, on: () => void, strong = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText = 'min-height:44px;padding:9px 16px;border-radius:9px;font:600 14px system-ui,sans-serif;cursor:pointer;'
        + (strong ? 'border:0;background:#ffd21f;color:#14171c' : 'border:1px solid rgba(255,255,255,0.28);background:transparent;color:#f0f3f7');
      b.addEventListener('click', on);
      return b;
    };
    this.note = document.createElement('div');
    this.note.setAttribute('role', 'status');
    this.note.style.cssText = 'flex-basis:100%;text-align:center;opacity:0.8;font-size:13px';
    this.note.textContent = matchMedia('(pointer: coarse)').matches
      ? 'One finger looks, two fingers move, pinch for the lens.'
      : 'Drag to look. W A S D to move, Q and E for down and up, wheel for the lens. X hides this.';
    const take = btn('Save picture', () => void this.save(), true);
    take.dataset.photo = 'save';
    this.bar.append(label, take, btn('Hide buttons', () => this.hide(true)), btn('Back', () => this.close()), this.note);
    this.root.append(this.bar);

    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
    this.root.addEventListener('wheel', this.onWheel, { passive: false });
    // Ahead of the driving controls and the menus, which are listening as well.
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onBlur);
    spec.host.append(this.root);
    this.showLens();
    take.focus({ preventScroll: true });
  }

  private showLens(): void {
    this.lensText.textContent = `${Math.round(this.lens)} mm`;
    this.slider.value = String(Math.round((100 * Math.log(this.lens / LENS.min)) / Math.log(LENS.max / LENS.min)));
  }

  private zoom(by: number): void {
    this.lens = clamp(this.lens * by, LENS.min, LENS.max);
    this.showLens();
  }

  /** The bar goes away for the view; the next touch or key brings it back. */
  private hide(on: boolean): void {
    this.bar.style.visibility = on ? 'hidden' : 'visible';
    if (on) this.root.focus({ preventScroll: true });
  }
  private get hidden(): boolean { return this.bar.style.visibility === 'hidden'; }

  /** A long lens turns as slowly as it is long. */
  private turn(dx: number, dy: number): void {
    const perPixel = (2 * Math.atan(HALF_FRAME_MM / this.lens)) / Math.max(1, window.innerHeight);
    this.yaw += dx * perPixel;
    this.pitch = clamp(this.pitch + dy * perPixel, -1.45, 1.45);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (this.bar.contains(e.target as Node)) return;
    if (this.hidden) this.hide(false);
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.root.setPointerCapture(e.pointerId);
  };

  private readonly onMove = (e: PointerEvent): void => {
    const was = this.touches.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    if (this.touches.size === 1) {
      this.turn(dx, dy);
    } else {
      const other = [...this.touches].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(was.x - other.x, was.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 20 && after > 20) this.zoom(after / before);
      }
      this.walk(-dx * 0.012, dy * 0.012, 0);
    }
    was.x = e.clientX;
    was.y = e.clientY;
  };

  private readonly onUp = (e: PointerEvent): void => { this.touches.delete(e.pointerId); };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoom(Math.exp(-e.deltaY * 0.0012));
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey || k === 'tab' || k === 'm') return;
    // A button or the lens slider keeps the keys that work it.
    const on = e.target as HTMLElement | null;
    if (on?.tagName === 'BUTTON' && (k === 'enter' || k === ' ')) { e.stopImmediatePropagation(); return; }
    if (on === this.slider && k.startsWith('arrow')) { e.stopImmediatePropagation(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (k === 'escape') { this.close(); return; }
    if (k === 'x' && !e.repeat) { this.hide(!this.hidden); return; }
    this.keys.add(k);
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => { this.keys.delete(e.key.toLowerCase()); };

  /** Keys let go of in another window are never heard of here. */
  private readonly onBlur = (): void => { this.keys.clear(); };

  /** Moves across, ahead and up, unless that is into something solid. */
  private walk(across: number, ahead: number, up: number): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const p = this.pos, car = this.spec.car;
    let x = p.x + s * ahead - c * across, z = p.z + c * ahead + s * across;
    const dx = x - car.renderX, dz = z - car.renderZ, d = Math.hypot(dx, dz);
    if (d > REACH_M) { x = car.renderX + (dx * REACH_M) / d; z = car.renderZ + (dz * REACH_M) / d; }
    const y = clamp(p.y + up, this.spec.groundAt(x, z) + 0.25, this.spec.groundAt(x, z) + 40);
    const field = this.spec.world.obstacles;
    field.query(x, z, 0.3, this.hits);
    for (const i of this.hits) {
      const o = field.obstacles[i], rx = x - o.x, rz = z - o.z;
      if (Math.abs(rx * o.cos - rz * o.sin) < o.halfX + 0.3 && Math.abs(rx * o.sin + rz * o.cos) < o.halfZ + 0.3
        && y - this.spec.groundAt(o.x, o.z) < OBSTACLE_HEIGHT_M[o.kind]) return;
    }
    p.set(x, y, z);
  }

  /** Buttons down on a pad, so that one press is one press. Those held on the way in do not count. */
  private pressed: Set<number> | null = null;

  /** A saves, B goes back, X clears the screen and the shoulders work the lens. */
  private pads(): void {
    const now = new Set<number>();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (pad?.mapping !== 'standard') continue;
      pad.buttons.forEach((b, i) => { if (b.pressed) now.add(i); });
    }
    const was = this.pressed ?? now;
    this.pressed = now;
    if (now.has(4)) this.zoom(0.98);
    if (now.has(5)) this.zoom(1.02);
    if (now.size && !this.padNoted) {
      this.padNoted = true;
      this.note.textContent = 'Sticks to move and look, triggers for up and down, shoulders for the lens. A saves, X hides this, B goes back.';
    }
    if (now.has(2) && !was.has(2)) this.hide(!this.hidden);
    if (now.has(0) && !was.has(0)) void this.save();
    if (now.has(1) && !was.has(1)) this.close();
  }
  private padNoted = false;

  private step(): void {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const held = (...names: string[]): number => (names.some((n) => this.keys.has(n)) ? 1 : 0);
    this.pads();
    const pace = (held('shift') ? 14 : 4.5) * dt;
    let across = held('d', 'arrowright') - held('a', 'arrowleft');
    let ahead = held('w', 'arrowup') - held('s', 'arrowdown');
    let up = held('e') - held('q');
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || pad.axes.length < 4) continue;
      const dead = (v: number): number => (Math.abs(v) < 0.16 ? 0 : v);
      across += dead(pad.axes[0]);
      ahead -= dead(pad.axes[1]);
      up += (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      this.turn(-dead(pad.axes[2]) * 900 * dt, -dead(pad.axes[3]) * 900 * dt);
    }
    if (across || ahead || up) this.walk(across * pace, ahead * pace, up * pace);
  }

  readonly shot: CameraShot = (eye, look) => {
    this.step();
    const flat = Math.cos(this.pitch);
    eye.copy(this.pos);
    look.set(
      eye.x + Math.sin(this.yaw) * flat * 10, eye.y + Math.sin(this.pitch) * 10, eye.z + Math.cos(this.yaw) * flat * 10);
    return { fov: (Math.atan(HALF_FRAME_MM / this.lens) * 360) / Math.PI, solid: false, cut: 10 };
  };

  private async save(): Promise<void> {
    this.note.textContent = 'Saving…';
    const blob = await this.spec.picture();
    if (!blob) { this.note.textContent = 'That picture could not be saved.'; return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.spec.name}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    this.note.textContent = `Saved as ${a.download}.`;
  }

  close(): void {
    if (this.closed) return;
    this.dispose();
    this.spec.onClose();
  }

  dispose(): void {
    this.closed = true;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.onBlur);
    this.root.remove();
  }
}
