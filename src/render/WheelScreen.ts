import * as THREE from 'three';
import type { ErsMode } from '../physics/VehiclePhysics';
import { BATTERY_MODES, LIMITER_SHARE, type TyreHeat, type WheelAlert, type WheelData } from '../race/WheelData';

/**
 * What is lit on the steering wheel: the screen, the row of shift lights and the flag
 * lights beside it. One picture, redrawn only when something on it has changed.
 */

export interface ScreenState {
  gearLabel: string;
  speedKph: number;
  rpmFraction: number;
  /** Wings laid flat: X mode. Otherwise Z. */
  drsOpen: boolean;
  ersPercent: number;
  /** The rest of it. Left out where there is no race to read it from. */
  data?: WheelData;
}

const W = 1024, H = 576;
/** The lights are cells in a strip under the screen, so they come with the same picture. */
const CELL = 48, SHEET_H = H + CELL;
const LAMPS = 21;

/** Where on the picture the screen is: a point on it, 0..1 across and up. */
export function screenUV(u: number, v: number): [number, number] {
  return [u, 1 - (1 - v) * H / SHEET_H];
}
/** Where a light is: shift lights 0..14 left to right, then the flags, top to bottom, left then right. */
export function lampUV(i: number, u: number, v: number): [number, number] {
  return [(i + 0.08 + u * 0.84) * CELL / W, (0.08 + v * 0.84) * CELL / SHEET_H];
}

const FACE = '"Titillium Web", "Archivo", "Helvetica Neue", Helvetica, Arial, sans-serif';
const GREEN = '#35e07a', RED = '#ff4438', YELLOW = '#ffd52e', CYAN = '#3fd0ff', PALE = '#9aa4b2', RULE = '#39414d';

const MODE_COLOUR: Record<ErsMode, string> = { harvest: GREEN, balanced: '#ffffff', push: '#ffb13d', overtake: '#ff5a4a' };
const HEAT: Record<TyreHeat, string> = { hot: '#ff4b3a', cold: '#4f9dff', ideal: GREEN };
const ALERTS: Record<WheelAlert, { word: string; colour: string; ink: string }> = {
  'red-flag': { word: 'RED FLAG', colour: '#e0261c', ink: '#ffffff' },
  chequered: { word: 'FINISHED', colour: '#f2f4f7', ink: '#0b0e13' },
  'pit-limiter': { word: 'PIT LIMITER', colour: '#2f7dff', ink: '#ffffff' },
  'safety-car': { word: 'SAFETY CAR', colour: '#ffb400', ink: '#0b0e13' },
  'virtual-safety-car': { word: 'VIRTUAL SAFETY CAR', colour: '#ffb400', ink: '#0b0e13' },
  'double-yellow': { word: 'DOUBLE YELLOW', colour: '#ffd400', ink: '#0b0e13' },
  yellow: { word: 'YELLOW FLAG', colour: '#ffd400', ink: '#0b0e13' },
  'blue-flag': { word: 'BLUE FLAG', colour: '#1f63e0', ink: '#ffffff' },
};
/** What the flag lights show. Two colours take turns. */
const FLAG_COLOUR: Record<WheelAlert, [string, string]> = {
  'red-flag': ['#ff2a1c', '#ff2a1c'], chequered: ['#ffffff', ''], 'pit-limiter': ['#3b86ff', ''],
  'safety-car': ['#ffc400', ''], 'virtual-safety-car': ['#ffc400', ''], 'double-yellow': ['#ffe000', ''],
  yellow: ['#ffe000', '#ffe000'], 'blue-flag': ['#2f74ff', ''],
};
const OFF = '#15181d';
const clamp01 = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v;
/** Long enough to read at a glance, short enough not to hide the gear for a corner. */
const NOTICE_MS = 1100;
const signed = (v: number, digits: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(digits);

export class WheelScreen {
  readonly texture: THREE.CanvasTexture;
  private readonly c: CanvasRenderingContext2D;
  private last = '';
  /** A setting the driver has just changed, across the whole screen for a moment. */
  private notice: { name: string; word: string; colour: string; until: number } | null = null;
  private mode: ErsMode | null = null;
  private bias = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = SHEET_H;
    this.c = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw({ gearLabel: 'N', speedKph: 0, rpmFraction: 0, drsOpen: false, ersPercent: 0 }, 0, true);
  }

  update(s: ScreenState): void {
    const d = s.data;
    const limiter = s.rpmFraction > LIMITER_SHARE || !!d?.onLimiter;
    const lit = Math.round(clamp01((s.rpmFraction - 0.45) / 0.55) * 15);
    // The shift lights flash on the limiter and the flags at a marshal's pace.
    const now = performance.now();
    const quick = !limiter || Math.floor(now / 70) % 2 === 0, slow = !d?.alert || Math.floor(now / 260) % 2 === 0;
    if (d) {
      const bias = d.brakeBias, until = now + NOTICE_MS;
      if (this.mode && d.ersMode !== this.mode) this.notice = { name: 'ERS', word: BATTERY_MODES[d.ersMode].toUpperCase(), colour: MODE_COLOUR[d.ersMode], until };
      else if (this.bias && Math.abs(bias - this.bias) > 1e-4) this.notice = { name: 'BRAKE BALANCE', word: (bias * 100).toFixed(1), colour: '#ffffff', until };
      this.mode = d.ersMode; this.bias = bias;
    }
    if (this.notice && now > this.notice.until) this.notice = null;
    const key = [this.notice?.word, s.gearLabel, Math.round(s.speedKph), limiter ? 'L' + quick : lit, s.drsOpen, Math.round(s.ersPercent * 100), slow,
      ...(d ? [d.ersMode, d.position, d.lap, d.totalLaps, d.tyreFront, d.tyreRear, Math.round(d.tyreFrontC), Math.round(d.tyreRearC), d.alert,
        d.lapDeltaS?.toFixed(2), d.fuelSpareLaps?.toFixed(1), (d.brakeBias * 100).toFixed(1)] : [])].join('|');
    if (key === this.last) return;
    this.last = key;
    this.draw(s, limiter ? (quick ? 15 : 0) : lit, slow, limiter);
    this.texture.needsUpdate = true;
  }

  private text(t: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'center', widest = Infinity): void {
    const c = this.c;
    c.font = `700 ${size}px ${FACE}`; c.fillStyle = colour; c.textAlign = align; c.textBaseline = 'middle';
    const w = c.measureText(t).width;
    if (w <= widest) { c.fillText(t, x, y); return; }
    c.save(); c.translate(x, y); c.scale(widest / w, 1); c.fillText(t, 0, 0); c.restore();
  }

  private lamp(i: number, colour: string | null, y0: number): void {
    const c = this.c, x = (i + 0.5) * CELL, y = y0 + CELL / 2;
    const g = c.createRadialGradient(x, y, 0, x, y, CELL * 0.5);
    if (colour) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, colour); g.addColorStop(1, colour); }
    else { g.addColorStop(0, '#262b33'); g.addColorStop(0.55, OFF); g.addColorStop(1, '#08090b'); }
    c.fillStyle = g; c.fillRect(i * CELL, y0, CELL, CELL);
  }

  private draw(s: ScreenState, lit: number, slow: boolean, limiter = false): void {
    const c = this.c, d = s.data;
    c.fillStyle = '#020305'; c.fillRect(0, 0, W, SHEET_H);

    // ---- the lights
    for (let i = 0; i < 15; i++) this.lamp(i, i < lit ? (limiter ? '#c04bff' : i < 5 ? '#19ff5e' : i < 10 ? '#ff2314' : '#2f5bff') : null, H);
    const flag = d?.alert ? FLAG_COLOUR[d.alert][slow ? 0 : 1] : '';
    for (let i = 15; i < LAMPS; i++) this.lamp(i, flag || null, H);

    // ---- the grid
    const cx = W / 2, L = 300, R = W - 300, top = 104, foot = 452;
    c.strokeStyle = RULE; c.lineWidth = 3;
    c.beginPath();
    for (const y of [top, foot]) { c.moveTo(0, y); c.lineTo(W, y); }
    for (const x of [L, R]) { c.moveTo(x, 0); c.lineTo(x, H - 44); }
    c.moveTo(0, 278); c.lineTo(L, 278); c.moveTo(R, 278); c.lineTo(W, 278);
    c.stroke();

    // Gear, the one thing read out of the corner of an eye, and speed over it.
    this.text(String(Math.round(s.speedKph)), cx, 56, 92, YELLOW);
    this.text(s.gearLabel, cx, (top + foot) / 2 + 12, 372, '#ffffff');

    // The battery along the bottom, the whole width of the glass.
    const charge = clamp01(s.ersPercent), bar = d ? MODE_COLOUR[d.ersMode] : YELLOW;
    c.fillStyle = '#12161c'; c.fillRect(0, H - 40, W, 40);
    c.fillStyle = bar === '#ffffff' ? YELLOW : bar; c.fillRect(0, H - 40, W * charge, 40);
    c.fillStyle = '#020305'; for (let i = 1; i < 10; i++) c.fillRect(W * i / 10 - 2, H - 40, 4, 40);

    // Which way the wings are lying.
    const aero = s.drsOpen;
    c.fillStyle = aero ? GREEN : '#141a21'; c.fillRect(L + 2, foot + 2, R - L - 4, H - 44 - foot - 2);
    this.text(aero ? 'X MODE' : 'Z MODE', cx, (foot + H - 42) / 2 + 2, 62, aero ? '#04210f' : CYAN);

    if (!d) {
      this.text(Math.round(charge * 100) + '%', (R + W) / 2, 190, 110, YELLOW);
      this.text('BATTERY', (R + W) / 2, 130, 34, PALE);
      return;
    }

    const lx = L / 2, rx = (R + W) / 2;
    this.text(d.totalLaps > 0 ? `L${d.lap}/${d.totalLaps}` : 'LAP ' + d.lap, lx, 56, 78, '#ffffff', 'center', L - 28);
    this.text('P' + d.position, rx, 56, 92, '#ffffff');

    // Left: against the best lap, and the tyres of each axle.
    const delta = d.lapDeltaS;
    this.text('DELTA', 20, 134, 34, PALE, 'left');
    this.text(delta === null ? '--.--' : signed(delta, 2), lx, 212, 104, delta === null ? '#4a5565' : delta > 0 ? RED : GREEN, 'center', L - 24);
    for (const [y, name, heat, temp] of [[322, 'F', d.tyreFront, d.tyreFrontC], [404, 'R', d.tyreRear, d.tyreRearC]] as const) {
      c.fillStyle = HEAT[heat];
      for (const x of [22, 244]) { c.beginPath(); c.roundRect(x, y - 32, 34, 64, 10); c.fill(); }
      this.text(name, 82, y, 40, PALE);
      this.text(String(Math.round(temp)), 166, y, 72, '#ffffff', 'center', 112);
    }

    // Right: the battery, what it is being used for, and the brakes.
    this.text('ERS', R + 20, 134, 34, PALE, 'left');
    this.text(Math.round(charge * 100) + '%', rx, 200, 104, YELLOW, 'center', L - 24);
    this.text(BATTERY_MODES[d.ersMode].toUpperCase(), rx, 256, 40, MODE_COLOUR[d.ersMode], 'center', L - 30);
    this.text('BBAL', R + 20, 326, 36, PALE, 'left');
    this.text((d.brakeBias * 100).toFixed(1), W - 20, 324, 70, '#ffffff', 'right', 170);
    this.text('FUEL', R + 20, 404, 36, PALE, 'left');
    this.text(d.fuelSpareLaps === null ? '--' : signed(d.fuelSpareLaps, 1), W - 20, 402, 70,
      d.fuelSpareLaps !== null && d.fuelSpareLaps < 0 ? RED : '#ffffff', 'right', 170);

    if (this.notice) {
      const { name, word, colour } = this.notice;
      c.fillStyle = '#05070a'; c.fillRect(60, 132, W - 120, 292);
      c.lineWidth = 12; c.strokeStyle = colour; c.strokeRect(66, 138, W - 132, 280);
      this.text(name, cx, 192, 60, PALE);
      this.text(word, cx, 310, 176, colour, 'center', W - 200);
    }

    // Across the foot of it: what the driver has to know now.
    const alert = d.alert ? ALERTS[d.alert] : null;
    if (alert) {
      c.fillStyle = slow ? alert.colour : '#0a0c10'; c.fillRect(0, foot, W, H - foot);
      c.lineWidth = 16; c.strokeStyle = alert.colour; c.strokeRect(8, 8, W - 16, H - 16);
      this.text(alert.word, cx, (foot + H) / 2 - 4, 104, slow ? alert.ink : alert.colour, 'center', W - 60);
    }
  }

  dispose(): void { this.texture.dispose(); }
}
