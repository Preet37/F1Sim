# The car's shape

`src/render/car/car.bin` is built, not drawn. To change the car, change the
sculpture and run all three steps from the repository root:

```bash
CELL=.008 python3 film/src/car_shape.py
```

```bash
python3 tools/car/prepare.py
```

```bash
node tools/car/bake.mjs
```

1. `film/src/car_shape.py` sculpts the full car (about 760,000 triangles).
   `CELL` is the grid it is meshed on, in metres. Needs `numpy`, `scipy` and
   `scikit-image`.
2. `tools/car/prepare.py` cuts it into the pieces the game moves or removes on
   its own, decides what each is painted with, and adapts the wings to 2026: a
   slot that can open, and nothing above the height limit.
   It also bolts on the fittings in `tools/car/details.py`: exhaust, brake
   ducts, fasteners, mirror stays, wheel-cover ribs.
3. `tools/car/bake.mjs` thins it to four levels of detail and packs them. It
   prints the triangle count and worst error of each.

`npm run probe:carrig` checks that every part of the result touches the car.

## The safety car

`src/render/car/safety.bin` and `safety.webp` are built by one script. It needs
`bpy`, `numpy` and `pillow`:

```bash
python3 tools/car/safety.py src/render/car
```

Everything on it is drawn by that script: the shape, the badge and the lettering.
It carries no real maker's badge and no real sponsor.
