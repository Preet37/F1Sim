import * as THREE from 'three';
import { ResolutionScaler } from '../../render/ResolutionScaler';
import type { Place } from '../sets';
import type { Light, SetId } from '../types';
import { Lens, type Look } from './Lens';
import type { Framing } from './Shots';

/**
 * A room, the light on the people in it, and the camera.
 *
 * The room's own light is baked. A person is lit the way a film lights one: the
 * room all round them, one soft lamp from the far side of the face, and one from
 * behind to lift them off the background. The two lamps move at every cut, which
 * is what a film crew does as well.
 */

interface Mood { exposure: number; key: number; keyColour: number; rim: number; rimColour: number; around: number; look: Look }

const look = (vignette: number, warmth: number, contrast: number, saturation: number, lift: number): Look => ({ vignette, warmth, contrast, saturation, lift });
const MOODS: Record<string, Mood> = {
  'garage-day': { exposure: 1.0, key: 2.4, keyColour: 0xf3f6ff, rim: 3.0, rimColour: 0xfff1dc, around: 1, look: look(0.3, 0, 0.35, 1.08, 0.008) },
  'garage-grey': { exposure: 1.15, key: 1.9, keyColour: 0xe6efff, rim: 2.2, rimColour: 0xd6e6ff, around: 1, look: look(0.35, -0.015, 0.35, 0.94, 0.012) },
  'garage-night': { exposure: 1.2, key: 1.6, keyColour: 0xe9f1ff, rim: 2.6, rimColour: 0xffb878, around: 1, look: look(0.45, 0, 0.42, 1.04, 0.01) },
  'garage-dusk': { exposure: 2.4, key: 1.0, keyColour: 0xffc286, rim: 1.7, rimColour: 0x8fc4ff, around: 1, look: look(0.5, 0.01, 0.4, 1.04, 0.012) },
  'podium-day': { exposure: 1.0, key: 2.2, keyColour: 0xfff6ea, rim: 3.0, rimColour: 0xffffff, around: 1, look: look(0.24, 0, 0.36, 1.1, 0.004) },
  'podium-grey': { exposure: 1.1, key: 2.0, keyColour: 0xf2f6ff, rim: 2.4, rimColour: 0xdfeaff, around: 1, look: look(0.28, -0.01, 0.36, 1.0, 0.006) },
  'podium-night': { exposure: 1.15, key: 2.0, keyColour: 0xf4f7ff, rim: 3.0, rimColour: 0xbcd4ff, around: 1, look: look(0.36, 0, 0.42, 1.08, 0.006) },
  'office-dusk': { exposure: 1.35, key: 1.5, keyColour: 0xffe0c0, rim: 2.2, rimColour: 0xff9d62, around: 1, look: look(0.4, 0.01, 0.38, 1.05, 0.012) },
  'paddock-day': { exposure: 1.0, key: 2.4, keyColour: 0xfff3e2, rim: 3.2, rimColour: 0xffffff, around: 1, look: look(0.28, 0, 0.35, 1.06, 0.006) },
  'paddock-dusk': { exposure: 1.2, key: 1.7, keyColour: 0xffc890, rim: 3.0, rimColour: 0xff9a5a, around: 1, look: look(0.38, 0.015, 0.4, 1.06, 0.012) },
  'paddock-night': { exposure: 1.35, key: 1.3, keyColour: 0xffd5a8, rim: 2.2, rimColour: 0x9fc0ff, around: 1, look: look(0.45, 0, 0.42, 1.04, 0.014) },
  'conference-day': { exposure: 1.05, key: 1.7, keyColour: 0xfff3e4, rim: 1.9, rimColour: 0xdfe8ff, around: 0.9, look: look(0.34, 0, 0.36, 1.02, 0.008) },
  'medical-night': { exposure: 1.2, key: 1.4, keyColour: 0xe8f4ff, rim: 1.6, rimColour: 0x8fb4ff, around: 1, look: look(0.42, -0.02, 0.38, 0.92, 0.014) },
  'shed-dusk': { exposure: 1.75, key: 1.6, keyColour: 0xffc48c, rim: 2.4, rimColour: 0xff8f4e, around: 1, look: look(0.4, 0.015, 0.4, 1.08, 0.012) },
  'van-day': { exposure: 1.0, key: 1.7, keyColour: 0xfff0dc, rim: 2.2, rimColour: 0xffffff, around: 0.62, look: look(0.30, 0.008, 0.36, 1.08, 0.006) },
  'van-grey': { exposure: 1.05, key: 1.5, keyColour: 0xeaf1ff, rim: 1.8, rimColour: 0xdce8ff, around: 0.7, look: look(0.36, -0.012, 0.36, 0.96, 0.010) },
  'van-dusk': { exposure: 1.2, key: 1.5, keyColour: 0xffcb96, rim: 2.4, rimColour: 0xffa765, around: 0.8, look: look(0.38, 0.015, 0.40, 1.06, 0.012) },
  'stop-dusk': { exposure: 1.2, key: 1.5, keyColour: 0xffcb96, rim: 2.4, rimColour: 0xffa765, around: 0.8, look: look(0.38, 0.015, 0.40, 1.06, 0.012) },
  'carpark-day': { exposure: 1.0, key: 1.7, keyColour: 0xfff0dc, rim: 2.2, rimColour: 0xffffff, around: 0.62, look: look(0.30, 0.008, 0.36, 1.08, 0.006) },
  'carpark-dusk': { exposure: 1.2, key: 1.5, keyColour: 0xffcb96, rim: 2.4, rimColour: 0xffa765, around: 0.8, look: look(0.38, 0.015, 0.40, 1.06, 0.012) },
  'shed-day': { exposure: 1.5, key: 2.0, keyColour: 0xfff0d8, rim: 2.4, rimColour: 0xfff0d0, around: 1, look: look(0.3, 0.008, 0.36, 1.08, 0.008) },
};

/** The most pixels a scene is drawn at. */
const MOST = 3.2e6;
const up = new THREE.Vector3(0, 1, 0);

/**
 * A conversation is a film and not a race: thirty pictures a second are plenty, and a face
 * with stairs along its edge is not. So the picture only shrinks below thirty, and never by much.
 */
const PATIENCE = 0.58;
/** Pixels drawn for each one on the page, at the very least. */
const SOFTEST = 0.75;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.08, 400);
  private readonly lens: Lens;
  private readonly key = new THREE.SpotLight(0xffffff, 0, 0, 0.5, 1, 2);
  private readonly rim = new THREE.SpotLight(0xffffff, 0, 0, 0.6, 1, 2);
  private readonly floor: THREE.Mesh;
  private readonly blobs: THREE.Mesh[] = [];
  private readonly blobMaterial: THREE.MeshBasicMaterial;
  private readonly scaler = new ResolutionScaler();
  private mood: Mood = MOODS['garage-day'];
  private place: Place | null = null;

  private shot: Framing | null = null;
  private shotAt = 0;
  private time = 0;
  /** Where the thing in focus was when the shot began, and how far the operator has followed it. */
  private readonly from = new THREE.Vector3();
  private readonly follow = new THREE.Vector3();
  private focus = 2;
  private subject: ((out: THREE.Vector3) => THREE.Vector3) | null = null;
  fade = 0;

  constructor(private readonly canvas: HTMLCanvasElement, low: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.lens = new Lens(this.renderer, low ? 2 : 4);

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    this.key.shadow.radius = 5;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.012;
    this.key.shadow.camera.near = 0.6;
    this.key.shadow.camera.far = 9;
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32 }));
    this.floor.position.y = 0.004;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!, fall = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    for (const [at, a] of [[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]]) fall.addColorStop(at, `rgba(0,0,0,${a})`);
    g.fillStyle = fall;
    g.fillRect(0, 0, 128, 128);
    this.blobMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.5 });
    this.scaler.reset(1);
  }

  dress(place: Place, light: Light): void {
    this.place = place;
    this.mood = MOODS[`${place.id satisfies SetId}-${light}`] ?? this.mood;
    this.scene.add(place.object);
    this.scene.environment = place.around;
    this.scene.environmentIntensity = this.mood.around;
    this.scene.background = place.sky ?? new THREE.Color(0x05070b);
    this.renderer.toneMappingExposure = this.mood.exposure;
    this.key.color.setHex(this.mood.keyColour);
    this.rim.color.setHex(this.mood.rimColour);
    this.lens.look(this.mood.look);
  }

  /** The dark under somebody's shoes. */
  ground(o: THREE.Object3D): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), this.blobMaterial);
    m.renderOrder = -1;
    m.userData.under = o;
    this.blobs.push(m);
    this.scene.add(m);
    return m;
  }

  /**
   * Cuts to a shot. `subject` is followed, a little late, for as long as it
   * lasts; `facing` is where they look, which decides where the light comes from.
   */
  cut(f: Framing, subject: ((out: THREE.Vector3) => THREE.Vector3) | null, facing: THREE.Vector3 | null, broad: boolean): void {
    this.shot = f;
    this.shotAt = this.time;
    this.subject = subject;
    this.follow.set(0, 0, 0);
    if (subject) subject(this.from); else this.from.copy(f.focus);
    this.focus = f.eye.distanceTo(f.focus);
    this.light(f, facing, broad);
  }

  private light(f: Framing, facing: THREE.Vector3 | null, broad: boolean): void {
    const s = f.focus, back = f.eye.clone().sub(s).setY(0).normalize();
    const looks = facing ? facing.clone().sub(s).setY(0).normalize() : back.clone();
    const side = Math.sign(back.clone().cross(looks).y) || 1;
    const turned = Math.acos(Math.min(1, Math.max(-1, back.dot(looks))));
    const from = (angle: number, rise: number, far: number): THREE.Vector3 =>
      back.clone().applyAxisAngle(up, angle).multiplyScalar(Math.cos(rise)).setY(Math.sin(rise)).multiplyScalar(far).add(s);
    const far = broad ? 4.6 : 2.7;
    // Past where they are looking, so that the near side of the face falls into shade.
    this.key.position.copy(from(side * Math.min(1.75, turned + 0.62), broad ? 0.85 : 0.6, far));
    this.key.target.position.copy(s).add(new THREE.Vector3(0, broad ? -0.7 : -0.12, 0));
    this.key.angle = broad ? 0.62 : 0.5;
    this.key.intensity = this.mood.key * far * far;
    this.rim.position.copy(from(-side * 2.55, 0.62, 2.8));
    this.rim.target.position.copy(s);
    this.rim.intensity = this.mood.rim * 2.8 * 2.8;
  }

  /** How long the shot on now has lasted. */
  get held(): number { return this.time - this.shotAt; }

  /** How wide the picture is for its height. A narrow one shows as much as this, and more above and below. */
  get wide(): number { return Math.max(1.62, this.camera.aspect); }

  resize(): void {
    const w = Math.max(2, this.canvas.clientWidth), h = Math.max(2, this.canvas.clientHeight);
    const ratio = Math.max(SOFTEST, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST / (w * h))) * this.scaler.scale);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.lens.setSize(Math.round(w * ratio), Math.round(h * ratio));
  }

  render(dt: number): void {
    this.time += dt;
    if (this.scaler.update(dt * PATIENCE)) this.resize();
    const f = this.shot;
    if (!f) return;
    const t = this.held, cam = this.camera;
    if (this.subject) {
      const now = this.subject(v0).sub(this.from);
      this.follow.lerp(now, 1 - Math.exp(-dt * 2.2));
      const far = v1.copy(f.focus).add(now).distanceTo(f.eye) - (f.creep * t) / 10;
      this.focus += (far - this.focus) * (1 - Math.exp(-dt * 5));
    }
    // Held by a person, on a good head: it breathes, and it creeps in.
    const n = (a: number, b: number): number => Math.sin(this.time * a + b) * 0.6 + Math.sin(this.time * a * 2.31 + b * 1.7) * 0.4;
    cam.position.copy(f.eye).addScaledVector(v0.copy(f.aim).sub(f.eye).normalize(), (f.creep * t) / 10)
      .addScaledVector(this.follow, 0.35);
    const sway = f.eye.distanceTo(f.focus) * 0.0012;
    cam.position.x += n(0.71, 0.3) * sway;
    cam.position.y += n(0.93, 2.1) * sway;
    v1.copy(f.aim).add(this.follow);
    v1.x += n(0.63, 4.2) * sway * 1.4;
    v1.y += n(0.81, 1.1) * sway * 1.4;
    cam.up.copy(f.up ?? UP); cam.lookAt(v1);
    // A picture narrower than 16:9 keeps its width; a wider one keeps its height.
    const narrow = Math.max(1, 1.62 / cam.aspect);
    cam.fov = (2 * Math.atan(Math.tan((f.fov * Math.PI) / 360) * narrow) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    for (const b of this.blobs) {
      const o = b.userData.under as THREE.Object3D;
      b.visible = o.visible;
      b.position.set(o.position.x, o.position.y + 0.006, o.position.z);
    }
    this.lens.render(this.scene, cam, this.focus, f.stop, this.fade, this.time);
  }

  /** Builds every shader before anything is seen. */
  async warm(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
  }

  dispose(): void {
    this.lens.dispose();
    this.place?.dispose();
    this.floor.geometry.dispose();
    (this.floor.material as THREE.Material).dispose();
    for (const b of this.blobs) b.geometry.dispose();
    this.blobMaterial.map?.dispose();
    this.blobMaterial.dispose();
    this.key.shadow.dispose();
    this.renderer.dispose();
    // Browsers keep only a few of these alive, and drop the oldest: the race's.
    this.renderer.forceContextLoss();
  }
}

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
