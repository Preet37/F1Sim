# Third-party assets

Everything in this repository is either written for it or listed below. There are no
team badges, sponsor marks or Formula One logos in it. The 2026 grid uses real team and
driver names as facts; the liveries are our own, and no driver is ever shown without a
helmet. Everybody with a face is invented.

## Fonts

### Archivo (variable, width + weight axes)

- **Files:** `src/ui/fonts/archivo-latin.woff2`, `src/ui/fonts/archivo-latin-ext.woff2`
- **Designers:** Omnibus-Type (Pablo Cosgaya, Héctor Gatti, Andrés Torresi)
- **Source:** Google Fonts — <https://fonts.google.com/specimen/Archivo>
  (subset `woff2` files as served by `fonts.gstatic.com` for
  `family=Archivo:wdth,wght@62..125,100..900`, Archivo v25)
- **Licence:** SIL Open Font License 1.1 — <https://openfontlicense.org/>
- **Upstream repository and full licence text:**
  <https://github.com/Omnibus-Type/Archivo/blob/master/OFL.txt>
- **Modifications:** none. The files are the unmodified Latin and Latin-Extended
  subsets as published; only the `@font-face` declaration is ours.

Archivo is used for display type — screen titles, team names, driver names,
buttons — at the wide end of its width axis. It is *not* used for figures:
every lap time, delta, percentage and race number stays in the system monospace
stack, which is downloaded from nowhere.

### Titillium Web (regular and bold)

- **Files:** `public/assets/fonts/titillium/`, `public/assets/fonts/titillium-bold/`
- **Designers:** Accademia di Belle Arti di Urbino
- **Source:** Google Fonts — <https://fonts.google.com/specimen/Titillium+Web>
- **Licence:** SIL Open Font License 1.1 — <https://openfontlicense.org/>
- **Modifications:** none, apart from the file names.

Used for the timing board during a race.

## Skies and scanned surfaces

All from Poly Haven, all CC0 1.0 (<https://polyhaven.com/license>). The files here are
smaller copies: `tools/sky/encode.py` writes `public/assets/sky/` and
`tools/materials/encode.py` writes `public/assets/materials/packed/`. The originals are
not kept; `npx tsx scripts/fetchAssets.ts` downloads them again.

| Files | Asset | Authors | Source |
|---|---|---|---|
| `public/assets/sky/partly_cloudy*.webp` | Kloofendal 48d Partly Cloudy (Pure Sky), re-encoded | Greg Zaal, Jarod Guest | <https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky> |
| `public/assets/sky/overcast*.webp` | Kloofendal Overcast (Pure Sky), re-encoded | Greg Zaal | <https://polyhaven.com/a/kloofendal_overcast_puresky> |
| `public/assets/sky/clear*.webp` | Pizzo Pernice (Pure Sky), re-encoded | Andreas Mischok, Jarod Guest | <https://polyhaven.com/a/pizzo_pernice_puresky> |
| `public/assets/sky/broken*.webp` | Kloofendal 38d Partly Cloudy (Pure Sky), re-encoded | Greg Zaal, Jarod Guest | <https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky> |
| `public/assets/sky/streaks*.webp` | Kloppenheim 03 (Pure Sky), re-encoded | Greg Zaal, Jarod Guest | <https://polyhaven.com/a/kloppenheim_03_puresky> |
| `public/assets/sky/golden*.webp` | Autumn Field (Pure Sky), re-encoded | Sergej Majboroda, Jarod Guest | <https://polyhaven.com/a/autumn_field_puresky> |
| `public/assets/sky/cumulus*.webp` | Sunflowers (Pure Sky), re-encoded | Sergej Majboroda, Jarod Guest | <https://polyhaven.com/a/sunflowers_puresky> |
| `public/assets/materials/packed/**/asphalt-*.webp` | Asphalt Pit Lane | Dimitrios Savva | <https://polyhaven.com/a/asphalt_pit_lane> |
| `public/assets/materials/packed/**/concrete-*.webp` | Asphalt 04 | Sergej Majboroda, Jenelle van Heerden | <https://polyhaven.com/a/asphalt_04> |
| `public/assets/materials/packed/**/grass-*.webp` | Leafy Grass | Charlotte Baglioni | <https://polyhaven.com/a/leafy_grass> |
| `public/assets/materials/packed/**/gravel-*.webp` | Gravel Floor | Matterfield, Jenelle van Heerden | <https://polyhaven.com/a/gravel_floor> |

## The country round the circuits

All from Poly Haven, all CC0 1.0 (<https://polyhaven.com/license>). None of the originals
are here: `tools/world/fetch.py` downloads them and the other scripts in `tools/world/` make
the files the game reads from them.

Trees (`public/assets/world/trees/`): each scan is photographed by `tools/world/trees.mjs`
from eight sides and two heights, and its crown cut into about a hundred cards for close by;
light, colour and contrast are evened out by `tools/world/pack.py`.

| Files | Asset | Authors | Source |
|---|---|---|---|
| `ash*` | Jacaranda Tree, narrowed | Rob Tuytel, Rico Cilliers | <https://polyhaven.com/a/jacaranda_tree> |
| `oak*` | Island Tree 01 | Rob Tuytel, Rico Cilliers | <https://polyhaven.com/a/island_tree_01> |
| `olive*` | Island Tree 02 | Rob Tuytel, Rico Cilliers | <https://polyhaven.com/a/island_tree_02> |
| `spruce*`, `pine*`, `cypress*` | Fir Tree 01; the crown of two of them reshaped | Rob Tuytel, Rico Cilliers | <https://polyhaven.com/a/fir_tree_01> |
| `umbrella*` | Tree Small 02 | Rico Cilliers | <https://polyhaven.com/a/tree_small_02> |
| `bush*` | Searsia Lucida | James Ray Cock, Jenelle van Heerden | <https://polyhaven.com/a/searsia_lucida> |
| `palm*` | our own, made in `tools/world/palm.js` | | |

House fronts (`public/assets/world/town/`): windows, shutters, balconies and shop fronts are our own,
modelled block by block in `tools/world/facades.page.js`, given these surfaces, and lit by a
sky of ninety directions. Each surface is evened out in colour so that the game can paint it.

| Used for | Asset | Authors | Source |
|---|---|---|---|
| Plaster | Plastered Wall 04 | Rob Tuytel | <https://polyhaven.com/a/plastered_wall_04> |
| Plaster | Painted Plaster Wall | Amal Kumar | <https://polyhaven.com/a/painted_plaster_wall> |
| Render | Beige Wall 001 | Dimitrios Savva, Rico Cilliers | <https://polyhaven.com/a/beige_wall_001> |
| Sills and surrounds | White Stucco | Amal Kumar | <https://polyhaven.com/a/white_stucco> |
| Cut stone, metal | Concrete Wall 004 | Dario Barresi, Charlotte Baglioni | <https://polyhaven.com/a/concrete_wall_004> |
| Concrete | Concrete Wall 007 | Dario Barresi, Rico Cilliers, Charlotte Baglioni | <https://polyhaven.com/a/concrete_wall_007> |
| Shutters, doors, shop fronts | Wood Shutter | Dimitrios Savva | <https://polyhaven.com/a/wood_shutter> |
| Shop front plinths | Marble 01 | Rob Tuytel | <https://polyhaven.com/a/marble_01> |
| Roof tiles | Clay Roof Tiles 02 | Amal Kumar | <https://polyhaven.com/a/clay_roof_tiles_02> |
| Flat roofs, terraces | Gravel Concrete | Dario Barresi, Charlotte Baglioni | <https://polyhaven.com/a/gravel_concrete> |
| Terrace walls | Large Sandstone Blocks 01 | Rob Tuytel | <https://polyhaven.com/a/large_sandstone_blocks_01> |

Ground (`public/assets/world/land/`): only the grain and a little of the hue of each photograph
is kept, without its broad light and dark patches; the colour is the game's (`tools/world/land.py`).

| Files | Asset | Authors | Source |
|---|---|---|---|
| `lawn` | Leafy Grass | Charlotte Baglioni | <https://polyhaven.com/a/leafy_grass> |
| `straw` | Withered Grass | Charlotte Baglioni | <https://polyhaven.com/a/withered_grass> |
| `litter` | Forest Floor | eye-candy.xyz | <https://polyhaven.com/a/forest_floor> |
| `turf` | Rocky Terrain 02 | Amal Kumar | <https://polyhaven.com/a/rocky_terrain_02> |
| `rock` | Aerial Rocks 02 | Rob Tuytel | <https://polyhaven.com/a/aerial_rocks_02> |
| `cliff` | Marble Cliff 01 | Amal Kumar | <https://polyhaven.com/a/marble_cliff_01> |
| `sand` | Coast Sand 01 | Rob Tuytel | <https://polyhaven.com/a/coast_sand_01> |
| `dune` | Aerial Sand | Rob Tuytel | <https://polyhaven.com/a/aerial_sand> |
| `stones` | Dry Ground Rocks | Rob Tuytel | <https://polyhaven.com/a/dry_ground_rocks> |
| `flags` | Concrete Pavement | Charlotte Baglioni | <https://polyhaven.com/a/concrete_pavement> |

The hills on the horizon (`public/assets/world/hills/`) are our own, made by `tools/world/hills.py`.

## People

Everybody in the game apart from the drivers' helmets is built by `tools/people/` from the
MakeHuman character set: its base mesh, face and body shapes, skeleton, skins, eyes, hair,
clothes and shoes. The race suits, pit crew kit, caps, headsets, helmets, gloves and glasses
are our own, made in that code. Every face is invented; none is meant to be a real person.

| Used for | Where |
|---|---|
| Pit crew and engineers on the track | `src/render/crew/` |
| Portraits in the menus | `public/assets/people/` |
| Everybody in the stands, on the balconies and along the fences (`tools/world/people.py`) | `public/assets/world/people/` |

The places behind them (`public/assets/places/`) are our own, built and lit by
`tools/people/places.py` from plain shapes.

- **Authors:** Data Collection AB, Joel Palmius, Jonas Hauquier. Some of the hair and suits in
  the portraits are by Margaret Toigo, Elvaerwyn, culturalibre and RehmanPolanski.
- **Source:** <http://www.makehumancommunity.org> and its asset packs suits01 and hair01, as
  packed in the npm package `ara3d-data` 1.4.0
- **Licence:** CC0 1.0 (public domain) — <https://creativecommons.org/publicdomain/zero/1.0/>

## Everything else

The app icons (`public/icons/`: a road, a chequered line and a yellow sun) are our own drawing,
made by `tools/icons/make.py`.

No other image files are used by the game. Every other graphic in the game is generated at runtime:

- Circuit outlines are traced from the same surveyed spline the physics drives on
  (`src/ui/CircuitArt.ts`, `src/data/tracks/`).
- Liveries, tyre sidewalls, trackside signage and the studio backdrop are drawn
  into a `<canvas>` and uploaded as textures (`src/render/Livery.ts`,
  `src/render/TyreTexture.ts`, `src/render/CarStage.ts`).
- The car is our own shape, sculpted in code (`film/src/car_shape.py`) and packed
  into `src/render/car/car.bin` by `tools/car/`. No third-party model is in it.
- The engine sound is synthesised in code (`src/audio/`). There are no recordings.

## Code

### meshoptimizer 1.3.0

- **Used by:** `tools/car/bake.mjs`, to simplify and pack the car when it is rebuilt. The game
  unpacks it with the matching decoder, as shipped inside three.js.
- **Author:** Arseny Kapoulkine
- **Source:** <https://github.com/zeux/meshoptimizer>
- **Licence:** MIT
