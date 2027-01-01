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
are our own, made in that code, and so are the hair, the team prints and the things people hold
in the story. Every face is invented; none is meant to be a real person.

| Used for | Where |
|---|---|
| Pit crew and engineers on the track | `src/render/crew/` |
| Portraits in the menus | `public/assets/people/` |
| Everybody who talks in the story and the career, and the faces for your own driver | `public/assets/story/people/` |
| Everybody in the stands, on the balconies and along the fences (`tools/world/people.py`) | `public/assets/world/people/` |

Jet Kuiper (`chauffeur`) and the man at the bus stop (`fan`) are built by the same code from the same set
(`tools/people/cast.py`), and Jet's portrait in the menus is a picture of that figure.
Mara Venn's portrait (`public/assets/people/sparring.webp`) is a render of the same
CC0 driver kit, using `tools/people/view.html` with `who=sparring` and her own suit colours.

The places behind them (`public/assets/places/`) are our own, built and lit by
`tools/people/places.py` from plain shapes.

- **Authors:** Data Collection AB, Joel Palmius, Jonas Hauquier. Some of the hair and suits in
  the portraits are by Margaret Toigo, Elvaerwyn, culturalibre and RehmanPolanski.
- **Source:** <http://www.makehumancommunity.org> and its asset packs suits01 and hair01, as
  packed in the npm package `ara3d-data` 1.4.0
- **Licence:** CC0 1.0 (public domain) — <https://creativecommons.org/publicdomain/zero/1.0/>

## The land on the globe

`public/assets/world/globe.json`, cut and simplified by `scripts/buildGlobe.mjs`.

- **What:** coasts and borders at 1:50m from Natural Earth, which is in the public domain — <https://www.naturalearthdata.com/about/terms-of-use/>
- **Packed by:** Michael Bostock, npm package `world-atlas` 2.0.2, ISC licence — <https://github.com/topojson/world-atlas>

## The places in the story

Built and lit by `tools/story/`, which writes `public/assets/story/sets/`: the rooms are our own
shapes, and these scans are used in them, simplified and packed into shared pictures. All are from
Poly Haven under CC0, the same terms as the skies above.

The chapter pictures in `public/assets/story/cards/` are photographs of the game itself.

| What | Kind | Author | Source |
|---|---|---|---|
| Autumn Field | sky and surroundings | Sergej Majboroda | <https://polyhaven.com/a/autumn_field> |
| Belfast Sunset | sky and surroundings | Greg Zaal, Dimitrios Savva | <https://polyhaven.com/a/belfast_sunset> |
| Farmland Overcast | sky and surroundings | Grzegorz Wronkowski | <https://polyhaven.com/a/farmland_overcast> |
| Simon's Town Harbour | sky and surroundings | Greg Zaal, Rico Cilliers | <https://polyhaven.com/a/simons_town_harbour> |
| Straw Rolls Field 01 | sky and surroundings | Sergej Majboroda | <https://polyhaven.com/a/straw_rolls_field_01> |
| Venice Sunset | sky and surroundings | Greg Zaal | <https://polyhaven.com/a/venice_sunset> |
| Kloofendal 48d Partly Cloudy (Pure Sky) | sky and surroundings | Greg Zaal, Jarod Guest | <https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky> |
| Overcast Soil (Pure Sky) | sky and surroundings | Jarod Guest, Sergej Majboroda | <https://polyhaven.com/a/overcast_soil_puresky> |
| Asphalt 02 | surface | Rob Tuytel | <https://polyhaven.com/a/asphalt_02> |
| Asphalt Pit Lane | surface | Dimitrios Savva | <https://polyhaven.com/a/asphalt_pit_lane> |
| Clean Asphalt | surface | Dimitrios Savva | <https://polyhaven.com/a/clean_asphalt> |
| Dirty Carpet | surface | Rohit Seervi | <https://polyhaven.com/a/dirty_carpet> |
| Hangar Concrete Floor | surface | Dimitrios Savva | <https://polyhaven.com/a/hangar_concrete_floor> |
| Herringbone Concrete Tile | surface | Charlotte Baglioni | <https://polyhaven.com/a/herringbone_concrete_tile> |
| Leafy Grass | surface | Charlotte Baglioni | <https://polyhaven.com/a/leafy_grass> |
| Oak Wood Planks | surface | Dimitrios Savva | <https://polyhaven.com/a/oak_wood_planks> |
| Old Linoleum Flooring 01 | surface | Charlotte Baglioni | <https://polyhaven.com/a/old_linoleum_flooring_01> |
| Wood Planks Grey | surface | Rob Tuytel | <https://polyhaven.com/a/wood_planks_grey> |
| Worn Corrugated Iron | surface | Jenelle van Heerden, Dimitrios Savva | <https://polyhaven.com/a/worn_corrugated_iron> |
| Adjustable Wrench | model | Mateusz Sadek | <https://polyhaven.com/a/adjustable_wrench> |
| Bench Vice 01 | model | Yann Kervran, Antanas Kep | <https://polyhaven.com/a/bench_vice_01> |
| Binder Notebook | model | DaDrood | <https://polyhaven.com/a/binder_notebook> |
| Calathea Orbifolia 01 | model | Rob Tuytel, Rico Cilliers | <https://polyhaven.com/a/calathea_orbifolia_01> |
| Can Rusted | model | Rahul Chaudhary | <https://polyhaven.com/a/can_rusted> |
| Cardboard Box 01 | model | Rahul Chaudhary | <https://polyhaven.com/a/cardboard_box_01> |
| Cassette Player | model | Oday Abuzaeed | <https://polyhaven.com/a/cassette_player> |
| Clipboard | model | ProgrammerOnCoffee | <https://polyhaven.com/a/clipboard> |
| Coffee Cart 01 | model | Joe Seabuhr | <https://polyhaven.com/a/CoffeeCart_01> |
| Combination Wrench | model | BKS | <https://polyhaven.com/a/combination_wrench> |
| Desk Lamp Arm 01 | model | Yann Kervran, Kuutti Siitonen | <https://polyhaven.com/a/desk_lamp_arm_01> |
| Dining Chair 02 | model | James Ray Cock | <https://polyhaven.com/a/dining_chair_02> |
| Drawer Cabinet | model | Ulan Cabanilla | <https://polyhaven.com/a/drawer_cabinet> |
| Drill 01 | model | Fernando Quinn | <https://polyhaven.com/a/Drill_01> |
| Garden Gloves 01 | model | Satyaki Mandal | <https://polyhaven.com/a/garden_gloves_01> |
| Hanging Industrial Lamp | model | Kuutti Siitonen | <https://polyhaven.com/a/hanging_industrial_lamp> |
| Industrial Plastic Container | model | Galo Benivegna | <https://polyhaven.com/a/industrial_pastic_container> |
| Industrial Storage Cart | model | Jule Bielitz | <https://polyhaven.com/a/industrial_storage_cart> |
| Korean Fire Extinguisher 01 | model | UM JOORIN | <https://polyhaven.com/a/korean_fire_extinguisher_01> |
| Mantel Clock 01 | model | Yann Kervran, Rico Cilliers | <https://polyhaven.com/a/mantel_clock_01> |
| Medical Box | model | Ulan Cabanilla | <https://polyhaven.com/a/medical_box> |
| Medical Tape | model | Miroslav Turura | <https://polyhaven.com/a/medical_tape> |
| Metal Jerrycan | model | Sean Buckley | <https://polyhaven.com/a/metal_jerrycan> |
| Metal Stool 01 | model | Ulan Cabanilla | <https://polyhaven.com/a/metal_stool_01> |
| Metal Stool 02 | model | Ulan Cabanilla | <https://polyhaven.com/a/metal_stool_02> |
| Metal Toolbox | model | Mateusz Sadek | <https://polyhaven.com/a/metal_toolbox> |
| Metal Trash Can | model | GurJas Studios | <https://polyhaven.com/a/metal_trash_can> |
| Modern Arm Chair 01 | model | Vibrant Nordic | <https://polyhaven.com/a/modern_arm_chair_01> |
| Oil Tin | model | Niklas | <https://polyhaven.com/a/oil_tin> |
| Old Tyre | model | MP | <https://polyhaven.com/a/old_tyre> |
| Outdoor Table Chair Set 01 | model | James Ray Cock | <https://polyhaven.com/a/outdoor_table_chair_set_01> |
| Painted Wooden Bench | model | Kirill Sannikov | <https://polyhaven.com/a/painted_wooden_bench> |
| Painted Wooden Cabinet | model | Kirill Sannikov | <https://polyhaven.com/a/painted_wooden_cabinet> |
| Painted Wooden Chair 01 | model | Kuutti Siitonen | <https://polyhaven.com/a/painted_wooden_chair_01> |
| Plastic Crate 01 | model | PierreB3D | <https://polyhaven.com/a/plastic_crate_01> |
| Plastic Monobloc Chair 01 | model | Kuutti Siitonen | <https://polyhaven.com/a/plastic_monobloc_chair_01> |
| Portable Generator | model | James Ray Cock | <https://polyhaven.com/a/portable_generator> |
| Potted Plant 04 | model | James Ray Cock | <https://polyhaven.com/a/potted_plant_04> |
| Screwdrivers 02 | model | BKS | <https://polyhaven.com/a/screwdrivers_02> |
| Shrub 03 | model | Rico Cilliers | <https://polyhaven.com/a/shrub_03> |
| Side Table 01 | model | James Ray Cock | <https://polyhaven.com/a/side_table_01> |
| Side Table Tall 01 | model | James Ray Cock | <https://polyhaven.com/a/side_table_tall_01> |
| Small Oil Can 01 | model | Raven van de Werken | <https://polyhaven.com/a/small_oil_can_01> |
| Sofa 02 | model | Kirill Sannikov | <https://polyhaven.com/a/sofa_02> |
| Spray Paint Bottles | model | James Ray Cock | <https://polyhaven.com/a/spray_paint_bottles> |
| Standing Chalkboard 01 | model | ParzivalCG | <https://polyhaven.com/a/standing_chalkboard_01> |
| Stationery Supplies | model | Mateusz Sadek | <https://polyhaven.com/a/stationery_supplies> |
| Steel Frame Shelves 01 | model | James Ray Cock | <https://polyhaven.com/a/steel_frame_shelves_01> |
| Tea Set 01 | model | James Ray Cock, Rico Cilliers, Jurita Burger | <https://polyhaven.com/a/tea_set_01> |
| Tire Pump | model | Garrison Gager | <https://polyhaven.com/a/tire_pump> |
| Tool Cart | model | Savva Zakharov | <https://polyhaven.com/a/tool_cart> |
| Vintage Crutches 01 | model | James Ray Cock | <https://polyhaven.com/a/vintage_crutches_01> |
| Vintage Electric Kettle | model | SV Garip | <https://polyhaven.com/a/vintage_electric_kettle> |
| Wall Clock | model | PierreB3D | <https://polyhaven.com/a/wall_clock> |
| Wheelchair 01 | model | Garreth Dean | <https://polyhaven.com/a/wheelchair_01> |
| Wooden Broom | model | Balen | <https://polyhaven.com/a/wooden_broom> |
| Wooden Crate 01 | model | James Ray Cock | <https://polyhaven.com/a/wooden_crate_01> |
| Wooden Ladder | model | Miroslav Turura | <https://polyhaven.com/a/wooden_ladder> |
| Wooden Stool 01 | model | Kuutti Siitonen | <https://polyhaven.com/a/wooden_stool_01> |

## Voices

Everybody who talks in the game is a computer voice. No actor was recorded, no real person's voice was
copied, and none is meant to sound like one. The words are our own. `tools/voice/` turns them into the
files in `public/assets/voice/`. Who is acted, and in which files, is in `ACTED` in `src/audio/cast.ts`.
None of the models is in this repository.

### Acted

Each person was invented from a written description, and speaks after short clips of that invention in
`tools/voice/refs/`, which are machine-made too.

- **Inventing the people:** Qwen3-TTS 12Hz 1.7B VoiceDesign, by the Qwen team —
  <https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign>, Apache License 2.0
- **Speaking the lines:** Chatterbox Turbo, by Resemble AI —
  <https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX>, MIT License
- **Checking them, and finding where each sound is:** wav2vec2 lv-60 espeak, by Meta AI, exported by
  onnx-community — <https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX>, Apache
  License 2.0 — and Whisper base.en, by OpenAI, MIT License. Nothing they made is in the game.
- **Modifications:** none to anything that was learned. The language model of Chatterbox Turbo runs in
  code of our own, `tools/voice/act/turbo.py`. This way of running it does not put in the inaudible
  watermark that Resemble AI's own program adds.

### Read

- **Used for:** the commentators, and everybody else who is not acted yet
- **Model:** Kokoro 82M, version 1.0, and its reference voices, by hexgrad —
  <https://huggingface.co/hexgrad/Kokoro-82M>
- **Licence:** Apache License 2.0 — <https://www.apache.org/licenses/LICENSE-2.0>
- **ONNX build:** `kokoro-v1.0.onnx` and `voices-v1.0.bin`, packed by thewh1teagle —
  <https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0>
- **Modifications:** none to anything that was learned. Every character is a mix of several of the
  reference voices, and the tool sets the speed, the pitch and the tone.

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
- The driver's gloves, sleeves and legs (`src/render/car/driver.bin`, `driver.webp`, `driverRelief.webp`) are
  our own too: sculpted and painted by `tools/cockpit/driver.py`. The steering wheel, its lettering and its
  screen are made and drawn in code (`src/render/SteeringWheel.ts`, `WheelPrint.ts`, `WheelScreen.ts`).
- The opening film (`public/assets/film/`) was drawn by the game itself, picture by picture. Its music is
  written and played by our own code, without samples, and its voices are the game's own.
- The engine, the tyres, the crowd and the noise of the radio are synthesised in code (`src/audio/`).
  The only recordings are the voices, listed below.

## Code

### meshoptimizer 1.3.0

- **Used by:** `tools/car/bake.mjs`, to simplify and pack the car when it is rebuilt. The game
  unpacks it with the matching decoder, as shipped inside three.js.
- **Author:** Arseny Kapoulkine
- **Source:** <https://github.com/zeux/meshoptimizer>
- **Licence:** MIT
