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

## People

Everybody in the game apart from the drivers' helmets is built by `tools/people/` from the
MakeHuman character set: its base mesh, face and body shapes, skeleton, skins, eyes, hair,
clothes and shoes. The race suits, pit crew kit, caps, headsets, helmets, gloves and glasses
are our own, made in that code. Every face is invented; none is meant to be a real person.

| Used for | Where |
|---|---|
| Pit crew and engineers on the track | `src/render/crew/` |
| Portraits in the menus | `public/assets/people/` |

The places behind them (`public/assets/places/`) are our own, built and lit by
`tools/people/places.py` from plain shapes.

- **Authors:** Data Collection AB, Joel Palmius, Jonas Hauquier. Some of the hair and suits in
  the portraits are by Margaret Toigo, Elvaerwyn, culturalibre and RehmanPolanski.
- **Source:** <http://www.makehumancommunity.org> and its asset packs suits01 and hair01, as
  packed in the npm package `ara3d-data` 1.4.0
- **Licence:** CC0 1.0 (public domain) — <https://creativecommons.org/publicdomain/zero/1.0/>

## Voices

Everybody who talks in the game is a computer voice. No actor was recorded, and no voice is meant
to sound like a real person. The words are our own. `tools/voice/` turns them into the files in
`public/assets/voice/`, and every character is a mix of several of the reference voices below.

- **Used for:** the race engineer, the driver, the two commentators and the people in the story
- **Model:** Kokoro 82M, version 1.0, and its reference voices, by hexgrad —
  <https://huggingface.co/hexgrad/Kokoro-82M>
- **Licence:** Apache License 2.0 — <https://www.apache.org/licenses/LICENSE-2.0>
- **ONNX build:** `kokoro-v1.0.onnx` and `voices-v1.0.bin`, packed by thewh1teagle —
  <https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0>
- **Modifications:** none to anything that was learned. The tool blends the reference voices and
  sets the speed, the pitch and the tone. The model itself is not in this repository.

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
- The engine, the tyres, the crowd and the noise of the radio are synthesised in code (`src/audio/`).
  The only recordings are the voices, listed below.

## Code

### meshoptimizer 1.3.0

- **Used by:** `tools/car/bake.mjs`, to simplify and pack the car when it is rebuilt. The game
  unpacks it with the matching decoder, as shipped inside three.js.
- **Author:** Arseny Kapoulkine
- **Source:** <https://github.com/zeux/meshoptimizer>
- **Licence:** MIT
