"""Packs a Radiance sky into two small WebP pictures the game can load quickly.

  python3 tools/sky/encode.py in.hdr public/assets/sky/name

name.webp is the sky as an ordinary picture, name-gain.webp how many times
brighter than white each part is (powers of two). The graphics card multiplies
them back together, so nothing is decoded on the main thread.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

GAIN_STOPS = 12.0
W, H = 2048, 1024
GW, GH = 512, 256


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2
    j = b.index(b'\n', i)
    size = b[i:j].split()
    h, w, o = int(size[1]), int(size[3]), j + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        if b[o] == 2 and b[o + 1] == 2 and ((b[o + 2] << 8) | b[o + 3]) == w:
            o += 4
            for c in range(4):
                x = 0
                while x < w:
                    n = b[o]; o += 1
                    if n > 128:
                        n -= 128; out[y, x:x + n, c] = b[o]; o += 1
                    else:
                        out[y, x:x + n, c] = np.frombuffer(b, np.uint8, n, o); o += n
                    x += n
        else:
            out[y] = np.frombuffer(b, np.uint8, w * 4, o).reshape(w, 4); o += w * 4
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.exp2(e - 136), 0)[..., None]


def widen_sun(a):
    """The sun is a few pixels of enormous brightness. The same light goes into a
    slightly wider disc, so that it fits the range the pictures can carry."""
    cap = 2.0 ** GAIN_STOPS * 0.9
    lum = a.max(axis=2)
    hot = lum > cap
    if not hot.any():
        return a
    ys, xs = np.nonzero(hot)
    cy, cx = ys.mean(), xs.mean()
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    d = np.hypot(yy - cy, xx - cx)
    for r in range(3, 40):
        disc = d <= r
        mean = a[disc].mean(axis=0)
        if mean.max() < cap:
            a = a.copy(); a[disc] = mean
            return a
    return np.minimum(a, cap)


def main(src, dst):
    a = widen_sun(read_hdr(src))
    if a.shape[1] != W:
        raise SystemExit('expected a 2048 wide sky')
    lum = a[: H // 2] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    top = lum.max()
    w = np.where(lum > top * 0.5, lum, 0)
    yy, xx = np.mgrid[0:H // 2, 0:W]
    phi = (xx + 0.5) / W * 2 * np.pi
    u = np.arctan2((np.sin(phi) * w).sum(), (np.cos(phi) * w).sum()) / (2 * np.pi) % 1
    el = 90 - ((yy + 0.5) * w).sum() / w.sum() / H * 180
    sun = top / lum.mean() > 25

    peak = a.max(axis=2)
    stops = np.log2(np.maximum(peak, 1.0))
    k = W // GW
    cells = stops.reshape(GH, k, GW, k).max(axis=(1, 3))
    # Every pixel must sit under the gain it is multiplied by, blended or not.
    wrap = np.pad(cells, ((1, 1), (0, 0)), 'edge')
    wrap = np.concatenate([wrap[:, -1:], wrap, wrap[:, :1]], axis=1)
    grown = np.max([wrap[1 + dy:GH + 1 + dy, 1 + dx:GW + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)], axis=0)
    code = np.ceil(grown / GAIN_STOPS * 255).clip(0, 255).astype(np.uint8)
    # Blended the way the graphics card will: linearly between cell centres.
    v = (np.arange(H) + 0.5) / k - 0.5
    h = (np.arange(W) + 0.5) / k - 0.5
    v0, h0 = np.floor(v).astype(int), np.floor(h).astype(int)
    fv, fh = (v - v0)[:, None], (h - h0)[None, :]
    g = code.astype(np.float32) / 255
    r0, r1 = v0.clip(0, GH - 1), (v0 + 1).clip(0, GH - 1)
    c0, c1 = h0 % GW, (h0 + 1) % GW
    full = (g[r0][:, c0] * (1 - fh) + g[r0][:, c1] * fh) * (1 - fv) + (g[r1][:, c0] * (1 - fh) + g[r1][:, c1] * fh) * fv
    base = np.clip(a / np.exp2(full * GAIN_STOPS)[..., None], 0, 1)
    enc = np.where(base <= 0.0031308, 12.92 * base, 1.055 * np.power(base, 1 / 2.4) - 0.055)
    rng = np.random.default_rng(1)
    pic = np.clip(enc * 255 + rng.random(enc.shape), 0, 255).astype(np.uint8)
    Image.fromarray(pic).save(dst + '.webp', quality=95, method=6)
    Image.fromarray(code).convert('RGB').save(dst + '-gain.webp', lossless=True, method=6)
    print(f"  {dst.split('/')[-1]}: {{ sunU: {u:.4f}, sunEl: {el:.0f}, sun: {str(bool(sun)).lower()} }},  mean {lum.mean():.2f}")


main(sys.argv[1], sys.argv[2])
