"""A square of mountains that rain has run down, and that repeats on every side.

  python3 -I tools/world/hills.py <public/assets/world/hills>

Ridged noise first, then the land is lifted while its streams cut down, each as fast as
the ground that drains into it: that is what leaves spurs and gullies between valleys. Out come the height, for the shape of the horizon, and a picture of its
slopes with how deep each place lies in a gully, for what is finer than the shape.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(12)


def noise(n, cells):
    g = rng.uniform(0, 2 * np.pi, (cells, cells))
    gx, gy = np.cos(g), np.sin(g)
    t = np.arange(n) / n * cells
    i = t.astype(int)
    f = t - i
    u = f ** 3 * (f * (f * 6 - 15) + 10)
    X, Y = np.meshgrid(f, f)
    U, V = np.meshgrid(u, u)
    I, J = np.meshgrid(i, i)

    def corner(a, b):
        p, q = (I + a) % cells, (J + b) % cells
        return gx[q, p] * (X - a) + gy[q, p] * (Y - b)
    return (corner(0, 0) * (1 - U) + corner(1, 0) * U) * (1 - V) + (corner(0, 1) * (1 - U) + corner(1, 1) * U) * V


def rough(n):
    h, amp, keep = np.zeros((n, n)), 1.0, np.ones((n, n))
    for o in range(7):
        r = 1 - np.abs(noise(n, 3 * 2 ** o)) * 1.9
        r = np.clip(r, 0, 1) ** 1.7
        h += r * amp * keep
        keep = np.clip(keep * (0.35 + r * 0.9), 0, 1)
        amp *= 0.47
    h -= h.min()
    return h / h.max()


def rivers(h, rounds, cut, lift, soft, fill):
    """The land rises, and every stream cuts down in step with all the ground that drains into it."""
    n = h.shape[0]
    index = np.arange(n * n).reshape(n, n)
    base = (h <= np.quantile(h, 0.055)).ravel()
    ways = [(dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy]
    roll = [np.roll(index, (-dy, -dx), (0, 1)).ravel() for dx, dy in ways]
    far = np.array([np.hypot(*w) for w in ways])
    for _ in range(rounds):
        f = h.ravel() + np.where(base, 0, lift)
        drop = np.stack([(f - f[r]) / d for r, d in zip(roll, far)])
        best = drop.argmax(0)
        to = np.where(drop.max(0) > 0, np.stack(roll)[best, np.arange(n * n)], np.arange(n * n))
        order = np.argsort(f)
        area = [1.0] * (n * n)
        go = to.tolist()
        up = order.tolist()
        for i in reversed(up):
            if go[i] != i:
                area[go[i]] += area[i]
        k = (cut * np.sqrt(np.array(area)) / far[best]).tolist()
        g = f.tolist()
        fixed = base.tolist()
        for i in up:
            j = go[i]
            if j != i and not fixed[i]:
                g[i] = (g[i] + k[i] * g[j]) / (1 + k[i])
        # A hollow fills until it finds a way out.
        h = (np.array(g) + np.where((to == np.arange(n * n)) & ~base, lift * fill, 0)).reshape(n, n)
        h += (ndimage.uniform_filter(h, 3, mode='wrap') - h) * soft
    return h


def bigger(h, n):
    k = n // h.shape[0]
    pad = np.pad(h, 4, mode='wrap')
    z = ndimage.zoom(pad, k, order=3, mode='grid-constant', grid_mode=True)
    return z[4 * k:-4 * k, 4 * k:-4 * k]


h = rough(256) * 0.5
h = rivers(h, 220, 0.02, 0.006, 0.07, 9)
h = rivers(bigger(h, 512), 40, 0.012, 0.004, 0.1, 2)
h = bigger(h, 1024) + (rough(1024) - 0.4) * h.max() * 0.012
h = rivers(h, 6, 0.008, 0.002, 0.2, 0)
h = ndimage.gaussian_filter(h, 0.9, mode='wrap')
h = (h - h.min()) / (h.max() - h.min())
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * 1024
gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * 1024
# A slope of one in the square's own measure, height as a third of its width.
k = 0.36
nx, ny = -gx * k, -gy * k
l = np.sqrt(nx ** 2 + ny ** 2 + 1)
deep = sum(ndimage.gaussian_filter(h, s, mode='wrap') - h for s in (3, 9, 24)) * np.array(11.0)
cave = np.clip(0.5 - deep, 0, 1)
Image.fromarray(np.round(np.dstack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, cave]) * 255).astype(np.uint8), 'RGB').save(out / 'slopes.webp', quality=72, method=6)
small = h.reshape(512, 2, 512, 2).mean((1, 3))
Image.fromarray(np.round(small * 255).astype(np.uint8), 'L').save(out / 'height.webp', quality=88, method=6)
for f in ('slopes.webp', 'height.webp'):
    print(f, (out / f).stat().st_size // 1024, 'KB')
if len(sys.argv) > 2:
    lit = np.clip((nx * 0.6 + ny * 0.4 + 0.69) / l, 0, 1) * (0.4 + 0.6 * cave)
    Image.fromarray((lit * 255).astype(np.uint8)).save(sys.argv[2])
