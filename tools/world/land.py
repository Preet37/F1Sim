"""Photographs of ground -> light and dark of a mean of one, which the game tints.

  python3 -I tools/world/land.py <downloads> <public/assets/world/land>

What is kept of each is its grain and a little of its hue. The broad light and dark
patches are taken out, because they are what shows a picture repeating across a field.
A texel holds the square root of a quarter of the value.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

src, out = Path(sys.argv[1]) / 'tex', Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
# name: photograph, pixels, hue kept, how much of the broad patches goes, contrast
KINDS = {
    'lawn': ('leafy_grass', 768, 0.35, 0.9, 1.0), 'straw': ('withered_grass', 768, 0.4, 0.8, 1.0),
    'litter': ('forest_floor', 768, 0.35, 0.9, 0.8), 'rock': ('aerial_rocks_02', 1024, 0.5, 0.6, 0.9),
    'cliff': ('marble_cliff_01', 1024, 0.4, 0.7, 1.0), 'sand': ('coast_sand_01', 768, 0.4, 0.85, 1.0),
    'dune': ('aerial_sand', 768, 0.3, 0.9, 1.1), 'stones': ('dry_ground_rocks', 1024, 0.5, 0.75, 1.0),
    'flags': ('concrete_pavement', 768, 0.4, 0.8, 1.2), 'turf': ('rocky_terrain_02', 1024, 0.3, 0.7, 0.9),
}
for name, (photo, n, hue, flat, contrast) in KINDS.items():
    a = Image.open(src / photo / 'diff.jpg').convert('RGB').resize((n, n), Image.LANCZOS)
    c = (np.asarray(a).astype(np.float64) / 255) ** 2.2 + 1e-3
    lum = c @ np.array([0.25, 0.65, 0.1])
    broad = ndimage.gaussian_filter(lum, n / 14, mode='wrap')
    grey = lum / (broad ** flat * lum.mean() ** (1 - flat))
    tone = c / c.mean((0, 1)) / (lum / lum.mean())[..., None]
    v = (grey ** contrast)[..., None] * (1 + (np.clip(tone, 0.3, 3) - 1) * hue)
    v /= v.mean((0, 1))
    f = out / f'{name}.webp'
    Image.fromarray(np.round(np.sqrt(np.clip(v / 4, 0, 1)) * 255).astype(np.uint8), 'RGB').save(f, quality=66, method=6)
    print(name, f.stat().st_size // 1024, 'KB', 'spread %.2f' % v.std())
