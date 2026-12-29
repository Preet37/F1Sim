import * as THREE from 'three';

/**
 * Rain in the air, as a camera-anchored volume of falling streaks.
 *
 * WHY NOT THE PARTICLE SYSTEM. `ParticleSystem` is built around emission: a car
 * throws up spray, a tyre smokes, and each particle is born somewhere specific
 * at a specific moment. Rain is the opposite — it is everywhere, it has always
 * been falling, and none of it belongs to anything. Feeding it through an
 * emitter means either spawning thousands of particles a second (which empties
 * a ring buffer that other effects need) or spawning too few and drawing
 * sparse, obviously-fake dots.
 *
 * So this is a fixed volume that never spawns anything. Every drop exists for
 * the whole session; the vertex shader falls it, wraps it modulo the box, and
 * re-centres the box on the camera every frame. Nothing is uploaded after
 * construction, nothing is culled, and the whole effect is ONE draw call.
 *
 * WHY THIN QUADS. They were one-pixel lines, which is the most WebGL will draw,
 * and at a session's resolution a pale line one pixel wide in front of a pale sky
 * was not there: the badge said heavy rain over a dry-looking picture. A streak is
 * now a strip a chosen number of pixels wide, thicker close to the lens.
 *
 * WHERE THE STREAK POINTS. Along the drop's path AS THE CAMERA SEES IT, not along
 * its fall. At a standstill that is down and with the wind; at 250 km/h the drops
 * come at the windscreen out of one point ahead, which is what an onboard shot of a
 * wet race looks like.
 */

/** Drops in the volume at full intensity. */
const MAX_DROPS_HIGH = 10000;
/**
 * ...and on the low quality path. Not zero: rain is the single clearest signal
 * that the weather has changed, and a machine that cannot afford it is better
 * served by fewer drops than by a dry-looking downpour.
 */
const MAX_DROPS_LOW = 5000;

/** How long the shutter is open, s. It sets the length of a streak. */
const SHUTTER_S = 1 / 26;

/**
 * Side of the volume the drops live in, metres. It was 90, and most of the drops were
 * too far away to be seen one by one. Rain at that distance is mist, and the fog has it.
 */
const BOX_M = 26;
/** ...and its height. Taller than it is wide, so looking up finds rain. */
const BOX_H = 16;

/**
 * Terminal velocity of a raindrop, m/s.
 *
 * Real, and worth being real about: a 2mm drop falls at about 6.5 m/s and a
 * 5mm one at about 9 m/s (Gunn & Kinzer, 1949, and the standard measurement
 * ever since). Heavier rain has bigger drops, so the fall speed rises with
 * intensity, which is why a downpour looks like it is coming down harder as
 * well as thicker.
 */
const FALL_MIN_MS = 6.0;
const FALL_MAX_MS = 9.2;

/**
 * How the rain is DRAWN, as opposed to how much of it there is.
 *
 * Added for the title sequence, which needs the same weather in a completely
 * different picture: a car standing in a dark hall three metres from the lens,
 * where the race's settings — tuned against a bright track at 300km/h with the
 * nearest drops faded out to a distance of seven metres — put every drop
 * either behind the fade or below the noise floor, and the rain was invisible.
 * Absent, every value is the race's, so nothing about a session changes.
 */
export interface RainStyle {
  /** Multiplies the drawn opacity. */
  gain?: number;
  /** Metres at which a drop reaches full opacity. The race wants 3; a close,
   *  slow camera wants much less or the whole volume is faded away. */
  nearM?: number;
  /** Streak colour. */
  colour?: number;
  /**
   * Side and height of the volume, metres.
   *
   * The default 90m box is sized for a car covering eighty metres a second: it
   * has to be wider than anything the camera can outrun in a frame. A stage
   * where the subject never moves wants a fraction of that, because the drop
   * COUNT is fixed — the same 1600 drops in a 90m box are one per sixty-six
   * cubic metres and invisible, and in a 26m box they are rain.
   */
  boxM?: number;
  boxH?: number;
  /** Width of a streak in pixels, away from the lens. */
  px?: number;
  /** Seconds of travel in one streak. */
  shutterS?: number;
}

export class RainCurtain {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly maxDrops: number;
  private readonly gain: number;
  /** How much of the volume is currently drawn, 0..1. */
  private intensity = 0;
  private readonly was = new THREE.Vector3(NaN, 0, 0);

  constructor(quality: 'low' | 'high', style: RainStyle = {}) {
    this.maxDrops = quality === 'high' ? MAX_DROPS_HIGH : MAX_DROPS_LOW;
    this.gain = style.gain ?? 1;
    const boxM = style.boxM ?? BOX_M;
    const boxH = style.boxH ?? BOX_H;

    const n = this.maxDrops;
    const seed = new Float32Array(n * 4 * 3);
    const end = new Float32Array(n * 4);
    const rank = new Float32Array(n * 4);
    const size = new Float32Array(n * 4);
    const side = new Float32Array(n * 4);
    const index = new Uint16Array(n * 6);

    for (let i = 0; i < n; i++) {
      const sx = (Math.random() - 0.5) * boxM;
      const sy = Math.random() * boxH;
      const sz = (Math.random() - 0.5) * boxM;
      // Drop size, which sets both the fall speed and the streak length.
      const s = Math.random();
      // `rank` is a stable 0..1 per drop, compared against the intensity in the
      // vertex shader to decide whether this drop exists at all. That is how the
      // count follows the rain without ever touching a buffer: a drop that is
      // not wanted is collapsed to a degenerate segment and the rasteriser
      // discards it. Re-uploading a shorter buffer every time the rain changed
      // would be the obvious alternative and would stall the driver.
      const r = i / n;
      index.set([0, 1, 2, 2, 1, 3].map((v) => i * 4 + v), i * 6);
      for (let k = 0; k < 4; k++) {
        const at = i * 4 + k;
        seed[at * 3] = sx; seed[at * 3 + 1] = sy; seed[at * 3 + 2] = sz;
        end[at] = k >> 1;
        side[at] = (k & 1) * 2 - 1;
        rank[at] = r;
        size[at] = s;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setAttribute('aRank', new THREE.BufferAttribute(rank, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    // Never culled: the volume moves with the camera, so it is always in view
    // by construction, and a bounding sphere computed from the seed positions
    // would be about the origin and would cull the whole thing everywhere but
    // the start/finish line.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uIntensity: { value: 0 },
        /** Wind, m/s, in world XZ. Slants the rain, which is most of the look. */
        uWind: { value: new THREE.Vector2(2.2, 0.9) },
        uColour: {
          value: style.colour !== undefined
            ? new THREE.Color(style.colour) : new THREE.Color(0.72, 0.78, 0.86),
        },
        uOpacity: { value: 0.34 },
        /** How the camera is moving, m/s. */
        uGo: { value: new THREE.Vector3() },
        uView: { value: new THREE.Vector2(1280, 720) },
        uPx: { value: style.px ?? 1.6 },
        uShutter: { value: style.shutterS ?? SHUTTER_S },
        /** Distance at which a drop reaches full opacity. See `RainStyle`. */
        uNear: { value: style.nearM ?? 3.0 },
      },
      vertexShader: /* glsl */`
        attribute vec3 aSeed;
        attribute float aEnd;
        attribute float aSide;
        attribute float aRank;
        attribute float aSize;
        uniform float uTime;
        uniform vec3 uCam;
        uniform float uIntensity;
        uniform vec2 uWind;
        uniform float uNear;
        uniform vec3 uGo;
        uniform vec2 uView;
        uniform float uPx;
        uniform float uShutter;
        varying float vFade;
        varying float vSide;
        varying float vEnd;

        const float BOX = ${boxM.toFixed(1)};
        const float BOXH = ${boxH.toFixed(1)};

        void main() {
          // Drops beyond the current intensity do not exist. Collapsing both
          // ends of the segment to the same clip-space point gives the
          // rasteriser a zero-length line, which it discards without shading a
          // single fragment.
          if (aRank > uIntensity) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vFade = 0.0;
            return;
          }

          float fall = mix(${FALL_MIN_MS.toFixed(1)}, ${FALL_MAX_MS.toFixed(1)}, aSize);
          vec3 p = aSeed;
          p.x += uWind.x * uTime;
          p.z += uWind.y * uTime;
          p.y -= fall * uTime;

          // Wrap into a box centred on the camera. The camera's own position
          // goes into the modulus so the volume travels with it: a car at
          // 300km/h never outruns the rain, and no drop is ever seen to pop.
          vec3 rel = p - uCam;
          rel.x = mod(rel.x + BOX * 0.5, BOX) - BOX * 0.5;
          rel.z = mod(rel.z + BOX * 0.5, BOX) - BOX * 0.5;
          // Vertically the box sits mostly above the camera — there is no rain
          // below the road — with a little below so a high camera still sees it.
          rel.y = mod(rel.y + BOXH * 0.2, BOXH) - BOXH * 0.2;

          vec3 world = rel + uCam;

          // Trailed back along its path past the camera, wind and speed and all.
          vec3 tail = world - (vec3(uWind.x, -fall, uWind.y) - uGo) * uShutter;
          vec4 a = viewMatrix * vec4(world, 1.0), b = viewMatrix * vec4(tail, 1.0);
          // Fade the nearest drops out. A drop two metres from the lens is a
          // blurred smear in reality and a hard bright line here, and it is the
          // one thing that makes screen-space rain read as a decal stuck to the
          // camera rather than as weather in the world.
          float d = -a.z, near = min(d, -b.z);
          vFade = smoothstep(uNear * 0.21, uNear, near)
            * (1.0 - smoothstep(BOX * 0.34, BOX * 0.5, d));
          vSide = aSide;
          vEnd = aEnd;
          if (vFade <= 0.0 || near < 0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
          vec2 along = (cb.xy / cb.w - ca.xy / ca.w) * uView;
          along = length(along) > 1e-4 ? normalize(along) : vec2(0.0, 1.0);
          float wide = uPx * (1.0 + 0.9 * (1.0 - smoothstep(uNear * 0.4, uNear * 1.6, d)));
          gl_Position = aEnd > 0.5 ? cb : ca;
          gl_Position.xy += vec2(-along.y, along.x) * aSide * wide / uView * gl_Position.w;
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uColour;
        uniform float uOpacity;
        varying float vFade;
        varying float vSide;
        varying float vEnd;
        void main() {
          // A drop crosses the shutter: it is brightest half way, and has no ends.
          float along = 4.0 * vEnd * (1.0 - vEnd);
          gl_FragColor = vec4(uColour, uOpacity * vFade * (1.0 - vSide * vSide * 0.7) * along);
        }
      `,
      transparent: true,
      // Rain does not occlude anything and nothing occludes it correctly at
      // this thickness, so it neither writes depth nor blends additively.
      // Additive rain over a bright sky turns the upper half of the frame
      // white, which is the failure this project has had before with particle
      // effects whose rate was set without looking at the result.
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    const port = new THREE.Vector4();
    this.mesh.onBeforeRender = (renderer) => {
      renderer.getCurrentViewport(port);
      (this.material.uniforms.uView.value as THREE.Vector2).set(port.z, port.w);
    };
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /**
   * @param rainRate  what is falling, 0..1 — NOT how wet the road is. Rain
   *                  stops before the track dries and the sky has to stop with
   *                  it, or a drying track is drawn under a downpour.
   */
  update(dt: number, rainRate: number, cameraPos: THREE.Vector3): void {
    this.material.uniforms.uTime.value += dt;
    (this.material.uniforms.uCam.value as THREE.Vector3).copy(cameraPos);
    if (dt > 1e-4) {
      // A cut to another camera is not a movement, and neither is the first frame.
      const go = (this.material.uniforms.uGo.value as THREE.Vector3).subVectors(cameraPos, this.was).divideScalar(dt);
      if (!(go.length() < 130)) go.set(0, 0, 0);
      this.was.copy(cameraPos);
    }

    // Eased so drizzle is visible without being as dense as a downpour, and so
    // the very first drops of a shower appear before the road has darkened.
    this.intensity = Math.min(1, Math.pow(Math.max(rainRate, 0), 0.7));
    this.material.uniforms.uIntensity.value = this.intensity;
    this.material.uniforms.uOpacity.value = (0.3 + rainRate * 0.25) * this.gain;
    this.mesh.visible = this.intensity > 0.005;
  }

  /** Drops actually being drawn, for the perf probe. */
  get activeDrops(): number {
    return this.mesh.visible ? Math.round(this.maxDrops * this.intensity) : 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
