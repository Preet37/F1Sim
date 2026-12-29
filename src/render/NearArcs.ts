import * as THREE from 'three';
import type { NearCar } from '../race/Nearby';

/**
 * From outside the car: an arc lying on the road on the side somebody is, with the metres
 * beside it. The driver's own views have `NearView` instead.
 */

const SHOWN = 3;
/** The oval the arcs lie on: just outside the car. */
const ACROSS = 2.1, ALONG = 3.9;
/** Closer behind, or the camera that follows the car looks over the top of it. */
const BEHIND = 3.15;
const RED = new THREE.Color(1.0, 0.09, 0.06), AMBER = new THREE.Color(1.0, 0.5, 0.05), PALE = new THREE.Color(0.75, 0.8, 0.88);
const HALF = 0.55, STEPS = 18;

export class NearArcs {
  readonly root = new THREE.Group();
  private readonly arcs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; at: THREE.BufferAttribute; label: THREE.Sprite; tex: THREE.CanvasTexture; ink: CanvasRenderingContext2D; said: string }[] = [];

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
      const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 64;
      const ink = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false, sizeAttenuation: false }));
      // The same size wherever it is: one behind the car is right under the camera.
      label.scale.set(0.13, 0.052, 1); label.renderOrder = 4;
      this.root.add(mesh, label);
      this.arcs.push({ mesh, mat, at, label, tex, ink, said: '' });
    }
    this.root.visible = false;
  }

  /** `ground` is the drawn road so many metres forward and to the right of the car. */
  update(cars: readonly NearCar[] | null, x: number, z: number, heading: number, ground: (forward: number, right: number) => number): void {
    this.root.visible = cars !== null && cars.length > 0;
    if (!cars) return;
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const near: NearCar[] = [];
    for (const c of cars) {
      if (c.gapM > 14 || near.length >= SHOWN) break;
      if (!near.some((o) => Math.abs(Math.atan2(Math.sin(o.bearing - c.bearing), Math.cos(o.bearing - c.bearing))) < 0.9)) near.push(c);
    }
    this.arcs.forEach((a, i) => {
      const c = near[i];
      a.mesh.visible = a.label.visible = c !== undefined;
      if (!c) return;
      const close = Math.max(0, Math.min(1, 1 - c.gapM / 14));
      a.mat.color.copy(c.gapM < 1.2 ? RED : c.gapM < 4 ? AMBER : PALE);
      a.mat.opacity = 0.25 + 0.65 * close;
      const thick = 0.06 + 0.08 * close;
      // Right of the car is minus x when it looks along plus z.
      const put = (k: number, b: number, grow: number): void => {
        const r = Math.sin(b) * (ACROSS + grow), f = Math.cos(b) * ((Math.cos(b) < 0 ? BEHIND : ALONG) + grow);
        const px = x + sin * f - cos * r, pz = z + cos * f + sin * r;
        a.at.setXYZ(k, px, ground(f, r) + 0.05, pz);
      };
      for (let k = 0; k <= STEPS; k++) {
        const t = k / STEPS * 2 - 1, b = c.bearing + t * HALF, w = thick * Math.sqrt(Math.max(0, 1 - t * t));
        put(k * 2, b, -w); put(k * 2 + 1, b, w);
      }
      a.at.needsUpdate = true;
      const r = Math.sin(c.bearing) * (ACROSS + 0.95), f = Math.cos(c.bearing) * (Math.cos(c.bearing) < 0 ? BEHIND + 0.1 : ALONG + 0.95);
      const lx = x + sin * f - cos * r, lz = z + cos * f + sin * r;
      a.label.position.set(lx, ground(f, r) + (f < 0 ? 0.1 : 0.45), lz);
      const said = c.gapM.toFixed(c.gapM < 10 ? 1 : 0) + ' m' + (c.gapM < 1.2 ? '!' : '');
      if (said === a.said) return;
      a.said = said;
      a.ink.clearRect(0, 0, 160, 64);
      a.ink.font = '700 44px system-ui, sans-serif'; a.ink.textAlign = 'center'; a.ink.textBaseline = 'middle';
      a.ink.lineWidth = 9; a.ink.strokeStyle = 'rgba(6,8,12,0.85)'; a.ink.lineJoin = 'round';
      a.ink.strokeText(said, 80, 34);
      a.ink.fillStyle = c.gapM < 1.2 ? '#ff4b40' : c.gapM < 4 ? '#ffc04a' : '#eef2f7';
      a.ink.fillText(said, 80, 34);
      a.tex.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const a of this.arcs) { a.mesh.geometry.dispose(); a.mat.dispose(); a.tex.dispose(); a.label.material.dispose(); }
    this.root.removeFromParent();
  }
}
