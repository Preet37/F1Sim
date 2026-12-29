import * as THREE from 'three';
import { Pen, Yard, type Heap } from './Kit';
import { PLOTS, type BuildingId } from './Buildings';
import {
  CAR_PAINTS, FACTORY_TREES, FRONT_ROAD, BACK_ROAD, bays, boundsOf, buildingSite, carShape, craneTop, fence, gate,
  lampPost, LANE, layOut, paintCountry, paintSite, planting, transporter, type Bounds, type FactoryModel, type Place,
} from './Site';
import { structureMaterial, rand } from '../ChamferKit';
import { drawMark } from '../LiveryDesign';
import { photoSet, preloadPhotoMaterials } from '../PhotoMaterials';
import { loadSky, type Sky } from '../SkyPhotos';
import { wallMaterial, type FacadeSheet } from '../Town';
import { Trees, type TreeKind, type TreeSheet } from '../Trees';
import { wear, wearNoise } from '../Wear';
import { treeSheet, wantFronts, wantTrees } from '../WorldAssets';

/**
 * THE FACTORY, SEEN FROM A DRONE.
 *
 * One picture of everything the team owns, in a box on the page. It has its own
 * renderer, as the car's stage does, and is one object for as long as Team HQ is
 * open: the box it hangs in changes, the graphics context does not.
 *
 * Nothing in it moves but the camera, the trees and a crane, so the shadows are
 * drawn once and the frame is a few dozen draw calls.
 */

const FPS = 30, FOV = 26;
const EASE_S = 0.7;

export interface FactoryStageOptions {
  model: FactoryModel;
  /** The badge drawn on the buildings. */
  mark: number;
  quality: 'low' | 'high';
  evening: boolean;
  /** One frame and no drifting, for people who asked for less motion. */
  still: boolean;
  onPick?: (id: BuildingId | null) => void;
  /** Called after every frame, for whatever is written over the picture. */
  onFrame?: () => void;
}

interface Look { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }

export class FactoryStage {
  readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 8, 1600);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0x6b7a4a, 0);
  private finish: Finish | null = null;
  private model: FactoryModel;
  private evening: boolean;
  private places: Place[] = [];
  private bounds: Bounds = { x0: -80, x1: 80, z0: -60, z1: 60 };
  private site: { root: THREE.Group; rubbish: { dispose(): void }[]; crane: THREE.Object3D[] } | null = null;
  private trees: Trees | null = null;
  private fronts: FacadeSheet | null = null;
  private readonly sheets = new Map<TreeKind, TreeSheet>();
  private readonly skies = new Map<string, Sky>();
  private pmrem: THREE.PMREMGenerator | null = null;
  private readonly want: Look = { x: 0, y: 0, z: 0, yaw: 0.36, pitch: 0.5, dist: 200 };
  private readonly at: Look = { ...this.want };
  private focused: BuildingId | null = null;
  private observer: ResizeObserver | null = null;
  private host: HTMLElement | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private gone = false;
  private loaded = false;
  private stale = true;

  constructor(private readonly o: FactoryStageOptions) {
    this.model = o.model;
    this.evening = o.evening;
    this.canvas.className = 'factory-canvas';
    const high = o.quality === 'high';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !high, powerPreference: 'low-power', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    if (high) this.finish = new Finish(this.renderer);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(high ? 4096 : 2048);
    this.sun.shadow.radius = high ? 2.4 : 1.4;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.12;
    this.scene.add(this.sun, this.sun.target, this.fill);

    this.canvas.addEventListener('webglcontextlost', (e) => { if (!this.gone) e.preventDefault(); });
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (this.gone) return;
      for (const s of this.skies.values()) s.target.dispose();
      this.skies.clear();
      void this.load();
    });
    this.pressing();
    void this.load();
    if (!o.still) this.raf = requestAnimationFrame(this.loop);
  }

  // --- What it shows --------------------------------------------------------

  /** Hangs the picture in a box. The same picture can be moved from page to page. */
  mount(host: HTMLElement): void {
    if (this.host === host) return;
    this.observer?.disconnect();
    this.host = host;
    host.insertBefore(this.canvas, host.firstChild);
    this.observer = new ResizeObserver(() => { this.fit(); this.draw(0); });
    this.observer.observe(host);
    this.fit();
    this.draw(0);
  }

  show(model: FactoryModel): void {
    if (JSON.stringify(model) === JSON.stringify(this.model)) return;
    this.model = model;
    this.rebuild();
  }

  setEvening(on: boolean): void {
    if (on === this.evening) return;
    this.evening = on;
    void this.sky().then(() => this.rebuild());
  }

  /** Flies to a building, or back out to all of it. */
  focus(id: BuildingId | null): void {
    this.focused = id;
    this.aim();
    if (this.o.still) { Object.assign(this.at, this.want); this.draw(0); }
  }

  /** Where a building's roof is in the box, in CSS pixels from its top left. */
  point(id: BuildingId): { x: number; y: number } | null {
    const p = this.places.find((q) => q.id === id);
    if (!p || !this.host) return null;
    const v = new THREE.Vector3((p.box.min.x + p.box.max.x) / 2, p.box.max.y + 2, p.box.min.z + (p.box.max.z - p.box.min.z) * 0.45).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.host.clientWidth, y: (0.5 - v.y * 0.5) * this.host.clientHeight };
  }

  get ready(): boolean { return this.loaded; }

  // --- Loading and building -------------------------------------------------

  private async load(): Promise<void> {
    const low = this.o.quality === 'low', sharp = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const [fronts] = await Promise.all([
      this.fronts ?? wantFronts('gulf', low, sharp), wantTrees(FACTORY_TREES, low, sharp), preloadPhotoMaterials(sharp, low), this.sky(),
    ]);
    if (this.gone) { fronts?.colour.dispose(); fronts?.bump?.dispose(); return; }
    this.fronts = fronts;
    // Copies of the pictures, so that letting go of them here leaves the race its own.
    for (const kind of FACTORY_TREES) {
      const s = treeSheet(kind);
      if (s && !this.sheets.has(kind)) this.sheets.set(kind, { ...s, far: s.far.clone(), normal: s.normal?.clone() ?? null, near: null });
    }
    this.loaded = true;
    this.rebuild();
  }

  private async sky(): Promise<void> {
    const name = this.evening ? 'golden' : 'cumulus';
    if (this.skies.has(name)) return;
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    const s = await loadSky(this.renderer, this.pmrem, name);
    if (!s) return;
    if (this.gone) s.target.dispose(); else this.skies.set(name, s);
  }

  private rebuild(): void {
    if (this.gone || !this.loaded) return;
    this.clear();
    this.places = layOut(this.model);
    this.bounds = boundsOf(this.places);
    const night = this.evening, high = this.o.quality === 'high', b = this.bounds;
    const root = new THREE.Group(), rubbish: { dispose(): void }[] = [], crane: THREE.Object3D[] = [];
    const add = (mesh: THREE.Mesh, cast = true, take = true): THREE.Mesh => { mesh.castShadow = cast; mesh.receiveShadow = take; root.add(mesh); return mesh; };

    // Everything that is built goes on heaps first.
    const yard = new Yard(night), all = new Pen(yard, 0, 0), c = this.model.colours;
    for (const p of this.places) {
      if (p.level > 0) PLOTS.find((q) => q.id === p.id)!.raise(new Pen(yard, p.x, p.z), p.level, c, this.model.name);
    }
    for (const w of this.model.works) {
      const p = this.places.find((q) => q.id === w.id);
      if (!p) continue;
      const at = this.worksAt(p);
      const top = buildingSite(new Pen(yard, at.x, at.z), at.w, at.d, at.high, w.done, c);
      const geo = craneTop(17, 6 + (1 - w.done) * 6), mat = structureMaterial({ roughness: 0.55 });
      const arm = add(new THREE.Mesh(geo, mat)); arm.applyMatrix4(top); arm.rotation.y = 0.5 + w.done * 3; crane.push(arm); rubbish.push(geo, mat);
    }
    const total = this.places.reduce((n, p) => n + p.level, 0), big = Math.min(4, Math.floor(total / 6));
    gate(all, this.model, big);
    fence(all, b);
    for (let x = b.x0 + 16; x < b.x1 - 8; x += 24) lampPost(all.moved(x, FRONT_ROAD - 4.4), 1.6);
    for (let x = b.x0 + 22; x < b.x1 - 8; x += 27) lampPost(all.moved(x, BACK_ROAD + 4), -1.4);
    const crew = this.places.find((p) => p.id === 'crew');
    if (crew && crew.level > 0) {
      const n = Math.ceil(crew.level / 2) + (crew.level > 3 ? 1 : 0);
      for (let i = 0; i < n; i++) transporter(new Pen(yard, crew.box.max.x + 3.6 + i * 4.1, crew.box.max.z - 6 + (i % 2) * 0.9), c, this.model.name);
    }

    const mats: Record<Heap, THREE.Material> = {
      solid: wear(structureMaterial({ roughness: 0.82, metalness: 0 }), this.o.quality, { top: 'slabs', panel: [2.4, 1.6] }),
      metal: wear(structureMaterial({ roughness: 0.55, metalness: 0.3 }), this.o.quality, { top: 'ribs', panel: [1.2, 6] }),
      gloss: structureMaterial({ roughness: 0.34, metalness: 0.02 }),
      glass: structureMaterial({ roughness: 0.08, metalness: 0.5 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.9, 1.9, 1.9) }),
    };
    for (const k of Object.keys(mats) as Heap[]) {
      const g = yard.bins[k].merge();
      rubbish.push(mats[k]);
      if (g) { rubbish.push(g); add(new THREE.Mesh(g, mats[k]), k !== 'glow', k !== 'glow').name = 'factory-' + k; }
    }
    const walls = yard.walls.geometry();
    if (walls) {
      const m = this.fronts ? wallMaterial(this.fronts, night, high, 1.7) : new THREE.MeshStandardMaterial({ color: 0x5b6a74, roughness: 0.3 });
      // Glass sends back all of the sky, not the share of it that lights a wall.
      const sky = this.skies.get(night ? 'golden' : 'cumulus');
      if (sky && !night) { m.envMap = sky.target.texture; m.envMapIntensity = sky.gain * 0.85; }
      rubbish.push(walls, m);
      add(new THREE.Mesh(walls, m)).name = 'factory-walls';
    }
    this.signs(yard, root, rubbish);
    this.ground(root, rubbish, yard);
    this.cars(root, rubbish);
    if (this.sheets.size > 0) {
      this.trees = new Trees(planting(this.places, b, bays(b, this.model.staff).lots, 3), (k) => this.sheets.get(k) ?? null, this.o.quality);
      // A tree is a picture turned to the light, and has no back that could cast its shadow.
      this.trees.root.traverse((t) => { if (t instanceof THREE.Mesh) (t.material as THREE.Material).shadowSide = THREE.DoubleSide; });
      root.add(this.trees.root);
    }
    this.scene.add(root);
    this.site = { root, rubbish, crane };
    this.light();
    this.aim();
    if (this.stale) { Object.assign(this.at, this.want); this.stale = false; }
    if (this.o.still) Object.assign(this.at, this.want);
    this.draw(0);
  }

  /** The next piece of a building goes up on its outer side, or in front of the plot if it is the first. */
  private worksAt(p: Place): { x: number; z: number; w: number; d: number; high: number } {
    const b = p.box, wide = b.max.x - b.min.x, deep = b.max.z - b.min.z;
    if (p.level === 0) return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, w: wide * 0.62, d: deep * 0.5, high: 7 };
    const w = 11, d = Math.min(15, Math.max(10, deep * 0.55)), high = Math.min(12, Math.max(7, b.max.y * 0.62));
    const left = p.id === 'aero' || p.id === 'chassis' || p.id === 'hq';
    return { x: left ? b.min.x - w / 2 - 3 : b.max.x + w / 2 + 3, z: p.id === 'crew' ? b.min.z + d / 2 - 2 : (b.min.z + b.max.z) / 2, w, d, high };
  }

  private signs(yard: Yard, root: THREE.Group, rubbish: { dispose(): void }[]): void {
    const pictures = new Map<string, { map: THREE.CanvasTexture; ratio: number }>();
    const c = this.model.colours, css = (n: number): string => '#' + new THREE.Color(n).getHexString();
    const picture = (s: Yard['signs'][number]): { map: THREE.CanvasTexture; ratio: number } => {
      const key = s.mark ? 'mark' : s.text + s.ink;
      let p = pictures.get(key);
      if (p) return p;
      const cv = document.createElement('canvas'), ctx = cv.getContext('2d')!;
      if (s.mark) { cv.width = cv.height = 192; drawMark(ctx, 96, 96, 188, this.o.mark, css(c.accent), css(c.team)); } else {
        const font = '800 96px "Barlow Condensed", "Arial Narrow", Arial, sans-serif', text = s.text.toUpperCase();
        ctx.font = font; ctx.letterSpacing = '5px';
        cv.width = Math.ceil(ctx.measureText(text).width) + 16; cv.height = 96;
        ctx.font = font; ctx.letterSpacing = '5px'; ctx.textBaseline = 'middle'; ctx.fillStyle = css(s.ink); ctx.fillText(text, 8, 52);
      }
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      p = { map, ratio: cv.width / cv.height };
      pictures.set(key, p); rubbish.push(map);
      return p;
    };
    for (const s of yard.signs) {
      const { map, ratio } = picture(s), g = new THREE.PlaneGeometry(s.high * ratio, s.high);
      // Letters are lit from inside after dark.
      const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.4, ...(this.evening ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.75 } : {}) });
      const mesh = new THREE.Mesh(g, m);
      mesh.applyMatrix4(s.at); mesh.castShadow = !s.mark && s.high > 1.3; mesh.receiveShadow = true;
      root.add(mesh); rubbish.push(g, m);
    }
  }

  private ground(root: THREE.Group, rubbish: { dispose(): void }[], yard: Yard): void {
    const b = this.bounds, high = this.o.quality === 'high', { spots, lots } = bays(b, this.model.staff);
    const sheet = (x0: number, z0: number, w: number, d: number, perM: number, y: number, draw: (ctx: CanvasRenderingContext2D) => void): void => {
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * perM); cv.height = Math.round(d * perM);
      const ctx = cv.getContext('2d')!;
      ctx.scale(perM, perM); ctx.translate(-x0, -z0); draw(ctx);
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x0 + w / 2, y, z0 + d / 2);
      const m = this.soil(map, rubbish);
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'factory-ground';
      root.add(mesh); rubbish.push(map, g, m);
    };
    sheet(-450, -450, 900, 900, high ? 2.27 : 1.1, -0.35, (ctx) => paintCountry(ctx, 5));
    const w = b.x1 - b.x0, d = b.z1 - b.z0 + 13;
    sheet(b.x0, b.z0, w, d, Math.min(high ? 14 : 7, 4000 / w), 0, (ctx) => {
      paintSite(ctx, this.model, this.places, b, lots, spots);
      // Outside the front fence only the drive is the team's; the verge fades into the country.
    });
    if (!this.evening) return;
    // Pools of light under the lamps and in front of the doors.
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const ctx = cv.getContext('2d')!, glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,205,140,1)'); glow.addColorStop(0.35, 'rgba(255,190,120,0.42)'); glow.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.34, color: new THREE.Color(1.1, 1, 0.9) });
    const pools = new THREE.InstancedMesh(g, m, yard.pools.length), at = new THREE.Matrix4();
    yard.pools.forEach(([x, z, wide], i) => pools.setMatrixAt(i, at.makeScale(wide, 1, wide).setPosition(x, 0.09, z)));
    pools.renderOrder = 2; pools.frustumCulled = false;
    root.add(pools); rubbish.push(map, g, m, pools);
  }

  /** Painted ground with photographs of grass and tarmac in it: which one is told by how green the paint is. */
  private soil(map: THREE.Texture, rubbish: { dispose(): void }[]): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 });
    const grass = photoSet('grass'), road = photoSet('asphalt');
    if (!grass || !road) { m.color.setScalar(0.8); return m; }
    const fine = this.o.quality === 'high';
    const a = grass.color.clone(), r = road.color.clone();
    rubbish.push(a, r);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uGrass: { value: a }, uRoad: { value: r }, uGrassI: { value: grass.invMean }, uRoadI: { value: road.invMean } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn; uniform sampler2D uGrass, uRoad; uniform vec3 uGrassI, uRoadI;')
        .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
          float green = smoothstep(0.004, 0.03, diffuseColor.g - max(diffuseColor.b * 1.6, diffuseColor.r * 0.75));
          vec3 blade = texture2D(uGrass, vOn / 5.3).rgb * uGrassI, stain = texture2D(uRoad, vOn / 71.0).rgb * uRoadI;
          ${fine ? `vec3 far = texture2D(uGrass, vOn / 47.0).rgb * uGrassI, stone = texture2D(uRoad, vOn / 3.3).rgb * uRoadI;
          diffuseColor.rgb *= mix(mix(vec3(1.0), stone, 0.3) * mix(vec3(1.0), stain, 0.55), mix(vec3(1.0), blade, 0.6) * mix(vec3(1.0), far, 0.75), green);`
      : 'diffuseColor.rgb *= 0.86 * mix(mix(vec3(1.0), stain, 0.3), mix(vec3(1.0), blade, 0.6), green);'}`);
    };
    m.customProgramCacheKey = () => 'factory-ground-' + fine;
    return m;
  }

  private cars(root: THREE.Group, rubbish: { dispose(): void }[]): void {
    const { spots } = bays(this.bounds, this.model.staff), { body, rest } = carShape();
    const here = spots.map((s, i) => ({ ...s, i })).filter((s) => rand(s.i + 400) < 0.84);
    // A few on the road outside.
    for (let i = 0; i < 9; i++) { const x = -190 + i * 45 + rand(i + 60) * 26, way = i % 2 ? 1 : -1; here.push({ x, z: LANE(x) + way * -1.9, turn: way * Math.PI / 2, i: 900 + i }); }
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.15 }), dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.1 });
    const at = new THREE.Matrix4(), turn = new THREE.Matrix4(), tint = new THREE.Color();
    for (const [g, m] of [[body, paint], [rest, dark]] as const) {
      const mesh = new THREE.InstancedMesh(g, m, here.length);
      here.forEach((s, i) => {
        const out = s.i >= 900;
        at.makeTranslation(s.x + (rand(s.i + 7) - 0.5) * 0.3, out ? -0.35 : 0, s.z + (rand(s.i + 9) - 0.5) * 0.5);
        mesh.setMatrixAt(i, at.multiply(turn.makeRotationY(s.turn + (!out && rand(s.i + 21) < 0.25 ? Math.PI : 0) + (rand(s.i + 3) - 0.5) * 0.04)));
        if (g === body) mesh.setColorAt(i, tint.set(rand(s.i + 31) < 0.08 ? this.model.colours.team : CAR_PAINTS[Math.floor(rand(s.i + 5) * CAR_PAINTS.length)]));
      });
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      root.add(mesh); rubbish.push(g, m, mesh);
    }
  }

  // --- Light ----------------------------------------------------------------

  private light(): void {
    const night = this.evening, sky = this.skies.get(night ? 'golden' : 'cumulus'), b = this.bounds;
    // From the front and the left, so the fronts are lit and the shadows run away from us.
    const from = night ? new THREE.Vector3(-0.92, 0.27, 0.36) : new THREE.Vector3(-0.62, 0.86, 0.56);
    from.normalize();
    this.sun.color.set(night ? 0xff9a55 : 0xfff1dc);
    this.sun.intensity = night ? 2.8 : 6.4;
    this.fill.color.set(night ? 0x6d86c4 : 0xbfd6ff); this.fill.groundColor.set(night ? 0x2c2a38 : 0x7b8450);
    this.fill.intensity = night ? 0.55 : sky ? 0.12 : 1.6;
    if (sky) {
      this.scene.environment = sky.target.texture;
      this.scene.environmentIntensity = sky.gain * (night ? 0.2 : 0.3);
      this.scene.environmentRotation.set(0, sky.sunAzimuth === null ? 0 : Math.atan2(from.x, from.z) - sky.sunAzimuth, 0);
    }
    const haze = night ? 0x6c6a80 : 0xc3d0d8;
    this.scene.background = new THREE.Color(haze);
    this.scene.fog = new THREE.Fog(haze, night ? 300 : 340, night ? 820 : 1150);
    this.renderer.toneMappingExposure = night ? 1.05 : 0.78;

    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 26;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx, 0, cz).addScaledVector(from, 420);
    const cam = this.sun.shadow.camera;
    cam.left = -r; cam.right = r; cam.bottom = -r * (night ? 0.5 : 0.95); cam.top = r * (night ? 0.5 : 0.95); cam.near = 120; cam.far = 760;
    cam.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
  }

  // --- The camera -----------------------------------------------------------

  private fit(): void {
    const h = this.host;
    if (!h || this.gone) return;
    const w = Math.max(1, h.clientWidth), d = Math.max(1, h.clientHeight), high = this.o.quality === 'high';
    // The picture is held to about two million pixels, which a laptop's own graphics can draw thirty times a second.
    const ratio = Math.min(window.devicePixelRatio || 1, high ? 2 : 1.25, Math.sqrt((high ? 2.2e6 : 0.9e6) / (w * d)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, d, false);
    this.finish?.size(Math.round(w * ratio), Math.round(d * ratio));
    this.camera.aspect = w / d;
    this.camera.updateProjectionMatrix();
    this.aim();
    Object.assign(this.at, this.want);
  }

  /** Works out where the camera should be for what is being looked at. */
  private aim(): void {
    const p = this.focused ? this.places.find((q) => q.id === this.focused) : null, t = this.want, aspect = this.camera.aspect;
    const b = this.bounds, box = p ? { x0: p.box.min.x - 5, x1: p.box.max.x + 5, z0: p.box.min.z - 4, z1: p.box.max.z + 5 }
      : { x0: b.x0 + 8, x1: b.x1 - 8, z0: b.z0 + 4, z1: b.z1 - 5 };
    t.pitch = p ? 0.5 : aspect < 1 ? 0.78 : 0.56;
    t.yaw = p ? (p.x > 20 ? -0.3 : 0.38) : aspect < 1.1 ? 0.12 : 0.2;
    t.x = (box.x0 + box.x1) / 2; t.y = p ? p.box.max.y * 0.35 : 2; t.z = (box.z0 + box.z1) / 2;
    // Far enough back for the width and for the depth, whichever asks for more.
    const w = box.x1 - box.x0, d = box.z1 - box.z0, cy = Math.cos(t.yaw), sy = Math.abs(Math.sin(t.yaw)), tan = Math.tan((FOV * Math.PI) / 360);
    const across = w * cy + d * sy, deep = (d * cy + w * sy) * Math.sin(t.pitch) + (p ? p.box.max.y * Math.cos(t.pitch) : 8);
    t.dist = Math.max(across / 2 / (tan * aspect) + d * 0.32, deep / 2 / tan * 1.04) * (p ? 1.12 : aspect < 1 ? 0.86 : 0.98);
  }

  private place(): void {
    const a = this.at, still = this.o.still ? 0 : 1, yaw = a.yaw + Math.sin(this.time * 0.09) * 0.05 * still, pitch = a.pitch + Math.sin(this.time * 0.061 + 1) * 0.014 * still;
    this.camera.position.set(a.x + Math.sin(yaw) * Math.cos(pitch) * a.dist, a.y + Math.sin(pitch) * a.dist, a.z + Math.cos(yaw) * Math.cos(pitch) * a.dist);
    this.camera.lookAt(a.x, a.y, a.z);
    this.camera.updateMatrixWorld();
  }

  private readonly loop = (now: number): void => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.loop);
    if (now - this.last < 1000 / FPS - 2) return;
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (this.canvas.offsetParent !== null) this.draw(dt);
  };

  private draw(dt: number): void {
    if (this.gone || !this.site || !this.host) return;
    this.time += dt;
    const k = 1 - Math.exp(-dt / EASE_S), a = this.at, t = this.want;
    for (const key of Object.keys(a) as (keyof Look)[]) a[key] += (t[key] - a[key]) * k;
    this.place();
    this.trees?.update(dt, this.camera.position, 0);
    for (const c of this.site.crane) c.rotation.y += dt * 0.045;
    if (this.finish) this.finish.render(this.scene, this.camera, this.evening);
    else this.renderer.render(this.scene, this.camera);
    this.o.onFrame?.();
  }

  // --- Pointing at things ---------------------------------------------------

  private pressing(): void {
    const ray = new THREE.Raycaster(), at = new THREE.Vector2(), hit = new THREE.Vector3();
    const under = (e: PointerEvent | MouseEvent): BuildingId | null => {
      const r = this.canvas.getBoundingClientRect();
      ray.setFromCamera(at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
      let best: BuildingId | null = null, near = Infinity;
      for (const p of this.places) {
        if (!ray.ray.intersectBox(p.box, hit)) continue;
        const d = hit.distanceTo(ray.ray.origin);
        if (d < near) { near = d; best = p.id; }
      }
      return best;
    };
    this.canvas.addEventListener('click', (e) => this.o.onPick?.(under(e)));
    this.canvas.addEventListener('pointermove', (e) => { this.canvas.style.cursor = this.o.onPick && under(e) ? 'pointer' : ''; });
  }

  // --- Letting go -----------------------------------------------------------

  private clear(): void {
    this.trees?.dispose(); this.trees = null;
    if (!this.site) return;
    this.scene.remove(this.site.root);
    for (const r of this.site.rubbish) r.dispose();
    this.site = null;
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    this.clear();
    for (const s of this.sheets.values()) { s.far.dispose(); s.normal?.dispose(); }
    this.fronts?.colour.dispose(); this.fronts?.bump?.dispose();
    for (const s of this.skies.values()) s.target.dispose();
    this.pmrem?.dispose();
    this.sun.shadow.map?.dispose();
    this.finish?.dispose();
    // Shared with the race, which simply sends it to its own card again.
    wearNoise().dispose();
    this.scene.environment = null;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

// ---------------------------------------------------------------------------
// Corners go dark
// ---------------------------------------------------------------------------

/**
 * Draws the scene, finds the corners in its depth, and puts it on the canvas
 * darkened there. It is what makes a model of a town look like something that
 * stands on the ground, and it is only for the better tier.
 */
class Finish {
  private readonly raw: THREE.WebGLRenderTarget;
  private readonly soft: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly corners: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.raw = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.soft = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.corners = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.raw.depthTexture }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uStep: { value: new THREE.Vector2() } },
      vertexShader, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv, uProj; uniform vec2 uStep;
        vec3 at(vec2 uv) { vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void main() {
          vec3 p = at(vUv);
          if (p.z < -900.0) { gl_FragColor = vec4(1.0); return; }
          vec3 r = at(vUv + vec2(uStep.x, 0.0)) - p, l = p - at(vUv - vec2(uStep.x, 0.0)), u = at(vUv + vec2(0.0, uStep.y)) - p, d = p - at(vUv - vec2(0.0, uStep.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
          float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, dark = 0.0;
          for (int i = 0; i < 14; i++) {
            float k = (float(i) + 0.5) / 14.0, a = spin + float(i) * 2.399963;
            // Two sizes at once: the crease along a wall, and the yard between two buildings.
            float reach = i % 2 == 0 ? 1.6 : 7.0;
            vec3 q = p + vec3(cos(a), sin(a), 0.0) * sqrt(k) * reach; vec4 c = uProj * vec4(q, 1.0);
            vec3 there = at(c.xy / c.w * 0.5 + 0.5) - p; float far = length(there);
            dark += max(0.0, dot(n, there) / (far + 0.05) - 0.12) * smoothstep(reach * 2.2, reach * 0.4, far);
          }
          gl_FragColor = vec4(vec3(clamp(1.0 - dark / 14.0 * 2.5, 0.0, 1.0)), 1.0);
        }`,
    });
    this.show = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: this.raw.texture }, tSoft: { value: this.soft.texture }, tDepth: { value: this.raw.depthTexture }, uStep: { value: new THREE.Vector2() }, uDark: { value: 1 }, uNear: { value: 1 }, uFar: { value: 1 } },
      vertexShader, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tScene, tSoft, tDepth; uniform vec2 uStep; uniform float uDark, uNear, uFar;
        float away(vec2 uv) { float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        void main() {
          float here = away(vUv), sum = 0.0, all = 0.0;
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
            vec2 q = vUv + vec2(float(x), float(y)) * uStep; float w = 1.0 / (1.0 + abs(away(q) - here) * 1.6);
            sum += texture2D(tSoft, q).r * w; all += w;
          }
          vec3 c = texture2D(tScene, vUv).rgb; float shade = mix(1.0, sum / all, uDark), lum = dot(c, vec3(0.3, 0.6, 0.1));
          // A lamp is not darkened by the corner it hangs in.
          c *= mix(vec3(shade), vec3(1.0), smoothstep(0.9, 2.2, lum));
          vec2 e = vUv - 0.5; c *= 1.0 - dot(e, e) * 0.34;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.corners);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  size(w: number, h: number): void {
    this.raw.setSize(w, h); this.soft.setSize(w, h);
    this.corners.uniforms.uStep.value.set(1 / w, 1 / h); this.show.uniforms.uStep.value.set(1 / w, 1 / h);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, evening: boolean): void {
    const r = this.renderer;
    this.corners.uniforms.uInv.value.copy(camera.projectionMatrixInverse); this.corners.uniforms.uProj.value.copy(camera.projectionMatrix);
    this.show.uniforms.uNear.value = camera.near; this.show.uniforms.uFar.value = camera.far; this.show.uniforms.uDark.value = evening ? 0.75 : 0.95;
    r.setRenderTarget(this.raw); r.render(scene, camera);
    this.quad.material = this.corners; r.setRenderTarget(this.soft); r.render(this.scene, this.eye);
    this.quad.material = this.show; r.setRenderTarget(null); r.render(this.scene, this.eye);
  }

  dispose(): void {
    this.raw.depthTexture?.dispose(); this.raw.dispose(); this.soft.dispose(); this.corners.dispose(); this.show.dispose(); this.quad.geometry.dispose();
  }
}
