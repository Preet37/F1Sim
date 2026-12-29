import * as THREE from 'three';
import type { NearCar } from '../race/Nearby';
import type { CameraMode } from './CameraDirector';

/**
 * A short arc on the road between this car and one that is close, with the metres beside it.
 *
 * It lies the way the nearest part of that car is, and slides round as the car moves. When
 * nobody is close there is nothing. From the driver's seat whoever is beside or behind is
 * out of the picture, so there the arc stops at the edge of what can be seen, and a small
 * triangle says that it is about somebody behind.
 */

const SHOWN = 3;
/** Metres of air at which one comes up. It is there in full a little closer than that. */
const SEEN_M = 7, SEEN_BEHIND_M = 5, FULL_M = 4;
/** The oval the arcs lie on from outside: just off the bodywork, and closer behind, or the camera looks over it. */
const ACROSS = 1.75, ALONG = 3.5, BEHIND = 3.15;
const RED = new THREE.Color(1.0, 0.09, 0.06), AMBER = new THREE.Color(1.0, 0.5, 0.05), PALE = new THREE.Color(0.75, 0.8, 0.88);
const HALF = 0.26, STEPS = 18;
/** Two cars closer together than this, as an angle, share one arc: the closest one's. */
const APART = 0.6;

/**
 * Where they lie from the seat. `far` is how many metres ahead for somebody straight in front,
 * and `side` for somebody at `edge`, the widest angle that is in the picture. `half` is half
 * the angle an arc takes up. They are drawn over everything: half of the road from there is
 * behind a wheel, a mirror or the car they are about.
 */
export interface Seat { far: number; side: number; edge: number; half: number }
const HIGH_SEAT: Seat = { far: 7, side: 2.9, edge: 0.68, half: 0.1 };
const SEATS: Partial<Record<CameraMode, Seat>> = {
  cockpit: HIGH_SEAT, 'onboard-t': HIGH_SEAT,
  // The car hides all the road at its sides, so they lie on its flanks.
  driver: { far: 12, side: 2.2, edge: 0.52, half: 0.09 },
  // Nothing in the way, and nothing closer than the nose is in the picture.
  bumper: { far: 7, side: 5.6, edge: 0.2, half: 0.035 },
};
/** Null for a picture taken from outside the car. */
export const seatFor = (mode: CameraMode, aboard: boolean, back: boolean): Seat | null =>
  (aboard || (mode === 'bumper' && !back) ? SEATS[mode] ?? HIGH_SEAT : null);

/** The way an arc for somebody at `b` lies: never past the edge of what the seat can see. */
const shownAt = (b: number, seat: Seat | null): number => (seat ? Math.max(-seat.edge, Math.min(seat.edge, b)) : b);
const turnTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class NearArcs {
  readonly root = new THREE.Group();
  private readonly arcs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; at: THREE.BufferAttribute; label: THREE.Sprite; tex: THREE.CanvasTexture; ink: CanvasRenderingContext2D; said: string }[] = [];

  /** Who has an arc now, which way it lies, and how much of it has come up. */
  private readonly held: { near: NearCar; angle: number; up: number }[] = [];

  constructor() {
    for (let i = 0; i < SHOWN; i++) {
      const at = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3);
      at.setUsage(THREE.DynamicDrawUsage);
      const index: number[] = [];
      for (let k = 0; k < STEPS; k++) { const a = k * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', at); geo.setIndex(index);
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3;
      const canvas = document.createElement('canvas'); canvas.width = 208; canvas.height = 64;
      const ink = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false, sizeAttenuation: false }));
      // The same size wherever it is: one behind the car is right under the camera.
      label.scale.set(0.13, 0.04, 1); label.renderOrder = 4;
      this.root.add(mesh, label);
      this.arcs.push({ mesh, mat, at, label, tex, ink, said: '' });
    }
    this.root.visible = false;
  }

  /** `ground` is the drawn road so many metres forward and to the right of the car. */
  update(
    cars: readonly NearCar[] | null, seat: Seat | null, dt: number, x: number, z: number, heading: number,
    ground: (forward: number, right: number) => number,
  ): void {
    const want: NearCar[] = [];
    for (const c of cars ?? []) {
      if (want.length >= SHOWN) break;
      if (c.gapM > (Math.abs(c.bearing) > 2.2 ? SEEN_BEHIND_M : SEEN_M)) continue;
      if (!want.some((o) => Math.abs(turnTo(shownAt(o.bearing, seat), shownAt(c.bearing, seat))) < (seat ? seat.edge * 0.6 : APART))) want.push(c);
    }
    // The nearest part of a car can jump from its nose to its middle, so the arc follows softly.
    const soft = 1 - Math.exp(-dt * 12);
    for (const c of want) {
      const h = this.held.find((o) => o.near.car === c.car);
      if (h) { h.near = c; h.angle += turnTo(h.angle, c.bearing) * soft; }
      else if (this.held.length < SHOWN) this.held.push({ near: c, angle: c.bearing, up: 0 });
    }
    for (let i = this.held.length - 1; i >= 0; i--) {
      const h = this.held[i];
      h.up = Math.max(0, Math.min(1, h.up + (want.includes(h.near) ? dt * 6 : -dt * 10)));
      if (cars === null || h.up === 0) this.held.splice(i, 1);
    }
    this.root.visible = this.held.length > 0;
    const sin = Math.sin(heading), cos = Math.cos(heading);
    this.arcs.forEach((a, i) => {
      const h = this.held[i];
      a.mesh.visible = a.label.visible = h !== undefined;
      if (!h) return;
      const c = h.near, behind = Math.abs(h.angle) > 2.2;
      const last = behind ? SEEN_BEHIND_M : SEEN_M;
      const shown = h.up * Math.max(0, Math.min(1, (last - c.gapM) / (last - FULL_M) + 0.15));
      a.mat.color.copy(c.gapM < 1.2 ? RED : c.gapM < 3 ? AMBER : PALE);
      a.mat.opacity = 0.85 * shown;
      a.label.material.opacity = shown;
      a.mat.depthTest = !seat;
      const big = seat && seat.edge > 0.3 ? 1.5 : 1;
      a.label.scale.set(0.13 * big, 0.04 * big, 1);
      // Right of the car is minus x when it looks along plus z.
      const put = (k: number, f: number, r: number): void => {
        a.at.setXYZ(k, x + sin * f - cos * r, ground(f, r) + 0.05, z + cos * f + sin * r);
      };
      const oval = (b: number, grow: number): [number, number] =>
        [Math.cos(b) * ((Math.cos(b) < 0 ? BEHIND : ALONG) + grow), Math.sin(b) * (ACROSS + grow)];
      const angle = shownAt(h.angle, seat);
      const u = seat ? Math.abs(angle) / seat.edge : 0;
      const reach = seat ? (seat.far + (seat.side - seat.far) * u * u * (3 - 2 * u)) / Math.cos(angle) : 0;
      for (let k = 0; k <= STEPS; k++) {
        const t = k / STEPS * 2 - 1, w = Math.sqrt(Math.max(0, 1 - t * t));
        for (const e of [0, 1]) {
          if (seat) {
            const b = angle + t * seat.half, d = reach * (1 + e * w * seat.half * 1.1);
            put(k * 2 + e, Math.cos(b) * d, Math.sin(b) * d);
          } else {
            const [f, r] = oval(angle + t * HALF, (e - 0.5) * w * 0.16);
            put(k * 2 + e, f, r);
          }
        }
      }
      a.at.needsUpdate = true;
      const [f, r] = seat ? [Math.cos(angle) * reach * 1.12, Math.sin(angle) * reach * 1.12] : oval(angle, behind ? 0.1 : 0.55);
      a.label.position.set(x + sin * f - cos * r, ground(f, r) + (behind && !seat ? 0.1 : seat ? reach * 0.07 : 0.3), z + cos * f + sin * r);
      // On the far side of its arc, so that the one never covers the other; behind the car
      // that would be off the bottom of the screen, and it goes on the near side.
      if (seat) a.label.center.set(0.5, 0.5);
      else a.label.center.set(0.5 - 0.6 * Math.sin(angle), 0.5 - 0.6 * Math.abs(Math.cos(angle)));
      const said = c.gapM.toFixed(c.gapM < 10 ? 1 : 0) + ' m' + (c.gapM < 1.2 ? '!' : '') + (seat && behind ? ' ▼' : '');
      if (said === a.said) return;
      a.said = said;
      a.ink.clearRect(0, 0, 208, 64);
      a.ink.font = '700 44px system-ui, sans-serif'; a.ink.textAlign = 'center'; a.ink.textBaseline = 'middle';
      a.ink.lineWidth = 9; a.ink.strokeStyle = 'rgba(6,8,12,0.85)'; a.ink.lineJoin = 'round';
      a.ink.strokeText(said, 104, 34);
      a.ink.fillStyle = c.gapM < 1.2 ? '#ff4b40' : c.gapM < 3 ? '#ffc04a' : '#eef2f7';
      a.ink.fillText(said, 104, 34);
      a.tex.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const a of this.arcs) { a.mesh.geometry.dispose(); a.mat.dispose(); a.tex.dispose(); a.label.material.dispose(); }
    this.root.removeFromParent();
  }
}
