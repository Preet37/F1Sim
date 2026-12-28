import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Actor } from '../../story/contracts';
import { loadActor, type DriverFace, type TeamLook } from '../../story/people';

/**
 * The player's driver without the helmet, in a photographer's light: alive on
 * the screen where the face is chosen, and as a still wherever a page shows a
 * picture of them. It is the same person the scenes use, so what is chosen is
 * what turns up.
 */

export interface StudioLook extends TeamLook { number: number }

/** How much of them is in the picture: down to the waist, or the head and the collar. */
const CROPS = {
  figure: { fov: 24, far: 1.5, drop: 0.17, yaw: 0.22 },
  face: { fov: 24, far: 0.86, drop: 0.035, yaw: 0.26 },
} as const;
export type Crop = keyof typeof CROPS;

class Studio {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 12);
  private readonly key = new THREE.DirectionalLight(0xffdcb8, 3.0);
  private readonly around: THREE.WebGLRenderTarget;
  actor: Actor | null = null;
  private readonly eye = new THREE.Vector3();
  private readonly seen = new THREE.Vector3();

  constructor(canvas?: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.around = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this.scene.environment = this.around.texture;
    this.scene.environmentIntensity = 0.26;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.012;
    Object.assign(this.key.shadow.camera, { left: -0.7, right: 0.7, top: 0.8, bottom: -0.8, near: 0.5, far: 6 });
    const rim = new THREE.DirectionalLight(0x9fc4ff, 3.2);
    rim.position.set(1.9, 2.4, -1.9);
    this.scene.add(this.key, this.key.target, rim);
  }

  /** Puts somebody else in front of the camera. */
  seat(actor: Actor): void {
    if (this.actor) { this.scene.remove(this.actor.object); this.actor.dispose(); }
    this.actor = actor;
    this.scene.add(actor.object);
    // They look at the camera, so it has to be where it will be before they settle.
    if (this.camera.position.y === 0) this.camera.position.set(0.32, 1.62, 1.45);
    // Long enough for them to stop arriving and stand still.
    for (let i = 0; i < 70; i++) this.step(1 / 60);
    actor.eyes(this.eye);
  }

  step(dt: number): void {
    if (!this.actor) return;
    this.actor.look(this.seen.copy(this.camera.position));
    this.actor.update(dt);
  }

  draw(w: number, h: number, ratio: number, crop: Crop, turn = 0): void {
    const c = CROPS[crop], a = c.yaw + turn;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Whatever the shape of the frame, the shoulders fit in it.
    this.camera.fov = 2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.max(1, 0.92 / this.camera.aspect)) * (180 / Math.PI);
    this.camera.updateProjectionMatrix();
    const at = this.eye;
    this.camera.position.set(at.x + Math.sin(a) * c.far, at.y - c.drop + 0.02, at.z + Math.cos(a) * c.far);
    this.camera.lookAt(at.x, at.y - c.drop, at.z);
    this.key.target.position.set(at.x, at.y - 0.25, at.z);
    this.key.position.set(at.x - 2.1, at.y + 1.05, at.z + 2.2);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.actor?.dispose();
    this.around.dispose();
    this.key.shadow.dispose();
    this.renderer.dispose();
    // Browsers keep only a few of these alive, and drop the oldest: the race's.
    this.renderer.forceContextLoss();
  }
}

/** Living on a canvas. It stops by itself when the canvas leaves the page. */
export class LiveFace {
  private readonly studio: Studio;
  private wanted = 0;
  private last = performance.now();
  private gone = false;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.studio = new Studio(canvas);
    requestAnimationFrame(this.frame);
  }

  /** Somebody else, or the same person with other hair. The one on screen stays until they are ready. */
  async show(face: DriverFace, look: StudioLook): Promise<void> {
    const mine = ++this.wanted;
    const actor = await loadActor('you', { face, team: { ...look, name: look.name.toUpperCase() }, seed: 'studio' });
    if (this.gone || mine !== this.wanted) { actor.dispose(); return; }
    this.studio.seat(actor);
    this.canvas.dataset.ready = '1';
  }

  private readonly frame = (now: number): void => {
    if (this.gone) return;
    if (!this.canvas.isConnected) { this.dispose(); return; }
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    // Thirty pictures a second is plenty for somebody standing still.
    if (dt < 1 / 40) return;
    this.last = now;
    this.clock += dt;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.studio.actor || w < 2 || h < 2 || document.hidden) return;
    this.studio.step(dt);
    this.studio.draw(w, h, Math.min(2, window.devicePixelRatio || 1), 'figure', Math.sin(this.clock * 0.35) * 0.16);
  };

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    this.studio.dispose();
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** A picture of them, with nothing behind. One at a time: each needs a graphics context for a moment. */
export function photograph(face: DriverFace, look: StudioLook, w: number, h: number, crop: Crop): Promise<HTMLCanvasElement> {
  const next = queue.then(async () => {
    const actor = await loadActor('you', { face, team: { ...look, name: look.name.toUpperCase() }, seed: 'still' });
    const studio = new Studio();
    try {
      studio.seat(actor);
      studio.draw(w, h, 1, crop);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d')?.drawImage(studio.renderer.domElement, 0, 0);
      return c;
    } finally { studio.dispose(); }
  });
  queue = next.catch(() => {});
  return next;
}
