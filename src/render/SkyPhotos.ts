import * as THREE from 'three';

/**
 * The photographed skies.
 *
 * Each is two small WebP pictures made by `tools/sky/encode.py`: the sky, and
 * how many times brighter than white each part of it is. The graphics card puts
 * them back together, so a sky arrives in a tenth of a megabyte and none of the
 * work is done on the thread the race runs on.
 */

export interface SkyFacts {
  /** Where the sun is across the picture, 0..1. */
  sunU: number;
  /** Degrees above the horizon. */
  sunEl: number;
  /** False for an overcast sky, which has no sun to line up. */
  sun: boolean;
  /** Evens out how brightly each was exposed, so the scene need not be. */
  gain: number;
}

/** Printed by the encoder, apart from the gain. */
export const SKIES: Record<string, SkyFacts> = {
  clear: { sunU: 0.6007, sunEl: 53, sun: true, gain: 1 },
  broken: { sunU: 0.5999, sunEl: 38, sun: true, gain: 1.4 },
  streaks: { sunU: 0.6001, sunEl: 59, sun: true, gain: 1.05 },
  golden: { sunU: 0.6008, sunEl: 29, sun: true, gain: 0.9 },
  cumulus: { sunU: 0.6004, sunEl: 43, sun: true, gain: 1.12 },
  partly_cloudy: { sunU: 0.5951, sunEl: 48, sun: true, gain: 1 },
  overcast: { sunU: 0.6086, sunEl: 23, sun: false, gain: 1 },
};

const GAIN_STOPS = 12;

export interface Sky {
  name: string;
  /** Filtered for reflections, and sharp enough at its top level to be the sky. */
  target: THREE.WebGLRenderTarget;
  /** Azimuth of the picture's own sun, as `atan2(x, z)`, or null. */
  sunAzimuth: number | null;
  gain: number;
}

/** Three reads an equirectangular picture with u = 0.5 along +x and u growing toward +z. */
function azimuthOf(u: number): number {
  return Math.PI * 1.5 - u * Math.PI * 2;
}

function baseUrl(): string {
  return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
}

async function picture(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url);
    // A development server answers a missing file with a page of HTML.
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) return null;
    return await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    return null;
  }
}

/** Null when the pictures are not there, which is a normal state and not an error. */
export async function loadSky(
  renderer: THREE.WebGLRenderer, pmrem: THREE.PMREMGenerator, name: string,
): Promise<Sky | null> {
  const facts = SKIES[name];
  if (!facts) return null;
  const dir = `${baseUrl()}assets/sky/${name}`;
  const [base, gain] = await Promise.all([picture(`${dir}.webp`), picture(`${dir}-gain.webp`)]);
  if (!base || !gain) return null;

  const texture = (image: ImageBitmap, space: THREE.ColorSpace): THREE.Texture => {
    const t = new THREE.Texture(image);
    t.colorSpace = space;
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  };
  const a = texture(base, THREE.SRGBColorSpace);
  const b = texture(gain, THREE.NoColorSpace);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tBase: { value: a }, tGain: { value: b } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tBase; uniform sampler2D tGain; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tBase, vUv).rgb * exp2(texture2D(tGain, vUv).r * ${GAIN_STOPS.toFixed(1)}), 1.0); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  const equirect = new THREE.WebGLRenderTarget(base.width, base.height, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  equirect.texture.mapping = THREE.EquirectangularReflectionMapping;
  equirect.texture.wrapS = THREE.RepeatWrapping;

  const scene = new THREE.Scene();
  scene.add(quad);
  quad.frustumCulled = false;
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(equirect);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(was);
  const target = pmrem.fromEquirectangular(equirect.texture);

  a.dispose(); b.dispose();
  base.close(); gain.close();
  quad.geometry.dispose();
  (quad.material as THREE.Material).dispose();
  equirect.dispose();
  return { name, target, sunAzimuth: facts.sun ? azimuthOf(facts.sunU) : null, gain: facts.gain };
}
