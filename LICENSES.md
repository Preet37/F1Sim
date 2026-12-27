# Third-party assets

Everything in this repository is either written for it or listed below. There
are no Formula One trademarks, no real team names, no real driver names and no
sponsor marks anywhere in the project — every team, engine, driver and livery is
fictional, and that is a deliberate constraint rather than an oversight.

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

## Skies and scanned surfaces

All from Poly Haven, all CC0 1.0 (<https://polyhaven.com/license>), unmodified
except for the file names. Downloaded by `scripts/fetchAssets.ts`.

| Files | Asset | Authors | Source |
|---|---|---|---|
| `public/assets/hdri/partly_cloudy/` | Kloofendal 48d Partly Cloudy (Pure Sky) | Greg Zaal, Jarod Guest | <https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky> |
| `public/assets/hdri/overcast/` | Kloofendal Overcast (Pure Sky) | Greg Zaal | <https://polyhaven.com/a/kloofendal_overcast_puresky> |
| `public/assets/materials/asphalt/` | Asphalt Pit Lane | Dimitrios Savva | <https://polyhaven.com/a/asphalt_pit_lane> |
| `public/assets/materials/concrete/` | Asphalt 04 | Sergej Majboroda, Jenelle van Heerden | <https://polyhaven.com/a/asphalt_04> |
| `public/assets/materials/grass/` | Leafy Grass | Charlotte Baglioni | <https://polyhaven.com/a/leafy_grass> |
| `public/assets/materials/gravel/` | Gravel Floor | Matterfield, Jenelle van Heerden | <https://polyhaven.com/a/gravel_floor> |

## People

The bodies under the pit crew's and the engineers' suits (`src/render/crew/`) are built by
`tools/people/` from the MakeHuman character set: its base mesh, body shapes, skeleton, skin,
eyes and shoes. The suit, cap, headset, helmet and gloves are our own, made in that code.

- **Authors:** Data Collection AB, Joel Palmius, Jonas Hauquier
- **Source:** <http://www.makehumancommunity.org>, as packed in the npm package `ara3d-data` 1.4.0
- **Licence:** CC0 1.0 (public domain) — <https://creativecommons.org/publicdomain/zero/1.0/>

## Everything else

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
