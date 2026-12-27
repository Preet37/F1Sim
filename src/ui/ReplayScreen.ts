import { clamp } from '../core/MathUtils';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';
import type { Replay } from '../race/Replay';

const SPEEDS = [{ x: 1, name: 'Full speed' }, { x: 0.5, name: 'Half' }, { x: 0.25, name: 'Quarter' }] as const;
const STEP_S = 2;
/** Nobody has touched anything for this long: the controls get out of the way. */
const QUIET_MS = 3000;

export interface ReplaySpec {
  host: HTMLElement;
  replay: Replay;
  /** The car to start on, by its place in the entry list. */
  watch: number;
  /** Draws and sounds one moment of it. `jumped` when it does not follow from the last. */
  show: (view: RaceEngine, car: CarEntry, dt: number, jumped: boolean) => void;
  /** Changes the camera and says what it is now. */
  camera: (next: boolean) => string;
  /** The race's sound, off while the picture stands still. */
  sound: (on: boolean) => void;
  onClose: () => void;
}

/** The last half minute, to watch from anywhere, at any speed, as often as you like. */
export class ReplayScreen {
  readonly root = document.createElement('div');
  private readonly view: RaceEngine;
  private readonly seek: (t: number, was: number) => void;
  private readonly bar = document.createElement('input');
  private readonly left = document.createElement('span');
  private readonly who = document.createElement('strong');
  private readonly playButton: HTMLButtonElement;
  private readonly cameraButton: HTMLButtonElement;
  private readonly speedButtons: HTMLButtonElement[];
  private readonly from: number;
  private readonly to: number;
  private t: number;
  private speed = 1;
  private playing = true;
  private jumped = true;
  private car: number;
  private closed = false;
  private focused: Element | null = null;

  constructor(private readonly spec: ReplaySpec) {
    const { view, seek } = spec.replay.play();
    this.view = view;
    this.seek = seek;
    this.from = this.t = spec.replay.from;
    this.to = spec.replay.to;
    this.car = spec.watch;

    this.root.className = 'replay';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Replay');
    const badge = document.createElement('div');
    badge.className = 'replay-badge';
    badge.append('Replay', this.who);

    const controls = document.createElement('div');
    controls.className = 'replay-controls';
    const button = (text: string, on: () => void, cls = ''): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'replay-button ' + cls;
      b.textContent = text;
      b.addEventListener('click', on);
      return b;
    };
    this.playButton = button('Pause', () => this.toggle(), 'strong');
    this.bar.type = 'range';
    this.bar.min = '0';
    this.bar.max = '1000';
    this.bar.className = 'replay-line';
    this.bar.setAttribute('aria-label', 'Where in the replay');
    this.bar.addEventListener('input', () => this.go(this.from + (this.to - this.from) * Number(this.bar.value) / 1000));
    this.left.className = 'replay-left';
    const line = document.createElement('div');
    line.className = 'replay-row';
    line.append(this.playButton, this.bar, this.left);

    const speeds = document.createElement('div');
    speeds.className = 'replay-speeds';
    speeds.setAttribute('role', 'group');
    speeds.setAttribute('aria-label', 'Speed');
    this.speedButtons = SPEEDS.map((s) => button(s.name, () => this.setSpeed(s.x)));
    speeds.append(...this.speedButtons);
    this.cameraButton = button('', () => this.nextCamera());
    const row = document.createElement('div');
    row.className = 'replay-row';
    row.append(speeds, this.cameraButton, button('Next car', () => this.nextCar()), button('Back', () => this.close(), 'navback'));
    controls.append(line, row);
    this.root.append(badge, controls);
    // Ahead of the driving controls and the menus, which are listening as well.
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointermove', this.wake);
    window.addEventListener('pointerdown', this.wake);
    spec.host.append(this.root);

    this.setSpeed(1);
    this.showCamera(false);
    this.spec.sound(true);
    this.playButton.focus({ preventScroll: true });
  }

  private touched = performance.now();
  private readonly wake = (): void => {
    this.touched = performance.now();
    this.root.classList.remove('quiet');
  };

  /** Once a drawn frame, with the seconds since the last. */
  frame(dt: number): void {
    // A pad says nothing here, but it does move the focus about.
    if (document.activeElement !== this.focused) { this.focused = document.activeElement; this.wake(); }
    this.root.classList.toggle('quiet', this.playing && performance.now() - this.touched > QUIET_MS);
    const was = this.jumped ? Infinity : this.t;
    const step = this.playing ? dt * this.speed : 0;
    if (!this.jumped) this.t = Math.min(this.t + step, this.to);
    this.seek(this.t, was);
    const car = this.view.cars[this.car];
    this.who.textContent = car.isPlayer ? 'You' : car.driver.firstName + ' ' + car.driver.lastName;
    this.bar.value = String(Math.round(1000 * (this.t - this.from) / Math.max(this.to - this.from, 0.01)));
    this.left.textContent = (this.to - this.t).toFixed(1) + ' s left';
    const { jumped } = this;
    this.jumped = false;
    this.spec.show(this.view, car, step, jumped);
    if (this.playing && this.t >= this.to) this.setPlaying(false);
  }

  private setPlaying(on: boolean): void {
    this.wake();
    this.playing = on;
    this.playButton.textContent = on ? 'Pause' : this.t >= this.to ? 'Play again' : 'Play';
    this.spec.sound(on);
  }

  private toggle(): void {
    if (!this.playing && this.t >= this.to) this.go(this.from);
    this.setPlaying(!this.playing);
  }

  private go(t: number): void {
    this.t = clamp(t, this.from, this.to);
    this.jumped = true;
    if (!this.playing) this.setPlaying(false);
  }

  private setSpeed(x: number): void {
    this.speed = x;
    this.speedButtons.forEach((b, i) => {
      const on = SPEEDS[i].x === x;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  private nextCamera(): void { this.showCamera(true); this.jumped = true; }
  private showCamera(next: boolean): void { this.cameraButton.textContent = 'Camera: ' + this.spec.camera(next); }

  private nextCar(): void {
    const { standings, cars } = this.view;
    const at = standings.indexOf(cars[this.car]);
    for (let i = 1; i <= standings.length; i++) {
      const c = standings[(at + i) % standings.length];
      if (!c.cleared) { this.car = c.index; break; }
    }
    this.jumped = true;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    this.wake();
    if (e.key === 'Tab' || e.key === 'Enter' || (e.key === ' ' && document.activeElement instanceof HTMLButtonElement)) {
      // Theirs, and nobody else's: the race is listening for the same keys.
      e.stopPropagation();
      return;
    }
    const key = e.key.toLowerCase();
    const act: Record<string, () => void> = {
      escape: () => this.close(), p: () => this.close(), ' ': () => this.toggle(), c: () => this.nextCamera(), n: () => this.nextCar(),
      arrowleft: () => this.go(this.t - STEP_S), arrowright: () => this.go(this.t + STEP_S),
      1: () => this.setSpeed(1), 2: () => this.setSpeed(0.5), 3: () => this.setSpeed(0.25),
    };
    e.stopPropagation();
    e.preventDefault();
    act[key]?.();
  };

  close(): void {
    if (this.closed) return;
    this.dispose();
    this.spec.onClose();
  }

  dispose(): void {
    this.closed = true;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('pointermove', this.wake);
    window.removeEventListener('pointerdown', this.wake);
    this.root.remove();
  }
}
