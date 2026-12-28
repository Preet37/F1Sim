"""The people of people.py -> one sheet of pictures, and one that says where tops and caps are.

  python3 -I tools/world/packpeople.py <raw folder> <public/assets/world/people>

Twelve people, three sides each: sitting in the first two rows, standing in the other
three. `src/render/Crowd.ts` knows the sizes.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
SIT, STAND, W = (104, 160, 18), (138, 252, 12), 1872
H = SIT[1] * 2 + STAND[1] * 3
colour, mask = np.zeros((H, W, 4)), np.zeros((H, W, 3))


def small(path, w, h):
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float64) / 255
    k = 2
    a = a[:a.shape[0] // k * k, :a.shape[1] // k * k]
    rgb, al = a[..., :3] ** 2.2 if 'mask' not in path.name else a[..., :3], a[..., 3:]
    box = lambda x: x.reshape(x.shape[0] // k, k, x.shape[1] // k, k, -1).mean((1, 3))
    al2 = box(al)
    rgb = box(rgb * al) / np.maximum(al2, 1e-4)
    o = np.zeros((h, w, 4))
    n, m = min(h - 2, rgb.shape[0]), min(w - 4, rgb.shape[1])
    y, x = h - n, (w - m) // 2
    dx = (rgb.shape[1] - m) // 2
    o[y:y + n, x:x + m] = np.dstack([rgb, al2])[-n:, dx:dx + m]
    return o


for n in range(12):
    for v in range(3):
        for what, (w, h, across), top in (('sit', SIT, 0), ('stand', STAND, SIT[1] * 2)):
            i = n * 3 + v
            x, y = i % across * w, top + i // across * h
            colour[y:y + h, x:x + w] = small(raw / f'{n:02d}-{what}-{v}.png', w, h)
            mask[y:y + h, x:x + w] = small(raw / f'{n:02d}-{what}-{v}-mask.png', w, h)[..., :3]
a = colour[..., 3]
i = ndimage.distance_transform_edt(a < 0.35, return_distances=False, return_indices=True)
rgb, mask = colour[..., :3][i[0], i[1]], mask[i[0], i[1]]
# A little more light and dark: a small picture of a person far away is all averages.
lum = rgb @ np.array([0.25, 0.65, 0.1]) + 1e-3
soft = np.exp(ndimage.gaussian_filter(np.log(lum), 6))
rgb = np.clip(rgb * ((lum / soft) ** 0.45)[..., None], 0, 1)
im = np.round(np.dstack([rgb ** (1 / 2.2), a]) * 255).astype(np.uint8)
Image.fromarray(im, 'RGBA').save(out / 'crowd.webp', quality=74, alpha_quality=70, method=6, exact=True)
m = np.zeros_like(im[..., :3])
m[..., :2] = np.round(np.clip(mask[..., :2], 0, 1) * 255)
m[..., 2] = m[..., :2].max(2)
Image.fromarray(m, 'RGB').resize((W // 2, H // 2), Image.BOX).save(out / 'tops.webp', quality=60, method=6)
for f in ('crowd.webp', 'tops.webp'):
    print(f, (out / f).stat().st_size // 1024, 'KB', im.shape)
