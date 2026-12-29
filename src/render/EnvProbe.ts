import * as THREE from 'three';
import { loadSky, type Sky } from './SkyPhotos';

/**
 * The environment probe: the thing the car's paint reflects.
 *
 * Two kinds. The generated one below is there from the first frame and is all a
 * floodlit circuit uses. By day a photographed sky (`SkyPhotos.ts`) replaces it
 * as soon as it has loaded, turned so that its sun stands where the scene's does.
 *
 * This is the highest-leverage object in the whole renderer, and the reason is
 * worth stating plainly, because the first version of it got this exactly wrong.
 *
 * A `MeshStandardMaterial` computes its specular response by integrating the
 * environment over a cone whose width is set by roughness. If the environment is
 * a SMOOTH GRADIENT, that integral is — to within a few percent — the same
 * number everywhere on a curved panel. Which means the reflection term is a flat
 * wash, the diffuse term is a flat wash, and the sum of two flat washes is
 * painted plastic. That is what the previous 64x64 "bright above, dark below,
 * warm on one side" probe produced, and no amount of tuning roughness rescues
 * it, because the information simply is not in the probe.
 *
 * What makes a car look like a car is CONTRAST IN THE PROBE, specifically:
 *
 *  - A HARD HORIZON. The single most important feature. Sky is bright, ground is
 *    dark, and the line between them is sharp. As a curved flank turns past the
 *    horizon, its reflection sweeps from bright to dark across a few centimetres
 *    — that travelling light/dark boundary along a sidepod is the whole reason
 *    the shape reads as a shape. A probe without a horizon has no shape cue at
 *    all.
 *  - A SMALL, VERY BRIGHT SUN. Order 100x the sky's radiance, not 1.2x. This is
 *    what puts a compact hot highlight on the airbox and along the halo, and it
 *    only works if the probe is float — an 8-bit probe clips it to the same
 *    white as the sky and the highlight disappears into the wash.
 *  - HORIZONTAL STRUCTURE. Cloud banding by day, a ring of floodlights at night,
 *    a bright horizon haze band always. These stretch into the long streaky
 *    highlights that run the length of a real car's bodywork. They are the
 *    difference between "shiny" and "wet-looking".
 *
 * Cost: one 256x128 float image, generated once per ambience, PMREM-filtered,
 * and then it is free.
 */

export type Ambience = 'day' | 'dusk' | 'night';

/** Equirectangular probe resolution. PMREM downsamples anyway; this is plenty. */
const W = 256;
const H = 128;

interface Palette {
  /** Zenith, horizon-sky, and ground colours as linear RGB triples. */
  zenith: [number, number, number];
  horizon: [number, number, number];
  ground: [number, number, number];
  /** Sun colour and peak radiance multiplier. */
  sun: [number, number, number];
  sunPower: number;
  /** Elevation of the sun, in degrees above the horizon. */
  sunElevation: number;
  /** Azimuth of the sun, in degrees. */
  sunAzimuth: number;
  /** Strength of the bright haze band sitting on the horizon. */
  hazeBoost: number;
  /** Cloud/floodlight banding strength. */
  banding: number;
  /** Number of discrete light sources around the horizon (floodlights). */
  floodlights: number;
  /** Radiance of each floodlight. */
  floodPower: number;
  /** Colour of the floodlights. */
  floodColour: [number, number, number];
}

const PALETTES: Record<Ambience, Palette> = {
  day: {
    zenith: [0.06, 0.13, 0.34],
    horizon: [0.55, 0.66, 0.82],
    ground: [0.035, 0.036, 0.040],
    sun: [1.0, 0.93, 0.80],
    sunPower: 220,
    sunElevation: 52,
    sunAzimuth: 205,
    hazeBoost: 1.5,
    // Enough to draw a moving highlight down a flank, not enough to read as
    // wood grain. Above about 0.3 the bands stop looking like reflected cloud
    // and start looking like a texture painted on the paint.
    banding: 0.26,
    floodlights: 0,
    floodPower: 0,
    floodColour: [1, 1, 1],
  },
  dusk: {
    zenith: [0.035, 0.055, 0.16],
    horizon: [0.85, 0.36, 0.20],
    ground: [0.022, 0.018, 0.020],
    sun: [1.0, 0.55, 0.22],
    sunPower: 90,
    sunElevation: 6,
    sunAzimuth: 250,
    hazeBoost: 2.1,
    banding: 0.55,
    floodlights: 0,
    floodPower: 0,
    floodColour: [1, 1, 1],
  },
  night: {
    // A night probe is NOT "the day probe, darker". At night the only things
    // that reflect are the floodlights, and they are point-like and violently
    // brighter than everything else in frame. That ratio — a near-black dome
    // punctured by a ring of small hot sources — is exactly what produces the
    // hard specular streaks running along a car's flanks under lights, and it
    // is the entire reason the reference footage reads as a night race rather
    // than as a grey race.
    // The sky is genuinely near-black, but the band around the horizon is not:
    // it is full of lit grandstand, lit run-off and the city glow behind, and
    // that band is where a car on a flat piece of road takes most of its
    // reflection from.
    zenith: [0.004, 0.006, 0.016],
    horizon: [0.070, 0.076, 0.098],
    ground: [0.030, 0.030, 0.033],
    sun: [0.5, 0.6, 0.9],
    sunPower: 0,
    sunElevation: 60,
    sunAzimuth: 30,
    hazeBoost: 1.9,
    banding: 0.20,
    floodlights: 14,
    // Hot enough that a gloss panel returns a clipped white streak, which is
    // what a floodlit car actually does, but not so hot that the streak spreads
    // across the whole flank and erases the livery under it.
    floodPower: 20,
    floodColour: [1.0, 0.97, 0.88],
  },
};

/** Smooth Hermite step, matching the GLSL builtin. */
function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Renders the probe into a half-float equirectangular texture.
 *
 * Float matters more here than resolution. The sun is two hundred times the
 * radiance of the sky; in eight bits both are 255 and the car loses its
 * highlight entirely.
 */
function renderProbe(p: Palette, wetness: number): THREE.DataTexture {
  const data = new Float32Array(W * H * 4);

  const sunEl = (p.sunElevation * Math.PI) / 180;
  const sunAz = (p.sunAzimuth * Math.PI) / 180;
  const sunDir: [number, number, number] = [
    Math.cos(sunEl) * Math.sin(sunAz),
    Math.sin(sunEl),
    Math.cos(sunEl) * Math.cos(sunAz),
  ];

  // Overcast flattens the probe: a wet race genuinely has no hard sun, and
  // leaving one in is why an overcast scene can still show a hot highlight
  // that agrees with nothing else on screen.
  const sunPower = p.sunPower * (1 - wetness * 0.85);
  const bandAmount = p.banding * (1 - wetness * 0.5);

  for (let y = 0; y < H; y++) {
    // v = 0 at the top of the sphere.
    const theta = ((y + 0.5) / H) * Math.PI;
    const cy = Math.cos(theta);
    const sy = Math.sin(theta);

    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W) * Math.PI * 2;
      const dx = sy * Math.sin(phi);
      const dz = sy * Math.cos(phi);
      const dy = cy;

      let r: number, g: number, b: number;

      if (dy >= 0) {
        // --- Sky ---------------------------------------------------------
        // Biased toward the horizon so most of the dome's dynamic range sits
        // in the band a car actually reflects.
        const t = Math.pow(dy, 0.42);
        r = p.horizon[0] + (p.zenith[0] - p.horizon[0]) * t;
        g = p.horizon[1] + (p.zenith[1] - p.horizon[1]) * t;
        b = p.horizon[2] + (p.zenith[2] - p.horizon[2]) * t;

        // Horizontal banding. Low-frequency in elevation, so it stretches into
        // long highlights along a flank rather than dappling it.
        const band =
          Math.sin(dy * 11.0 + phi * 1.7) * 0.5 +
          Math.sin(dy * 23.0 - phi * 2.9) * 0.3 +
          Math.sin(dy * 41.0 + phi * 0.8) * 0.2;
        const bandMask = smoothstep(0.02, 0.55, dy) * (1 - smoothstep(0.6, 1.0, dy));
        const k = 1 + band * bandAmount * bandMask;
        r *= k; g *= k; b *= k;
      } else {
        // --- Ground ------------------------------------------------------
        // Dark, and slightly warmer looking straight down. The important part
        // is not what colour it is, it is that it is DARK and that the edge
        // against the sky is sharp.
        const t = Math.pow(-dy, 0.6);
        const fade = 1 - t * 0.45;
        r = p.ground[0] * fade;
        g = p.ground[1] * fade;
        b = p.ground[2] * fade;

        // Wet asphalt mirrors the sky back up. This is what makes a car look
        // like it is standing on a wet track rather than floating over a hole.
        if (wetness > 0.02) {
          const m = wetness * 0.55 * (1 - smoothstep(0.0, 0.5, -dy));
          r += p.horizon[0] * m;
          g += p.horizon[1] * m;
          b += p.horizon[2] * m;
        }
      }

      // --- Horizon haze band -----------------------------------------------
      // A bright, narrow strip sitting exactly on the horizon. This is the
      // brightest large feature in most real environments — distant sky through
      // haze, or the lit run-off and pit buildings — and it is what draws the
      // long horizontal highlight down the length of a sidepod.
      const haze = Math.exp(-Math.abs(dy) * 26.0) * p.hazeBoost;
      r += p.horizon[0] * haze;
      g += p.horizon[1] * haze;
      b += p.horizon[2] * haze;

      // --- Sun -------------------------------------------------------------
      if (sunPower > 0) {
        const d = dx * sunDir[0] + dy * sunDir[1] + dz * sunDir[2];
        if (d > 0) {
          // A small hard disc plus a wide forward-scattering skirt. The skirt
          // is what stops the highlight looking like a sticker.
          const disc = smoothstep(0.9975, 0.9995, d) * sunPower;
          const skirt = Math.pow(d, 220) * sunPower * 0.22 + Math.pow(d, 9) * 0.25;
          const s = disc + skirt;
          r += p.sun[0] * s;
          g += p.sun[1] * s;
          b += p.sun[2] * s;
        }
      }

      // --- Floodlights -------------------------------------------------------
      // A ring of small, very hot sources at about 18 degrees of elevation,
      // which is roughly where a real circuit's masts sit relative to a car.
      if (p.floodlights > 0) {
        const el = Math.asin(Math.max(-1, Math.min(1, dy)));
        for (let i = 0; i < p.floodlights; i++) {
          const a = (i / p.floodlights) * Math.PI * 2;
          // Two rows, slightly staggered, so a rotating car sweeps through them
          // continuously instead of strobing.
          const targetEl = (i % 2 === 0 ? 17 : 25) * (Math.PI / 180);
          let da = phi - a;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          const de = el - targetEl;
          const d2 = (da * da) / 0.0016 + (de * de) / 0.0009;
          if (d2 < 24) {
            const s = Math.exp(-d2) * p.floodPower;
            r += p.floodColour[0] * s;
            g += p.floodColour[1] * s;
            b += p.floodColour[2] * s;
          }
        }
      }

      const o = (y * W + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 1;
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  toHalfFloat(tex);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  // Already linear radiance: no colour-space conversion wanted.
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// The captured sky.
// ---------------------------------------------------------------------------

/**
 * The overcast sky a wet day turns into.
 *
 * Night has no photograph on purpose. A floodlit circuit's paint reflects lamps
 * and not stars, and the generated probe is a model of exactly that.
 */
const WET_SKY = 'overcast';
const DEFAULT_SKY = 'partly_cloudy';
/** Wetness at which cloud starts to close in, and at which it has. */
const CLOUD_FROM = 0.08;
const CLOUD_FULL = 0.5;
/** Steps from the dry sky to the wet one: fine enough not to be seen as steps. */
const CLOUD_STEPS = 32;

/**
 * Repacks a full-float image as half-float, in place.
 *
 * Many phones cannot smooth between the texels of a 32-bit float texture and
 * read it as black, which is a black sky and an unlit car. Every device that can
 * run the game can do it at 16 bits, and it is half the memory.
 */
function toHalfFloat(tex: THREE.DataTexture): void {
  const from = tex.image.data as Float32Array;
  const to = new Uint16Array(from.length);
  for (let i = 0; i < from.length; i++) to[i] = THREE.DataUtils.toHalfFloat(Math.min(from[i], 65000));
  (tex.image as { data: Uint16Array }).data = to;
  tex.type = THREE.HalfFloatType;
  tex.needsUpdate = true;
}

/** Two filtered skies laid over one another, for the hour between dry and wet. */
class SkyBlend {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly mat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, uMix: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; varying vec2 vUv;
      void main() { gl_FragColor = mix(texture2D(tA, vUv), texture2D(tB, vUv), uMix); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);

  constructor(private readonly renderer: THREE.WebGLRenderer, like: THREE.WebGLRenderTarget) {
    this.target = like.clone();
    this.target.texture.mapping = like.texture.mapping;
    this.target.texture.name = like.texture.name;
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  draw(a: THREE.Texture, b: THREE.Texture, amount: number): THREE.Texture {
    this.mat.uniforms.tA.value = a;
    this.mat.uniforms.tB.value = b;
    this.mat.uniforms.uMix.value = amount;
    const was = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(was);
    return this.target.texture;
  }

  dispose(): void {
    this.target.dispose();
    this.mat.dispose();
    this.quad.geometry.dispose();
  }
}

/**
 * Owns the scene's environment map and swaps it when the light changes.
 *
 * The generated probe is always there first, so there is never a frame with no
 * light in it. A photographed sky replaces it as soon as it has loaded.
 */
export class EnvProbe {
  /** False until a photographed sky is installed, so a silent fallback can be seen. */
  hdriActive = false;
  /** The sky currently installed, for the probe's report. */
  hdriName = '';

  private pmrem: THREE.PMREMGenerator;
  private target: THREE.WebGLRenderTarget | null = null;
  private key = '';
  private readonly jobs = new Map<string, Promise<Sky | null>>();
  /** Skies that have finished loading, by name. */
  private readonly ready = new Map<string, Sky>();
  /** Skies that were asked for and are not there. */
  private readonly missing = new Set<string>();
  private blend: SkyBlend | null = null;
  /** The last request, repeated when a sky it was waiting for arrives. */
  private last: (() => void) | null = null;
  private installed = '';
  private sky: THREE.Texture | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  /**
   * Lights the scene for a time of day and an amount of rain. A repeat call with
   * nothing changed is free.
   */
  apply(
    scene: THREE.Scene, ambience: Ambience, wetness: number,
    /** Where the scene's key light stands. The sky is turned to put its sun there. */
    sunPosition?: THREE.Vector3,
    skyName = DEFAULT_SKY,
  ): void {
    const wet = Math.min(1, Math.max(0, wetness));
    this.last = () => this.apply(scene, ambience, wetness, sunPosition, skyName);

    if (ambience !== 'night') {
      const dry = this.ready.get(skyName);
      const rain = this.ready.get(WET_SKY);
      if (!dry) this.fetch(skyName);
      // Fetched with the dry one and not when the rain starts, which is the
      // middle of a race.
      if (!rain) this.fetch(WET_SKY);
      const t = Math.min(1, Math.max(0, (wet - CLOUD_FROM) / (CLOUD_FULL - CLOUD_FROM)));
      const cloud = Math.round(t * t * (3 - 2 * t) * CLOUD_STEPS) / CLOUD_STEPS;
      // The rain sky never stands in for a dry one that is still on its way: the
      // race would open under a deck of cloud and then blow clear in a frame.
      const have = dry ?? (cloud >= 0.5 || this.missing.has(skyName) ? rain : undefined);
      if (have) {
        this.install(scene, dry ?? have, rain ?? have, dry && rain ? cloud : 0,
          sunPosition ? Math.atan2(sunPosition.x, sunPosition.z) : null);
        return;
      }
    }

    // Quantised, so drizzle drifting from 0.30 to 0.31 does not rebuild it.
    const w = Math.round(wet * 4) / 4;
    const key = `${ambience}:${w}`;
    if (key !== this.key || !this.target) {
      const src = renderProbe(PALETTES[ambience], w);
      const next = this.pmrem.fromEquirectangular(src);
      src.dispose();
      this.target?.dispose();
      this.target = next;
      this.key = key;
    }
    scene.environment = this.target.texture;
    scene.environmentIntensity = 1;
    scene.environmentRotation.set(0, 0, 0);
    this.hdriActive = false;
    this.hdriName = '';
    this.installed = '';
  }

  private install(scene: THREE.Scene, dry: Sky, wet: Sky, cloud: number, wantAzimuth: number | null): void {
    const key = `${dry.name}:${wet.name}:${cloud}`;
    if (key !== this.installed) {
      this.installed = key;
      this.sky = cloud >= 1 ? wet.target.texture : dry.target.texture;
      if (cloud > 0 && cloud < 1) {
        this.blend ??= new SkyBlend(this.renderer, dry.target);
        this.sky = this.blend.draw(dry.target.texture, wet.target.texture, cloud);
      }
    }
    // Every time, because a new session clears the scene and may want the same sky.
    // The sky seen and the sky reflected are the same picture, so the two can
    // never disagree, and it is held in memory once.
    scene.environment = this.sky;
    scene.background = this.sky;
    scene.backgroundBlurriness = 0;
    scene.environmentIntensity = dry.gain + (wet.gain - dry.gain) * cloud;
    // The deck of cloud is brightest overhead, and at its full strength the camera
    // sees a white sheet up there with no cloud in it.
    scene.backgroundIntensity = scene.environmentIntensity * (1 - 0.32 * cloud);
    const turn = dry.sunAzimuth === null || wantAzimuth === null ? 0 : wantAzimuth - dry.sunAzimuth;
    scene.environmentRotation.set(0, turn, 0);
    scene.backgroundRotation.set(0, turn, 0);
    this.hdriActive = true;
    this.hdriName = cloud >= 0.5 ? wet.name : dry.name;
  }

  private fetch(name: string): void {
    if (this.jobs.has(name)) return;
    const job = loadSky(this.renderer, this.pmrem, name);
    this.jobs.set(name, job);
    void job.then((sky) => {
      if (this.jobs.get(name) !== job) { sky?.target.dispose(); return; }
      if (!sky) { this.missing.add(name); this.last?.(); return; }
      this.ready.set(name, sky);
      this.last?.();
    });
  }

  /**
   * Fetches a session's two skies while its loading screen is up, and lets go of
   * the ones it does not want: each is 25MB on the card.
   */
  preload(skyName: string, night: boolean): Promise<void> {
    const wanted = night ? [] : [skyName, WET_SKY];
    for (const [name, sky] of this.ready) {
      if (wanted.includes(name) || sky.target.texture === this.sky) continue;
      sky.target.dispose();
      this.ready.delete(name);
      this.jobs.delete(name);
    }
    for (const name of wanted) if (!this.ready.has(name)) this.fetch(name);
    return this.settled();
  }

  /** Settles when every sky asked for so far has arrived or failed. */
  async settled(): Promise<void> {
    await Promise.all(this.jobs.values());
  }

  /**
   * Forgets everything on the graphics card, after the card has forgotten it.
   * The next `apply` builds it all again.
   */
  reset(): void {
    this.target?.dispose();
    this.target = null;
    this.key = '';
    this.installed = '';
    this.sky = null;
    this.blend?.dispose();
    this.blend = null;
    for (const sky of this.ready.values()) sky.target.dispose();
    this.ready.clear();
    this.jobs.clear();
    this.missing.clear();
    this.pmrem.dispose();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  dispose(): void {
    this.last = null;
    this.reset();
    this.pmrem.dispose();
  }
}
