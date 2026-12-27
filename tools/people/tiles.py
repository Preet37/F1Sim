"""The small pictures every actor shares: pores, weave, brows, lashes and strands of hair.

    PEOPLE_DATA=…/assets python3 tools/people/tiles.py <out folder>
"""
import sys
from figure import *
from hair import locks, strands

OUT = sys.argv[1].rstrip('/') + '/'
BROWS = ['004', '003', '002', '006', '007', '010', '001']      # and the lashes in the last place


def wrapped(f):
    """A height that repeats, as slopes, and in blue the height itself."""
    dx, dy = bend(f); k = .5 / np.abs(np.stack([dx, dy])).std() * .32; return np.stack([-dx * k + .5, -dy * k + .5, ((f - f.mean()) / f.std() * .18 + .5).clip(0, 1)], -1)


def soft(a, r):
    """Gaussian blur that wraps round the edges."""
    n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (math.pi * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real


def pores(n=256):
    """Skin close up: little cells with grooves between them, and a pore here and there."""
    r = np.random.RandomState(4); pts = r.rand(1500, 2) * n; y, x = np.mgrid[:n, :n]; d1, d2 = np.full((n, n), 1e9), np.full((n, n), 1e9)
    for px, py in pts:
        dx, dy = np.abs(x - px), np.abs(y - py); d = np.minimum(dx, n - dx) ** 2 + np.minimum(dy, n - dy) ** 2; d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    cell = np.sqrt(d2) - np.sqrt(d1); h = -np.exp(-cell / 1.1) + .35 * soft(r.normal(size=(n, n)), 1.2) * 3
    for px, py in pts[:240]:
        dx, dy = np.abs(x - px), np.abs(y - py); d = np.minimum(dx, n - dx) ** 2 + np.minimum(dy, n - dy) ** 2; h -= 1.3 * np.exp(-d / 2.2)
    return wrapped(soft(h, .7))


def weave(n=256, threads=32):
    y, x = np.mgrid[:n, :n] / n; r = np.random.RandomState(2); u, v = x * threads, y * threads; over = (np.floor(u) + np.floor(v)) % 2
    a, b = np.abs(np.sin(math.pi * u)), np.abs(np.sin(math.pi * v)); h = np.where(over > 0, a ** .6 * (.6 + .4 * b), b ** .6 * (.6 + .4 * a))
    return wrapped(soft(h + .5 * soft(r.normal(size=(n, n)), 2.) * 4, .6))


def furs(n=256):
    """Brows, lashes and, in the last row, the fine hairs of a hairline: how light in grey, how thick in alpha."""
    import PIL.Image as I
    out = np.zeros((3 * n, 4 * n, 4)); r = np.random.RandomState(8)
    for i in range(4):
        a, on = strands(n, n, 26, r, 1.5, (.35, 1.), .1, .35); on = on * smooth(0, 6, np.minimum(np.arange(n), n - 1 - np.arange(n)))[None]; g = spread(a[..., 1:2], on > .2, 8); out[2 * n:, i * n:(i + 1) * n] = np.concatenate([g, g, g, on[..., None] * .95], -1)
    for i, f in enumerate(['eyebrows_eyebrow' + b for b in BROWS] + ['eyelashes_eyelashes01']):
        im = picture_rgba(DATA + f'textures/{f}.png'); a = np.asarray(I.fromarray((im[..., 3] * 255).astype('u1')).resize((n, n), I.LANCZOS), 'f4') / 255
        g = im[..., :3].mean(-1); g = np.asarray(I.fromarray((np.where(im[..., 3] > .1, g / max(g[im[..., 3] > .3].max(), .01), .5) * 255).clip(0, 255).astype('u1')).resize((n, n), I.LANCZOS), 'f4') / 255
        y, x = (i // 4) * n, (i % 4) * n; a = a * (smooth(0, 5, np.minimum(np.arange(n), n - 1 - np.arange(n)))[:, None] * smooth(0, 5, np.minimum(np.arange(n), n - 1 - np.arange(n)))[None]); out[y:y + n, x:x + n] = np.stack([g, g, g, (a * (1.5 if 'lash' in f else 1.15)).clip(0, 1)], -1)
    return out


if __name__ == '__main__':
    keep(pores(), OUT + 'pores.webp', 90); keep(weave(), OUT + 'weave.webp', 90); keep(furs(), OUT + 'fur.webp', 86); keep(locks(), OUT + 'hair.webp', 86)
