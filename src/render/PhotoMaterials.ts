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
 * `public/assets/` is gitignored. A clean clone has no manifest, every fetch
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
 * track material exists. Sixteen JPEGs at 2K is about 40MB decoded, which
 * sounds alarming and is not: they are shared by reference across every
 * surface in the game, there are five of them rather than one per object, and
 * the loading screen already spends longer than this solving the racing line.
 */

/** One material set: whatever maps arrived, and nothing that did not. */
export interface PhotoSet {
  color: THREE.Texture;
  normal: THREE.Texture | null;
  roughness: THREE.Texture | null;
  ao: THREE.Texture | null;
  /** Scanned displacement, for parallax. */
  height: THREE.Texture | null;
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

type Manifest = Record<string, Record<string, string>>;

const LOADED = new Map<string, PhotoSet>();
/**
 * The in-flight load, so a second caller AWAITS the first rather than sailing
 * past it.
 *
 * A plain `let preloaded = true` flag would be set on entry and returned from
 * on the second call while the first was still fetching 40MB — which is
 * precisely the case that matters, because the boot path starts this load and
 * the session path needs it FINISHED before it compiles a track material. The
 * promise is the thing to cache, not the fact that somebody started it.
 */
let inFlight: Promise<void> | null = null;

/**
 * The mean linear colour of an image, via a 1x1 downsample.
 *
 * `drawImage` into a one-pixel canvas is a box filter over the whole image
 * performed by the GPU, which is both exact enough and free. The read-back is
 * sRGB-encoded because that is what a JPEG is and what a canvas holds, so it is
 * decoded to linear here — averaging in sRGB and calling the result a mean
 * linear colour is off by several percent and biased dark, which would show up
 * as every textured surface being slightly too bright.
 *
 * Returns null if the image cannot be read, in which case the caller falls back
 * to a neutral mean and the surface is merely mis-normalised rather than
 * missing.
 */
function meanLinearColour(image: TexImageSource): THREE.Vector3 | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image as CanvasImageSource, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const toLinear = (v: number): number => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return new THREE.Vector3(toLinear(r), toLinear(g), toLinear(b));
  } catch {
    return null;
  }
}

function baseUrl(): string {
  return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
}

/**
 * Loads one texture, or resolves null.
 *
 * `RepeatWrapping` on both axes because every one of these is projected from
 * world XZ over hundreds of metres and clamping would smear one edge texel
 * across the entire circuit.
 */
function loadTexture(
  loader: THREE.TextureLoader,
  url: string,
  srgb: boolean,
  anisotropy: number,
): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        // Colour maps carry sRGB-encoded photographs; normal, roughness and AO
        // carry linear DATA and decoding them as colour is the classic way to
        // get a normal map that points slightly the wrong direction everywhere.
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        // The whole point of these is to survive being viewed at a grazing
        // angle down a straight, which is precisely where isotropic filtering
        // turns a road into grey mush.
        tex.anisotropy = anisotropy;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        resolve(tex);
      },
      undefined,
      // Optional asset. See the guarantee above.
      () => resolve(null),
    );
  });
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
 */
export function preloadPhotoMaterials(anisotropy = 4): Promise<void> {
  inFlight ??= load(anisotropy);
  return inFlight;
}

async function load(anisotropy: number): Promise<void> {
  let manifest: Manifest;
  try {
    const res = await fetch(`${baseUrl()}assets/materials/manifest.json`);
    if (!res.ok) return; // no assets on this machine. Normal.
    manifest = (await res.json()) as Manifest;
  } catch {
    return;
  }

  const loader = new THREE.TextureLoader();
  const dir = `${baseUrl()}assets/materials/`;

  await Promise.all(
    Object.entries(manifest).map(async ([id, maps]) => {
      if (!maps.color) return;
      const [color, normal, roughness, ao, height] = await Promise.all([
        loadTexture(loader, dir + maps.color, true, anisotropy),
        maps.normal ? loadTexture(loader, dir + maps.normal, false, anisotropy) : null,
        maps.roughness ? loadTexture(loader, dir + maps.roughness, false, anisotropy) : null,
        maps.ao ? loadTexture(loader, dir + maps.ao, false, anisotropy) : null,
        maps.height ? loadTexture(loader, dir + maps.height, false, anisotropy) : null,
      ]);
      // Colour is the one map that is not optional. A set whose photograph
      // failed to decode contributes nothing and must not be registered, or
      // `SurfaceDetail` compiles a fetch against a texture that is not there.
      if (!color) return;

      // Guarded against a black or unreadable photograph: a zero mean would
      // divide the surface by nothing and blow it out to white, which is a far
      // worse failure than simply not normalising.
      const mean = color.image ? meanLinearColour(color.image as TexImageSource) : null;
      const invMean = new THREE.Vector3(1, 1, 1);
      if (mean && mean.x > 1e-4 && mean.y > 1e-4 && mean.z > 1e-4) {
        invMean.set(1 / mean.x, 1 / mean.y, 1 / mean.z);
      }

      LOADED.set(id, { color, normal, roughness, ao, height, invMean });
    }),
  );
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

/** Testing seam: forget everything, so a probe can run the load twice. */
export function resetPhotoMaterials(): void {
  for (const set of LOADED.values()) {
    set.color.dispose();
    set.normal?.dispose();
    set.roughness?.dispose();
    set.ao?.dispose();
    set.height?.dispose();
  }
  LOADED.clear();
  inFlight = null;
}
