import * as THREE from 'three';
import { buildPitCrew, type CrewFrame, type PitCrewScene } from './PitCrew';
import { carOnJacks, makeOnJacks } from './CarOnJacks';
import { gantryGeometry } from './PitKit';
import { structureMaterial } from './ChamferKit';
import { buildCar, type CarVisual } from './CarMesh';
import {
  makePitStopProgress, pitStopProgress, resolvePitStop, RELEASE_REACTION_S,
  type PitStopRequest, type PitStopResult,
} from '../race/PitStopChoreography';
import { Rng } from '../core/MathUtils';
import { SurfaceDetail, SURFACES } from './SurfaceDetail';
import { loadSky } from './SkyPhotos';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * A pit stop, on its own, on a canvas.
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 *
 * `PitStopChoreography` has known exactly what twenty-three people do for two
 * seconds since the stop model was written, and `PitCrew` has been drawing all
 * of them for as long. Neither was ever really SEEN. A stop happens once every
 * twenty laps, it lasts two seconds, the player is a passenger in their own car
 * facing forwards through a halo, and the one thing they cannot do while it
 * happens is look at it.
 *
 * That is a strange place to have put the most legible piece of teamwork in the
 * sport, and it is the gap this fills: the stop, on a pad, from outside, at
 * whatever speed you like, as many times as you like, with the timeline of who
 * finished when underneath it.
 *
 * ===========================================================================
 * WHAT IS AND IS NOT NEW HERE
 * ===========================================================================
 *
 * NOTHING ABOUT THE STOP IS NEW, and that is the point. `resolvePitStop` is the
 * same function the race calls, given the same request the race would build;
 * `pitStopProgress` is the same walk of it; `PitCrew.poseFrom` is the same
 * twenty-three people in the same postures. If the career buys a crew upgrade,
 * the stop on this screen gets faster by exactly the amount the race gets
 * faster, because it is the same model and there is no second copy of it.
 *
 * WHAT IS NEW is only the room: a flat pad, a lit box, a camera, and a clock
 * the viewer controls instead of the race controlling it. `CrewFrame` is the
 * boundary that made that possible — see the note on it in `PitCrew.ts`.
 *
 * The pad is deliberately NOT a garage interior. A garage is a box with a car
 * in it and the crew's backs to you; a pit BOX is the thing being simulated,
 * it is open on three sides, and every one of the twenty-three people is visible
 * from a three-quarter view above it. Drawing the shutter and the tyre racks
 * would cost geometry and hide the subject.
 */

/**
 * The pad the stop happens on, metres.
 *
 * MUCH larger than the crew need, and that is the point. At 16x22 — which is
 * generous for twenty-three people — the pad's own edge was in shot from every
 * camera, and a lit rectangle ending in mid-air reads as a slab floating in the
 * dark rather than as a floor. The fix is not to hide the edge with geometry,
 * it is to put the edge outside the fog: at 64x72 the surface fades to the
 * background colour long before it stops, so the room has no boundary at all.
 *
 * It costs two triangles.
 */
const PAD_W = 64;
const PAD_D = 72;

/**
 * How far outboard the "garage side" is, in the same measure `PitCrew` uses.
 *
 * `CrewFrame.apronFrom` is where the garage frontage starts, and anybody past
 * it is standing on a raised apron rather than on the flat. On a real circuit
 * that is a real kerb. Here the pad is flat, so this is set beyond anyone's
 * station and nobody is ever lifted — the study screen is about who does what,
 * and a crew member standing 8cm higher than his neighbour for reasons the
 * viewer cannot see is noise.
 */


export interface PitStopStageOptions {
  colour: number;
  accent: number;
  number?: number;
  code?: string;
  /** Written across the back of the rear wing. */
  wing?: string;
  /** The team's crew-quality parameter, seconds. Drives how fast the stop is. */
  crewTimeS: number;
  teamId: string;
  quality?: 'low' | 'high';
}

/** Everything a screen needs to draw its own timeline over this. */
export interface StopView {
  result: PitStopResult;
  /** Seconds into the stop, as the viewer's clock has it. */
  t: number;
  /** Playback rate, 1 = real time. */
  rate: number;
  playing: boolean;
}

export class PitStopStage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly crew: PitCrewScene;
  private readonly car: CarVisual;
  private readonly carGroup = new THREE.Group();
  private readonly frame: CrewFrame;
  private readonly progress = makePitStopProgress();
  private readonly onJacks = makeOnJacks();
  private readonly disposables: { dispose(): void }[] = [];

  private result: PitStopResult;
  private t = 0;
  private rate = 1;
  private playing = true;
  private raf = 0;
  private lastMs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private opts: PitStopStageOptions;

  /**
   * How long the stop is held on screen after the light goes green.
   *
   * A stop that snapped back to zero the instant the last nut was tight would
   * never let anybody see the release, which is the half of it the driver
   * actually experiences.
   */
  private static readonly TAIL_S = 1.6;

  /** Seconds of empty box before the work starts, so the set-up is visible. */
  static readonly LEAD_S = 1.6;

  constructor(opts: PitStopStageOptions) {
    this.opts = opts;
    const quality = opts.quality ?? 'high';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pitstage-canvas';
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: quality === 'high', alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.5));
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color(0x0a0e14);
    // Pulled in hard, and matched to the background exactly. The fog is not
    // atmosphere here — there is no weather on a pad indoors — it is the thing
    // that dissolves the floor before its edge arrives. Start it past the
    // furthest crew member (the spotter, about 6m back) and finish it well
    // inside the pad's half-depth.
    this.scene.fog = new THREE.Fog(0x0a0e14, 11, 26);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.setLook('three-quarter');

    this.buildRoom(quality);
    this.buildEnvironment();

    // The car, from the same builder the race uses, so what is being worked on
    // is the object the wheels actually come off in a session — same geometry,
    // same generated livery, same shared materials. `CarStage` calls this the
    // same way for the showroom.
    this.car = buildCar(opts.colour, opts.accent, {
      number: opts.number,
      code: opts.code,
      quality,
      team: opts.teamId,
      wing: opts.wing,
    });
    this.carGroup.add(this.car.root);
    this.scene.add(this.carGroup);
    this.disposables.push(this.car);

    this.crew = buildPitCrew(quality);
    this.scene.add(this.crew.root);

    this.result = this.resolve();

    const steel = structureMaterial({ roughness: 0.5, metalness: 0.3 });
    const gantry = new THREE.Mesh(gantryGeometry(5.5, opts.accent), steel);
    gantry.castShadow = true;
    this.scene.add(gantry);
    this.disposables.push(steel, gantry.geometry);

    this.frame = {
      box: new THREE.Matrix4(),
      // The garage side of this pad is the car's left. There is no garage, but
      // everybody is placed by it.
      outward: 1,
      result: this.result,
      progress: this.progress,
      elapsedS: 0,
      wallS: 0,
      working: true,
      toGoM: 0,
      toStopS: 0,
      settled: 1,
      visual: this.car,
      worn: 'medium',
      fresh: 'hard',
      teamId: opts.teamId,
      teamColour: opts.colour,
      teamAccent: opts.accent,
    };
  }

  /**
   * Resolves a fresh stop.
   *
   * Seeded off nothing, deliberately: pressing "again" has to be able to
   * produce a cross-threaded nut, because a stop that goes wrong is the most
   * informative thing this screen can show and a fixed seed would mean the
   * viewer only ever sees the clean one.
   */
  private resolve(): PitStopResult {
    const req: PitStopRequest = {
      crewTimeS: this.opts.crewTimeS,
      extraWorkS: 0,
      penaltyS: 0,
      holdBeforeWorkS: 0,
      noseChange: false,
      // Zero, and this is a decision rather than an oversight. A held release
      // is the STRATEGIST's failure — a car in the fast lane the spotter can
      // see — and on a pad with no fast lane there is nothing for the light to
      // be held for. Showing one here would be showing a consequence with its
      // cause cropped out of frame.
      trafficRisk: 0,
    };
    return resolvePitStop(req, new Rng((Math.random() * 0xffffffff) >>> 0));
  }

  /** The room: a pad, a box, and the light rig above it. */
  private buildRoom(quality: 'low' | 'high'): void {
    /**
     * THE PAD IS REAL ASPHALT, not a grey plane.
     *
     * The first version of this stage was `MeshStandardMaterial({ color:
     * 0x2a2d33 })` — a flat colour over three hundred square metres, which is
     * the single strongest "untextured 3D scene" signal there is and is the
     * exact thing `SurfaceDetail` was written to stop. It was also absurd on
     * its own terms: the captured ambientCG asphalt had just been wired into
     * every OTHER surface in the game, and the one screen built to show the
     * work off was the one screen still drawing bare grey.
     *
     * `SurfaceDetail` is used rather than binding the maps here directly, so
     * this floor gets the same treatment the circuit gets — the same two
     * incommensurate procedural octaves under the same photograph, the same
     * aggregate response to the camera's footprint, the same band limits from
     * issue #48. A second, simpler way of texturing asphalt would be a second
     * description of asphalt, and it would look different from the road on the
     * screen the player just came from.
     *
     * A pit box is asphalt, not concrete: the lane is part of the circuit
     * surface. The garage floor behind it is the painted concrete, and that is
     * what the apron below uses.
     */
    const detail = new SurfaceDetail();
    this.disposables.push(detail);

    const padMat = new THREE.MeshStandardMaterial({ color: 0x4a4d52 });
    detail.apply(padMat, SURFACES.asphalt);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(PAD_W, PAD_D), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.receiveShadow = quality === 'high';
    this.scene.add(pad);
    this.disposables.push(pad.geometry, padMat);

    // The garage apron the crew's outboard side stands against, in concrete.
    // It is what stops the box reading as a rectangle painted on an infinite
    // plane — a pit lane has a building down one side of it, and the eye reads
    // "indoors" from the change of material long before it reads the wall.
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x5a5c60 });
    detail.apply(apronMat, SURFACES.wall);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(9, PAD_D), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(-9.6, 0.09, 0);
    apron.receiveShadow = quality === 'high';
    this.scene.add(apron);
    this.disposables.push(apron.geometry, apronMat);

    // The box markings. A real pit box is a painted rectangle with a cross at
    // the target the front jack man stands on, and the driver aims at it — so
    // it is the one piece of paint that is genuinely part of the choreography
    // rather than decoration.
    const paint = new THREE.MeshBasicMaterial({ color: 0xd8c23a });
    this.disposables.push(paint);
    const line = (w: number, d: number, x: number, z: number): void => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.006, z);
      this.scene.add(m);
      this.disposables.push(m.geometry);
    };
    const BOX_W = 4.2;
    const BOX_D = 8.4;
    line(BOX_W, 0.10, 0, BOX_D / 2);
    line(BOX_W, 0.10, 0, -BOX_D / 2);
    line(0.10, BOX_D, BOX_W / 2, 0);
    line(0.10, BOX_D, -BOX_W / 2, 0);
    // The cross the nose is parked on.
    line(1.2, 0.09, 0, 1.72);
    line(0.09, 1.2, 0, 1.72);

    // Light. A key from above and in front, which is where a garage's ceiling
    // rig is, plus a cool fill from behind so the far side of a kneeling figure
    // is not a silhouette. Two lights, because a pit box under a gantry really
    // is lit from almost directly overhead and the shape of everybody in it
    // comes from that one fact.
    const key = new THREE.DirectionalLight(0xfff0dc, 3.1);
    key.position.set(3.5, 9, 6);
    if (quality === 'high') {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 30;
      const c = key.shadow.camera as THREE.OrthographicCamera;
      c.left = -9; c.right = 9; c.top = 9; c.bottom = -9;
      c.updateProjectionMatrix();
    }
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.85);
    fill.position.set(-5, 4, -7);
    this.scene.add(fill);
    this.scene.add(new THREE.HemisphereLight(0x8fa6c8, 0x1a1c20, 0.7));
  }

  /**
   * WHAT THE PAINT REFLECTS — and the reason this stage looked like plastic.
   *
   * =========================================================================
   * THE DEFECT
   * =========================================================================
   *
   * This stage shipped with `scene.environment` never set. Not set to
   * something cheap — never set at all.
   *
   * A Formula 1 car's bodywork in this renderer is a clearcoat over metallic
   * paint, and the overwhelming majority of what makes such a surface look
   * like a physical object is the SPECULAR term: the long soft smear of the
   * light rig down a flank, the horizon line running along a sidepod, the sky
   * caught in the top of the airbox. All of that is sampled from the
   * environment map. With no environment map every one of those goes to black
   * and what is left is the diffuse term alone — which is, exactly and
   * literally, what flat plastic looks like.
   *
   * `CarStage` has known this since it was written; its own note says the car
   * stands in "a photographer's lighting rig, as a PMREM". This stage was
   * built alongside it and did not copy the one thing that mattered most.
   *
   * =========================================================================
   * WHY THE HDRI AND NOT A GENERATED RIG
   * =========================================================================
   *
   * `CarStage` generates six emissive panels because it is a SHOWROOM: a
   * launch photograph, lit the way a launch photograph is lit, and a captured
   * sky would be wrong in it.
   *
   * A pit box is not a showroom. It is outdoors, under a gantry, beside a
   * building, and the thing a real car reflects there is the sky. So this
   * takes the Poly Haven CC0 HDRI the race already uses — the same file, the
   * same `assets/sky/` directory, via the same loader — because it is the
   * right image and because it is already on disk.
   *
   * FALLBACK, and it is not the black it was. `RoomEnvironment` is three's own
   * generated interior: no files, a few hundred triangles of emissive geometry
   * filtered into a PMREM, and it is a perfectly reasonable thing for a car in
   * a garage to reflect. A clean clone with no assets therefore gets a lit car
   * rather than a dark one, which is the standard this project holds every
   * other optional asset to.
   */
  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.disposables.push(pmrem);

    // The fallback goes in FIRST and synchronously, so there is never a frame
    // with no environment — including the very first one, which is the frame a
    // screenshot harness is most likely to catch.
    const room = new RoomEnvironment();
    const generated = pmrem.fromScene(room, 0.04);
    this.scene.environment = generated.texture;
    this.scene.environmentIntensity = 0.85;
    this.disposables.push(generated);

    void loadSky(this.renderer, pmrem, 'partly_cloudy').then((sky) => {
      if (!sky) return; // The generated room is already up.
      if (this.disposed) { sky.target.dispose(); return; }
      this.scene.environment = sky.target.texture;
      // Below 1.0 because a pit box is shaded by the gantry and the garage
      // above it; the car is not standing in open sky and should not reflect
      // as though it were.
      this.scene.environmentIntensity = 0.72;
      this.disposables.push(sky.target);
    });
  }

  /** Where the camera stands. */
  setLook(look: 'three-quarter' | 'overhead' | 'front-corner' | 'low'): void {
    switch (look) {
      case 'overhead':
        // Straight down, which is the only view in which all four corners and
        // both jacks are legible at once. This is the diagram view, and it is
        // the one the whole screen is really for.
        //
        // 11.5 rather than 13.5: the crew span about 7m nose-to-tail and 5m
        // across, and at the old height they sat in the middle third of the
        // frame with the pad's edge for company. The tiny x and z offsets stop
        // `lookAt` degenerating when the camera is directly above its target.
        this.camera.position.set(0.01, 11.5, 0.2);
        break;
      case 'front-corner':
        // Over the front jack man's shoulder: what the driver is looking at.
        this.camera.position.set(3.2, 1.9, 7.4);
        break;
      case 'low':
        // Wheel height at the left front, where the three people on one corner
        // are stacked inside a metre of each other.
        this.camera.position.set(4.6, 0.75, 3.1);
        break;
      default:
        // Closer than it was. The stop is a scrum inside about four metres and
        // framing it politely from across the room is what made the first
        // version read as a diorama.
        this.camera.position.set(5.9, 4.1, 6.9);
    }
    this.camera.lookAt(0, 0.55, 0);
  }

  mount(host: HTMLElement): void {
    if (this.disposed) return;
    host.appendChild(this.canvas);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
    this.lastMs = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private resize = (): void => {
    const host = this.canvas.parentElement;
    if (!host) return;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  // --- transport ------------------------------------------------------------

  /** Total length of the replay, including the lead-in and the tail. */
  get durationS(): number {
    return PitStopStage.LEAD_S + this.result.stationaryS + PitStopStage.TAIL_S;
  }

  play(): void { this.playing = true; }
  pause(): void { this.playing = false; }
  setRate(rate: number): void { this.rate = rate; }

  /** Scrubs to a point on the replay clock, including the lead-in. */
  seek(t: number): void {
    this.t = Math.max(0, Math.min(this.durationS, t));
  }

  /** Resolves a NEW stop and starts it from the top. */
  again(): void {
    this.result = this.resolve();
    this.frame.result = this.result;
    this.t = 0;
    this.playing = true;
  }

  /** Replays the SAME stop from the top. */
  restart(): void {
    this.t = 0;
    this.playing = true;
  }

  view(): StopView {
    return {
      result: this.result,
      t: Math.max(0, this.t - PitStopStage.LEAD_S),
      rate: this.rate,
      playing: this.playing,
    };
  }

  /** Called every frame with the current view, so a screen can redraw its HUD. */
  onTick: ((view: StopView) => void) | null = null;

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, (nowMs - this.lastMs) / 1000);
    this.lastMs = nowMs;
    if (this.playing) {
      this.t += dt * this.rate;
      if (this.t >= this.durationS) {
        this.t = this.durationS;
        this.playing = false;
      }
    }

    this.pose();
    this.renderer.render(this.scene, this.camera);
    this.onTick?.(this.view());
  };

  /** The car rolls in, is worked on, and drives away again. */
  private pose(): void {
    const { result: r, frame, progress, car, crew } = this, t = this.t - PitStopStage.LEAD_S;
    const stopT = Math.max(0, Math.min(r.stationaryS, t)), gone = Math.max(0, t - r.stationaryS);
    pitStopProgress(r, stopT, progress);
    frame.elapsedS = stopT;
    frame.wallS = this.t;
    frame.working = t >= 0 && gone <= 0;
    // Braking evenly to a stop on the marks, and off again with the wheels turning.
    const toGo = t < 0 ? 3.2 * t * t : 0, away = 3.4 * gone * gone;
    frame.toGoM = toGo; frame.toStopS = Math.max(0, -t);
    frame.goneS = gone > 0 ? gone : undefined;
    carOnJacks(progress.jackFront, progress.jackRear, stopT + gone - (r.stationaryS - r.heldS - RELEASE_REACTION_S), this.onJacks);
    this.carGroup.position.set(0, this.onJacks.lift, away - toGo);
    this.carGroup.rotation.x = this.onJacks.pitch + (t < 0 ? 0.012 : 0.012 * Math.exp(-9 * stopT) * Math.cos(16 * stopT)) - Math.min(0.012, gone * 0.05);
    car.planted.position.y = -this.onJacks.droop;
    car.setCompound(gone > 0 ? frame.fresh : frame.worn);
    const turn = (away - toGo) / car.tyreRadiusM;
    for (const w of [car.frontLeftSpin, car.frontRightSpin, car.rearLeftSpin, car.rearRightSpin]) w.rotation.x = turn;
    this.carGroup.updateMatrixWorld(true);
    crew.poseFrom(frame);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    this.crew.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    // Browsers keep only so many graphics contexts and drop the oldest, which
    // is the one the race is drawn with.
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
