import * as THREE from 'three';
import { RIPPLE, RIPPLE_TEX } from './Ripples';
import { photoSet } from './PhotoMaterials';
import type { TrackSpline } from '../track/TrackSpline';

/**
 * Surface detail for the circuit's geometry.
 *
 * Before this existed, every surface in the game was one flat vertex colour
 * over hundreds of square metres — asphalt was a grey field, grass was a green
 * field, and the only thing breaking either up was the lighting. That single
 * property is the strongest "untextured 3D scene" signal there is, and no
 * amount of post-processing hides it: a perfectly graded, bloomed, tone-mapped
 * image of a flat grey plane is still a flat grey plane.
 *
 * The fix is texture, but not a texture *atlas*. UV-mapping a 7km circuit built
 * from a swept spline means either stretching a texture over segments of wildly
 * different length or building a UV solve nobody needs. Instead the detail is
 * projected from world XZ in the shader:
 *
 *  - Nothing to unwrap. Any geometry passing under the projection picks up
 *    detail, including geometry generated at load time from the track spline.
 *  - Adjacent surfaces line up automatically, because they share one projection.
 *    Grass meeting runoff meeting asphalt has no seam.
 *  - It tiles at two scales at once. One scale alone reveals its own period as
 *    an obvious repeating grid the moment you look down a straight; two
 *    incommensurate scales multiplied together have a period long enough that
 *    the eye never finds it.
 *
 * The projection is planar, so it stretches on a vertical face. Walls therefore
 * run at a low strength and no normal perturbation, where the stretch does not
 * read.
 *
 * Everything is generated at runtime. Two 256px textures cost a few
 * milliseconds to build — the separable low pass the normal map is band-limited
 * with is the bulk of it, at 256*256*23*2 multiply-adds, and it runs once per
 * session — and nothing to download.
 */

/*
 * ON THE STRENGTHS BELOW, WHICH WERE ALL RAISED.
 *
 * The first pass at these was cautious — 0.45 to 0.7 — on the theory that the
 * procedural field underneath was carrying most of the surface and the
 * photograph was there to add specificity on top. The measurement said the
 * photographs were reaching the shader (`probe:materials`: 47x the noise
 * floor) and the picture said they were barely visible, and both were true:
 * a photograph mixed in at 0.55 IS a real change to the pixels and is NOT a
 * change to what the surface reads as.
 *
 * The reason is that these are multiplied around a mean of 1.0, so the term
 * that survives is the photograph's CONTRAST, and half of a photograph's
 * contrast looks like a slightly dirty flat colour rather than like ground.
 * The procedural octaves are still underneath at full strength and still carry
 * everything that changes during a race; what changed is that the capture now
 * dominates the static appearance, which is the whole reason to sample one.
 */

/** How a captured material set is laid over one surface. */
export interface PhotoSpec {
  /** Set id in `public/assets/materials/packed.json` — `asphalt`, `grass`. */
  set: string;
  /**
   * Tiling frequency, cycles per metre.
   *
   * Deliberately NOT the same number as `scaleA`. These are 2K photographs of a
   * real patch of ground at a real size, and ambientCG shoots them at roughly
   * 2m square, so about 0.5 is life size. Tiling faster than life buys detail
   * and buys a visible repeat; the repeat is hidden here by the fact that the
   * procedural octaves are still multiplying on top at two incommensurate
   * scales, which is the whole reason they were built that way.
   */
  scale: number;
  /** How much of the photograph's structure reaches the albedo, 0..1. */
  strength: number;
  /** How much of it reaches the roughness. Usually lower. */
  roughness?: number;
  /**
   * Bump strength from the captured normal map.
   *
   * Zero on any near-vertical face, for the same reason `normalStrength` is:
   * the projection is planar in XZ and smears on a wall.
   */
  normalStrength?: number;
}

/**
 * The finest band a 2K captured map carries, in cycles per tile.
 *
 * Not 1024. A photograph's top octave is lens blur and sensor noise, not
 * surface relief, and treating it as relief is how a captured normal map
 * sparkles worse than the procedural one it replaced. 96 is roughly where
 * ambientCG's 2K normals stop carrying real structure, and it is what
 * `detailResolve` fades the bump out on.
 */
const PHOTO_CYCLES_PER_TILE = 96;

/** Per-surface detail tuning. */
export interface SurfaceProfile {
  /** Tiling frequency of the two octaves, in cycles per metre. */
  scaleA: number;
  scaleB: number;
  /** How much each octave darkens the base colour, 0..1. */
  strengthA: number;
  strengthB: number;
  /** Bump strength. Zero on vertical faces, where a planar projection smears. */
  normalStrength: number;
  /** How much the grain varies the roughness — wet-looking patches and sheen. */
  roughnessVariation: number;
  roughness: number;
  metalness: number;

  /**
   * A captured material to lay over the procedural field. Optional in every
   * sense: optional to author, and absent at runtime on any machine that has
   * not fetched `public/assets/materials/`.
   *
   * ---------------------------------------------------------------------
   * WHY IT BLENDS OVER THE GRAIN RATHER THAN REPLACING IT
   * ---------------------------------------------------------------------
   *
   * The obvious implementation is to bind a colour/normal/roughness set to the
   * material and delete everything above. It is wrong, and it is wrong for a
   * reason specific to this game rather than for a general one.
   *
   * The procedural field is not decoration. `rub` is the rubber band the
   * simulation computes grip from; `wetAmount` is the pooling map the drainage
   * model fills; `agg` responds to the camera's footprint so the stones appear
   * as you get close and stop being drawn when they cannot be resolved. Those
   * are simulation outputs and a photograph knows about none of them.
   *
   * What a photograph has that noise cannot is SPECIFICITY — this stone here,
   * that repair with that edge, that stain. So the photograph supplies the
   * static history of the surface and the procedural field keeps supplying
   * everything that changes during a race, and the two multiply.
   */
  photo?: PhotoSpec;
  /** How deep the surface is, metres, for parallax occlusion. 0 is flat. */
  relief?: number;
  /** Stands up. The maps run along it and up it instead of straight down through it. */
  upright?: boolean;

  // --- Road-surface terms --------------------------------------------------
  //
  // All four default to zero and cost nothing when they do: the shader code for
  // a term is only injected when its strength is non-zero, so grass and walls
  // compile the same two-fetch program they always did.

  /**
   * Visible aggregate: the individual stones in the mix.
   *
   * Sampled at metre-scale and contrast-stretched so the grain resolves into
   * discrete speckle rather than a smooth wash. This is what stops asphalt
   * reading as felt in a close camera.
   */
  aggregate?: number;
  /** Frequency of the aggregate speckle, cycles per metre. */
  aggregateScale?: number;
  /**
   * Paving seams and cracks.
   *
   * Taken from the zero crossing of a mid-scale noise field rather than a grid.
   * A grid in world XZ would put parallel straight joints across a circuit that
   * curves through every heading, which reads as a floor tile. The zero set of
   * a noise field meanders the way a real cold joint or a crack does.
   */
  seams?: number;
  seamScale?: number;
  /**
   * Patch repairs: broad regions of newer, darker, smoother asphalt with a hard
   * edge. Thresholding low-frequency noise gives exactly that — blobs with a
   * definite boundary rather than a gradient.
   */
  patches?: number;
  patchScale?: number;
  /**
   * How strongly this surface responds to water, 0..1. Defaults to 1.
   *
   * Not every material goes glossy when it rains. Asphalt does — a wet road is
   * darker and near-mirror, which is the single most recognisable thing about
   * a wet circuit. Grass does not: it gets darker and stays matte, because the
   * water goes into it rather than onto it. Getting that wrong turns the
   * verges into sheets of glass and the whole scene into a swimming pool, which
   * is the failure mode a single global wetness term always has.
   *
   * A uniform rather than a compiled-in constant so that it does not have to
   * appear in `customProgramCacheKey` and multiply the program count by the
   * number of distinct values.
   */
  wetResponse?: number;
  /**
   * How strongly this surface takes rubber from the racing line.
   *
   * See `setRubberLine`. Asphalt takes it fully, paint and kerbs partially
   * (rubber goes over the lines and over the kerbs at an apex), grass none.
   */
  rubber?: number;
  /** This is the circuit itself: it knows how far along and across it is (`aLane`), and shows what has been driven on it. */
  driven?: true;
  /** Paint that cars run over: it knows how far along the lap it is and how far out from the road (`aWay`), and is smeared that way. */
  scuffed?: true;
  /**
   * A gravel trap. It knows how far along the lap and across the trap it is, and
   * what colour the ground beside it is (`aTrap`, `aBeside`), and is raked, driven
   * through and scattered at the edge accordingly.
   */
  raked?: true;
}

/** x: relief on or off. y: write how wet the road is into the frame's alpha. */
const ADVANCED = { value: new THREE.Vector2(0, 0) };

/** Parallax relief and the wet mask, for machines that can carry them. */
export function setAdvancedSurfaces(level: number, sun: THREE.Vector3): void {
  ADVANCED.value.set(level, level);
  SUN_DIR.value.copy(sun);
}
const SUN_DIR = { value: new THREE.Vector3(0, 1, 0) };

/**
 * How far the ground goes by, in metres along world x and z, while one frame is seen.
 *
 * At 300 km/h the road moves a metre and a half between one frame and the next. Every
 * stone in it is somewhere else each time, so a road that is perfectly sharp in every
 * frame is television static in motion. An eye, and a camera, sees streaks. So the
 * footprint a pixel reads the ground with is made that much longer in the direction of
 * travel, and the texture unit does the averaging: no noise, and nothing at a standstill.
 */
const RUSH = { value: new THREE.Vector2(0, 0) };
/** Beyond this a frame shows one long streak anyway. */
const RUSH_MOST_M = 1.4;

export function setGroundRush(x: number, z: number): void {
  const far = Math.hypot(x, z), k = far > RUSH_MOST_M ? RUSH_MOST_M / far : 1;
  RUSH.value.set(x * k, z * k);
}

export const SURFACES: Record<string, SurfaceProfile> = {
  /**
   * Asphalt. Fine aggregate grain plus a much broader patchiness for the
   * resurfacing seams and age variation every real circuit has.
   */
  asphalt: {
    relief: 0.009,
    scaleA: 1.4, scaleB: 0.055,
    strengthA: 0.3, strengthB: 0.22,
    normalStrength: 0.42,
    // Down from 0.55, and the aggregate terms below are down much further.
    //
    // Measured, not guessed: with every post-processing pass disabled, the
    // asphalt within five metres of a bumper camera carried 2.6 display levels
    // of high-frequency variance against the sky's 0.0. That is the "still
    // grainy" report, and none of it was the dither in the grade pass — which
    // measures 0.01 of a level and is doing exactly what it was retuned to do.
    // It was here.
    //
    // The mechanism is specular aliasing. A normal map fed by a noise field
    // whose finest octave has a four-pixel period, sampled at five and a half
    // tiles per metre, puts a 3mm bump on the road; three metres from the
    // camera that is a fifth of a pixel. Mip-mapping averages the NORMALS but
    // cannot widen the specular lobe to match, so every one of those sub-pixel
    // facets either catches a floodlight or does not, and the road boils.
    // Under a floodlit night sky, where the sheen is most of what the surface
    // is, it boils hard.
    //
    // THE DIAGNOSIS ABOVE WAS RIGHT AND THE REMEDY WAS NOT. Trimming this
    // number and the aggregate frequency moved the tint and left the derivative
    // where it was, because slope goes as amp/period and the period never
    // changed. It came back as issue #48 and the near field measured 11.3x the
    // mid-distance; see THE BUMP BAND LIMIT below for the mechanism and the
    // fix, which is in the map rather than in this number. 0.42 is unchanged.
    roughnessVariation: 0.16,
    // 0.58 rather than 0.62. Asphalt is rough, but it is not chalk: a wide,
    // low-frequency sheen sweeps across it wherever a light source is roughly
    // mirrored, and under floodlights that sheen is most of what the surface
    // IS. At 0.62 the specular lobe was wide enough to be indistinguishable
    // from the diffuse term and the road went dead flat at night. Below about
    // 0.55 it goes the other way and the lobe tightens into a single glaring
    // hotspot that fills the onboard camera.
    roughness: 0.58, metalness: 0.05,
    /**
     * ambientCG Asphalt033, CC0. The one surface in the game a player looks at
     * from two metres for an hour at a time, so it gets the most of the
     * photograph and it is worth being precise about the numbers.
     *
     * `scale: 0.42` — ambientCG shoots its 2K ground sets at roughly two metres
     * square, so 0.5 is life size and 0.42 is very slightly LARGER than life.
     * That is deliberate: enlarging pushes the repeat period out and pushes the
     * finest captured detail up above the sampling limit at the distances this
     * surface is actually viewed from, and the aggregate term above is already
     * supplying the sub-centimetre stones procedurally, correctly faded.
     *
     * `strength: 0.55` rather than 1.0 because the procedural field underneath
     * is still doing four jobs no photograph can do — rubber, water, patches,
     * camera-aware aggregate — and drowning it out to get a crisper still
     * frame would cost the wet race and the dry line.
     *
     * `normalStrength: 0.30`, well under the procedural 0.42. A captured normal
     * at 0.42 tiles per metre puts its finest real structure at about a
     * centimetre, which is coarse enough to survive minification — but it
     * stacks with the aggregate bump rather than replacing it, and two bump
     * fields at full strength is a road that looks like gravel.
     */
    photo: { set: 'asphalt', scale: 0.42, strength: 0.82, roughness: 0.55, normalStrength: 0.42 },
    // Just over half the frequency, and most of the strength kept.
    //
    // Doubling the stone size takes the finest octave from a fifth of a pixel
    // to nearly half of one at the range that was boiling, which is the side of
    // the sampling limit it has to be on. The strength stays high because this
    // term does two different jobs and only one of them was the problem: it
    // TINTS, which a mip chain filters correctly and which is what stops the
    // road reading as a grey plane, and it BUMPS, which a mip chain cannot
    // filter correctly and which is where the sparkle came from. So the tint
    // keeps its strength and the bump below is cut to a third of it and faded
    // on its own footprint.
    aggregate: 0.45, aggregateScale: 3.0,
    // Seams and patches, both turned right down from 0.55 and 0.85.
    //
    // At those strengths the zero-set of the seam field read as a network of
    // dark branching veins over the whole circuit — the road looked like
    // cracked dry mud, and the patch field piled broad dark blotches on top.
    // The user reported this repeatedly as the track being "grainy" and as
    // "black shit on the track".
    //
    // Three separate sessions hunted it and missed, because every one of them
    // measured TEMPORAL variance — render, jitter the camera by a fraction of a
    // pixel, difference the frames. That finds shimmer and aliasing, and it
    // correctly found the catch fence. But a crack is a STATIC feature: it sits
    // still, it differences to nothing, and it is invisible to that method
    // however ugly it looks. The lesson is that "grainy" needed someone to LOOK
    // at a still frame, not to measure one.
    //
    // Real asphalt does have joints and repairs, so these are not zero — just
    // faint enough to read as surface history rather than as damage.
    seams: 0.10, seamScale: 0.045,
    patches: 0.18, patchScale: 0.02,
    rubber: 1,
  },
  /**
   * Painted lines and grid markings.
   *
   * Deliberately not glossy. Track paint is matte in reality, and a low
   * roughness here puts a mirror-bright specular band right across the circuit
   * wherever the sun's reflection lands — which the bloom pass then amplifies
   * into a blown-out white stripe across the racing line.
   */
  paint: {
    relief: 0.004,
    scaleA: 1.4, scaleB: 0.055,
    strengthA: 0.12, strengthB: 0.1,
    // 0.15 IS A DECISION NOW, NOT A LEFTOVER — issue #86, closed.
    //
    // #48's band limit (see THE BUMP BAND LIMIT below) took the relief a white
    // line carries from about 1.8 degrees of RMS facet slope to 0.66, which is
    // under the visibility floor `probe:kerbs` applies to every granular
    // surface. The kerb's own 55mm is `Y_KERB` geometry in `TrackMesh.ts` and
    // was never at risk; the paint was left exempt on a stated property —
    // thermoplastic road film is genuinely smooth — and the question of whether
    // a white line should LOOK like a film or like painted aggregate was left
    // open as a look decision.
    //
    // It was made against the user's own reference frame rather than argued.
    // `reference/target/90.png`, Bahrain at night, measured as relative
    // high-frequency luma modulation on colour-classified regions eroded clear
    // of their own edges: near asphalt 5.62%, kerb white paint 2.83%, kerb red
    // paint 1.80%. The reference's painted blocks carry 0.32-0.50 of the
    // asphalt's fine relief. Ours is 0.66/1.86 = 0.357 — inside that range.
    // **Smooth paint is what the specification shows, so 0.15 stays**, and
    // `probe:kerbs` now asserts a CEILING on this number rather than exempting
    // it: wind it up toward the asphalt's 0.42 and the probe goes red.
    normalStrength: 0.15,
    roughnessVariation: 0.1,
    roughness: 0.72, metalness: 0.0,
    aggregate: 0.16, aggregateScale: 5.5,
    // Paint wears through where the cars run over it — a white line that
    // survives the racing line untouched is a line nobody has driven on.
    rubber: 0.75,
  },
  /** Kerbs: painted concrete, worn and scuffed by cars running over them. */
  kerb: {
    scaleA: 2.2, scaleB: 0.12,
    strengthA: 0.18, strengthB: 0.16,
    normalStrength: 0.3,
    roughness: 0.55, metalness: 0.02,
    roughnessVariation: 0.18,
    aggregate: 0.2, aggregateScale: 6.5,
    rubber: 0.5,
    scuffed: true,
  },
  /** Gravel and tarmac run-off: coarse, matte, strongly broken up. */
  runoff: {
    relief: 0.035,
    scaleA: 0.75, scaleB: 0.09,
    strengthA: 0.42, strengthB: 0.3,
    // 0.85, not 1.1, for the same sampling reason as the asphalt above: run-off
    // fills the outside of every corner, so it is on screen at grazing angles
    // constantly, and a bump map past about 0.9 sparkles there for exactly the
    // same reason it did on the road.
    normalStrength: 0.85,
    roughnessVariation: 0.15,
    roughness: 0.92, metalness: 0,
    // ambientCG Gravel023, CC0. Run-off is the one surface whose entire visual
    // identity IS its aggregate — a gravel trap is nothing but stones — and it
    // is also the surface a procedural field serves worst, because noise makes
    // a rough tint and stones make discrete objects with shadows between them.
    // So it takes the highest strength of any surface here.
    photo: { set: 'gravel', scale: 0.6, strength: 0.92, roughness: 0.6, normalStrength: 0.7 },
    wetResponse: 0.85,
  },
  /** Grass: large-scale mottling, mowing variation, no sheen at all. */
  grass: {
    relief: 0.045,
    scaleA: 0.55, scaleB: 0.035,
    strengthA: 0.4, strengthB: 0.34,
    normalStrength: 0.8,
    roughnessVariation: 0.08,
    roughness: 0.97, metalness: 0,
    // ambientCG Grass004, CC0. Tiled faster than life (0.55 against a life-size
    // 0.5) because grass has no features large enough for a repeat to be
    // legible in, and because the verge is almost always seen at a grazing
    // angle where a finer tile survives better.
    photo: { set: 'grass', scale: 0.62, strength: 0.9, roughness: 0.3, normalStrength: 0.5 },
    // Water soaks in rather than sitting on top. Grass gets darker; it does
    // not become a mirror, and a scene where it does looks flooded.
    wetResponse: 0.3,
  },
  /** Concrete walls and barriers. */
  wall: {
    scaleA: 0.5, scaleB: 0.06,
    strengthA: 0.16, strengthB: 0.12,
    normalStrength: 0,
    roughnessVariation: 0.1,
    roughness: 0.8, metalness: 0.04,
    upright: true,
    photo: { set: 'concrete', scale: 0.35, strength: 0.72, roughness: 0.45 },
    // Only the splash line at the bottom is ever really wet, and this shader
    // has no way to know where that is.
    wetResponse: 0.4,
  },
};

/** The same asphalt where it is raced on. The pit lane and the roads round it have not been. */
SURFACES.track = { ...SURFACES.asphalt, driven: true };

/** Loose round stones, 5 to 16 mm, raked along the trap. The scan is laid at life size and the rest is drawn in the shader. */
SURFACES.gravel = {
  ...SURFACES.runoff,
  relief: 0.026,
  strengthA: 0.24, strengthB: 0.2,
  photo: { set: 'gravel', scale: 0.93, strength: 0.96, roughness: 0.4, normalStrength: 0.8 },
  raked: true,
};

/* ---------------------------------------------------------------------------
 * THE BUMP BAND LIMIT — issue #48.
 *
 * The report is a Bahrain night frame whose far and mid-distance asphalt reads
 * smooth and correct and whose near field — the bottom third — is dense
 * high-frequency speckle, with a visible transition band across it. Measured
 * with `probe:grain` (mean absolute Laplacian of luma, road pixels only, banded
 * over the road's own extent in the frame), the near-field asphalt carried
 * **11.3x** the high-frequency energy of the mid-distance at Bahrain by night
 * and 6.0x by day, on the `low` tier the reporter's phone was pinned to. The
 * profile far -> near was 2.1 1.5 1.6 2.2 12.2 17.9: flat, then a cliff.
 *
 * IT IS THE NORMAL MAP AND NOTHING ELSE. Bisected by measurement, not argued:
 * setting `asphalt.normalStrength` to zero takes 11.32 -> 0.88 and 6.04 -> 0.73
 * and flattens the whole profile. Zeroing the aggregate bump instead moves the
 * number by 0.02, so it is not the fine stones — it is the base band. The other
 * three suspects in the issue are all clear: anisotropy is already 16 on both
 * maps and on the fence, kerb and marker textures; there is no negative mip
 * bias anywhere in `src/`; and the procedural threshold terms are already
 * widened by their own `fwidth`.
 *
 * WHY IT COULD ONLY EVER HAVE ALIASED. The height field's finest octave has a
 * four-texel period in a 256-texel tile, and the asphalt tiles that map at
 * `scaleA` = 1.4 cycles per metre — so that octave is an **11mm** bump. A
 * central difference is a high-pass filter: an octave contributes to the SLOPE
 * in proportion to amp/period, so that band carried 59% of the map's gradient
 * energy while carrying 35% of its contrast. From a camera 0.77m above the road
 * the along-view footprint of one pixel is z^2/h times the pixel angle, which
 * at the cockpit's 40 degrees over 1396 rows is 6.5e-4 * z^2 metres: 2.8mm at
 * 2m, 5.9mm at 3m, 23mm at 6m. An 11mm feature is therefore under two pixels
 * from three metres out and never more than four pixels anywhere the road is on
 * screen. Mip-mapping averages the NORMALS, which is the wrong average — the
 * right one would widen the specular lobe to cover the range of normals in the
 * footprint — so each sub-pixel facet either mirrors a floodlight or misses it,
 * every frame, at random. `detailResolve` was the guard against exactly this
 * and it did its job in the only direction it was pointed: it fades a band out
 * with DISTANCE, so beyond ~4m the bump is gone (which is why the mid-distance
 * measures 1.5 and reads as a flat plane), and inside ~2m it is at full
 * strength (which is why the near field measures 17.9). The transition band the
 * user can see IS that smoothstep.
 *
 * So the amplitude was never the free variable. An 11mm bump cannot be drawn on
 * this road at any strength; the relief has to move to a wavelength the road can
 * carry. The normal map is therefore differentiated from a LOW-PASSED copy of
 * the height field. The R channel — the tint, the roughness break-up, the
 * aggregate contrast stretch — is untouched, because a mip chain filters colour
 * correctly and colour was never the problem.
 *
 * WHAT WAS TRIED AND REJECTED, because it is the obvious idea and it is wrong:
 * restoring the map's original RMS SLOPE after the low pass, so the surface
 * keeps the same distribution of facet angles at a longer wavelength. It was
 * implemented and measured. The near/mid ratio at Bahrain by night came down
 * only to 3.74 — still a cliff, still failing — and the road photographs as
 * coarse gravel or hammered metal rather than as asphalt, because a 13-degree
 * mean slope at 45mm is a genuinely rough surface where the same slope at 11mm
 * is a fine one. Real asphalt is self-affine: its slope falls with wavelength,
 * and inventing slope back is inventing a road. The gain therefore stays at the
 * 2.4 it always was — the surviving bands keep their own amplitudes, mean slope
 * falls from 13.3 to 4.1 degrees and the worst facet from 40.7 to 12.1 — and the
 * measured result is 1.43 with the road still reading as a surface rather than
 * as a plane.
 *
 * THE SECOND HALF is `detailResolve`'s ramp, which was `smoothstep(0.25, 0.85)`
 * on cycles per pixel. Nyquist is 0.5, so that ramp drew a band at full strength
 * down to four pixels per cycle and at HALF strength at 1.8 pixels per cycle —
 * below the sampling limit — which is why the coarser map still measured 7.5 in
 * the middle distance until the ramp was corrected. It is `smoothstep(0.08,
 * 0.25)` now: full strength only while a band spans twelve pixels or more, gone
 * by four. Combined with the coarser map that leaves every surface's relief
 * reaching almost exactly as far as it did before — grass fades out at 6.6m
 * against 6.1m — so this is a change of CONTENT, not of extent.
 */

/**
 * Gaussian sigma, in texels, applied to the height field before the normal map
 * is differentiated from it.
 *
 * A Gaussian attenuates a sinusoid of period P by exp(-2*pi^2*sigma^2/P^2). At
 * 3.4 texels that is 0.000 at P=4, 0.026 at P=8, 0.404 at P=16 and 0.799 at
 * P=32 — so the 11mm and 22mm bands are gone and the 45mm and 89mm bands are
 * substantially kept.
 *
 * 3.4 is the SMALLEST sigma that makes the band the map claims to carry the band
 * it actually carries, and that is what fixes it rather than taste. Slope
 * contribution goes as amp/period, so P=8 starts out 5.4x heavier than P=16: at
 * sigma 2.6 the survivors are P=8 0.0069 against P=16 0.0054 and the map is
 * still an eight-texel map wearing a sixteen-texel label, which `detailResolve`
 * would then draw at Nyquist. At 3.4 it is 0.0012 against 0.0035 — P=16 leads
 * 2.9 to 1 — so 16 cycles per tile is an honest description of the map.
 */
const BUMP_SIGMA_TEXELS = 3.4;

/**
 * Cycles per tile of the finest band the normal map still carries after the low
 * pass above. Was effectively 64 — the four-texel octave.
 *
 * The shader needs this number rather than 64, because `detailResolve` fades a
 * band out on ITS OWN frequency, and a band limit is only worth anything if the
 * fade is told about it.
 */
const NORMAL_CYCLES_PER_TILE = 16;

/**
 * Gain on the low-passed field's central difference.
 *
 * 2.4, not 4, and NOT scaled up to make up for the low pass — see the block
 * above for the measurement that rejected that. A central difference over a
 * normalised field times four produces slopes past 60 degrees on the steepest
 * cells, and a 60-degree facet either mirrors a floodlight into the camera or
 * misses it entirely; there is no middle, and real asphalt has no such facets.
 */
const NORMAL_GAIN = 2.4;

/**
 * Separable Gaussian blur with wrapping edges.
 *
 * Wrapping is not optional: the whole point of the noise generator is that the
 * lattice wraps modulo each octave's period, and a blur that clamped at the
 * edges would put a seam back into a map built specifically not to have one.
 * Runs once, at texture build time, on a 256px field.
 */
function lowPassWrapped(field: Float32Array, size: number, sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;

  const tmp = new Float32Array(size * size);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        acc += kernel[k + radius] * field[y * size + ((x + k + size) % size)];
      }
      tmp[y * size + x] = acc;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        acc += kernel[k + radius] * tmp[((y + k + size) % size) * size + x];
      }
      out[y * size + x] = acc;
    }
  }
  return out;
}

/**
 * Seamless multi-octave value noise, plus the normal map derived from it.
 *
 * Tiling is the whole trick: the lattice wraps modulo the octave's period, so
 * the left edge is genuinely the same as the right edge and the texture repeats
 * without a visible seam. Getting this wrong shows up as a grid of hard lines
 * across the track that is impossible to miss once seen.
 *
 * Three bands are packed into the one texture, because the road wants noise at
 * three different smoothnesses and three lookups would cost three times as much
 * as three channels of one:
 *
 *  R — every octave. Fine grain. The normal map is derived from a LOW-PASSED
 *      copy of this field rather than from the field itself; see the block
 *      above on issue #48.
 *  G — the two coarsest octaves only. Smooth, large blobs. Thresholding this is
 *      what gives patch repairs a clean boundary; thresholding R gives a mess of
 *      camouflage, because R still has quarter-metre detail in it at any scale.
 *  B — the middle octaves. Its half-value contour is a meandering curve of about
 *      the right wander for a paving joint or a crack.
 */
export function makeGrain(size = 256): { grain: THREE.DataTexture; normal: THREE.DataTexture } {
  const height = new Float32Array(size * size);
  const blob = new Float32Array(size * size);
  const mid = new Float32Array(size * size);

  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  // Octaves at powers of two so every one divides the texture exactly and
  // therefore wraps.
  //
  // The finest octave carries 0.34 rather than 0.5 of the total, with the
  // difference handed to the eight-pixel band. That octave is the one the
  // normal map used to be differentiated from and it has a four-pixel period,
  // so it is the finest thing the texture can express — and on a road tiled
  // several times per metre it lands below one screen pixel at any useful
  // range. Energy there cannot be resolved; it can only alias.
  //
  // ISSUE #48: reducing its amplitude was not enough and could not have been.
  // The weights below are amplitudes of the HEIGHT field, and a central
  // difference is a high-pass filter — an octave's contribution to the SLOPE
  // goes as amp/period, so the four-texel band was carrying 0.34/4 = 59% of the
  // whole map's gradient energy while carrying 35% of its contrast. Trimming
  // the amplitude moved the tint and left the derivative almost exactly where
  // it was. The colour band and the bump band therefore have to be separated,
  // which is what `bumpHeight` below does: the octaves stay as they are for the
  // R channel, and the normal map is differentiated from a low-passed copy.
  const octaves = [
    { period: 4, amp: 0.34, blob: 0, mid: 0 },
    { period: 8, amp: 0.38, blob: 0, mid: 0.18 },
    { period: 16, amp: 0.14, blob: 0, mid: 0.5 },
    { period: 32, amp: 0.07, blob: 0.34, mid: 1 },
    { period: 64, amp: 0.03, blob: 1, mid: 0 },
  ];

  for (const oct of octaves) {
    const { period, amp } = oct;
    const cells = size / period;
    for (let y = 0; y < size; y++) {
      const fy = y / period;
      const y0 = Math.floor(fy) % cells;
      const y1 = (y0 + 1) % cells;
      const ty = fy - Math.floor(fy);
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x / period;
        const x0 = Math.floor(fx) % cells;
        const x1 = (x0 + 1) % cells;
        const tx = fx - Math.floor(fx);
        const sx = tx * tx * (3 - 2 * tx);

        const a = hash(x0, y0), b = hash(x1, y0);
        const c = hash(x0, y1), d = hash(x1, y1);
        const v = (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
        const i = y * size + x;
        height[i] += v * amp;
        if (oct.blob > 0) blob[i] += v * oct.blob;
        if (oct.mid > 0) mid[i] += v * oct.mid;
      }
    }
  }

  // Normalise to 0..1 so the profiles' strengths mean the same thing whatever
  // the octave weights happen to sum to.
  const normalise = (field: Float32Array) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < field.length; i++) {
      if (field[i] < lo) lo = field[i];
      if (field[i] > hi) hi = field[i];
    }
    const span = Math.max(hi - lo, 1e-6);
    for (let i = 0; i < field.length; i++) field[i] = (field[i] - lo) / span;
  };
  normalise(height);
  normalise(blob);
  normalise(mid);

  // The field the NORMAL map is differentiated from: the same height field,
  // low-passed so that nothing survives which the road cannot resolve. See
  // `BUMP_SIGMA_TEXELS` and `NORMAL_CYCLES_PER_TILE`. Separable and wrapping,
  // so the normal map still tiles exactly.
  const bumpHeight = lowPassWrapped(height, size, BUMP_SIGMA_TEXELS);

  const grainData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const v = height[i];
      const o = i * 4;
      grainData[o] = Math.round(v * 255);
      grainData[o + 1] = Math.round(blob[i] * 255);
      grainData[o + 2] = Math.round(mid[i] * 255);
      grainData[o + 3] = 255;

      // Central differences with wrapping indices, so the normal map tiles too.
      // Taken over `bumpHeight`, NOT over `height`: see issue #48 above. The R
      // channel written just above is still the full field, so the tint, the
      // roughness break-up and the aggregate stretch are all untouched — only
      // the derivative changed, because only the derivative was aliasing.
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const ym = (y - 1 + size) % size, yp = (y + 1) % size;
      const dx = bumpHeight[y * size + xp] - bumpHeight[y * size + xm];
      const dy = bumpHeight[yp * size + x] - bumpHeight[ym * size + x];
      // Tangent-space normal of the height field, packed to 0..255. See
      // `NORMAL_GAIN` for why the gain is what it is and why the low pass is
      // deliberately NOT compensated for.
      let nx = -dx * NORMAL_GAIN, ny = -dy * NORMAL_GAIN, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      normalData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[o + 3] = 255;
    }
  }

  const mk = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    // 16, not 4. These are the only two textures in the game that are viewed at
    // a genuinely grazing angle — a road under a bumper camera is compressed
    // twenty to one along the view direction — and four samples across a
    // twenty-to-one footprint leaves most of the footprint unsampled, which is
    // the streaky half of the sparkle. They are 256px each, so the extra taps
    // cost almost nothing; three.js clamps the figure to what the GPU offers.
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return { grain: mk(grainData, false), normal: mk(normalData, false) };
}

/* ---------------------------------------------------------------------------
 * The rubbered-in racing line.
 *
 * A dark band worn down the ideal line is one of the strongest realism cues a
 * circuit has. Every reference photograph of a race track has one, and its
 * absence is a large part of why a procedurally generated road reads as CGI:
 * real asphalt is not uniform, it is a record of where cars have been.
 *
 * It cannot come from the XZ noise projection, because it is not a property of
 * a position on the ground — it is a property of the distance from a curve that
 * only the track spline knows. So it gets its own map: the racing line is
 * rasterised, once per session, into a single-channel top-down texture covering
 * the circuit's bounding box, and every surface samples it by world XZ through
 * the same planar projection as the grain. That means:
 *
 *  - No geometry has to change and nothing needs UVs. The asphalt, the painted
 *    lines and the kerbs all pick the band up from where they are in the world,
 *    and it crosses between them without a seam, exactly as rubber does.
 *  - The band follows `lineOffset`, so it sits where the racing line actually
 *    is — tight to the apex kerbs, wide on the exits — rather than down the
 *    middle of the road.
 *
 * The texture and its transform are module singletons that are *mutated* in
 * place rather than replaced. Uniform values are captured by reference when a
 * shader compiles, so a track loaded after the first compile still lands: the
 * pixels change under a texture object the programs already hold.
 */

/**
 * Coarsest the rubber map is allowed to be, metres per pixel.
 *
 * The map was a fixed 2048 square stretched over whatever the circuit's
 * bounding box happened to be, so its resolution was a function of circuit
 * SIZE — 0.53 m/px at Monaco, 0.64 at Bahrain, and 1.39 at Jeddah. The rubbered
 * band is 1.4 to 2.85m of half-width, so at Jeddah, Monza and Spa the racing
 * line was one to two pixels wide in the map, magnified back up with bilinear
 * filtering, and drawn as a 31% darkening with a large drop in roughness. A
 * dark, glossy ribbon reconstructed from a two-pixel stamp chain is a blocky,
 * aliased dark line down the middle of the road — and it appeared on the long
 * circuits and not on the short one that every fix was checked against.
 *
 * Sizing the map from the circuit instead of from a constant costs memory only
 * where it is needed: seven circuits stay at 2048.
 */
const RUBBER_MAX_M_PER_PX = 0.7;
/** Smallest and largest map, in pixels. */
const RUBBER_MIN_RES = 1024;
const RUBBER_MAX_RES = 4096;

let RUBBER_RES = 2048;
let RUBBER_DATA = new Uint8Array(RUBBER_RES * RUBBER_RES);
const RUBBER_TEX = new THREE.DataTexture(RUBBER_DATA, RUBBER_RES, RUBBER_RES, THREE.RedFormat);
RUBBER_TEX.wrapS = RUBBER_TEX.wrapT = THREE.ClampToEdgeWrapping;
RUBBER_TEX.magFilter = THREE.LinearFilter;
RUBBER_TEX.minFilter = THREE.LinearMipmapLinearFilter;
RUBBER_TEX.generateMipmaps = true;
// 16, not 4. This is the one texture in the scene viewed at the most grazing
// angle there is — it lies on the road and the camera looks along it — which is
// the argument the grain maps below already make for themselves.
RUBBER_TEX.anisotropy = 16;
RUBBER_TEX.needsUpdate = true;

/**
 * Resizes the shared map, keeping the same texture object.
 *
 * The object identity matters: uniform values are captured by reference when a
 * shader compiles, so every program already holding this texture has to keep
 * holding it. Only the image behind it is replaced.
 */
function resizeRubberMap(res: number): void {
  if (res === RUBBER_RES) return;
  RUBBER_RES = res;
  RUBBER_DATA = new Uint8Array(res * res);
  RUBBER_TEX.image = { data: RUBBER_DATA, width: res, height: res };
  RUBBER_TEX.needsUpdate = true;
}

/** World-to-map transform: (originX, originZ, 1/span, 1/span). */
const RUBBER_XF = new THREE.Vector4(0, 0, 0, 0);

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------

/**
 * How much water is lying on the circuit, and where the dry line has got to.
 *
 *   x  mean water depth on the road, 0..1
 *   y  how far the racing line has dried relative to the rest, 0..1
 *   z  unused
 *   w  unused
 *
 * A single shared `Vector4`, held by reference by every compiled program for
 * the same reason `RUBBER_TEX` is: a session that starts dry and rains on lap
 * ten has to reach shaders that were compiled on lap one. Nothing here is
 * per-material, so writing to it once a frame updates the whole circuit.
 */
const WET = new THREE.Vector4(0, 0, 0, 0);

/**
 * Where water collects, rasterised once per session into a world-space map.
 *
 * WHY IT IS STATIC. The water field in the simulation evolves continuously, and
 * the obvious implementation is to re-rasterise it and re-upload every second
 * or two. That is the wrong trade. The part of the field that varies in SPACE —
 * which dips hold water, which crests shed it — is fixed by the circuit's
 * elevation and never changes; the part that varies in TIME is very nearly a
 * single scalar multiplying it. So the map is built once and the scalar is a
 * uniform, and the per-frame cost of standing water is one texture fetch and no
 * uploads at all.
 *
 * 512 rather than the rubber map's 2048, because the drainage field is smoothed
 * over about ninety metres in `TrackSurface` and there is nothing above that
 * frequency in it to resolve. At Spa's 7km bounding box that is fourteen metres
 * a pixel, which is four to seven pixels across a puddle — enough, with bilinear
 * filtering, for a soft-edged pool rather than a hard-edged one, which is what
 * a pool has.
 */
const POOL_RES = 512;
const POOL_DATA = new Uint8Array(POOL_RES * POOL_RES);
const POOL_TEX = new THREE.DataTexture(POOL_DATA, POOL_RES, POOL_RES, THREE.RedFormat);
POOL_TEX.wrapS = POOL_TEX.wrapT = THREE.ClampToEdgeWrapping;
POOL_TEX.magFilter = THREE.LinearFilter;
POOL_TEX.minFilter = THREE.LinearFilter;
POOL_TEX.generateMipmaps = false;
POOL_TEX.needsUpdate = true;

/** How wet the ground is, as a uniform that everything lying on it can share. */
export const surfaceWet = { value: WET };

/**
 * Tells the whole circuit how wet it is.
 *
 * `wetness` is the mean water depth and `dryLine` is how much further the
 * racing line has dried than the road around it — 0 while it is raining, rising
 * as the line comes back. Cheap enough to call every frame and intended to be.
 */
export function setSurfaceWetness(wetness: number, dryLine: number): void {
  WET.x = wetness;
  WET.y = dryLine;
}

/** What the circuit currently thinks it is. For probes. */
export function surfaceWetness(): { wetness: number; dryLine: number } {
  return { wetness: WET.x, dryLine: WET.y };
}

/**
 * Rasterises a circuit's racing line into the shared rubber map.
 *
 * Call once when a session's track is known and before, or after, the track
 * mesh is built — either order works, because the texture object is shared and
 * only its contents change.
 *
 * Passing null clears the map, which is what the surfaces look like with no
 * rubber down: the state a brand new resurfacing is in.
 */
export function setRubberLine(track: TrackSpline | null, drainage?: Float32Array): void {
  if (!track) {
    RUBBER_DATA.fill(0);
    POOL_DATA.fill(0);
    RUBBER_XF.set(0, 0, 0, 0);
    RUBBER_TEX.needsUpdate = true;
    POOL_TEX.needsUpdate = true;
    return;
  }

  const { count, px, pz, nx, nz, lineOffset, lineCurvature } = track;

  // Square bounding box with a margin, so one metres-per-pixel figure covers
  // both axes and the band is not stretched on the long side of the circuit.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = px[i] + nx[i] * lineOffset[i];
    const z = pz[i] + nz[i] * lineOffset[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const margin = 40;
  const span = Math.max(maxX - minX, maxZ - minZ) + margin * 2;

  // Size the map to the circuit, then clear it — in that order, because
  // resizing allocates a fresh buffer and clearing the old one first would be
  // clearing the wrong array.
  let res = RUBBER_MIN_RES;
  while (res < RUBBER_MAX_RES && span / res > RUBBER_MAX_M_PER_PX) res *= 2;
  resizeRubberMap(res);
  RUBBER_DATA.fill(0);

  // Centre the circuit in the square rather than pinning it to a corner.
  const originX = (minX + maxX) * 0.5 - span * 0.5;
  const originZ = (minZ + maxZ) * 0.5 - span * 0.5;
  const pxPerM = RUBBER_RES / span;
  RUBBER_XF.set(originX, originZ, 1 / span, 1 / span);

  /** Soft disc, taking the maximum so overlapping stamps do not accumulate. */
  const stamp = (wx: number, wz: number, radiusM: number, peak: number) => {
    const cx = (wx - originX) * pxPerM;
    const cz = (wz - originZ) * pxPerM;
    const r = radiusM * pxPerM;
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(RUBBER_RES - 1, Math.ceil(cx + r));
    const z0 = Math.max(0, Math.floor(cz - r));
    const z1 = Math.min(RUBBER_RES - 1, Math.ceil(cz + r));
    for (let z = z0; z <= z1; z++) {
      const dz = z + 0.5 - cz;
      const row = z * RUBBER_RES;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        // Smoothstep falloff: a hard-edged band looks painted on, and rubber
        // has no edge — it fades out where fewer cars have been.
        const t = 1 - Math.sqrt(d2) / r;
        const v = Math.round(t * t * (3 - 2 * t) * peak * 255);
        const o = row + x;
        if (v > RUBBER_DATA[o]) RUBBER_DATA[o] = v;
      }
    }
  };

  // One stamp per node, with sub-steps so the band is continuous even where the
  // node spacing exceeds the band radius.
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const ax = px[i] + nx[i] * lineOffset[i];
    const az = pz[i] + nz[i] * lineOffset[i];
    const bx = px[j] + nx[j] * lineOffset[j];
    const bz = pz[j] + nz[j] * lineOffset[j];

    // The band's width comes from the track, not from here. `TrackSurface` in
    // the simulation decides whether a car is on the rubber using the same
    // rule, and if the two ever diverged the player would be aiming at a dark
    // stripe that is not where the grip is — a discrepancy invisible from
    // inside either file.
    const k = Math.abs(lineCurvature[i]);
    const tight = Math.min(1, k * 90);
    const halfW = track.rubberHalfWidthAt(i);
    // Heaviest where the cars are hardest on the tyres, which is the corners.
    const peak = 0.55 + 0.35 * tight;

    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(segLen / Math.max(0.5, halfW * 0.6)));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      stamp(ax + (bx - ax) * t, az + (bz - az) * t, halfW, peak);
    }
  }

  RUBBER_TEX.needsUpdate = true;
  rasterisePool(track, drainage);
}

/**
 * Rasterises the simulation's drainage field into the pooling map.
 *
 * Stamped across the FULL ROAD WIDTH rather than along the racing line, because
 * a puddle does not care where the cars go — that is the point of it. The
 * simulation's field is per node and the same one `TrackSurface` decides grip
 * with, so the water the player can see and the water the car is driving
 * through are the same water.
 *
 * With no field supplied the map is cleared and the shader falls back to a flat
 * wetness, which is what a probe with no race engine gets.
 */
function rasterisePool(track: TrackSpline, drainage?: Float32Array): void {
  POOL_DATA.fill(0);
  if (!drainage || drainage.length !== track.count || RUBBER_XF.z <= 0) {
    POOL_TEX.needsUpdate = true;
    return;
  }

  const originX = RUBBER_XF.x, originZ = RUBBER_XF.y, inv = RUBBER_XF.z;
  const { count, px, pz, nx, nz, width } = track;

  const stampPool = (wx: number, wz: number, radiusM: number, value: number): void => {
    const cx = (wx - originX) * inv * POOL_RES;
    const cy = (wz - originZ) * inv * POOL_RES;
    const r = radiusM * inv * POOL_RES;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(POOL_RES - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(POOL_RES - 1, Math.ceil(cy + r));
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        // Softened at the rim so pools do not have a stamped circular edge.
        const fall = 1 - Math.sqrt(d2 / r2);
        const v = Math.round(clamp01(value * (0.35 + 0.65 * fall)) * 255);
        const at = y * POOL_RES + x;
        if (v > POOL_DATA[at]) POOL_DATA[at] = v;
      }
    }
  };

  for (let i = 0; i < count; i++) {
    const d = drainage[i];
    if (d < 0.02) continue;
    // Out to the edge of the road and a little beyond: the water that runs off
    // the camber is lying against the kerb, which is where it is deepest.
    const half = width[i] * 0.5 + 1.5;
    // Three stamps across the width rather than one wide one, so the pool
    // follows the road rather than bulging into the run-off on a tight corner.
    for (let k = -1; k <= 1; k++) {
      const lat = (k * half) * 0.62;
      stampPool(px[i] + nx[i] * lat, pz[i] + nz[i] * lat, half * 0.55, d);
    }
  }

  POOL_TEX.needsUpdate = true;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * A number as a GLSL float literal.
 *
 * Constants are baked into the source rather than passed as uniforms because
 * these terms are compiled in per profile anyway: a literal lets the driver
 * fold it, and it keeps the uniform block to the handful of things that are
 * genuinely shared.
 */
function f(v: number): string {
  return Number.isInteger(v) ? v.toFixed(1) : String(v);
}

/**
 * Owns the shared textures, so every surface in the scene samples the same two
 * and the whole circuit still costs two texture units.
 */
export class SurfaceDetail {
  private readonly grain: THREE.DataTexture;
  private readonly normal: THREE.DataTexture;

  constructor() {
    const { grain, normal } = makeGrain(256);
    this.grain = grain;
    this.normal = normal;
  }

  /**
   * Attaches the detail projection to a standard material.
   *
   * Uses `onBeforeCompile` rather than a bespoke ShaderMaterial so the surface
   * keeps three.js's real lighting: shadows, the environment probe, fog and
   * tone mapping all still apply. Reimplementing those to get a texture on the
   * road would be a bad trade.
   */
  apply(material: THREE.MeshStandardMaterial, profile: SurfaceProfile): void {
    material.roughness = profile.roughness;
    material.metalness = profile.metalness;

    const aggregate = profile.aggregate ?? 0;
    const seams = profile.seams ?? 0;
    const patches = profile.patches ?? 0;
    const rubber = profile.rubber ?? 0;

    /**
     * The captured set, if this machine has one.
     *
     * Resolved HERE, synchronously, because what happens next is a decision
     * about which GLSL to compile. `preloadPhotoMaterials()` has already
     * settled by the time any track material exists — see the note in that
     * module about why it preloads rather than streams — so a null here means
     * the assets are genuinely absent, not merely late.
     *
     * When it is null every string below is empty, no uniform is bound, and
     * the program is character-for-character the one this file compiled before
     * captured materials existed. That is the guarantee, and it is why the
     * override is an absent branch rather than a neutral value.
     */
    const photo = profile.photo ? photoSet(profile.photo.set) : null;
    const pScale = profile.photo?.scale ?? 0;
    const pStrength = photo ? (profile.photo?.strength ?? 0) : 0;
    const pRough = photo && profile.photo?.roughness ? profile.photo.roughness : 0;
    const pNormal = photo?.normal && profile.photo?.normalStrength
      ? profile.photo.normalStrength : 0;

    // Each road term is compiled in only where it is asked for. Grass, run-off
    // and walls keep the two-fetch program they had; only the asphalt pays for
    // aggregate, seams, patches and rubber, and it is the only surface anyone
    // ever looks at from two metres away.
    // Every threshold below is widened by its own screen-space derivative, and
    // that is the fix for the second-largest source of shimmer in the game.
    //
    // Measured with a third-of-a-pixel camera move: the asphalt within twenty
    // metres of the camera reads 0.4 display levels of change, which is
    // nothing, and the asphalt near the horizon reads 2.7, which is plainly
    // visible and is the whole of "the entire circuit seems very grainy" once
    // the catch fence is dealt with. It is not the texture fetches — those are
    // mip-mapped and filter correctly. It is these smoothsteps.
    //
    // A `smoothstep(0.615, 0.645, n)` is a decision three hundredths wide taken
    // on a value that, once minified, wanders by more than that from frame to
    // frame. It is the alpha-test problem in a different costume: the filtered
    // input converges toward its mean, the mean sits inside the ramp, and every
    // sub-pixel movement re-rolls which side of it each pixel lands on.
    //
    // `fwidth` is exactly how much the value moves across one pixel, so opening
    // the ramp by that much makes the decision no sharper than the sampling can
    // support. Near the camera the derivative is tiny and nothing changes; at
    // the horizon the ramp opens until the term is a constant, which is the
    // honest answer — a seam you cannot resolve is not a seam, it is part of
    // the average colour of the road.
    const aggCode = aggregate <= 0 ? '' : /* glsl */`
      float aggN = sdRead(uGrain, vDetailPos.xz * ${f(profile.aggregateScale ?? 5.5)} + vec2(0.31, 0.67), ${f(profile.aggregateScale ?? 5.5)}).r;
      // A gentler contrast stretch than 0.40..0.76. Narrowing the window is
      // what turns a smooth noise field into discrete speckle, and discrete
      // speckle a fraction of a pixel across is the definition of aliasing.
      float aggW = fwidth(aggN);
      agg = smoothstep(0.34 - aggW, 0.86 + aggW, aggN);
      dMix *= mix(1.0, 0.74 + agg * 0.46, ${f(aggregate)});
    `;
    // The half-value contour of the mid band, taken twice at different scales
    // and offsets: one set of long joints running the length of the surface and
    // one much finer set of cracks branching off them.
    const seamCode = seams <= 0 ? '' : /* glsl */`
      float seamN = texture2D(uGrain, vDetailPos.xz * ${f(profile.seamScale ?? 0.05)} + vec2(0.73, 0.19)).b;
      float seamJoint = 1.0 - smoothstep(0.0, 0.014 + fwidth(seamN) * 2.0, abs(seamN - 0.5));
      float crackN = sdRead(uGrain, vDetailPos.xz * ${f((profile.seamScale ?? 0.05) * 5.0)} + vec2(0.41, 0.62), ${f((profile.seamScale ?? 0.05) * 5.0)}).b;
      float crackLine = 1.0 - smoothstep(0.0, 0.02 + fwidth(crackN) * 2.0, abs(crackN - 0.5));
      dMix *= 1.0 - (seamJoint * 0.6 + crackLine * 0.4) * ${f(seams * 0.45)};
    `;
    const patchCode = patches <= 0 ? '' : /* glsl */`
      // The smooth band, so a repair comes out as one large region with a
      // definite boundary rather than as camouflage.
      float patchN = texture2D(uGrain, vDetailPos.xz * ${f(profile.patchScale ?? 0.022)} + vec2(0.11, 0.83)).g;
      float patchW = fwidth(patchN);
      sdPatch = smoothstep(0.615 - patchW, 0.645 + patchW, patchN);
      dMix *= 1.0 - sdPatch * ${f(patches * 0.15)};
    `;
    const rubberCode = rubber <= 0 ? '' : /* glsl */`
      float rubRaw = texture2D(uRubber, rUv).r;
      rub = rubRaw * ${f(rubber)};

      /*
       * MARBLES — the other half of the rubber the line sheds.
       *
       * The band the tyres polish INTO the road is already drawn (rub, above).
       * But the rubber that leaves a tyre does not vanish: it comes off as
       * pea-sized balls that are flung outward and collect in a strip BESIDE
       * the line — the marbles every commentator warns about, dull and grey
       * and slippery, and the visual reason nobody parks a car off-line in the
       * last stint.
       *
       * They are drawn from the SAME map the grip band is, at its fringe: the
       * rasterised band falls off softly, so the low-but-non-zero skirt of it
       * is exactly the few metres beside the line where marbles really settle,
       * and they grow as the band does because they are the same rubber. No
       * new map, no new upload.
       *
       * Two terms: a broad dulling that survives any viewing distance, and a
       * speckle on top that resolves only near the camera — an individual
       * marble is two centimetres and has no business being visible from a
       * drone shot, but the STRIP has to be. The speckle rides detailResolve
       * so it fades out before it can sparkle, which is the lesson of #48.
       *
       * Rain sweeps them: wet running scatters and dissolves the marbles, so
       * the whole term fades with the water the map already carries.
       */
      float marbFringe = smoothstep(0.30, 0.12, rubRaw) * smoothstep(0.015, 0.06, rubRaw);
      float marbN = sdRead(uGrain, vDetailPos.xz * 6.5 + vec2(0.57, 0.13), 6.5).g;
      float marbW = fwidth(marbN);
      float marbSpeck = smoothstep(0.60 - marbW, 0.82 + marbW, marbN);
      float resolveMarb = detailResolve(6.5 * 64.0);
      float marb = marbFringe * (0.16 + marbSpeck * 0.34 * resolveMarb)
        * (1.0 - clamp(uWet.x * 1.6, 0.0, 1.0));
    `;

    /**
     * What has been driven on it: drawn along the road and not across the map.
     *
     * A road that thousands of laps have gone over is streaked the way the cars
     * went. Everything here is long and thin in that direction, so it slides
     * under the car without sparkling, and it is what the eye reads speed from.
     *
     *  - the groove: two wheel tracks either side of the line, a little darker;
     *  - tyre marks where they brake, in ones and twos, each its own length;
     *  - old rubber and dust in long streaks over the whole width;
     *  - the machine laid the road in strips, each a slightly other grey, and
     *    now and then a stretch of it is newer than the rest.
     */
    const drivenCode = !profile.driven ? '' : /* glsl */`
      float laneW = fwidth(vLane.y) + 1e-4;
      float streak = texture2D(uGrain, vec2(vLane.x * 0.0031, vLane.y * 0.21)).b;
      float thread = texture2D(uGrain, vec2(vLane.x * 0.0083 + 0.37, vLane.y * 0.93)).b;
      float wander = (texture2D(uGrain, vec2(vLane.x * 0.0011, 0.17)).g - 0.5) * 1.1;
      float off = vLane.z + wander;
      float broad = exp(-off * off * 0.16);
      float wheel = abs(abs(off) - 0.82);
      float groove = broad * 0.55 + exp(-wheel * wheel * 7.0) * 0.45;
      dMix *= 1.0 - groove * (0.25 + 0.2 * streak);
      // Off it, the dust is paler than the road.
      dMix *= 1.0 + (1.0 - broad) * 0.13;
      dMix *= 0.83 + 0.34 * mix(streak, thread, 0.45);
      if (vLane.w > 0.01) {
        float which = floor(off / 0.42), within = abs(fract(off / 0.42) - 0.5) * 0.42;
        vec2 dice = fract(sin(vec2(which * 12.9898, which * 78.233)) * 43758.5453);
        float run = texture2D(uGrain, vec2(vLane.x * 0.0052 + dice.x, dice.y)).g;
        float line = 1.0 - smoothstep(0.05 + 0.06 * dice.y, 0.17 + laneW, within);
        float mark = line * smoothstep(0.58, 0.74, run + vLane.w * 0.1) * exp(-off * off * 0.09);
        dMix *= 1.0 - mark * vLane.w * 0.3 * clamp(0.3 / laneW, 0.0, 1.0);
      }
      float strip = floor(vLane.y / 4.1 + 0.5);
      float laid = floor(vLane.x / 310.0 + 0.6 * sin(vLane.x / 610.0));
      float tone = fract(sin(strip * 41.7 + laid * 17.3) * 9375.5453);
      dMix *= 0.92 + 0.16 * tone;
      float join = min(fract(vLane.y / 4.1 + 0.5), 1.0 - fract(vLane.y / 4.1 + 0.5)) * 4.1;
      dMix *= 1.0 - 0.32 * (1.0 - smoothstep(0.012, 0.03 + laneW, join)) * clamp(0.05 / laneW, 0.0, 1.0);
    `;

    /**
     * Rubber on the kerbs. Every tyre that slides over the paint leaves a smear along
     * the way it went, thickest by the road and only where they do run over it.
     */
    const scuffedCode = !profile.scuffed ? '' : /* glsl */`
      float here = smoothstep(0.36, 0.62, texture2D(uGrain, vec2(vWay.x * 0.0047, 0.23)).g);
      float smear = texture2D(uGrain, vec2(vWay.x * 0.011, vWay.y * 0.9)).b;
      float smearFine = texture2D(uGrain, vec2(vWay.x * 0.041 + 0.31, vWay.y * 4.1)).b;
      float smeared = smoothstep(0.55, 0.74, mix(smear, smearFine, 0.45)) * (0.45 + 0.55 * here) * exp(-max(vWay.y, 0.0) * 0.55);
      dMix *= (1.0 - 0.74 * smeared) * (0.66 + 0.2 * smearFine);
    `;

    /**
     * What a trap looks like that has been looked after, and driven into.
     *
     *  - The tractor's rake leaves furrows a hand deep all the way along it. They
     *    are what is seen of a trap from a car, and what gives it a scale.
     *  - Stone comes by the lorry load, and no two loads are one colour. Where it
     *    is deep it dries pale, and where it is thin it stays dark.
     *  - Cars that went in left a pair of ruts, slanting outward.
     *  - It ends where the stones stop, in tongues and stragglers, not at a line.
     */
    const rakedCode = !profile.raked ? '' : /* glsl */`
      float trapFoot = max(fwidth(vTrap.y), 1e-4);
      float trapSway = texture2D(uGrain, sdXZ * 0.021).g - 0.5;
      float load = texture2D(uGrain, sdXZ * 0.0087 + vec2(0.4, 0.1)).g;
      float clump = sdRead(uGrain, sdXZ * 0.31 + vec2(0.17, 0.59), 0.31).r;
      float rakeAt = (vTrap.y + trapSway * 1.9 + (clump - 0.5) * 0.14) / 0.36;
      float rakeSeen = 1.0 - smoothstep(0.1, 0.42, trapFoot / 0.36);
      float furrow = sin(rakeAt * 6.2832);
      // The rake was lifted here and there, and it has been walked on since.
      float rakeDeep = smoothstep(0.3, 0.62, texture2D(uGrain, sdXZ * 0.047 + vec2(0.7, 0.2)).g + 0.12);
      float bed = furrow * 0.011 * rakeDeep;
      float rut = 0.0, thrown = 0.0;
      for (int k = 0; k < 2; k++) {
        float every = k == 0 ? 47.0 : 71.0, cell = floor(vTrap.x / every);
        vec3 dice = fract(sin(vec3(cell * 12.9898, cell * 78.233, cell * 39.425) + float(k) * 4.7) * 43758.5453);
        if (dice.x < 0.42) continue;
        float slant = mix(0.9, 3.4, dice.y) * (k == 0 ? 1.0 : -1.0);
        float mid = (0.5 + (dice.z - 0.5) * 0.4) * every, bend = trapSway * 1.4;
        float away = ((vTrap.x - cell * every - mid) - vTrap.y * slant) / sqrt(1.0 + slant * slant) + bend;
        float wheelAt = abs(abs(away) - 0.8);
        float reach = 1.0 - smoothstep(4.0 + dice.y * 7.0, 5.5 + dice.y * 7.0, vTrap.y);
        float w = fwidth(away) + 1e-4, seen = clamp(0.4 / w, 0.0, 1.0) * reach;
        rut = max(rut, (1.0 - smoothstep(0.13, 0.22 + w, wheelAt)) * seen);
        thrown = max(thrown, (1.0 - smoothstep(0.06, 0.16 + w, abs(wheelAt - 0.33))) * seen);
      }
      bed = mix(bed, -0.05 + (clump - 0.5) * 0.02, rut) + thrown * 0.03;
      trapBed = bed;
      dMix *= mix(1.0, 0.93 + 0.13 * furrow, rakeSeen * rakeDeep * (1.0 - rut) * 0.85);
      dMix *= mix(1.0, 0.7, rut) * (1.0 + 0.13 * thrown);
      dMix *= 0.8 + 0.4 * clump;
      dMix *= mix(0.86, 1.13, smoothstep(0.34, 0.66, load));
      vec3 trapTint = mix(vec3(0.95, 0.98, 1.05), vec3(1.05, 1.0, 0.92), smoothstep(0.38, 0.62, load));
      // Each stone its own grey, buff or slate, while one can be told from the next.
      vec2 stone = sdRead(uGrain, sdXZ * 5.3, 5.3).rb;
      trapTint *= mix(vec3(1.0), mix(vec3(0.8, 0.84, 0.92), vec3(1.16, 1.07, 0.94), stone.x) * (0.8 + 0.4 * stone.y), detailResolve(5.3 * 9.0) * 0.9);
      // In full sun a bed of stones is a little paler than old tarmac, not white: half of it is shadow.
      trapTint *= 0.76;
      // Dust off the road, and what the cars dragged out of it and back.
      trapTint *= mix(vec3(0.76, 0.76, 0.78), vec3(1.0), smoothstep(0.05, 1.1, vTrap.y + (clump - 0.5) * 0.9));
      float lipAt = min(vTrap.z, vTrap.w) + (clump - 0.5) * 0.75 + trapSway * 0.5;
      float straggle = (sdRead(uGrain, sdXZ * 1.7, 1.7).r - 0.5) * 0.5;
      float lip = 1.0 - smoothstep(0.1 - trapFoot, 0.22 + trapFoot, lipAt + straggle);
      // Its heap stands a little proud of the turf, and shades it.
      trapTint *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.35, abs(lipAt + straggle - 0.16)));
    `;

    /**
     * The photograph's albedo, divided by its own mean.
     *
     * `uPhotoInvMean` is measured from the image at load time rather than
     * authored, so what comes out of this averages 1.0 whatever set is bound
     * and multiplies the vertex colour exactly the way `dMix` does. The
     * surface keeps the hue `TrackMesh` gave it — which weather, circuit and
     * age all move — and gains the structure only a photograph has.
     *
     * NO RESOLVE FADE, deliberately, and this is the one place a captured map
     * is easier than a procedural one: the mip chain of an albedo converges to
     * its own mean as it minifies, and its mean is 1.0 after this division. It
     * fades itself out, correctly, for free. The normal map below cannot do
     * that and needs the fade spelled out.
     */
    const photoColourCode = pStrength <= 0 ? '' : /* glsl */`
      vec3 pDet = sdRead(uPhotoColor, pUv, uPhotoScale).rgb * uPhotoInvMean;
      diffuseColor.rgb *= mix(vec3(1.0), pDet, ${f(pStrength)});
      ${!photo?.pack ? '' : /* glsl */`
        // Cavity occlusion from the capture. Held well below the albedo's
        // strength: this is contact shadowing that the real lighting cannot
        // know about, and laying it on hard is what makes a photo-textured
        // surface read as a printed picture of ground rather than as ground.
        diffuseColor.rgb *= mix(1.0, pPack.r, ${f(pStrength * 0.55)});
      `}
    `;
    const photoRoughCode = pRough <= 0 || !photo?.pack ? '' : /* glsl */`
      roughnessFactor = mix(roughnessFactor, pPack.g, ${f(pRough)});
    `;
    const photoNormalCode = pNormal <= 0 ? '' : /* glsl */`
      {
        vec3 pn = sdRead(uPhotoNormal, pUv, uPhotoScale).xyz * 2.0 - 1.0;
        float pRes = detailResolve(${f(pScale * PHOTO_CYCLES_PER_TILE)});
        // Flattened by water for the same reason every other bump here is:
        // standing water is a mirror, and a mirror with relief in it reads as
        // a shiny road rather than a wet one.
        normal = normalize(normal
          + vec3(pn.x, 0.0, pn.y) * ${f(pNormal)} * pRes * (1.0 - wetAmount * 0.85));
      }
    `;

    /**
     * Water, in three terms.
     *
     * DEPTH is the mean water scaled by the pooling map, so the dips flood and
     * the crests stay merely damp. It is then taken back off wherever the
     * rubber band is, in proportion to how far the line has dried — which is
     * what draws the dry line, and draws it in the right place, because `rub`
     * is the same band the simulation decides grip with.
     *
     * COLOUR: wet asphalt is dramatically darker, not slightly. A water film
     * kills the diffuse bounce almost completely and what is left is specular.
     * 0.42 is about right for asphalt photographed wet against the same asphalt
     * dry, and it is most of what makes a rendered wet road read as wet.
     *
     * ROUGHNESS goes the other way and goes a long way: 0.06 is a smooth water
     * surface. This is where the reflections come from — the environment probe
     * is already wetness-aware and has a ground mirror term waiting for a
     * surface smooth enough to use it.
     */
    const wetCode = /* glsl */`
      float wetAmount = 0.0;
      if (uWet.x > 0.002 && uWetResponse > 0.0) {
        float pool = uRubberXf.z > 0.0 ? texture2D(uPool, rUv).r : 0.0;
        float depth = clamp(uWet.x * (0.72 + 0.85 * pool), 0.0, 1.0);
        depth *= 1.0 - rub * uWet.y * 0.9;
        wetAmount = depth * uWetResponse;
      }
    `;

    /**
     * PARALLAX OCCLUSION. The view ray is walked down through the height of the
     * surface and the lookup moved to where it hits, so stones stand in front of
     * each other. Then a shorter walk toward the sun, so they shade each other
     * as well. Height is the scan's own where there is one, else the grain.
     */
    const reliefM = profile.relief ?? 0;
    const heightAt = photo?.pack
      ? `textureLod(uPhotoPack, p * ${f(pScale)}, lod).b`
      : `textureLod(uGrain, p * ${f(profile.aggregateScale ?? profile.scaleA * 2)} + vec2(0.31, 0.67), lod).r`;
    // Texels per metre: the mip is chosen once for the whole walk. Letting the
    // sampler choose means up to sixteen reads a step for a height that is
    // about to be thrown away.
    const heightTpm = photo?.pack
      ? pScale * ((photo.pack.image as { width?: number } | null)?.width ?? 1024)
      : (profile.aggregateScale ?? profile.scaleA * 2) * ((this.grain.image as { width?: number } | null)?.width ?? 512);
    const reliefPars = reliefM <= 0 ? '' : /* glsl */`
      float sdHeight(vec2 p, float lod) { return ${heightAt}; }
      void sdRelief() {
        if (uAdvanced.x < 0.5) return;
        vec3 V = cameraPosition - vDetailPos;
        float dist = length(V);
        float fade = 1.0 - smoothstep(6.0, 14.0, dist);
        if (fade <= 0.0) return;
        V /= dist;
        vec2 gx = dFdx(vDetailPos.xz);
        vec2 gy = dFdy(vDetailPos.xz);
        float depth = ${f(reliefM)} * fade;
        vec2 slide = -V.xz / max(V.y, 0.16) * depth;
        vec2 foot = min(abs(gx) + abs(gy), vec2(1.0));
        float lod = max(log2(min(foot.x, foot.y) * ${f(heightTpm)} + 1e-4), 0.0);
        const int LAYERS = 8;
        float prevGap = 0.0;
        for (int i = 1; i <= LAYERS; i++) {
          float k = float(i) / float(LAYERS);
          float gap = (1.0 - k) - sdHeight(vDetailPos.xz + slide * k, lod);
          if (gap <= 0.0) {
            k -= gap / (gap - prevGap - 1e-5) / float(LAYERS);
            float h = 1.0 - k;
            sdXZ = vDetailPos.xz + slide * k;
              vec3 L = uSunDir;
              vec2 toSun = L.xz / max(L.y, 0.2) * depth;
              float block = 0.0;
              for (int s = 1; s <= 3; s++) {
                float a = float(s) / 3.0 * (1.0 - h);
                block = max(block, sdHeight(sdXZ + toSun * a, lod) - (h + a));
              }
              sdShade = 1.0 - clamp(block * 3.0, 0.0, 0.55) * fade;
            return;
          }
          prevGap = gap;
        }
        sdXZ = vDetailPos.xz + slide;
      }
    `;

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGrain = { value: this.grain };
      shader.uniforms.uGrainNormal = { value: this.normal };
      shader.uniforms.uScale = { value: new THREE.Vector2(profile.scaleA, profile.scaleB) };
      shader.uniforms.uStrength = { value: new THREE.Vector2(profile.strengthA, profile.strengthB) };
      shader.uniforms.uNormalStrength = { value: profile.normalStrength };
      shader.uniforms.uRoughVar = { value: profile.roughnessVariation };
      // Shared by reference, so a track loaded later still reaches shaders that
      // have already been compiled.
      shader.uniforms.uRubber = { value: RUBBER_TEX };
      shader.uniforms.uRubberXf = { value: RUBBER_XF };
      shader.uniforms.uPool = { value: POOL_TEX };
      // Shared by reference, like the rubber map above and for the same reason:
      // a session that starts dry and rains on lap ten has to reach programs
      // that were compiled on lap one.
      shader.uniforms.uWet = { value: WET };
      shader.uniforms.uAdvanced = ADVANCED;
      shader.uniforms.uSunDir = SUN_DIR;
      shader.uniforms.uRush = RUSH;
      shader.uniforms.uRippleTex = RIPPLE_TEX;
      shader.uniforms.uRipple = RIPPLE;
      if (photo?.pack) shader.uniforms.uPhotoPack = { value: photo.pack };
      shader.uniforms.uWetResponse = { value: profile.wetResponse ?? 1 };
      if (photo) {
        shader.uniforms.uPhotoColor = { value: photo.color };
        shader.uniforms.uPhotoInvMean = { value: photo.invMean };
        shader.uniforms.uPhotoScale = { value: pScale };
        if (pNormal > 0 && photo.normal) shader.uniforms.uPhotoNormal = { value: photo.normal };
      }

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDetailPos;${profile.upright ? '\nvarying vec2 vUpright;' : ''}${profile.driven ? '\nattribute vec4 aLane;\nvarying vec4 vLane;' : ''}${profile.scuffed ? '\nattribute vec2 aWay;\nvarying vec2 vWay;' : ''}${profile.raked ? '\nattribute vec4 aTrap;\nattribute vec3 aBeside;\nvarying vec4 vTrap;\nvarying vec3 vBeside;' : ''}`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vDetailPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          ${profile.driven ? 'vLane = aLane;' : ''}
          ${profile.scuffed ? 'vWay = aWay;' : ''}
          ${profile.raked ? 'vTrap = aTrap; vBeside = aBeside;' : ''}
          ${!profile.upright ? '' : /* glsl */`
            vec3 sdFace = mat3(modelMatrix) * objectNormal;
            float sdFlat = length(sdFace.xz);
            vUpright = abs(sdFace.y) > sdFlat ? vDetailPos.xz
              : vec2(dot(vDetailPos.xz, vec2(-sdFace.z, sdFace.x) / max(sdFlat, 1e-4)), vDetailPos.y);
          `}`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`
          #include <common>
          varying vec3 vDetailPos;
          ${profile.upright ? 'varying vec2 vUpright;' : ''}
          ${profile.driven ? 'varying vec4 vLane;' : ''}
          ${profile.scuffed ? 'varying vec2 vWay;' : ''}
          ${profile.raked ? 'varying vec4 vTrap;\n          varying vec3 vBeside;\n          float trapBed = 0.0;' : ''}
          uniform sampler2D uGrain;
          uniform sampler2D uGrainNormal;
          uniform vec2 uScale;
          uniform vec2 uStrength;
          uniform float uNormalStrength;
          uniform float uRoughVar;
          uniform sampler2D uRubber;
          uniform vec4 uRubberXf;
          uniform sampler2D uPool;
          uniform vec4 uWet;
          uniform float uWetResponse;
          uniform vec2 uAdvanced;
          uniform vec3 uSunDir;
          uniform sampler2D uRippleTex;
          uniform vec4 uRipple;
          uniform vec2 uRush;
          /** The pixel's footprint on the ground in metres, as long as the ground moves in a frame. */
          vec2 sdGx, sdGy;
          void sdFoot(vec2 at, vec2 rush) {
            sdGx = dFdx(at);
            sdGy = dFdy(at);
            float ax = dot(sdGx, rush), ay = dot(sdGy, rush);
            if (abs(ax) > abs(ay)) sdGx += ax < 0.0 ? -rush : rush;
            else sdGy += ay < 0.0 ? -rush : rush;
          }
          /** A map of the ground, \`k\` of it to the metre. */
          vec4 sdRead(sampler2D map, vec2 at, float k) { return textureGrad(map, at, sdGx * k, sdGy * k); }
          /** Where on the ground this pixel lands once relief is allowed for. */
          vec2 sdXZ;
          float sdShade;
          ${!photo?.pack ? '' : 'uniform sampler2D uPhotoPack;'}
          ${reliefPars}
          ${!photo ? '' : /* glsl */`
            uniform sampler2D uPhotoColor;
            uniform vec3 uPhotoInvMean;
            uniform float uPhotoScale;
          `}
          ${pNormal <= 0 ? '' : 'uniform sampler2D uPhotoNormal;'}
          float detailGrain(out float coarse) {
            float a = sdRead(uGrain, vDetailPos.xz * uScale.x, uScale.x).r;
            coarse = sdRead(uGrain, vDetailPos.xz * uScale.y, uScale.y).r;
            return a;
          }

          /**
           * How much of a detail band at \`cyclesPerMetre\` this pixel can
           * actually resolve, 1 down to 0.
           *
           * This is the term the whole grain problem turned on. A bump map is
           * a promise that the surface has features of a certain size; once
           * those features are smaller than the pixel that is sampling them,
           * the promise cannot be kept. Mip-mapping averages the NORMALS,
           * which is the wrong average — the correct one would widen the
           * specular lobe to cover the range of normals in the footprint — so
           * what actually happens is that each sub-pixel facet either mirrors
           * a floodlight or misses it, at random, every frame. That is the
           * sparkle.
           *
           * \`fwidth\` of the projected world position is the footprint in
           * metres. Multiplied by the band's frequency it gives cycles per
           * pixel, and past some fraction of a cycle per pixel the band is
           * fading out because nothing else can be done with it honestly.
           *
           * THAT FRACTION WAS WRONG UNTIL ISSUE #48, and it was wrong in the
           * unsafe direction. The ramp ran 0.25 to 0.85 cycles per pixel:
           * Nyquist is 0.5, so a band was drawn at FULL strength down to four
           * pixels per cycle and at half strength at 1.8 pixels per cycle,
           * which is past the point at which the pixel grid can represent it
           * at all. A specular normal needs far more headroom than an albedo
           * does, because the shading is a sharply non-linear function of the
           * normal and its output carries frequencies the input does not.
           * 0.08 to 0.25 is full strength only while a band spans twelve
           * pixels or more, and nothing at all by four.
           */
          float detailResolve(float cyclesPerMetre) {
            float footprintM = max(fwidth(vDetailPos.x), fwidth(vDetailPos.z));
            return 1.0 - smoothstep(0.08, 0.25, footprintM * cyclesPerMetre);
          }
        `)
        // After the base colour is established, darken it by the two octaves.
        // Multiplying keeps the vertex colour in charge of hue — the grain
        // only ever removes light, which is how real surface variation works.
        //
        // The road terms follow the same rule with one exception: rubber tints
        // as well as darkens, because laid-down rubber is not shadowed asphalt,
        // it is a different material sitting on top of it.
        .replace('#include <color_fragment>', /* glsl */`
          #include <color_fragment>
          sdXZ = ${profile.upright ? 'vUpright' : 'vDetailPos.xz'};
          sdFoot(sdXZ, ${profile.upright ? 'vec2(0.0)' : 'uRush'});
          sdShade = 1.0;
          ${reliefM > 0 ? 'sdRelief();' : ''}
          float dCoarse;
          float dFine = detailGrain(dCoarse);
          float dMix = mix(1.0, 0.45 + dFine, uStrength.x)
                     * mix(1.0, 0.55 + dCoarse * 0.9, uStrength.y);
          float agg = 0.0;
          float sdPatch = 0.0;
          float rub = 0.0;
          // The noise texture's finest octave has a four-pixel period in a
          // 256px map, so it carries 64 cycles per tile — hence the factor
          // below. Computed here rather than in the normal block because the
          // roughness stage runs first and has to know about it too.
          float resolveA = detailResolve(uScale.x * 64.0);
          // The NORMAL map's finest band is coarser than the colour map's, and
          // since issue #48 it is coarser by construction rather than by hope:
          // the derivative is taken over a low-passed copy of the field, so
          // nothing finer than NORMAL_CYCLES_PER_TILE survives to be drawn.
          // Two resolves rather than one because the two maps genuinely have
          // different band limits, and using the colour band's limit for the
          // bump is what left the mid-distance road with no relief at all.
          float resolveN = detailResolve(uScale.x * ${f(NORMAL_CYCLES_PER_TILE)});
          // The shared world-space map coordinate. Hoisted out of the rubber
          // block because the pooling map is sampled with it too, and because
          // a surface with no rubber can still be under water.
          vec2 rUv = uRubberXf.z > 0.0
            ? (vDetailPos.xz - uRubberXf.xy) * uRubberXf.zw
            : vec2(0.0);
          ${!photo ? '' : 'vec2 pUv = vDetailPos.xz * uPhotoScale;'}
          ${!photo?.pack ? '' : '// Occlusion, roughness, height.\n          vec3 pPack = sdRead(uPhotoPack, pUv, uPhotoScale).rgb;'}
          ${aggCode}
          ${seamCode}
          ${patchCode}
          ${rubberCode}
          ${drivenCode}
          ${scuffedCode}
          ${rakedCode}
          ${wetCode}
          diffuseColor.rgb *= dMix;
          // The photograph goes on the DRY surface, under the rubber tint and
          // under the water, because that is the order the real materials are
          // stacked in: asphalt, then rubber laid on it, then water on top.
          ${profile.raked ? 'vec3 unscanned = diffuseColor.rgb;' : ''}
          ${photoColourCode}
          // A metre of scanned stones over and over is a cobbled street from a car. It is for close by.
          ${!profile.raked ? '' : 'diffuseColor.rgb = mix(unscanned, diffuseColor.rgb, 1.0 - 0.85 * smoothstep(0.006, 0.035, max(fwidth(vDetailPos.x), fwidth(vDetailPos.z))));'}
          ${!profile.raked ? '' : 'diffuseColor.rgb = mix(mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.62) * trapTint, vBeside * (0.62 + 0.7 * dFine) * (0.75 + 0.5 * clump), lip);'}
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.655, 0.70), rub);
          ${rubber <= 0 ? '' : /* glsl */`
            // Marbles darken like the band but stay NEUTRAL: laid rubber is
            // polished into the surface and picks up its warmth, shed rubber
            // sits on top as dull grey balls.
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.62, 0.63), marb);
          `}
          // Water last, over the rubber tint, because the water is on top of
          // the rubber. Tinted very slightly toward blue as well as darkened:
          // a wet road picks up the sky, and a purely neutral darkening reads
          // as a shadow rather than as water.
          diffuseColor.rgb = mix(
            diffuseColor.rgb, diffuseColor.rgb * ${profile.raked ? 'vec3(0.20, 0.20, 0.21)' : 'vec3(0.40, 0.42, 0.47)'}, wetAmount);
          diffuseColor.rgb *= mix(sdShade, 1.0, wetAmount);
        `)
        // Rougher where the grain is high. Gives the road patches of sheen that
        // slide across it as the car moves, which is most of what makes asphalt
        // look wet-ish and real rather than like grey felt.
        //
        // Rubber goes the other way. A rubbered-in line is polished by the
        // tyres that laid it, so it is smoother than the asphalt around it and
        // catches a low sun as a broad sheen. Fresh patch repairs are rougher.
        // Only a little smoother, though: seen along the road a smooth band gives
        // back so much sky that the darkest part of the circuit came out the palest.
        //
        // `sdPatch` rather than `patch`: `patch` is a reserved word in GLSL and
        // declaring it fails to compile with a message that does not mention
        // which of the injected snippets is at fault.
        .replace('#include <roughnessmap_fragment>', /* glsl */`
          #include <roughnessmap_fragment>
          // The roughness swing is faded out with the bump it belongs to, and
          // the roughness itself is nudged UP by however much of the bump had
          // to be given away. That second term is the honest half of the
          // trade: the microfacets are still there on the real surface, they
          // are simply too small to draw, and a surface whose bumps have been
          // averaged away without a matching widening of the specular lobe
          // comes back as polished sheet rather than as distant asphalt.
          // The swing follows the COLOUR band it is computed from (resolveA);
          // the compensation follows the BUMP band it is compensating for
          // (resolveN), which since #48 fades out at a different range.
          roughnessFactor = clamp(
            roughnessFactor + (dFine - 0.5) * uRoughVar * resolveA
              + (1.0 - resolveN) * uRoughVar * 0.5
              - rub * 0.09 + sdPatch * 0.07
              // The band is polished smooth; the marbles beside it go the
              // other way. A marble strip catching a floodlight as a dull
              // matte break in the sheen is exactly how it reads on a real
              // night broadcast.
              ${rubber <= 0 ? '' : '+ marb * 0.20'},
            0.04, 1.0);
          // A film of water is a smooth dielectric sitting on top of whatever
          // the surface was, so it does not modulate the roughness, it
          // REPLACES it. 0.06 is a still water surface; the mix rather than a
          // subtraction is what stops a wet run-off area — which starts at
          // 0.92 — ending up rougher than wet asphalt, which would be exactly
          // backwards.
          ${photoRoughCode}
          // Not on loose stones: the water runs down between them, and what is left
          // is a dark heap of wet pebbles and no mirror for the sky.
          roughnessFactor = mix(roughnessFactor, ${profile.raked ? '0.5' : '0.06'}, wetAmount * 0.92);
        `)
        // Bump last, so it perturbs the normal three.js has already resolved.
        // The projection is planar in XZ, so the map's x and y drive world x
        // and z; on a near-vertical face that is meaningless, which is why
        // walls set the strength to zero.
        .replace('#include <normal_fragment_maps>', /* glsl */`
          #include <normal_fragment_maps>
          if (uNormalStrength > 0.0) {
            vec3 bumpA = sdRead(uGrainNormal, vDetailPos.xz * uScale.x, uScale.x).xyz * 2.0 - 1.0;
            vec3 bump = vec3(bumpA.x, 0.0, bumpA.y) * uNormalStrength * resolveN;
            ${aggregate <= 0 ? '' : /* glsl */`
              // The stones themselves. A second, much finer bump is what makes
              // a close camera see a surface with a texture instead of a tinted
              // plane, and it is the difference between "grey road" and "road".
              vec3 bumpB = sdRead(uGrainNormal, vDetailPos.xz * ${f((profile.aggregateScale ?? 5.5))} + vec2(0.31, 0.67), ${f((profile.aggregateScale ?? 5.5))}).xyz * 2.0 - 1.0;
              // 0.30 of the aggregate strength, not 0.70, and faded on its own
              // footprint rather than the coarse band's — this is the finest
              // normal perturbation anywhere in the scene, applied at the
              // highest tiling frequency, so it is the first thing to drop
              // below a pixel and the single largest contributor to sparkle.
              float resolveB = detailResolve(${f((profile.aggregateScale ?? 5.5) * NORMAL_CYCLES_PER_TILE)});
              bump += vec3(bumpB.x, 0.0, bumpB.y) * ${f(aggregate * 0.3)} * resolveB;
            `}
            // Rubber fills the surface texture in. Where the band is heaviest
            // the road is visibly smoother, not just darker.
            // Water fills the surface in. Standing water is FLAT — that is what
            // makes a puddle a mirror rather than a wet patch — so the bump has
            // to go away as the depth comes up, or the reflection breaks into
            // the same speckle the dry road has and the whole effect reads as
            // a shiny road rather than a wet one.
            normal = normalize(normal + bump * (1.0 - rub * 0.65) * (1.0 - wetAmount * 0.85));
          }
          // Outside the block above, and on its own strength: a wall sets
          // its procedural normalStrength to zero because a planar-projected
          // bump smears on a vertical face, but a captured normal at a sane
          // tiling frequency is a different question, decided per surface by
          // the PhotoSpec rather than inherited from the procedural one.
          ${photoNormalCode}
          ${!profile.raked ? '' : /* glsl */`
          {
            // Furrows and ruts tilt the ground, so that a low sun picks them out.
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            vec3 tilt = sign(det) * (dFdx(trapBed) * r1 + dFdy(trapBed) * r2);
            float hold = 1.0 - smoothstep(0.03, 0.14, fwidth(vTrap.y));
            normal = normalize(mix(normal, normalize(abs(det) * normal - tilt * 1.5), hold * (1.0 - wetAmount * 0.6)));
          }`}
          // The rings rain makes on standing water, from the simulation.
          if (uRipple.x > 0.01 && wetAmount > 0.15) {
            float rRes = 1.0 - smoothstep(10.0, 34.0, length(vDetailPos - cameraPosition));
            if (rRes > 0.0) {
              vec2 ru = vDetailPos.xz * uRipple.y;
              float e = uRipple.z;
              vec2 slope = vec2(
                texture2D(uRippleTex, ru + vec2(e, 0.0)).x - texture2D(uRippleTex, ru - vec2(e, 0.0)).x,
                texture2D(uRippleTex, ru + vec2(0.0, e)).x - texture2D(uRippleTex, ru - vec2(0.0, e)).x);
              normal = normalize(normal
                - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 1.5 * rRes * wetAmount);
            }
          }
        `)
        // A dry road facing the sun goes silver, not sand-coloured, and it never
        // hides the braking marks: the stock lobe has none of the grit's own shadow.
        .replace('#include <lights_fragment_end>', /* glsl */`
          #include <lights_fragment_end>
          const vec3 DRY_LUMA = vec3(0.2126, 0.7152, 0.0722);
          vec3 dryGlare = reflectedLight.directSpecular;
          dryGlare = mix(vec3(dot(dryGlare, DRY_LUMA)), dryGlare, 0.4) * 0.42;
          // A wet film is so smooth that one lamp becomes a blinding post on the road.
          reflectedLight.directSpecular = mix(dryGlare, min(reflectedLight.directSpecular, vec3(0.14)), wetAmount);
          dryGlare = reflectedLight.indirectSpecular;
          dryGlare = mix(vec3(dot(dryGlare, DRY_LUMA)), dryGlare, 0.4) * 0.65;
          reflectedLight.indirectSpecular = mix(dryGlare, reflectedLight.indirectSpecular, wetAmount);
        `)
        .replace('#include <opaque_fragment>', /* glsl */`
          #include <opaque_fragment>
          gl_FragColor.a = 1.0 - 0.5 * wetAmount * uAdvanced.y;
        `);
      // Every lookup after the relief march lands where the march says.
      shader.fragmentShader = shader.fragmentShader
        .replaceAll('vDetailPos.xz *', 'sdXZ *')
        .replaceAll('(vDetailPos.xz - uRubberXf', profile.upright ? '(vDetailPos.xz - uRubberXf' : '(sdXZ - uRubberXf')
        .replaceAll('sdXZ * uRipple.y', 'vDetailPos.xz * uRipple.y');
    };

    // Materials that compile to different programs must not share a cache key,
    // or three.js hands the second one the first one's compiled shader and
    // every surface silently gets the asphalt profile.
    material.customProgramCacheKey = () =>
      `sd:h${reliefM}${profile.driven ? 'd' : ''}${profile.scuffed ? 's' : ''}${profile.raked ? 'r' : ''}${photo?.pack ? 'p' : ''}${profile.upright ? 'u' : ''}:${profile.scaleA}:${profile.scaleB}:${profile.strengthA}:${profile.strengthB}` +
      `:${profile.normalStrength}:${profile.roughnessVariation}` +
      `:${aggregate}:${profile.aggregateScale ?? 0}:${seams}:${profile.seamScale ?? 0}` +
      `:${patches}:${profile.patchScale ?? 0}:${rubber}` +
      // The captured set changes which fetches are compiled in, so two
      // surfaces that differ only in their photograph must not share a
      // program. Includes whether each optional map RESOLVED, not just what
      // was asked for, because a set that arrived without its packed maps
      // compiles a different program from one that arrived with it.
      `:p${photo ? profile.photo?.set : ''}:${pScale}:${pStrength}:${pRough}:${pNormal}` +
      `:${photo?.normal ? 'n' : ''}`;
    material.needsUpdate = true;
  }

  dispose(): void {
    this.grain.dispose();
    this.normal.dispose();
  }
}
