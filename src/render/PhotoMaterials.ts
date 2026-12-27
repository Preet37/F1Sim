import * as THREE from 'three';

/**
 * The captured surface materials, and why the game finally reads them.
 *
 * ===========================================================================
 * THE DEFECT THIS CLOSES
 * ===========================================================================
 *
 * `scripts/fetchAssets.ts` has been pulling five ambientCG CC0 material sets
 * into `public/assets/materials/` since issue #78, and `LICENSES.md` has been
 * recording them as shipped. They were never once sampled:
 *
 *     $ grep -rn "assets/materials" src/
 *     (nothing)
 *
 * PROJECT.md §7 says as much in writing — *"the assets are on disk, the
 * surfaces that need them are in somebody else's module"* — and files it under
 * scope. It is not scope. It is the single largest gap between what this
 * renderer draws and what Monoposto and Real Racing 3 draw, and the reason is
 * worth stating plainly because it governs everything below:
 *
 *   A PROCEDURAL SURFACE HAS NO SMALL-SCALE HISTORY. `SurfaceDetail`'s grain is
 *   band-limited noise, and band-limited noise is *statistically* correct and
 *   *specifically* empty. Real asphalt has stones of particular sizes in
 *   particular places, a repair with a definite edge, a stain where something
 *   leaked. None of that is noise. It is a photograph, and the only way to get
 *   it is to sample one.
 *
 * So this module binds the photographs, and `SurfaceDetail` blends them over
 * the procedural field rather than replacing it — because the procedural field
 * is what carries the wetness, the rubber line and the aggregate response to
 * the camera, and those are simulation outputs that no photograph knows about.
 *
 * ===========================================================================
 * THE GUARANTEE
 * ===========================================================================
 *
 * The scans are optional. Delete them and there is no manifest, every fetch
 * 404s, `photoSet()` returns `null` for everything, and `SurfaceDetail` compiles
 * the exact program it compiled before this module existed — not a similar one,
 * and not the same one with a white texture bound. That is the same contract
 * `EnvProbe` keeps for the HDRIs and `BrandAssets` keeps for the badges, and it
 * is what lets the project stay publishable while it is being built against
 * third-party artwork.
 *
 * A 404 here is therefore a NORMAL STATE and must never reach the console as an
 * error, or every clean clone looks broken on first run.
 *
 * ===========================================================================
 * WHY IT PRELOADS RATHER THAN STREAMS
 * ===========================================================================
 *
 * `SurfaceDetail.apply()` runs synchronously while the circuit is being built,
 * and what it decides there is which GLSL gets COMPILED. A texture that arrives
 * afterwards cannot retroactively add a fetch to a program, and rebuilding
 * every track material on load would recompile the scene mid-session.
 *
 * So the whole set is resolved once, during the loading screen, before any
 * track material exists: three pictures to a surface, 3.5MB for all of them and
 * 0.7MB of half-size ones for a phone. `tools/materials/encode.py` makes them.
 *
 * The loading screen does not wait for ever. A set that has not arrived by the
 * time the race is built is simply not there yet, that race runs on the
 * generated surfaces, and the next one finds it.
 */

/** One material set: whatever maps arrived, and nothing that did not. */
export interface PhotoSet {
  color: THREE.Texture;
  normal: THREE.Texture | null;
  /** Scanned occlusion in red, roughness in green and height in blue. */
  pack: THREE.Texture | null;
  /**
   * 1 / the photograph's mean linear colour.
   *
   * THIS IS THE TERM THAT LETS A PHOTOGRAPH BE USED WITHOUT LOSING THE TRACK.
   *
   * A captured asphalt albedo has both structure (the stones, the joints, the
   * stain) and an absolute brightness and hue (ambientCG's Asphalt033 is a
   * particular warm grey). The structure is the entire reason to sample it. The
   * absolute colour is not wanted at all: `TrackMesh` sets a vertex colour per
   * surface, weather and circuit age move it, and a photograph that overwrites
   * it makes every track in the game the same colour as one road in Germany.
   *
   * Dividing the sample by its own mean separates the two. What is left
   * averages 1.0 and therefore multiplies the vertex colour exactly the way the
   * procedural grain already does — the surface keeps its hue and gains a
   * history. It is also why `strength` can be dialled per surface without the
   * road changing brightness as it goes.
   */
  invMean: THREE.Vector3;
}

type Packed = Record<string, { mean: [number, number, number] }>;

const LOADED = new Map<string, PhotoSet>();
/**
 * The in-flight load, so a second caller AWAITS the first rather than sailing
 * past it.
 *
 * A plain `let preloaded = true` flag would be set on entry and returned from
 * on the second call while the first was still fetching — which is
 * precisely the case that matters, because the boot path starts this load and
 * the session path needs it FINISHED before it compiles a track material. The
 * promise is the thing to cache, not the fact that somebody started it.
 */
let inFlight: Promise<void> | null = null;
/** Whether those are the half-size pictures. */
let loadedSmall = false;

function baseUrl(): string {
  return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
}

/** How much of the download has arrived, for the loading screen. */
export interface PhotoProgress { loaded: number; total: number }
const progress: PhotoProgress = { loaded: 0, total: 0 };
export function photoProgress(): Readonly<PhotoProgress> {
  return progress;
}

/** Bytes as they come, so that a slow line shows as slow and not as stuck. */
export async function download(url: string, type = 'image/'): Promise<Blob | null> {
  try {
    const res = await fetch(url);
    // A development server answers a missing file with a page of HTML.
    const sent = res.headers.get('content-type') ?? '';
    if (!res.ok || (type === 'image/' ? !sent.startsWith(type) : sent.startsWith('text/html'))) return null;
    const size = Number(res.headers.get('content-length')) || 0;
    progress.total += size;
    if (!res.body) { progress.loaded += size; return await res.blob(); }
    const reader = res.body.getReader();
    const parts: BlobPart[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value as BlobPart);
      progress.loaded += value.byteLength;
    }
    return new Blob(parts, { type: 'image/webp' });
  } catch {
    return null;
  }
}

/**
 * Loads one texture, or resolves null.
 *
 * Decoded off the main thread and already the right way up, because a picture
 * decoded as it is uploaded is a dropped frame. `RepeatWrapping` on both axes
 * because every one of these is projected from world XZ over hundreds of metres
 * and clamping would smear one edge texel across the entire circuit.
 */
export async function loadTexture(url: string, srgb: boolean, anisotropy: number): Promise<THREE.Texture | null> {
  const blob = await download(url);
  if (!blob) return null;
  let tex: THREE.Texture;
  try {
    tex = new THREE.Texture(await createImageBitmap(blob, {
      imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none',
    }));
    tex.flipY = false;
  } catch {
    // An older browser that cannot turn a bitmap over.
    const local = URL.createObjectURL(blob);
    try {
      tex = await new THREE.TextureLoader().loadAsync(local);
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(local);
    }
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Photographs are sRGB; normals and the packed maps are linear DATA, and
  // decoding them as colour is the classic way to get a normal map that points
  // slightly the wrong direction everywhere.
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  // The whole point of these is to survive being viewed at a grazing angle down
  // a straight, which is precisely where isotropic filtering turns a road into
  // grey mush.
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Resolves every material set named in the manifest.
 *
 * Safe to call more than once and safe to call with no assets present. Never
 * rejects: a failure here means the game draws what it drew before, which is a
 * correct outcome and not an error.
 *
 * @param anisotropy `renderer.capabilities.getMaxAnisotropy()`. Passed in
 *   rather than read here so this module does not need a renderer.
 * @param small half-size pictures, for a device on the low tier.
 */
export function preloadPhotoMaterials(anisotropy = 4, small = false): Promise<void> {
  if (inFlight && loadedSmall !== small) {
    // The player has changed the picture quality since these were fetched.
    inFlight = inFlight.then(() => { dropAll(); return load(anisotropy, small); });
  }
  loadedSmall = small;
  inFlight ??= load(anisotropy, small);
  return inFlight;
}

async function load(anisotropy: number, small: boolean): Promise<void> {
  const root = `${baseUrl()}assets/materials/`;
  let packed: Packed;
  try {
    const res = await fetch(`${root}packed.json`);
    if (!res.ok) return; // no assets on this machine. Normal.
    packed = (await res.json()) as Packed;
  } catch {
    return;
  }
  const dir = `${root}packed/${small ? 'small/' : ''}`;
  await Promise.all(Object.entries(packed).map(async ([id, { mean }]) => {
    const [color, normal, pack] = await Promise.all([
      loadTexture(`${dir}${id}-color.webp`, true, anisotropy),
      loadTexture(`${dir}${id}-normal.webp`, false, anisotropy),
      loadTexture(`${dir}${id}-pack.webp`, false, anisotropy),
    ]);
    // Colour is the one map that is not optional. A set whose photograph
    // failed to decode contributes nothing and must not be registered, or
    // `SurfaceDetail` compiles a fetch against a texture that is not there.
    if (!color) return;
    // Guarded against a black photograph, which would divide the surface by
    // nothing and blow it out to white.
    const over = (v: number): number => (v > 1e-4 ? 1 / v : 1);
    LOADED.set(id, { color, normal, pack, invMean: new THREE.Vector3(over(mean[0]), over(mean[1]), over(mean[2])) });
  }));
}

/**
 * The set with this id, or null if it is not on this machine.
 *
 * Synchronous, because `SurfaceDetail.apply` is, and because by the time any
 * track material is built `preloadPhotoMaterials` has already settled.
 */
export function photoSet(id: string): PhotoSet | null {
  return LOADED.get(id) ?? null;
}

/** How many sets resolved. For the probe, and for the settings screen. */
export function photoSetCount(): number {
  return LOADED.size;
}

function dropAll(): void {
  for (const set of LOADED.values()) {
    set.color.dispose();
    set.normal?.dispose();
    set.pack?.dispose();
  }
  LOADED.clear();
  progress.loaded = progress.total = 0;
}

/** Testing seam: forget everything, so a probe can run the load twice. */
export function resetPhotoMaterials(): void {
  dropAll();
  inFlight = null;
}
