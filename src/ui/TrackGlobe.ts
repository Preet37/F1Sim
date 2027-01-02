import './globe.css';
import { el } from './frontendKit';

/**
 * The world, with a pin on every circuit in the game.
 *
 * Drawn on a flat canvas from the real outlines of the land, so it is sharp at any size and
 * costs nothing while it stands still. Close to, the ball is let down behind the bottom edge
 * and its top stays where it was: however near the map is, there is a horizon over it.
 *
 * The land is made by `scripts/buildGlobe.mjs`. One globe is kept from page to page, which is
 * how it can turn from the circuit before to the one just picked.
 */

/** Degrees north and east: the middle of the traces in `data/circuits`. `side` and `low` keep the names of neighbours apart. */
const PLACES: Readonly<Record<string, { at: readonly [number, number]; near: number; side?: 'left'; low?: number }>> = {
  monza: { at: [45.62, 9.29], near: 3.2, side: 'left' },
  spa: { at: [50.43, 5.97], near: 3.2 },
  silverstone: { at: [52.07, -1.02], near: 3.2, side: 'left' },
  monaco: { at: [43.74, 7.42], near: 3.2, low: 6 },
  suzuka: { at: [34.84, 136.54], near: 1.5 },
  interlagos: { at: [-23.7, -46.7], near: 1.35 },
  bahrain: { at: [26.03, 50.51], near: 1.6 },
  zandvoort: { at: [52.39, 4.54], near: 3.2, low: -6 },
  cota: { at: [30.13, -97.64], near: 1.4 },
  jeddah: { at: [21.63, 39.1], near: 1.6, side: 'left' },
  redbullring: { at: [47.22, 14.76], near: 3.2 },
};

interface Spot { id: string; name: string; country: string }
type Shape = Float32Array;
interface World { land: Shape[][]; home: Record<string, Shape[][]>; coast: Shape[]; borders: Shape[] }

const RAD = Math.PI / 180, NEAREST = 4.5, FARTHEST = 1;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const still = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Steps of a whole number of units to points on a ball one across. */
function unpack(packed: readonly number[], unit: number): Shape {
  const out = new Float32Array(packed.length / 2 * 3);
  let x = 0, y = 0;
  for (let i = 0, o = 0; i < packed.length; i += 2) {
    x += packed[i]; y += packed[i + 1];
    const lon = x * unit * RAD, lat = y * unit * RAD;
    out[o++] = Math.cos(lat) * Math.sin(lon); out[o++] = Math.sin(lat); out[o++] = Math.cos(lat) * Math.cos(lon);
  }
  return out;
}

let world: Promise<World | null> | null = null;
function loadWorld(): Promise<World | null> {
  return world ??= (async () => {
    try {
      const r = await fetch(import.meta.env.BASE_URL + 'assets/world/globe.json');
      const d = await r.json() as { unit: number; land: number[][][]; home: Record<string, number[][][]>; coast: number[][]; borders: number[][] };
      const shape = (p: number[]): Shape => unpack(p, d.unit), tiles = (t: number[][][]): Shape[][] => t.map((x) => x.map(shape));
      return {
        land: tiles(d.land), coast: d.coast.map(shape), borders: d.borders.map(shape),
        home: Object.fromEntries(Object.entries(d.home).map(([k, t]) => [k, tiles(t)])),
      };
    } catch {
      // The pins are still in the right places, and the next page asks again.
      world = null;
      return null;
    }
  })();
}

export class TrackGlobe {
  readonly root = document.createElement('div');
  private readonly canvas = el('canvas', 'globe-ball', this.root);
  private readonly pins: { spot: Spot; pin: HTMLElement }[];
  private world: World | null = null;
  /** What is in the middle of the picture, and how near it is. */
  private lat = 20; private lon = 0; private near = FARTHEST;
  private trip: { lat: number; lon: number; near: number; byLat: number; byLon: number; to: number; dip: number; secs: number; t: number } | null = null;
  private chosen = '';
  private over = '';
  private width = 0; private height = 0;
  private running = false;
  private last = 0;
  private dirty = true;
  /** How it is turned, worked out once a picture. */
  private sinLat = 0; private cosLat = 1; private sinLon = 0; private cosLon = 1; private cx = 0; private cy = 0; private r = 1;

  constructor(spots: readonly Spot[], private readonly pick: (id: string) => void) {
    this.root.className = 'globe';
    this.canvas.setAttribute('aria-hidden', 'true');
    const layer = el('div', 'globe-pins', this.root);
    // For the mouse and the finger. The list beside the globe has every circuit for a keyboard,
    // a controller and a screen reader, so the pins are not said a second time.
    layer.setAttribute('aria-hidden', 'true');
    this.pins = spots.filter((s) => PLACES[s.id]).map((spot) => {
      const pin = el('div', 'globe-pin' + (PLACES[spot.id].side === 'left' ? ' to-left' : ''), layer);
      el('span', 'globe-dot', pin);
      const name = el('span', 'globe-name', pin, spot.name);
      name.style.marginTop = (PLACES[spot.id].low ?? 0) + 'px';
      pin.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.point(spot.id); });
      pin.addEventListener('pointerleave', () => this.point(''));
      return { spot, pin };
    });
    const zoom = el('div', 'globe-zoom', this.root);
    for (const [sign, by, label] of [['+', 1.35, 'Closer'], ['−', 1 / 1.35, 'Further away']] as const) {
      const b = el('button', '', zoom, sign);
      b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', () => this.go(this.lat, this.lon, clamp(this.near * by, FARTHEST, NEAREST), 0.35));
    }
    this.hold();
    new ResizeObserver(() => this.fit()).observe(this.root);
    void this.load();
  }

  /** The circuit that is picked. The globe turns to it if it was somewhere else. */
  show(id: string): void {
    const place = PLACES[id], first = this.chosen === '', moved = this.chosen !== id;
    this.chosen = id; this.over = ''; this.dirty = true;
    if (!this.world) void this.load();
    if (place && moved) this.go(place.at[0], place.at[1], place.near, first ? 0 : undefined);
    this.wake();
  }

  /** A circuit the pointer is on, here or in the list. */
  point(id: string): void {
    if (this.over === id) return;
    this.over = id; this.dirty = true; this.wake();
  }

  private async load(): Promise<void> {
    this.world = await loadWorld();
    this.dirty = true; this.wake();
  }

  private go(lat: number, lon: number, near: number, secs?: number): void {
    const byLon = ((lon - this.lon + 540) % 360 + 360) % 360 - 180, byLat = lat - this.lat, far = Math.hypot(byLat, byLon * Math.cos(lat * RAD));
    if (secs === 0 || still()) { this.lat = lat; this.lon = lon; this.near = near; this.trip = null; this.dirty = true; this.wake(); return; }
    // A long way is flown from further up.
    this.trip = { lat: this.lat, lon: this.lon, near: this.near, byLat, byLon, to: near, dip: clamp(far / 90, 0, 1), secs: secs ?? 0.55 + clamp(far / 110, 0, 1) * 0.75, t: 0 };
    this.wake();
  }

  private hold(): void {
    let from: { id: number; x: number; y: number; lat: number; lon: number; pin: string | null } | null = null, dragged = false;
    this.root.addEventListener('pointerdown', (e) => {
      const at = e.target as Element;
      if (e.button !== 0 || at.closest('.globe-zoom')) return;
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, lat: this.lat, lon: this.lon, pin: this.pins.find((p) => p.pin.contains(at))?.spot.id ?? null };
      dragged = false;
    });
    this.root.addEventListener('pointermove', (e) => {
      if (!from || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!dragged) {
        if (Math.hypot(dx, dy) < 5) return;
        dragged = true; this.trip = null; from.lat = this.lat; from.lon = this.lon; from.x = e.clientX; from.y = e.clientY;
        this.root.setPointerCapture(e.pointerId); this.root.classList.add('is-held');
        return;
      }
      this.lat = clamp(from.lat + dy / this.r / RAD, -70, 78);
      this.lon = from.lon - dx / this.r / RAD / Math.max(0.35, Math.cos(this.lat * RAD));
      this.dirty = true; this.wake();
    });
    const drop = (e: PointerEvent): void => {
      if (!from || e.pointerId !== from.id) return;
      const pin = from.pin;
      from = null; this.root.classList.remove('is-held');
      if (!dragged && pin && e.type === 'pointerup') this.pick(pin);
    };
    this.root.addEventListener('pointerup', drop);
    this.root.addEventListener('pointercancel', drop);
  }

  private fit(): void {
    const w = this.root.clientWidth, h = this.root.clientHeight, sharp = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    this.width = w; this.height = h;
    this.canvas.width = Math.round(w * sharp); this.canvas.height = Math.round(h * sharp);
    // Drawn at once: a canvas that changes size is empty, and would be seen empty.
    this.dirty = true; this.draw(); this.wake();
  }

  /** Runs while something turns, and stops when it is done or the page is gone. */
  private wake(): void {
    if (this.running) return;
    this.running = true; this.last = 0;
    requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    if (!this.root.isConnected) { this.running = false; return; }
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0, trip = this.trip;
    this.last = now;
    if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.secs);
      const k = trip.t < 0.5 ? 4 * trip.t ** 3 : 1 - (2 - 2 * trip.t) ** 3 / 2;
      this.lat = trip.lat + trip.byLat * k; this.lon = trip.lon + trip.byLon * k;
      const near = trip.near + (trip.to - trip.near) * k;
      this.near = near + (Math.min(near, 1.05) - near) * trip.dip * Math.sin(Math.PI * k);
      if (trip.t >= 1) this.trip = null;
      this.dirty = true;
    }
    if (this.dirty) this.draw();
    if (this.trip) requestAnimationFrame(this.frame); else this.running = false;
  };

  /** Where a point on the ball is: across, down, and how far towards us. */
  private spin(x: number, y: number, z: number): [number, number, number] {
    const a = x * this.cosLon - z * this.sinLon, b = x * this.sinLon + z * this.cosLon;
    return [a, y * this.cosLat - b * this.sinLat, y * this.sinLat + b * this.cosLat];
  }

  /** Pieces of land. What has gone over the edge is pushed out to it. */
  private trace(c: CanvasRenderingContext2D, tiles: readonly Shape[][]): void {
    const { cosLon, sinLon, cosLat, sinLat, cx, cy, r } = this;
    for (const rings of tiles) for (const p of rings) {
      let seen = false;
      for (let i = 0; i < p.length && !seen; i += 3) seen = p[i + 1] * sinLat + (p[i] * sinLon + p[i + 2] * cosLon) * cosLat > 0;
      if (!seen) continue;
      for (let i = 0; i < p.length; i += 3) {
        let a = p[i] * cosLon - p[i + 2] * sinLon;
        const b = p[i] * sinLon + p[i + 2] * cosLon; let d = p[i + 1] * cosLat - b * sinLat;
        if (p[i + 1] * sinLat + b * cosLat < 0) { const n = 1 / Math.hypot(a, d); a *= n; d *= n; }
        if (i) c.lineTo(cx + a * r, cy - d * r); else c.moveTo(cx + a * r, cy - d * r);
      }
      c.closePath();
    }
  }

  private line(c: CanvasRenderingContext2D, shapes: readonly Shape[]): void {
    const { cosLon, sinLon, cosLat, sinLat, cx, cy, r } = this;
    for (const p of shapes) {
      let on = false;
      for (let i = 0; i < p.length; i += 3) {
        const b = p[i] * sinLon + p[i + 2] * cosLon;
        if (p[i + 1] * sinLat + b * cosLat < 0) { on = false; continue; }
        const x = cx + (p[i] * cosLon - p[i + 2] * sinLon) * r, y = cy - (p[i + 1] * cosLat - b * sinLat) * r;
        if (on) c.lineTo(x, y); else c.moveTo(x, y);
        on = true;
      }
    }
  }

  private draw(): void {
    const c = this.canvas.getContext('2d'), { width: w, height: h } = this;
    if (!c || !w) return;
    this.dirty = false;
    const small = Math.min(w, h) * 0.46, r = this.r = small * this.near, drop = r - small;
    this.cx = w / 2; this.cy = h / 2 + drop;
    // Let down by `drop`, the ball is looked at from further south for the same place to be in the middle.
    const lat = this.lat * RAD - Math.asin(drop / r), lon = this.lon * RAD;
    this.sinLat = Math.sin(lat); this.cosLat = Math.cos(lat); this.sinLon = Math.sin(lon); this.cosLon = Math.cos(lon);
    const { cx, cy } = this, sharp = this.canvas.width / w, top = cy - r;
    c.setTransform(sharp, 0, 0, sharp, 0, 0); c.clearRect(0, 0, w, h);

    // The air over the edge.
    const air = c.createRadialGradient(cx, cy, r * 0.985, cx, cy, r + small * 0.16);
    air.addColorStop(0, 'rgba(112, 178, 255, 0.5)'); air.addColorStop(0.25, 'rgba(84, 150, 240, 0.17)'); air.addColorStop(1, 'rgba(60, 120, 220, 0)');
    c.fillStyle = air; c.fillRect(0, 0, w, h);

    c.save();
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#123352'; c.fillRect(0, 0, w, h);
    c.beginPath(); this.grid(c); c.strokeStyle = 'rgba(160, 205, 255, 0.07)'; c.lineWidth = 1; c.stroke();
    if (this.world) {
      c.beginPath(); this.trace(c, this.world.land); c.fillStyle = '#5d6f74'; c.fill('evenodd');
      for (const [id, colour] of [[this.chosen, '#93a7a4'], [this.over, '#7f9391']]) {
        const home = this.world.home[this.pins.find((p) => p.spot.id === id)?.spot.country ?? ''];
        if (home && (id !== this.over || this.over !== this.chosen)) { c.beginPath(); this.trace(c, home); c.fillStyle = colour; c.fill('evenodd'); }
      }
      c.lineJoin = 'round';
      c.beginPath(); this.line(c, this.world.borders); c.strokeStyle = 'rgba(14, 24, 32, 0.5)'; c.lineWidth = 0.8; c.stroke();
      c.beginPath(); this.line(c, this.world.coast); c.strokeStyle = 'rgba(214, 234, 240, 0.34)'; c.lineWidth = 0.9; c.stroke();
    }
    // Lit from the upper left, and dark towards the rim the way a ball is.
    const sun = c.createRadialGradient(cx - small * 0.45, top + small * 0.55, 0, cx - small * 0.45, top + small * 0.55, small * 2.1);
    sun.addColorStop(0, 'rgba(255, 244, 224, 0.2)'); sun.addColorStop(0.35, 'rgba(255, 244, 224, 0.03)'); sun.addColorStop(0.55, 'rgba(4, 8, 14, 0.12)'); sun.addColorStop(1, 'rgba(4, 8, 14, 0.74)');
    c.fillStyle = sun; c.fillRect(0, 0, w, h);
    const rim = c.createRadialGradient(cx, cy, r - small * 0.2, cx, cy, r);
    rim.addColorStop(0, 'rgba(120, 180, 255, 0)'); rim.addColorStop(1, 'rgba(140, 196, 255, 0.3)');
    c.fillStyle = rim; c.fillRect(0, 0, w, h);
    c.restore();
    this.place();
  }

  private grid(c: CanvasRenderingContext2D): void {
    const at = (lat: number, lon: number): number[] => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
    const run = (n: number, f: (k: number) => number[]): Shape => Float32Array.from(Array.from({ length: n + 1 }, (_, k) => f(k)).flat());
    GRID ??= [
      ...Array.from({ length: 24 }, (_, i) => run(40, (k) => at(-80 + k * 4, i * 15))),
      ...Array.from({ length: 11 }, (_, i) => run(90, (k) => at(-75 + i * 15, k * 4))),
    ];
    this.line(c, GRID);
  }

  /** The pins, and the names there is room for: the picked one first, then the one pointed at. */
  private place(): void {
    const taken: [number, number, number, number][] = [], rank = (id: string): number => (id === this.chosen ? 0 : id === this.over ? 1 : 2);
    const seen = this.pins.map((p) => {
      const [la, lo] = PLACES[p.spot.id].at, [x, y, z] = this.spin(Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD), Math.cos(la * RAD) * Math.cos(lo * RAD));
      return { ...p, x: this.cx + x * this.r, y: this.cy - y * this.r, z };
    }).sort((a, b) => rank(a.spot.id) - rank(b.spot.id));
    for (const { spot, pin, x, y, z } of seen) {
      const shown = z > 0.08 && x > 8 && x < this.width - 8 && y > 8 && y < this.height - 8;
      pin.classList.toggle('is-away', !shown);
      if (!shown) continue;
      pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pin.classList.toggle('is-chosen', spot.id === this.chosen); pin.classList.toggle('is-over', spot.id === this.over);
      // Measured by its letters: reading the page back in the middle of a turn is slow.
      const big = rank(spot.id) < 2, long = spot.name.length * (big ? 8.6 : 7.4) + 16, high = big ? 12 : 8, left = PLACES[spot.id].side === 'left', at = y + (PLACES[spot.id].low ?? 0);
      const box: [number, number, number, number] = left ? [x - long - 8, at - high, x + 7, at + high] : [x - 7, at - high, x + long + 8, at + high];
      const room = box[0] > 0 && box[2] < this.width && !taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1]);
      pin.classList.toggle('no-name', !room && rank(spot.id) > 0);
      taken.push(room || rank(spot.id) === 0 ? box : [x - 7, y - 7, x + 7, y + 7]);
    }
  }
}

let GRID: Shape[] | null = null;
