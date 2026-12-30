import * as THREE from 'three';
import {
  DEFAULT_LIVERY_DESIGN, FILM_LIVERIES, drawMark,
  type LiveryDesign, type LiveryFamilyId, type LiveryFinish,
} from './LiveryDesign';
import {
  HELMET_RECT, SWATCH_REGION, VIEW, viewScale, viewUV, type Rect, type ViewName,
} from './CarSheet';
import { brandImage, onBrandChange, type BrandImage } from './BrandAssets';

/**
 * Procedural team liveries.
 *
 * A livery is not a colour. Painting a car in one flat hue and a second flat hue
 * gives you a toy: real cars carry a contrasting nose, a flash that runs the
 * length of the sidepod and lifts over the engine cover, a race number, the
 * driver's three-letter code, and — the detail almost nobody notices consciously
 * but everybody notices — a matte/gloss split, where the deck and engine cover
 * are satin and the flanks are wet-looking. Those are graphics, and graphics need
 * a parameterisation, which is why the bodywork is lofted and carries UVs.
 *
 * Everything is drawn into a canvas at runtime. There are no image files in this
 * project and there will not be any.
 *
 * ONE TEXTURE PER CAR, ONE DRAW CALL PER CAR. The sheet holds the car seen from
 * its left, from its right and from above (see `CarSheet`), the rear wing, the
 * helmet, and a strip of flat swatches. Parts that are a single colour pin their
 * UVs to one swatch, so they share the painted panels' mesh and material.
 *
 * The roughness/metalness map is SHARED across every car, because how shiny a
 * panel is does not depend on what colour it is.
 *
 * Painters work in METRES on the car: (x, z) on the flanks, (x, y) from above.
 */

export interface LiverySpec {
  /** Primary team colour. */
  colour: number;
  /** Secondary accent colour. */
  accent: number;
  /** Race number painted on the nose and engine cover. */
  number: number;
  /** Driver's three-letter code. */
  code: string;
  /**
   * Pattern family, trim colour, finish and mark.
   *
   * OPTIONAL, AND THAT IS THE WHOLE COMPATIBILITY STORY. `CarMesh.ts` builds
   * this record from a team's two colours and a driver's number and code, and it
   * belongs to another agent — so it does not pass a design and does not have
   * to. Absent, the design is looked up in the registry below by the team's
   * colour pair; absent from there too, it is `DEFAULT_LIVERY_DESIGN`, which
   * paints exactly what this file painted before families existed.
   */
  design?: LiveryDesign;
  /**
   * The team's id, and the ONLY thing that reaches `public/brand/<team-id>/`.
   *
   * Optional, and absent it behaves exactly as this file did before asset slots
   * existed: no team id, no slot lookup, no override, generated marks. It is
   * the id from `src/data/roster/` — `ferrari`, `mclaren`, `red-bull` — which
   * makes the artwork boundary the same boundary the names already use.
   */
  team?: string;
  /** What the team calls itself across the back of the rear wing. Absent, its main sponsor is there. */
  wing?: string;
}

// ===========================================================================
// The design registry
// ===========================================================================

/**
 * Designs, keyed by the colour pair that identifies a team.
 *
 * WHY A REGISTRY AND NOT AN ARGUMENT. The one call site that builds a livery is
 * `shellMaterial` in `CarMesh.ts`, which is another agent's file and which knows
 * a team only as `colour, accent, number, code`. Threading a design through it
 * would mean changing `buildCar`, `CarStage`, the paddock screen and the intro
 * sequence — four files nobody involved in this work owns — for a value only one
 * car on the grid has.
 *
 * So a design is REGISTERED against the colour pair it belongs to, exactly the
 * way `CarMesh` already caches materials against the same pair. The career
 * registers the player's team on load and after the editor closes; every other
 * car looks itself up, finds nothing, and paints as it always has.
 */
const designs = new Map<string, LiveryDesign>();
const filmDesigns = new Map(FILM_LIVERIES.map((f) => [designKey(f.colour, f.accent), f.design]));

/** Bumped on every registration, so a repaint cannot be served from the cache. */
let designEpoch = 0;

function designKey(colour: number, accent: number): string {
  return colour + ':' + accent;
}

/** Gives the car painted in these two colours a design of its own. */
export function registerLiveryDesign(
  colour: number, accent: number, design: LiveryDesign,
): void {
  designs.set(designKey(colour, accent), { ...design });
  designEpoch++;
}

/** Forgets every registered design. Called when a career is left. */
export function clearLiveryDesigns(): void {
  if (designs.size === 0) return;
  designs.clear();
  designEpoch++;
}

/** The design a car in these colours will be painted in. Never null. */
export function liveryDesignFor(colour: number, accent: number): LiveryDesign {
  const key = designKey(colour, accent);
  return designs.get(key) ?? filmDesigns.get(key) ?? DEFAULT_LIVERY_DESIGN;
}

export interface LiveryTextures {
  /** Base colour map. Per car. */
  map: THREE.CanvasTexture;
  /** Green = roughness, blue = metalness. Shared by every car. */
  surface: THREE.Texture;
}

// ===========================================================================
// Panel lines
// ===========================================================================

/**
 * The joints a racing car comes apart at, in metres on the car.
 *
 * Drawn into the lacquer's normal map rather than as paint: a shutline is a gap,
 * and what it does to light is interrupt the highlight that runs down the flank.
 */
interface Shutline { view: 'side' | 'top'; path: readonly [number, number][]; fasteners: boolean }

const SHUTLINES: readonly Shutline[] = [
  // Nose to front bulkhead.
  { view: 'side', path: [[2.02, 0.20], [1.98, 0.56]], fasteners: true },
  { view: 'top', path: [[1.98, -0.17], [1.98, 0.17]], fasteners: true },
  // Vanity panel ahead of the cockpit.
  { view: 'top', path: [[1.50, -0.20], [1.50, 0.20]], fasteners: false },
  // Engine cover: down from behind the roll hoop, then back along the shoulder.
  { view: 'side', path: [[-0.40, 1.0], [-0.36, 0.72], [-0.52, 0.60], [-1.30, 0.46], [-1.95, 0.36]], fasteners: true },
  { view: 'side', path: [[-1.52, 0.72], [-1.52, 0.34]], fasteners: false },
  // Sidepod: behind the inlet, and the access hatch in the flank.
  { view: 'side', path: [[0.62, 0.64], [0.60, 0.36], [0.36, 0.22]], fasteners: true },
  { view: 'top', path: [[0.62, 0.30], [0.62, 0.72]], fasteners: true },
  { view: 'top', path: [[0.62, -0.72], [0.62, -0.30]], fasteners: true },
];

/**
 * The panel lines as a normal map.
 *
 * Drawn as a height field and differentiated, because that is what gives a
 * groove two walls that slope opposite ways.
 */
function buildPanelDetail(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);

  for (const line of SHUTLINES) {
    for (const view of line.view === 'side' ? ['sideL', 'sideR'] as const : ['top'] as const) {
      const v = new View(g, view, size);
      v.line(line.path, '#5e5e5e', Math.max(2, size / 400) / v.scale);
      v.line(line.path, '#3a3a3a', Math.max(1, size / 900) / v.scale);
      if (!line.fasteners) continue;
      // Quarter-turn fasteners at 100mm, a centimetre in from the edge.
      for (let i = 1; i < line.path.length; i++) {
        const [a0, b0] = line.path[i - 1];
        const [a1, b1] = line.path[i];
        const len = Math.hypot(a1 - a0, b1 - b0);
        for (let d = 0.05; d < len; d += 0.1) {
          const k = d / len;
          const [x, y] = v.at(a0 + (a1 - a0) * k - 0.014, b0 + (b1 - b0) * k - 0.014);
          g.fillStyle = '#6a6a6a';
          g.beginPath();
          g.arc(x, y, Math.max(1, size / 640), 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  const src = g.getImageData(0, 0, size, size).data;
  const out = new ImageData(size, size);
  const h = (x: number, y: number): number => src[
    ((y < 0 ? 0 : y >= size ? size - 1 : y) * size + (x < 0 ? 0 : x >= size ? size - 1 : x)) * 4] / 255;
  const STRENGTH = 6.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * STRENGTH;
      const dy = (h(x, y + 1) - h(x, y - 1)) * STRENGTH;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * size + x) * 4;
      out.data[o] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out.data[o + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out.data[o + 2] = Math.round((1 / len) * 0.5 * 255 + 127.5);
      out.data[o + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const panelDetails = new Map<number, THREE.CanvasTexture>();

/**
 * The panel-line map, shared by every car on the grid.
 *
 * Cached on size alone, because shutlines are a property of a Formula 1 car and
 * not of a team's paint. Twenty cars share one texture.
 */
export function panelDetailMap(size: number): THREE.CanvasTexture {
  let tex = panelDetails.get(size);
  if (!tex) {
    tex = buildPanelDetail(size);
    panelDetails.set(size, tex);
  }
  return tex;
}

const SWATCH_COLS = 9;
const SWATCH_ROWS = 2;

export type SwatchName =
  | 'body' | 'accent' | 'carbon' | 'wingpaint' | 'trim' | 'halo' | 'rim' | 'tyre'
  | 'glass' | 'light' | 'helmet' | 'suit' | 'glove' | 'dark' | 'plank';

const SWATCH_ORDER: SwatchName[] = [
  'body', 'accent', 'carbon', 'wingpaint', 'trim', 'halo',
  'rim', 'tyre', 'glass', 'light', 'helmet', 'suit',
  'glove', 'dark', 'plank',
];

function swatchRect(name: SwatchName): Rect {
  const i = SWATCH_ORDER.indexOf(name);
  const col = i % SWATCH_COLS;
  const row = Math.floor(i / SWATCH_COLS);
  const w = (SWATCH_REGION.u1 - SWATCH_REGION.u0) / SWATCH_COLS;
  const h = (SWATCH_REGION.v1 - SWATCH_REGION.v0) / SWATCH_ROWS;
  return {
    u0: SWATCH_REGION.u0 + col * w,
    v0: SWATCH_REGION.v0 + row * h,
    u1: SWATCH_REGION.u0 + (col + 1) * w,
    v1: SWATCH_REGION.v0 + (row + 1) * h,
  };
}

/** UV of the centre of a swatch cell. Used by `setFlatUV`. */
export function swatchUV(name: SwatchName): [number, number] {
  const r = swatchRect(name);
  return [(r.u0 + r.u1) * 0.5, (r.v0 + r.v1) * 0.5];
}

/**
 * The whole cell, in UV.
 *
 * Exported for `probe:halo`, which builds an emissive mask that lights up ONE
 * swatch cell and nothing else, so that the crown of the halo can be found in a
 * finished frame without the probe holding a second copy of where the halo is.
 * It reads the real layout out of this file rather than restating it, which is
 * the same rule `probe:framing` follows for `HALO_PATH`.
 */
export function swatchUVRect(name: SwatchName): Rect {
  return swatchRect(name);
}

/**
 * The same cell in CANVAS PIXELS, at a given atlas size.
 *
 * `Panel`'s own mapping, not a second copy of it: UV v runs from the bottom of
 * the sheet and canvas y from the top, and getting that inversion wrong puts a
 * mask two rows away from what it is supposed to be masking with no symptom
 * except a number that is quietly measuring the wrong object. Exported for
 * `probe:halo`, which paints one cell white on a black copy of the atlas and
 * uses it as an emissive map to find the crown in a finished frame.
 */
export function swatchPixelRect(
  name: SwatchName, size: number,
): { x: number; y: number; w: number; h: number } {
  const r = swatchRect(name);
  return {
    x: r.u0 * size,
    y: (1 - r.v1) * size,
    w: (r.u1 - r.u0) * size,
    h: (r.v1 - r.v0) * size,
  };
}

/**
 * What colour a given team's halo comes out, and how bright that is.
 *
 * The rule is `haloColour` and the luminance is `luminance`; this is the two of
 * them together so that `probe:halo` can print the whole grid without holding a
 * copy of either. A probe that re-implements the rule it is checking measures
 * its own copy — PROJECT.md §3.2 — which is exactly how `probe:activeaero`
 * managed to report four wing solutions on a grid where every car ran one.
 */
export function haloPaintForTeam(colour: number, accent: number): {
  colour: number; luminance: number; bodyLuminance: number;
} {
  const flash = contrastFlash(colour, accent);
  const paint = haloColour(colour, flash);
  return {
    colour: paint,
    luminance: luminance(paint),
    bodyLuminance: luminance(colour),
  };
}

/**
 * The front wing endplate's paint for one team, in Node — issue #8.
 *
 * `haloPaintForTeam`'s sibling and it exists for the same reason: so
 * a harness can print the paint rule for all eleven teams without
 * holding a copy of it. A probe that re-implements the rule it is checking
 * measures its own copy (PROJECT.md §3.2).
 *
 * `carbonLuminance` comes back too, because the question the probe actually
 * asks is not "is this colour bright" but "is it brighter than the carbon it
 * replaces" — a paint darker than the bare part it goes over is not a paint,
 * which is the finding that put Cadillac on its gold accent for the halo.
 */
export function wingPaintForTeam(colour: number, accent: number): {
  colour: number; luminance: number; bodyLuminance: number; carbonLuminance: number;
} {
  const flash = contrastFlash(colour, accent);
  const paint = wingpaintColour(colour, flash);
  return {
    colour: paint,
    luminance: luminance(paint),
    bodyLuminance: luminance(colour),
    carbonLuminance: luminance(WING_CARBON),
  };
}

// ===========================================================================
// Colour helpers
// ===========================================================================

function css(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0');
}

/**
 * Intrinsic size of a dropped-in asset.
 *
 * `naturalWidth` FIRST, and `width` only as a fallback: an `HTMLImageElement`
 * that has never been in the document reports `width` as 0 whatever it decoded,
 * and every image this file draws comes from `BrandAssets` and has never been
 * in the document. An `ImageBitmap` has no `naturalWidth` at all and carries
 * `width`, which is the other half of why both are read.
 *
 * The 1:1 fallback covers an SVG with no intrinsic size — `<svg>` with a
 * viewBox and no width/height attribute, which is what most icon exporters
 * produce. Chrome reports naturalWidth 0 for it, and a square is the least
 * wrong guess for a badge.
 */
function imageWidth(img: BrandImage): number {
  const el = img as HTMLImageElement;
  return el.naturalWidth || (img.width as number) || 1;
}

function imageHeight(img: BrandImage): number {
  const el = img as HTMLImageElement;
  return el.naturalHeight || (img.height as number) || 1;
}

function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function pack(r: number, g: number, b: number): number {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/** Blends toward white for t > 0 and toward black for t < 0. */
function shade(hex: number, t: number): number {
  const [r, g, b] = rgb(hex);
  const target = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return pack(r + (target - r) * k, g + (target - g) * k, b + (target - b) * k);
}

function luminance(hex: number): number {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** White or near-black, whichever will actually be legible on the background. */
function readable(hex: number): string {
  return luminance(hex) > 0.45 ? '#0b0e13' : '#f4f7fa';
}

/**
 * The race suit's colour: the team's body colour, darkened.
 *
 * Exported because two modules paint the same driver. The shared shell puts it
 * on the `suit` swatch for the whole field; `buildCockpit` needs the same value
 * as a plain colour for the articulated arms it draws for the one car the
 * onboard camera is inside, and those two arms are in the same place.
 */
export function suitColour(bodyColour: number): number {
  return shade(bodyColour, -0.4);
}

/**
 * Picks the colour used for graphics that must contrast with the base coat.
 *
 * A few teams pair two dark colours or two light ones, and a nose flash that is
 * invisible against the body it sits on is worse than no flash at all.
 */
function contrastFlash(colour: number, accent: number): number {
  const dl = Math.abs(luminance(colour) - luminance(accent));
  if (dl > 0.16) return accent;
  return shade(accent, luminance(colour) > 0.4 ? -0.55 : 0.6);
}

/**
 * The floor under the halo's paint, and where it comes from.
 *
 * NOT A TASTE JUDGEMENT AND NOT A TOLERANCE. The hardware black this paint
 * replaces is `0x1e222a`, whose relative luminance is **0.132**. A "paint"
 * darker than the bare part it is painted over is not a paint — it is the same
 * near-black under a different name, and the whole defect in issue #34 is that
 * near-black arc having no silhouette. So the floor is the hardware's own
 * luminance with a small margin: below it, the team's colour cannot do the job
 * the reference frames show it doing and the accent is used instead.
 *
 * On the real 2026 grid this moves exactly ONE car of eleven. Body luminance:
 * Mercedes 0.776, Haas 0.732, Williams 0.706, McLaren 0.571, Racing Bulls
 * 0.567, Alpine 0.518, Aston Martin 0.489, Red Bull 0.418, Ferrari 0.206, Audi
 * 0.198 — all above. Cadillac's `0x1c1c28` is **0.113**, and it takes its own
 * gold accent, which is what a black-and-gold car's halo is anyway.
 */
const HALO_LUMA_FLOOR = 0.15;

/**
 * The near-black every unpainted fitting on the car is, in one place.
 *
 * It was a literal in `case 'trim'` and it is now named because the halo's
 * fairing, its pillar and its mounts all have to be exactly it — and because
 * `?haloUnpainted=1` has to be able to give the crown the same value, which is
 * the only way to measure the defect this file just fixed.
 */
const TRIM_HARDWARE = 0x1e222a;

/**
 * `?haloUnpainted=1` — re-introduces issue #34 on purpose.
 *
 * PROJECT.md §3.2: a probe a broken feature passes is worse than no probe, and
 * the only honest way to know this one can go red is to put the defect back.
 * With this set the `halo` swatch returns the hardware black the crown used to
 * take from `trim`, in colour AND in surface (see `surfaceFor`), so the frame
 * it draws is the frame `main` drew before this change — same geometry, same
 * UVs, one texel of the atlas filled differently. `probe:halo` measures both
 * arms and the separation between them is where its bound comes from.
 *
 * A query parameter rather than an env var because the thing being measured is
 * a rendered frame in a real browser, and `main.ts` already reads five of these
 * (`circuit`, `session`, `quality`, `wet`, `introslow`). Guarded for Node,
 * where `probe:carrig` and `audit:car` import this module with no `location`.
 */
const UNPAINTED_HALO = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('haloUnpainted') === '1';

/**
 * The halo's paint — issue #34.
 *
 * **Both reference frames paint it in the team's own colour**, and this rule is
 * read straight off them rather than invented. `reference/target/76.png` is the
 * Zandvoort onboard the user called *"the best image"*: a Mercedes whose body
 * is `0x27f4d2` teal in this roster, with the crown of the hoop that same teal
 * the whole way round the arc. `reference/target/90.png` is the Bahrain night
 * frame: an Aston Martin whose body is `0x229971` green, with the halo in that
 * green. In both, the painted colour is the BODY colour — so that is what this
 * returns, and the accent is a fallback for a car too dark to carry it.
 *
 * WHY THIS IS NOT THE `trim` SWATCH, which is where the halo used to be. That
 * swatch is shared with the painted suspension, and the note on `case 'trim'`
 * below records what happened when it was driven from the design's own trim
 * colour: an ivory trim turned every wishbone into a white rod. The halo is one
 * object of a known size in a known place, so it can carry a whole team colour
 * where a scatter of 20mm rods across the front of the car cannot. Splitting it
 * out is what lets the halo be painted WITHOUT the suspension being painted,
 * and it is the reason #34 was left for a pass that owned this file.
 */
function haloColour(body: number, flash: number): number {
  if (luminance(body) >= HALO_LUMA_FLOOR) return body;
  if (luminance(flash) >= HALO_LUMA_FLOOR) return flash;
  // Both dark. Lift the body rather than invent a third colour: a car with two
  // near-black colours still has to have a hoop somebody can see.
  return shade(body, 0.5);
}

/**
 * `?wingUnpainted=1` — re-introduces issue #8 on purpose.
 *
 * The sibling of `?haloUnpainted=1` above and it exists for the same reason:
 * with this set the `wingpaint` swatch returns the carbon the endplate used to
 * take, in colour AND in surface, so the frame it draws is the frame `main`
 * drew before this change — same geometry, same UVs, one texel of the atlas
 * filled differently. Nothing measures it any more: the old car's wing was the only part that used it.
 */
const UNPAINTED_WING = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('wingUnpainted') === '1';

/**
 * The floor a front wing endplate's paint has to clear, as relative luminance.
 *
 * ITS OWN CONSTANT AT THE SAME VALUE AS THE HALO'S, deliberately. The two rules
 * answer the same question — "is this team colour light enough to be a paint
 * over near-black carbon" — and they are the same number today because the part
 * being covered is the same darkness. They are two constants rather than one so
 * that a decision about the halo cannot silently repaint the front wing: #34's
 * open question in §7 is whether to raise its floor to push Ferrari and Audi
 * onto their accents, and that is a question about a 1.4m hoop next to the
 * driver's head, not about a 660mm plate at the front axle.
 */
const WINGPAINT_LUMA_FLOOR = 0.15;

/**
 * The unpainted carbon of the wing, in one place.
 *
 * Named for the same reason `TRIM_HARDWARE` is: `?wingUnpainted=1` has to be
 * able to hand the endplate exactly the value it used to take from `carbon`,
 * and a literal repeated in two `case` arms is a literal that drifts.
 */
const WING_CARBON = 0x0f1115;

/**
 * The front wing endplate's paint — issue #8.
 *
 * WHAT THE ISSUE ACTUALLY SAYS, because the obvious reading of "the front wing
 * reads heavy" is that it is too big and it is not: *"Dimensions are
 * regulation-correct and measured against Appendix 1 — 1950mm span, 689mm
 * chord, against a 1024mm rear wing assembly. The problem is mass, not size:
 * three of four elements plus a 660x410mm endplate each side are near-black, so
 * from above it is the largest dark object on the car. Painting the top flap
 * helped. The honest fix is livery on the endplate outer face."* So no vertex
 * moves here, exactly as none moved for the halo.
 *
 * READ OFF THE REFERENCE RATHER THAN CHOSEN, and the frame is
 * `reference/target/90.png` — the Bahrain night still whose Aston Martin front
 * wing fills the bottom-left corner at 660x244 pixels. Enlarged 7x around the
 * left endplate it settles the same three questions `76.png` settled for the
 * halo:
 *
 *   (a) the paint is the TEAM'S OWN COLOUR — the plate carries the car's green
 *       with a white wordmark on it, not a third colour;
 *   (b) it covers the OUTER FACE ONLY. The frame looks down on the wing from
 *       above and inboard, so what it shows of the left plate is its INNER
 *       face, and that face is bare near-black carbon over its whole area;
 *   (c) the footplate, the flick, the strakes and the three lower ELEMENTS are
 *       not painted by this. They are separate parts on `carbon` and they stay
 *       there — the issue names the endplate and only the endplate.
 *
 * The accent fallback is the halo's, for the same reason: a team whose body
 * colour is darker than the carbon it is covering has not been given a paint,
 * it has been given a slightly different black.
 */
function wingpaintColour(body: number, flash: number): number {
  if (luminance(body) >= WINGPAINT_LUMA_FLOOR) return body;
  if (luminance(flash) >= WINGPAINT_LUMA_FLOOR) return flash;
  return shade(body, 0.5);
}

// ===========================================================================
// Surface treatments
// ===========================================================================

/**
 * Draws a carbon-fibre twill into a rectangle.
 *
 * Bare carbon is the second most common surface on a modern car after paint —
 * the floor, the diffuser, the wishbones, the wing pylons, the underside of the
 * nose — and it is not "dark grey". It is a 2x2 twill whose tows run at forty
 * five degrees and alternate direction every cell, so it catches light in two
 * distinct directions and shimmers as the car turns. Painting it flat grey is
 * what makes a procedural car's floor look like a sheet of plastic.
 *
 * The weave is drawn small enough that at any real viewing distance it reads as
 * a subtle directional sheen rather than as a checkerboard, which is exactly
 * what it does on the real thing.
 */
function carbonFill(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  base: string, cell: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);

  const c = Math.max(2, cell);
  const cols = Math.ceil(w / c) + 1;
  const rows = Math.ceil(h / c) + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      // 2x2 twill: the tow direction flips on a diagonal, which is what gives
      // carbon its characteristic interlocked-square look.
      const warp = ((i + j) & 2) === 0;
      const px = x + i * c;
      const py = y + j * c;
      ctx.fillStyle = warp ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.30)';
      if (warp) ctx.fillRect(px, py, c, c * 0.5);
      else ctx.fillRect(px, py, c * 0.5, c);
    }
  }
  ctx.restore();
}

let carbonTex: { map: THREE.CanvasTexture; surface: THREE.CanvasTexture } | null = null;

/**
 * A standalone tiling carbon weave, for parts that are not on the livery atlas.
 *
 * The cockpit is the obvious customer. It is the surface closest to the camera
 * in the view the game is mostly played from, so it is the one place where a
 * flat dark grey is not merely dull but actually reads as a bug — at half a
 * metre the eye expects to resolve the weave and gets a painted board instead.
 *
 * Shared by every car that has one, which is one car.
 */
export function buildCarbonTexture(): { map: THREE.CanvasTexture; surface: THREE.CanvasTexture } {
  if (carbonTex) return carbonTex;
  const size = 256;

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  // Eight cells across the tile. Any more and the weave aliases into grey at
  // the distances this is actually seen from.
  carbonFill(ctx, 0, 0, size, size, '#15171c', size / 8);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  // The weave is also a roughness pattern, not just a colour one: the resin
  // sits in the troughs between tows and pools glossier there. Reusing the same
  // twill for both is what makes it catch light in two directions.
  const s = document.createElement('canvas');
  s.width = s.height = size;
  const sctx = s.getContext('2d')!;
  // roughness 0.33, metalness 0.02 — the same Fresnel floor `buildSurfaceMap`
  // uses for lacquered carbon. It was 5, which is not a material: dry laminate
  // and the resin over it are both dielectrics, and the difference between them
  // is gloss, which is the green channel's job and not the blue one's.
  sctx.fillStyle = 'rgb(0,84,5)';
  sctx.fillRect(0, 0, size, size);
  carbonFill(sctx, 0, 0, size, size, 'rgb(0,84,5)', size / 8);
  const surface = new THREE.CanvasTexture(s);
  surface.colorSpace = THREE.NoColorSpace;
  surface.wrapS = surface.wrapT = THREE.RepeatWrapping;
  surface.anisotropy = 4;
  surface.needsUpdate = true;

  carbonTex = { map, surface };
  return carbonTex;
}

/**
 * The sponsor set.
 *
 * A real car is covered in them, and their absence is one of the loudest tells
 * that a livery is generated: a car painted in two clean colours with nothing
 * written on it reads as a concept render, not as something that goes racing.
 * These are invented names — the point is the visual rhythm of small blocks of
 * type at varying weights and sizes, not the words.
 */
export const SPONSORS = [
  'VERTIGO', 'GOLDMINE', 'DATA·AUDIT', 'PROLINE', 'HAZEDTIFY',
  'MAXPOWER', 'WAVELESS', 'NEBULA', 'ARALDI', 'LUMINARE',
] as const;

/**
 * The names painted on this car.
 *
 * A design may carry its own set — which is where the sponsorship system will
 * plug in, largest deal first — and falls back to the house set otherwise. THE
 * SET IS AND STAYS FICTIONAL. A sponsor's name down the side of a car at 115mm
 * is a reproduced wordmark, which is exactly the thing `docs/CAREER_MODE.md`
 * section 0 rules out, and it is ruled out whether the team wearing it is real
 * or not.
 */
function sponsorSet(d: LiveryDesign): readonly string[] {
  return d.sponsors && d.sponsors.length > 0 ? d.sponsors : SPONSORS;
}

// ===========================================================================
// Asset slot overrides
// ===========================================================================

/**
 * What `public/brand/<team-id>/` has for this car, if anything.
 *
 * ALL THREE FIELDS ARE NULL ON EVERY BUILD THAT SHIPS, which is the property
 * the whole exercise turns on. `brandImage` returns null for a slot with no
 * file, and every use of these below is a branch that is then not taken — never
 * a different code path, never a different constant, never a reordered draw. So
 * a car with no artwork on disk is painted by exactly the instruction sequence
 * that painted it before this existed, and `probe:assets` §3 sha256s that claim
 * rather than restating it.
 *
 * `spec.team` absent short-circuits the lookup entirely, so the six probes and
 * two audit harnesses that build a car without a team id do not even ask.
 */
interface BrandOverrides {
  /** Replaces the generated `MARK_DEVICES` badge on the deck and the flanks. */
  badge: BrandImage | null;
  /** Replaces the title sponsor's wordmark on the sidepod. */
  sponsor: BrandImage | null;
  /** A whole replacement atlas — a community livery, drawn over the panels. */
  livery: BrandImage | null;
}

const NO_BRAND: BrandOverrides = { badge: null, sponsor: null, livery: null };

function brandFor(spec: LiverySpec): BrandOverrides {
  if (!spec.team) return NO_BRAND;
  const badge = brandImage(spec.team, 'badge');
  const sponsor = brandImage(spec.team, 'sponsor');
  const livery = brandImage(spec.team, 'livery');
  if (!badge && !sponsor && !livery) return NO_BRAND;
  return { badge, sponsor, livery };
}

// ===========================================================================
// Canvas plumbing
// ===========================================================================

/** The helmet's rectangle, in (longitude, latitude) 0..1. Text sizes in metres. */
class Panel {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;

  constructor(
    readonly ctx: CanvasRenderingContext2D, rect: Rect, size: number,
    readonly lengthM = 1, readonly girthM = 1,
  ) {
    this.x = rect.u0 * size;
    this.y = (1 - rect.v1) * size;
    this.w = (rect.u1 - rect.u0) * size;
    this.h = (rect.v1 - rect.v0) * size;
  }

  fill(colour: string): void {
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(this.x, this.y, this.w, this.h);
  }

  band(l0: number, l1: number, g0: number, g1: number, colour: string): void {
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(
      this.x + l0 * this.w, this.y + g0 * this.h, (l1 - l0) * this.w, (g1 - g0) * this.h,
    );
  }

  poly(points: readonly [number, number][], colour: string): void {
    this.ctx.fillStyle = colour;
    this.ctx.beginPath();
    for (const [l, g] of points) this.ctx.lineTo(this.x + l * this.w, this.y + g * this.h);
    this.ctx.fill();
  }

  shadeBand(l0: number, l1: number, g0: number, g1: number, strength: number): void {
    const y0 = this.y + g0 * this.h;
    const y1 = this.y + g1 * this.h;
    const grad = this.ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(this.x + l0 * this.w, Math.min(y0, y1), (l1 - l0) * this.w, Math.abs(y1 - y0));
  }

  text(l: number, g: number, str: string, o: TextStyle): void {
    const px = this.h / this.girthM;
    stampText(this.ctx, str, this.x + l * this.w, this.y + g * this.h, o.heightM * px,
      { ...o, squash: this.w / this.lengthM / px });
  }
}

interface TextStyle {
  /** Cap height on the car, metres. */
  heightM: number;
  colour: string;
  weight?: number;
  slant?: number;
  outline?: string;
  tracking?: number;
  /** Never wider than this, metres. */
  maxM?: number;
  /** Radians, counter-clockwise as seen. */
  turn?: number;
}

function stampText(
  c: CanvasRenderingContext2D, str: string, x: number, y: number, px: number,
  o: TextStyle & { squash?: number; maxPx?: number },
): void {
  c.save();
  c.translate(x, y);
  if (o.turn) c.rotate(-o.turn);
  c.scale(o.squash ?? 1, 1);
  // A forward lean is most of what makes racing numerals look like racing numerals.
  if (o.slant) c.transform(1, 0, -o.slant, 1, 0, 0);
  // `px` is a cap height and a font's size is not: caps are 0.72 of it.
  const font = Math.max(3, px / 0.72);
  c.font = `${o.weight ?? 800} ${font}px Archivo, "Arial Black", Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (o.tracking) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${o.tracking * font}px`;
  if (o.maxPx) {
    const w = c.measureText(str).width;
    if (w > o.maxPx) c.scale(o.maxPx / w, o.maxPx / w);
  }
  if (o.outline) {
    c.lineWidth = Math.max(1.2, font * 0.085);
    c.strokeStyle = o.outline;
    c.lineJoin = 'round';
    c.strokeText(str, 0, font * 0.04);
  }
  c.fillStyle = o.colour;
  c.fillText(str, 0, font * 0.04);
  c.restore();
}

/**
 * One view of the car, drawn on in metres.
 *
 * `(a, b)` is (x, z) from either side, (x, y) from above, and (across, back) on
 * the rear wing. Everything reads the right way up in its own view, so nothing
 * that draws on a flank needs to know which flank it is.
 */
class View {
  /** Canvas pixels per metre. */
  readonly scale: number;

  constructor(
    readonly ctx: CanvasRenderingContext2D, readonly name: ViewName, readonly size: number,
  ) {
    this.scale = viewScale(name) * size;
  }

  at(a: number, b: number): [number, number] {
    const [u, v] = viewUV(this.name, a, b);
    return [u * this.size, (1 - v) * this.size];
  }

  /** Runs `draw` with the canvas clipped to this view, so nothing spills into the next. */
  clip(draw: () => void): void {
    const r = VIEW[this.name];
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(r.u0 * this.size, (1 - r.v1) * this.size, (r.u1 - r.u0) * this.size, (r.v1 - r.v0) * this.size);
    c.clip();
    draw();
    c.restore();
  }

  fill(colour: string): void {
    const r = VIEW[this.name];
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(r.u0 * this.size, (1 - r.v1) * this.size, (r.u1 - r.u0) * this.size, (r.v1 - r.v0) * this.size);
  }

  /** The path through these points, rounded at each corner unless `hard`. */
  private trace(points: readonly [number, number][], hard: boolean): void {
    const c = this.ctx;
    const p = points.map(([a, b]) => this.at(a, b));
    c.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      if (hard) { c.lineTo(p[i][0], p[i][1]); continue; }
      const mid = i === p.length - 2 ? p[i + 1] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2];
      c.quadraticCurveTo(p[i][0], p[i][1], mid[0], mid[1]);
    }
    if (hard || p.length === 2) c.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
  }

  poly(points: readonly [number, number][], colour: string): void {
    this.ctx.fillStyle = colour;
    this.ctx.beginPath();
    this.trace(points, true);
    this.ctx.fill();
  }

  box(a0: number, a1: number, b0: number, b1: number, colour: string): void {
    this.poly([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], colour);
  }

  /** Fills from a smooth edge out to the corners given in `round`. */
  region(edge: readonly [number, number][], round: readonly [number, number][], colour: string | CanvasPattern): void {
    const c = this.ctx;
    c.fillStyle = colour;
    c.beginPath();
    this.trace(edge, false);
    for (const [a, b] of round) c.lineTo(...this.at(a, b));
    c.fill();
  }

  /** `widthM` thick, moved `offM` up (or left, from above). */
  line(points: readonly [number, number][], colour: string, widthM: number, offM = 0): void {
    const c = this.ctx;
    c.strokeStyle = colour;
    c.lineWidth = Math.max(0.8, widthM * this.scale);
    c.lineCap = 'butt';
    c.lineJoin = 'round';
    c.beginPath();
    this.trace(offM ? points.map(([a, b]) => [a, b + offM] as [number, number]) : points, false);
    c.stroke();
  }

  text(a: number, b: number, str: string, o: TextStyle): void {
    stampText(this.ctx, str, ...this.at(a, b), o.heightM * this.scale,
      { ...o, maxPx: o.maxM ? o.maxM * this.scale : undefined });
  }

  mark(a: number, b: number, device: number, diameterM: number, ground: string, accent: string): void {
    this.ctx.save();
    this.ctx.translate(...this.at(a, b));
    drawMark(this.ctx, 0, 0, diameterM * this.scale, device, ground, accent);
    this.ctx.restore();
  }

  /** A supplied image, fitted inside a box in metres and never stretched. */
  image(a: number, b: number, img: BrandImage, wM: number, hM: number): void {
    const w = imageWidth(img);
    const h = imageHeight(img);
    if (w <= 0 || h <= 0) return;
    const k = Math.min(wM / w, hM / h) * this.scale;
    const [x, y] = this.at(a, b);
    this.ctx.drawImage(img, x - w * k / 2, y - h * k / 2, w * k, h * k);
  }
}

// ===========================================================================
// The pattern families
// ===========================================================================

type Line = readonly [number, number][];

/** The colours a family arranges, already resolved against each other. */
interface Paints {
  main: string;
  /** The dark field: the team's accent if that is dark, else its own colour nearly black. */
  deep: string;
  accent: string;
  /** The hairline between fields. */
  trim: string;
  /** Legible on `main`. */
  ink: string;
}

/** Where the paint stops and bare laminate starts, along the flank. */
const SILL: Line = [
  [3.2, 0.10], [1.55, 0.33], [0.95, 0.33], [0.30, 0.27], [-0.60, 0.25], [-1.50, 0.28], [-2.70, 0.33],
];

/**
 * An arrangement of colour, drawn once from the side and once from above.
 *
 * WHAT IS AND IS NOT IN HERE. A family owns the arrangement and nothing else:
 * numbers, code, sponsors, marks and shading are the same for every car and live
 * in `paintCar`. The two views have to agree where they meet, which is along the
 * shoulder of the sidepod and the crown of the nose.
 */
interface FamilyPainter {
  side(v: View, c: Paints): void;
  top(v: View, c: Paints): void;
}

/** Both sides of the centreline. */
const both = (draw: (s: 1 | -1) => void): void => { draw(1); draw(-1); };

/** The bolt's edge: low along the nose and the pod, then up over the engine cover. */
const BOLT_EDGE: Line = [
  [3.2, 0.10], [1.55, 0.36], [0.95, 0.375], [0.10, 0.405], [-0.55, 0.475], [-0.86, 0.585], [-1.10, 0.75], [-1.28, 1.12],
];
const BOLT_DECK: Line = [[-0.30, 0.95], [-0.46, 0.62], [-0.70, 0.42], [-1.02, 0.24], [-1.20, 0]];

const FAMILIES: Record<LiveryFamilyId, FamilyPainter> = {
  /** BOLT: colour above, dark below, one line sweeping from the nose up over the engine cover. */
  bolt: {
    side(v, c) {
      v.region(BOLT_EDGE, [[-2.7, 1.12], [-2.7, 0], [3.2, 0]], c.deep);
      v.line(BOLT_EDGE, c.trim, 0.022);
      v.line(BOLT_EDGE.map(([x, z]) => [x - 0.03, z - 0.030]), c.accent, 0.013);
    },
    top(v, c) {
      both((s) => {
        const edge = BOLT_DECK.map(([x, y]) => [x, y * s] as [number, number]);
        v.region(edge, [[-2.7, 0], [-2.7, s]], c.deep);
        v.line(edge, c.trim, 0.022);
        v.line(edge.map(([x, y]) => [x - 0.036, y]), c.accent, 0.013);
      });
      // The blade down the nose.
      v.poly([[3.2, 0.028], [1.9, 0.092], [1.12, 0.185], [1.12, -0.185], [1.9, -0.092], [3.2, -0.028]], c.deep);
      both((s) => v.line([[3.2, 0.030 * s], [1.9, 0.097 * s], [1.12, 0.190 * s]], c.trim, 0.012));
    },
  },

  /** STRIPE: twin stripes nose to tail, and one along the shoulder of the pod. */
  stripe: {
    side(v, c) {
      const shoulder: Line = [[3.2, 0.14], [2.2, 0.30], [1.4, 0.42], [0.9, 0.45], [0, 0.42], [-1.0, 0.36], [-2.7, 0.42]];
      v.line(shoulder, c.trim, 0.105);
      v.line(shoulder, c.accent, 0.080);
      // The deck pair, where the engine cover turns over and shows them from the side.
      v.box(-1.95, -0.30, 0.90, 1.0, c.accent);
    },
    top(v, c) {
      both((s) => {
        v.box(-2.7, 3.2, 0.030 * s, 0.148 * s, c.trim);
        v.box(-2.7, 3.2, 0.042 * s, 0.136 * s, c.accent);
      });
    },
  },

  /** CHEVRON: four of them pointing down the flank. */
  chevron: {
    side(v, c) {
      for (let i = 0; i < 4; i++) {
        const x = 0.62 - i * 0.40;
        v.poly([
          [x, 0.46], [x - 0.20, 0.80], [x - 0.36, 0.80], [x - 0.16, 0.46], [x - 0.36, 0.12], [x - 0.20, 0.12],
        ], i % 2 === 0 ? c.accent : c.trim);
      }
      v.box(2.62, 3.2, 0, 0.5, c.accent);
      v.box(2.59, 2.62, 0, 0.5, c.trim);
    },
    top(v, c) {
      v.box(2.62, 3.2, -0.3, 0.3, c.accent);
      v.box(2.59, 2.62, -0.3, 0.3, c.trim);
      for (let i = 0; i < 4; i++) {
        const x = -0.62 - i * 0.40;
        both((s) => v.poly([[x, 0], [x - 0.18, 0.5 * s], [x - 0.34, 0.5 * s], [x - 0.16, 0]], i % 2 === 0 ? c.accent : c.trim));
      }
    },
  },

  /** WAVE: a curve that rises off the floor and breaks over the engine cover. */
  wave: {
    side(v, c) {
      const crest: Line = [[1.5, 0.20], [0.7, 0.30], [0.1, 0.40], [-0.45, 0.60], [-0.95, 0.80], [-1.6, 0.86], [-2.7, 0.84]];
      const trough: Line = crest.map(([x, z]) => [x, z - 0.20]);
      v.region(crest, [[-2.7, 0], [1.5, 0]], c.accent);
      v.line(crest, c.trim, 0.024);
      v.region(trough, [[-2.7, 0], [1.5, 0]], c.deep);
    },
    top(v, c) {
      both((s) => {
        const edge: Line = [[-0.05, 0.95 * s], [-0.32, 0.60 * s], [-0.70, 0.30 * s], [-1.55, 0.02 * s], [-2.7, 0]];
        v.region(edge, [[-2.7, s]], c.accent);
        v.line(edge, c.trim, 0.024);
      });
    },
  },

  /** SPLIT: one hard diagonal, leaning the way the car is going. */
  split: {
    side(v, c) {
      v.poly([[0.32, 0], [-0.44, 1.12], [-2.7, 1.12], [-2.7, 0]], c.accent);
      v.line([[0.32, 0], [-0.44, 1.12]], c.trim, 0.035);
    },
    top(v, c) {
      both((s) => {
        const edge: Line = [[-0.06, s], [-0.10, 0.44 * s], [-0.33, 0.06 * s], [-0.35, 0]];
        v.region(edge, [[-2.7, 0], [-2.7, s]], c.accent);
        v.line(edge, c.trim, 0.035);
      });
    },
  },

  /** HALO: one band on the car's highest line and nothing else. The quiet one. */
  halo: {
    side(v, c) {
      const high: Line = [[3.2, 0.17], [2.8, 0.25], [2.2, 0.40], [1.4, 0.53], [0.9, 0.555], [0.2, 0.545], [-0.4, 0.46], [-1.2, 0.36], [-2.7, 0.36]];
      v.line(high, c.accent, 0.050);
      v.line(high, c.trim, 0.011, -0.031);
    },
    top(v, c) {
      v.box(3.0, 3.2, -0.3, 0.3, c.accent);
      v.box(-2.7, -0.25, -0.030, 0.030, c.accent);
    },
  },
};

/**
 * The whole car: base, laminate, the family's graphic, then everything a
 * scrutineer or a sponsor insists on.
 */
function paintCar(
  ctx: CanvasRenderingContext2D, spec: LiverySpec, size: number, flash: number,
  d: LiveryDesign, brand: BrandOverrides,
): void {
  const light = luminance(spec.colour) > 0.45;
  // Near-black with a breath of the body colour in it, as on the film's cars.
  const deep = d.deep ?? (luminance(spec.accent) < 0.16
    ? shade(spec.accent, -0.2)
    : shade(spec.colour, light ? -0.93 : -0.88));
  // The default trim is a hardware grey, which between two dark fields is no line at all.
  const trim = d.trim === DEFAULT_LIVERY_DESIGN.trim ? 0xeef1f4 : d.trim;
  const c: Paints = {
    main: css(spec.colour), deep: css(deep), accent: css(flash), trim: css(trim), ink: readable(spec.colour),
  };
  const onDeep = readable(deep);
  const num = String(spec.number);
  const names = sponsorSet(d);
  // Six places in order of size. A team's own names go where the team put them.
  const sponsor = (i: number): string => (d.sponsors ? names[i % names.length] : names[(spec.number + i * 3) % names.length]);
  // Only the default is guaranteed to put a number on a plain ground.
  const outline = d.family === 'bolt' ? undefined : light ? '#f4f7fa' : '#0b0e13';
  const tailInk = d.family === 'bolt' ? onDeep : c.ink;

  for (const name of ['sideL', 'sideR'] as const) {
    const v = new View(ctx, name, size);
    v.clip(() => {
      v.fill(c.main);
      FAMILIES[d.family].side(v, c);
      if (d.family !== 'bolt') {
        v.region(SILL, [[-2.7, 0], [3.2, 0]], '#101216');
        v.line(SILL, c.trim, 0.008);
      }
      if (brand.livery) return;

      // Sizes and places are the film car's. The title sponsor has the sidepod:
      // the one place a trackside camera reads.
      const low = d.family === 'bolt' ? onDeep : '#e8ecf0';
      if (!brand.sponsor) v.text(0.33, 0.502, sponsor(0), { heightM: 0.118, colour: c.ink, weight: 900, slant: 0.18, maxM: 1.02, outline });
      // Engine cover.
      v.text(-0.40, 0.835, sponsor(1), { heightM: 0.085, colour: c.ink, weight: 900, slant: 0.14, maxM: 0.50, outline });
      v.text(-1.42, 0.762, num, { heightM: 0.090, colour: tailInk, weight: 900, slant: 0.16, outline });
      // Lower flank, cockpit side, chassis, nose.
      v.text(-0.62, 0.262, sponsor(3), { heightM: 0.060, colour: low, weight: 800, maxM: 0.62 });
      v.text(0.62, 0.690, sponsor(4), { heightM: 0.026, colour: c.ink, weight: 700, maxM: 0.36 });
      v.text(0.75, 0.300, sponsor(5), { heightM: 0.040, colour: d.family === 'bolt' ? css(flash) : low, weight: 800, maxM: 0.42 });
      v.text(1.42, 0.505, sponsor(2), { heightM: 0.052, colour: c.ink, weight: 800, maxM: 0.42 });
      v.text(1.98, 0.400, spec.code, { heightM: 0.040, colour: c.ink, weight: 800, maxM: 0.34 });
      // Endplates.
      v.text(2.53, 0.255, num, { heightM: 0.090, colour: c.ink, weight: 900, slant: 0.16, outline });
      v.text(2.58, 0.122, sponsor(4), { heightM: 0.050, colour: low, weight: 800, maxM: 0.34 });
      v.text(-2.21, 0.800, sponsor(2), { heightM: 0.060, colour: tailInk, weight: 800, maxM: 0.40 });
      v.text(-2.21, 0.580, sponsor(5), { heightM: 0.034, colour: d.family === 'bolt' ? css(flash) : tailInk, weight: 700, maxM: 0.34 });
      if (d.mark >= 0 && !brand.badge) v.mark(1.02, 0.545, d.mark, 0.10, css(shade(spec.colour, light ? -0.55 : 0.18)), c.accent);

      // Painted-in occlusion under the pod, where nothing but the road lights it.
      const [, y0] = v.at(0, 0.10);
      const [, y1] = v.at(0, 0.34);
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      const [a] = v.at(-2.0, 0);
      const [b] = v.at(1.1, 0);
      ctx.fillRect(Math.min(a, b), y1, Math.abs(b - a), y0 - y1);
    });
  }

  const up = Math.PI / 2;
  const top = new View(ctx, 'top', size);
  top.clip(() => {
    top.fill(c.main);
    FAMILIES[d.family].top(top, c);
    if (brand.livery) return;
    // Read from behind, the way the chase camera and the car following see it.
    const noseInk = d.family === 'bolt' ? onDeep : c.ink;
    top.text(2.22, 0, num, { heightM: 0.150, colour: noseInk, weight: 900, turn: up, outline });
    top.text(1.86, 0, spec.code, { heightM: 0.034, colour: noseInk, weight: 800, maxM: 0.19, turn: up });
    top.text(1.68, 0, sponsor(2), { heightM: 0.028, colour: noseInk, weight: 700, maxM: 0.24, turn: up });
    top.text(2.72, 0, sponsor(0), { heightM: 0.024, colour: c.ink, weight: 700, maxM: 0.14, turn: up });
    both((s) => {
      // On the second element of the front wing, which sweeps back towards the tips:
      // ahead of the brackets, and clear of the flap behind, which would cut the letters.
      top.text(2.768, 0.54 * s, sponsor(0), { heightM: 0.066, colour: c.ink, weight: 900, maxM: 0.58, turn: up + 0.15 * s });
      top.text(0.30, 0.35 * s, sponsor(1), { heightM: 0.044, colour: c.ink, weight: 800, maxM: 0.24, turn: up });
    });
    if (d.mark >= 0 && !brand.badge) top.mark(1.32, 0, d.mark, 0.16, css(shade(spec.colour, light ? -0.55 : 0.18)), c.accent);
  });

  const wing = new View(ctx, 'rearWing', size);
  wing.clip(() => {
    // Main plane, then the flap behind it.
    wing.fill(c.deep);
    if (d.family !== 'bolt') wing.box(-0.5, 0.5, 0, 0.30, c.main);
    wing.text(0, 0.150, sponsor(0), { heightM: 0.105, colour: d.family === 'bolt' ? onDeep : c.ink, weight: 900, slant: 0.16, maxM: 0.80 });
    wing.text(0, 0.395, sponsor(2), { heightM: 0.062, colour: onDeep, weight: 900, maxM: 0.62 });
  });

  const back = new View(ctx, 'wingBack', size);
  back.clip(() => {
    back.fill(c.deep);
    back.text(0, 0.868, (spec.wing || sponsor(0)).toUpperCase(), {
      heightM: 0.082, colour: onDeep, weight: 900, maxM: 0.80, tracking: 0.06,
    });
  });

  // Artwork dropped into `public/brand/<team>/`. A replacement livery is a whole
  // sheet, laid out as `CarSheet` says; the badge and the sponsor go over it, so
  // a downloaded one still carries this team's badge where the game puts badges.
  if (brand.livery) ctx.drawImage(brand.livery, 0, 0, size, size);
  for (const name of ['sideL', 'sideR'] as const) {
    const v = new View(ctx, name, size);
    if (brand.sponsor) v.image(0.27, 0.478, brand.sponsor, 0.66, 0.10);
    if (brand.badge) v.image(1.02, 0.545, brand.badge, 0.12, 0.10);
  }
  if (brand.badge) top.image(1.32, 0, brand.badge, 0.16, 0.16);
}

/**
 * The driver's helmet.
 *
 * None of these is a real driver's design: each is made from the team's own colours plus
 * black and white, and a driver keeps the same one for a whole career.
 *
 * The sheet is laid out as the helmet is seen from above. The crown is the middle, the
 * front is towards l = 1, the driver's left is towards g = 0, and distance from the middle
 * is distance down the shell. So nothing pinches at the crown, which is the part the
 * onboard cameras look at.
 */
function paintHelmet(p: Panel, spec: LiverySpec, flash: number): void {
  let h = (spec.number * 2654435761) >>> 0;
  for (let i = 0; i < spec.code.length; i++) {
    h = (Math.imul(h, 31) + spec.code.charCodeAt(i)) >>> 0;
  }
  const pick = <T>(list: readonly T[], salt: number): T => list[(h >>> salt) % list.length];

  const white = 0xeef1f6;
  const black = 0x14171d;
  const palette = [spec.colour, flash, white, black, shade(spec.colour, 0.45)];
  let base = pick(palette, 0);
  // The mark has to be legible ON the base, which two colours out of the same
  // team palette very often are not.
  let mark = pick(palette, 5);
  if (Math.abs(luminance(mark) - luminance(base)) < 0.22) mark = luminance(base) > 0.5 ? black : white;
  const design = (h >>> 11) % 6;
  // The onboard cameras look straight down on the crown: a colour there, never a plain white dome.
  const beside = (other: number): number =>
    [flash, spec.colour, black].find((x) => Math.abs(luminance(x) - luminance(other)) > 0.22) ?? black;
  if (design === 0 || design === 2 || design === 5) { if (mark === white) mark = beside(base); }
  else if (base === white) base = beside(mark);
  const third = luminance(base) > 0.5 ? black : white;
  const c = p.ctx;
  c.save();
  c.beginPath(); c.rect(p.x, p.y, p.w, p.h); c.clip();
  p.fill(css(base));
  c.translate(p.x, p.y);
  c.scale(p.w, p.h);

  /** A shape and its mirror image across the car: move, then curves of [control, end]. */
  const pair = (colour: number, from: [number, number], ...curves: [number, number, number, number][]): void => {
    c.fillStyle = css(colour);
    for (const s of [1, -1]) {
      c.beginPath(); c.moveTo(from[0], 0.5 + from[1] * s);
      for (const [a, b, x, y] of curves) c.quadraticCurveTo(a, 0.5 + b * s, x, 0.5 + y * s);
      c.fill();
    }
  };
  const ring = (r0: number, r1: number, colour: number, a0 = 0, a1 = Math.PI * 2): void => {
    c.beginPath(); c.arc(0.5, 0.5, r1, a0, a1); c.arc(0.5, 0.5, r0, a1, a0, true); c.closePath();
    c.fillStyle = css(colour); c.fill();
  };
  switch (design) {
    case 0:
      // A stripe from brow to nape, edged.
      c.fillStyle = css(third); c.fillRect(0, 0.376, 1, 0.248);
      c.fillStyle = css(mark); c.fillRect(0, 0.396, 1, 0.208);
      ring(0.34, 0.352, third);
      break;
    case 1:
      // Two blades swept back from the brow round each side.
      pair(mark, [0.80, 0], [0.62, 0.10, 0.10, 0.20], [0.10, 0.34, 0.20, 0.44], [0.55, 0.30, 0.80, 0]);
      pair(third, [0.90, 0.06], [0.66, 0.26, 0.20, 0.44], [0.60, 0.34, 0.90, 0.06]);
      break;
    case 2:
      // A crown of one colour inside a ring.
      ring(0, 0.20, mark); ring(0.215, 0.235, third); ring(0.31, 0.32, mark);
      break;
    case 3:
      // Front one colour and back another, met in a sweep.
      pair(mark, [0.44, 0], [0.52, 0.20, 0.72, 0.5], [0.30, 0.55, 0, 0.5], [0, 0.2, 0, 0], [0.2, 0, 0.44, 0]);
      pair(third, [0.47, 0], [0.55, 0.20, 0.75, 0.5], [0.735, 0.5, 0.72, 0.5], [0.52, 0.20, 0.44, 0], [0.455, 0, 0.47, 0]);
      break;
    case 4:
      // An arrowhead pointing forward, and its echo behind.
      pair(mark, [0.86, 0], [0.60, 0.18, 0.40, 0.42], [0.34, 0.30, 0.52, 0], [0.7, 0, 0.86, 0]);
      pair(third, [0.44, 0], [0.30, 0.16, 0.20, 0.40], [0.14, 0.26, 0.30, 0], [0.38, 0, 0.44, 0]);
      break;
    default:
      // Two rows of chequers round a coloured crown.
      ring(0, 0.18, mark);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, w = Math.PI / 16;
        ring(0.225, 0.262, third, a, a + w); ring(0.262, 0.299, third, a + w, a + w * 2);
      }
      break;
  }
  // The edge trim at the bottom of the shell.
  ring(0.452, 0.72, black);

  /** Lettering that stands upright on the shell, `round` radians from the front, `r` down from the crown. */
  const write = (text: string, round: number, r: number, size: number, ink: number, edge: number | null): void => {
    c.save();
    const ox = Math.cos(round), oy = -Math.sin(round);
    c.translate(0.5 + ox * r, 0.5 + oy * r);
    c.rotate(Math.atan2(-ox, oy));
    c.scale(0.001, 0.001);
    c.font = `800 ${size}px "Titillium Web", "Archivo", Arial, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (edge !== null) { c.lineWidth = size * 0.16; c.lineJoin = 'round'; c.strokeStyle = css(edge); c.strokeText(text, 0, 0); }
    c.fillStyle = css(ink); c.fillText(text, 0, 0);
    c.restore();
  };
  const ink = luminance(base) > 0.5 ? black : white, edge = ink === white ? black : white;
  for (const s of [1, -1]) write(String(spec.number), s * 1.95, 0.30, 92, ink, edge);
  write(spec.code, Math.PI, 0.185, 60, ink, edge);
  c.restore();
}

/** Colour for each flat swatch, derived from the team's three colours. */
function swatchColour(
  name: SwatchName, spec: LiverySpec, flash: number, _d: LiveryDesign,
): number {
  switch (name) {
    case 'body': return spec.colour;
    case 'accent': return flash;
    case 'carbon': return WING_CARBON;
    /**
     * The painted surfaces of the FRONT WING, and nothing else — issue #8.
     *
     * Exactly two things take it, both read off `reference/target/90.png` and
     * both a split rather than a whole part (see `wingpaintColour`):
     *
     *   - the OUTER face of each endplate, the inner face staying carbon;
     *   - the UPPER surface of elements 1-3, the undersides staying carbon.
     *
     * Everything else on the assembly is still `carbon` because the reference
     * shows it as carbon: the footplate, the flick, the strakes, the
     * nose-to-wing fairing and every underside. The diveplane keeps `accent`
     * and element 4 keeps `body`, both of which were already right.
     */
    case 'wingpaint': return UNPAINTED_WING
      ? WING_CARBON
      : wingpaintColour(spec.colour, flash);
    /**
     * DELIBERATELY NOT THE DESIGN'S TRIM COLOUR.
     *
     * This swatch is the painted suspension, the mirror stalks, the brake-duct
     * strut and — since issue #34 — everything about the halo EXCEPT the crown
     * of its hoop. The first version of this work did drive it from the trim
     * colour, which with an ivory trim turned every wishbone and the halo into
     * a white rod and made the front of the car read as a scatter of
     * scaffolding. The trim colour is a hairline. Given a whole structure to
     * colour it stops being one and starts being the loudest thing on the car.
     *
     * So the trim reads where it is supposed to read: as the pinstripe along
     * the edge of a flash, which is exactly the mark that makes a livery look
     * designed. The hardware stays the near-black it has always been.
     *
     * THE HALO WAS THE ONE PART THAT COULD NOT AFFORD THAT, and it took until
     * #34 to separate the two. A wishbone is a 20mm rod seen against the car; a
     * halo is a 1.4m arc seen against the SKY from 600mm away, and near-black
     * against a night sky or a shaded pit straight is no silhouette at all. See
     * `case 'halo'`.
     */
    case 'trim': return TRIM_HARDWARE;
    /**
     * The crown of the halo hoop, and NOTHING else on the car — issue #34.
     *
     * See `haloColour` for where the colour comes from and why the halo is not
     * on `trim` any more. What takes this swatch is the up-facing part of the
     * hoop's section only: the pillar, the pillar root, the two mounts and the
     * hoop's own underside all stay `trim`, because that is what
     * `reference/target/76.png` shows when it is enlarged — a solid painted
     * band across the top of the arc, and black everywhere a driver is looking
     * THROUGH the structure rather than at it. Painting the whole tube would
     * have put a bright bar across the lower half of the onboard picture, which
     * is the complaint §6 records four separate passes fighting.
     */
    case 'halo': return UNPAINTED_HALO
      ? TRIM_HARDWARE
      : haloColour(spec.colour, flash);
    case 'rim': return 0xb4bcc6;
    case 'tyre': return 0x101216;
    case 'glass': return 0x090c13;
    case 'light': return 0xff2408;
    // A helmet in a lifted version of the accent reads as the driver's own
    // rather than as a second piece of bodywork.
    case 'helmet': return shade(flash, luminance(flash) > 0.5 ? -0.3 : 0.4);
    case 'suit': return suitColour(spec.colour);
    case 'glove': return 0x15181e;
    case 'dark': return 0x04050a;
    // Jabroc: beech laminate, and it shows when a car goes over.
    case 'plank': return 0x5a4632;
  }
}

// ===========================================================================
// Texture assembly
// ===========================================================================

const cache = new Map<string, CacheEntry>();

/**
 * One shared surface map PER FINISH, rather than one for the whole grid.
 *
 * How shiny a panel is does not depend on what colour it is — which is why this
 * was a single texture shared by twenty-two cars, and why it stays shared. But
 * it does depend on what the car was painted WITH, and a matte car is a
 * different material from a gloss one rather than a differently coloured one.
 *
 * Three maps instead of one keeps the property that made this cheap: a grid of
 * twenty-four cars costs twenty-four colour textures and at most three surface
 * maps, and in practice one, because only a team that has chosen a finish is
 * anything other than satin.
 */
const surfaces = new Map<string, THREE.Texture>();

/** Roughness of clear-coated paint, per finish. Metalness is 0.02 throughout. */
const FINISH_ROUGHNESS: Record<LiveryFinish, { paint: number; deck: number; helmet: number }> = {
  // Wet-looking: a tight lobe that holds a hard highlight down a flank. Not
  // tighter than 0.21 — see the note on PAINT below about what the probe's sun
  // does to a narrow lobe on a curved panel.
  gloss: { paint: 0.22, deck: 0.28, helmet: 0.18 },
  // The grid standard, and the values this file has always used.
  satin: { paint: 0.30, deck: 0.38, helmet: 0.24 },
  // No highlight at all. The shape does the work, which is the whole appeal.
  matte: { paint: 0.62, deck: 0.66, helmet: 0.44 },
};

/**
 * Green = roughness, blue = metalness, matching three.js's channel convention so
 * one texture can serve as both maps.
 *
 * This is where the matte/gloss split lives. It is identical for every car with
 * the same finish, so the whole grid normally shares one copy of it.
 */
function buildSurfaceMap(size: number, finish: LiveryFinish): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const set = (rough: number, metal: number) =>
    `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;

  // Default: satin, so anything not explicitly covered still behaves.
  ctx.fillStyle = set(0.45, 0.02);
  ctx.fillRect(0, 0, size, size);

  // PAINT IS NOT A METAL, and this is the single line that was making the whole
  // car read as shiny plastic.
  //
  // The metalness channel is not a gloss control. In a metallic-roughness
  // renderer it is a switch between two entirely different materials: at 0 the
  // surface has a coloured diffuse term and a small white specular; at 1 it has
  // NO diffuse term at all and its specular is tinted by the base colour. A
  // value in between is not "slightly shiny paint" — it is a physically
  // impossible half-metal, and what it produces is exactly what was on screen:
  // a body whose colour goes dead in shadow because a quarter of its diffuse
  // has been taken away, and whose highlights carry the paint's own hue at full
  // strength and clip to flat white where the environment probe's sun lands.
  // Every reference photograph of a real car shows the opposite — deep, holding
  // colour in the shade, with a WHITE highlight sitting on top of it.
  //
  // A painted, clear-coated carbon panel is a dielectric with a lacquer over
  // it. Metalness 0.02, which is the Fresnel floor and not a compromise.
  //
  // ROUGHNESS goes UP with it, from 0.21 to 0.30, and that is the other half of
  // the blown-highlight fix. With metalness at 0.26 the specular lobe was being
  // fed a quarter of the base colour's energy as well as the dielectric's own
  // 4 per cent, so it had to be kept narrow to stay dark; at metalness 0.02 the
  // lobe is fed 4 per cent and can afford to be the width a real clear coat's
  // is. The probe's sun is 220x the radiance of its sky (see EnvProbe), and a
  // lobe narrow enough to resolve that disc puts a clipped white blob on every
  // curved panel. 0.30 spreads the same energy over about twice the solid
  // angle, which takes the peak below the point ACES flattens it — and the
  // highlight becomes a bright soft sweep down a flank instead of a hole burnt
  // in the livery.
  const R = FINISH_ROUGHNESS[finish];
  const PAINT = set(R.paint, 0.02);
  // Structural carbon on a race car is CLEAR-COATED, and that is most of the
  // difference between the wings on the reference car and the wings that were
  // here. 0.62 is bare laminate straight out of the autoclave: matte, dusty,
  // the finish on an underbody panel nobody photographs. What is actually on a
  // front wing, a floor edge or an endplate is lacquer over the weave, and it
  // is very nearly as wet-looking as the paint beside it. At 0.62 every one of
  // those parts came out as a flat dark-grey shape with no highlight along any
  // edge — which is precisely how a plastic model of a car looks, and the
  // front wing is now entirely made of them.
  //
  // 0.38 rather than 0.30. Lacquered carbon is glossy, but the floor edge and
  // the sidepod's undercut are long, gently curved, near-horizontal surfaces —
  // exactly the geometry that turns a tight specular lobe into a metre-long
  // streak — and at 0.30 they came out as a blown white bar under the car in
  // every three-quarter shot. Still a world away from the 0.62 that made them
  // read as grey plastic.
  const CARBON = set(0.40, 0.02);

  for (const view of ['sideL', 'sideR', 'top', 'rearWing', 'wingBack'] as const) {
    const v = new View(ctx, view, size);
    v.fill(PAINT);
    // Nearly level, and facing the brightest of the sky over its whole area.
    if (view === 'top') v.box(-2.6, 3.2, -0.12, 0.12, set(R.deck, 0.02));
    if (view === 'sideL' || view === 'sideR') v.box(-2.6, 3.2, 0, 0.12, CARBON);
  }
  // The helmet is the driver's, not the team's: satin whatever the car wears.
  new Panel(ctx, HELMET_RECT, size).fill(set(FINISH_ROUGHNESS.satin.helmet, 0.02));

  /**
   * Roughness and metalness for each flat swatch.
   *
   * METALNESS IS A SWITCH, NOT A DIAL. See the note on PAINT above: a value
   * between 0 and 1 describes a material that does not exist, and the whole
   * table was full of them — painted bodywork at 0.28, the helmet at 0.16, the
   * rain light at 0.05. Each one was quietly deleting that fraction of the
   * surface's diffuse colour and adding it back as a tinted mirror, which is
   * the precise recipe for "reads as shiny plastic". Everything here is now
   * either a dielectric at the Fresnel floor or an honest metal.
   *
   * WHAT IS GENUINELY METAL ON A FORMULA 1 CAR: the halo (titanium), the
   * wheel's centre-lock nut and flange, the brake caliper, the exhaust, and the
   * odd fastener. That is all. The suspension members are AEROFOIL-SECTION
   * CARBON with a painted or lacquered finish, not polished steel — they were
   * at 0.72 metal, which under a blue sky turned every wishbone into a blue
   * mirrored rod and is a good part of why the front of the car looked like a
   * scatter of chrome.
   */
  const surfaceFor: Record<SwatchName, [number, number]> = {
    // Clear-coated paint over laminate. Matches PAINT above; if one moves the
    // other has to, or a flat-swatched panel and a painted one meeting along an
    // edge show a step in gloss right down the car.
    body: [R.paint, 0.02],
    accent: [R.paint - 0.01, 0.02],
    // Clear-coated laminate. See the CARBON constant above.
    carbon: [0.58, 0.02],
    /**
     * The painted outer face of the front wing endplate — issue #8.
     *
     * The same argument as `halo` below: what is drawn is paint over composite,
     * so it takes the body's own paint roughness and the 0.02 Fresnel floor,
     * and a plate meeting the nose reads as the same finish. Under
     * `?wingUnpainted=1` it takes `carbon`'s values instead, so the broken arm
     * differs from the fixed one in COLOUR ALONE and the measurement cannot be
     * picking up a gloss change — which is the trap `probe:halo`'s paired arm
     * documented and repaints the surface map to avoid.
     */
    wingpaint: UNPAINTED_WING ? [0.40, 0.02] : [R.paint, 0.02],
    // Painted carbon suspension and the halo share this swatch.
    //
    // 0.02, NOT 0.10. This entry used to read "the halo is the metal one and it
    // is 30mm of the car; the wishbones are not", and split the difference —
    // which is the exact mistake the paragraph above this table spends fifteen
    // lines forbidding. A half-metal is not a weighted average of two
    // materials, it is a third material that does not exist, and the swatch is
    // shared by an area that is overwhelmingly painted aerofoil-section carbon.
    //
    // It is also the wrong minority to have optimised for. A regulation halo is
    // titanium UNDER a bonded aerodynamic fairing, and on every car on the grid
    // that fairing is painted in the team's colours — so the surface actually
    // being drawn is paint over composite, and 0.02 is right for both users of
    // the swatch rather than a compromise between them.
    trim: [0.42, 0.02],
    /**
     * The painted crown of the halo — issue #34.
     *
     * The paragraph above `trim` already settled what material this is and it
     * did so for the halo specifically: *"a regulation halo is titanium UNDER a
     * bonded aerodynamic fairing, and on every car on the grid that fairing is
     * painted in the team's colours — so the surface actually being drawn is
     * paint over composite"*. So it takes the body's own paint roughness and
     * the same 0.02 Fresnel floor, and a crown meeting the engine cover reads
     * as the same finish rather than as a different one.
     *
     * Under `?haloUnpainted=1` it takes `trim`'s values instead, so the broken
     * arm differs from the fixed one in colour ALONE and the measurement cannot
     * be picking up a gloss change.
     */
    halo: UNPAINTED_HALO ? [0.42, 0.02] : [R.paint, 0.02],
    // The one honestly metallic swatch: machined and anodised hardware.
    rim: [0.26, 0.90],
    tyre: [0.88, 0.02],
    // A visor is the one truly mirror-like surface on the whole car. Dielectric
    // — it is polycarbonate with a tint, and its reflection is white.
    glass: [0.05, 0.02],
    light: [0.42, 0.02],
    // A painted helmet shell, which is the same material as the bodywork.
    helmet: [FINISH_ROUGHNESS.satin.helmet, 0.02],
    suit: [0.78, 0.02],
    glove: [0.86, 0.02],
    dark: [0.90, 0.02],
    plank: [0.75, 0.02],
  };
  for (const name of SWATCH_ORDER) {
    const [r, m] = surfaceFor[name];
    new Panel(ctx, swatchRect(name), size).fill(set(r, m));
  }

  const tex = new THREE.CanvasTexture(canvas);
  // Linear, not sRGB: these are material parameters, not colour.
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds (or returns a cached) livery for one car.
 *
 * @param size texture edge in pixels; 512 on desktop, 256 on the low tier
 */
/**
 * Paints the atlas into a canvas of the caller's, and allocates nothing.
 *
 * FOR THE EDITOR'S THUMBNAILS, and the reason they can be trusted. A family
 * chip drawn by a second, simpler routine is a picture of what somebody thought
 * the painter did; this is the painter. Six chips therefore cost six canvases
 * and no GPU textures, no cache entries and no disposal, which matters because
 * they are repainted on every keystroke that changes a colour.
 */
export function paintLiveryAtlas(
  ctx: CanvasRenderingContext2D, spec: LiverySpec, size: number,
  design: LiveryDesign = DEFAULT_LIVERY_DESIGN,
): void {
  const flash = contrastFlash(spec.colour, spec.accent);
  const brand = brandFor(spec);

  ctx.fillStyle = css(spec.colour);
  ctx.fillRect(0, 0, size, size);

  paintCar(ctx, spec, size, flash, design, brand);
  for (const name of SWATCH_ORDER) {
    new Panel(ctx, swatchRect(name), size).fill(css(swatchColour(name, spec, flash, design)));
  }
}

/** The car seen from its left, so a chip can crop to it. */
export const BODY_PANEL_RECT = VIEW.sideL;

/**
 * Paints one car's whole atlas into a context.
 *
 * Extracted from `buildLivery` so that a car whose asset slot arrives after the
 * first frame can be REPAINTED INTO THE CANVAS IT ALREADY HAS. Rebuilding the
 * texture instead would mean a new `CanvasTexture`, a new material and a new
 * mesh for every car on the grid, which is a scene-graph edit in the middle of
 * a session; this is one `drawImage` chain and a `needsUpdate`, and it moves
 * nothing.
 */
function paintFullAtlas(
  ctx: CanvasRenderingContext2D, spec: LiverySpec, size: number, design: LiveryDesign,
): void {
  const flash = contrastFlash(spec.colour, spec.accent);
  const brand = brandFor(spec);

  // Fill everything with the body colour first, so a UV that lands on unused
  // atlas space picks up something plausible rather than transparent black.
  ctx.fillStyle = css(spec.colour);
  ctx.fillRect(0, 0, size, size);

  paintCar(ctx, spec, size, flash, design, brand);
  paintHelmet(new Panel(ctx, HELMET_RECT, size, 0.90, 0.45), spec, flash);
  for (const name of SWATCH_ORDER) {
    new Panel(ctx, swatchRect(name), size).fill(css(swatchColour(name, spec, flash, design)));
  }
}

/** Everything needed to repaint a cached atlas without rebuilding anything. */
interface CacheEntry extends LiveryTextures {
  ctx: CanvasRenderingContext2D;
  spec: LiverySpec;
  design: LiveryDesign;
  size: number;
}

/**
 * Repaints every cached atlas when an asset slot arrives.
 *
 * Registered ONCE, at module scope, for the whole process — not per car. It
 * fires only when a slot resolves to an actual file (`BrandAssets` deliberately
 * does not notify for a slot that resolved to nothing), so on a build with no
 * `public/brand/` it never runs at all.
 */
onBrandChange(() => {
  for (const entry of cache.values()) {
    paintFullAtlas(entry.ctx, entry.spec, entry.size, entry.design);
    entry.map.needsUpdate = true;
  }
});

export function buildLivery(spec: LiverySpec, size = 512): LiveryTextures {
  // The design comes from the call if there is one and from the registry
  // otherwise, which is how `CarMesh` — which knows nothing about families —
  // still paints the player's team correctly.
  const design = spec.design ?? liveryDesignFor(spec.colour, spec.accent);

  // `designEpoch` is in the key rather than the design's own fields because a
  // registration REPLACES a design at the same colour pair: without it, a
  // repaint in the livery editor would be served the previous texture out of
  // this cache and nothing on screen would change.
  //
  // The team id is in the key because it is what selects the asset slot, and
  // two teams that happen to share a colour pair must not share a badge. It
  // contributes an empty string for every caller that does not pass one, which
  // is every probe and both audit harnesses, so no existing key moves.
  const key = `${spec.colour}:${spec.accent}:${spec.number}:${spec.code}:${size}`
    + `:${design.family}:${design.trim}:${design.finish}:${design.mark}:${designEpoch}`
    + `:${spec.team ?? ''}:${spec.wing ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  paintFullAtlas(ctx, spec, size, design);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const surfaceKey = design.finish + ':' + size;
  let surface = surfaces.get(surfaceKey);
  if (!surface) {
    surface = buildSurfaceMap(size, design.finish);
    surfaces.set(surfaceKey, surface);
  }

  const result: CacheEntry = { map, surface, ctx, spec: { ...spec }, design, size };
  cache.set(key, result);
  return result;
}

export function disposeLiveryCache(): void {
  for (const t of cache.values()) t.map.dispose();
  cache.clear();
  for (const s of surfaces.values()) s.dispose();
  surfaces.clear();
  carbonTex?.map.dispose();
  carbonTex?.surface.dispose();
  carbonTex = null;
}
