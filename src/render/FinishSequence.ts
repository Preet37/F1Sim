import * as THREE from 'three';
import { clamp, clamp01, lerp, smoothstep, Vec2, wrapAngle } from '../core/MathUtils';
import type { VehicleControls } from '../physics/VehiclePhysics';
import type { CarEntry } from '../race/CarEntry';
import type { TrackSpline } from '../track/TrackSpline';
import type { CameraShot } from './CameraDirector';

/** Where each shot ends, seconds after the flag. */
const LINE_ENDS = 2.7, FLAG_ENDS = 5.0, LAP_ENDS = 9.0;
const FADE_S = 0.6;
/** Nothing ends it this soon: a driver crosses the line with their hands full. */
const GUARD_S = 0.8;

export interface FinishSpec {
  host: HTMLElement;
  track: TrackSpline;
  car: CarEntry;
  /** Where the chequered flag is being waved, in the world. */
  flag: THREE.Vector3;
  /** How far the wall beside the line is from the edge of the road. */
  room: number;
  /** Two short lines for the foot of the picture. */
  title: string;
  line: string;
  /** Goes to black at the end, when the next thing is a different screen. */
  fade: () => boolean;
  /** The game is stopped behind its menu, and this with it. */
  paused: () => boolean;
  /** Only the pictures: somebody else has the words. */
  bare?: boolean;
  /** The slow lap goes on while this is true. */
  hold?: () => boolean;
  onDone: () => void;
}

/**
 * The nine seconds after the flag.
 *
 * A race that turns into a table on the frame it is won has no ending. Three
 * shots: the car coming over the line and past, the flag that was waved at it,
 * and the first corner of a slow lap home. Enter, Space, Escape, A or B on a pad,
 * or a tap ends it.
 */
export class FinishSequence {
  private t = 0;
  private over = false;
  private readonly root: HTMLElement;
  private readonly black: HTMLElement;
  private readonly post = new THREE.Vector3();
  private readonly beside: number;

  constructor(private readonly spec: FinishSpec) {
    const { track, flag } = spec;
    // The flag's side of the road, just inside whatever wall is there.
    const i = track.indexAt(0);
    this.beside = Math.sign((flag.x - track.px[i]) * track.nx[i] + (flag.z - track.pz[i]) * track.nz[i]) || 1;
    const j = track.indexAt(95);
    const lat = this.beside * (track.width[j] / 2 + Math.max(0.3, Math.min(1.6, spec.room - 0.7)));
    this.post.set(track.px[j] + track.nx[j] * lat, track.elevation[j] + 1.15, track.pz[j] + track.nz[j] * lat);

    this.root = document.createElement('div');
    this.root.className = 'finish-sequence';
    this.root.style.cssText = 'position:fixed;inset:0;z-index:58;cursor:pointer;touch-action:manipulation';
    this.black = document.createElement('div');
    this.black.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;pointer-events:none';
    const card = document.createElement('div');
    card.style.cssText = 'position:absolute;left:calc(24px + env(safe-area-inset-left,0px));'
      + 'bottom:calc(28px + env(safe-area-inset-bottom,0px));max-width:76vw;padding:12px 18px;'
      + 'background:rgba(8,10,15,0.82);border-left:5px solid #f4f6f8;color:#f4f6f8;'
      + 'font-family:var(--font-ui, system-ui, sans-serif)';
    const chequer = document.createElement('div');
    chequer.style.cssText = 'height:6px;width:132px;margin-bottom:8px;'
      + 'background:repeating-conic-gradient(#f4f6f8 0 25%, #14171c 0 50%) 0 0/12px 6px';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:800;font-size:clamp(20px,3.4vw,34px);line-height:1.1';
    title.textContent = spec.title;
    const line = document.createElement('div');
    line.style.cssText = 'margin-top:4px;font-size:clamp(13px,1.6vw,17px);opacity:0.85';
    line.textContent = spec.line;
    card.append(chequer, title, line);
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.textContent = 'Continue';
    skip.style.cssText = 'position:absolute;right:calc(20px + env(safe-area-inset-right,0px));'
      + 'bottom:calc(28px + env(safe-area-inset-bottom,0px));min-height:44px;padding:10px 18px;border-radius:9px;'
      + 'border:1px solid rgba(255,255,255,0.3);background:rgba(8,10,15,0.7);color:#f4f6f8;font:600 15px system-ui,sans-serif';
    if (spec.bare) card.hidden = true;
    this.root.append(card, skip, this.black);
    // Not the tap that was already on its way to the throttle.
    this.root.addEventListener('click', () => { if (this.t >= GUARD_S && !spec.paused()) this.finish(); });
    window.addEventListener('keydown', this.onKey, true);
    spec.host.append(this.root);
    skip.focus({ preventScroll: true });
  }

  /** The whole of it is over, and whatever comes next may be shown. */
  get done(): boolean { return this.over; }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || this.t < GUARD_S || this.spec.paused() || !['Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.finish();
  };

  update(dt: number): void {
    if (this.over || this.spec.paused()) return;
    this.t += Math.min(dt, 0.1);
    if (this.padPressed() && this.t >= GUARD_S) { this.finish(); return; }
    if (this.spec.fade()) this.black.style.opacity = String(clamp01((this.t - LAP_ENDS + FADE_S) / FADE_S));
    if (this.t >= LAP_ENDS && !this.spec.hold?.()) this.finish();
  }

  private padWas = true;

  /** A or B on a pad, newly down. */
  private padPressed(): boolean {
    const now = [...(navigator.getGamepads?.() ?? [])]
      .some((p) => p?.mapping === 'standard' && (p.buttons[0]?.pressed || p.buttons[1]?.pressed));
    const fresh = now && !this.padWas;
    this.padWas = now;
    return fresh;
  }

  private readonly aim = new Vec2();

  /**
   * Brings the car home while nobody can see where it is going: round the
   * racing line, at the pace of a slow-down lap, with the player's own controls.
   */
  drive(c: VehicleControls): void {
    const { car, track } = this.spec;
    const p = car.physics, v = p.speedMs;
    const to = car.s + 12 + v * 0.55;
    track.toWorld(to, track.lineOffset[track.indexAt(to)] * 0.9, this.aim);
    const err = wrapAngle(Math.atan2(this.aim.x - p.position.x, this.aim.y - p.position.y) - p.heading);
    c.steer = clamp(-err * 1.1, -1, 1);
    let pace = 46;
    for (let d = 0; d < 160; d += 20) {
      const corner = track.targetSpeed[track.indexAt(car.s + d)] * 0.7;
      pace = Math.min(pace, Math.sqrt(corner * corner + 2 * 9 * d));
    }
    c.throttle = clamp((pace - v) * 0.12, 0, 0.55);
    c.brake = clamp((v - pace) * 0.05, 0, 0.6);
    c.gearRequest = 0;
    c.drsRequested = false;
  }

  /** Which way the camera looks this frame. */
  readonly shot: CameraShot = (eye, look, carY) => {
    const { car, flag, track } = this.spec;
    if (this.t < LINE_ENDS) {
      // Low beside the road, turning with the car as it goes by.
      eye.copy(this.post);
      look.set(car.renderX, carY + 0.6, car.renderZ);
      const far = Math.hypot(car.renderX - eye.x, car.renderZ - eye.z);
      return { fov: Math.min(46, Math.max(9, (Math.atan(4.6 / Math.max(6, far)) * 360) / Math.PI)), solid: false, cut: 0 };
    }
    if (this.t < FLAG_ENDS) {
      // Up at the flag from the road's edge, closing in a little.
      const k = (this.t - LINE_ENDS) / (FLAG_ENDS - LINE_ENDS);
      const i = track.indexAt(0), away = lerp(8.5, 7, k);
      eye.set(
        flag.x - track.nx[i] * this.beside * 3.2 - track.tx[i] * away, flag.y - 1.5,
        flag.z - track.nz[i] * this.beside * 3.2 - track.tz[i] * away);
      look.set(flag.x, flag.y + 0.35, flag.z);
      return { fov: 34, solid: false, cut: 1 };
    }
    // Round the car from behind its shoulder to in front of it.
    const k = smoothstep(0, 1, (this.t - FLAG_ENDS) / (LAP_ENDS - FLAG_ENDS));
    const angle = car.renderHeading + this.beside * lerp(2.5, 0.55, k);
    eye.set(car.renderX + Math.sin(angle) * 7, carY + lerp(2.2, 1.1, k), car.renderZ + Math.cos(angle) * 7);
    look.set(car.renderX, carY + 0.55, car.renderZ);
    return { fov: 40, solid: true, cut: 2 };
  };

  finish(): void {
    if (this.over) return;
    this.dispose();
    this.spec.onDone();
  }

  dispose(): void {
    this.over = true;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }
}
